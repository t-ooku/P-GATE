// 2026-09-06 大隆さん決定（指示書 2026-09-06 全面再設計版 §A・§32）:
// 月・水・土の Reel は Runway で新規生成し、後処理（実画面・字幕・URL・AI表記）→
// 自動QA → 投稿キューまで人手ゼロで通す。このファイルは純粋関数だけ（テスト対象）。
// 実行本体は scripts/auto-runway-reel.mjs。
import { createHash } from 'node:crypto';

export const JST_OFFSET_MS = 9 * 60 * 60 * 1000;
// 2026-09-17 大隆さん決定: リールは火・金の週2回（themes.json の slots が正本。値は型キーか、週ごとに順送りする型キーの配列）
export const SLOT_DAYS = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 };
export function themeKeyForSlot(slots, slot, publishAt) {
  const value = slots[slot];
  if (!Array.isArray(value)) return value;
  if (!value.length) throw new Error('AUTO_REEL_SLOT_EMPTY');
  // ISO 週番号で順送り（同じ週の火と金は別配列なので、火=ユーザー向け・金=セラー向けが崩れない）
  const week = Math.floor((publishAt.getTime() + 9 * 3600 * 1000 - Date.UTC(2026, 8, 14)) / (7 * 24 * 3600 * 1000));
  return value[((week % value.length) + value.length) % value.length];
}
export const REQUIRED_QA_CHECKS = [
  'identity_consistent', 'face_hands_ok', 'hoshilu_visible', 'japanese_subtitles',
  'no_generated_text',
  'url_visible', 'audio_present', 'no_unrelated_brand', 'factual', 'ai_disclosure',
  'rights_confirmed', 'duplicate_checked', 'postprocessed'
];

export function jstParts(date) {
  const shifted = new Date(date.getTime() + JST_OFFSET_MS);
  return {
    y: shifted.getUTCFullYear(), m: shifted.getUTCMonth() + 1, d: shifted.getUTCDate(),
    weekday: shifted.getUTCDay(), hour: shifted.getUTCHours(), minute: shifted.getUTCMinutes()
  };
}

export function jstDateKey(date) {
  const p = jstParts(date);
  return `${p.y}${String(p.m).padStart(2, '0')}${String(p.d).padStart(2, '0')}`;
}

function jstDateTime(y, m, d, hhmm) {
  const [hh, mm] = String(hhmm).split(':').map(Number);
  return new Date(Date.UTC(y, m - 1, d, hh, mm) - JST_OFFSET_MS);
}

// 次に投稿する枠（月・水・土 20:15 JST）。生成〜QAに最低 leadMinutes は必要なので、
// それより近い枠は飛ばす。slotOverride があればその曜日の直近の枠。
// 2026-11-25 大隆さん「サービスに直結した投稿は週 1 回でよく、それ以外は間接的なことや楽しいこと。リールも楽しく明るく」:
// themes.slot_schedule（[{ from_jst, slots }]）があれば、投稿日（JST）がその日以降の枠はその slots を使う。
// それより前の枠（承認済み・生成済みの型）は themes.slots のまま変えない。
export function slotsFor(themes, publishAt) {
  const p = jstParts(publishAt);
  const key = `${p.y}-${String(p.m).padStart(2, '0')}-${String(p.d).padStart(2, '0')}`;
  let slots = themes.slots || {};
  for (const entry of (Array.isArray(themes.slot_schedule) ? themes.slot_schedule : [])) {
    if (entry && entry.slots && String(entry.from_jst || '') <= key) slots = entry.slots;
  }
  return slots;
}

export function nextPublishSlot(now, themes, { leadMinutes = 90, slotOverride = '' } = {}) {
  for (let offset = 0; offset < 14; offset += 1) {
    const candidate = new Date(now.getTime() + offset * 24 * 60 * 60 * 1000);
    const p = jstParts(candidate);
    const publishAt = jstDateTime(p.y, p.m, p.d, themes.publish_time_jst || '20:15');
    const slots = slotsFor(themes, publishAt);
    const slot = Object.keys(slots).find((key) => SLOT_DAYS[key] === p.weekday);
    if (!slot) continue;
    if (slotOverride && slot !== slotOverride) continue;
    if (publishAt.getTime() - now.getTime() < leadMinutes * 60 * 1000) continue;
    return { slot, theme_key: themeKeyForSlot(slots, slot, publishAt), publish_at: publishAt, date_key: jstDateKey(publishAt) };
  }
  throw new Error('AUTO_REEL_NO_SLOT');
}

