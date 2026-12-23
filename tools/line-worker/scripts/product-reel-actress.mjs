// 商品紹介リールの「動く AI 女優」のカット（受信箱 2026-12-17-cowork-product-reels-ai-actress.md・…-today.md）。
// scripts/product-reel.mjs から使う。Runway の生成は既存の仕組み（runway_generation_jobs に APPROVED で入れる →
// Worker の 15 分 cron が Runway に出す → R2 に置いて GENERATED_REVIEW_REQUIRED）をそのまま使う。
//
// 決まり（大隆さん・統括 12/17）
// - 許可は ops/social/product-reel-settings.json の ai_actress（火・金の楽しいリールの fun_reels_enabled とは別）。
//   kill_switch=1・月の上限・この試しの上限（max_jobs）のどれかに当たれば作らない（0 円版で出す）。kill_switch は触らない。
// - 女優に数字・商品名・ブランド名・サービス名・「使ってみた」「効果あった」「おすすめ」を言わせない。数字と名前は字幕。
// - 商品を持たせない・AI に商品を描かせない（themes.json の concept_rules: 小道具なし・画面のある機器なし・文字なし）。
//   商品は本物の写真を後から合成する。
// - 生成した映像は既存の検査（顔・生成された文字・セリフの読み違い）を通す。落ちたら 1 回だけ作り直し、それも落ちたら 0 円版。
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { productReelCategory, weakPriceGap } from './product-reel-lib.mjs';
import { buildJobSql, buildPostId, calculateProductUgcCredits, evaluateFaces, evaluateGeneratedText, evaluateTranscript, runwayGenerationPaused } from './auto-runway-reel-lib.mjs';

// 統括 12/18（…-product-reels-grow.md）: 女優が話すのは最初の 5.5 秒（12 秒の動画の 0–5.5 秒）。最後の 3 秒は同じ映像の終わりの部分（声なし）
export const ACTRESS_SECONDS = 5.5;
// 声がはっきり台本どおりか（商品紹介リール用。楽しいリールの検査より厳しい）
//   一致度 0.7 以上／台本に無い言葉が多すぎない（聞き取った文字数が台本の 1.3 倍まで）／6.4 秒までに言い終わる（女優の部分は最大 6.5 秒）
export const CLEAR_SPEECH = Object.freeze({ minSimilarity: 0.7, maxLengthRatio: 1.3, maxEnd: 6.4 });
const kanaLength = (text) => String(text || '').normalize('NFKC').replace(/[\s、。！？!?,.・「」…ー〜]/gu, '').length;
export function clearSpeech(transcript = {}, line = '', score = 0) {
  const problems = [];
  if (!(Number(score) >= CLEAR_SPEECH.minSimilarity)) problems.push('speech_unclear');
  const ratio = kanaLength(line) ? kanaLength(transcript.text) / kanaLength(line) : 0;
  if (ratio > CLEAR_SPEECH.maxLengthRatio) problems.push('speech_extra_words');
  const end = Number(transcript.end) || 0;
  if (!(end > 0) || end > CLEAR_SPEECH.maxEnd) problems.push('speech_too_long');
  return { ok: problems.length === 0, problems, score: Number(score) || 0, length_ratio: Number(ratio.toFixed(2)), end };
}

// 女優の部分の長さ: 話し終わり＋0.3 秒（4.5〜6.5 秒の間）。聞き取れなかった時は 5.5 秒
export function actressHookSeconds(speechEnd = 0) {
  const end = Number(speechEnd) || 0;
  if (!(end > 0)) return ACTRESS_SECONDS;
  return Math.round(Math.min(6.5, Math.max(4.5, end + 0.3)) * 30) / 30;
}
const WEEKDAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

// その日（JST の日付）が AI 女優の日か。extraDates は「今週は木曜を足す」のような追加の日（settings.ai_actress.extra_dates）
export function actressDay(settings = {}, date = '') {
  const config = settings?.ai_actress || {};
  if (config.enabled !== true) return { ok: false, reason: 'AI_ACTRESS_DISABLED' };
  if (config.trial_from && date < config.trial_from) return { ok: false, reason: 'BEFORE_TRIAL' };
  if (config.trial_to && date > config.trial_to) return { ok: false, reason: 'AFTER_TRIAL' };
  const weekday = WEEKDAYS[new Date(`${date}T00:00:00Z`).getUTCDay()];
  const extra = Array.isArray(config.extra_dates) ? config.extra_dates : [];
  if (!(config.weekdays || []).includes(weekday) && !extra.includes(date)) return { ok: false, reason: `NOT_ACTRESS_DAY_${weekday}` };
  return { ok: true };
}

