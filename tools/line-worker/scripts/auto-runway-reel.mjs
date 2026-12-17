#!/usr/bin/env node
// 2026-09-06 大隆さん決定（指示書 2026-09-06 全面再設計版 §A）: 月・水・土の Reel を
// Runway 新規生成 → 後処理 → 自動QA → 投稿キューまで無人で通す実行本体。
// GitHub Actions（.github/workflows/auto-runway-reel.yml）から呼ばれる。
//
// 流れ:
//  1. ops/runway/auto/themes.json から当日の枠（月/水/土 20:15 JST）と型を選ぶ
//  2. 予算・同時実行・重複を D1 で確認し、runway_generation_jobs に APPROVED で投入
//  3. Worker の 15分 cron が Runway に投げる → GENERATED_REVIEW_REQUIRED になるまで待つ
//  4. R2 から生成動画を取得。Playwright で hoshilu.app の実画面を撮影
//  5. ffmpeg で カットA（生成8秒＋字幕＋ブランド＋AI表記）＋カットB（実画面6秒＋CTA＋URL）
//  6. 自動QA: 仕様・全フレームデコード・音量・顔（Cloud Vision）・セリフ（Whisper）・
//     焼き込み確認・重複・AI開示
//  7. 合格: R2 に postprocessed-<sha256>.mp4 を置き、D1 を APPROVED_FOR_POST / PASSED、
//     social_post_queue を APPROVED（20:15 JST）にする。不合格: 別シーンで1回だけ再生成、
//     それでも駄目なら FAILED_FINAL にして GitHub Issue で報告（黙って差し替えない）
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import {
  REQUIRED_QA_CHECKS, activePipelineBlockers, buildApprovalSql, buildAssCutA, buildAssCutB, buildJobId, buildJobSql,
  buildPostId, buildRejectSql, buildReplaceDailyReelSql, classifyRunwaySlotCompetition, d1Rows, runwayGenerationPaused,
  evaluateFaces, evaluateGeneratedText, evaluateTranscript, nextPublishSlot, parseVolume, pendingReviewJobsForSlot, slotFromApprovedJobId,
  buildAssVoiceoverActress, buildAssVoiceoverScreen, voiceoverPlan, BGM_PY, bgmMixFilter, cutBSeconds
} from './auto-runway-reel-lib.mjs';
import { recordReelScreen } from './auto-reel-screen.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const WORK = path.resolve(process.env.AUTO_REEL_WORKDIR || path.join(ROOT, 'auto-reel-work'));
const BUCKET = 'hoshilu-social-media';
const WRANGLER = ['--yes', 'wrangler@4.121.0'];
const CUT_B_SECONDS_DEFAULT = 6;
const MAX_ATTEMPTS = 2;
const POLL_MINUTES = Number(process.env.AUTO_REEL_POLL_MINUTES || 55);
const args = Object.fromEntries(process.argv.slice(2).map((a) => { const m = /^--([^=]+)=(.*)$/.exec(a); return m ? [m[1], m[2]] : [a.replace(/^--/, ''), 'true']; }));
const themes = JSON.parse(readFileSync(path.join(ROOT, 'ops/runway/auto/themes.json'), 'utf8'));
mkdirSync(WORK, { recursive: true });
const report = { started_at: new Date().toISOString(), steps: [] };
const log = (message, extra = {}) => { const line = { at: new Date().toISOString(), message, ...extra }; report.steps.push(line); console.log(`[auto-reel] ${message}${Object.keys(extra).length ? ' ' + JSON.stringify(extra) : ''}`); };
const sha256File = (file) => createHash('sha256').update(readFileSync(file)).digest('hex');
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function run(cmd, cmdArgs, opts = {}) {
  return execFileSync(cmd, cmdArgs, { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'], ...opts });
}
function d1(sql) {
  const out = run('npx', [...WRANGLER, 'd1', 'execute', 'PRODUCT_DB', '--remote', '--json', '--command', sql]);
  return d1Rows(out);
}
function d1File(file) {
  return run('npx', [...WRANGLER, 'd1', 'execute', 'PRODUCT_DB', '--remote', '--json', '--file', file, '--yes']);
}
function ffprobeJson(file) {
  return JSON.parse(run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration,size:stream=codec_type,codec_name,profile,width,height,pix_fmt,r_frame_rate,sample_rate,channels', '-of', 'json', file]));
}

function runwaySlotCompetition(postId) {
  const windowFrom = new Date(slot.publish_at.getTime() - 30 * 60 * 1000).toISOString();
  const windowTo = new Date(slot.publish_at.getTime() + 30 * 60 * 1000).toISOString();
  const competing = d1(`SELECT post_id,campaign_id,status FROM social_post_queue WHERE post_id<>'${postId}' AND platform='INSTAGRAM' AND status IN ('APPROVED','PUBLISHING','PUBLISHED') AND scheduled_at BETWEEN '${windowFrom}' AND '${windowTo}';`);
  return classifyRunwaySlotCompetition(competing);
}

// ---------- 1. 枠と型 ----------
const now = new Date();
// 2026-09-18 大隆さん決定 (a): --approve_job_id=<job_id> は「大隆さんが contact-sheet で本人一致を確認した」
// 再実行。枠・型・投稿時刻はその job_id から復元し、本人一致だけ人手確認済みとして通す（他の機械検査はそのまま）。
let approvedJobId = String(args.approve_job_id || '').trim();
// 2026-10-27 大隆さん決定「19:00 までに返事が無ければ、レイアウト検査に通ったリールはそのまま投稿」:
// --deadline_auto_approve=true は 18:45 JST の定期実行。今日の枠で確認待ち（GENERATED_REVIEW_REQUIRED）のジョブがあれば、
// 本人一致を「返事なしの期限自動承認」として通し、他の機械検査（顔・セリフ・無音・焼き込み・画面）はそのまま行う。
// 確認待ちが無ければ何もしない（承認済み・不合格・生成無しのどれでも触らない）。
const deadlineAutoApprove = !approvedJobId && !String(args.preview_job_id || '').trim() && String(args.deadline_auto_approve || '') === 'true';
let identityReason = 'owner_confirmed_contact_sheet';
if (deadlineAutoApprove) {
  const pending = pendingReviewJobsForSlot(nextPublishSlot(now, themes, { leadMinutes: 45 }), d1(`SELECT job_id,status FROM runway_generation_jobs WHERE status='GENERATED_REVIEW_REQUIRED';`));
  if (!pending.length) {
    report.outcome = { ok: true, deadline: true, note: 'deadline_no_pending_job' };
    report.finished_at = new Date().toISOString();
    writeFileSync(path.join(WORK, 'report.json'), JSON.stringify(report, null, 2));
    console.log(`[auto-reel] OUTCOME ${JSON.stringify(report.outcome)}`);
    process.exit(0);
  }
  approvedJobId = pending[0];
  identityReason = 'deadline_auto_approve_no_owner_reply';
  log('deadline auto approve', { job_id: approvedJobId });
}
// 2026-10-23 大隆さん「見せて」: --preview_job_id=<job_id> は承認の前に仕上がりを見るための実行。生成済みの素材から合成だけ行い、
// 承認・不合格・投稿キューには一切触らない（D1 は読むだけ。新しい生成もしない）。仕上がりは WORK/preview.mp4。
const previewJobId = approvedJobId ? '' : String(args.preview_job_id || '').trim();
const fixedJobId = approvedJobId || previewJobId;
const slot = fixedJobId
  ? slotFromApprovedJobId(fixedJobId, themes, now)
  : nextPublishSlot(now, themes, { slotOverride: args.slot || '', leadMinutes: Number(args.lead || 90) });
if (args.publish_at && !fixedJobId) slot.publish_at = new Date(args.publish_at);
const themeKey = fixedJobId ? slot.theme_key : (args.theme || slot.theme_key);
const theme = themes.themes[themeKey];
if (!theme) throw new Error(`AUTO_REEL_THEME_UNKNOWN:${themeKey}`);
log('slot selected', { slot: slot.slot, theme: themeKey, publish_at: slot.publish_at.toISOString(), date_key: slot.date_key });
report.slot = { ...slot, publish_at: slot.publish_at.toISOString(), theme: themeKey };
const RUNWAY_POLICY_SQL = 'SELECT enabled,kill_switch FROM runway_budget_policy WHERE policy_id=1;';
// 2026-12-12 大隆さん決定: AI 女優のリールを止めている間（kill_switch=1）は、定期実行で job を作らず正常終了する。
// 既に BUDGET_BLOCKED の job がある枠でも触らない（毎回「不合格・要確認」の Issue を作らない）。20:15 は 19:30 の代替リール。
// 2026-12-17 大隆さん・統括: kill_switch とは別に、火・金の楽しいリールだけを止める設定（themes.json fun_reels_enabled）。
// kill_switch を 0 に戻しても（商品紹介リールの AI 女優のため）、この定期実行は job を作らない。
if (!fixedJobId && themes.fun_reels_enabled !== true) {
  report.outcome = { ok: true, paused: true, note: 'fun_reels_disabled',
    reason: 'fun_reels_disabled: ops/runway/auto/themes.json の fun_reels_enabled が true ではない。Runway の job は作っていない（費用 0）。20:15 は 19:30 の代替リール（0 円）が入る' };
  report.finished_at = new Date().toISOString();
  writeFileSync(path.join(WORK, 'report.json'), JSON.stringify(report, null, 2));
  console.log(`[auto-reel] OUTCOME ${JSON.stringify(report.outcome)}`);
  process.exit(0);
}
if (!fixedJobId && runwayGenerationPaused(d1(RUNWAY_POLICY_SQL))) {
  report.outcome = { ok: true, paused: true, note: 'runway_paused',
    reason: 'runway_paused: runway_budget_policy.kill_switch=1。Runway の job は作っていない（費用 0）。20:15 は 19:30 の代替リール（0 円）が入る' };
  report.finished_at = new Date().toISOString();
  writeFileSync(path.join(WORK, 'report.json'), JSON.stringify(report, null, 2));
  console.log(`[auto-reel] OUTCOME ${JSON.stringify(report.outcome)}`);
  process.exit(0);
}

// ---------- 2〜3. 投入と待機 ----------
async function ensureGenerated(attempt) {
  const jobId = buildJobId(themeKey, slot.date_key, attempt);
  const postId = buildPostId(jobId);
  const existing = d1(`SELECT job_id,status,qa_status,storage_key,storage_size_bytes,last_error_code,last_error_detail FROM runway_generation_jobs WHERE job_id='${jobId}';`);
  // 見るだけの実行では、新しく生成しない（Runway の費用を使わない）
  if (!existing.length && previewJobId) throw new Error(`AUTO_REEL_PREVIEW_JOB_MISSING:${jobId}`);
  if (!existing.length) {
    // 枠の競合は生成後にも再確認するが、まず課金前に止める。2026-09-09 はこの確認が
    // 自動QAまで遅れ、公開済み候補がある枠に不要な336 creditsを使ってしまった。
    // 承認の再実行（別シーンの再生成）でも、止めている間は Runway に出さない
    if (runwayGenerationPaused(d1(RUNWAY_POLICY_SQL))) throw new Error('AUTO_REEL_RUNWAY_PAUSED');
    const preflight = runwaySlotCompetition(postId);
    if (preflight.blocking.length) {
      throw new Error(`AUTO_REEL_COMPETING_SLOT_PRECHECK:${preflight.blocking.map((row) => `${row.post_id}=${row.status}`).join(',')}`);
    }
    const blockers = activePipelineBlockers(d1(`SELECT job_id,status FROM runway_generation_jobs WHERE status IN ('BUDGET_RESERVED','SUBMITTING','PROCESSING','AMBIGUOUS_SUBMISSION','GENERATED_REVIEW_REQUIRED');`), slot.date_key);
    if (blockers.length) throw new Error(`AUTO_REEL_PIPELINE_BUSY:${blockers.map((b) => `${b.job_id}=${b.status}`).join(',')}`);
    const month = now.toISOString().slice(0, 7);
    const used = d1(`SELECT COALESCE(SUM(credits),0) AS credits FROM runway_cost_reservations WHERE scope='MONTH' AND period_key='${month}' AND status IN ('SETTLED','HELD');`)[0]?.credits || 0;
    const cap = Number(d1(`SELECT monthly_cap_credits FROM runway_budget_policy WHERE policy_id=1;`)[0]?.monthly_cap_credits || 0);
    if (Number(used) + 336 > cap) throw new Error(`AUTO_REEL_BUDGET:${used}/${cap}`);
    const sqlFile = path.join(WORK, `${jobId}.sql`);
    writeFileSync(sqlFile, buildJobSql({ themes, theme, jobId, dateKey: slot.date_key, attempt, now, publishAt: slot.publish_at }));
    d1File(sqlFile);
    log('job submitted', { job_id: jobId, attempt, month_used_before: Number(used), cap });
  } else {
    log('job already exists', { job_id: jobId, status: existing[0].status });
  }
  const deadline = Date.now() + POLL_MINUTES * 60 * 1000;
  while (Date.now() < deadline) {
    const row = d1(`SELECT status,qa_status,storage_key,storage_size_bytes,last_error_code,last_error_detail FROM runway_generation_jobs WHERE job_id='${jobId}';`)[0];
    if (!row) throw new Error('AUTO_REEL_JOB_MISSING');
    if (['GENERATED_REVIEW_REQUIRED', 'APPROVED_FOR_POST', 'PUBLISHED'].includes(row.status)) {
      log('generation ready', { job_id: jobId, status: row.status, storage_key: row.storage_key });
      return { jobId, postId, row };
    }
    if (['FAILED_FINAL', 'BUDGET_BLOCKED', 'AMBIGUOUS_SUBMISSION', 'CANCELLED'].includes(row.status)) {
      return { jobId, postId, row, failed: `${row.status}:${row.last_error_code}:${String(row.last_error_detail || '').slice(0, 300)}` };
    }
    await sleep(60 * 1000);
  }
  throw new Error(`AUTO_REEL_TIMEOUT:${jobId}`);
}

// ---------- 4. 素材 ----------
function fetchRaw(jobId, row, dir) {
  const raw = path.join(dir, 'raw.mp4');
  const key = String(row.storage_key || '');
  if (!key.startsWith(`runway/${jobId}/`)) throw new Error(`AUTO_REEL_STORAGE_KEY:${key}`);
  run('npx', [...WRANGLER, 'r2', 'object', 'get', `${BUCKET}/${key}`, '--file', raw, '--remote']);
  const size = statSync(raw).size;
  if (Number(row.storage_size_bytes) && size !== Number(row.storage_size_bytes)) throw new Error(`AUTO_REEL_RAW_SIZE:${size}!=${row.storage_size_bytes}`);
  log('raw media fetched', { key, size });
  return raw;
}

async function captureUi(dir) {
  const target = path.join(dir, 'ui.png');
  const fallback = path.join(ROOT, 'public/social/runway/hoshilu-product-screen-v1.jpg');
  const modulePath = process.env.PLAYWRIGHT_MODULE || 'playwright';
  try {
    const { chromium } = await import(modulePath);
    const browser = await chromium.launch();
    try {
      const context = await browser.newContext({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 2, locale: 'ja-JP', userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1 HOSHILU-auto-reel' });
      // 2026-10-19: 自動の撮影はバリューコマースの表示の計測（LinkSwitch）に入れない
      await context.route(/^https?:\/\/(?:[a-z0-9-]+\.)*valuecommerce\.(?:com|ne\.jp)(?:[/:?]|$)/iu, (route) => route.abort());
      const page = await context.newPage();
      // networkidle は解析ビーコン等で成立しないことがある（初回実行で撮影失敗→旧スクショに退避した）。
      // load 完了 + 主要要素の描画待ちに変更し、失敗時も理由をログに残す。
      await page.goto(process.env.AUTO_REEL_UI_URL || 'https://hoshilu.app/', { waitUntil: 'load', timeout: 60000 });
      await page.waitForSelector('#knowledgeForm', { timeout: 20000 }).catch(() => {});
      await page.waitForTimeout(2500);
      await page.evaluate(() => { document.querySelectorAll('.cookie-banner,.install-banner,#installButton').forEach((el) => { el.style.display = 'none'; }); });
      await page.screenshot({ path: target });
      log('ui captured (live hoshilu.app)');
      return { file: target, live: true };
    } finally { await browser.close(); }
  } catch (error) {
    log('ui capture failed; using the approved real screenshot asset', { error: String(error.message || error).slice(0, 200) });
    return { file: fallback, live: false };
  }
}

// 2026-10-23 大隆さん「女優が説明しながらスマホ映像をメインで、価格履歴の画面を案内しよう。最後に女優が出てくる構成」:
// 実際の hoshilu.app の画面をスマホ幅で録画する（scripts/auto-reel-screen.mjs）。ユーザー向け=商品ページの今の価格と価格の記録（グラフ）、
// セラー向け=出品者向けページ（theme.screen_then_product の型はそのあと商品ページの価格グラフ）。
// 同日「金額がぼやけてるよ。あと、価格履歴グラフが出てきてない」: HOSHILU の料金と HOSHILU が記録した価格はぼかさない。
// 店が付けた商品名・販売先はぼかす。ぼかしが掛かる前の映像は使わない（offset で切る）。
const SCREEN_BASE = process.env.AUTO_REEL_SCREEN_BASE || 'https://hoshilu.app';
async function recordScreen(dir, plan) {
  try {
    return await recordReelScreen({ theme, plan, dir, base: SCREEN_BASE, modulePath: process.env.PLAYWRIGHT_MODULE || 'playwright', log });
  } catch (error) {
    log('screen recording failed; using the previous layout', { error: String(error.message || error).slice(0, 200) });
    // 10/23 初回の /preview が従来の構成（14 秒）で返った。理由を Issue に出せるよう残す
    report.screen_error = String(error.message || error).split('\n')[0].slice(0, 300);
    return null;
  }
}

// 2026-11-21: 明るい BGM（その場で作る。著作権のある曲は使わない）
function makeBgm(dir, seconds) {
  const file = path.join(dir, 'bgm.wav');
  const result = spawnSync('python3', ['-c', BGM_PY, file, String(Math.max(1, Number(seconds) || 1) + 0.5)], { encoding: 'utf8' });
  if (result.status !== 0) throw new Error(`BGM_FAILED: ${String(result.stderr || '').slice(0, 300)}`);
  return file;
}

// 画面（声つき）→ 女優（最後の字幕）→ 最後の絵で CTA。生成の声はそのまま（口と声は女優の部分で合う）。
function composeVoiceover(raw, screen, dir, plan) {
  const assS = path.join(dir, 'vo-screen.ass');
  const assE = path.join(dir, 'vo-actress.ass');
  writeFileSync(assS, buildAssVoiceoverScreen(theme, plan));
  writeFileSync(assE, buildAssVoiceoverActress(theme, themes, plan));
  const out = path.join(dir, 'reel.mp4');
  const bs = String.fromCharCode(92);
  const esc = (p) => p.split(':').join(`${bs}:`).split("'").join(`${bs}'`);
  const fmt = 'aresample=44100,aformat=sample_fmts=fltp:channel_layouts=stereo';
  const filter = [
    `[1:v]trim=start=${screen.offset.toFixed(2)},setpts=PTS-STARTPTS,fps=24,scale=720:1280:force_original_aspect_ratio=increase:flags=lanczos,crop=720:1280,tpad=stop_mode=clone:stop_duration=${plan.screen},trim=duration=${plan.screen},setpts=PTS-STARTPTS,setsar=1,format=yuv420p,ass='${esc(assS)}'[vs]`,
    `[0:v]trim=start=${plan.split}:end=${plan.duration},setpts=PTS-STARTPTS,scale=720:1280:force_original_aspect_ratio=increase,crop=720:1280,fps=24,tpad=stop_mode=clone:stop_duration=${plan.hold},setsar=1,format=yuv420p,ass='${esc(assE)}'[ve]`,
    `[2:a]atrim=duration=${plan.intro},asetpts=PTS-STARTPTS,${fmt}[a0]`,
    `[0:a]atrim=start=0:end=${plan.split},asetpts=PTS-STARTPTS,${fmt}[a1]`,
    `[0:a]atrim=start=${plan.split}:end=${plan.duration},asetpts=PTS-STARTPTS,${fmt},afade=t=out:st=${Math.max(0, plan.actress - 0.3).toFixed(2)}:d=0.3[a2]`,
    `[3:a]atrim=duration=${plan.hold},asetpts=PTS-STARTPTS,${fmt}[a3]`,
    '[vs][ve]concat=n=2:v=1:a=0[v]',
    '[a0][a1][a2][a3]concat=n=4:v=0:a=1[avoice]',
    bgmMixFilter('avoice', 4, 'a')
  ].join(';');
  const bgm = makeBgm(dir, plan.total);
  run('ffmpeg', ['-y', '-v', 'error', '-i', raw, '-i', screen.file,
    '-f', 'lavfi', '-t', String(plan.intro), '-i', 'anullsrc=r=44100:cl=stereo',
    '-f', 'lavfi', '-t', String(plan.hold), '-i', 'anullsrc=r=44100:cl=stereo',
    '-i', bgm,
    '-filter_complex', filter, '-map', '[v]', '-map', '[a]',
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-profile:v', 'high', '-level:v', '4.0', '-pix_fmt', 'yuv420p', '-r', '24',
    '-c:a', 'aac', '-b:a', '160k', '-ar', '44100', '-ac', '2', '-movflags', '+faststart', out]);
  log('composed (voiceover layout)', { out, size: statSync(out).size, plan });
  return out;
}

// ---------- 5. 合成 ----------
function compose(raw, ui, dir, durationA) {
  const assA = path.join(dir, 'cut-a.ass');
  const assB = path.join(dir, 'cut-b.ass');
  // 2026-11-25: 楽しい型（layout=actress_first）は最後の画面を短く（cutBSeconds）
  const CUT_B_SECONDS = cutBSeconds(theme, CUT_B_SECONDS_DEFAULT);
  writeFileSync(assA, buildAssCutA(theme, durationA));
  writeFileSync(assB, buildAssCutB(themes, CUT_B_SECONDS, theme));
  const out = path.join(dir, 'reel.mp4');
  const bs = String.fromCharCode(92);
  const esc = (p) => p.split(':').join(`${bs}:`).split("'").join(`${bs}'`);
  const framesB = CUT_B_SECONDS * 24;
  const filter = [
    `[0:v]trim=duration=${durationA},setpts=PTS-STARTPTS,scale=720:1280:force_original_aspect_ratio=increase,crop=720:1280,fps=24,format=yuv420p,ass='${esc(assA)}'[va]`,
    `[1:v]scale=720:1280:force_original_aspect_ratio=increase,crop=720:1280,zoompan=z='min(zoom+0.0006,1.10)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${framesB}:s=720x1280:fps=24,trim=duration=${CUT_B_SECONDS},setpts=PTS-STARTPTS,format=yuv420p,ass='${esc(assB)}'[vb]`,
    `[0:a]atrim=duration=${durationA},asetpts=PTS-STARTPTS,aresample=44100,aformat=sample_fmts=fltp:channel_layouts=stereo,afade=t=out:st=${Math.max(0, durationA - 0.4)}:d=0.4[aa]`,
    `[2:a]atrim=duration=${CUT_B_SECONDS},asetpts=PTS-STARTPTS[ab]`,
    '[va][aa][vb][ab]concat=n=2:v=1:a=1[v][avoice]',
    bgmMixFilter('avoice', 3, 'a')
  ].join(';');
  const bgm = makeBgm(dir, durationA + CUT_B_SECONDS);
  run('ffmpeg', ['-y', '-v', 'error', '-i', raw, '-i', ui, '-f', 'lavfi', '-t', String(CUT_B_SECONDS), '-i', 'anullsrc=r=44100:cl=stereo',
    '-i', bgm,
    '-filter_complex', filter, '-map', '[v]', '-map', '[a]',
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-profile:v', 'high', '-level:v', '4.0', '-pix_fmt', 'yuv420p', '-r', '24',
    '-c:a', 'aac', '-b:a', '160k', '-ar', '44100', '-ac', '2', '-movflags', '+faststart', out]);
  log('composed', { out, size: statSync(out).size });
  return out;
}

// ---------- 6. 自動QA ----------
async function visionFrames(frames) {
  const key = process.env.GOOGLE_CLOUD_VISION_API_KEY || '';
  if (!key) return { skipped: 'GOOGLE_CLOUD_VISION_API_KEY missing' };
  const requests = frames.map((file) => ({ image: { content: readFileSync(file).toString('base64') }, features: [{ type: 'FACE_DETECTION', maxResults: 5 }, { type: 'SAFE_SEARCH_DETECTION' }, { type: 'TEXT_DETECTION' }] }));
  const response = await fetch(`https://vision.googleapis.com/v1/images:annotate?key=${encodeURIComponent(key)}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ requests }) });
  if (!response.ok) return { error: `vision http ${response.status}` };
  const data = await response.json();
  return { responses: data.responses || [] };
}

function transcribe(raw, dir, durationA) {
  const wav = path.join(dir, 'speech.wav');
  run('ffmpeg', ['-y', '-v', 'error', '-i', raw, '-t', String(durationA), '-vn', '-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le', wav]);
  const py = `
import json,sys,wave
import numpy as np
from faster_whisper import WhisperModel
# 2026-10-20: faster_whisper の音声読み込み（PyAV）が CI で落ち、10/20 のリールが speech_check_unavailable で不合格になった。
# ffmpeg で作った 16kHz・モノラル・16bit の WAV を標準ライブラリで読み、数値の配列で渡す（PyAV を使わない）。
with wave.open(sys.argv[1], "rb") as w:
    audio = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32) / 32768.0
model = WhisperModel("small", device="cpu", compute_type="int8")
segments, info = model.transcribe(audio, language="ja", beam_size=5, vad_filter=False)
text = "".join(s.text for s in segments)
print(json.dumps({"text": text, "language": info.language, "language_probability": info.language_probability}, ensure_ascii=False))
`;
  const result = spawnSync('python3', ['-c', py, wav], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
  if (result.status !== 0) return { error: String(result.stderr || '').slice(-500) };
  const lastLine = String(result.stdout || '').trim().split('\n').pop();
  return JSON.parse(lastLine);
}

function frameDiff(a, b, dir, t, region) {
  const fa = path.join(dir, `diff-a-${t}.png`); const fb = path.join(dir, `diff-b-${t}.png`);
  run('ffmpeg', ['-y', '-v', 'error', '-ss', String(t), '-i', a, '-frames:v', '1', '-vf', `crop=${region}`, fa]);
  run('ffmpeg', ['-y', '-v', 'error', '-ss', String(t), '-i', b, '-frames:v', '1', '-vf', `crop=${region}`, fb]);
  const py = `
from PIL import Image, ImageChops, ImageStat
import sys
a=Image.open(sys.argv[1]).convert('L'); b=Image.open(sys.argv[2]).convert('L')
print(ImageStat.Stat(ImageChops.difference(a,b)).mean[0])
`;
  const result = spawnSync('python3', ['-c', py, fa, fb], { encoding: 'utf8' });
  return result.status === 0 ? Number(String(result.stdout).trim()) : -1;
}

async function autoQa(raw, out, dir, durationA, jobId, postId, uiLive) {
  const problems = [];
  const evidence = {};
  // 仕様
  const probe = ffprobeJson(out);
  const video = probe.streams.find((s) => s.codec_type === 'video');
  const audio = probe.streams.find((s) => s.codec_type === 'audio');
  const duration = Number(probe.format.duration);
  const size = Number(probe.format.size);
  if (!video || video.codec_name !== 'h264' || video.profile !== 'High' || video.width !== 720 || video.height !== 1280 || video.pix_fmt !== 'yuv420p' || video.r_frame_rate !== '24/1') problems.push('video_spec');
  if (!audio || audio.codec_name !== 'aac' || Number(audio.sample_rate) !== 44100 || Number(audio.channels) !== 2) problems.push('audio_spec');
  if (!(duration >= 10 && duration <= 60)) problems.push(`duration_${duration}`);
  if (!(size > 100000 && size < 50 * 1024 * 1024)) problems.push(`size_${size}`);
  evidence.spec = { duration, size, video: video && `${video.codec_name}/${video.profile}/${video.width}x${video.height}/${video.r_frame_rate}`, audio: audio && `${audio.codec_name}/${audio.sample_rate}/${audio.channels}` };
  // 全フレームデコード
  const decode = spawnSync('ffmpeg', ['-v', 'error', '-i', out, '-f', 'null', '-'], { encoding: 'utf8' });
  if (decode.status !== 0 || String(decode.stderr || '').trim()) problems.push('decode');
  // 音量（カットA）
  const vol = spawnSync('ffmpeg', ['-i', raw, '-t', String(durationA), '-af', 'volumedetect', '-vn', '-f', 'null', '-'], { encoding: 'utf8' });
  const meanVolume = parseVolume(vol.stderr);
  evidence.audio_mean_volume_db = meanVolume;
  if (!(meanVolume > -40)) problems.push('audio_silent');
  // 焼き込み確認（ブランド帯・字幕帯が生成映像と変わっていること）
  const topDiff = frameDiff(raw, out, dir, 1.0, '720:120:0:20');
  const bottomDiff = frameDiff(raw, out, dir, 1.0, '720:200:0:1020');
  evidence.overlay_diff = { top: topDiff, bottom: bottomDiff };
  if (!(topDiff > 6 && bottomDiff > 6)) problems.push('overlay_not_burned');
  // カットBが実画面であること（Playwright 撮影 or 承認済み実スクリーンショット）
  evidence.ui_cut = uiLive === 'recording' ? 'live_screen_recording_hoshilu_app' : uiLive ? 'live_screenshot_hoshilu_app' : 'approved_real_screenshot_asset';
  // 顔（Cloud Vision）
  const frameFiles = [];
  for (const t of [0.8, 2.4, 4.0, 5.6, 7.2]) {
    const f = path.join(dir, `face-${t}.jpg`);
    run('ffmpeg', ['-y', '-v', 'error', '-ss', String(Math.min(t, durationA - 0.2)), '-i', raw, '-frames:v', '1', '-q:v', '3', f]);
    frameFiles.push(f);
  }
  const vision = await visionFrames(frameFiles);
  if (vision.responses) {
    const faces = evaluateFaces(vision.responses);
    evidence.faces = { passed: faces.passed, total: faces.total, details: faces.details };
    if (!faces.ok) problems.push('face_check');
    // 生成映像に文字（崩れた日本語のUIなど）が写っていないこと。
    // 2026-09-08: これが無かったため、崩れた画面のリールが公開された。
    const generatedText = evaluateGeneratedText(vision.responses);
    evidence.generated_text = generatedText;
    if (!generatedText.ok) problems.push('generated_text_detected');
  } else {
    evidence.faces = vision;
    problems.push('face_check_unavailable');
  }
  // Cloud Vision の FACE_DETECTION は「顔がある」ことしか判定できず、
  // 承認済み女優との本人一致は保証しない。2026-09-14 の別人公開事故を受け、
  // 生体照合を実装・検証するまでは自動承認を必ず停止する（fail closed）。
  // 2026-09-18 大隆さん決定 (a): 生体照合の代わりに、大隆さんが contact-sheet を見て本人一致を確認した
  // job_id だけ（--approve_job_id と一致する時だけ）通す。確認の記録（run ID）を証跡に残す。
  if (approvedJobId && approvedJobId === jobId) {
    evidence.identity = {
      ok: true,
      reference: themes.character_image_url,
      reason: identityReason,
      confirmed_job_id: approvedJobId,
      confirmed_run_id: String(process.env.GITHUB_RUN_ID || ''),
      confirmed_at: new Date().toISOString()
    };
  } else {
    evidence.identity = {
      ok: false,
      reference: themes.character_image_url,
      reason: 'biometric_face_match_not_implemented'
    };
    problems.push('identity_check_unavailable');
  }
  // セリフ（Whisper）
  const transcript = transcribe(raw, dir, durationA);
  if (transcript.text !== undefined) {
    const verdict = evaluateTranscript(transcript.text, theme, themes);
    evidence.speech = { transcript: transcript.text, ...verdict };
    if (!verdict.ok) problems.push(verdict.forbidden.length ? `speech_forbidden_${verdict.forbidden.join('_')}` : `speech_similarity_${verdict.score}`);
  } else {
    evidence.speech = transcript;
    problems.push('speech_check_unavailable');
  }
  // 重複・競合・AI開示
  const queue = d1(`SELECT post_id,status,caption,link,external_post_id FROM social_post_queue WHERE post_id='${postId}';`)[0];
  if (!queue || queue.status !== 'REVIEW_REQUIRED') problems.push(`queue_${queue?.status || 'missing'}`);
  if (!String(queue?.caption || '').includes('AI生成')) problems.push('caption_disclosure');
  if (!/^https:\/\/hoshilu\.app\//.test(String(queue?.link || ''))) problems.push('link');
  const duplicateCount = Number(d1(`SELECT COUNT(*) AS n FROM social_post_queue WHERE post_id<>'${postId}' AND platform='INSTAGRAM' AND content_id='${jobId}' AND (status IN ('APPROVED','PUBLISHING','PUBLISHED') OR external_post_id<>'');`)[0]?.n || 0);
  // 同じ枠（20:15 JST）に既存の「AI女優 日次リール（既存素材の再構成）」が入っている。
  // 2026-09-06 大隆さん決定: 月・水・土は Runway 新規生成に置き換える。承認時にその行を
  // CANCELLED にしてから本リールを APPROVED にする（他キャンペーンの投稿が重なる場合だけ不合格）。
  const { replaceable, blocking } = runwaySlotCompetition(postId);
  evidence.collision = { duplicate_count: duplicateCount, replaces_daily_reel: replaceable, blocking: blocking.map((row) => `${row.post_id}=${row.status}`) };
  if (duplicateCount !== 0) problems.push('duplicate');
  if (blocking.length) problems.push('competing_slot');
  // 一覧表（証跡用）
  // 本人確認用に、上 2 段は生成の女優（raw）、下は仕上がり（画面→女優）。2026-10-23 から仕上がりの大半が実際の画面になったため
  run('ffmpeg', ['-y', '-v', 'error', '-i', raw, '-vf', 'fps=1,scale=180:-1,tile=4x2', '-frames:v', '1', path.join(dir, 'sheet-actress.jpg')]);
  run('ffmpeg', ['-y', '-v', 'error', '-i', out, '-vf', 'fps=1,scale=180:-1,tile=4x3', '-frames:v', '1', path.join(dir, 'sheet-final.jpg')]);
  run('ffmpeg', ['-y', '-v', 'error', '-i', path.join(dir, 'sheet-actress.jpg'), '-i', path.join(dir, 'sheet-final.jpg'), '-filter_complex', 'vstack=inputs=2', path.join(dir, 'contact-sheet.jpg')]);
  evidence.identity_verified_by = evidence.identity?.ok ? 'owner_contact_sheet' : 'none';
  evidence.machine_verified = ['video_spec', 'audio_spec', 'duration', 'decode', 'audio_present', 'overlay_burned', 'face_single_clear(vision)', 'speech_matches_script(whisper)', 'caption_ai_disclosure', 'link_hoshilu', 'duplicate', 'competing_slot'];
  evidence.not_biometrically_verified = ['hands: props excluded by prompt; hand shape not machine-verified'];
  return { ok: problems.length === 0, problems, evidence };
}

// ---------- 7. 承認 / 不合格 ----------
function approve(jobId, postId, out, evidence) {
  const sha = sha256File(out);
  const size = statSync(out).size;
  const key = `runway/${jobId}/postprocessed-${sha}.mp4`;
  run('npx', [...WRANGLER, 'r2', 'object', 'put', `${BUCKET}/${key}`, '--file', out, '--content-type', 'video/mp4', '--remote']);
  const back = path.join(path.dirname(out), 'roundtrip.mp4');
  run('npx', [...WRANGLER, 'r2', 'object', 'get', `${BUCKET}/${key}`, '--file', back, '--remote']);
  if (sha256File(back) !== sha) throw new Error('AUTO_REEL_R2_ROUNDTRIP_MISMATCH');
  const replaceable = Array.isArray(evidence?.collision?.replaces_daily_reel) ? evidence.collision.replaces_daily_reel : [];
  if (replaceable.length) {
    const cancelFile = path.join(path.dirname(out), 'replace-daily-reel.sql');
    writeFileSync(cancelFile, buildReplaceDailyReelSql({ postIds: replaceable, replacedBy: postId, now: new Date() }));
    d1File(cancelFile);
    log('daily reel rows cancelled (replaced by Runway reel)', { post_ids: replaceable });
  }
  const sqlFile = path.join(path.dirname(out), 'approve.sql');
  writeFileSync(sqlFile, buildApprovalSql({ jobId, postId, storageKey: key, sizeBytes: size, sha256: sha, publishAt: slot.publish_at, evidence, now: new Date(),
    xEnabled: /"X_PUBLISHING_ENABLED"\s*:\s*"true"/u.test(readFileSync(path.join(ROOT, 'wrangler.jsonc'), 'utf8')) }));
  d1File(sqlFile);
  const state = d1(`SELECT j.status,j.qa_status,j.storage_key,q.status AS queue_status,q.scheduled_at,(SELECT status FROM social_post_queue WHERE post_id='${postId}-x') AS x_status FROM runway_generation_jobs j LEFT JOIN social_post_queue q ON q.post_id='${postId}' WHERE j.job_id='${jobId}';`)[0] || {};
  if (state.status !== 'APPROVED_FOR_POST' || state.qa_status !== 'PASSED' || state.storage_key !== key || state.queue_status !== 'APPROVED') throw new Error(`AUTO_REEL_APPROVE_STATE:${JSON.stringify(state)}`);
  // 配信ルートが承認済みバイトをそのまま返すこと
  const url = `https://hoshilu.app/api/social/media/runway/${jobId}.mp4?auto-reel-check=${Date.now()}`;
  const served = path.join(path.dirname(out), 'served.mp4');
  run('curl', ['--fail-with-body', '--silent', '--show-error', '--output', served, url]);
  if (sha256File(served) !== sha) throw new Error('AUTO_REEL_ROUTE_MISMATCH');
  log('approved and queued', { key, sha256: sha, size, queue_status: state.queue_status, scheduled_at: state.scheduled_at, x_status: state.x_status });
  return { key, sha256: sha, size, scheduled_at: state.scheduled_at, x_status: state.x_status };
}

function reject(jobId, postId, reason) {
  const sqlFile = path.join(WORK, `${jobId}-reject.sql`);
  writeFileSync(sqlFile, buildRejectSql({ jobId, postId, reason, now: new Date() }));
  d1File(sqlFile);
  log('rejected', { job_id: jobId, reason });
}

// ---------- main ----------
let outcome = { ok: false };
try {
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    const dir = path.join(WORK, `attempt-${attempt}`);
    mkdirSync(dir, { recursive: true });
    const generated = await ensureGenerated(attempt);
    if (generated.failed) {
      log('generation failed', { job_id: generated.jobId, detail: generated.failed });
      outcome = { ok: false, job_id: generated.jobId, reason: `generation:${generated.failed}` };
      continue;
    }
    if (generated.row.status !== 'GENERATED_REVIEW_REQUIRED') {
      outcome = { ok: true, job_id: generated.jobId, note: `already ${generated.row.status}` };
      break;
    }
    const raw = fetchRaw(generated.jobId, generated.row, dir);
    const rawProbe = ffprobeJson(raw);
    const durationA = Math.min(Number(themes.duration_seconds || 8), Number(rawProbe.format.duration));
    // 2026-10-23: 画面（声つき）→ 女優の構成。録画できない・型が合わないときは従来の構成（女優 → 実画面の静止画）
    const plan = voiceoverPlan(theme, durationA);
    const screen = plan ? await recordScreen(dir, plan) : null;
    let out;
    let uiLive;
    if (plan && screen) {
      out = composeVoiceover(raw, screen, dir, plan);
      uiLive = 'recording';
      report.layout = { kind: 'voiceover', target: screen.target.replace(/key=[^&]+/u, 'key=…'), ...plan };
    } else {
      const ui = await captureUi(dir);
      out = compose(raw, ui.file, dir, durationA);
      uiLive = ui.live;
      report.layout = { kind: 'classic' };
    }
    const qa = await autoQa(raw, out, dir, durationA, generated.jobId, generated.postId, uiLive);
    report[`attempt_${attempt}`] = { job_id: generated.jobId, qa };
    writeFileSync(path.join(dir, 'qa.json'), JSON.stringify(qa, null, 2));
    if (previewJobId) {
      // 見るだけ: 承認・不合格の記録をしない。本人一致以外の検査結果は見られるように残す
      writeFileSync(path.join(WORK, 'preview.mp4'), readFileSync(out));
      outcome = { ok: false, preview: true, job_id: generated.jobId,
        reason: `preview:${qa.problems.filter((p) => p !== 'identity_check_unavailable').join(',') || 'checks_ok'} layout=${report.layout?.kind || ''}${report.screen_error ? ` screen_error=${report.screen_error}` : ''}`,
        evidence: qa.evidence };
      break;
    }
    if (!qa.ok) {
      // 生成物そのものの問題（顔・セリフ・無音・仕様・デコード）だけ FAILED_FINAL にする。
      // 枠の競合や外部APIの不通など生成物以外の理由では状態を残し、再実行で回復できるようにする。
      const qualityFailure = qa.problems.some((p) => /^(face_check$|speech_similarity|speech_forbidden|audio_silent|video_spec|audio_spec|decode|duration_|size_)/.test(p));
      outcome = { ok: false, job_id: generated.jobId, reason: `auto_qa:${qa.problems.join(',')}`, evidence: qa.evidence };
      if (!qualityFailure) { log('non-quality failure; job left as-is for a re-run', { problems: qa.problems }); break; }
      reject(generated.jobId, generated.postId, qa.problems.join(','));
      const retryable = qa.problems.every((p) => /^(face_check|speech_|audio_silent)/.test(p));
      if (!retryable) break;
      continue;
    }
    const approved = approve(generated.jobId, generated.postId, out, qa.evidence);
    outcome = { ok: true, job_id: generated.jobId, post_id: generated.postId, attempt, ...approved, publish_at: slot.publish_at.toISOString(), evidence: qa.evidence };
    break;
  }
} catch (error) {
  outcome = { ok: false, reason: `exception:${String(error.stack || error).slice(0, 1500)}` };
}
report.outcome = outcome;
report.finished_at = new Date().toISOString();
writeFileSync(path.join(WORK, 'report.json'), JSON.stringify(report, null, 2));
console.log(`[auto-reel] OUTCOME ${JSON.stringify({ ...outcome, evidence: undefined })}`);
if (!outcome.ok) process.exitCode = 1;
