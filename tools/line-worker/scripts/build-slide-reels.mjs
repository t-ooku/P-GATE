#!/usr/bin/env node
// 2026-12-11 大隆さん決定「リール投稿が 7 割、フィード投稿が 3 割」（無料の自動動画・投稿数は今のまま置き換え）。
// Instagram のカルーセルに使う画像の組（public/social/carousel/<組>/ と public/social/screens/<今日・明日>/<組>/）から
// 1080×1920 の縦動画（9〜15 秒・既存の音源 hoshilu-reel-9malls-pop-v1.mp4・ffmpeg だけで費用 0）を作り、
// R2（hoshilu-social-media）の reels/<carousel|screens>/<組>.mp4 に置く。投稿の時に Worker が見つけたらリールで出す
// （src/instagram-reels.mjs）。画像が前回と同じなら作り直さない（ops/social/slide-reels.json に画像のハッシュを残す）。
// 作れなかった組は何もしない（その投稿はカルーセルのまま出る）。画像づくり・撮影は止めない。
//
// 使い方: node scripts/build-slide-reels.mjs [--upload] [--now 2026-12-11T09:00:00Z]
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SOCIAL = path.join(ROOT, 'public', 'social');
const MUSIC = path.join(SOCIAL, 'hoshilu-reel-9malls-pop-v1.mp4');
const STATE = path.join(ROOT, 'ops', 'social', 'slide-reels.json');
const BUCKET = 'hoshilu-social-media';
const NAME = /^[A-Za-z0-9][A-Za-z0-9_-]*$/u;
// Amazon 紹介は自分で日曜のリールを作る（別の仕組み）。セラー向けの旧画像・見本は使わない。
const SKIP_DIR = /^(?:amazon-picks|sample-|seller)/u;
export const REEL_FADE = 0.3;
export const STATE_KEEP_DAYS = 14;

export function reelSeconds(count) {
  return Math.max(9, Math.min(15, Math.round(count * 2.3 * 10) / 10));
}

// n 枚（1080×1350）→ 1080×1920。1 枚ずつ 0.3 秒で切り替え。音は既存の音源をくり返して長さに合わせ、最後 0.8 秒で消す。
export function slideReelFfmpegArgs(frames, music, output, seconds = reelSeconds(frames.length), fade = REEL_FADE) {
  const n = frames.length;
  const each = (seconds + fade * (n - 1)) / n;
  const args = ['-y', '-v', 'error'];
  for (const frame of frames) args.push('-loop', '1', '-t', each.toFixed(3), '-i', frame);
  args.push('-stream_loop', '-1', '-i', music);
  // 上下の余白は同じ画像をぼかして敷く（縦いっぱいに見せる）。画像そのものは切らずに真ん中に置く。
  const parts = frames.map((_, i) => `[${i}:v]split=2[b${i}][f${i}];`
    + `[b${i}]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,boxblur=28:2,eq=brightness=-0.06[bb${i}];`
    + `[f${i}]scale=1080:1350:force_original_aspect_ratio=decrease[ff${i}];`
    + `[bb${i}][ff${i}]overlay=(W-w)/2:(H-h)/2,setsar=1,fps=30,format=yuv420p[v${i}]`);
  let last = 'v0';
  for (let i = 1; i < n; i += 1) {
    const out = i === n - 1 ? 'vout' : `x${i}`;
    parts.push(`[${last}][v${i}]xfade=transition=fade:duration=${fade}:offset=${(i * (each - fade)).toFixed(3)}[${out}]`);
    last = out;
  }
  if (n === 1) parts.push('[v0]null[vout]');
  parts.push(`[${n}:a]atrim=0:${seconds},asetpts=PTS-STARTPTS,afade=t=out:st=${(seconds - 0.8).toFixed(1)}:d=0.8[aout]`);
  args.push('-filter_complex', parts.join(';'), '-map', '[vout]', '-map', '[aout]',
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-pix_fmt', 'yuv420p', '-r', '30',
    '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', '-t', String(seconds), output);
  return args;
}

export function jstDateKey(date) {
  const shifted = new Date(date.getTime() + 9 * 60 * 60 * 1000);
  return `${shifted.getUTCFullYear()}${String(shifted.getUTCMonth() + 1).padStart(2, '0')}${String(shifted.getUTCDate()).padStart(2, '0')}`;
}

async function exists(file) {
  try { await stat(file); return true; } catch { return false; }
}

// 1.jpg, 2.jpg … が 2 枚以上つながって並んでいるフォルダの画像（番号順）。無ければ []。
export async function slideFrames(dir) {
  let names = [];
  try { names = await readdir(dir); } catch { return []; }
  const frames = [];
  for (let i = 1; i <= 10; i += 1) {
    if (!names.includes(`${i}.jpg`)) break;
    frames.push(path.join(dir, `${i}.jpg`));
  }
  return frames.length >= 2 ? frames : [];
}

