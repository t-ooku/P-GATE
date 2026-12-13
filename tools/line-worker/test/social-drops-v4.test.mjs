import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  DROPS_V4_LINES, DROPS_V4_SAMPLE_DIR, YOUTH_GENRE_LABELS, dropsV4CardHtml, dropsV4Line, dropsV4Note, dropsV4SampleDue,
  largePhotoUrl, photoTextWords, pickDropsV4Candidates, shortGenre, youthFirst,
  DROPS_V4_LINE_MAX, buildDropsV4Sample, buildDropsV4Set, dropsV4Enabled, dropsV4FallbackSummary, tesseractArgs, PHOTO_VARIANTS_PY, PHOTO_VARIANT_PSM
} from '../scripts/social-drops-v4.mjs';

// 2026-12-01 大隆さん「これダサいって」（値下がり投稿の 1 枚目）→ 商品が主役の 1 枚（v4）。まずは見本だけ。
const card = (focus, shop, extra = {}) => ({ focus, image: `https://thumbnail.image.rakuten.co.jp/@0_mall/${shop}/a${focus}.jpg?_ex=300x300`, rate: '30', genre: '韓国コスメ', name: `商品${focus}`, href: `/product?key=RAKUTEN%3A${shop}%3A${focus}&from=media`, ...extra });

test('v4 候補: data-focus を先に、若い人向けジャンル、同じ店は 1 つ、若い人が見ない物は除く、16 まで', () => {
  const cards = [
    card(0, 'k', { genre: 'キッチン' }), card(2, 'b'), card(1, 'a'), card(3, 'a'), card(4, 'c', { name: '電熱ベスト 男女兼用' }),
    card(0, 'd', { genre: 'スキンケア' }), card(5, 'e', { rate: '' }), card(6, 'f', { image: '' }),
    ...Array.from({ length: 30 }, (_, i) => card(0, `s${i}`, { genre: 'インテリア' }))
  ];
  const picked = pickDropsV4Candidates(cards);
  assert.equal(picked.length, 16);
  assert.deepEqual(picked.slice(0, 3).map((c) => c.href.split('%3A')[1]), ['a', 'b', 'd']);
  assert.ok(!picked.some((c) => /電熱/u.test(c.name)));
  assert.ok(!picked.some((c) => c.rate === '' || c.image === ''));
  assert.equal(picked.filter((c) => c.href.includes('%3Aa%3A')).length, 1);
  // 2026-12-13 家電: セラミックヒーターのカードは使う。家電以外のジャンルの「ヒーター」は従来どおり外す
  const heater = pickDropsV4Candidates([card(1, 'h', { genre: 'セラミックヒーター・電気ファンヒーター', name: 'セラミックヒーター 小型' }), card(2, 'v', { genre: 'メンズファッション', name: 'ヒーター ベスト' })]);
  assert.deepEqual(heater.map((c) => c.name), ['セラミックヒーター 小型']);
});

test('v4 表紙: 若い人向けジャンルを 1 枚目に', () => {
  const list = youthFirst([{ genre: 'キッチン' }, { genre: 'インテリア' }, { genre: 'レディースファッション' }]);
  assert.equal(list[0].genre, 'レディースファッション');
  for (const label of ['韓国コスメ', '韓国ファッション', 'スキンケア']) assert.ok(YOUTH_GENRE_LABELS.includes(label));
});

const tsv = (rows) => ['level\tpage_num\tblock_num\tpar_num\tline_num\tword_num\tleft\ttop\twidth\theight\tconf\ttext',
  ...rows.map(([text, conf]) => `5\t1\t1\t1\t1\t1\t10\t10\t50\t20\t${conf}\t${text}`)].join('\n');