// 女優のセリフ（数字・商品名・ブランド名・サービス名を入れない。体験・効能・推奨・急がせる言い方もしない）。
// 大隆さん 12/18「AI女優の言葉や行動は毎回同じはやめてね」＋統括 12/18「セリフを商品の種類ごとに」:
// 「種類ごとの言い出し」＋「値段の型ごとの言い終わり」を組み合わせ、日付で選び、直近の回と同じものは避ける。
// どれも 5.5 秒で言い切れる長さ（28 字前後まで）。
export const ACTRESS_OPENERS = Object.freeze({
  beauty: ['これ、気になってた！', 'ねえ、これ知ってる？', 'これ、ずっと見てたの！'],
  appliance: ['冬、これ欲しくない？', 'これ、うちにも欲しい！', 'ねえ、これ気にならない？'],
  fashion: ['これ、かわいくない？', 'これ、気になってた！', 'ねえ、これ見て！'],
  food: ['これ、気になってた！', 'ねえ、これ知ってる？', 'これ、見つけちゃった！'],
  other: ['これ、気になってた！', 'ねえ、これ知ってる？', 'これ、見つけちゃった！'],
  seen: ['これ、SNSで見たやつ！', 'あ、これSNSで見かけた！']
});
export const ACTRESS_ENDINGS = Object.freeze({
  two: ['お店で値段がちがうの！', '値段、お店でちがうんだって！', 'どのお店がいいか、見てみて！'],
  drop: ['前より安くなってるの！', 'いま値下がりしてるよ！'],
  plain: ['いまの値段、見てみて！', 'どこで買えるか、見てみて！', 'いまの値段、チェックしてみて！']
});
// 「冬、」で始まる言い出しは冬（12〜2 月）だけ
const inSeason = (opener, date) => !opener.startsWith('冬') || /-(12|01|02)-/u.test(`${date}-`.slice(4, 8));
export function actressLineOptions(pick = {}, date = '') {
  // 差が小さい時（300 円未満か 3% 未満）は「お店で値段がちがう」と言わない（統括 12/18）
  const two = Array.isArray(pick.offers) && pick.offers.length > 1 && !weakPriceGap(pick);
  const ending = two ? 'two' : pick.type === 'price_drop' ? 'drop' : 'plain';
  const openers = [...ACTRESS_OPENERS[productReelCategory(pick)], ...(pick.seen_on ? ACTRESS_OPENERS.seen : [])].filter((opener) => inSeason(opener, date));
  return openers.flatMap((opener) => ACTRESS_ENDINGS[ending].map((end) => `${opener}${end}`));
}
// 以前の型ごとの言い方（テスト・記録の互換のため残す）
export const ACTRESS_LINES = Object.freeze({
  two_seen: actressLineOptions({ offers: [1, 2], seen_on: 'x' }, '2026-06-01'),
  two: actressLineOptions({ offers: [1, 2] }, '2026-06-01'),
  drop: actressLineOptions({ type: 'price_drop' }, '2026-06-01'),
  seen: actressLineOptions({ seen_on: 'x' }, '2026-06-01'),
  plain: actressLineOptions({}, '2026-06-01')
});

// 行動（場所・しぐさ）と服。どれも「両手に何も持たない・画面のある機器なし・文字なし」（themes.json の concept_rules と同じ）。
// 商品の写真は映像の下の方に後から重ねるので、下を指すしぐさも入れる（「画面」という言葉は機器と取り違えるので使わない）。
export const ACTRESS_ACTIONS = Object.freeze([
  '明るい自然光の部屋で、カメラの方を向き、少し驚いた笑顔から楽しそうに話し始める。胸の前で手のひらを見せる小さな身振り。',
  '明るい自然光のリビングでソファに座り、カメラの方を向いて笑顔で楽しそうに話す。話しながら小さくうなずく。',
  '窓辺のやわらかい光の中で、横を向いていた状態からカメラの方へ振り向き、目を丸くしてから笑顔で話す。',
  '明るいキッチンのカウンターの前で、内緒話をするように口元に片手を添えてから、ぱっと笑顔になって話す。',
  '明るい廊下でカメラの方へ二、三歩近づき、軽く手を振ってから立ち止まって話す。',
  '何も置いていない木の机に座り、頬づえをついた状態から身を乗り出して、わくわくした表情で話す。',
  '明るい部屋に立ち、胸の前で一度だけ軽く手をたたいてから、明るい笑顔で話す。',
  'カメラに近い位置で、首を少しかしげてから、話しながら自分の手前の下の方を指さす。'
]);
export const ACTRESS_OUTFITS = Object.freeze([
  'ベージュの無地のニット', '白い無地のシャツ', 'くすみピンクの無地のカーディガン', 'ネイビーの無地のトップス', 'ライトグリーンの無地のニット', 'グレーの無地のパーカー'
]);

