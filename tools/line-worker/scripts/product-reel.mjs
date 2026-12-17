#!/usr/bin/env node
// 商品紹介リール（毎日 12:15 JST・0 円・Runway は使わない）。GitHub Actions の product-reel.yml から呼ぶ。
// 受信箱 docs/handoff/claude-inbox/2026-12-17-cowork-auto-product-reels.md（統括の修正 12/17 が優先）。
//
// 1. ops/social/product-picks.json（指名）を D1 に写す（Worker が楽天の公式 API で商品を探すため）
// 2. Worker の /api/social/product-reel-pick でその日の商品を受け取る（指名 → 値下がり の順。数字は D1・公式 API の値）
// 3. HOSHILU の商品ページ（本番）を 3 画面撮る（商品と今の価格・価格の記録・買える場所）。店の画像の下側はぼかす
// 4. 字幕を画面の上に重ね、最後の 1 枚（hoshilu.app へ）を足して ffmpeg で 1080×1920 の動画にする
// 5. 自動検査（長さ・大きさ・音・字幕の禁止語）→ R2 reels/product/<日付>.mp4 → social_post_queue に APPROVED（12:15 JST）
// 6. 指名を出した時は product-picks.json の行に posted_at を書く（ワークフローがコミットする）
// 検査に落ちた・商品が無い日は出さず、理由を出力する（作らない・ごまかさない）。
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync, existsSync, statSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { applyPhotoBands, PHOTO_BAND_RATIO } from './build-social-screens.mjs';
import {
  REEL_SECONDS, markPickPosted, picksSyncSql, productReelCaptionV2, productReelHtml, productReelInsertSql, productReelPostId, productReelScenes, productReelSlot,
  productReelThreadsInsertSql, productReelThreadsLink, productReelThreadsPostId
} from './product-reel-lib.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const PICKS_FILE = path.join(ROOT, 'ops/social/product-picks.json');
const WORK = path.resolve(process.env.PRODUCT_REEL_WORKDIR || path.join(ROOT, 'product-reel-work'));
const BASE = process.env.PRODUCT_REEL_BASE || 'https://hoshilu.app';
const MUSIC = path.join(ROOT, 'public/social/hoshilu-reel-9malls-pop-v1.mp4');
const WRANGLER = ['--yes', 'wrangler@4.121.0'];
const args = Object.fromEntries(process.argv.slice(2).map((a) => { const m = /^--([^=]+)=(.*)$/.exec(a); return m ? [m[1], m[2]] : [a.replace(/^--/, ''), 'true']; }));
const dryRun = args['dry-run'] === 'true';
mkdirSync(WORK, { recursive: true });
const report = { started_at: new Date().toISOString(), steps: [] };
const log = (message, extra = {}) => { report.steps.push({ at: new Date().toISOString(), message, ...extra }); console.log(`[product-reel] ${message}${Object.keys(extra).length ? ' ' + JSON.stringify(extra) : ''}`); };
const finish = (outcome) => { report.outcome = outcome; writeFileSync(path.join(WORK, 'report.json'), JSON.stringify(report, null, 2)); console.log(JSON.stringify(outcome)); process.exit(0); };

const run = (cmd, cmdArgs) => execFileSync(cmd, cmdArgs, { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 << 20, stdio: ['ignore', 'pipe', 'pipe'] });
const d1Rows = (out) => JSON.parse(out)[0]?.results || [];
const d1 = (sql) => d1Rows(run('npx', [...WRANGLER, 'd1', 'execute', 'PRODUCT_DB', '--remote', '--json', '--command', sql]));
const d1File = (sql, name) => { const file = path.join(WORK, name); writeFileSync(file, sql); return run('npx', [...WRANGLER, 'd1', 'execute', 'PRODUCT_DB', '--remote', '--json', '--file', file, '--yes']); };

const jstDate = (date = new Date()) => new Date(date.getTime() + 9 * 3600e3).toISOString().slice(0, 10);
const now = new Date();
// 日付の指定が無い時: 15:00 JST（06:00Z）より前なら今日、後なら翌日の分（夕方の手動・遅れた定時でも翌日の 12:15 に間に合わせる）
const date = /^\d{4}-\d{2}-\d{2}$/.test(String(args.date || '')) ? String(args.date)
  : now.getUTCHours() >= 6 ? jstDate(new Date(now.getTime() + 24 * 3600e3)) : jstDate(now);

