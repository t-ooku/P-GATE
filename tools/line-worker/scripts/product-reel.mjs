#!/usr/bin/env node
// 商品紹介リール（毎日 12:15 JST）。GitHub Actions の product-reel.yml から呼ぶ。
// 受信箱（12/17）: 2026-12-17-cowork-auto-product-reels.md（統括の修正が優先）・…-video-spec.md（動画の中身・統括レビュー）・
// …-product-reels-threads.md（Threads 12:30・商品ページ直行）・…-product-reels-ai-actress.md（月水金の AI 女優版。別の PR）。
//
// 流れ
// 1. ops/social/product-picks.json（指名）を D1 に写す（Worker が楽天・Yahoo! の公式 API で商品を探すため）
// 2. まだ予約していない「作った動画」（ops/social/product-reels/<日付>.json）があれば、それを先に扱う:
//    最初の 3 本（リール本体だけを数える。ストーリーズは数えない・12/18 修正）は統括の合格（ops/social/product-reel-approvals.json）があるものだけ予約。合格待ちの間は新しく作らない。
// 3. 無ければ、Worker の /api/social/product-reel-pick でその日の商品を受け取り、動画を作る（15 秒・1080×1920）:
//    商品の写真（大きいサイズ）・値段の差・販売ページの特徴・楽天と Yahoo! の価格・HOSHILU の価格の記録・プロフへ
// 4. 自動検査 → R2 reels/product/<日付>.mp4 → 確認用のスクショ 3 枚（0・7・11 秒）と記録を repo に置く
// 5. 予約: Instagram 12:15（前後 30 分に他の行があれば 12:45）・Threads はその 15 分後。2 行は 1 つの SQL で入れる。
//    公開の直前に Worker が価格を公式 API で取り直し、1 円でも違えば出さない（src/product-reels.mjs）。
import { execFileSync, spawnSync } from 'node:child_process';
import { appendFileSync, copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import {
  REEL_SECONDS, ACTRESS_HOOK_SECONDS, REEL_CTA_FROM, photoPriceText, picksSyncSql, publishedPickPosts, queuedOwnerPickPosts, productReelCaptionV2, productReelHtml, productReelInsertSql, productReelPostId, productReelScenes, productReelSlot,
  productReelSlotRevision, productReelExitCode, productReelFailureRecord, productReelThreadsInsertSql, productReelThreadsLink, productReelThreadsPostId, reviewState, productReelStoryInsertSql, productReelStoryPostId
} from './product-reel-lib.mjs';
import { actressHookSeconds, makeActressCut, nightSlotDay, zeroYenNightDay } from './product-reel-actress.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const REPO = path.resolve(ROOT, '..', '..');
const PICKS_FILE = path.join(ROOT, 'ops/social/product-picks.json');
const SETTINGS_FILE = path.join(ROOT, 'ops/social/product-reel-settings.json');
const APPROVALS_FILE = path.join(ROOT, 'ops/social/product-reel-approvals.json');
const BUILT_DIR = path.join(ROOT, 'ops/social/product-reels');
const RECORD_FILE = path.join(REPO, 'docs/handoff/claude-inbox/2026-12-17-cowork-auto-product-reels-video-spec.md');
const ASSETS_DIR = path.join(REPO, 'docs/handoff/claude-inbox/assets');
const WORK = path.resolve(process.env.PRODUCT_REEL_WORKDIR || path.join(ROOT, 'product-reel-work'));
const BASE = process.env.PRODUCT_REEL_BASE || 'https://hoshilu.app';
const MUSIC = path.join(ROOT, 'public/social/hoshilu-reel-9malls-pop-v1.mp4');
const WRANGLER = ['--yes', 'wrangler@4.121.0'];
// BGM（大隆さん 12/17「明るい音楽もBGMで流した方が良い」）: 既存の明るいポップ（hoshilu-reel-9malls-pop-v1）を全編に。
// 統括レビュー 12/17（1 本目）: BGM だけの区間が平均 -32.8 dB で聞こえなかった → 声も BGM も先に -14 LUFS にそろえ、
// 女優が話す間の BGM は約 10 dB 下（0.32）、話し終わった後はそのまま（1.0）。最後 1.2 秒でフェードアウト。音割れは limiter で防ぐ
// 棚のカードの画: 1080×1920 の 0 秒の画から、見出し〜顔〜商品名の 1080×1080 を切り出して 540px に
const REEL_COVER_FILTER = 'crop=1080:1080:0:240,scale=540:540:flags=lanczos';
const LOUDNORM = 'loudnorm=I=-14:TP=-1.5:LRA=11,aresample=44100';
const BGM_UNDER_VOICE = 0.32;
const BGM_FULL = 1.0;
const args = Object.fromEntries(process.argv.slice(2).map((a) => { const m = /^--([^=]+)=(.*)$/.exec(a); return m ? [m[1], m[2]] : [a.replace(/^--/, ''), 'true']; }));
const dryRun = args['dry-run'] === 'true';
const offline = process.env.PRODUCT_REEL_OFFLINE === '1';
mkdirSync(WORK, { recursive: true });
mkdirSync(BUILT_DIR, { recursive: true });
const report = { started_at: new Date().toISOString(), steps: [] };
const log = (message, extra = {}) => { report.steps.push({ at: new Date().toISOString(), message, ...extra }); console.log(`[product-reel] ${message}${Object.keys(extra).length ? ' ' + JSON.stringify(extra) : ''}`); };
// 2027-01-01 統括メモ: ok:false は終了コード 1（productReelExitCode）。作れなかった理由は <日付>.failed.json にも残す（試作・手元では書かない）
let failureDate = '';
let failurePick = null;
const finish = (outcome, code) => {
  report.outcome = outcome;
  writeFileSync(path.join(WORK, 'report.json'), JSON.stringify(report, null, 2));
  if (outcome?.ok === false && failureDate && !dryRun && !offline) {
    try {
      const file = path.join(BUILT_DIR, `${failureDate}.failed.json`);
      writeJson(file, productReelFailureRecord({ date: failureDate, outcome, pick: failurePick, previous: readJson(file, null) }));
    } catch (error) { console.log(`[product-reel] failure record not written: ${error.message}`); }
  }
  console.log(JSON.stringify(outcome));
  process.exit(productReelExitCode(outcome, code));
};

const run = (cmd, cmdArgs) => execFileSync(cmd, cmdArgs, { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 << 20, stdio: ['ignore', 'pipe', 'pipe'] });
const d1Rows = (out) => JSON.parse(out)[0]?.results || [];
// 本番 D1 の読み書きは、一時的な失敗（12/17 Runway の待ち中に 1 回）で止めないよう 3 回までやり直す
const retry = (fn) => { let last; for (let attempt = 1; attempt <= 3; attempt += 1) { try { return fn(); } catch (error) { last = error; spawnSync('sleep', [String(attempt * 5)]); } } throw last; };
const d1 = (sql) => (offline ? [] : retry(() => d1Rows(run('npx', [...WRANGLER, 'd1', 'execute', 'PRODUCT_DB', '--remote', '--json', '--command', sql]))));
const d1File = (sql, name) => { const file = path.join(WORK, name); writeFileSync(file, sql); return offline ? '' : run('npx', [...WRANGLER, 'd1', 'execute', 'PRODUCT_DB', '--remote', '--json', '--file', file, '--yes']); };
const readJson = (file, fallback) => { try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return fallback; } };
const writeJson = (file, value) => writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);