test('v4 写真の文字: 価格・OFF・数字・英字ロゴ・日本語の宣伝文句を読んだら文字あり（ぼかさず飛ばす）', () => {
  for (const [text, conf] of [['50%OFF', 40], ['¥3,980', 50], ['45800', 80], ['SALE', 90], ['元祖', 91], ['起毛', 70]]) {
    assert.equal(photoTextWords(tsv([[text, conf]])).length, 1, text);
  }
  // 複数の読み取り結果（グレー・縮小・反転）をつないだ TSV でも読める
  assert.equal(photoTextWords(`${tsv([['SALE', 90]])}\n${tsv([['元祖', 91]])}`).length, 2);
});

test('v4 写真の文字: 写真の模様の読み違い（低い確度・1 文字）は文字なし扱い', () => {
  assert.deepEqual(photoTextWords(tsv([['|', 95], ['ee', 20], ['裏', 0], ['Ab', 96], ['12', 30], ['〇', 90]])), []);
});

test('v4 一言: 1 行・毎日/枚ごとに回る・「最安」「買い時」「底値」を使わない', () => {
  const seen = new Set();
  for (let day = 0; day < 12; day += 1) {
    for (let i = 0; i < 3; i += 1) {
      for (const genre of ['韓国コスメ', 'バッグ・小物・ブランド雑貨', '']) {
        const line = dropsV4Line(i, genre, new Date(Date.UTC(2026, 11, 1 + day)));
        assert.doesNotMatch(line, /最安|買い時|底値|\n|\{genre\}/u);
        seen.add(line);
      }
    }
  }
  assert.ok(seen.size >= 6);
  assert.equal(shortGenre('バッグ・小物・ブランド雑貨'), 'バッグ');
  assert.equal(shortGenre('靴（総合）'), '靴');
  assert.equal(shortGenre('美容・コスメ・香水'), 'コスメ');
  assert.ok(DROPS_V4_LINES.every((line) => !/最安|買い時|底値/u.test(line)));
  assert.match(dropsV4Note(new Date('2026-12-02T06:00:00Z')), /^12\/2 ホシルの記録で、14日間の最高値から下がった幅です。/u);
});