// 対象の組を集める: carousel の全部（セラー向け・見本を除く）と、screens の今日・明日の組。
export async function collectSlideSets(socialRoot = SOCIAL, now = new Date()) {
  const sets = [];
  async function walk(root, rel, depth) {
    const dir = path.join(root, ...rel);
    const frames = await slideFrames(dir);
    if (rel.length && frames.length) sets.push({ key: `reels/${path.basename(root)}/${rel.join('/')}.mp4`, frames });
    if (depth >= 4) return;
    let entries = [];
    try { entries = await readdir(dir, { withFileTypes: true }); } catch { return; }
    for (const entry of entries) {
      if (!entry.isDirectory() || !NAME.test(entry.name) || SKIP_DIR.test(entry.name)) continue;
      await walk(root, [...rel, entry.name], depth + 1);
    }
  }
  await walk(path.join(socialRoot, 'carousel'), [], 0);
  const days = [jstDateKey(now), jstDateKey(new Date(now.getTime() + 24 * 60 * 60 * 1000))];
  for (const day of days) {
    const dayDir = path.join(socialRoot, 'screens', day);
    let entries = [];
    try { entries = await readdir(dayDir, { withFileTypes: true }); } catch { continue; }
    for (const entry of entries) {
      if (!entry.isDirectory() || !NAME.test(entry.name) || SKIP_DIR.test(entry.name)) continue;
      const frames = await slideFrames(path.join(dayDir, entry.name));
      if (frames.length) sets.push({ key: `reels/screens/${day}/${entry.name}.mp4`, frames });
    }
  }
  return sets;
}

export async function framesHash(frames) {
  const hash = createHash('sha256');
  for (const frame of frames) {
    hash.update(path.basename(frame));
    hash.update(await readFile(frame));
  }
  return hash.digest('hex');
}

// 古い撮影日の記録は消す（state を増やし続けない）。
export function pruneState(state, now = new Date(), keepDays = STATE_KEEP_DAYS) {
  const cutoff = jstDateKey(new Date(now.getTime() - keepDays * 24 * 60 * 60 * 1000));
  const next = {};
  for (const [key, value] of Object.entries(state || {})) {
    const match = /^reels\/screens\/(\d{8})\//u.exec(key);
    if (match && match[1] < cutoff) continue;
    next[key] = value;
  }
  return next;
}

function hasFfmpeg() {
  try { execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' }); return true; } catch { return false; }
}

async function main(argv) {
  const upload = argv.includes('--upload');
  const nowIndex = argv.indexOf('--now');
  const now = nowIndex >= 0 ? new Date(argv[nowIndex + 1]) : new Date();
  if (!hasFfmpeg()) { console.log('slide-reels: skipped FFMPEG_UNAVAILABLE'); return; }
  if (!(await exists(MUSIC))) { console.log('slide-reels: skipped MUSIC_MISSING'); return; }
  let state = {};
  try { state = JSON.parse(await readFile(STATE, 'utf8')); } catch { state = {}; }
  state = pruneState(state, now);
  const sets = await collectSlideSets(SOCIAL, now);
  const tmp = await mkdtemp(path.join(os.tmpdir(), 'slide-reels-'));
  let built = 0;
  let uploaded = 0;
  let unchanged = 0;
  let failed = 0;
  try {
    for (const set of sets) {
      const sha = await framesHash(set.frames);
      if (state[set.key] === sha) { unchanged += 1; continue; }
      const output = path.join(tmp, `${built}.mp4`);
      try {
        execFileSync('ffmpeg', slideReelFfmpegArgs(set.frames, MUSIC, output), { stdio: 'ignore', timeout: 180000 });
        if (!(await exists(output))) throw new Error('NO_OUTPUT');
        built += 1;
        if (upload) {
          execFileSync('npx', ['--yes', 'wrangler@4.121.0', 'r2', 'object', 'put', `${BUCKET}/${set.key}`,
            '--file', output, '--content-type', 'video/mp4', '--remote'], { stdio: 'ignore', timeout: 180000, cwd: ROOT });
          uploaded += 1;
          state[set.key] = sha;
        }
        console.log(`slide-reels: ${upload ? 'uploaded' : 'built'} ${set.key} (${set.frames.length} slides, ${reelSeconds(set.frames.length)}s)`);
      } catch (error) {
        failed += 1;
        console.log(`slide-reels: failed ${set.key} ${String(error?.message || error).slice(0, 80)}`);
      } finally {
        await rm(output, { force: true });
      }
    }
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }
  if (upload) {
    const sorted = Object.fromEntries(Object.entries(state).sort(([a], [b]) => a.localeCompare(b)));
    await writeFile(STATE, `${JSON.stringify(sorted, null, 2)}\n`);
  }
  console.log(`slide-reels: sets=${sets.length} built=${built} uploaded=${uploaded} unchanged=${unchanged} failed=${failed}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch((error) => {
    // 画像づくり・撮影を止めない
    console.log(`slide-reels: error ${String(error?.message || error).slice(0, 160)}`);
  });
}