const jstDate = (date = new Date()) => new Date(date.getTime() + 9 * 3600e3).toISOString().slice(0, 10);
const now = new Date();
// 日付の指定が無い時: 15:00 JST（06:00Z）より前なら今日、後なら翌日の分
const date = /^\d{4}-\d{2}-\d{2}$/.test(String(args.date || '')) ? String(args.date)
  : now.getUTCHours() >= 6 ? jstDate(new Date(now.getTime() + 24 * 3600e3)) : jstDate(now);
failureDate = date;

// ---------- 1. 指名を D1 へ（試作でも行う。予約・R2 は試作では書かない） ----------
const settings = readJson(SETTINGS_FILE, {});
const approvals = readJson(APPROVALS_FILE, []);
// 統括 12/20（受信箱 2026-12-20-cowork-product-reels-improve.md 決定 1）: posted_at は、その日の Instagram リールが
// PUBLISHED になった指名だけに書く（予約しただけ・REVIEW_REQUIRED／CANCELLED で終わった指名は、また選べる）。
// 予約中（APPROVED／PUBLISHING）の指名は、Worker の直近 14 日の判定（その日の行が残っている）で 2 回選ばれない
const builtMetas = readdirSync(BUILT_DIR).filter((name) => /^\d{4}-\d{2}-\d{2}\.json$/u.test(name)).map((name) => readJson(path.join(BUILT_DIR, name), null)).filter(Boolean);
const openPosts = queuedOwnerPickPosts(builtMetas).filter((post) => readJson(PICKS_FILE, []).some((entry) => String(entry?.url || entry?.query || '').trim().slice(0, 200) === post.pick_ref && !entry.posted_at));
const publishedIds = openPosts.length
  ? new Set(d1(`SELECT post_id FROM social_post_queue WHERE platform='INSTAGRAM' AND status='PUBLISHED' AND post_id IN (${openPosts.map((post) => `'${post.post_id.replace(/'/gu, '')}'`).join(',')})`).map((row) => String(row.post_id)))
  : new Set();
const picks = publishedPickPosts(readJson(PICKS_FILE, []), openPosts, publishedIds);
if (publishedIds.size && !dryRun) { writeJson(PICKS_FILE, picks); log('picks marked posted (PUBLISHED)', { post_ids: [...publishedIds] }); }
d1File(picksSyncSql(picks, now), 'picks.sql');
log('picks synced', { count: picks.length, open: picks.filter((pick) => !pick.posted_at).length });

// 2026-12-19 大隆さん「削除したのは修正して作らないの？」→「AI女優で作り直す・できたらすぐ」:
// --remake=true: 公開したが消した日の動画を作り直す。その日の行が全部取り消し（APPROVED/PUBLISHING/PUBLISHED が 1 つも無い）の時だけ。
// 前の記録は <日付>.dropped-<時刻>.json に残す（作った動画の一覧・女優の直近の回には数えない）
let remakePick = null;
if (args.remake === 'true' && !existsSync(path.join(BUILT_DIR, `${date}.json`))) finish({ ok: false, reason: 'REMAKE_NOTHING_TO_REMAKE', date }, 1);
if (args.remake === 'true' && existsSync(path.join(BUILT_DIR, `${date}.json`))) {
  const active = dryRun && offline ? [] : d1(`SELECT post_id,status FROM social_post_queue WHERE creative_asset_id='product-reel-pick:${date}' AND status IN ('APPROVED','PUBLISHING','PUBLISHED')`);
  if (active.length) finish({ ok: false, reason: 'REMAKE_REFUSED_ACTIVE_ROWS', rows: active }, 1);
  const old = readJson(path.join(BUILT_DIR, `${date}.json`), {});
  // Worker は今日・明日の商品しか返さないので、作り直しは前の記録の商品をそのまま使う（値段は公開の直前に取り直す）
  // --repick=true: 前の商品は使わず、Worker で選び直す（12/19 リファ【中古】→ 加湿器）
  remakePick = args.repick !== 'true' && old.pick?.date === date && Number(old.pick?.price) > 0 ? old.pick : null;
  // 商品の種類は途中で切らない（#928 と同じ決まり: つなげて 12 字以内ならそのまま、長ければ最初の言葉）
  if (remakePick) {
    const tokens = String(remakePick.query || '').normalize('NFKC').split(/[\s　]+/u).filter(Boolean);
    const joined = tokens.join('');
    remakePick = { ...remakePick, label: joined && joined.length <= 12 ? joined : (tokens[0] || remakePick.label).slice(0, 12) };
  }
  if (!remakePick && args.repick !== 'true') finish({ ok: false, reason: 'REMAKE_PICK_MISSING', date }, 1);
  if (!dryRun) {
    writeJson(path.join(BUILT_DIR, `${date}.dropped-${Date.now()}.json`), { ...old, dropped_at: new Date().toISOString(), dropped_reason: 'remake_after_owner_deleted' });
    rmSync(path.join(BUILT_DIR, `${date}.json`));
  }
  log('remake: moved the earlier build aside', { date, dry_run: dryRun });
}