test('v4 カード: 商品名・価格を出さない、シールは 1 つ、ピンク＋黒、影・枠・縁取りなし、説明文は渡した時だけ', () => {
  const c = { genre: '韓国コスメ', rate: '40', name: '【50%OFF】店の題名 3,980円' };
  const html = dropsV4CardHtml(c, { line: 'これ、最近安くなってた', photoSrc: 'data:image/png;base64,AA' });
  assert.ok(!html.includes('店の題名'));
  assert.doesNotMatch(html, /[¥￥]|円|box-shadow|text-shadow|border:|outline|-webkit-text-stroke|blur/u);
  assert.equal((html.match(/class="sticker"/gu) || []).length, 1);
  assert.match(html, />-40%</u);
  assert.ok(!html.includes('class="note"'));
  const colors = new Set((html.match(/#[0-9a-f]{3,6}\b/giu) || []).map((v) => v.toLowerCase()));
  assert.deepEqual([...colors].sort(), ['#111', '#ff3d8b', '#fff', '#fff0f6']);
  const last = dropsV4CardHtml(c, { line: '韓国コスメ、下がり中', note: dropsV4Note(), photoSrc: 'data:,' });
  assert.ok(last.includes('class="note"'));
  assert.throws(() => dropsV4CardHtml(c, { line: '今が買い時', photoSrc: 'data:,' }), /FORBIDDEN/u);
  assert.throws(() => dropsV4CardHtml({ ...c, rate: '' }, { line: 'x', photoSrc: 'data:,' }), /RATE_MISSING/u);
});

test('v4 本番: drops は v4 を先に作り、3 商品そろわなければ従来のスクショ（大隆さん 12/5 決定）', () => {
  assert.equal(dropsV4Enabled({}), true);
  assert.equal(dropsV4Enabled({ SOCIAL_DROPS_V4: '0' }), false);
  assert.equal(dropsV4SampleDue(new Date('2026-12-02T06:00:00Z'), {}), true);
  assert.doesNotMatch(DROPS_V4_SAMPLE_DIR, /^\d{8}$/u);
  assert.equal(largePhotoUrl('https://thumbnail.image.rakuten.co.jp/@0_mall/a/b.jpg?_ex=300x300'), 'https://thumbnail.image.rakuten.co.jp/@0_mall/a/b.jpg?_ex=800x800');
  const main = readFileSync(new URL('../scripts/build-social-screens.mjs', import.meta.url), 'utf8');
  const loop = main.slice(main.indexOf('for (const [setId, slides] of Object.entries(SCREEN_SETS))'), main.indexOf('await browser.close();'));
  // v4 → 失敗したら同じ回で従来の drops（buildSet）を撮る
  assert.match(loop, /setId === 'drops' && dropsV4Enabled\(\)[\s\S]*buildDropsV4Set[\s\S]*continue;[\s\S]*catch[\s\S]*fallback[\s\S]*buildSet\(/u);
  // 見本フォルダはもう作らない
  assert.ok(!main.includes('DROPS_V4_SAMPLE_DIR'));
  assert.match(main, /drops: Object\.freeze\(\[/u);
});

test('v4 本番: 3 枚そろえば screens/<日付>/drops/1〜3.jpg に置き、manifest の file は drops/N.jpg', async () => {
  const fake = () => ({
    async goto() {}, async waitForSelector() {},
    async $$eval() { return [1, 2, 3, 4].map((i) => ({ focus: i, image: `https://thumbnail.image.rakuten.co.jp/@0_mall/s${i}/a.jpg`, rate: String(20 + i), genre: '韓国コスメ', name: `n${i}`, href: `/product?key=RAKUTEN%3As${i}%3A1` })); },
    async setViewportSize() {}, async setContent() {}, async waitForFunction() {},
    async evaluate() { return { ok: true, w: 800, h: 800 }; },
    async screenshot() { return Buffer.from('x'); }
  });
  const { mkdtemp, access } = await import('node:fs/promises');
  const os = await import('node:os');
  const screensDir = await mkdtemp(`${os.tmpdir()}/v4-live-`);
  const set = await buildDropsV4Set({ page: fake(), composer: fake(), base: 'https://example.test', screensDir, recognize: async () => tsv([]), ocr: { lang: 'eng', dir: null } });
  assert.equal(set.design, 'v4');
  assert.deepEqual(set.files.map((f) => f.file), ['drops/1.jpg', 'drops/2.jpg', 'drops/3.jpg']);
  for (const n of [1, 2, 3]) await access(`${screensDir}/drops/${n}.jpg`);
  // 日付フォルダの manifest は呼び出し側が書く（drops/ の中に別の manifest を作らない）
  await assert.rejects(access(`${screensDir}/drops/manifest.json`));
  // そろわない日は例外（従来のスクショへ）
  const empty = await mkdtemp(`${os.tmpdir()}/v4-live-few-`);
  await assert.rejects(buildDropsV4Set({ page: fake(), composer: fake(), base: 'https://example.test', screensDir: empty, recognize: async () => tsv([['SALE', 95]]), ocr: { lang: 'eng', dir: null } }), /TOO_FEW_TEXT_FREE_PHOTOS/u);
});

// 2026-12-02 12/2 05:56 JST の見本 3 枚が「元祖裏起毛」・SALONIA 公式ショップ入りの写真のまま出た（skipped 0）。
// 原因: --tessdata-dir（jpn を一時フォルダから使う時）と設定名 `tsv` の組み合わせで TSV が返らず、単語 0 として素通り。
test('v4 文字読み取り: 設定ファイルに頼らず TSV を出す（--tessdata-dir でも）', () => {
  const args = tesseractArgs('/x.png', { lang: 'jpn+eng', dir: '/tmp/td' });
  assert.ok(!args.includes('tsv'));
  assert.deepEqual(args.slice(-2), ['-c', 'tessedit_create_tsv=1']);
  assert.deepEqual(args.slice(args.indexOf('--tessdata-dir'), args.indexOf('--tessdata-dir') + 2), ['--tessdata-dir', '/tmp/td']);
  const src = readFileSync(new URL('../scripts/social-drops-v4.mjs', import.meta.url), 'utf8');
  assert.match(src, /DROPS_V4_OCR_NOT_TSV/u);
});

// 2026-12-03 12/3 06:26 JST の見本で、写真に重なった細い明朝・ロゴ（DARKANGEL・「極薄」）が 3 通りの読み取りで素通りした。
test('v4 文字読み取り: 輪郭だけの画像を --psm 12 でも読む（4 通り）', () => {
  assert.match(PHOTO_VARIANTS_PY, /FIND_EDGES/u);
  assert.match(PHOTO_VARIANTS_PY, /-4\.png/u);
  assert.equal(PHOTO_VARIANT_PSM[4], '12');
  for (const n of [1, 2, 3]) assert.equal(PHOTO_VARIANT_PSM[n], '11');
  const args = tesseractArgs('/x.png', { lang: 'jpn+eng', dir: null }, '12');
  assert.deepEqual(args.slice(args.indexOf('--psm'), args.indexOf('--psm') + 2), ['--psm', '12']);
  const src = readFileSync(new URL('../scripts/social-drops-v4.mjs', import.meta.url), 'utf8');
  assert.match(src, /for \(const n of \[1, 2, 3, 4\]\)/u);
});

test('v4 文字読み取りに失敗した写真は使わない（迷ったら飛ばす）', async () => {
  const fake = () => ({
    async goto() {}, async waitForSelector() {},
    async $$eval() { return [1, 2, 3, 4].map((i) => ({ focus: i, image: `https://thumbnail.image.rakuten.co.jp/@0_mall/s${i}/a.jpg`, rate: '30', genre: '韓国コスメ', name: `n${i}`, href: `/product?key=RAKUTEN%3As${i}%3A1` })); },
    async setViewportSize() {}, async setContent() {}, async waitForFunction() {},
    async evaluate() { return { ok: true, w: 800, h: 800 }; },
    async screenshot() { return Buffer.from('x'); }
  });
  const { mkdtemp, readFile: rf } = await import('node:fs/promises');
  const os = await import('node:os');
  const outDir = await mkdtemp(`${os.tmpdir()}/v4-test-`);
  const recognize = async () => { throw new Error('DROPS_V4_OCR_NOT_TSV'); };
  await assert.rejects(buildDropsV4Sample({ page: fake(), composer: fake(), base: 'https://example.test', outDir, recognize, ocr: { lang: 'eng', dir: null } }), /TOO_FEW_TEXT_FREE_PHOTOS:0/u);
  const manifest = JSON.parse(await rf(`${outDir}/manifest.json`, 'utf8'));
  assert.equal(manifest.files.length, 0);
  assert.ok(manifest.skipped.every((s) => s.reason.startsWith('ocr_failed')));
});

test('v4 タグと一言: 長いジャンルは短く、美容家電をコスメと言わない、一言は 1 行に収まる長さ', () => {
  assert.equal(shortGenre('レディースファッション'), 'レディース');
  assert.equal(shortGenre('美容・健康家電'), '美容家電');
  assert.equal(shortGenre('韓国コスメ'), '韓国コスメ');
  for (let day = 0; day < 12; day += 1) {
    for (let i = 0; i < 3; i += 1) {
      for (const genre of ['レディースファッション', 'バッグ・小物・ブランド雑貨', '美容・健康家電', 'とても長いジャンルの名前のテスト用']) {
        assert.ok([...dropsV4Line(i, genre, new Date(Date.UTC(2026, 11, 1 + day)))].length <= DROPS_V4_LINE_MAX);
      }
    }
  }
});

// 2026-12-03 11:03 JST の見本: 16 件すべて飛ばし（0<3）。「ーー」だけの読み違いで 3 件、Yahoo! の 146px 画像で 3 件。
// しかも失敗なのに前回の不良見本 1〜3.jpg が残っていた。
test('v4 写真の文字: 長音「ーー」だけは文字なし、かな・漢字 2 文字以上は文字あり', () => {
  assert.deepEqual(photoTextWords(tsv([['ーー', 90], ['ーーー', 95], ['ー', 99]])), []);
  for (const text of ['コーヒー', '送料', 'ヒツジ', '元祖']) assert.equal(photoTextWords(tsv([[text, 90]])).length, 1, text);
});

test('v4 写真: Yahoo! の小さい画像（/i/g/）は大きい画像（/i/l/）を求める', () => {
  assert.equal(largePhotoUrl('https://item-shopping.c.yimg.jp/i/g/shop_item-1'), 'https://item-shopping.c.yimg.jp/i/l/shop_item-1');
  assert.equal(largePhotoUrl('https://item-shopping.c.yimg.jp/i/l/shop_item-1'), 'https://item-shopping.c.yimg.jp/i/l/shop_item-1');
  assert.equal(largePhotoUrl('http://item-shopping.c.yimg.jp/i/g/x'), '');
});

test('v4 見本が作れない日は前回の 1〜3.jpg を消す（古い不良見本を見せない）', async () => {
  const fake = () => ({
    async goto() {}, async waitForSelector() {},
    async $$eval() { return [1, 2, 3, 4].map((i) => ({ focus: i, image: `https://thumbnail.image.rakuten.co.jp/@0_mall/s${i}/a.jpg`, rate: '30', genre: '韓国コスメ', name: `n${i}`, href: `/product?key=RAKUTEN%3As${i}%3A1` })); },
    async setViewportSize() {}, async setContent() {}, async waitForFunction() {},
    async evaluate() { return { ok: true, w: 800, h: 800 }; },
    async screenshot() { return Buffer.from('x'); }
  });
  const { mkdtemp, writeFile: wf, access } = await import('node:fs/promises');
  const os = await import('node:os');
  const outDir = await mkdtemp(`${os.tmpdir()}/v4-stale-`);
  for (const n of [1, 2, 3]) await wf(`${outDir}/${n}.jpg`, 'old');
  const recognize = async () => tsv([['SALE', 95]]);
  await assert.rejects(buildDropsV4Sample({ page: fake(), composer: fake(), base: 'https://example.test', outDir, recognize, ocr: { lang: 'eng', dir: null } }), /TOO_FEW_TEXT_FREE_PHOTOS:0/u);
  for (const n of [1, 2, 3]) await assert.rejects(access(`${outDir}/${n}.jpg`));
  await access(`${outDir}/manifest.json`);
});

// 2026-12-06 12/5・12/6 の撮影で v4 が従来のスクショに戻ったが、理由は Actions のログにしか無く巡回から確認できなかった。
test('v4 が戻った理由を manifest に残す（商品名は残さない）', () => {
  const error = Object.assign(new Error('TOO_FEW_TEXT_FREE_PHOTOS:2<3'), { manifest: {
    failure: 'TOO_FEW_TEXT_FREE_PHOTOS:2<3', candidates: 16, ocr_lang: 'jpn+eng',
    skipped: [
      { focus: 1, genre: 'a', reason: 'text_in_photo', words: ['latin:SALE'] },
      { focus: 2, genre: 'b', reason: 'text_in_photo' },
      { focus: 3, genre: 'c', reason: 'image_too_small_146x146' },
      { focus: 4, genre: 'd', reason: 'ocr_failed:boom' }
    ] } });
  const summary = dropsV4FallbackSummary(error);
  assert.deepEqual(summary, { reason: 'TOO_FEW_TEXT_FREE_PHOTOS:2<3', candidates: 16, ocr_lang: 'jpn+eng',
    skipped_by_reason: { text_in_photo: 2, image_too_small: 1, ocr_failed: 1 } });
  assert.equal(dropsV4FallbackSummary(new Error('page timeout')).reason, 'page timeout');
  const src = readFileSync(new URL('../scripts/build-social-screens.mjs', import.meta.url), 'utf8');
  assert.match(src, /v4Fallback = dropsV4FallbackSummary\(error\)/u);
  assert.match(src, /v4_fallback: v4Fallback/u);
});