// ---------- 1. 指名を D1 へ ----------
const picks = existsSync(PICKS_FILE) ? JSON.parse(readFileSync(PICKS_FILE, 'utf8')) : [];
// 指名の写しは試作（--dry-run）でも行う（Worker が指名から選べるように。投稿の予約・R2 は試作では書かない）
d1File(picksSyncSql(picks, now), 'picks.sql');
log('picks synced', { count: picks.length, open: picks.filter((pick) => !pick.posted_at).length });

// 同じ日の行が既にあれば何もしない（定時が 2 回走っても 1 本）
const postId = productReelPostId(date);
if (!dryRun && d1(`SELECT post_id FROM social_post_queue WHERE post_id='${postId}'`).length) finish({ ok: true, skipped: 'ALREADY_QUEUED', post_id: postId });

// ---------- 2. その日の商品 ----------
// 試し（--dry-run だけ）: PRODUCT_REEL_PICK_FILE にその日の商品の JSON を置くと、Worker に聞かずにそれで作る
const pickFile = dryRun ? String(process.env.PRODUCT_REEL_PICK_FILE || '') : '';
const { pick } = pickFile
  ? { pick: JSON.parse(readFileSync(pickFile, 'utf8')) }
  : await (await fetch(`${BASE}/api/social/product-reel-pick?for=${date}`, { headers: { accept: 'application/json', 'user-agent': 'HOSHILU-product-reel' } })).json();
if (!pick || pick.source === 'none' || !(pick.price > 0) || pick.date !== date) finish({ ok: false, reason: `NO_PRODUCT:${pick?.reason || pick?.source || 'unknown'}`, tried: pick?.tried || [] });
log('pick', { source: pick.source, record_key: pick.record_key, price: pick.price, marketplace: pick.marketplace });