function lineKind(pick = {}) {
  const two = Array.isArray(pick.offers) && pick.offers.length > 1;
  if (two) return pick.seen_on ? 'two_seen' : 'two';
  if (pick.type === 'price_drop') return 'drop';
  return pick.seen_on ? 'seen' : 'plain';
}

// 日付から決まる位置（同じ日に作り直しても同じ選び）
function seedOf(text) {
  let h = 2166136261;
  for (const ch of String(text)) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619) >>> 0; }
  return h;
}
// pool を seed の位置から順に見て、recent（直近に使ったもの・新しい順）に無いものを返す。
// 全部使っていれば、いちばん前に使ったもの（recent の後ろの方）から選ぶ
export function pickVaried(pool = [], seed = 0, recent = [], skip = 0) {
  if (!pool.length) return '';
  const order = pool.map((_, index) => pool[(seed + index) % pool.length]);
  const lastUsed = (item) => { const index = recent.indexOf(item); return index < 0 ? Infinity : index; };
  const list = [...order].sort((a, b) => lastUsed(b) - lastUsed(a));
  return list[skip % list.length];
}

export function actressLine(pick = {}, { date = pick.date || '', recent = [] } = {}) {
  return pickVaried(actressLineOptions(pick, date), seedOf(`${date}:line:${lineKind(pick)}:${productReelCategory(pick)}`), recent);
}

export const ACTRESS_FORBIDDEN = Object.freeze(['使ってみた', '使った', '効果', '効く', 'おすすめ', 'オススメ', '最安', '円', 'ホシル', 'HOSHILU', 'いまのうち', '今だけ', '急いで']);

// recent: 直近の回（ops/social/product-reels/*.json の actress）で使ったセリフ・行動・服
export function actressTheme(pick = {}, { date = pick.date || '', recent = {} } = {}) {
  const spokenLine = actressLine(pick, { date, recent: recent.lines || [] });
  const seed = seedOf(`${date}:action`);
  const outfit = pickVaried(ACTRESS_OUTFITS, seedOf(`${date}:outfit`), recent.outfits || []);
  // 1 回目と作り直し（2 回目）は別の行動にする
  const actions = [0, 1].map((skip) => pickVaried(ACTRESS_ACTIONS, seed, recent.actions || [], skip));
  return {
    spoken_line: spokenLine,
    actions,
    outfit,
    // 統括 12/18: 最初の 1 秒は驚いた顔のアップ。セリフは最初の 5 秒で言い終え、最後は口を閉じて笑顔（この部分を動画の最後の CTA に使う）
    scenes: actions.map((action) => `最初の1秒は驚いた顔のアップ（顔が大きく映る）。許諾済みの女性（参照画像と同じ人物）が${outfit}を着て、両手に何も持たず、${action}セリフは最初の5秒で言い終え、そのあとは口を閉じて笑顔でうなずき、小さく手を振る。セリフの前後に、ほかの言葉・あいさつ・独り言・声を出さない。`),
    caption: 'PR｜商品紹介リールの冒頭カット（この動画はAI生成・AI加工映像です）※AI生成',
    utm_content: 'product_reel_actress',
    link_path: '/'
  };
}

// buildUserConcept（auto-runway-reel-lib.mjs）が入れた「一字一句そのまま話す:「…」」からセリフを取り出す
export function spokenLineFromConcept(concept = '') {
  return /一字一句そのまま話す:「([^」]{1,80})」/u.exec(String(concept || ''))?.[1] || '';
}