// --rebuild=true: その日の作った動画（確認待ち）を取り下げて作り直す（例: 12/17 AI 女優の生成が間に合わず 0 円版になった時）
if (args.rebuild === 'true' && existsSync(path.join(BUILT_DIR, `${date}.json`))) {
  const old = readJson(path.join(BUILT_DIR, `${date}.json`), {});
  if (!old.queued_at) {
    writeJson(path.join(BUILT_DIR, `${date}.json`), { ...old, dropped_at: new Date().toISOString(), dropped_reason: 'rebuild' });
    log('rebuild: dropped the earlier build', { date });
  }
}

// ---------- 2. 作ったが予約していない動画を先に扱う ----------
const pendingBuilt = readdirSync(BUILT_DIR).filter((name) => /^\d{4}-\d{2}-\d{2}\.json$/u.test(name)).sort()
  .map((name) => ({ file: path.join(BUILT_DIR, name), meta: readJson(path.join(BUILT_DIR, name), null) }))
  .filter((item) => item.meta && !item.meta.queued_at && !item.meta.dropped_at);
const queuedCount = Number(d1("SELECT COUNT(*) AS n FROM social_post_queue WHERE campaign_id='hoshilu-product-reel' AND platform='INSTAGRAM' AND post_id LIKE 'hoshilu-product-reel-instagram-%' AND status IN ('APPROVED','PUBLISHING','PUBLISHED')")[0]?.n || 0);

