// 2026-12-05 大隆さん「Amazon アフィリエイトで稼がせて。全て自動で」: Instagram の「◯◯に使える物、3 つ」カルーセルの画像（5 枚）。
// 毎日の撮影（build-social-screens.mjs）から呼ばれ、今日から 8 日先までの投稿日（火・木・金・日）の分を
// <screens>/amazon-picks/<YYYYMMDD>/1〜5.jpg と manifest.json に作る（既にある日は作り直さない＝予約済みの画像を変えない）。
// - 文字だけ（値下がり v4 と同じピンク #ff3d8b＋黒・淡い単色背景・影/枠なし）。Amazon・楽天の商品写真やロゴは使わない（指示書）。
// - 1 枚目: 左上に「PR」、大きく「◯◯に使える物、3 つ」。2〜4 枚目: 1 物 1 枚（番号・名前・使う場面の一言）。
//   5 枚目: 「リンクはプロフィールから」＋小さくアソシエイトの一文。右下に HOSHILU。
// - 14 日より古い日のフォルダは消す（配信ファイル数を増やし続けない）。
// - リールの日（日曜・12/20 から）は同じ 5 枚から reel.mp4 も作る（1080×1920・9 秒・既存の音源 hoshilu-reel-9malls-pop-v1.mp4・ffmpeg だけで費用 0）。
//   ffmpeg が無い・失敗した時は動画なし（manifest に reel を書かない）→ その日はカルーセルで積まれる。日々の撮影は止めない。
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, readdir, rm, stat, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { AMAZON_PICKS_IG, amazonPicksIgDateKeys, amazonPicksSlides, isAmazonPicksReelDay } from '../src/amazon-picks-instagram.mjs';

const REEL_MUSIC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'social', 'hoshilu-reel-9malls-pop-v1.mp4');
const REEL_SECONDS = 9;
const REEL_FADE = 0.3;

const KEEP_DAYS = 14;

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/gu, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

const BASE_CSS = `*{margin:0;padding:0;box-sizing:border-box}
html,body{width:1080px;height:1350px;background:#fff0f6;color:#111;font-family:"Noto Sans CJK JP","Noto Sans JP",sans-serif;font-weight:700;overflow:hidden}
.pr{position:absolute;left:60px;top:56px;background:#ff3d8b;color:#fff;font-size:34px;letter-spacing:.08em;padding:6px 22px;border-radius:12px}
.logo{position:absolute;right:60px;bottom:48px;font-size:28px;letter-spacing:.08em;color:#ff3d8b}
.page{position:absolute;left:60px;bottom:48px;font-size:26px;color:#111}`;

