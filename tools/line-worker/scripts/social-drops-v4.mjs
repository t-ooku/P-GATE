// 2026-12-01 大隆さん（11/22 の値下がり投稿 1 枚目のスクショを見て）「これダサいって」→ Cowork 指示
// docs/handoff/claude-inbox/2026-12-01-cowork-drops-card-redesign.md:
// 値下がり投稿の画像を「スマホ枠＋サイトのスクショ＋ぼかし」から、商品写真が主役の 1080×1350 の 1 枚にする（v4）。
// - 写真は大きく（正方形・横幅の 9 割）。背景は淡い単色。ぼかしは使わない。
// - 写真に文字（価格・OFF・日本語の宣伝文句・店のロゴ）が読めた商品は飛ばす（端末内の tesseract。外部送信・課金なし）。
//   候補は値下がりページの data-focus（最大 8）→ 足りなければページの他の商品で 16 まで広げる。3 商品に満たなければ作らない。
// - 商品名は出さない。ジャンルの小さなタグ 1 つ・大きな「-◯%」シール 1 つ・短い一言 1 行・ロゴは右下に小さく。
//   説明文（ホシルの記録で、14 日間の最高値から…）は最後の 1 枚に 1 回だけ小さく。色はピンク 1 色＋黒。影・枠・縁取りなし。
// - まずはサンプル（public/social/screens/sample-drops-v4/）だけを作る。本番の drops/warm の画像・投稿キューは変えない
//   （大隆さんの OK の後に Cowork が切り替えを判断する）。Worker（src/social-screens.mjs）は日付フォルダしか読まない。
import { mkdir, writeFile, mkdtemp, copyFile, rm } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { notForYoungCard } from '../src/owned-media.mjs';

export const DROPS_V4_SAMPLE_DIR = 'sample-drops-v4';
// サンプルを作る期間（JST）。OK が出るまでの見本なので、日付フォルダの撮影に毎日足し続けない。
export const DROPS_V4_SAMPLE_UNTIL = '2026-12-08';
export const DROPS_V4_COUNT = 3;
export const DROPS_V4_MIN = 3;
export const DROPS_V4_FOCUS_CANDIDATES = 8;
export const DROPS_V4_MAX_CANDIDATES = 16;
const FORBIDDEN_COPY = /最安|買い時|底値|必ず|保証/u;

// 若い人向けのジャンル（owned-media.mjs の YOUTH_COVER_CATEGORIES）。値下がりカードの DOM にはジャンル名（.media-drop-genre）しか無いので名前で持つ。
export const YOUTH_GENRE_LABELS = Object.freeze(['韓国ファッション', 'レディースファッション', '韓国コスメ', 'レディーススニーカー', '靴（総合）', 'バッグ・小物・ブランド雑貨', 'スキンケア', '美容・コスメ・香水']);

// タグは短く（「バッグ・小物・ブランド雑貨」→「バッグ」、「靴（総合）」→「靴」）
// 2026-12-02 見本: 「レディースファッション」が長く一言が「…」で切れた。「美容・健康家電」（ヘアアイロン）が「コスメ」になった。
const GENRE_TAGS = Object.freeze({ 'レディースファッション': 'レディース', 'メンズファッション': 'メンズ', '美容・コスメ・香水': 'コスメ', '美容・健康家電': '美容家電' });
export function shortGenre(label) {
  const raw = String(label || '').trim();
  if (GENRE_TAGS[raw]) return GENRE_TAGS[raw];
  const value = raw.replace(/[（(][^）)]*[）)]/gu, '').trim();
  return value.split('・')[0].trim();
}