async function queueBuilt({ file, meta }) {
  const review = reviewState({ queuedCount, required: Number(settings.first_reviews_required ?? 3), approvals, pickDate: meta.pick.date });
  if (!review.ok) finish({ ok: true, awaiting_review: true, pick_date: meta.pick.date, note: review.note });
  // 予約する日（今日の枠に間に合わなければ明日）。動画の価格は公開の直前に Worker が取り直す
  const slotDate = now.getUTCHours() >= 6 ? jstDate(new Date(now.getTime() + 24 * 3600e3)) : jstDate(now);
  const existing = d1(`SELECT scheduled_at FROM social_post_queue WHERE platform='INSTAGRAM' AND status IN ('APPROVED','PUBLISHING','PUBLISHED') AND scheduled_at BETWEEN '${slotDate}T02:00:00Z' AND '${slotDate}T05:00:00Z'`).map((row) => row.scheduled_at);
  // 時刻の指定（例: 12/17 の 22:00 JST）があれば、それか 1 時間後のうち間に合う方。どちらも過ぎていれば、いつもの枠（12:15）
  let wanted = meta.publish_at ? [0, 60].map((minutes) => new Date(Date.parse(meta.publish_at) + minutes * 60000)).find((at) => at.getTime() > Date.now() + 10 * 60000) : null;
  // 統括 12/20 決定 3: 0 円版の夜が AI 女優版の夜枠（同じ時間帯の商品紹介リール）と重なる時は、AI 女優版を優先して 0 円版は 12:15
  if (wanted && !meta.actress) {
    const from = new Date(wanted.getTime() - 30 * 60000).toISOString();
    const to = new Date(wanted.getTime() + 30 * 60000).toISOString();
    const clash = d1(`SELECT post_id FROM social_post_queue WHERE campaign_id='hoshilu-product-reel' AND platform='INSTAGRAM' AND content_format='REEL' AND status IN ('APPROVED','PUBLISHING','PUBLISHED') AND scheduled_at BETWEEN '${from}' AND '${to}'`);
    if (clash.length) { log('zero-yen night slot overlaps; use the noon slot', { rows: clash }); wanted = null; }
  }
  const slot = wanted || productReelSlot(slotDate, existing, new Date());
  if (!slot) finish({ ok: true, skipped: 'SLOT_PASSED', slot_date: slotDate });
  // --post_date: 予約の post_id の日付（作り直しは選んだ日のまま -r3… で入れる。その日の別の回とぶつけない）
  // 12/28: 作り直した 12/28 の回を 0 時過ぎに出そうとしたら、予約の時刻の日付（12/29）で数え、12/29 の昼の回とぶつかって止まった。
  // 予約の日付は「指定（--post_date か記録の post_date）→ その動画の商品の日付 → 予約の時刻の日付」の順で決める（0 時をまたいでも作った日のまま）
  const datePattern = /^\d{4}-\d{2}-\d{2}$/u;
  const postDate = [meta.post_date, args.post_date, meta.pick?.date].find((value) => datePattern.test(String(value || ''))) || (wanted ? jstDate(wanted) : slotDate);
  const threadsLink = productReelThreadsLink(meta.pick);
  if (!threadsLink || /[^\x21-\x7e]/u.test(threadsLink) || threadsLink.includes('%')) finish({ ok: false, reason: 'THREADS_LINK_NOT_ASCII' });
  // 統括メモ 12/18: 取り消し行（CANCELLED など）だけの日は止めず、別の post_id（-r2…）で新しく入れる。既存行は書き換えない
  const sameDay = d1(`SELECT post_id,status FROM social_post_queue WHERE post_id='${productReelPostId(postDate)}' OR post_id LIKE '${productReelPostId(postDate)}-r%'`);
  const revision = productReelSlotRevision(sameDay, postDate);
  if (revision.active) finish({ ok: true, skipped: 'SLOT_ALREADY_QUEUED', slot_date: postDate, post_id: revision.post_id });
  const rev = revision.rev;
  if (rev) log('slot has only cancelled rows; queue with a new post_id', { slot_date: postDate, rev, rows: sameDay });
  if (dryRun) finish({ ok: true, dry_run: true, would_queue: { slot_date: postDate, slot: slot.toISOString() } });
  // Instagram リール → 15 分後 Threads → 30 分後 ストーリーズ（同じ動画）。3 行は 1 つの SQL で入れる
  d1File([
    productReelInsertSql({ pick: meta.pick, mediaUrl: meta.media_url, scheduledAt: slot, caption: meta.caption, now: new Date(), slotDate: postDate, aiGenerated: Boolean(meta.actress), rev }),
    productReelThreadsInsertSql({ pick: meta.pick, mediaUrl: meta.media_url, scheduledAt: new Date(slot.getTime() + 15 * 60 * 1000), now: new Date(), slotDate: postDate, aiGenerated: Boolean(meta.actress), rev }),
    productReelStoryInsertSql({ pick: meta.pick, mediaUrl: meta.story_media_url || meta.media_url, scheduledAt: new Date(slot.getTime() + 30 * 60 * 1000), now: new Date(), slotDate: postDate, rev })
  ].join('\n'), 'insert.sql');
  const queued = d1(`SELECT post_id,status,scheduled_at FROM social_post_queue WHERE post_id IN ('${productReelPostId(postDate, rev)}','${productReelThreadsPostId(postDate, rev)}','${productReelStoryPostId(postDate, rev)}')`);
  log('queued', { rows: queued });
  // 12/17: Threads の行だけ入らなかった（形式の値が表の決まりに無かった）。Instagram の行が入っていれば「予約済み」を記録して
  // 同じ動画を別の日にもう一度予約しないようにし、そのうえで実行を赤くして気づけるようにする
  if (!queued.some((row) => row.post_id === productReelPostId(postDate, rev))) finish({ ok: false, reason: 'QUEUE_INSERT_FAILED', rows: queued }, 1);
  const partial = queued.length !== 3;
  const landing = await fetch(`${threadsLink}&qa=1`, { redirect: 'manual' });
  log('threads link', { status: landing.status, to_product: /\/product\?key=/u.test(landing.headers.get('location') || '') });
  writeJson(file, { ...meta, queued_at: new Date().toISOString(), slot_date: postDate, scheduled_at: slot.toISOString(), post_id: productReelPostId(postDate, rev) });
  // 指名の posted_at は、ここ（予約）では書かない。次の実行の最初に PUBLISHED を確かめてから書く（統括 12/20 決定 1）
  if (partial) finish({ ok: false, reason: 'QUEUE_PARTIAL', rows: queued, slot_date: postDate }, 1);
  finish({ ok: true, queued: true, slot_date: postDate, scheduled_at: slot.toISOString(), pick_date: meta.pick.date, media_url: meta.media_url });
}
if (pendingBuilt.length && !dryRun) await queueBuilt(pendingBuilt[0]);

// ---------- 3. その日の商品 ----------
const pickFile = dryRun ? String(process.env.PRODUCT_REEL_PICK_FILE || '') : '';
const { pick } = remakePick ? { pick: remakePick } : pickFile
  ? { pick: JSON.parse(readFileSync(pickFile, 'utf8')) }
  : await (await fetch(`${BASE}/api/social/product-reel-pick?for=${date}`, { headers: { accept: 'application/json', 'user-agent': 'HOSHILU-product-reel' } })).json();
if (!pick || pick.source === 'none' || !(pick.price > 0) || pick.date !== date) finish({ ok: false, reason: `NO_PRODUCT:${pick?.reason || pick?.source || 'unknown'}`, tried: pick?.tried || [] });
if (!dryRun && existsSync(path.join(BUILT_DIR, `${date}.json`)) && !readJson(path.join(BUILT_DIR, `${date}.json`), {}).dropped_at) finish({ ok: true, skipped: 'ALREADY_BUILT', date });
failurePick = pick;
log('pick', { source: pick.source, type: pick.type, record_key: pick.record_key, offers: pick.offers });

// 大隆さん 12/18「AI女優の言葉や行動は毎回同じはやめてね」: 直近 5 回の女優のセリフ・行動・服を集めて、同じものを避ける
function recentActress(today) {
  const metas = existsSync(BUILT_DIR) ? readdirSync(BUILT_DIR).filter((name) => /^\d{4}-\d{2}-\d{2}\.json$/u.test(name) && name < `${today}.json`).sort().reverse() : [];
  const used = metas.map((name) => readJson(path.join(BUILT_DIR, name), {})).filter((meta) => meta.actress && !meta.dropped_at).slice(0, 5).map((meta) => meta.actress);
  return { lines: used.map((a) => a.spoken_line).filter(Boolean), actions: used.map((a) => a.action).filter(Boolean), outfits: used.map((a) => a.outfit).filter(Boolean) };
}
// ---------- 3b. 動く AI 女優（月・水・金と追加の日。作れない・検査に落ちた時は 0 円版） ----------
const themes = readJson(path.join(ROOT, 'ops/runway/auto/themes.json'), {});
let actressCut = null;
if (args.actress !== 'false') {
  const testClip = dryRun ? String(process.env.PRODUCT_REEL_ACTRESS_FILE || '') : '';
  const result = testClip ? { ok: true, file: testClip, job_id: 'test', spoken_line: '', speech_end: Number(process.env.PRODUCT_REEL_ACTRESS_SPEECH_END || 0) }
    : dryRun ? { ok: false, reason: 'DRY_RUN' } : await makeActressCut({ pick, date, settings, themes, d1, d1File, run, log, work: WORK, recent: recentActress(date), firstAttempt: Number(args.actress_from || 1) });
  if (result.ok) actressCut = result;
  else log('actress skipped (0 円版で作る)', { reason: result.reason });
}