export function amazonPicksSlideHtml(slides, index, { reel = false } = {}) {
  const total = AMAZON_PICKS_IG.slides;
  const pageNo = `<div class="page">${index + 1} / ${total}</div>`;
  const common = `<div class="pr">PR</div>${pageNo}<div class="logo">HOSHILU</div>`;
  let body = '';
  let css = '';
  if (index === 0) {
    const size = Math.min(104, Math.floor(950 / Math.max(1, slides.scene.length)));
    css = `.title{position:absolute;left:60px;right:60px;top:380px;font-size:${size}px;line-height:1.3;letter-spacing:-.02em;white-space:nowrap}
.title b{color:#ff3d8b}.sub{position:absolute;left:62px;top:930px;font-size:40px;line-height:1.5}`;
    body = `<div class="title"><b>${escapeHtml(slides.scene)}</b><br>に使える物、3 つ</div><div class="sub">これ地味に助かるやつ。<br>${reel ? '3 つ続けて見せるね ↓' : 'スワイプして見てね →'}</div>`;
  } else if (index >= 1 && index <= 3) {
    const item = slides.items[index - 1];
    css = `.num{position:absolute;left:60px;top:260px;width:200px;height:200px;border-radius:50%;background:#ff3d8b;color:#fff;display:grid;place-items:center;font-size:120px}
.label{position:absolute;left:60px;right:60px;top:540px;font-size:${item.label.length > 10 ? 76 : item.label.length > 8 ? 86 : 100}px;white-space:nowrap;line-height:1.2;letter-spacing:-.02em}
.line{position:absolute;left:62px;right:60px;top:820px;font-size:50px;line-height:1.45;color:#111}
.scene{position:absolute;left:62px;top:180px;font-size:30px;color:#ff3d8b}`;
    body = `<div class="scene">${escapeHtml(slides.scene)}に</div><div class="num">${index}</div><div class="label">${escapeHtml(item.label)}</div><div class="line">${escapeHtml(item.line)}</div>`;
  } else {
    css = `.end{position:absolute;left:60px;right:60px;top:380px;font-size:80px;white-space:nowrap;line-height:1.25;letter-spacing:-.02em}
.end b{color:#ff3d8b}.how{position:absolute;left:62px;right:60px;top:780px;font-size:40px;line-height:1.5}
.note{position:absolute;left:62px;right:60px;top:1080px;font-size:26px;line-height:1.5}`;
    body = `<div class="end">今の値段は<br><b>リンクは</b><br><b>プロフィールから</b></div><div class="how">3 つまとめて 1 ページにしています。<br>値段は変わるので、買う前に確認してね。</div><div class="note">${escapeHtml(slides.note)}<br>※リンク先には広告（アフィリエイト）を含みます。</div>`;
  }
  return `<!doctype html><html lang="ja"><head><meta charset="utf-8"><style>${BASE_CSS}\n${css}</style></head><body>${common}${body}</body></html>`;
}

export async function cleanOldAmazonPicks(rootDir, now = new Date()) {
  const cutoff = new Date(now.getTime() + 9 * 3600 * 1000 - KEEP_DAYS * 86400 * 1000);
  const cutoffKey = `${cutoff.getUTCFullYear()}${String(cutoff.getUTCMonth() + 1).padStart(2, '0')}${String(cutoff.getUTCDate()).padStart(2, '0')}`;
  let removed = 0;
  let names = [];
  try { names = await readdir(rootDir); } catch { return 0; }
  for (const name of names) {
    if (/^\d{8}$/u.test(name) && name < cutoffKey) {
      await rm(path.join(rootDir, name), { recursive: true, force: true });
      removed += 1;
    }
  }
  return removed;
}

// 5 枚（1080×1350）→ 1080×1920 の縦動画。1 枚 ≒2 秒、0.3 秒で切り替え、合計 9 秒。音は既存の 9 秒の音源（最後 0.8 秒で消す）。
export function amazonPicksReelFfmpegArgs(frames, music, output, seconds = REEL_SECONDS, fade = REEL_FADE) {
  const n = frames.length;
  const each = (seconds + fade * (n - 1)) / n;
  const args = ['-y', '-v', 'error'];
  for (const frame of frames) args.push('-loop', '1', '-t', each.toFixed(3), '-i', frame);
  args.push('-i', music);
  const parts = frames.map((_, i) => `[${i}:v]scale=1080:1350,pad=1080:1920:0:285:color=0xfff0f6,setsar=1,fps=30,format=yuv420p[v${i}]`);
  let last = 'v0';
  for (let i = 1; i < n; i += 1) {
    const out = i === n - 1 ? 'vout' : `x${i}`;
    parts.push(`[${last}][v${i}]xfade=transition=fade:duration=${fade}:offset=${(i * (each - fade)).toFixed(3)}[${out}]`);
    last = out;
  }
  parts.push(`[${n}:a]atrim=0:${seconds},afade=t=out:st=${seconds - 0.8}:d=0.8[aout]`);
  args.push('-filter_complex', parts.join(';'), '-map', '[vout]', '-map', '[aout]',
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-pix_fmt', 'yuv420p', '-r', '30',
    '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', '-t', String(seconds), output);
  return args;
}

