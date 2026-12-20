import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { normalizeProductKey, buildProductDetail, handleProductDetailRoutes, isUniqueJan, isSeoIndexableKey } from '../src/product-detail.mjs';
import { normalizeGrowthEvent } from '../src/growth-events.mjs';

// 2026-10-02 指示書「今ほしい人が買うためのサービス」§9 商品詳細・§6 買い時は事実だけ・§12 KPI。

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

const rakutenEnv = {
  RAKUTEN_APPLICATION_ID: 'app', RAKUTEN_ACCESS_KEY: 'key', RAKUTEN_AFFILIATE_ID: 'aff',
  PRODUCT_DB: null
};
const rakutenPayload = {
  Items: [{
    itemName: 'テスト水筒 500ml', itemCode: 'shop-a:item-1', itemPrice: 1980, itemUrl: 'https://item.rakuten.co.jp/shop-a/item-1/',
    affiliateUrl: 'https://hb.afl.rakuten.co.jp/x?pc=https%3A%2F%2Fitem.rakuten.co.jp%2Fshop-a%2Fitem-1%2F', mediumImageUrls: ['https://thumbnail.image.rakuten.co.jp/a.jpg'],
    availability: 1, postageFlag: 0, reviewAverage: 4.4, reviewCount: 12
  }, {
    itemName: '別の水筒', itemCode: 'shop-b:other', itemPrice: 900, itemUrl: 'https://item.rakuten.co.jp/shop-b/other/', availability: 1, postageFlag: 1
  }]
};

test('商品キーは楽天 itemCode・Yahoo! コード・JAN だけ。URL キーは拒否', () => {
  assert.equal(normalizeProductKey('RAKUTEN:shop-a:item-1'), 'RAKUTEN:shop-a:item-1');
  assert.equal(normalizeProductKey('JAN:4901234567894'), 'JAN:4901234567894');
  assert.equal(normalizeProductKey('YAHOO:abc_123'), 'YAHOO:abc_123');
  assert.equal(normalizeProductKey('RAKUTEN:https://item.rakuten.co.jp/x/y/'), '');
  assert.equal(normalizeProductKey('AMAZON:B000'), '');
  assert.equal(normalizeProductKey("RAKUTEN:a';DROP"), '');
});

test('現在価格は API に確認しに行き、record_key が一致する商品だけを使う。記録も残す', async () => {
  const recorded = [];
  const fetcher = async (url) => Response.json(String(url).includes('itemCode=shop-a%3Aitem-1') ? rakutenPayload : { Items: [] });
  const signed = [];
  const detail = await buildProductDetail(rakutenEnv, 'RAKUTEN:shop-a:item-1', {
    fetcher, now: new Date('2026-10-02T12:00:00+09:00'),
    sign: async (p) => { signed.push(p); return 'https://hoshilu.app/go?token=t'; },
    record: async (env, candidates, options) => { recorded.push({ n: candidates.length, source: options.source }); return { recorded: candidates.length }; }
  });
  assert.equal(detail.ok, true);
  assert.equal(detail.product.name, 'テスト水筒 500ml');
  assert.equal(detail.product.marketplace_label, '楽天市場');
  assert.equal(detail.current.status, 'OK');
  assert.equal(detail.current.offers.length, 1, '別商品（shop-b:other）は混ぜない');
  const offer = detail.current.offers[0];
  assert.equal(offer.price, 1980);
  assert.equal(offer.shipping_fee_confirmed, true);
  assert.equal(offer.total, 1980);
  assert.equal(offer.tracking_url, 'https://hoshilu.app/go?token=t');
  assert.equal(signed[0].m, 'RAKUTEN_JP');
  assert.deepEqual(recorded, [{ n: 1, source: 'product_detail' }]);
  // 記録テーブルが無い環境では「計測不能」で返し、ページは落ちない
  assert.equal(detail.history.measurable, false);
});

