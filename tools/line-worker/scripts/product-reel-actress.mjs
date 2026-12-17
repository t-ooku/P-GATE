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
import { buildJobSql, buildPostId, calculateProductUgcCredits, evaluateFaces, evaluateGeneratedText, evaluateTranscript, runwayGenerationPaused } from './auto-runway-reel-lib.mjs';

export const ACTRESS_SECONDS = 6.5;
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

// 女優のセリフ（数字・商品名・ブランド名・サービス名を入れない。体験・効能・推奨も言わない）
export function actressLine(pick = {}) {
  const two = Array.isArray(pick.offers) && pick.offers.length > 1;
  if (two && pick.seen_on) return 'これ、SNSで見たやつ！同じ商品なのに、お店で値段がちがうの、知ってた？';
  if (two) return '同じ商品なのに、お店によって値段がちがうの、知ってた？';
  if (pick.type === 'price_drop') return 'これ、前より安くなってるの！いまの値段、チェックしてみて！';
  return 'これ、気になってたやつ！いまの値段、チェックしてみて！';
}

export const ACTRESS_FORBIDDEN = Object.freeze(['使ってみた', '使った', '効果', '効く', 'おすすめ', 'オススメ', '最安', '円', 'ホシル', 'HOSHILU']);

export function actressTheme(pick = {}) {
  return {
    spoken_line: actressLine(pick),
    scenes: [
      '明るい自然光の部屋で、許諾済みの女性（参照画像と同じ人物）が両手に何も持たず、カメラの方を向いて、少し驚いた笑顔から楽しそうに話し始める。胸の前で手のひらを見せる小さな身振り。',
      '明るい自然光のリビングで、許諾済みの女性（参照画像と同じ人物）がソファに座り、両手に何も持たず、カメラの方を向いて笑顔で楽しそうに話している。'
    ],
    caption: 'PR｜商品紹介リールの冒頭カット（この動画はAI生成・AI加工映像です）※AI生成',
    utm_content: 'product_reel_actress',
    link_path: '/'
  };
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

function transcribe(raw, dir, run) {
  const wav = path.join(dir, 'actress-speech.wav');
  run('ffmpeg', ['-y', '-v', 'error', '-i', raw, '-t', String(ACTRESS_SECONDS), '-vn', '-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le', wav]);
  const py = `
import json,sys,wave
import numpy as np
from faster_whisper import WhisperModel
with wave.open(sys.argv[1], "rb") as w:
    audio = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32) / 32768.0
model = WhisperModel("small", device="cpu", compute_type="int8")
segments, info = model.transcribe(audio, language="ja", beam_size=5, vad_filter=False)
print(json.dumps({"text": "".join(s.text for s in segments)}, ensure_ascii=False))
`;
  const result = spawnSync('python3', ['-c', py, wav], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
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
    if (!verdict.ok) problems.push('speech_mismatch');
  }
  return { ok: problems.length === 0, problems, evidence };
}

// 1 本作る（作り直しは 1 回まで）。作れない・検査に落ちた時は { ok:false, reason } を返す（呼び出し側が 0 円版にする）。
export async function makeActressCut({ pick, date, settings, themes, d1, d1File, run, log, work, now = new Date(), pollMs = 30000, maxWaitMs = 40 * 60 * 1000 }) {
  const day = actressDay(settings, date);
  if (!day.ok) return { ok: false, reason: day.reason };
  if (runwayGenerationPaused(d1('SELECT enabled,kill_switch FROM runway_budget_policy WHERE policy_id=1;'))) return { ok: false, reason: 'RUNWAY_PAUSED_KILL_SWITCH' };
  const credits = calculateProductUgcCredits(Number(themes.duration_seconds || 8), themes.ratio);
  const month = now.toISOString().slice(0, 7);
  const used = Number(d1(`SELECT COALESCE(SUM(credits),0) AS credits FROM runway_cost_reservations WHERE scope='MONTH' AND period_key='${month}' AND status IN ('SETTLED','HELD');`)[0]?.credits || 0);
  const cap = Number(d1('SELECT monthly_cap_credits FROM runway_budget_policy WHERE policy_id=1;')[0]?.monthly_cap_credits || 0);
  const trialJobs = Number(d1("SELECT COUNT(*) AS n FROM runway_generation_jobs WHERE job_id LIKE 'runway-auto-product-reel-%'")[0]?.n || 0);
  const maxJobs = Number(settings?.ai_actress?.max_jobs || 0);
  const theme = actressTheme(pick);
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    const jobId = actressJobId(date, attempt);
    const existing = d1(`SELECT status,storage_key FROM runway_generation_jobs WHERE job_id='${jobId}';`)[0];
    // 前の実行で検査に落とした回は飛ばして次へ（もう一度ダウンロード・検査しない）
    if (existing && ['FAILED_FINAL', 'REJECTED', 'CANCELLED'].includes(existing.status)) continue;
    if (!existing) {
      if (used + credits > cap) return { ok: false, reason: `RUNWAY_MONTH_CAP_${used}/${cap}` };
      if (trialJobs + attempt - 1 >= maxJobs) return { ok: false, reason: `AI_ACTRESS_TRIAL_CAP_${trialJobs}/${maxJobs}` };
      const publishAt = new Date(now.getTime() + 3 * 3600e3);
      d1File(buildJobSql({ themes, theme, jobId, dateKey: date.replaceAll('-', ''), attempt, now, publishAt }), `actress-job-${attempt}.sql`);
      log('actress job queued', { job_id: jobId, credits, spoken_line: theme.spoken_line });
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
    if (!row?.storage_key) { log('actress job not ready', { job_id: jobId, status: row?.status, error: row?.last_error_code }); if (attempt === 1 && row?.status && !['APPROVED', 'BUDGET_RESERVED', 'SUBMITTING', 'PROCESSING'].includes(row.status)) continue; return { ok: false, reason: `ACTRESS_NOT_READY_${row?.status || 'NONE'}` }; }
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
    if (check.ok) return { ok: true, file: raw, job_id: jobId, spoken_line: theme.spoken_line, evidence: check.evidence };
  }
  return { ok: false, reason: 'ACTRESS_QA_FAILED_TWICE' };
}
