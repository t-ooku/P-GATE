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
import { mkdirSync, readFileSync, writeFileSync, existsSync, statSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { applyPhotoBands, PHOTO_BAND_RATIO } from './build-social-screens.mjs';
import {
  markPickPosted, picksSyncSql, productReelCaption, productReelInsertSql, productReelOverlays, productReelPostId, productReelSlot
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
if (!dryRun) d1File(picksSyncSql(picks, now), 'picks.sql');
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

// ---------- 3. 商品ページを撮る ----------
const overlays = productReelOverlays(pick);
const { chromium } = await import('playwright');
const browser = await chromium.launch();
const frames = [];
try {
  const context = await browser.newContext({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 3, locale: 'ja-JP', isMobile: true, hasTouch: true,
    bypassCSP: true, serviceWorkers: 'block',
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1 HOSHILU-product-reel' });
  await context.route(/^https?:\/\/(?:[a-z0-9-]+\.)*valuecommerce\.(?:com|ne\.jp)(?:[/:?]|$)/iu, (route) => route.abort());
  const page = await context.newPage();
  // ?qa=1: 人の訪問に数えない（KPI の除外）
  await page.goto(`${BASE}${pick.product_path}&qa=1`, { waitUntil: 'load', timeout: 60000 });
  await page.waitForSelector('.product-now', { timeout: 30000 });
  await page.waitForSelector('.product-offers, .product-now-missing', { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(1500);
  const offerCount = await page.locator('.product-offer-table tr, .product-offers li').count();
  // 商品ページに「今の価格」が出ていない（販売終了・取得失敗）商品は出さない
  if (!(await page.locator('.product-now-price').count()) || await page.locator('.product-now-missing').count()) finish({ ok: false, reason: 'CURRENT_PRICE_NOT_SHOWN', record_key: pick.record_key });
  await page.addStyleTag({ content: `.tab-bar,.install-banner,.pwa-install,.toast,[role="dialog"],.cookie-banner,.sticky-cta{display:none!important}
.topbar,.seo-header{position:static!important}
.hoshilu-reel-photo{position:relative!important;display:block!important}
.hoshilu-photo-band{position:absolute!important;inset:0!important;margin:0!important;overflow:hidden!important;background:#fff!important;clip-path:inset(${Math.round((1 - PHOTO_BAND_RATIO) * 100)}% 0 0 0)!important;z-index:1!important;pointer-events:none!important}
.hoshilu-photo-band img{position:absolute!important;inset:0!important;width:100%!important;height:100%!important;margin:0!important;filter:blur(12px) saturate(.7)!important;transform:scale(1.3)!important;transform-origin:50% 85%!important}
#hoshilu-reel-cap{position:fixed;left:10px;right:10px;top:10px;z-index:2147483647;background:rgba(20,16,40,.86);color:#fff;border-radius:16px;padding:12px 14px;font-family:"Noto Sans CJK JP","Noto Sans JP",sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.25)}
#hoshilu-reel-cap .k{font-size:11px;letter-spacing:.06em;color:#c9b8ff;margin:0 0 4px}
#hoshilu-reel-cap .t{font-size:20px;font-weight:800;line-height:1.3;margin:0}
#hoshilu-reel-cap .s{font-size:16px;font-weight:700;margin:6px 0 0;color:#ffe08a}
#hoshilu-reel-cap .n{font-size:11px;margin:4px 0 0;color:#ddd}` });
  // 店の写真の下側（価格などの焼き込み）をぼかす
  await page.evaluate(() => {
    for (const img of document.querySelectorAll('.product-head > img')) {
      const wrap = document.createElement('span');
      wrap.className = 'hoshilu-reel-photo';
      img.replaceWith(wrap);
      wrap.append(img);
    }
  });
  const bands = await page.evaluate(applyPhotoBands, ['.hoshilu-reel-photo', '.product-image-gallery']);
  const shots = [
    { selector: null, overlay: overlays[0] },
    { selector: '.product-history', overlay: overlays[1] },
    { selector: '.product-offers', overlay: overlays[2] }
  ];
  for (const [index, shot] of shots.entries()) {
    await page.evaluate(([selector, overlay]) => {
      const node = selector ? document.querySelector(selector) : null;
      const y = node ? node.getBoundingClientRect().top + window.scrollY - 150 : 0;
      window.scrollTo(0, Math.max(0, y));
      document.getElementById('hoshilu-reel-cap')?.remove();
      const cap = document.createElement('div');
      cap.id = 'hoshilu-reel-cap';
      for (const [cls, text] of [['k', overlay.kicker], ['t', overlay.title], ['s', overlay.sub], ['n', overlay.note]]) {
        if (!text) continue;
        const p = document.createElement('p'); p.className = cls; p.textContent = text; cap.append(p);
      }
      document.body.append(cap);
    }, [shot.selector, shot.overlay]);
    await page.waitForTimeout(600);
    const file = path.join(WORK, `frame-${index + 1}.png`);
    await page.screenshot({ path: file });
    frames.push(file);
  }
  log('screens captured', { frames: frames.length, offers: offerCount, photos: bands.photos, masked: bands.masked });
  if (bands.photos > bands.masked) finish({ ok: false, reason: 'PHOTO_BAND_NOT_APPLIED', bands });
  // 最後の 1 枚（hoshilu.app へ）
  const end = await context.newPage();
  await end.setContent(`<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;width:360px;height:640px;display:flex;flex-direction:column;justify-content:center;align-items:center;background:linear-gradient(160deg,#6d4aff,#2a1a7a);color:#fff;font-family:'Noto Sans CJK JP','Noto Sans JP',sans-serif;text-align:center">
<p style="font-size:13px;letter-spacing:.1em;color:#d9ceff;margin:0">PR</p>
<p style="font-size:28px;font-weight:800;line-height:1.35;margin:14px 24px">どこで、いくら？<br>価格の記録は HOSHILU</p>
<p style="font-size:22px;font-weight:800;margin:10px 0 0;background:#fff;color:#4a2fd0;border-radius:999px;padding:10px 22px">hoshilu.app</p>
<p style="font-size:14px;margin:22px 24px 0;line-height:1.6">@hoshilu.app のプロフィールのリンクから</p>
<p style="font-size:11px;margin:26px 24px 0;color:#d9ceff;line-height:1.5">価格は変わることがあります。購入前に販売ページで確認してください。</p></body></html>`);
  const endFile = path.join(WORK, 'frame-4.png');
  await end.screenshot({ path: endFile });
  frames.push(endFile);
} finally { await browser.close(); }

// ---------- 4. 動画 ----------
const SECONDS = [3.6, 3.6, 3.4, 2.8];
const FADE = 0.4;
const out = path.join(WORK, `product-reel-${date.replaceAll('-', '')}.mp4`);
const inputs = frames.flatMap((file, index) => ['-loop', '1', '-t', String(SECONDS[index] + FADE), '-i', file]);
const scale = frames.map((_, index) => `[${index}:v]scale=1080:1920:flags=lanczos,setsar=1,fps=30,format=yuv420p[v${index}]`).join(';');
let chain = '[v0]';
let offset = 0;
const xf = [];
for (let index = 1; index < frames.length; index += 1) {
  offset += SECONDS[index - 1];
  const label = index === frames.length - 1 ? '[vout]' : `[x${index}]`;
  xf.push(`${chain}[v${index}]xfade=transition=fade:duration=${FADE}:offset=${offset.toFixed(2)}${label}`);
  chain = label;
}
const total = SECONDS.reduce((sum, value) => sum + value, 0) + FADE;
const musicIndex = frames.length;
execFileSync('ffmpeg', ['-y', '-v', 'error', ...inputs, '-stream_loop', '-1', '-i', MUSIC,
  '-filter_complex', `${scale};${xf.join(';')};[${musicIndex}:a]atrim=0:${total.toFixed(2)},afade=t=in:d=0.4,afade=t=out:st=${(total - 1.2).toFixed(2)}:d=1.2,volume=0.6[aout]`,
  '-map', '[vout]', '-map', '[aout]', '-t', total.toFixed(2), '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-pix_fmt', 'yuv420p', '-r', '30',
  '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', out], { stdio: 'inherit' });

// ---------- 5. 自動検査 ----------
const probe = JSON.parse(run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration,size:stream=codec_type,width,height', '-of', 'json', out]));
const video = probe.streams.find((stream) => stream.codec_type === 'video');
const audio = probe.streams.find((stream) => stream.codec_type === 'audio');
const duration = Number(probe.format.duration);
const caption = productReelCaption(pick);
const overlayText = overlays.map((overlay) => Object.values(overlay).join(' ')).join(' ');
const checks = {
  size_1080x1920: video?.width === 1080 && video?.height === 1920,
  duration_5_to_90: duration >= 5 && duration <= 90,
  has_audio: Boolean(audio),
  file_under_100mb: statSync(out).size < 100 * 1024 * 1024,
  caption_pr_first: caption.startsWith('PR｜'),
  no_cheapest_claim: !/最安/u.test(`${caption} ${overlayText}`),
  no_experience_or_effect_claim: !/使ってみた|効果があ|効いた|治る|生える|改善します/u.test(`${caption} ${overlayText}`),
  numbers_from_pick: overlayText.includes(Math.round(pick.price).toLocaleString('ja-JP'))
};
log('qa', { checks, duration });
if (!Object.values(checks).every(Boolean)) finish({ ok: false, reason: 'QA_FAILED', checks });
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
d1File(productReelInsertSql({ pick, mediaUrl, scheduledAt: slot, caption, now: new Date() }), 'insert.sql');
const queued = d1(`SELECT post_id,status,scheduled_at,content_format FROM social_post_queue WHERE post_id='${postId}'`)[0];
log('queued', queued || {});
if (!queued) finish({ ok: false, reason: 'QUEUE_INSERT_FAILED' });

// ---------- 7. 指名に posted_at ----------
if (pick.source === 'owner_pick') {
  writeFileSync(PICKS_FILE, `${JSON.stringify(markPickPosted(picks, pick), null, 2)}\n`);
  log('pick marked posted', { pick_ref: pick.pick_ref });
}
finish({ ok: true, post_id: postId, scheduled_at: queued.scheduled_at, media_url: mediaUrl, source: pick.source, record_key: pick.record_key });