test('取得できないときは未取得と返し、価格を捏造しない', async () => {
  const detail = await buildProductDetail(rakutenEnv, 'RAKUTEN:shop-z:gone', { fetcher: async () => Response.json({ Items: [] }), record: async () => ({}) });
  assert.equal(detail.product, null);
  assert.equal(detail.current.status, 'NOT_FOUND');
  assert.deepEqual(detail.current.offers, []);
  const failed = await buildProductDetail(rakutenEnv, 'RAKUTEN:shop-z:gone', { fetcher: async () => { throw new Error('down'); }, record: async () => ({}) });
  assert.equal(failed.current.status, 'API_FAILURE');
});

test('/product は noindex の HTML、/api/product は不正キーを 400 にする', async () => {
  const page = await handleProductDetailRoutes(new Request('https://hoshilu.app/product?key=RAKUTEN:shop-a:item-1'), rakutenEnv, {}, {});
  assert.equal(page.status, 200);
  assert.equal(page.headers.get('x-robots-tag'), 'noindex');
  const html = await page.text();
  assert.match(html, /data-key="RAKUTEN:shop-a:item-1"/u);
  assert.match(html, /product-detail\.mjs\?v=11/u);
  const bad = await handleProductDetailRoutes(new Request('https://hoshilu.app/api/product?key=AMAZON:B000'), rakutenEnv, {}, {});
  assert.equal(bad.status, 400);
  assert.equal((await handleProductDetailRoutes(new Request('https://hoshilu.app/product'), rakutenEnv, {}, {})).status, 404);
  const missing = await handleProductDetailRoutes(new Request('https://hoshilu.app/product'), rakutenEnv, {}, {});
  assert.match(await missing.text(), /<form class="product-again-form"/u, '鍵が無い・形が違う時も、探し直す画面を出す（行き止まりにしない）');
  assert.equal(await handleProductDetailRoutes(new Request('https://hoshilu.app/other'), rakutenEnv, {}, {}), null);
});