function hasFfmpeg() {
  try { execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' }); return true; } catch { return false; }
}

// CI（撮影）には ffmpeg が入っていないことがあるので、無ければ 1 回だけ入れてみる（3 分で諦める）。
function ensureFfmpeg() {
  if (hasFfmpeg()) return true;
  if (!process.env.CI) return false;
  try {
    execFileSync('sudo', ['timeout', '180', 'apt-get', 'install', '-y', '-qq', '--no-install-recommends', 'ffmpeg'], { stdio: 'ignore', timeout: 200000 });
  } catch { return false; }
  return hasFfmpeg();
}

async function buildAmazonPicksReel({ composer, slides, dir }) {
  if (!ensureFfmpeg()) return { ok: false, reason: 'FFMPEG_UNAVAILABLE' };
  if (!(await exists(REEL_MUSIC))) return { ok: false, reason: 'MUSIC_MISSING' };
  const tmp = await mkdtemp(path.join(os.tmpdir(), 'amazon-picks-reel-'));
  try {
    const frames = [];
    for (let index = 0; index < AMAZON_PICKS_IG.slides; index += 1) {
      const frame = path.join(tmp, `${index + 1}.jpg`);
      await composer.setContent(amazonPicksSlideHtml(slides, index, { reel: true }), { waitUntil: 'load' });
      await writeFile(frame, await composer.screenshot({ type: 'jpeg', quality: 92, clip: { x: 0, y: 0, width: 1080, height: 1350 } }));
      frames.push(frame);
    }
    const output = path.join(dir, AMAZON_PICKS_IG.reel_file);
    execFileSync('ffmpeg', amazonPicksReelFfmpegArgs(frames, REEL_MUSIC, output), { stdio: 'ignore', timeout: 120000 });
    if (!(await exists(output))) return { ok: false, reason: 'FFMPEG_NO_OUTPUT' };
    return { ok: true };
  } catch (error) {
    await rm(path.join(dir, AMAZON_PICKS_IG.reel_file), { force: true });
    return { ok: false, reason: `FFMPEG_FAILED:${String(error?.status ?? error?.code ?? '').slice(0, 20)}` };
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }
}

async function exists(file) {
  try { await stat(file); return true; } catch { return false; }
}

// composer: 1080×1350 の Playwright ページ。screensDir: public/social/screens（日付フォルダの親）。
export async function buildAmazonPicksCards({ composer, screensDir, now = new Date() }) {
  const rootDir = path.join(screensDir, AMAZON_PICKS_IG.dir);
  const built = [];
  for (const dateKey of amazonPicksIgDateKeys(now)) {
    const dir = path.join(rootDir, dateKey);
    if (await exists(path.join(dir, 'manifest.json'))) continue;
    const slides = amazonPicksSlides(dateKey);
    if (!slides) continue;
    await mkdir(dir, { recursive: true });
    const files = [];
    for (let index = 0; index < AMAZON_PICKS_IG.slides; index += 1) {
      await composer.setContent(amazonPicksSlideHtml(slides, index), { waitUntil: 'load' });
      const file = `${index + 1}.jpg`;
      await writeFile(path.join(dir, file), await composer.screenshot({ type: 'jpeg', quality: 90, clip: { x: 0, y: 0, width: 1080, height: 1350 } }));
      files.push(file);
    }
    let reel = null;
    if (isAmazonPicksReelDay(dateKey)) {
      reel = await buildAmazonPicksReel({ composer, slides, dir });
      console.log(`amazon-picks reel ${dateKey}: ${reel.ok ? 'built' : `skipped ${reel.reason}`}`);
    }
    await writeFile(path.join(dir, 'manifest.json'), `${JSON.stringify({
      date: dateKey, theme_id: slides.theme_id, scene: slides.scene, items: slides.items.map((item) => item.label),
      files, size: [1080, 1350],
      ...(reel?.ok ? { reel: AMAZON_PICKS_IG.reel_file, reel_size: [1080, 1920], reel_seconds: REEL_SECONDS } : {}),
      ...(reel && !reel.ok ? { reel_skipped: reel.reason } : {}),
      built_at: new Date().toISOString()
    }, null, 2)}\n`);
    built.push(dateKey);
  }
  const removed = await cleanOldAmazonPicks(rootDir, now);
  return { built, removed };
}
