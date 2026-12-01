import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  DROPS_V4_LINES, DROPS_V4_SAMPLE_DIR, YOUTH_GENRE_LABELS, dropsV4CardHtml, dropsV4Line, dropsV4Note, dropsV4SampleDue,
  largePhotoUrl, photoTextWords, pickDropsV4Candidates, shortGenre, youthFirst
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

test('v4 見本: 期間だけ作る・本番の撮影（日付フォルダ・drops）には混ぜない・失敗しても撮影を止めない', () => {
  assert.equal(dropsV4SampleDue(new Date('2026-12-02T06:00:00Z'), {}), true);
  assert.equal(dropsV4SampleDue(new Date('2026-12-09T06:00:00Z'), {}), false);
  assert.equal(dropsV4SampleDue(new Date('2026-12-02T06:00:00Z'), { SOCIAL_DROPS_V4_SAMPLE: '0' }), false);
  assert.doesNotMatch(DROPS_V4_SAMPLE_DIR, /^\d{8}$/u);
  assert.equal(largePhotoUrl('https://thumbnail.image.rakuten.co.jp/@0_mall/a/b.jpg?_ex=300x300'), 'https://thumbnail.image.rakuten.co.jp/@0_mall/a/b.jpg?_ex=800x800');
  const main = readFileSync(new URL('../scripts/build-social-screens.mjs', import.meta.url), 'utf8');
  const block = main.slice(main.indexOf('if (dropsV4SampleDue())'), main.indexOf('await browser.close();'));
  assert.match(block, /try \{[\s\S]*buildDropsV4Sample[\s\S]*\} catch/u);
  assert.match(block, /DROPS_V4_SAMPLE_DIR/u);
  // 本番の drops セット（スクショ）はそのまま（切り替えは大隆さんの OK の後）
  assert.match(main, /drops: Object\.freeze\(\[/u);
  const worker = readFileSync(new URL('../src/social-screens.mjs', import.meta.url), 'utf8');
  assert.ok(!worker.includes(DROPS_V4_SAMPLE_DIR));
});