// 2026-09-18 大隆さん決定 (a): 本人一致は大隆さんが Actions の contact-sheet を見て人手で確認する。
// 確認済みの job_id（[AUTO-REEL] Issue に書かれる runway-auto-<型>-<yyyymmdd>）から、その枠
// （曜日・型・投稿時刻 20:15 JST）を復元する。投稿時刻まで minLeadMinutes 未満なら承認不可。
export function slotFromApprovedJobId(jobId, themes, now = new Date(), { minLeadMinutes = 20 } = {}) {
  const m = /^runway-auto-([a-z0-9-]+?)-(\d{4})(\d{2})(\d{2})(?:-r\d+)?$/u.exec(String(jobId || '').trim());
  if (!m) throw new Error(`AUTO_REEL_APPROVE_JOB_ID_INVALID:${String(jobId || '').slice(0, 80)}`);
  const themeKey = Object.keys(themes.themes || {}).find((key) => key.replace(/[^a-z0-9]/gi, '-').toLowerCase() === m[1]);
  if (!themeKey) throw new Error(`AUTO_REEL_APPROVE_THEME_UNKNOWN:${m[1]}`);
  const publishAt = jstDateTime(Number(m[2]), Number(m[3]), Number(m[4]), themes.publish_time_jst || '20:15');
  if (publishAt.getTime() - now.getTime() < minLeadMinutes * 60 * 1000) throw new Error(`AUTO_REEL_APPROVE_TOO_LATE:${publishAt.toISOString()}`);
  const weekday = jstParts(publishAt).weekday;
  const slot = Object.keys(themes.slots || {}).find((key) => SLOT_DAYS[key] === weekday) || '';
  if (!slot) throw new Error(`AUTO_REEL_APPROVE_SLOT_UNKNOWN:${weekday}`);
  return { slot, theme_key: themeKey, publish_at: publishAt, date_key: jstDateKey(publishAt) };
}

export function buildJobId(themeKey, dateKey, attempt = 1) {
  const key = String(themeKey).replace(/[^a-z0-9]/gi, '-').toLowerCase();
  return `runway-auto-${key}-${dateKey}${attempt > 1 ? `-r${attempt}` : ''}`;
}

// 2026-10-20: 人の確認待ち（GENERATED_REVIEW_REQUIRED）のまま投稿日を過ぎたジョブが、次の枠の生成を止め続けていた
// （10/2 の分が残り 10/6・10/9・10/13・10/16 の 4 回が AUTO_REEL_PIPELINE_BUSY で生成されなかった）。
// 投稿日（job_id の日付）が今回の枠より前の確認待ちは止める理由にしない（行はそのまま残す）。生成中・課金中の行は従来どおり止める。
export function activePipelineBlockers(rows = [], dateKey = '') {
  return rows.filter((row) => {
    if (row.status !== 'GENERATED_REVIEW_REQUIRED') return true;
    const date = String(row.job_id || '').match(/-(\d{8})(?:-r\d+)?$/u)?.[1] || '';
    return !date || !dateKey || date >= String(dateKey);
  });
}

// 2026-10-27: 18:45 JST の期限自動承認で使う。今日の枠（date_key）の確認待ちジョブだけを、試行番号の大きい順に返す。
// 別の日の確認待ち（過去の残り）は対象にしない。
export function pendingReviewJobsForSlot(slot, rows = []) {
  const dateKey = String(slot?.date_key || '');
  if (!dateKey) return [];
  return rows
    .filter((row) => row.status === 'GENERATED_REVIEW_REQUIRED')
    .map((row) => String(row.job_id || ''))
    .filter((jobId) => new RegExp(`^runway-auto-[a-z0-9-]+?-${dateKey}(?:-r\\d+)?$`, 'u').test(jobId))
    .sort((a, b) => (Number(b.match(/-r(\d+)$/u)?.[1] || 1)) - (Number(a.match(/-r(\d+)$/u)?.[1] || 1)));
}

// 2026-12-12 大隆さん決定「AI 女優のリール（Runway、有料）は止め、代わりのリール（0 円）だけで回す」:
// runway_budget_policy.kill_switch=1（または enabled=0）の間は、定期実行で Runway の job を作らない。
// 火・金 20:15 は 19:30 の代替（カルーセル → 自動動画のリール）が入る。行が読めないときも作らない（費用を使わない側）。
// 再開は大隆さんが決めたときだけ（kill_switch=0 に戻す）。
export function runwayGenerationPaused(rows = []) {
  const policy = Array.isArray(rows) ? rows[0] : null;
  if (!policy) return true;
  return Number(policy.kill_switch) === 1 || Number(policy.enabled) !== 1;
}

export function buildPostId(jobId) {
  return jobId.replace(/^runway-auto-/, 'hoshilu-runway-auto-');
}