// 統括 12/18: 月・水・金の AI 女優版は、試しの期間の AI 女優の日を数えて、交互に夜 21:45 JST と昼 12:15 にする（2 週間で半分ずつ）。
// 12/17（1 本目・夜）を 1 本目として、奇数本目が夜。settings.ai_actress.night_slot が false なら昼だけ
export function nightSlotDay(settings = {}, date = '') {
  const config = settings?.ai_actress || {};
  if (config.night_slot === false || !actressDay(settings, date).ok) return false;
  let count = 0;
  for (let day = new Date(`${config.trial_from || date}T00:00:00Z`); day.toISOString().slice(0, 10) <= date; day = new Date(day.getTime() + 86400000)) {
    if (actressDay(settings, day.toISOString().slice(0, 10)).ok) count += 1;
  }
  return count % 2 === 1;
}

// 統括 12/20（受信箱 2026-12-20-cowork-product-reels-improve.md 決定 3）: 0 円版も、期間中は 1 日おきに夜 21:45 JST。
// settings.zero_yen_night_slot = { enabled, from, to }。from の日を夜、次の日を昼、…と暦の日で交互（AI 女優版の日は nightSlotDay が決める）
export function zeroYenNightDay(settings = {}, date = '') {
  const config = settings?.zero_yen_night_slot || {};
  if (config.enabled !== true || !/^\d{4}-\d{2}-\d{2}$/u.test(String(date)) || !config.from || !config.to) return false;
  if (date < config.from || date > config.to) return false;
  const days = Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${config.from}T00:00:00Z`)) / 86400000);
  return days % 2 === 0;
}

export function actressJobId(date, attempt) {
  return `runway-auto-product-reel-${String(date).replaceAll('-', '')}-a${attempt}`;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function visionFrames(frames) {
  const key = process.env.GOOGLE_CLOUD_VISION_API_KEY || '';
  if (!key) return { skipped: 'GOOGLE_CLOUD_VISION_API_KEY missing' };
  const requests = frames.map((file) => ({ image: { content: readFileSync(file).toString('base64') }, features: [{ type: 'FACE_DETECTION', maxResults: 5 }, { type: 'SAFE_SEARCH_DETECTION' }, { type: 'TEXT_DETECTION' }] }));
  const response = await fetch(`https://vision.googleapis.com/v1/images:annotate?key=${encodeURIComponent(key)}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ requests }) });
  if (!response.ok) return { error: `vision http ${response.status}` };
  return { responses: (await response.json()).responses || [] };
}

// 12/20: 話し終わりは「最後の言葉の終わり」で測る（word_timestamps）。区切り（segment）の終わりは無音の所まで伸び、
// 12/21 の a1・a2 はどちらも 5.2 秒で言い終わっていたのに 7.0 秒と出て speech_too_long で落ちた（2 本とも作り直し扱い）。
// 言葉の時刻が取れない時だけ、区切りの終わりを使う。
export const TRANSCRIBE_PY = `
import json,sys,wave
import numpy as np
from faster_whisper import WhisperModel
with wave.open(sys.argv[1], "rb") as w:
    audio = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32) / 32768.0
model = WhisperModel("small", device="cpu", compute_type="int8")
segments, info = model.transcribe(audio, language="ja", beam_size=5, vad_filter=False, word_timestamps=True)
segments = list(segments)
words = [w for s in segments for w in (s.words or [])]
end = max([w.end for w in words] or [s.end for s in segments] or [0])
print(json.dumps({"text": "".join(s.text for s in segments), "end": end, "segment_end": max([s.end for s in segments] or [0])}, ensure_ascii=False))
`;