// ---------- 4. 素材と動画 ----------
// 女優の部分の長さ（12/18: 話し終わりで切る。言葉の途中で切らない）。0 円版は使わない
const HOOK = actressCut ? actressHookSeconds(actressCut.speech_end) : ACTRESS_HOOK_SECONDS;
if (actressCut) log('actress hook', { speech_end: actressCut.speech_end || null, hook_seconds: HOOK });
const { chromium } = await import('playwright');
const browser = await chromium.launch();
const toDataUrl = (buffer, type) => `data:${type};base64,${Buffer.from(buffer).toString('base64')}`;
const stills = [];
const out = path.join(WORK, `product-reel-${date.replaceAll('-', '')}.mp4`);
// 12/28: AI 女優の回だけ、ストーリーズ用に動画内の AI 表示を入れた動画を別に作る
const storyOut = path.join(WORK, `product-reel-${date.replaceAll('-', '')}-story.mp4`);
const safety = [];
try {
  // 商品の写真（統括レビュー: 大きいサイズ。小さい写真しか無い商品は出さない）
  // 12/20 仮想100人テスト・大隆さん ok: 販売店の写真に値段の札（「半額 SALE 5,580円」）があると、HOSHILU の値段と食い違って見える。
  // 写真の文字を OCR で読み、値段・セールの文字が無い写真を先に使う。全部にある時（か OCR が無い時）は、最初の写真に注記を付ける
  const photoUrls = [...new Set([pick.photo_url, ...(Array.isArray(pick.photo_urls) ? pick.photo_urls : [])].filter((url) => /^https:\/\//u.test(String(url || ''))))].slice(0, 6);
  const probePage = await browser.newPage();
  const ocrReady = spawnSync('tesseract', ['--version'], { encoding: 'utf8' }).status === 0;
  const photoChecks = [];
  let chosenPhoto = null;
  for (const url of photoUrls) {
    const response = await fetch(url, { headers: { 'user-agent': 'HOSHILU-product-reel' } }).catch(() => null);
    if (!response?.ok) { photoChecks.push({ url, skip: 'fetch' }); continue; }
    const type = (response.headers.get('content-type') || 'image/jpeg').split(';')[0];
    const buffer = Buffer.from(await response.arrayBuffer());
    const dataUrl = toDataUrl(buffer, type);
    await probePage.setContent(`<img id="i" src="${dataUrl}">`);
    const size = await probePage.evaluate(() => new Promise((resolve) => { const i = document.getElementById('i'); const done = () => resolve({ w: i.naturalWidth, h: i.naturalHeight }); if (i.complete) done(); else i.onload = done; }));
    if (Math.min(size.w, size.h) < 400) { photoChecks.push({ url, skip: 'low_res', size }); continue; }
    let priceText = ocrReady ? '' : 'ocr_unavailable';
    if (ocrReady) {
      // 小さい札も読めるように 3 倍にしてから、まばらな文字（psm 11）とまとまった文字（psm 6）の両方で読む
      const raw = path.join(WORK, 'photo-ocr-src');
      const big = path.join(WORK, 'photo-ocr.png');
      writeFileSync(raw, buffer);
      const scaled = spawnSync('ffmpeg', ['-y', '-v', 'error', '-i', raw, '-vf', 'scale=iw*3:-1', big]);
      const text = scaled.status === 0 ? ['11', '6'].map((psm) => String(spawnSync('tesseract', [big, 'stdout', '-l', 'jpn+eng', '--psm', psm], { encoding: 'utf8' }).stdout || '')).join(' ') : '';
      priceText = scaled.status === 0 ? photoPriceText(text) : 'ocr_failed';
    }
    photoChecks.push({ url, size, price_text: priceText });
    if (!chosenPhoto) chosenPhoto = { url, dataUrl, size, priceText };
    if (!priceText) { chosenPhoto = { url, dataUrl, size, priceText }; break; }
  }
  await probePage.close();
  if (!chosenPhoto) finish({ ok: false, reason: photoChecks.some((item) => item.skip === 'low_res') ? 'LOW_RES_PHOTO' : 'PHOTO_FETCH_FAILED', photos: photoChecks });
  const photo = chosenPhoto.dataUrl;
  const photoSize = chosenPhoto.size;
  const photoNote = Boolean(chosenPhoto.priceText);
  pick.photo_used = chosenPhoto.url;
  log('photo', { used: chosenPhoto.url, note: photoNote, checks: photoChecks });

  // 値段の証拠（HOSHILU の商品ページ。価格の記録のグラフ、無ければ「今いくら？」）。?qa=1 で人の訪問に数えない
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, locale: 'ja-JP', isMobile: true, hasTouch: true,
    bypassCSP: true, serviceWorkers: 'block',
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1 HOSHILU-product-reel' });
  await context.route(/^https?:\/\/(?:[a-z0-9-]+\.)*valuecommerce\.(?:com|ne\.jp)(?:[/:?]|$)/iu, (route) => route.abort());
  const page = await context.newPage();
  await page.goto(`${BASE}${pick.product_path}&qa=1`, { waitUntil: 'load', timeout: 60000 });
  await page.waitForSelector('.product-now', { timeout: 30000 });
  await page.waitForSelector('.product-offers, .product-now-missing', { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(1500);
  if (!(await page.locator('.product-now-price').count()) || await page.locator('.product-now-missing').count()) finish({ ok: false, reason: 'CURRENT_PRICE_NOT_SHOWN', record_key: pick.record_key });
  await page.addStyleTag({ content: '.tab-bar,.install-banner,.pwa-install,.toast,[role="dialog"],.cookie-banner,.sticky-cta{display:none!important}' });
  const hasChart = await page.locator('.product-history .product-chart').count();
  // 12/20 仮想100人テスト: 値段がずっと同じ商品は、キャプションで「◯日間 ◯円のまま」と言う（商品ページの「価格の動き」の文から）
  const moveText = await page.locator('body').innerText().catch(() => '');
  const flat = /記録した\s*(\d+)\s*日間[^。]*?のまま変わっていません/u.exec(String(moveText));
  if (flat) pick.flat_days = Number(flat[1]);
  const proofFile = path.join(WORK, 'proof.png');
  await page.locator(hasChart ? '.product-history' : '.product-now').first().screenshot({ path: proofFile });
  log('materials', { photo: photoSize, proof: hasChart ? 'history' : 'now' });

  const stage = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  // 統括 12/18: 価格の記録のグラフは 1 秒。グラフが無い商品（「今いくら？」だけ）は証拠の画面を省く
  await stage.setContent(productReelHtml({ pick, photo, proof: toDataUrl(readFileSync(proofFile), 'image/png'), actress: Boolean(actressCut), chart: Boolean(hasChart), hook: HOOK, photoNote }), { waitUntil: 'load' });
  await stage.evaluate(() => document.fonts.ready);
  const framesDir = path.join(WORK, 'frames');
  mkdirSync(framesDir, { recursive: true });
  const FPS = 30;
  for (let index = 0; index < REEL_SECONDS * FPS; index += 1) {
    const t = index / FPS;
    await stage.evaluate((value) => window.seek(value), t);
    if ([15, 100, 200, 250, 300, 340].includes(index)) safety.push(...(await stage.evaluate(() => window.check())).map((item) => `${t.toFixed(1)}s ${item}`));
    // AI 女優の間（最初と最後）は字幕と商品の写真だけを透明の背景で撮り、あとで女優の映像に重ねる
    const overlay = actressCut && (t < HOOK - 1e-6 || t >= REEL_CTA_FROM);
    await stage.screenshot(overlay
      ? { path: path.join(framesDir, `${t < HOOK - 1e-6 ? 'a' : 'c'}${String(index).padStart(4, '0')}.png`), type: 'png', omitBackground: true }
      : { path: path.join(framesDir, `f${String(index).padStart(4, '0')}.jpg`), type: 'jpeg', quality: 92 });
    // 12/28: 投稿文の無いストーリーズ用に、AI の表示を入れた重ね画も撮る（女優の間だけ。値段の比べの画は同じ）
    if (overlay) {
      await stage.evaluate(() => window.setAiBand(true));
      await stage.screenshot({ path: path.join(framesDir, `${t < HOOK - 1e-6 ? 'sa' : 'sc'}${String(index).padStart(4, '0')}.png`), type: 'png', omitBackground: true });
      await stage.evaluate(() => window.setAiBand(false));
    }
  }
} finally { await browser.close(); }
const framesDir = path.join(WORK, 'frames');
if (actressCut) {
  // 女優の映像（720×1280 → 1080×1920）: 最初の 5.5 秒に見出しと写真を重ねる → 価格の比べ → 映像の最後の 3 秒に CTA を重ねる。
  // 声は最初の 5.5 秒だけ（最後の 3 秒は口を閉じて笑顔の部分。声は出さず BGM）
  const split = Math.round(HOOK * 30);
  const ctaStart = Math.round(REEL_CTA_FROM * 30);
  const ctaSeconds = REEL_SECONDS - REEL_CTA_FROM;
  const clipSeconds = Number(JSON.parse(run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'json', actressCut.file])).format?.duration || 8);
  // 最後の 3 秒は、話し終わったあとの部分をできるだけ使う（映像が短い時は終わりの 3 秒）
  const ctaFrom = Math.max(0, Math.min(clipSeconds - ctaSeconds, Math.max(HOOK - 0.5, Number(actressCut.speech_end) || 0)));
  const compose = (hookPrefix, ctaPrefix, file) => execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', actressCut.file,
    '-framerate', '30', '-start_number', '0', '-i', path.join(framesDir, `${hookPrefix}%04d.png`),
    '-framerate', '30', '-start_number', String(split), '-i', path.join(framesDir, 'f%04d.jpg'),
    '-framerate', '30', '-start_number', String(ctaStart), '-i', path.join(framesDir, `${ctaPrefix}%04d.png`),
    '-stream_loop', '-1', '-i', MUSIC,
    '-filter_complex', [
      '[0:v]split=2[v0][v1]',
      `[v0]trim=0:${HOOK},setpts=PTS-STARTPTS,scale=1080:1920:flags=lanczos,setsar=1,fps=30,format=yuv420p[base]`,
      '[1:v]format=rgba[ao]',
      '[base][ao]overlay=0:0:shortest=1,format=yuv420p[a]',
      '[2:v]format=yuv420p,setsar=1[b]',
      `[v1]trim=start=${ctaFrom}:end=${ctaFrom + ctaSeconds},setpts=PTS-STARTPTS,scale=1080:1920:flags=lanczos,setsar=1,fps=30,format=yuv420p[cbase]`,
      '[3:v]format=rgba[co]',
      '[cbase][co]overlay=0:0:shortest=1,format=yuv420p[c]',
      '[a][b][c]concat=n=3:v=1:a=0,format=yuv420p[vout]',
      `[0:a]atrim=0:${HOOK},asetpts=PTS-STARTPTS,${LOUDNORM},afade=t=out:st=${HOOK - 0.2}:d=0.2,apad=whole_dur=${REEL_SECONDS}[voice]`,
      `[4:a]atrim=0:${REEL_SECONDS},asetpts=PTS-STARTPTS,${LOUDNORM},volume='if(lt(t,${HOOK}),${BGM_UNDER_VOICE},${BGM_FULL})':eval=frame,afade=t=out:st=${REEL_SECONDS - 1.2}:d=1.2[bgm]`,
      '[voice][bgm]amix=inputs=2:normalize=0:duration=longest,alimiter=limit=0.89[aout]'
    ].join(';'),
    '-map', '[vout]', '-map', '[aout]', '-t', String(REEL_SECONDS), '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-pix_fmt', 'yuv420p', '-r', '30',
    '-c:a', 'aac', '-b:a', '160k', '-ar', '44100', '-movflags', '+faststart', file], { stdio: 'inherit' });
  // リール（Instagram・Threads）は表示なし。ストーリーズ用は表示あり（同じ映像・同じ音）
  compose('a', 'c', out);
  compose('sa', 'sc', storyOut);
} else {
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-framerate', '30', '-i', path.join(framesDir, 'f%04d.jpg'), '-stream_loop', '-1', '-i', MUSIC,
    '-filter_complex', `[0:v]format=yuv420p[vout];[1:a]atrim=0:${REEL_SECONDS},afade=t=in:d=0.3,${LOUDNORM},afade=t=out:st=${REEL_SECONDS - 1.2}:d=1.2,volume=${BGM_FULL},alimiter=limit=0.89[aout]`,
    '-map', '[vout]', '-map', '[aout]', '-t', String(REEL_SECONDS), '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-pix_fmt', 'yuv420p', '-r', '30',
    '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', out], { stdio: 'inherit' });
}
rmSync(framesDir, { recursive: true, force: true });
// 2026-12-18 トップの「Instagramで紹介中」の棚のカード用: 0 秒の画（商品の写真が出る前の 0.15 秒）を正方形に切り出す
const coverFile = path.join(WORK, 'cover.jpg');
execFileSync('ffmpeg', ['-y', '-v', 'error', '-ss', '0.15', '-i', out, '-frames:v', '1', '-vf', REEL_COVER_FILTER, '-q:v', '3', coverFile]);
// 確認用のスクショ（0・7・11 秒。12 秒になったので 13 秒 → 11 秒）は、できあがった動画から切り出す（女優の映像も入った見た目）
for (const second of [0, 7, 11]) {
  const file = path.join(WORK, `still-${String(second).padStart(2, '0')}s.jpg`);
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-ss', String(second === 0 ? 0.6 : second), '-i', out, '-frames:v', '1', '-q:v', '3', file]);
  stills.push(file);
}