export function dropsV4SampleDue(now = new Date(), env = process.env) {
  if (env.SOCIAL_DROPS_V4_SAMPLE === '0') return false;
  if (env.SOCIAL_DROPS_V4_SAMPLE === '1') return true;
  const day = new Date(now.getTime() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
  return day <= DROPS_V4_SAMPLE_UNTIL;
}

// 楽天のサムネイルは ?_ex= で大きさを選べる（カードは 300px）。写真を大きく出すので 800px を求める（読めなければ元の URL）。
export function largePhotoUrl(url) {
  const value = String(url || '');
  if (!/^https:\/\//iu.test(value)) return '';
  if (/thumbnail\.image\.rakuten\.co\.jp/iu.test(value)) return value.replace(/([?&]_ex=)\d+x\d+/iu, '$1800x800');
  // 2026-12-03 Yahoo!ショッピングの画像は /i/g/（146px）で、韓国系・韓国コスメが「写真が小さい」で毎回飛ばされた。
  // 同じ API の結果に /i/l/（大きい画像）がある。読めなければ onerror で元の URL に戻る（その時は従来どおり小さいので飛ばす）。
  if (/^https:\/\/item-shopping\.c\.yimg\.jp\/i\/g\//iu.test(value)) return value.replace(/\/i\/g\//iu, '/i/l/');
  return value;
}

const shopOf = (href) => {
  try {
    const key = new URL(href, 'https://hoshilu.app').searchParams.get('key') || '';
    const parts = key.split(':');
    return parts.length >= 3 ? `${parts[0]}:${parts[1]}` : '';
  } catch { return ''; }
};

// 値下がりページのカード（{ focus, image, rate, genre, name, href }）から候補を最大 16 選ぶ。
// data-focus（1〜8、若い人向けの並び済み）→ 残りは若い人向けジャンル → その他（ページの並び＝下がり幅の大きい順）。
// 若い人が見ない物（NOT_FOR_YOUNG_PATTERN）・画像の無い物・下がり幅の読めない物は使わない。1 投稿に同じお店は 1 つまで。
export function pickDropsV4Candidates(cards, limit = DROPS_V4_MAX_CANDIDATES) {
  const usable = (Array.isArray(cards) ? cards : []).filter((card) => /^https:\/\//iu.test(String(card?.image || ''))
    && /^\d{1,2}$/u.test(String(card?.rate || '')) && Number(card.rate) > 0
    // 家電のジャンルは家電の決まりで見る（セラミックヒーターは「ヒーター」の語で外さない。電熱ベストは外す。2026-12-13）
    && !notForYoungCard(card || {}));
  const focus = usable.filter((card) => Number(card.focus) > 0).sort((a, b) => a.focus - b.focus).slice(0, DROPS_V4_FOCUS_CANDIDATES);
  const rest = usable.filter((card) => !(Number(card.focus) > 0));
  const youth = (card) => YOUTH_GENRE_LABELS.includes(String(card.genre || ''));
  const ordered = [...focus, ...rest.filter(youth), ...rest.filter((card) => !youth(card))];
  const shops = new Set();
  const seen = new Set();
  const picked = [];
  for (const card of ordered) {
    if (picked.length >= limit) break;
    if (seen.has(card.image)) continue;
    const shop = shopOf(card.href);
    if (shop && shops.has(shop)) continue;
    seen.add(card.image);
    if (shop) shops.add(shop);
    picked.push(card);
  }
  return picked;
}

// 1 枚目（表紙）は若い人向けのジャンルから（選んだ中に無ければそのまま）
export function youthFirst(cards) {
  const list = [...cards];
  const at = list.findIndex((card) => YOUTH_GENRE_LABELS.includes(String(card.genre || '')));
  if (at > 0) list.unshift(...list.splice(at, 1));
  return list;
}

// tesseract の TSV（level 5 = 単語）から「写真に文字が載っている」かを決める。ぼかさずに飛ばすので、迷ったら文字ありに倒す。
//   価格・OFF（既存の PHOTO_OCR_TEXT と同じ考え方）／2 桁以上の数字／3 文字以上の英字（SALE・店やモールのロゴ）／
//   2 文字以上の日本語（宣伝文句。jpn の言語データがある時）
export function photoTextWords(tsv) {
  const words = [];
  for (const line of String(tsv || '').split('\n')) {
    const cols = line.split('\t');
    if (cols.length < 12 || cols[0] !== '5') continue;
    const conf = Number(cols[10]);
    const text = cols.slice(11).join('\t').trim();
    if (!text) continue;
    const price = /(?:OFF|[¥￥]\s?\d|\d\s?円|\d{1,3}[,.]\d{3}(?!\d)|\d\s?[%％])/iu.test(text) && conf >= 30;
    const digits = /\d{2,}/u.test(text) && conf >= 60;
    const latin = /[A-Za-z]{3,}/u.test(text) && conf >= 70;
    // 「ーー」だけ（輪郭画像の横線の読み違い。12/3 11:03 の見本で 16 件中 3 件がこれだけで飛ばされた）は文字に数えない。
    // 長音は数えずに、かな・漢字が 2 文字以上ある時だけ日本語の文字とする（「コーヒー」は「コヒ」で文字あり）。
    const japanese = /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]{2,}/u.test(text.replace(/[ー－―‐-]/gu, '')) && conf >= 60;
    if (price || digits || latin || japanese) words.push({ text, conf: Math.round(conf), why: price ? 'price' : digits ? 'digits' : latin ? 'latin' : 'japanese' });
  }
  return words;
}

function run(cmd, args, timeout = 120_000) {
  return new Promise((resolve, reject) => execFile(cmd, args, { maxBuffer: 32 * 1024 * 1024, timeout },
    (error, stdout, stderr) => (error ? reject(Object.assign(error, { stderr })) : resolve({ stdout, stderr }))));
}

// 日本語の宣伝文句も読むため jpn の言語データを使う。OS に無ければ tessdata_fast の jpn を一時フォルダに取って使う（無料・公開データ）。
// 取れなければ eng だけ（manifest の ocr_lang に残す）。
export async function ocrLanguage(fetchImpl = globalThis.fetch) {
  let listing = '';
  try { listing = (await run('tesseract', ['--list-langs'], 20_000)).stdout; } catch (error) {
    if (error?.code === 'ENOENT') return null;
    listing = `${error?.stdout || ''}${error?.stderr || ''}`;
  }
  const langs = new Set(listing.split('\n').slice(1).map((line) => line.trim()).filter(Boolean));
  if (langs.has('jpn')) return { lang: 'jpn+eng', dir: null };
  const systemDir = (/"([^"]+)"/u.exec(listing) || [])[1];
  if (!systemDir || !fetchImpl) return { lang: 'eng', dir: null };
  try {
    const response = await fetchImpl('https://raw.githubusercontent.com/tesseract-ocr/tessdata_fast/main/jpn.traineddata');
    if (!response.ok) return { lang: 'eng', dir: null };
    const dir = await mkdtemp(path.join(os.tmpdir(), 'hoshilu-tessdata-'));
    await writeFile(path.join(dir, 'jpn.traineddata'), Buffer.from(await response.arrayBuffer()));
    await copyFile(path.join(systemDir, 'eng.traineddata'), path.join(dir, 'eng.traineddata'));
    return { lang: 'jpn+eng', dir };
  } catch {
    return { lang: 'eng', dir: null };
  }
}

// 写真は 3 通りで読む（2026-12-01 手元の検証: 色付きの大きな「50%OFF」をカラーのままでは 1 文字も読めず、グレーにすると読めた）。
//   グレー 1000px／グレー 500px（大きな文字は縮めた方が読める）／白黒反転 500px（濃い地に白い文字）。読めた単語をまとめて返す。
export const PHOTO_VARIANTS_PY = [
  'import sys',
  'from PIL import Image, ImageOps, ImageFilter',
  'src, out = sys.argv[1], sys.argv[2]',
  "im = Image.open(src).convert('RGB').convert('L')",
  "im.save(out + '-1.png')",
  'small = im.resize((im.width // 2, im.height // 2))',
  "small.save(out + '-2.png')",
  "ImageOps.invert(small).save(out + '-3.png')",
  // 2026-12-03: 写真に重なった細い明朝・ロゴ（「DARKANGEL」「暖かい フェイクファーコート」「極薄 3枚収納」）は上の 3 通りで 1 語も読めず
  // 見本に出た。輪郭だけにした画像（FIND_EDGES→反転→2 値）を --psm 12 で読むと「ANGEL」「ファ」「イク」が読めた（手元の再現）。
  "ImageOps.invert(im.filter(ImageFilter.FIND_EDGES)).point(lambda p: 255 if p > 200 else 0).save(out + '-4.png')"
].join('\n');
// 4 枚目（輪郭）は 1 枚の画像を 1 つの文字の固まりとして読まない --psm 12 で読む（11 だと雑音のカタカナが増える）。
export const PHOTO_VARIANT_PSM = Object.freeze({ 1: '11', 2: '11', 3: '11', 4: '12' });
// 2026-12-02 見本の不具合: 末尾の設定名 `tsv` は tessdata の configs/tsv を読むが、jpn を一時フォルダ（--tessdata-dir）から
// 使うと configs が無く「Can't open tsv」→ 普通の文字列が返り、単語行（level 5）が 0 → 文字だらけの写真（「元祖裏起毛」・店のロゴ）が
// 3 枚とも素通りした。設定ファイルに頼らず -c tessedit_create_tsv=1 で TSV を出す。
export function tesseractArgs(file, ocr, psm = '11') {
  const args = [file, 'stdout', '-l', ocr.lang, '--psm', psm];
  if (ocr.dir) args.push('--tessdata-dir', ocr.dir);
  args.push('-c', 'tessedit_create_tsv=1');
  return args;
}
export async function recognizePhoto(png, ocr) {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'hoshilu-v4-'));
  try {
    const file = path.join(dir, 'photo.png');
    await writeFile(file, png);
    await run('python3', ['-c', PHOTO_VARIANTS_PY, file, path.join(dir, 'v')], 20_000);
    const outputs = [];
    for (const n of [1, 2, 3, 4]) {
      const { stdout } = await run('tesseract', tesseractArgs(path.join(dir, `v-${n}.png`), ocr, PHOTO_VARIANT_PSM[n]));
      // TSV で返らなければ文字の有無を判定できない（迷ったら文字ありに倒す＝呼び出し側で飛ばす）
      if (!/^level\tpage_num/mu.test(stdout)) throw new Error('DROPS_V4_OCR_NOT_TSV');
      outputs.push(stdout);
    }
    return outputs.join('\n');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

const esc = (value) => String(value).replace(/[&<>"]/gu, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// 一言（1 枚に 1 行）。毎回同じ文にならないよう日替わり・枚ごとに回す。「最安」「買い時」「底値」は使わない。
export const DROPS_V4_LINES = Object.freeze([
  'これ、最近安くなってた',
  '{genre}、下がり中',
  'ちょっと前より、安くなってる',
  'こっそり値下がり中',
  '見てたら、下がってた',
  '{genre}、いま下がってる'
]);
export const DROPS_V4_LINE_MAX = 15;
export function dropsV4Line(index, genre, now = new Date()) {
  const day = Math.floor((now.getTime() + 9 * 60 * 60 * 1000) / 86_400_000);
  const template = DROPS_V4_LINES[(day + index) % DROPS_V4_LINES.length];
  const short = shortGenre(genre);
  let text = template.includes('{genre}') ? (short ? template.replace('{genre}', short) : DROPS_V4_LINES[0]) : template;
  // 1 行に収まらない一言（58px・幅 960px で約 16 文字）は「…」で切れるので、ジャンルを入れない一言にする
  if ([...text].length > DROPS_V4_LINE_MAX) text = DROPS_V4_LINES[0];
  if (FORBIDDEN_COPY.test(text)) throw new Error(`DROPS_V4_FORBIDDEN_COPY:${text}`);
  return text;
}
export function dropsV4Note(now = new Date()) {
  const d = new Date(now.getTime() + 9 * 60 * 60 * 1000);
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()} ホシルの記録で、14日間の最高値から下がった幅です。\n価格は変わります。`;
}

// 写真だけを 1000×1000 に描く（文字の読み取り用。カードと同じ見え方の写真を読む）
export function photoProbeHtml(card) {
  return `<!doctype html><html><head><meta charset="utf-8"><style>*{margin:0}body{width:1000px;height:1000px;background:#fff}
img{display:block;width:1000px;height:1000px;object-fit:contain}</style></head><body>
<img id="p" src="${esc(largePhotoUrl(card.image))}" data-fallback="${esc(card.image)}" referrerpolicy="no-referrer" alt=""
onerror="if(this.dataset.fallback&&this.src!==this.dataset.fallback){this.src=this.dataset.fallback}else{this.dataset.failed='1'}"></body></html>`;
}

export function dropsV4CardHtml(card, { line, note = '', photoSrc }) {
  const rate = /^\d{1,2}$/u.test(String(card.rate)) ? `-${card.rate}%` : '';
  if (!rate) throw new Error('DROPS_V4_RATE_MISSING');
  for (const text of [line, note]) if (FORBIDDEN_COPY.test(text)) throw new Error(`DROPS_V4_FORBIDDEN_COPY:${text}`);
  const genre = shortGenre(card.genre);
  return `<!doctype html><html lang="ja"><head><meta charset="utf-8"><style>
*{box-sizing:border-box;margin:0}
body{width:1080px;height:1350px;overflow:hidden;background:#fff0f6;color:#111;
font-family:"Noto Sans CJK JP","Noto Sans JP",sans-serif;font-weight:700}
.tag{position:absolute;left:60px;top:44px;font-size:30px;letter-spacing:.04em;color:#ff3d8b}
.photo{position:absolute;left:60px;top:104px;width:960px;height:960px;border-radius:36px;overflow:hidden;background:#fff}
.photo img{display:block;width:100%;height:100%;object-fit:contain}
.sticker{position:absolute;right:28px;top:60px;width:250px;height:250px;border-radius:50%;background:#ff3d8b;color:#fff;
display:grid;place-items:center;font-size:84px;letter-spacing:-.04em}
.line{position:absolute;left:60px;right:60px;top:1100px;font-size:58px;line-height:1.2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.note{position:absolute;left:62px;width:760px;top:1206px;font-size:23px;line-height:1.5;color:#111;white-space:pre-line}
.logo{position:absolute;right:60px;bottom:48px;font-size:28px;letter-spacing:.08em;color:#ff3d8b}
</style></head><body>
${genre ? `<div class="tag">${esc(genre)}</div>` : ''}
<div class="photo"><img src="${esc(photoSrc)}" alt=""></div>
<div class="sticker">${esc(rate)}</div>
<div class="line">${esc(line)}</div>
${note ? `<div class="note">${esc(note)}</div>` : ''}
<div class="logo">HOSHILU</div>
</body></html>`;
}

// 値下がりページ（本番）のカードを読み、文字の無い写真の商品だけで 3 枚のサンプルを作る。
// page: スマホ幅のページ（撮影ブラウザ）、composer: 1080×1350 の描画ページ。
export async function buildDropsV4Sample({ page, composer, base, outDir, now = new Date(), count = DROPS_V4_COUNT, recognize = recognizePhoto, ocr = null, writeManifest = true }) {
  const language = ocr || await ocrLanguage();
  if (!language) throw new Error('DROPS_V4_OCR_UNAVAILABLE');
  await page.goto(`${base}/media/price-drops`, { waitUntil: 'load', timeout: 60_000 });
  await page.waitForSelector('.media-drop', { timeout: 45_000 });
  const cards = await page.$$eval('.media-drop', (nodes) => nodes.map((node) => {
    const img = node.querySelector('.media-drop-figure img');
    return {
      focus: Number(node.getAttribute('data-focus')) || 0,
      image: img ? (img.getAttribute('src') || '') : '',
      // 値下がりカードの <b> は「-32」（owned-media.mjs dropCard）。数字だけにする
      rate: ((node.querySelector('.media-drop-rate b')?.textContent || '').match(/\d{1,2}/) || [''])[0],
      genre: (node.querySelector('.media-drop-genre')?.textContent || '').trim(),
      name: (node.querySelector('.media-drop-body strong')?.textContent || '').trim(),
      href: node.querySelector('a')?.getAttribute('href') || ''
    };
  }));
  const candidates = pickDropsV4Candidates(cards);
  const accepted = [];
  const skipped = [];
  for (const card of candidates) {
    if (accepted.length >= count) break;
    await composer.setViewportSize({ width: 1000, height: 1000 });
    await composer.setContent(photoProbeHtml(card), { waitUntil: 'load' });
    await composer.waitForFunction(() => { const i = document.getElementById('p'); return i.dataset.failed === '1' || (i.complete && i.naturalWidth > 0); }, null, { timeout: 20_000 }).catch(() => {});
    const info = await composer.evaluate(() => { const i = document.getElementById('p'); return { ok: i.dataset.failed !== '1' && i.complete && i.naturalWidth > 0, w: i.naturalWidth, h: i.naturalHeight, src: i.currentSrc || i.src }; });
    if (!info.ok) { skipped.push({ focus: card.focus, genre: card.genre, reason: 'image_load_failed' }); continue; }
    if (Math.min(info.w, info.h) < 250) { skipped.push({ focus: card.focus, genre: card.genre, reason: `image_too_small_${info.w}x${info.h}` }); continue; }
    const png = await composer.screenshot({ type: 'png', clip: { x: 0, y: 0, width: 1000, height: 1000 } });
    let tsv;
    try { tsv = await recognize(png, language); } catch (error) {
      skipped.push({ focus: card.focus, genre: card.genre, reason: `ocr_failed:${String(error?.message || error).slice(0, 60)}` });
      continue;
    }
    const words = photoTextWords(tsv);
    if (words.length) {
      skipped.push({ focus: card.focus, genre: card.genre, reason: 'text_in_photo', words: words.slice(0, 6).map((w) => `${w.why}:${w.text}`) });
      continue;
    }
    accepted.push({ ...card, photoSrc: `data:image/png;base64,${png.toString('base64')}`, size: `${info.w}x${info.h}` });
  }
  await composer.setViewportSize({ width: 1080, height: 1350 });
  const manifest = { kind: 'drops-v4-sample', note: '見本のみ（本番の投稿・キューには使わない）', base, captured_at: new Date().toISOString(),
    ocr_lang: language.lang, candidates: candidates.length, files: [], skipped };
  await mkdir(outDir, { recursive: true });
  if (accepted.length < DROPS_V4_MIN) {
    manifest.failure = `TOO_FEW_TEXT_FREE_PHOTOS:${accepted.length}<${DROPS_V4_MIN}`;
    // 前回の見本（文字入りの不良品など）が残ると、manifest が失敗でも古い 1〜3.jpg を見せてしまう。失敗の時は消す。
    for (let n = 1; n <= DROPS_V4_COUNT; n += 1) await rm(path.join(outDir, `${n}.jpg`), { force: true });
    if (writeManifest) await writeFile(path.join(outDir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
    throw Object.assign(new Error(manifest.failure), { manifest });
  }
  const ordered = youthFirst(accepted);
  for (const [index, card] of ordered.entries()) {
    const line = dropsV4Line(index, card.genre, now);
    const note = index === ordered.length - 1 ? dropsV4Note(now) : '';
    await composer.setContent(dropsV4CardHtml(card, { line, note, photoSrc: card.photoSrc }), { waitUntil: 'load' });
    await writeFile(path.join(outDir, `${index + 1}.jpg`), await composer.screenshot({ type: 'jpeg', quality: 90, clip: { x: 0, y: 0, width: 1080, height: 1350 } }));
    manifest.files.push({ file: `${index + 1}.jpg`, focus: card.focus, genre: card.genre, rate: Number(card.rate), line, note: Boolean(note), photo: card.size });
  }
  if (writeManifest) await writeFile(path.join(outDir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  return manifest;
}

// 2026-12-05 大隆さん OK（12/4 の見本 3 枚）→ 本番の値下がり投稿（drops）を v4 に切り替える。
// 文字の無い写真が 3 商品そろわない日（12/3 は 0、12/5 は 2）は、大隆さん決定「今までの画像で出す」= 従来のスクショの drops を撮る。
// SOCIAL_DROPS_V4=0 で従来のスクショに戻せる。warm（防寒版）は SET_DATES の日だけで今は撮っていないので変えない。
// 2026-12-06 v4 が従来のスクショに戻った理由を日付フォルダの manifest に残す（Actions のログを読めない巡回でも確認できるように）。
// 商品名は残さない（focus・ジャンル・飛ばした理由の件数だけ）。
export function dropsV4FallbackSummary(error) {
  const manifest = error?.manifest || {};
  const skipped = Array.isArray(manifest.skipped) ? manifest.skipped : [];
  const byReason = {};
  for (const item of skipped) {
    const key = String(item?.reason || 'unknown').replace(/^(image_too_small)_.*/u, '$1').replace(/^(ocr_failed):.*/u, '$1');
    byReason[key] = (byReason[key] || 0) + 1;
  }
  return {
    reason: String(manifest.failure || error?.message || error || 'unknown').split('\n')[0].slice(0, 200),
    candidates: Number.isFinite(manifest.candidates) ? manifest.candidates : null,
    ocr_lang: manifest.ocr_lang || null,
    skipped_by_reason: byReason
  };
}

export function dropsV4Enabled(env = process.env) {
  return env.SOCIAL_DROPS_V4 !== '0';
}

// screens/<日付>/drops/ に v4 の 1〜3.jpg を作り、manifest の sets.drops に載せる形（file は drops/N.jpg）で返す。
// 3 商品そろわない時は例外（呼び出し側が従来の drops を撮る）。
export async function buildDropsV4Set({ page, composer, base, screensDir, setId = 'drops', now = new Date(), recognize = recognizePhoto, ocr = null }) {
  const result = await buildDropsV4Sample({ page, composer, base, outDir: path.join(screensDir, setId), now, recognize, ocr, writeManifest: false });
  return {
    design: 'v4',
    files: result.files.map((file) => ({ ...file, file: `${setId}/${file.file}`, id: `drop-v4-${file.focus || 'more'}` })),
    v4: { ocr_lang: result.ocr_lang, candidates: result.candidates, skipped: result.skipped.length }
  };
}