test('画面は順序固定で、買い時を予言しない（§6）', () => {
  const ui = read('public/product-detail.mjs');
  const order = ['product-head', 'product-now', 'product-history', 'product-offers', 'product-reviews', 'product-later'];
  let last = -1;
  for (const marker of order) { const at = ui.indexOf(`'${marker}'`); assert.ok(at > last, marker); last = at; }
  for (const banned of ['今が底値', '来週', '今買うべき', '下がります']) assert.ok(!ui.includes(banned), banned);
  assert.match(ui, /HOSHILUでの価格記録開始/u);
  // 2026-10-09 大隆さん報告「グラフが表示されてないよ」: 記録1日分でもグラフ枠と今日の点を出す。
  assert.match(ui, /if \(!points\.length\) return null;/u);
  assert.match(ui, /product-chart-single/u);
  assert.match(ui, /記録1日目です。明日以降の記録と線でつながります。/u);
  assert.match(ui, /send\('product_detail_view', \{ content: /u);
  assert.match(ui, /send\('marketplace_click', \{ marketplace: offer\.marketplace, content: 'product_detail' \}\)/u);
  assert.equal(normalizeGrowthEvent({ event_type: 'product_detail_view' }).event_type, 'product_detail_view');
  // 入口: 検索結果カードと BUZZ カード
  assert.match(read('public/unified-results-ui.mjs'), /\/product\?key=\$\{encodeURIComponent\(item\.record_key\)\}&from=search/u);
  assert.match(read('public/buzz-home.mjs'), /\/product\?key=/u);
  assert.match(ui, /&from=product&watch=1/u);
  assert.match(read('public/buzz.mjs'), /&from=buzz&watch=1#hoshiluSearch/u);
  const app = read('public/assets-v147/app.js');
  assert.match(app, /function openInboundPriceWatch\(\)/u);
  assert.match(app, /get\('watch'\)!=='1'/u);
  assert.match(app, /querySelector\('\.watch-settings-button'\)/u);
});

// 2026-10-25 大隆さん「購入サイト送客を無料で100倍にする方法は？」→「初めて良い」: 記録 14 日以上の商品ページを検索エンジンに公開
test('記録 14 日以上の商品ページは index・本文つき（D1 だけ読む）。足りなければ noindex。商品サイトマップも出る', async (t) => {
  const { DatabaseSync } = await import('node:sqlite');
  const sqlite = new DatabaseSync(':memory:');
  t.after(() => sqlite.close());
  sqlite.exec(read('migrations/0093_price_observations.sql'));
  sqlite.exec(read('migrations/0045_marketplace_ranking.sql'));
  // 2026-12-18: 構造化データの写真は、保存した楽天の一覧の中の写真（item-1 だけ写真あり）
  sqlite.prepare(`INSERT INTO marketplace_ranking_cache (marketplace_id,category_id,ranking_type,payload_json,expires_at,updated_at) VALUES ('RAKUTEN_JP','100000','DAILY',?,'2026-10-26T00:00:00Z','2026-10-25T00:00:00Z')`)
    .run(JSON.stringify([{ record_key: 'RAKUTEN:shop-a:item-1', product_name: 'テスト水筒', image_url: 'https://thumbnail.image.rakuten.co.jp/@0_mall/shop-a/cabinet/1.jpg?_ex=128x128' }]));
  class Statement {
    constructor(sql) { this.statement = sqlite.prepare(sql); this.values = []; }
    bind(...values) { this.values = values; return this; }
    async run() { const result = this.statement.run(...this.values); return { meta: { changes: result.changes } }; }
    async first() { return this.statement.get(...this.values) || null; }
    async all() { return { results: this.statement.all(...this.values) }; }
  }
  const env = { PRODUCT_DB: { prepare(sql) { return new Statement(sql); } } };
  const insert = sqlite.prepare(`INSERT INTO price_observations (observation_key,record_key,marketplace,external_product_id,product_name,product_url,price,shipping,total,stock_status,source,observed_date,observed_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`);
  const now = new Date('2026-10-25T03:00:00Z');
  for (let i = 20; i >= 0; i -= 1) {
    const date = new Date(now.getTime() - i * 86400000).toISOString().slice(0, 10);
    insert.run(`k1:${date}`, 'RAKUTEN:shop-a:item-1', 'RAKUTEN_JP', 'shop-a:item-1', 'テスト水筒 500ml 保冷', 'https://item.rakuten.co.jp/shop-a/item-1/', i > 10 ? 2980 : 2480, 0, i > 10 ? 2980 : 2480, 'IN_STOCK', 'search', date, `${date}T03:00:00.000Z`);
  }
  for (let i = 3; i >= 0; i -= 1) {
    const date = new Date(now.getTime() - i * 86400000).toISOString().slice(0, 10);
    insert.run(`k2:${date}`, 'RAKUTEN:shop-b:new', 'RAKUTEN_JP', 'shop-b:new', '新しい商品', 'https://item.rakuten.co.jp/shop-b/new/', 1000, null, null, 'UNKNOWN', 'search', date, `${date}T03:00:00.000Z`);
  }
  const sign = async ({ d }) => `https://hoshilu.app/go?token=signed:${encodeURIComponent(d)}`;
  const page = await handleProductDetailRoutes(new Request('https://hoshilu.app/product?key=RAKUTEN:shop-a:item-1&from=search'), env, {}, { sign, now });
  assert.equal(page.status, 200);
  assert.equal(page.headers.get('x-robots-tag'), null);
  assert.match(page.headers.get('cache-control'), /public/u);
  const html = await page.text();
  assert.match(html, /<meta name="robots" content="index,follow">/u);
  assert.match(html, /<link rel="canonical" href="https:\/\/hoshilu\.app\/product\?key=RAKUTEN%3Ashop-a%3Aitem-1">/u, 'canonical は from を含まない');
  assert.match(html, /<title>テスト水筒 500ml 保冷｜今いくら？価格推移と最安値（楽天市場）\| HOSHILU<\/title>/u);
  assert.match(html, /<h1 class="product-name">テスト水筒 500ml 保冷<\/h1>/u);
  assert.match(html, /<p class="product-now-price">¥2,480<\/p>/u);
  assert.match(html, /30日 最安 ¥2,480 ／ 最高 ¥2,980/u);
  assert.match(html, /HOSHILU価格記録開始後の最安値/u);
  assert.match(html, /<svg class="product-chart"/u, 'サーバー側でも推移グラフ');
  assert.match(html, /class="product-buy" href="https:\/\/hoshilu\.app\/go\?token=signed:[^"]+" rel="nofollow sponsored noopener noreferrer">楽天市場で買う/u, '買うボタンは /go の署名リンク');
  // 2026-12-18 受信箱 …-search-console-product-markup.md: 商品スニペット向けの AggregateOffer・写真あり・返品ポリシーなし
  const ld = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/u)[1]);
  assert.equal(ld['@type'], 'Product');
  assert.deepEqual(ld.image, ['https://thumbnail.image.rakuten.co.jp/@0_mall/shop-a/cabinet/1.jpg?_ex=600x600']);
  assert.deepEqual(ld.offers, { '@type': 'AggregateOffer', lowPrice: '2480', highPrice: '2480', offerCount: '1', priceCurrency: 'JPY' });
  assert.doesNotMatch(html, /hasMerchantReturnPolicy|shippingDetails|"@type":"Offer"/u);
  assert.match(html, /<section class="product-head"><img src="https:\/\/thumbnail\.image\.rakuten\.co\.jp\/@0_mall\/shop-a\/cabinet\/1\.jpg\?_ex=600x600" alt=""/u, '画面にも同じ写真');
  assert.doesNotMatch(html, /今が底値|買い時|必ず/u);
  for (const marker of ['product-head', 'product-now', 'product-history', 'product-offers']) assert.ok(html.includes(`class="${marker}"`), marker);
  assert.match(html, /product-detail\.mjs\?v=11/u, '開いたあとは最新の価格に差し替える');
  // 2026-11-22 大隆さん「ok」: 記録が直近にある商品は、グラフのすぐ下に LINE の値下がり見張り（入口 from=product）
  assert.match(html, /<svg class="product-chart"[\s\S]*?<\/svg><p class="product-line-watch-row"><a class="product-line-watch" href="\/line\/watch\?key=RAKUTEN%3Ashop-a%3Aitem-1&amp;from=product" rel="nofollow">この値段より下がったらLINEで知らせる<\/a><\/p><\/section>/u);
  // 記録が古い（最後の記録が 3 日より前）商品には出さない
  for (let i = 30; i >= 10; i -= 1) {
    const date = new Date(now.getTime() - i * 86400000).toISOString().slice(0, 10);
    insert.run(`k3:${date}`, 'RAKUTEN:shop-c:old', 'RAKUTEN_JP', 'shop-c:old', '古い記録の商品', 'https://item.rakuten.co.jp/shop-c/old/', 1500, 0, 1500, 'IN_STOCK', 'search', date, `${date}T03:00:00.000Z`);
  }
  const stale = await (await handleProductDetailRoutes(new Request('https://hoshilu.app/product?key=RAKUTEN:shop-c:old'), env, {}, { sign, now })).text();
  assert.match(stale, /<meta name="robots" content="index,follow">/u);
  assert.doesNotMatch(stale, /product-line-watch|\/line\/watch/u, '古い記録の商品には見張りボタンを出さない');
  // 写真が見つからない商品は、ページは index のまま、Product の構造化データだけ出さない（無効アイテムを作らない）
  assert.doesNotMatch(stale, /application\/ld\+json/u);
  // API（開いたあとの画面）も同じ判定: 記録が直近にある商品だけ line_watch=true
  const noApi = { fetcher: async () => Response.json({ Items: [] }), record: async () => ({}), now };
  assert.equal((await buildProductDetail(env, 'RAKUTEN:shop-a:item-1', noApi)).line_watch, true);
  assert.equal((await buildProductDetail(env, 'RAKUTEN:shop-c:old', noApi)).line_watch, false);
  assert.equal((await buildProductDetail(env, 'RAKUTEN:shop-z:none', noApi)).line_watch, false);
  // 記録 4 日の商品は noindex のまま
  const young = await handleProductDetailRoutes(new Request('https://hoshilu.app/product?key=RAKUTEN:shop-b:new'), env, {}, { sign, now });
  assert.equal(young.headers.get('x-robots-tag'), 'noindex');
  assert.match(await young.text(), /<meta name="robots" content="noindex">/u);
  // 商品サイトマップ: 14 日以上の商品だけ
  const sitemap = await handleProductDetailRoutes(new Request('https://hoshilu.app/sitemap-products.xml'), env, {}, {});
  assert.equal(sitemap.status, 200);
  assert.match(sitemap.headers.get('content-type'), /xml/u);
  const xml = await sitemap.text();
  assert.match(xml, /<loc>https:\/\/hoshilu\.app\/product\?key=RAKUTEN%3Ashop-a%3Aitem-1<\/loc><lastmod>2026-10-25<\/lastmod>/u);
  assert.doesNotMatch(xml, /shop-b/u);
  assert.match(read('public/robots.txt'), /Sitemap: https:\/\/hoshilu\.app\/sitemap-products\.xml/u);
  // 開いたあとに最新の価格が取れなくても、記録の表示は消さない
  assert.match(read('public/product-detail.mjs'), /root\.querySelector\('\.product-now'\) \? '最新の価格をいま確認できませんでした/u);
});

// 2026-10-25 Codex 本番確認: JAN:0000000000000 で SSR「MONESTA 耳栓」→ 読込後「ウインドモップ」に入れ替わった。共通・無効 JAN は index しない。
test('共通・無効 JAN はサイトマップにも index にも入れない。正常な商品は index を維持し、SSR と API が同じ商品を指す', async (t) => {
  assert.equal(isUniqueJan('4975479418907'), true);
  assert.equal(isUniqueJan('49012347'), true);
  for (const bad of ['0000000000000', '1111111111111', '2400003246173', '0412345678903', '4975479418900', '20123451', '12345']) assert.equal(isUniqueJan(bad), false, bad);
  assert.equal(isSeoIndexableKey('JAN:0000000000000'), false);
  assert.equal(isSeoIndexableKey('RAKUTEN:shop-a:item-1'), true);
  assert.equal(isSeoIndexableKey('AMAZON:B000'), false);
  assert.equal(normalizeProductKey('JAN:0000000000000'), 'JAN:0000000000000', '形式の正規化は入口での妥当性判定とは別');

  const { DatabaseSync } = await import('node:sqlite');
  const sqlite = new DatabaseSync(':memory:');
  t.after(() => sqlite.close());
  sqlite.exec(read('migrations/0093_price_observations.sql'));
  class Statement {
    constructor(sql) { this.statement = sqlite.prepare(sql); this.values = []; }
    bind(...values) { this.values = values; return this; }
    async run() { const result = this.statement.run(...this.values); return { meta: { changes: result.changes } }; }
    async first() { return this.statement.get(...this.values) || null; }
    async all() { return { results: this.statement.all(...this.values) }; }
  }
  const env = { PRODUCT_DB: { prepare(sql) { return new Statement(sql); } } };
  const insert = sqlite.prepare(`INSERT INTO price_observations (observation_key,record_key,marketplace,external_product_id,product_name,product_url,price,shipping,total,stock_status,source,observed_date,observed_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`);
  const now = new Date();
  for (let i = 20; i >= 0; i -= 1) {
    const date = new Date(now.getTime() - i * 86400000).toISOString().slice(0, 10);
    // 共通 JAN: 日ごとに別の店・別の商品が同じキーで記録される
    insert.run(`z:${date}`, 'JAN:0000000000000', 'YAHOO_JP', `store${i}_x`, i % 2 ? 'テスト耳栓' : 'テストモップ', `https://store.shopping.yahoo.co.jp/store${i}/x.html`, 1000 + i, 0, 1000 + i, 'IN_STOCK', 'search', date, `${date}T03:00:00.000Z`);
    // 2026-12-11: サイトマップは価格が動いた商品だけ（3 日に 1 回 200 円高い日がある）
    const gPrice = i % 3 === 1 ? 4180 : 3980;
    insert.run(`g:${date}`, 'JAN:4975479418907', 'YAHOO_JP', 'shop-g_item', 'テスト加湿器', 'https://store.shopping.yahoo.co.jp/shop-g/item.html', gPrice, 0, gPrice, 'IN_STOCK', 'search', date, `${date}T03:00:00.000Z`);
    insert.run(`n:${date}`, 'RAKUTEN:shop-n:noname', 'RAKUTEN_JP', 'shop-n:noname', '', 'https://item.rakuten.co.jp/shop-n/noname/', 500, 0, 500, 'IN_STOCK', 'search', date, `${date}T03:00:00.000Z`);
  }
  const sign = async ({ d }) => `https://hoshilu.app/go?token=signed:${encodeURIComponent(d)}`;

  const xmlResponse = await handleProductDetailRoutes(new Request('https://hoshilu.app/sitemap-products.xml'), env, {}, {});
  const xml = await xmlResponse.text();
  assert.doesNotMatch(xml, /JAN%3A0000000000000/u, '共通 JAN はサイトマップに入れない');
  assert.doesNotMatch(xml, /shop-n/u, '商品名なしはサイトマップに入れない');
  assert.match(xml, /<loc>https:\/\/hoshilu\.app\/product\?key=JAN%3A4975479418907<\/loc>/u);
  assert.equal(xmlResponse.headers.get('x-product-count'), '1', '件数はサイトマップに出した URL 数');

  const common = await handleProductDetailRoutes(new Request('https://hoshilu.app/product?key=JAN:0000000000000'), env, {}, { sign });
  // 2026-11-14 大隆さん「商品が見つかりません、はだめ。表示して」: 行き止まりにせず、探し直す画面（noindex）を出す
  assert.equal(common.status, 200);
  assert.equal(common.headers.get('x-robots-tag'), 'noindex');
  const commonHtml = await common.text();
  assert.match(commonHtml, /<form class="product-again-form" action="\/" method="get" role="search">/u);
  assert.match(commonHtml, /name="q"/u);
  assert.match(commonHtml, /href="\/media\/price-drops"/u);
  assert.doesNotMatch(commonHtml, /見つかりません|application\/ld\+json|rel="canonical"|<script|\/go\?token=|data-key=/u, '別の商品の価格・リンク・読み込みは出さない');

  const noname = await handleProductDetailRoutes(new Request('https://hoshilu.app/product?key=RAKUTEN:shop-n:noname'), env, {}, { sign });
  assert.equal(noname.headers.get('x-robots-tag'), 'noindex', '商品名なしは noindex');

  const good = await handleProductDetailRoutes(new Request('https://hoshilu.app/product?key=JAN:4975479418907'), env, {}, { sign });
  assert.equal(good.headers.get('x-robots-tag'), null);
  const html = await good.text();
  assert.match(html, /<meta name="robots" content="index,follow">/u);
  assert.match(html, /<link rel="canonical" href="https:\/\/hoshilu\.app\/product\?key=JAN%3A4975479418907">/u);
  assert.match(html, /<h1 class="product-name">テスト加湿器<\/h1>/u);
  assert.match(html, /<svg class="product-chart"/u);
  assert.match(html, /class="product-buy" href="https:\/\/hoshilu\.app\/go\?token=signed:/u);
  assert.match(html, /data-key="JAN:4975479418907"/u);

  // 開いたあとの /api/product は同じキーの商品だけを返す（SSR の商品と同一）
  const yahooPayload = { hits: [
    { name: 'テスト加湿器', url: 'https://store.shopping.yahoo.co.jp/shop-g/item.html', price: 3780, janCode: '4975479418907', code: 'shop-g_item', shipping: { code: 2 }, inStock: true },
    { name: '別の商品', url: 'https://store.shopping.yahoo.co.jp/shop-h/other.html', price: 500, janCode: '4901234567894', code: 'shop-h_other', shipping: { code: 2 }, inStock: true }
  ] };
  const detail = await buildProductDetail({ ...env, YAHOO_SHOPPING_CLIENT_ID: 'id' }, 'JAN:4975479418907', { fetcher: async () => Response.json(yahooPayload), record: async () => ({}) });
  assert.equal(detail.key, 'JAN:4975479418907');
  assert.equal(detail.current.status, 'OK');
  assert.equal(detail.product.name, 'テスト加湿器', 'SSR の h1 と同じ商品');
});

test('public product detail rejects invalid JAN before reads, provider calls, or link signing', async () => {
  const fail = () => assert.fail('invalid JAN reached data or signing');
  for (const key of ['JAN:0000000000000', 'JAN:2980000620539', 'JAN:4582356615598']) {
    const env = { PRODUCT_DB: { prepare: fail } };
    const deps = { fetcher: fail, sign: fail };
    const page = await handleProductDetailRoutes(new Request('https://hoshilu.app/product?key=' + key), env, {}, deps);
    assert.equal(page.status, 200);
    const html = await page.text();
    assert.match(html, /ホシルで、この商品を探します/u);
    assert.doesNotMatch(html, /見つかりません|<script|\/go\?token=/u);
    const api = await handleProductDetailRoutes(new Request('https://hoshilu.app/api/product?key=' + key), env, {}, deps);
    assert.equal(api.status, 400);
    assert.deepEqual(await api.json(), { ok: false, error: 'PRODUCT_KEY_INVALID' });
  }
});

test('開いたあとの商品ページ: line_watch の時だけグラフの下に見張りボタン（from=product とセッション付き）', () => {
  const client = read('public/product-detail.mjs');
  assert.match(client, /if \(data\.line_watch\) \{/u);
  assert.match(client, /el\('a', 'product-line-watch', 'この値段より下がったらLINEで知らせる'\)/u);
  assert.match(client, /new URLSearchParams\(\{ key, from: 'product' \}\)/u);
  assert.ok(client.indexOf('const svg = chart(history.series)') < client.indexOf('if (data.line_watch)'), 'グラフの後に置く');
  assert.ok(client.indexOf('if (data.line_watch)') < client.indexOf('// 5・6 購入先と購入ボタン'), '購入先より前（価格グラフのすぐ下）');
});

test('最初の画面に販売先のボタンを横並び（1 販売先 1 つ・最大 3 つ・在庫未確認は「今の値段を見る」）2026-12-07', () => {
  const ui = read('public/product-detail.mjs');
  const source = ui.match(/export function quickBuyOffers\(offers = \[\]\) \{[\s\S]*?\n\}\n/u)?.[0];
  assert.ok(source, 'quickBuyOffers がある');
  const quickBuyOffers = new Function(`${source.replace('export ', '')}; return quickBuyOffers;`)();
  const offer = (marketplace, label, stock, url = `https://example.test/${marketplace}`) => ({ marketplace, marketplace_label: label, stock_status: stock, tracking_url: url });
  const picked = quickBuyOffers([
    offer('RAKUTEN_JP', '楽天', 'IN_STOCK'), offer('RAKUTEN_JP', '楽天', 'IN_STOCK'), offer('AMAZON_JP', 'Amazon', 'UNKNOWN'),
    offer('YAHOO_JP', 'Yahoo!ショッピング', 'IN_STOCK', ''), offer('QOO10_JP', 'Qoo10', 'OUT_OF_STOCK'), offer('ZOZOTOWN_JP', 'ZOZOTOWN', 'IN_STOCK')
  ]);
  assert.deepEqual(picked.map((p) => p.label), ['楽天で見る', 'Amazonで今の値段を見る', 'Qoo10で今の値段を見る']);
  assert.deepEqual(quickBuyOffers([]), []);
  // 「今いくら？」の中（価格グラフより前）に置き、上のボタン経由を分けて数える。最安・底値は言わない。
  assert.ok(ui.indexOf('now.append(quick)') < ui.indexOf("el('section', 'product-history')"));
  assert.match(ui, /content: 'product_detail_top'/u);
  for (const banned of ['最安で買う', '底値', '今が買い時']) assert.ok(!source.includes(banned), banned);
});

// 2026-12-20 仮想100人テスト（シミュレーション）の直し・大隆さん「全部改善実行してよい」
import { productDisplayName } from '../src/product-detail.mjs';
test('仮想100人テストの直し: 商品ページの見出しから販売店の宣伝文を外す（途中で切らない）', () => {
  assert.equal(productDisplayName('【クーポンで最安5580円】「楽天1位」加湿器 ハイブリッド加湿器 大容量 5L 超音波式 加熱式'), '加湿器 ハイブリッド加湿器 大容量 5L 超音波式 加熱式');
  assert.equal(productDisplayName('≪ 1000円ポッキリ SALE ≫ カーディガン 洗える レディース'), 'カーディガン 洗える レディース');
  assert.equal(productDisplayName('『超PayPay祭 55％OFF』 ファンデーション 詰め替え用'), 'ファンデーション 詰め替え用');
  assert.equal(productDisplayName('映画「ハリー」 公式 マグカップ'), '映画「ハリー」 公式 マグカップ', '宣伝でないかっこは残す');
  assert.equal(productDisplayName('【公式】'), '【公式】', '全部消えるなら元のまま');
  const client = readFileSync(new URL('../public/product-detail.mjs', import.meta.url), 'utf8');
  assert.match(client, /offer\.tracking_url && !shownAbove\.has\(offer\)/u, '上の「◯◯で見る」と同じ販売ページのボタンを表に重ねない');
});

// 12/20 仮想100人テスト「楽天しか出ない（Amazonと並べたい）」・大隆さん「Amazonも比較に入るように」（Creators API の鍵が入るまでは検索への入口だけ）
test('Amazonでも探す: 商品名の頭の言葉（JAN があれば JAN）で Amazon の検索結果へ /go 経由。値段は出さない', async (t) => {
  const { amazonSearchQuery, amazonSearchDestination, renderProductSeoBody, AMAZON_SEARCH_NOTE } = await import('../src/product-detail.mjs');
  assert.equal(amazonSearchQuery('【クーポンで最安5580円】「楽天1位」加湿器 ハイブリッド加湿器 大容量 5L 超音波式 加熱式 加湿器 おしゃれ'), '加湿器 ハイブリッド加湿器 大容量 5L 超音波式');
  assert.equal(amazonSearchQuery('何でも', 'JAN:4901234567894'), '4901234567894');
  assert.equal(amazonSearchDestination(''), '');
  assert.equal(new URL(amazonSearchDestination('テスト水筒 500ml 保冷')).searchParams.get('k'), 'テスト水筒 500ml 保冷');
  assert.doesNotMatch(AMAZON_SEARCH_NOTE, /最安|安い/u);
  // API: 署名は AMAZON_JP の検索として残る
  const signed = [];
  const fetcher = async (url) => Response.json(String(url).includes('itemCode=shop-a%3Aitem-1') ? rakutenPayload : { Items: [] });
  const detail = await buildProductDetail(rakutenEnv, 'RAKUTEN:shop-a:item-1', { fetcher, sign: async (p) => { signed.push(p); return `https://hoshilu.app/go?token=${p.m}`; }, record: async () => ({}) });
  assert.equal(detail.amazon_search_url, 'https://hoshilu.app/go?token=AMAZON_JP');
  const amazon = signed.find((p) => p.m === 'AMAZON_JP');
  assert.equal(new URL(amazon.d).hostname, 'www.amazon.co.jp');
  assert.equal(amazon.j, 'RAKUTEN:shop-a:item-1:AMAZON_JP:search');
  // 商品が取れない時は出さない
  const gone = await buildProductDetail(rakutenEnv, 'RAKUTEN:shop-z:gone', { fetcher: async () => Response.json({ Items: [] }), sign: async () => 'x', record: async () => ({}) });
  assert.equal(gone.amazon_search_url, '');
  // サーバーの本文: 買う場所の下に「Amazonでも探す」と注意書き。値段は書かない
  const html = renderProductSeoBody({ name: 'テスト水筒', marketplace_label: '楽天市場', latest_price: 2480, latest_date: '2026-12-20', shipping_included: true, history: { series: [], recording_since: '2026-12-01' } }, '', { amazonUrl: 'https://hoshilu.app/go?token=a' });
  assert.match(html, /<a class="product-buy product-buy-amazon" href="https:\/\/hoshilu\.app\/go\?token=a" rel="nofollow sponsored noopener noreferrer">Amazonでも探す<\/a>/u);
  assert.ok(html.includes(AMAZON_SEARCH_NOTE));
  // 開いたあとの画面も同じ入口・同じ注意書き。フッターにアソシエイトの表示
  const client = read('public/product-detail.mjs');
  assert.match(client, /data\.amazon_search_url/u);
  assert.match(client, /'Amazonでも探す'/u);
  assert.ok(client.includes(AMAZON_SEARCH_NOTE));
  const page = await handleProductDetailRoutes(new Request('https://hoshilu.app/product?key=RAKUTEN:shop-a:item-1'), rakutenEnv, {}, {});
  assert.match(await page.text(), /Amazonのアソシエイトとして、HOSHILUは適格販売により収入を得ています。/u);
});