// ---------- 5. 自動検査 ----------
const probe = JSON.parse(run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration,size:stream=codec_type,width,height,duration', '-of', 'json', out]));
const video = probe.streams.find((stream) => stream.codec_type === 'video');
const audio = probe.streams.find((stream) => stream.codec_type === 'audio');
const duration = Number(probe.format.duration);
// 音の大きさ（記録用）: 声の区間（0〜5.5 秒）と BGM だけの区間（6〜8.5 秒）の平均 dB とラウドネス（LUFS）
const measure = (from, to) => {
  const result = spawnSync('ffmpeg', ['-v', 'info', '-ss', String(from), '-t', String(to - from), '-i', out, '-vn', '-af', 'volumedetect,ebur128', '-f', 'null', '-'], { encoding: 'utf8' });
  const text = String(result.stderr || '');
  const db = /mean_volume:\s*(-?[\d.]+) dB/u.exec(text);
  const lufs = [...text.matchAll(/^\s*I:\s*(-?[\d.]+) LUFS/gmu)].pop();
  return { db: db ? Number(db[1]) : null, lufs: lufs ? Number(lufs[1]) : null };
};
const voiceSection = measure(0, HOOK);
const bgmSection = measure(6, 8.5);
const loudness = { voice_section_db: voiceSection.db, voice_section_lufs: voiceSection.lufs, bgm_only_db: bgmSection.db, bgm_only_lufs: bgmSection.lufs,
  bgm_under_voice: BGM_UNDER_VOICE, bgm_full: BGM_FULL, target: 'BGM だけ -16〜-14 dB（約 -14 LUFS）・声の間の BGM は約 10 dB 下' };
const caption = actressCut ? `${productReelCaptionV2(pick)}\n※この動画はAI生成・AI加工映像です` : productReelCaptionV2(pick);
const scenes = productReelScenes(pick);
const sceneText = JSON.stringify(scenes);
const checks = {
  size_1080x1920: video?.width === 1080 && video?.height === 1920,
  duration_12_to_16: duration >= 11.5 && duration <= 16,
  // 12/18: 映像だけ短くなる（音は 12 秒のまま）ことがあったので、映像の長さも確かめる
  video_full_length: Number(video?.duration || 0) >= 11.5,
  has_audio: Boolean(audio),
  file_under_100mb: statSync(out).size < 100 * 1024 * 1024,
  caption_pr_first: caption.startsWith('PR｜'),
  text_inside_safe_area: safety.length === 0,
  no_cheapest_claim: !/最安/u.test(`${caption} ${sceneText}`),
  no_experience_or_effect_claim: !/使ってみた|効果があ|効いた|治る|生える|改善します|おすすめ/u.test(`${caption} ${sceneText}`),
  sns_claim_only_with_basis: !scenes.hook.kicker.includes('SNS') || Boolean(pick.seen_on),
  ai_disclosure_when_actress: !actressCut || caption.includes('AI生成'),
  numbers_from_pick: scenes.prices.every((item) => item.price > 0) && caption.includes(Math.round(scenes.prices[0].price).toLocaleString('ja-JP'))
};
log('qa', { checks, duration, safety: safety.slice(0, 10), loudness });
if (!Object.values(checks).every(Boolean)) finish({ ok: false, reason: 'QA_FAILED', checks, safety: safety.slice(0, 10) });
if (dryRun) finish({ ok: true, dry_run: true, file: out, caption, checks, stills: stills.map((file) => path.basename(file)) });

// ---------- 6. R2・確認用のスクショ・記録 ----------
const r2Key = `reels/product/${date.replaceAll('-', '')}.mp4`;
run('npx', [...WRANGLER, 'r2', 'object', 'put', `hoshilu-social-media/${r2Key}`, '--file', out, '--content-type', 'video/mp4', '--remote']);
run('npx', [...WRANGLER, 'r2', 'object', 'put', `hoshilu-social-media/${r2Key.replace(/\.mp4$/u, '-cover.jpg')}`, '--file', coverFile, '--content-type', 'image/jpeg', '--remote']);
const mediaUrl = `${BASE}/social/${r2Key}`;
let storyMediaUrl = '';
if (actressCut && existsSync(storyOut)) {
  const storyKey = r2Key.replace(/\.mp4$/u, '-story.mp4');
  run('npx', [...WRANGLER, 'r2', 'object', 'put', `hoshilu-social-media/${storyKey}`, '--file', storyOut, '--content-type', 'video/mp4', '--remote']);
  storyMediaUrl = `${BASE}/social/${storyKey}`;
}
const head = await fetch(mediaUrl, { method: 'HEAD' });
if (!head.ok || !/video\/mp4/u.test(head.headers.get('content-type') || '')) finish({ ok: false, reason: `MEDIA_NOT_SERVED_${head.status}`, media_url: mediaUrl });
mkdirSync(ASSETS_DIR, { recursive: true });
const stillNames = stills.map((file) => {
  const name = `${date}-product-reel-${path.basename(file).replace(/^still-/u, '')}`;
  copyFileSync(file, path.join(ASSETS_DIR, name));
  return name;
});
const meta = { pick, caption, media_url: mediaUrl, ...(storyMediaUrl ? { story_media_url: storyMediaUrl } : {}), stills: stillNames, built_at: new Date().toISOString(), checks, loudness,
  actress: actressCut ? { job_id: actressCut.job_id, spoken_line: actressCut.spoken_line, action: actressCut.action || '', outfit: actressCut.outfit || '' } : null,
  publish_at: /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/u.test(String(args.publish_at || '')) ? String(args.publish_at)
    // 統括 12/18: 月・水・金の AI 女優版は 2 週間のうち半分を夜 21:45 JST（12:45Z）に出して、12:15 と比べる
    : actressCut && nightSlotDay(settings, date) ? `${date}T12:45:00Z`
      // 統括 12/20 決定 3: 12/22〜1/4 は 0 円版も 1 日おきに夜 21:45 JST（12:45Z）と昼 12:15 を交互に
      : !actressCut && zeroYenNightDay(settings, date) ? `${date}T12:45:00Z` : '',
  // 作り直しは選んだ日の post_id（-r3…）で予約する（--post_date）
  post_date: /^\d{4}-\d{2}-\d{2}$/u.test(String(args.post_date || '')) ? String(args.post_date) : '' };
writeJson(path.join(BUILT_DIR, `${date}.json`), meta);
const review = reviewState({ queuedCount, required: Number(settings.first_reviews_required ?? 3), approvals, pickDate: date });
appendFileSync(RECORD_FILE, `
### ${jstDate(new Date())} 自動（scripts/product-reel.mjs）: 商品紹介リール ${date} を作成${review.ok ? '' : `（統括の確認待ち。合格なら tools/line-worker/ops/social/product-reel-approvals.json に {"date": "${date}", "ok": true, "by": "cowork"} を足す）`}
- 商品: ${pick.product_name}（${pick.record_key}${pick.yahoo_record_key ? ` / ${pick.yahoo_record_key}` : ''}）・選び方 ${pick.source}／${pick.type}
- 価格: ${scenes.prices.map((item) => `${item.label} ${item.price.toLocaleString('ja-JP')}円`).join('、')}（${scenes.checked}）
- 1 行目: ${caption.split('\n')[0]}
- 音: 0〜5.5 秒（${actressCut ? '女優の声＋BGM' : 'BGM'}）平均 ${loudness.voice_section_db} dB（${loudness.voice_section_lufs} LUFS）、6〜8.5 秒（BGM だけ）平均 ${loudness.bgm_only_db} dB（${loudness.bgm_only_lufs} LUFS）。-14 LUFS にそろえた後の BGM の音量 ${BGM_UNDER_VOICE} → ${BGM_FULL}
- AI 女優: ${actressCut ? `あり（${actressCut.job_id}・セリフ「${actressCut.spoken_line}」）` : 'なし（0 円版）'}
- 予定: ${meta.publish_at ? `${meta.publish_at}（間に合わなければ 1 時間後、それも過ぎたら翌日 12:15）` : '12:15 JST'}・Threads 15 分後・ストーリーズ 30 分後
- 動画: ${mediaUrl}
- スクショ（0・7・11 秒）: ${stillNames.map((name) => `![${name}](assets/${name})`).join(' ')}
`);
log('built', { media_url: mediaUrl, stills: stillNames, awaiting_review: !review.ok });
if (!review.ok) finish({ ok: true, awaiting_review: true, built: date, media_url: mediaUrl });
await queueBuilt({ file: path.join(BUILT_DIR, `${date}.json`), meta });
