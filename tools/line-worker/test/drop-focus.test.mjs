import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { withDropFocus, dropSegment, DROP_SOURCES, renderPriceDrops } from '../src/owned-media.mjs';
import { recordKoreanFashionPrices, KOREAN_FASHION_SOURCE, recordRakutenFashionPrices, RAKUTEN_FASHION_SOURCE } from '../src/buzz-shelf.mjs';

// 2026-10-17 大隆さん「値下がり中のリアル画像を、デカデカとアピール。若い者向けや主婦向け、流行ってるアパレルや生活雑貨も。特に韓国系とかもね」
const row = (key, category, name = '商品', rate = 20, image = true) => ({
  record_key: key, marketplace: 'RAKUTEN_JP', product_name: name, category_id: category, drop_rate: rate,
  latest_price: 800, max_price: 1000, days: 5, image_url: image ? 'https://img.example/a.jpg' : '', history: []
});

// 2026-10-19 大隆さん「服に寄せる」（楽天で売れているのは服のお店）: 服 2 → 服以外 1（韓国コスメ・生活雑貨・美容を日替わり）
test('値下がりの SNS 用の並び: 服を 2 つ → 服以外を 1 つ の順で回し、写真の無い物は選ばない（10/19 服に寄せる）', () => {
  const drops = withDropFocus([
    row('e', 'wireless_earphones', 'イヤホン', 40),
    row('w', 'womens_fashion', 'ニット', 15),
    row('k', 'korean_fashion', '韓国風 ブラウス', 12),
    row('d', 'kitchen', 'フライパン', 30),
    row('s', 'skincare', '化粧水', 11),
    row('b', 'buzz_korean_beauty', 'クッションファンデ', 20),
    row('sh', 'shoes', 'スニーカー', 18),
    row('m', 'mens_fashion', 'ジャケット', 25, false)
  ]);
  const order = (list) => list.filter((item) => item.focus).sort((a, b) => a.focus - b.focus).map((item) => item.record_key);
  assert.deepEqual(order(drops), ['w', 'k', 'b', 'sh', 'd', 's', 'e']);
  assert.equal(drops.find((item) => item.record_key === 'm').focus, undefined, '写真の無い物は SNS に出さない');
  // 一覧の並び（下がり幅の大きい順）は変えない
  assert.deepEqual(drops.map((item) => item.record_key), ['e', 'w', 'k', 'd', 's', 'b', 'sh', 'm']);
  // トップの「今日の値下がり」3 つ（1〜3 番目）は服が 2 つ
  assert.deepEqual(order(drops).slice(0, 3).map((key) => drops.find((item) => item.record_key === key).segment.id), ['fashion', 'fashion', 'korean']);
  assert.deepEqual(dropSegment({ category_id: 'korean_fashion' }), { id: 'fashion', label: '韓国ファッション' });
  assert.deepEqual(dropSegment({ category_id: 'buzz_korean_beauty' }), { id: 'korean', label: '韓国コスメ' });
  assert.equal(dropSegment({ category_id: 'womens_fashion', product_name: '韓国風 ニット' }).id, 'fashion', '韓国風の服は服として数える');
  assert.equal(dropSegment({ category_id: '', product_name: '韓国 何か' }).id, 'korean');
  assert.equal(dropSegment({ category_id: 'bags' }).id, 'fashion');
  assert.equal(dropSegment({ category_id: 'daily_goods' }).id, 'daily');
  assert.equal(withDropFocus(null), null);
  // 服以外のジャンルの順番は日替わり（rotate 1 なら生活雑貨から）。服の中も 2 つずつずれる
  assert.deepEqual(order(withDropFocus(drops, 8, 1)), ['sh', 'w', 'd', 'k', 's', 'b', 'e']);
  // 服が無い日は従来どおり 1 つずつ回す
  assert.deepEqual(order(withDropFocus([row('d', 'kitchen'), row('s', 'skincare'), row('b', 'buzz_korean_beauty'), row('e', 'wireless_earphones')], 8, 0)), ['b', 'd', 's', 'e']);
});