// 同じ Instagram 枠の既存行を、置き換え可能な旧日次Reelと、それ以外の停止対象に分ける。
// Runwayへ課金リクエストを送る前と、自動QA時の両方で同じ判定を使い、競合検知のずれを防ぐ。
export function classifyRunwaySlotCompetition(rows = []) {
  const replaceable = rows
    .filter((row) => row.campaign_id === 'hoshilu-ai-actress-daily-v1' && row.status === 'APPROVED')
    .map((row) => row.post_id);
  const replaceableIds = new Set(replaceable);
  const blocking = rows.filter((row) => !replaceableIds.has(row.post_id));
  return { replaceable, blocking };
}

export function sha256Hex(value) {
  return createHash('sha256').update(String(value)).digest('hex');
}

export function sqlText(value) {
  return `'${String(value ?? '').replace(/'/g, "''")}'`;
}

export function buildUserConcept(themes, theme, attempt = 1) {
  const scenes = theme.scenes || [];
  const scene = scenes[Math.min(attempt - 1, scenes.length - 1)] || scenes[0] || '';
  return `${scene} ${themes.concept_rules} 日本語で、次のセリフだけを一字一句そのまま話す:「${theme.spoken_line}」`.trim();
}

export function buildLink(theme, dateKey) {
  // セラー向けの型は /for-sellers へ（theme.link_path）。既定はトップ。
  const url = new URL(String(theme.link_path || '/').replace(/^\/*/, '/'), 'https://hoshilu.app/');
  url.searchParams.set('utm_source', 'instagram');
  url.searchParams.set('utm_medium', 'organic_social');
  url.searchParams.set('utm_campaign', 'hoshilu_runway_reel');
  url.searchParams.set('utm_content', `${theme.utm_content}_${dateKey}`);
  return url.toString();
}

export function calculateProductUgcCredits(duration, ratio) {
  if (!Number.isInteger(duration) || duration < 4 || duration > 15) throw new Error('RUNWAY_DURATION_INVALID');
  if (ratio === '720:1280') return 192 + ((duration - 4) * 36);
  if (ratio === '1080:1920') return 208 + ((duration - 4) * 40);
  throw new Error('RUNWAY_RATIO_INVALID');
}

// 既存の ops/runway/reel_job_*.sql と同じ列構成。INSERT OR IGNORE なので再実行しても
// 二重投入されない（request_fingerprint は job_id + user_concept の SHA-256）。
export function buildJobSql({ themes, theme, jobId, dateKey, attempt = 1, now, publishAt }) {
  const userConcept = buildUserConcept(themes, theme, attempt);
  const duration = Number(themes.duration_seconds || 8);
  const credits = calculateProductUgcCredits(duration, themes.ratio);
  const postId = buildPostId(jobId);
  const link = buildLink(theme, dateKey);
  const caption = String(theme.caption || '');
  if (!caption.includes('AI生成')) throw new Error('AUTO_REEL_CAPTION_DISCLOSURE_MISSING');
  const ts = now.toISOString();
  const detail = JSON.stringify({
    expected_credits: credits, rights_confirmed: true, ai_disclosure_confirmed: true,
    external_publish: false, approved_by: 'AUTO_REEL_PIPELINE_2026-09-06',
    persona: themes.persona, theme: theme.utm_content, attempt, planned_publish_at: publishAt.toISOString(),
    structure: 'cut_a_runway_no_props + cut_b_real_ui_screenshot', spoken_line: theme.spoken_line
  });
  return [
    `INSERT OR IGNORE INTO runway_generation_jobs (job_id,post_id,request_fingerprint,status,recipe,recipe_version,character_image_url,product_image_url,duration_seconds,ratio,audio,product_info,user_concept,caption,link,expected_credits,rights_confirmed,ai_disclosure_confirmed,max_attempts,qa_status,scheduled_at,created_at,updated_at) VALUES (${[
      sqlText(jobId), sqlText(postId), sqlText(sha256Hex(jobId + userConcept)), "'APPROVED'", "'product_ugc'", "'2026-06'",
      sqlText(themes.character_image_url), sqlText(themes.product_image_url), String(duration), sqlText(themes.ratio), '1',
      sqlText(themes.product_info), sqlText(userConcept), sqlText(caption), sqlText(link), String(credits), '1', '1', '1', "'PENDING'",
      sqlText(ts), sqlText(ts), sqlText(ts)
    ].join(',')});`,
    `INSERT OR IGNORE INTO runway_approval_grants (grant_id,job_id,granted_by,scope,granted_at) VALUES (${[
      sqlText(`${jobId}-grant`), sqlText(jobId), "'USER_EXPLICIT_2026-09-06_AUTO_REEL'",
      "'MONTHLY_6000_CREDITS_AUTO_QA_PIPELINE'", sqlText(ts)
    ].join(',')});`,
    `INSERT OR IGNORE INTO runway_audit_log (audit_id,job_id,event,detail,created_at) VALUES (${[
      sqlText(`${jobId}-job-approved`), sqlText(jobId), "'JOB_APPROVED'", sqlText(detail), sqlText(ts)
    ].join(',')});`
  ].join('\n');
}

// themes.json では改行を「|」で書く（JSON にバックスラッシュを持ち込まない）
export function assText(text) {
  return String(text || '').split('|').join(ASS_NL);
}

function assTime(seconds) {
  const total = Math.max(0, Number(seconds) || 0);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = (total % 60).toFixed(2).padStart(5, '0');
  return `${h}:${String(m).padStart(2, '0')}:${s}`;
}

const ASS_NL = String.fromCharCode(92) + 'N'; // ass の改行。パッチ搬送でバックスラッシュ2連を避ける
// 2026-11-21 大隆さん「明るい BGM や文字表示。若くて明るい感じ」: 字幕・CTA はぽんっと弾んで出る（拡大 80%→108%→100%・フェード）。
// 色は明るいピンクの帯に白文字（字幕）、黄色の帯に濃い文字（CTA）、紫のブランド帯、コーラルの URL。
// BorderStyle 3（帯）の帯の色は OutlineColour で決まる（BackColour ではない）。
const ASS_BS = String.fromCharCode(92);
export function assPop(text) {
  const b = ASS_BS;
  return `{${b}fad(120,150)${b}fscx80${b}fscy80${b}t(0,140,${b}fscx108${b}fscy108)${b}t(140,240,${b}fscx100${b}fscy100)}${text}`;
}
const ASS_HEADER = `[Script Info]
ScriptType: v4.00+
PlayResX: 720
PlayResY: 1280
ScaledBorderAndShadow: yes
WrapStyle: 2

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Brand,Noto Sans CJK JP,31,&H00FFFFFF,&H00FFFFFF,&H00F23F7B,&H604C1D95,-1,0,0,0,100,100,0,0,3,17,0,8,28,28,42,1
Style: Disclosure,Noto Sans CJK JP,19,&H00FFFFFF,&H00FFFFFF,&H00000000,&H70351A5F,0,0,0,0,100,100,0,0,3,11,0,8,28,28,101,1
Style: Subtitle,Noto Sans CJK JP,48,&H00FFFFFF,&H00FFFFFF,&H009A4BFF,&H109A4BFF,-1,0,0,0,100,100,0,0,3,18,0,2,42,42,174,1
Style: Cta,Noto Sans CJK JP,38,&H00402A00,&H00402A00,&H0000D8FF,&H0000D8FF,-1,0,0,0,100,100,0,0,3,18,0,2,42,42,230,1
Style: Url,Noto Sans CJK JP,40,&H00FFFFFF,&H00FFFFFF,&H007357FF,&H90FF5773,-1,0,0,0,100,100,0,0,3,14,0,2,42,42,118,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
`;

// カットA（Runway 生成 8秒）: ブランド帯・AI表記・固定セリフの字幕。
export function buildAssCutA(theme, duration) {
  const lines = [
    `Dialogue: 0,${assTime(0)},${assTime(duration)},Brand,,0,0,0,,HOSHILU  |  hoshilu.app`,
    `Dialogue: 0,${assTime(0)},${assTime(duration)},Disclosure,,0,0,0,,AI生成・AI加工映像`
  ];
  for (const sub of theme.subtitles || []) {
    lines.push(`Dialogue: 0,${assTime(sub.start)},${assTime(Math.min(sub.end, duration))},Subtitle,,0,0,0,,${assPop(assText(sub.text))}`);
  }
  return `${ASS_HEADER}${lines.join('\n')}\n`;
}

// カットB（実画面 6秒）: 実際の hoshilu.app のスクリーンショットに CTA と URL。
// 2026-11-25: 楽しい型（theme.layout === 'actress_first'）は女優が話したあと、最後に短くホシルの画面と URL だけ。
// 案内は theme.ui_caption の 1 行だけ（希望価格の登録案内は出さない）。
export const ACTRESS_FIRST_END_SECONDS = 3;
export function isActressFirst(theme) {
  return theme?.layout === 'actress_first';
}
export function cutBSeconds(theme, fallback = 6) {
  return isActressFirst(theme) ? ACTRESS_FIRST_END_SECONDS : fallback;
}

export function buildAssCutB(themes, duration, theme = null) {
  const cta = isActressFirst(theme) && theme.ui_caption ? assText(theme.ui_caption) : `${assText(themes.ui_caption)}${ASS_NL}${themes.cta}`;
  const lines = [
    `Dialogue: 0,${assTime(0)},${assTime(duration)},Brand,,0,0,0,,HOSHILU  |  hoshilu.app`,
    `Dialogue: 0,${assTime(0)},${assTime(duration)},Disclosure,,0,0,0,,実際の画面（AI生成ではありません）`,
    `Dialogue: 0,${assTime(0.2)},${assTime(duration)},Cta,,0,0,0,,${assPop(cta)}`,
    `Dialogue: 0,${assTime(0.2)},${assTime(duration)},Url,,0,0,0,,hoshilu.app`
  ];
  return `${ASS_HEADER}${lines.join('\n')}\n`;
}

// 2026-10-23 大隆さん「女優が説明しながらスマホ映像をメインで、価格履歴の画面を案内しよう。最後に女優が出てくる構成」:
// 生成 8 秒の声はそのまま使い、最後の字幕（start）までは実際の HOSHILU の画面（録画）に声を重ね、最後の字幕から女優を出す。
//   [画面 INTRO 秒（無音）] → [画面＋声 0..split] → [女優 split..duration（声と口が合う）] → [女優の最後の絵で HOLD 秒、CTA・URL]
export const VOICEOVER_INTRO_SECONDS = 1;
export const VOICEOVER_HOLD_SECONDS = 1.5;
export function voiceoverPlan(theme, duration, { intro = VOICEOVER_INTRO_SECONDS, hold = VOICEOVER_HOLD_SECONDS } = {}) {
  // 楽しい型は画面の録画を使わない（女優 → 最後に短い画面と URL）
  if (isActressFirst(theme)) return null;
  const subs = Array.isArray(theme?.subtitles) ? theme.subtitles : [];
  const last = subs.at(-1);
  const split = Number(last?.start);
  // 女優の出番が短すぎる・長すぎる型は使わない（従来の構成に戻す）
  if (!(split >= 3 && duration - split >= 1.5 && duration - split <= 4)) return null;
  return { intro, split, duration, hold, screen: intro + split, actress: duration - split, total: intro + duration + hold };
}

// 画面の部分（実際の HOSHILU の画面 + AI の声）: ブランド帯・「画面は実際の HOSHILU／声は AI」・最後以外の字幕（intro 分ずらす）
export function buildAssVoiceoverScreen(theme, plan) {
  const lines = [
    `Dialogue: 0,${assTime(0)},${assTime(plan.screen)},Brand,,0,0,0,,HOSHILU  |  hoshilu.app`,
    `Dialogue: 0,${assTime(0)},${assTime(plan.screen)},Disclosure,,0,0,0,,実際の画面（声はAI生成）`
  ];
  for (const sub of theme.subtitles || []) {
    if (sub.start >= plan.split) continue;
    lines.push(`Dialogue: 0,${assTime(plan.intro + sub.start)},${assTime(plan.intro + Math.min(sub.end, plan.split))},Subtitle,,0,0,0,,${assPop(assText(sub.text))}`);
  }
  return `${ASS_HEADER}${lines.join('\n')}\n`;
}

// 女優の部分: ブランド帯・AI表記・最後の字幕。最後の絵で止めて CTA と URL
export function buildAssVoiceoverActress(theme, themes, plan) {
  const end = plan.actress + plan.hold;
  const lines = [
    `Dialogue: 0,${assTime(0)},${assTime(end)},Brand,,0,0,0,,HOSHILU  |  hoshilu.app`,
    `Dialogue: 0,${assTime(0)},${assTime(end)},Disclosure,,0,0,0,,AI生成・AI加工映像`
  ];
  for (const sub of theme.subtitles || []) {
    if (sub.start < plan.split) continue;
    lines.push(`Dialogue: 0,${assTime(sub.start - plan.split)},${assTime(Math.min(sub.end, plan.duration) - plan.split)},Subtitle,,0,0,0,,${assPop(assText(sub.text))}`);
  }
  // セラー向けの型は theme.ui_caption（「ショップ・セラーの方は…」）。ユーザー向けは共通の案内
  lines.push(`Dialogue: 0,${assTime(plan.actress)},${assTime(end)},Cta,,0,0,0,,${assPop(assText(theme.ui_caption || themes.ui_caption))}`);
  lines.push(`Dialogue: 0,${assTime(plan.actress)},${assTime(end)},Url,,0,0,0,,hoshilu.app`);
  return `${ASS_HEADER}${lines.join('\n')}\n`;
}

// 画面の録画で開く場所。ユーザー向けは商品ページ（今の価格と価格の記録のグラフ）、セラー向けは出品者向けページ。
export function voiceoverScreenPath(theme, topDropHref = '') {
  if (theme?.screen_path) return String(theme.screen_path);
  if (theme?.audience === 'seller') return '/for-sellers';
  return /^\/product\?key=/u.test(String(topDropHref)) ? String(topDropHref) : '/media/price-drops';
}

// 2026-10-23 大隆さん「価格履歴グラフが出てきてない」: theme.screen_then_product の型（セラー向け）は、
// 出品者向けページのあとに、お客さまが見る商品ページの価格グラフを続ける。商品ページが取れない日は 1 画面のまま
export function voiceoverSecondScreen(theme, topDropHref = '') {
  if (!theme?.screen_then_product) return '';
  return /^\/product\?key=/u.test(String(topDropHref)) ? String(topDropHref) : '';
}

// 1 画面目の秒数: 無音の最初 + 最初の字幕の終わりまで（2 画面目は 1.5 秒以上残す）
export function voiceoverScreenSplit(theme, plan) {
  const end = Number(theme?.subtitles?.[0]?.end);
  const first = plan.intro + (Number.isFinite(end) ? end : plan.split / 2);
  return Math.min(Math.max(2, first), plan.screen - 1.5);
}

// 音声の自動QA: Whisper の書き起こしと固定セリフの一致率（記号・空白・長音差を無視）。
export function normalizeJa(text) {
  return String(text || '')
    .normalize('NFKC')
    .replace(/[\s、。，．,.!?！？「」『』（）()…・〜~ー－\-]/g, '')
    .toLowerCase();
}

export function similarity(a, b) {
  const x = normalizeJa(a);
  const y = normalizeJa(b);
  if (!x.length || !y.length) return 0;
  // 2-gram Dice 係数（漢字/かな表記ゆれに強い）
  const grams = (s) => { const out = new Map(); for (let i = 0; i < s.length - 1; i += 1) { const g = s.slice(i, i + 2); out.set(g, (out.get(g) || 0) + 1); } return out; };
  const gx = grams(x); const gy = grams(y);
  let shared = 0;
  for (const [g, n] of gx) shared += Math.min(n, gy.get(g) || 0);
  const total = (x.length - 1) + (y.length - 1);
  return total > 0 ? (2 * shared) / total : 0;
}

export function evaluateTranscript(transcript, theme, themes, { minSimilarity = 0.45 } = {}) {
  const score = similarity(transcript, theme.spoken_line);
  const normalized = normalizeJa(transcript);
  const forbidden = (themes.forbidden_spoken || []).filter((word) => normalized.includes(normalizeJa(word)));
  return { ok: score >= minSimilarity && forbidden.length === 0, score: Number(score.toFixed(3)), forbidden, min_similarity: minSimilarity };
}

// Google Cloud Vision FACE_DETECTION の結果（フレームごと）を判定する。
// 各フレームで顔がちょうど1つ、検出信頼度が高く、ぼけていないこと。
export function evaluateFaces(frames, { minConfidence = 0.7, minPassRatio = 0.8 } = {}) {
  const bad = new Set(['LIKELY', 'VERY_LIKELY']);
  const details = frames.map((frame, index) => {
    const faces = Array.isArray(frame?.faceAnnotations) ? frame.faceAnnotations : [];
    const safe = frame?.safeSearchAnnotation || {};
    const problems = [];
    if (faces.length !== 1) problems.push(`faces=${faces.length}`);
    const face = faces[0];
    if (face && Number(face.detectionConfidence || 0) < minConfidence) problems.push(`confidence=${face.detectionConfidence}`);
    if (face && bad.has(face.blurredLikelihood)) problems.push('blurred');
    if (bad.has(safe.adult) || bad.has(safe.racy) || bad.has(safe.violence)) problems.push('safe_search');
    return { frame: index, ok: problems.length === 0, problems };
  });
  const passed = details.filter((d) => d.ok).length;
  const safeSearchFail = details.some((d) => d.problems.includes('safe_search'));
  return { ok: !safeSearchFail && frames.length > 0 && passed / frames.length >= minPassRatio, passed, total: frames.length, details };
}

// 2026-09-08 大隆さん指摘（実際に公開してしまった）: 生成映像の中でスマホ画面に
// 崩れた日本語が並び、それが Instagram と X に出た。themes.json の concept_rules は
// 「画面内の文字・UI・字幕・テロップは一切生成しない」と既に指示していたが、
// **動画モデルは否定指示を守らない**。指示だけでは防げないので、機械で弾く。
//
// 判定は「後処理前の生成映像（カットA）」のフレームに対して行う。こちらの焼き込み
// 字幕は後工程で足すので、ここで文字が出る＝モデルが勝手に作った文字。
// 服の柄などを誤検出しないよう、少しだけ許容する（1フレーム2文字まで・合計3文字まで）。
export const GENERATED_TEXT_MAX_CHARS_PER_FRAME = 2;
export const GENERATED_TEXT_MAX_CHARS_TOTAL = 3;
export function evaluateGeneratedText(frames, {
  maxPerFrame = GENERATED_TEXT_MAX_CHARS_PER_FRAME,
  maxTotal = GENERATED_TEXT_MAX_CHARS_TOTAL
} = {}) {
  let total = 0;
  const details = (Array.isArray(frames) ? frames : []).map((frame, index) => {
    // fullTextAnnotation.text か textAnnotations[0].description に全文が入る
    const text = String(frame?.fullTextAnnotation?.text
      || frame?.textAnnotations?.[0]?.description || '')
      .replace(/\s+/gu, '');
    total += text.length;
    return { frame: index, chars: text.length, ok: text.length <= maxPerFrame };
  });
  const ok = details.every((d) => d.ok) && total <= maxTotal;
  return { ok, total, details };
}

export function parseVolume(stderrText) {
  const match = /mean_volume:\s*(-?[\d.]+) dB/.exec(String(stderrText || ''));
  return match ? Number(match[1]) : Number.NEGATIVE_INFINITY;
}

export function d1Rows(json) {
  const data = typeof json === 'string' ? JSON.parse(json) : json;
  return (Array.isArray(data) ? data : [data]).flatMap((x) => x?.results || x?.result?.results || []);
}

// xEnabled=false（2026-10-10 大隆さん決定で X 停止中）は X 行を作らない。後で X を再開した時に古い行が遅れて出るのを防ぐ。
export function buildApprovalSql({ jobId, postId, storageKey, sizeBytes, sha256, publishAt, evidence, now, xEnabled = true }) {
  const ts = now.toISOString();
  const detail = JSON.stringify({
    checks: REQUIRED_QA_CHECKS, candidate_sha256: sha256, scheduled_at: publishAt.toISOString(),
    reviewed_by_owner_in_chat: false, automated: true, evidence
  });
  const statements = [
    `UPDATE runway_generation_jobs SET storage_key=${sqlText(storageKey)},storage_etag=NULL,storage_size_bytes=${Number(sizeBytes)},storage_content_type='video/mp4',status='APPROVED_FOR_POST',qa_status='PASSED',updated_at=${sqlText(ts)} WHERE job_id=${sqlText(jobId)} AND status IN ('GENERATED_REVIEW_REQUIRED','APPROVED_FOR_POST') AND rights_confirmed=1 AND ai_disclosure_confirmed=1;`,
    `INSERT OR IGNORE INTO runway_audit_log (audit_id,job_id,attempt_id,event,detail,created_at) VALUES (${sqlText(`qa-approved-${jobId}-${sha256}`)},${sqlText(jobId)},'','QA_APPROVED_FOR_POST',${sqlText(detail)},${sqlText(ts)});`,
    `UPDATE social_post_queue SET status='APPROVED',scheduled_at=${sqlText(publishAt.toISOString())},approved_at=${sqlText(ts)},last_error='',updated_at=${sqlText(ts)} WHERE post_id=${sqlText(postId)} AND platform='INSTAGRAM' AND status='REVIEW_REQUIRED' AND external_post_id='' AND platform_job_id='' AND published_at='' AND EXISTS (SELECT 1 FROM runway_generation_jobs WHERE job_id=${sqlText(jobId)} AND post_id=${sqlText(postId)} AND status='APPROVED_FOR_POST' AND qa_status='PASSED' AND storage_key=${sqlText(storageKey)});`,
    `INSERT INTO social_post_queue (post_id,platform,campaign_id,content_id,caption,link,media_url,scheduled_at,status,affiliate,created_at,updated_at,approved_at) SELECT ${sqlText(`${postId}-x`)},'X',campaign_id,content_id,caption,link,media_url,${sqlText(publishAt.toISOString())},'APPROVED',affiliate,${sqlText(ts)},${sqlText(ts)},${sqlText(ts)} FROM social_post_queue WHERE post_id=${sqlText(postId)} AND status='APPROVED' AND NOT EXISTS (SELECT 1 FROM social_post_queue x WHERE x.post_id=${sqlText(`${postId}-x`)} OR (x.platform='X' AND x.content_id=${sqlText(jobId)} AND (x.status IN ('APPROVED','PUBLISHING','PUBLISHED') OR x.external_post_id<>'')));`
  ];
  return (xEnabled ? statements : statements.slice(0, 3)).join('\n');
}

export function buildRejectSql({ jobId, postId, reason, now }) {
  const ts = now.toISOString();
  const detail = JSON.stringify({ automated: true, reason: String(reason).slice(0, 1500) });
  return [
    `UPDATE runway_generation_jobs SET status='FAILED_FINAL',qa_status='FAILED',last_error_code='AUTO_QA_FAILED',last_error_stage='auto_qa',last_error_detail=${sqlText(String(reason).slice(0, 1000))},updated_at=${sqlText(ts)} WHERE job_id=${sqlText(jobId)} AND status='GENERATED_REVIEW_REQUIRED';`,
    `UPDATE social_post_queue SET status='CANCELLED',last_error='AUTO_QA_FAILED',updated_at=${sqlText(ts)} WHERE post_id=${sqlText(postId)} AND status='REVIEW_REQUIRED';`,
    `INSERT OR IGNORE INTO runway_audit_log (audit_id,job_id,attempt_id,event,detail,created_at) VALUES (${sqlText(`qa-rejected-${jobId}`)},${sqlText(jobId)},'','QA_REJECTED_AUTO',${sqlText(detail)},${sqlText(ts)});`
  ].join('\n');
}

// 2026-09-06 大隆さん決定: 月・水・土の 20:15 JST は Runway 新規生成 Reel に置き換える。
// 同じ枠の「AI女優 日次リール（既存素材の再構成、campaign hoshilu-ai-actress-daily-v1）」を
// 投稿前に CANCELLED にする。すでに投稿処理に入った行（PUBLISHING/PUBLISHED）は触らない。
export function buildReplaceDailyReelSql({ postIds, replacedBy, now }) {
  const ts = now.toISOString();
  return postIds.map((postId) => `UPDATE social_post_queue SET status='CANCELLED',last_error=${sqlText(`replaced_by:${replacedBy}`)},updated_at=${sqlText(ts)} WHERE post_id=${sqlText(postId)} AND platform='INSTAGRAM' AND campaign_id='hoshilu-ai-actress-daily-v1' AND status='APPROVED' AND external_post_id='' AND platform_job_id='';`).join('\n');
}

// 2026-11-21 大隆さん「明るい BGM」: 著作権のある曲は使わず、その場で作る明るいループ（120 BPM、C→G→Am→F の和音を弾く音＋
// ベース＋裏拍の小さなハイハット）。44.1kHz ステレオ WAV。声の下で小さく流し、声がある所では自動で下げる（合成側）。
export const BGM_PY = `
import sys, wave
import numpy as np
out, seconds = sys.argv[1], float(sys.argv[2])
sr = 44100
n = int(sr * seconds)
t = np.arange(n) / sr
beat = 0.5
chords = [(261.63, 329.63, 392.00), (196.00, 246.94, 293.66), (220.00, 261.63, 329.63), (174.61, 220.00, 261.63)]
idx = (np.floor(t / (beat * 4)).astype(int)) % 4
y = np.zeros(n)
step = beat / 2
env = np.exp(-7.0 * np.mod(t, step))
for k in range(3):
    f = np.array([chords[i][k] for i in idx])
    y += 0.16 * env * (np.sin(2 * np.pi * f * t) + 0.3 * np.sin(4 * np.pi * f * t))
root = np.array([chords[i][0] / 2 for i in idx])
y += 0.22 * np.exp(-6.0 * np.mod(t, beat)) * np.sin(2 * np.pi * root * t)
rng = np.random.default_rng(7)
hat = rng.uniform(-1, 1, n) * np.exp(-60.0 * np.mod(t + beat / 2, beat))
y += 0.05 * hat
fade = np.minimum(1.0, np.minimum(t / 0.4, (seconds - t) / 0.8))
y = y * np.clip(fade, 0, 1)
y = y / max(1e-6, np.max(np.abs(y))) * 0.8
pcm = (np.stack([y, y], axis=1) * 32767).astype('<i2')
with wave.open(out, 'wb') as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(sr); w.writeframes(pcm.tobytes())
`;

// 声（[voice]）の下に BGM（入力番号 bgmIndex）を重ねる filter。声がある所は sidechaincompress で BGM を下げる。
export function bgmMixFilter(voiceLabel, bgmIndex, outLabel, { level = 0.22 } = {}) {
  return [
    `[${voiceLabel}]asplit=2[vmix][vkey]`,
    `[${bgmIndex}:a]aresample=44100,aformat=sample_fmts=fltp:channel_layouts=stereo,volume=${level}[bgraw]`,
    '[bgraw][vkey]sidechaincompress=threshold=0.02:ratio=6:attack=15:release=350[bgduck]',
    `[vmix][bgduck]amix=inputs=2:duration=first:normalize=0[${outLabel}]`
  ].join(';');
}
