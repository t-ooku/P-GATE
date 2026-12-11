// 2026-12-11 大隆さん「ブラウザ（google）での認知や流入も積極的にね」→「全部やって」:
// 商品ページの main の外に、価格の動きの文章・ほかの値下がり・関連リンクを足す。サイトマップは価格が動いた商品だけ。
import test from 'node:test';
import assert from 'node:assert/strict';
import { PRODUCT_GUIDES, genreForDrops, productPriceStory, relatedDrops, renderProductMore } from '../src/product-related.mjs';
import { renderProductPage } from '../src/product-detail.mjs';

const series = (prices) => prices.map((price, i) => ({ date: `2026-12-${String(i + 1).padStart(2, '0')}`, price }));
const snapshot = (prices, name = 'ロムアンド ジューシーラスティングティント 06 フィグフィグ リップ') => ({
  key: 'RAKUTEN:shop-a:tint-06', name, marketplace_label: '楽天市場', latest_price: prices.at(-1), latest_date: '2026-12-05',
  history: { series: series(prices), recording_since: '2026-12-01' }
});
const drops = [
  { record_key: 'RAKUTEN:shop-b:tint-01', product_name: 'ロムアンド ジューシーラスティングティント 01 リップ', drop_rate: 12, latest_price: 990, category_id: 'beauty_cosme' },
  { record_key: 'RAKUTEN:shop-c:coat', product_name: '韓国 ロングコート レディース', drop_rate: 40, latest_price: 5990, category_id: 'womens_fashion' },
  { record_key: 'RAKUTEN:shop-a:tint-06', product_name: 'ロムアンド ジューシーラスティングティント 06', drop_rate: 10, latest_price: 1100 },
  { record_key: 'RAKUTEN:shop-d:pan', product_name: 'フライパン 26cm', drop_rate: 20, latest_price: 2980, category_id: 'kitchen' }
];

test('価格の動きの文章: 変わった回数・最安と最高の日・今の位置（記録の事実だけ）', () => {
  const lines = productPriceStory(snapshot([1320, 1320, 1100, 1210, 1100]));
  assert.match(lines[0], /5 日間（2026\/12\/01〜2026\/12\/05）に価格が 3 回変わりました/u);
  assert.match(lines[1], /いちばん安かったのは 2026\/12\/05 の ¥1,100、いちばん高かったのは 2026\/12\/02 の ¥1,320 で、差は約 17% です/u);
  assert.match(lines[2], /記録した中でいちばん安い価格です/u);
  const flat = productPriceStory(snapshot([3850, 3850, 3850]));
  assert.match(flat[0], /価格が ¥3,850 のまま変わっていません/u);
  assert.deepEqual(productPriceStory(snapshot([1000])), []);
  for (const line of [...lines, ...flat]) assert.doesNotMatch(line, /買い時|底値|今が/u);
});

test('ほかの値下がり: 自分は除き、商品名の近い物を先に、足りなければ下がり幅の大きい順。ジャンルは近い物から', () => {
  const related = relatedDrops(snapshot([1320, 1100]), drops);
  assert.deepEqual(related.map((row) => row.record_key), ['RAKUTEN:shop-b:tint-01', 'RAKUTEN:shop-c:coat', 'RAKUTEN:shop-d:pan']);
  assert.equal(genreForDrops(related).slug, 'beauty-cosme');
  assert.deepEqual(relatedDrops(snapshot([1, 2]), []), []);
});

test('商品ページ: main の外に文章・リンクを置く（JS が描き直す main には入れない）。index できない時は出さない', async () => {
  const snap = { ...snapshot([1320, 1100]), marketplace: 'RAKUTEN_JP', product_url: '', shipping_included: true, stock_status: 'IN_STOCK', days: 20,
    history: { ...snapshot([1320, 1100]).history, d30: { min: 1100, max: 1320, median: 1210, days_observed: 2 }, latest: { date: '2026-12-02', price: 1100 }, measurable: true } };
  const html = await renderProductPage(snap.key, snap, { drops }).text();
  const mainEnd = html.indexOf('</main>');
  const more = html.indexOf('<aside class="product-more"');
  assert.ok(mainEnd > 0 && more > mainEnd, 'main の外');
  assert.match(html, /この商品の価格の動き/u);
  assert.match(html, /href="\/product\?key=RAKUTEN%3Ashop-b%3Atint-01"/u);
  assert.match(html, /href="\/media\/genre\/beauty-cosme"/u);
  assert.match(html, /href="\/media\/price-drops"/u);
  for (const guide of PRODUCT_GUIDES) assert.match(html, new RegExp(`href="${guide.path}"`, 'u'));
  assert.doesNotMatch(await renderProductPage('RAKUTEN:x:y', null).text(), /product-more/u);
  assert.equal(renderProductMore(null, drops), '');
});