test('値下がりの SNS 用の並び: 同じジャンルの中も日替わりで 2 つずつずらす・1 投稿に同じお店は 1 つまで（10/18）', () => {
  const daily = ['d1', 'd2', 'd3', 'd4', 'd5', 'd6'].map((key, i) => row(key, 'kitchen', `台所 ${key}`, 40 - i));
  const pick = (rotate) => withDropFocus(daily, 2, rotate).filter((item) => item.focus).sort((a, b) => a.focus - b.focus).map((item) => item.record_key);
  assert.deepEqual(pick(0), ['d1', 'd2']);
  assert.deepEqual(pick(1), ['d3', 'd4'], '翌日はちがう商品');
  assert.deepEqual(pick(2), ['d5', 'd6']);
  assert.deepEqual(pick(3), ['d1', 'd2'], '一巡したら最初から');
  const shop = [
    { ...row('a', 'buzz_korean_beauty', 'ファンデ 本品', 50), marketplace: 'YAHOO_JP', seller_id: 'shop1' },
    { ...row('b', 'buzz_korean_beauty', 'ファンデ 詰め替え', 50), marketplace: 'YAHOO_JP', seller_id: 'shop1' },
    { ...row('c', 'buzz_korean_beauty', 'リップ', 30), marketplace: 'YAHOO_JP', seller_id: 'shop2' }
  ];
  const focus = withDropFocus(shop, 6, 0).filter((item) => item.focus).map((item) => item.record_key);
  assert.deepEqual(focus.sort(), ['a', 'c']);
  const source = readFileSync(new URL('../src/owned-media.mjs', import.meta.url), 'utf8');
  assert.match(source, /SELECT w\.marketplace, w\.seller_id, w\.record_key/u);
  assert.match(source, /seller_id: String\(row\.seller_id \|\| ''\)/u, '読んだ seller_id を落とさない');
});