// ---------- 3. 素材: HOSHILU の商品ページから「商品の写真」と「値段の証拠（価格の記録 or 今の価格）」を撮る ----------
// 商品の写真は API の画像を直接使わず、HOSHILU の商品ページに出ている写真を切り出す（API 規約の SNS 利用が未確認のため。
// video-spec「だめなら商品ページの画面の中の画像＋大きい文字で」）。店の写真の下側（価格などの焼き込み）はぼかす。
const { chromium } = await import('playwright');
const browser = await chromium.launch();
const toDataUrl = (file) => `data:image/png;base64,${readFileSync(file).toString('base64')}`;
let photoFile = '';
let proofFile = '';
const stills = [];
const out = path.join(WORK, `product-reel-${date.replaceAll('-', '')}.mp4`);
let safety = [];
try {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, locale: 'ja-JP', isMobile: true, hasTouch: true,
    bypassCSP: true, serviceWorkers: 'block',
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1 HOSHILU-product-reel' });
  await context.route(/^https?:\/\/(?:[a-z0-9-]+\.)*valuecommerce\.(?:com|ne\.jp)(?:[/:?]|$)/iu, (route) => route.abort());
  const page = await context.newPage();
  // ?qa=1: 人の訪問に数えない（KPI の除外）
  await page.goto(`${BASE}${pick.product_path}&qa=1`, { waitUntil: 'load', timeout: 60000 });
  await page.waitForSelector('.product-now', { timeout: 30000 });
  await page.waitForSelector('.product-offers, .product-now-missing', { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(1500);
  // 商品ページに「今の価格」が出ていない（販売終了・取得失敗）商品は出さない
  if (!(await page.locator('.product-now-price').count()) || await page.locator('.product-now-missing').count()) finish({ ok: false, reason: 'CURRENT_PRICE_NOT_SHOWN', record_key: pick.record_key });
  await page.addStyleTag({ content: `.tab-bar,.install-banner,.pwa-install,.toast,[role="dialog"],.cookie-banner,.sticky-cta{display:none!important}
.hoshilu-reel-photo{position:relative!important;display:block!important;background:#fff}
.hoshilu-photo-band{position:absolute!important;inset:0!important;margin:0!important;overflow:hidden!important;background:#fff!important;clip-path:inset(${Math.round((1 - PHOTO_BAND_RATIO) * 100)}% 0 0 0)!important;z-index:1!important;pointer-events:none!important}
.hoshilu-photo-band img{position:absolute!important;inset:0!important;width:100%!important;height:100%!important;margin:0!important;filter:blur(12px) saturate(.7)!important;transform:scale(1.3)!important;transform-origin:50% 85%!important}` });
  await page.evaluate(() => {
    for (const img of document.querySelectorAll('.product-head > img, .product-head img')) {
      if (img.closest('.hoshilu-reel-photo')) continue;
      const wrap = document.createElement('span');
      wrap.className = 'hoshilu-reel-photo';
      img.replaceWith(wrap);
      wrap.append(img);
    }
  });
  // ぼかしの複製の写真が読み込まれるまで待ってから確かめる（読み込み前は masked が 0 になる）
  let bands = await page.evaluate(applyPhotoBands, ['.hoshilu-reel-photo']);
  for (let tries = 0; tries < 10 && bands.photos > bands.masked; tries += 1) {
    await page.waitForTimeout(500);
    bands = await page.evaluate(applyPhotoBands, ['.hoshilu-reel-photo']);
  }
  if (!bands.photos || bands.photos > bands.masked) finish({ ok: false, reason: 'PRODUCT_PHOTO_NOT_READY', bands });
  photoFile = path.join(WORK, 'photo.png');
  await page.locator('.hoshilu-reel-photo').first().screenshot({ path: photoFile });
  // 値段の証拠: 価格の記録のグラフがあればそれ、無ければ「今いくら？」
  const hasChart = await page.locator('.product-history .product-chart').count();
  proofFile = path.join(WORK, 'proof.png');
  await page.locator(hasChart ? '.product-history' : '.product-now').first().screenshot({ path: proofFile });
  log('materials captured', { photo: true, proof: hasChart ? 'history' : 'now' });

  // ---------- 4. 動画（30 コマ／秒で 1 コマずつ描いて ffmpeg でつなぐ） ----------
  const stage = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  await stage.setContent(productReelHtml({ pick, photo: toDataUrl(photoFile), proof: toDataUrl(proofFile) }), { waitUntil: 'load' });
  await stage.evaluate(() => document.fonts.ready);
  const framesDir = path.join(WORK, 'frames');
  mkdirSync(framesDir, { recursive: true });
  const FPS = 30;
  const total = REEL_SECONDS * FPS;
  for (let index = 0; index < total; index += 1) {
    const t = index / FPS;
    await stage.evaluate((value) => window.seek(value), t);
    // 文字が安全域から出ていないか・欠けていないか（場面ごとに 1 回）
    if ([30, 120, 255, 300, 360, 420].includes(index)) safety.push(...(await stage.evaluate(() => window.check())).map((item) => `${t.toFixed(1)}s ${item}`));
    await stage.screenshot({ path: path.join(framesDir, `f${String(index).padStart(4, '0')}.jpg`), type: 'jpeg', quality: 92 });
  }
  // 統括の確認用のスクショ（0 秒・7 秒・13 秒）
  for (const second of [0, 7, 13]) {
    const file = path.join(WORK, `still-${String(second).padStart(2, '0')}s.jpg`);
    await stage.evaluate((value) => window.seek(value), second === 0 ? 0.6 : second);
    await stage.screenshot({ path: file, type: 'jpeg', quality: 88 });
    stills.push(file);
  }
} finally { await browser.close(); }
execFileSync('ffmpeg', ['-y', '-v', 'error', '-framerate', '30', '-i', path.join(WORK, 'frames', 'f%04d.jpg'), '-stream_loop', '-1', '-i', MUSIC,
  '-filter_complex', `[0:v]format=yuv420p[vout];[1:a]atrim=0:${REEL_SECONDS},afade=t=in:d=0.3,afade=t=out:st=${REEL_SECONDS - 1.2}:d=1.2,volume=0.7[aout]`,
  '-map', '[vout]', '-map', '[aout]', '-t', String(REEL_SECONDS), '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-pix_fmt', 'yuv420p', '-r', '30',
  '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', out], { stdio: 'inherit' });

// コマの画像は消す（成果物には動画・素材・確認用のスクショだけ残す）
rmSync(path.join(WORK, 'frames'), { recursive: true, force: true });

// ---------- 5. 自動検査 ----------
const probe = JSON.parse(run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration,size:stream=codec_type,width,height', '-of', 'json', out]));
const video = probe.streams.find((stream) => stream.codec_type === 'video');
const audio = probe.streams.find((stream) => stream.codec_type === 'audio');
const duration = Number(probe.format.duration);
const caption = productReelCaptionV2(pick);
const scenes = productReelScenes(pick);
const sceneText = JSON.stringify(scenes);
const checks = {
  size_1080x1920: video?.width === 1080 && video?.height === 1920,
  duration_12_to_16: duration >= 12 && duration <= 16,
  has_audio: Boolean(audio),
  file_under_100mb: statSync(out).size < 100 * 1024 * 1024,
  caption_pr_first: caption.startsWith('PR｜'),
  text_inside_safe_area: safety.length === 0,
  no_cheapest_claim: !/最安/u.test(`${caption} ${sceneText}`),
  no_experience_or_effect_claim: !/使ってみた|効果があ|効いた|治る|生える|改善します/u.test(`${caption} ${sceneText}`),
  numbers_from_pick: scenes.prices.every((item) => item.price > 0) && caption.includes(Math.round(scenes.prices[0].price).toLocaleString('ja-JP'))
};
log('qa', { checks, duration, safety: safety.slice(0, 10), stills: stills.map((file) => path.basename(file)) });
if (!Object.values(checks).every(Boolean)) finish({ ok: false, reason: 'QA_FAILED', checks, safety: safety.slice(0, 10) });
if (dryRun) finish({ ok: true, dry_run: true, file: out, caption, checks });

// ---------- 6. R2 → 投稿の予約 ----------
const r2Key = `reels/product/${date.replaceAll('-', '')}.mp4`;
run('npx', [...WRANGLER, 'r2', 'object', 'put', `hoshilu-social-media/${r2Key}`, '--file', out, '--content-type', 'video/mp4', '--remote']);
const mediaUrl = `${BASE}/social/${r2Key}`;
const head = await fetch(mediaUrl, { method: 'HEAD' });
if (!head.ok || !/video\/mp4/u.test(head.headers.get('content-type') || '')) finish({ ok: false, reason: `MEDIA_NOT_SERVED_${head.status}`, media_url: mediaUrl });
const existing = d1(`SELECT scheduled_at FROM social_post_queue WHERE platform='INSTAGRAM' AND status IN ('APPROVED','PUBLISHING','PUBLISHED') AND scheduled_at BETWEEN '${date}T02:00:00Z' AND '${date}T05:00:00Z'`).map((row) => row.scheduled_at);
const slot = productReelSlot(date, existing, new Date());
if (!slot) finish({ ok: false, reason: 'SLOT_PASSED', date });
// Instagram と Threads は同じ検査を通った同じ動画を、1 つの SQL で一緒に入れる（どちらかだけは出さない）。Threads は 15 分後。
const threadsSlot = new Date(slot.getTime() + 15 * 60 * 1000);
const threadsLink = productReelThreadsLink(pick);
if (!threadsLink || /[^\x21-\x7e]/u.test(threadsLink) || threadsLink.includes('%')) finish({ ok: false, reason: 'THREADS_LINK_NOT_ASCII' });
d1File([
  productReelInsertSql({ pick, mediaUrl, scheduledAt: slot, caption, now: new Date() }),
  productReelThreadsInsertSql({ pick, mediaUrl, scheduledAt: threadsSlot, now: new Date() })
].join('\n'), 'insert.sql');
const queued = d1(`SELECT post_id,status,scheduled_at,content_format FROM social_post_queue WHERE post_id='${postId}'`)[0];
const threadsQueued = d1(`SELECT post_id,status,scheduled_at,content_format FROM social_post_queue WHERE post_id='${productReelThreadsPostId(date)}'`)[0];
log('queued', { instagram: queued || null, threads: threadsQueued || null });
// 着地の確認: Threads のリンクが商品ページへ 302 すること
const landing = await fetch(`${threadsLink}&qa=1`, { redirect: 'manual' });
log('threads link', { status: landing.status, to_product: /^\/product\?key=|hoshilu\.app\/product\?key=/u.test(landing.headers.get('location') || '') });
if (!queued) finish({ ok: false, reason: 'QUEUE_INSERT_FAILED' });

// ---------- 7. 指名に posted_at ----------
if (pick.source === 'owner_pick') {
  writeFileSync(PICKS_FILE, `${JSON.stringify(markPickPosted(picks, pick), null, 2)}\n`);
  log('pick marked posted', { pick_ref: pick.pick_ref });
}
finish({ ok: true, post_id: postId, threads_post_id: threadsQueued?.post_id || '', scheduled_at: queued.scheduled_at, media_url: mediaUrl, source: pick.source, record_key: pick.record_key });