function transcribe(raw, dir, run) {
  const wav = path.join(dir, 'actress-speech.wav');
  // 12/18: 映像全体を聞き取り、話し終わりの時刻も返す（女優の部分を、話し終わりで切る。言葉の途中で切らない）
  run('ffmpeg', ['-y', '-v', 'error', '-i', raw, '-vn', '-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le', wav]);
  const result = spawnSync('python3', ['-c', TRANSCRIBE_PY, wav], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
  if (result.status !== 0) return { error: String(result.stderr || '').slice(-400) };
  return JSON.parse(String(result.stdout || '').trim().split('\n').pop());
}

async function checkCut(raw, dir, theme, themes, run) {
  const problems = [];
  const evidence = {};
  const frames = [];
  for (const t of [0.6, 2.0, 3.4, 4.8, 6.2]) {
    const file = path.join(dir, `actress-face-${t}.jpg`);
    run('ffmpeg', ['-y', '-v', 'error', '-ss', String(t), '-i', raw, '-frames:v', '1', '-q:v', '3', file]);
    frames.push(file);
  }
  const vision = await visionFrames(frames);
  if (vision.responses) {
    const faces = evaluateFaces(vision.responses);
    evidence.faces = { passed: faces.passed, total: faces.total };
    if (!faces.ok) problems.push('face_check');
    const text = evaluateGeneratedText(vision.responses);
    evidence.generated_text = text;
    if (!text.ok) problems.push('generated_text_detected');
  } else {
    evidence.faces = vision;
    problems.push('face_check_unavailable');
  }
  const transcript = transcribe(raw, dir, run);
  evidence.transcript = transcript;
  if (transcript.error) problems.push('speech_check_unavailable');
  else {
    const verdict = evaluateTranscript(transcript.text, theme, { ...themes, forbidden_spoken: [...(themes.forbidden_spoken || []), ...ACTRESS_FORBIDDEN] });
    evidence.speech = verdict;
    evidence.speech_end = Number(transcript.end) || 0;
    if (!verdict.ok) problems.push('speech_mismatch');
    // 12/19 大隆さん「声が途切れたり、何言ってるかわからない」: 12/18 の回は、セリフの前に台本に無い崩れた声（「あら、2月で…」）が
    // 2 秒入り、本来のセリフが 3 秒から始まって 5.5 秒で切れていた。それでも一致度 0.533 で通っていた（下限 0.45）。
    // 商品紹介リールでは、はっきり台本どおりで、切れ目（最大 6.5 秒）までに言い終わる回だけを使う
    const clear = clearSpeech(transcript, theme.spoken_line, verdict.score);
    evidence.speech_clear = clear;
    if (!clear.ok) problems.push(...clear.problems);
  }
  return { ok: problems.length === 0, problems, evidence };
}

// 1 本作る（作り直しは 1 回まで）。作れない・検査に落ちた時は { ok:false, reason } を返す（呼び出し側が 0 円版にする）。
export async function makeActressCut({ pick, date, settings, themes, d1, d1File, run, log, work, recent = {}, firstAttempt = 1, now = new Date(), pollMs = 30000, maxWaitMs = 40 * 60 * 1000 }) {
  const day = actressDay(settings, date);
  if (!day.ok) return { ok: false, reason: day.reason };
  if (runwayGenerationPaused(d1('SELECT enabled,kill_switch FROM runway_budget_policy WHERE policy_id=1;'))) return { ok: false, reason: 'RUNWAY_PAUSED_KILL_SWITCH' };
  const credits = calculateProductUgcCredits(Number(themes.duration_seconds || 8), themes.ratio);
  const month = now.toISOString().slice(0, 7);
  const used = Number(d1(`SELECT COALESCE(SUM(credits),0) AS credits FROM runway_cost_reservations WHERE scope='MONTH' AND period_key='${month}' AND status IN ('SETTLED','HELD');`)[0]?.credits || 0);
  const cap = Number(d1('SELECT monthly_cap_credits FROM runway_budget_policy WHERE policy_id=1;')[0]?.monthly_cap_credits || 0);
  // 12/24: 残高不足で Runway に出す前に止まった回（BUDGET_BLOCKED・費用 0）は、試しの本数に数えない。
  // 12/23 の a1・a2 が数えられ、9 本の枠が埋まって、チャージしても女優が作れなくなっていた
  const trialJobs = Number(d1("SELECT COUNT(*) AS n FROM runway_generation_jobs WHERE job_id LIKE 'runway-auto-product-reel-%' AND status<>'BUDGET_BLOCKED'")[0]?.n || 0);
  const maxJobs = Number(settings?.ai_actress?.max_jobs || 0);
  const theme = actressTheme(pick, { date, recent });
  // 作るのは 1 日 2 回まで（1 回目が検査に通れば 1 回だけ）。作り直し（--actress_from=3）は a3・a4
  const first = Math.max(1, Math.trunc(Number(firstAttempt) || 1));
  let created = 0;
  for (let attempt = first; attempt <= first + 1; attempt += 1) {
    const step = attempt - first + 1;
    const jobId = actressJobId(date, attempt);
    const existing = d1(`SELECT status,storage_key,user_concept FROM runway_generation_jobs WHERE job_id='${jobId}';`)[0];
    // 作ってある回を使い直す時は、その回が実際に話しているセリフで検査する（12/18: セリフの選び方を変えた後の作り直し）
    const spoken = existing ? spokenLineFromConcept(existing.user_concept) : '';
    if (spoken) theme.spoken_line = spoken;
    // 前の実行で検査に落とした回は飛ばして次へ（もう一度ダウンロード・検査しない）
    if (existing && ['FAILED_FINAL', 'REJECTED', 'CANCELLED'].includes(existing.status)) continue;
    if (!existing) {
      if (used + credits > cap) return { ok: false, reason: `RUNWAY_MONTH_CAP_${used}/${cap}` };
      if (trialJobs + created >= maxJobs) return { ok: false, reason: `AI_ACTRESS_TRIAL_CAP_${trialJobs}/${maxJobs}` };
      const publishAt = new Date(now.getTime() + 3 * 3600e3);
      d1File(buildJobSql({ themes, theme, jobId, dateKey: date.replaceAll('-', ''), attempt: step, now, publishAt }), `actress-job-${attempt}.sql`);
      created += 1;
      log('actress job queued', { job_id: jobId, credits, spoken_line: theme.spoken_line, action: theme.actions[step - 1], outfit: theme.outfit });
    }
    // Worker の cron が Runway に出して、R2 に置くまで待つ
    let row = existing;
    const started = Date.now();
    while (Date.now() - started < maxWaitMs) {
      row = d1(`SELECT status,storage_key,last_error_code FROM runway_generation_jobs WHERE job_id='${jobId}';`)[0];
      if (['GENERATED_REVIEW_REQUIRED', 'APPROVED_FOR_POST', 'PUBLISHED'].includes(row?.status) && row?.storage_key) break;
      if (['FAILED', 'FAILED_FINAL', 'REJECTED', 'BUDGET_BLOCKED', 'CANCELLED'].includes(row?.status)) break;
      await sleep(pollMs);
    }
    if (!row?.storage_key) { log('actress job not ready', { job_id: jobId, status: row?.status, error: row?.last_error_code }); if (attempt === first && row?.status && !['APPROVED', 'BUDGET_RESERVED', 'SUBMITTING', 'PROCESSING'].includes(row.status)) continue; return { ok: false, reason: `ACTRESS_NOT_READY_${row?.status || 'NONE'}` }; }
    const raw = path.join(work, `actress-${attempt}.mp4`);
    run('npx', ['--yes', 'wrangler@4.121.0', 'r2', 'object', 'get', `hoshilu-social-media/${row.storage_key}`, '--file', raw, '--remote']);
    const check = await checkCut(raw, work, theme, themes, run);
    log('actress qa', { job_id: jobId, ok: check.ok, problems: check.problems, speech: check.evidence.speech, faces: check.evidence.faces });
    // Worker が置いた確認待ちの行（hoshilu-runway-video）は、この素材を商品紹介リールに使うので出さない
    d1(`UPDATE social_post_queue SET status='CANCELLED',last_error='USED_AS_PRODUCT_REEL_CUT',updated_at='${new Date().toISOString()}' WHERE post_id='${buildPostId(jobId)}' AND status='REVIEW_REQUIRED';`);
    // 本番の cron は「確認待ち（GENERATED_REVIEW_REQUIRED）」が 1 本でも残っていると次を Runway に出さない（12/17 a2 が止まった）。
    // 検査の結果で、この回を閉じる（合格 = この商品紹介リールで使う／不合格 = 作り直しへ）
    const ts = new Date().toISOString();
    d1(check.ok
      ? `UPDATE runway_generation_jobs SET status='APPROVED_FOR_POST',qa_status='PASSED',updated_at='${ts}' WHERE job_id='${jobId}' AND status='GENERATED_REVIEW_REQUIRED';`
      : `UPDATE runway_generation_jobs SET status='FAILED_FINAL',qa_status='FAILED',last_error_code='AUTO_QA_FAILED',last_error_stage='auto_qa',last_error_detail='product_reel: ${check.problems.join(',').replace(/'/gu, '')}',updated_at='${ts}' WHERE job_id='${jobId}' AND status='GENERATED_REVIEW_REQUIRED';`);
    if (check.ok) return { ok: true, file: raw, job_id: jobId, spoken_line: theme.spoken_line, speech_end: check.evidence.speech_end || 0, action: theme.actions[step - 1], outfit: theme.outfit, evidence: check.evidence };
  }
  return { ok: false, reason: 'ACTRESS_QA_FAILED_TWICE' };
}