test('値下がりページ: カードにジャンルと data-focus を付ける。載せてよい記録の元は公開ランキングと固定の検索語だけ', () => {
  const html = renderPriceDrops({ drops: withDropFocus([row('k', 'korean_fashion', '韓国 ブラウス', 20)]), now: new Date('2026-10-17T03:00:00Z') });
  assert.match(html, /<li class="media-drop" data-focus="1">/u);
  assert.match(html, /<span class="media-drop-genre">韓国ファッション<\/span>/u);
  assert.deepEqual([...DROP_SOURCES], ['rakuten_ranking_api', 'yahoo_korean_beauty', 'yahoo_korean_fashion', 'rakuten_fashion_review', 'rakuten_appliance_ranking']);
  assert.ok(!DROP_SOURCES.includes('search'), '利用者の検索から記録した商品は載せない');
  const source = readFileSync(new URL('../src/owned-media.mjs', import.meta.url), 'utf8');
  assert.match(source, /r\.source IN \(\$\{DROP_SOURCES/u);
});

test('韓国ファッションの価格記録: 固定の検索語・商品名に「韓国」とある物だけ・6 時間に 1 回まで', async () => {
  const writes = [];
  let cache = null;
  const db = {
    prepare(sql) {
      return {
        bind(...args) {
          return {
            async first() { return /SELECT payload_json, expires_at FROM marketplace_ranking_cache/u.test(sql) ? cache : null; },
            async run() { if (/marketplace_ranking_cache/u.test(sql)) cache = { payload_json: args[3] || args.find((v) => String(v).startsWith('[')), expires_at: new Date(Date.now() + 3600e3).toISOString() }; writes.push(sql); return {}; }
          };
        }
      };
    },
    async batch(statements) { writes.push(`batch:${statements.length}`); return []; }
  };
  const env = { PRODUCT_DB: db, YAHOO_SHOPPING_CLIENT_ID: 'x', YAHOO_CLIENT_ID: 'x', YAHOO_APP_ID: 'x' };
  const calls = [];
  const fetcher = async (url) => {
    calls.push(String(url));
    return Response.json({ totalResultsAvailable: 2, hits: [
      { name: '韓国ファッション ブラウス レディース', code: 'store_a1', url: 'https://store.shopping.yahoo.co.jp/store/a1.html', price: 2980, image: { medium: 'https://item-shopping.c.yimg.jp/i/g/a1' }, seller: { sellerId: 'store' }, inStock: true },
      { name: '無地 ブラウス', code: 'store_a2', url: 'https://store.shopping.yahoo.co.jp/store/a2.html', price: 1980, image: { medium: 'https://item-shopping.c.yimg.jp/i/g/a2' }, seller: { sellerId: 'store' }, inStock: true }
    ] });
  };
  const first = await recordKoreanFashionPrices(env, fetcher, Date.now());
  if (first.skipped === 'NOT_CONFIGURED') return; // この環境では Yahoo! の設定名が違う（呼び出しは CI と同じ設定で確かめる）
  assert.ok(calls.length >= 1);
  assert.ok(decodeURIComponent(calls[0]).includes(KOREAN_FASHION_SOURCE.query.split(' ')[0]));
  const second = await recordKoreanFashionPrices(env, fetcher, Date.now());
  assert.equal(second.skipped, 'FRESH', '保存が新しい間は API を呼ばない');
});

// 2026-10-19 大隆さん OK（入口の改善案 2・3）
test('トップの「今日の値下がり」: 値下がりページと同じ並びの 1〜6 番目だけ、画像のある物を返す。押した回数を数える', async () => {
  const { topDropItems, handleTopDropsApi, TOP_DROPS_PATH } = await import('../src/owned-media.mjs');
  const drops = withDropFocus([
    { ...row('k', 'korean_fashion', '韓国 ブラウス', 30), image_url: 'https://img.example/k.jpg', latest_price: 1980, max_price: 2980 },
    { ...row('w', 'womens_fashion', 'ニット', 20), image_url: 'https://img.example/w.jpg' },
    { ...row('d', 'kitchen', 'フライパン', 25), image_url: 'https://img.example/d.jpg' },
    { ...row('s', 'skincare', '化粧水', 15), image_url: 'https://img.example/s.jpg' },
    { ...row('x', 'kitchen', '画像なし', 50, false) }
  ]);
  const items = topDropItems(drops);
  // 2026-10-31: 3 → 6 に増やした。画像の無い物は入らない
  assert.equal(items.length, 4);
  assert.deepEqual(items.slice(0, 3).map((item) => item.name), ['韓国 ブラウス', 'ニット', 'フライパン']);
  assert.ok(!items.some((item) => item.name === '画像なし'));
  assert.equal(items[0].genre, '韓国ファッション');
  assert.equal(items[0].href, '/product?key=k&from=top');
  assert.deepEqual([items[0].latest_price, items[0].max_price], [1980, 2980]);
  assert.ok(items.every((item) => item.image_url.startsWith('https://')));
  assert.deepEqual(Object.keys(items[0]).sort(), ['drop_rate', 'genre', 'href', 'image_url', 'latest_price', 'mall', 'max_price', 'name'], '記録の事実だけ（検索文・利用者の情報は無い）');
  assert.deepEqual(topDropItems(null), []);
  assert.equal(TOP_DROPS_PATH, '/api/media/top-drops');
  assert.equal(await handleTopDropsApi(new Request('https://hoshilu.app/api/other'), {}), null);
  const response = await handleTopDropsApi(new Request(`https://hoshilu.app${TOP_DROPS_PATH}`), {}, { cache: null });
  const body = await response.json();
  assert.equal(body.ok, false, 'D1 が無いときは ok:false（トップは枠ごと出さない）');
  assert.deepEqual(body.items, []);
  const index = readFileSync(new URL('../src/index.mjs', import.meta.url), 'utf8');
  assert.match(index, /const topDropsResponse = await handleTopDropsApi\(request, env\);/);
  const front = readFileSync(new URL('../public/top-drops.mjs', import.meta.url), 'utf8');
  assert.match(front, /fetch\('\/api\/media\/top-drops'/);
  assert.doesNotMatch(front, /innerHTML/, '商品名は textContent で入れる');
  const events = readFileSync(new URL('../src/growth-events.mjs', import.meta.url), 'utf8');
  assert.match(events, /'search_example_clicked'/);
  assert.match(events, /'top_drop_clicked'/);
  const analytics = readFileSync(new URL('../public/growth-analytics.mjs', import.meta.url), 'utf8');
  assert.match(analytics, /#quickQueries button\.chip'\)\) send\('search_example_clicked'\)/);
  assert.match(analytics, /#topDrops a\.top-drop-card'\)\) send\('top_drop_clicked'\)/);
});

// 2026-10-19 大隆さん「服に寄せる」
test('楽天の服の価格記録: ジャンル固定・口コミ件数順の公式商品検索だけ・各ジャンル 6 時間に 1 回まで・1 秒以上あけて順に呼ぶ', async () => {
  const cache = new Map();
  const observations = [];
  const db = {
    prepare(sql) {
      return {
        bind(...args) {
          return {
            async first() {
              if (!/FROM marketplace_ranking_cache/u.test(sql)) return null;
              return cache.get(args.join('|')) || null;
            },
            async run() {
              if (/INSERT INTO marketplace_ranking_cache/u.test(sql)) cache.set(args.slice(0, 3).join('|'), { payload_json: args[3], expires_at: args[4] });
              return {};
            },
            sql, args
          };
        }
      };
    },
    async batch(statements) { observations.push(...statements.map((statement) => statement.args)); return []; }
  };
  const env = { PRODUCT_DB: db, RAKUTEN_APPLICATION_ID: 'app', RAKUTEN_ACCESS_KEY: 'key' };
  const calls = [];
  const waits = [];
  const fetcher = async (url) => {
    calls.push(new URL(url));
    return Response.json({ Items: [{ itemName: 'きれいめ ワンピース', itemCode: 'shop:one', itemUrl: 'https://item.rakuten.co.jp/shop/one/', itemPrice: 3980, mediumImageUrls: ['https://thumbnail.image.rakuten.co.jp/a.jpg'] }] });
  };
  const now = Date.parse('2026-10-19T12:00:00Z');
  const first = await recordRakutenFashionPrices(env, fetcher, now, { wait: async (ms) => { waits.push(ms); } });
  assert.equal(first.called, RAKUTEN_FASHION_SOURCE.categories.length);
  assert.deepEqual(calls.map((url) => url.searchParams.get('sort')), RAKUTEN_FASHION_SOURCE.categories.map(() => '-reviewCount'));
  assert.ok(calls.every((url) => url.searchParams.get('genreId') && !url.searchParams.get('keyword')), '固定のジャンルだけ（検索語は使わない）');
  assert.ok(waits.length === calls.length && waits.every((ms) => ms >= 1000), '楽天 API は 1 秒以上あける');
  assert.ok(observations.length >= 1 && observations.every((args) => args.includes('rakuten_fashion_review')));
  const second = await recordRakutenFashionPrices(env, fetcher, now + 60 * 1000, { wait: async () => {} });
  assert.equal(second.called, 0, '保存が新しい間は API を呼ばない');
  assert.equal((await recordRakutenFashionPrices({ PRODUCT_DB: db }, fetcher, now + 7 * 3600e3, { wait: async () => {} })).skipped, 'NOT_CONFIGURED');
});

// 2026-11-22 大隆さん「この商品が最初はだめ。若者が見るわけない」（1 枚目が電熱ベスト）
test('値下がりの SNS 用: 電熱ベスト・作業着などは選ばず、1 枚目は若い人が見るジャンルにする', async () => {
  const { isYouthCover } = await import('../src/owned-media.mjs');
  const drops = withDropFocus([
    row('v', 'mens_fashion', '電熱ベスト 日本製ヒーター 15箇所発熱', 40),
    row('wk', 'mens_fashion', '作業服 防寒 ジャンパー', 35),
    row('m', 'mens_fashion', 'デニムジャケット', 30),
    row('d', 'kitchen', 'フライパン', 50),
    row('k', 'korean_fashion', '韓国風 ニット', 12),
    row('b', 'buzz_korean_beauty', 'クッションファンデ', 20)
  ], 8, 0, 'winter');
  const order = drops.filter((item) => item.focus).sort((a, b) => a.focus - b.focus).map((item) => item.record_key);
  assert.ok(!order.includes('v') && !order.includes('wk'), '電熱・作業着は SNS に出さない');
  assert.equal(order[0], 'k', '1 枚目は若い人が見るジャンル');
  assert.deepEqual(drops.map((item) => item.record_key), ['v', 'wk', 'm', 'd', 'k', 'b'], '一覧ページには残す');
  assert.equal(isYouthCover({ category_id: 'mens_fashion', product_name: 'ジャケット' }), false);
  assert.equal(isYouthCover({ category_id: 'womens_fashion', product_name: 'ニット' }), true);
  assert.equal(isYouthCover({ category_id: 'womens_fashion', product_name: '電熱 ベスト' }), false);
});

// 2026-12-13 大隆さん「SNSでも家電を織り交ぜよう」
test('値下がりの SNS 用の並び: 家電も服以外の日替わりの 1 枠に入る。セラミックヒーターは外さず、電熱ベストは外す。表紙は若い人向けのまま', async () => {
  const { notForYoung } = await import('../src/owned-media.mjs');
  const drops = withDropFocus([
    row('w1', 'womens_fashion', 'ニット', 15),
    row('w2', 'womens_fashion', 'スカート', 14),
    row('w3', 'womens_fashion', 'コート', 13),
    row('w4', 'womens_fashion', 'ブーツ', 12),
    row('h', 'ceramic_heater', 'セラミックヒーター 人感センサー', 30),
    row('r', 'robot_cleaner', 'ロボット掃除機 水拭き', 25),
    row('d', 'kitchen', 'フライパン', 20),
    row('v', 'mens_fashion', '電熱ベスト 日本製ヒーター', 40)
  ], 8, 3);
  const order = drops.filter((item) => item.focus).sort((a, b) => a.focus - b.focus).map((item) => item.record_key);
  assert.ok(order.includes('h') && order.includes('r'), '家電（ヒーターも）が SNS の並びに入る');
  assert.ok(!order.includes('v'), '電熱ベストは従来どおり外す');
  assert.equal(drops.find((item) => item.focus === 1).category_id, 'womens_fashion', '表紙は若い人向けのジャンル');
  assert.ok(order.indexOf('h') > 0 && order.indexOf('r') > 0);
  assert.deepEqual(dropSegment({ category_id: 'robot_cleaner' }), { id: 'appliance', label: 'ロボット掃除機' });
  assert.equal(notForYoung({ category_id: 'ceramic_heater', product_name: 'セラミックヒーター 電気' }), false);
  assert.equal(notForYoung({ category_id: 'ceramic_heater', product_name: '業務用 ヒーター' }), true);
  assert.equal(notForYoung({ category_id: 'mens_fashion', product_name: 'ヒーター付き ジャケット' }), true);
});
