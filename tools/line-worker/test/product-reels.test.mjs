import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pickMatchingCandidate, usedShopsOf, productReelDate, rakutenItemCodeFromUrl, resolveProductReelPick, productReelHeldDays } from '../src/product-reels.mjs';
import { markPickPosted, picksSyncSql, productReelCaption, productReelInsertSql, productReelOverlays, productReelSlot, shortProductName } from '../scripts/product-reel-lib.mjs';

// 2026-12-17 受信箱 2026-12-17-cowork-auto-product-reels.md（大隆さん「まずは結果だして」「できるだけ自動で」）
const candidate = (code, name, price = 1980) => ({ record_key: `RAKUTEN:${code}`, display_name: name, image_url: 'https://thumbnail.image.rakuten.co.jp/a.jpg', offers: [{ price, marketplace: 'RAKUTEN_JP' }] });

test('商品紹介リール: 検索語の言葉が全部入った商品を、楽天の検索の並びの上から選ぶ（直近に出した商品は飛ばす）', () => {
  const list = [candidate('a:1', 'ヘアブラシ 生え際'), candidate('b:2', '白髪隠し ペンタイプ 生え際 用'), candidate('c:3', '生え際 ペン 2本セット')];
  assert.equal(pickMatchingCandidate(list, '生え際 ペン').record_key, 'RAKUTEN:b:2');
  assert.equal(pickMatchingCandidate(list, '生え際 ペン', new Set(['RAKUTEN:b:2'])).record_key, 'RAKUTEN:c:3');
  assert.equal(pickMatchingCandidate([{ ...candidate('d:4', '生え際 ペン'), image_url: '' }], '生え際 ペン'), null, '画像の無い物は使わない');
  assert.equal(pickMatchingCandidate(list, ''), null);
  assert.equal(rakutenItemCodeFromUrl('https://item.rakuten.co.jp/moccasin/qycolors/?scid=x'), 'moccasin:qycolors');
  assert.equal(rakutenItemCodeFromUrl('https://example.com/x/y/'), '');
});

// 値下がりの「前の値段」11,000 円が 7 日ついていた価格の記録（PRODUCT_REEL_DROP_MIN_HELD_DAYS）
const HELD_11000 = ['2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07', '2026-12-08', '2026-12-09'].map((date) => ({ date, price: 11000 })).concat([{ date: '2026-12-10', price: 8800 }]);

function fakeDb() {
  const rows = new Map();
  return {
    rows,
    prepare(sql) {
      return { bind(...args) { return {
        async first() { if (!/FROM marketplace_ranking_cache/u.test(sql)) return null; return rows.get(args.slice(0, 3).join('|')) || null; },
        async run() { if (/INSERT INTO marketplace_ranking_cache/u.test(sql)) rows.set(args.slice(0, 3).join('|'), { payload_json: args[3], expires_at: args[4], updated_at: args[5] }); return {}; },
        async all() { return { results: [...rows.entries()].filter(([key]) => key.startsWith('HOSHILU|product_reel_')).map(([, value]) => value) }; }
      }; } };
    }
  };
}

test('商品紹介リール: 指名（検索語）→ 楽天の公式 API で選び、価格を記録して 3 日置く。同じ日は選び直さない', async () => {
  const db = fakeDb();
  const now = new Date('2026-12-17T10:00:00Z');
  db.rows.set('HOSHILU|product_picks|PICKS', { payload_json: JSON.stringify([{ query: '生え際 ペン', added: '2026-12-17', by: 'owner' }]), expires_at: '2099-12-31T00:00:00Z' });
  const env = { PRODUCT_DB: db, RAKUTEN_APPLICATION_ID: 'a', RAKUTEN_ACCESS_KEY: 'k' };
  const calls = [];
  const fetcher = async (url) => { calls.push(String(url)); return Response.json({ Items: [{ itemName: '白髪隠し ペンタイプ 生え際', itemCode: 'shop:pen1', itemPrice: 1980, itemUrl: 'https://item.rakuten.co.jp/shop/pen1/', mediumImageUrls: ['https://thumbnail.image.rakuten.co.jp/p.jpg'], availability: 1 }] }); };
  const recorded = [];
  const pick = await resolveProductReelPick(env, { now, forDate: '2026-12-18', fetcher, record: async (_env, items, options) => { recorded.push([items.length, options.source]); }, drops: async () => [] });
  assert.equal(pick.source, 'owner_pick');
  assert.equal(pick.date, '2026-12-18', '前の晩に翌日の分を作れる');
  assert.equal(pick.record_key, 'RAKUTEN:shop:pen1');
  assert.equal(pick.price, 1980);
  assert.equal(pick.marketplace_label, '楽天市場');
  assert.equal(pick.checked_on, '2026-12-17');
  assert.match(pick.product_path, /^\/product\?key=RAKUTEN%3Ashop%3Apen1$/);
  assert.deepEqual(recorded, [[1, 'product_reel_pick']]);
  const again = await resolveProductReelPick(env, { now, forDate: '2026-12-18', fetcher: async () => { throw new Error('should not call'); }, drops: async () => [] });
  assert.equal(again.record_key, 'RAKUTEN:shop:pen1');
  assert.equal(productReelDate(now, '2026-12-25'), '2026-12-17', '今日と明日以外は今日');
});

test('商品紹介リール: 指名が無い・見つからない日は値下がりの商品。それも無ければ出さない（30 分後に選び直す）', async () => {
  const db = fakeDb();
  const now = new Date('2026-12-17T10:00:00Z');
  const env = { PRODUCT_DB: db };
  const drop = { record_key: 'RAKUTEN:s:1', product_name: '加湿器 スチーム式', latest_price: 8800, max_price: 11000, drop_rate: 20, days: 5, focus: 1, image_url: 'https://x/a.jpg', marketplace: 'RAKUTEN_JP', history: HELD_11000 };
  const vest = { ...drop, record_key: 'RAKUTEN:s:2', product_name: '電熱ベスト 作業服', focus: 0, category_id: 'mens_fashion' };
  const gone = { ...drop, record_key: 'RAKUTEN:s:0', focus: 1, drop_rate: 40 };
  const yahoo = { ...drop, record_key: 'YAHOO:shop_item', focus: 1, drop_rate: 60 };
  const current = async (_env, key) => key === 'RAKUTEN:s:1'
    ? { status: 'OK', candidates: [{ offers: [{ price: 8600, marketplace: 'RAKUTEN_JP' }] }] }
    : { status: 'NOT_FOUND', candidates: [] };
  const pick = await resolveProductReelPick(env, { now, drops: async () => [vest, yahoo, gone, drop], current });
  assert.equal(pick.source, 'price_drop');
  assert.equal(pick.record_key, 'RAKUTEN:s:1', '販売終了・Yahoo! の店舗内コード・電熱ベストは飛ばす');
  assert.equal(pick.price, 8600, '今の価格は公式 API の値');
  assert.equal(pick.max_price, 11000);
  assert.deepEqual(pick.tried, ['RAKUTEN:s:0']);
  const none = await resolveProductReelPick({ PRODUCT_DB: fakeDb() }, { now, drops: async () => [] });
  assert.equal(none.source, 'none');
});

test('商品紹介リール: キャプションは PR｜で始まり、最安と断定しない・送料は確かめた時だけ「送料込み」・体験や効能を言わない', () => {
  const pick = { date: '2026-12-18', source: 'price_drop', product_name: '【最安値挑戦】【送料無料】加湿器 スチーム式 大容量 4L 上から給水', price: 8800, max_price: 11000, days: 5, marketplace: 'RAKUTEN_JP', marketplace_label: '楽天市場', product_path: '/product?key=RAKUTEN%3As%3A1', query: '加湿器 最安', record_key: 'RAKUTEN:s:1' };
  const caption = productReelCaption(pick);
  assert.match(caption, /^PR｜加湿器 スチーム式/);
  assert.doesNotMatch(caption, /最安/);
  assert.match(caption, /楽天市場で 8,800円（12\/18 HOSHILU 確認・送料は販売ページで確認）/);
  assert.match(caption, /この2週間のHOSHILUの記録の最高値 11,000円 より 2,200円 下がっています（5日分の記録）/);
  assert.match(caption, /@hoshilu\.app のプロフィールのリンクから/);
  assert.match(caption, /#価格比較 #値下がり #楽天市場/);
  const overlays = productReelOverlays(pick);
  assert.equal(overlays.length, 3);
  assert.match(overlays[0].sub, /8,800円/);
  assert.equal(shortProductName('【公式】★限定★ 生え際 ペン ブラウン'), '生え際 ペン ブラウン');
  // 前の晩に翌日の分を作った時は、価格を確かめた日を出す
  assert.match(productReelCaption({ ...pick, checked_on: '2026-12-17' }), /（12\/17 HOSHILU 確認・送料は販売ページで確認）/);
  // 12/20 仮想100人テスト: 送料 0 円と確かめた時だけ「送料込み」（商品ページの表記とそろえる）
  assert.match(productReelCaption({ ...pick, offers: [{ label: '楽天市場', price: 8800, shipping_included: true }] }), /（12\/18 HOSHILU 確認・送料込み）/);
  // 記録が 1 日しか無い指名は、値下がりを言わない
  assert.doesNotMatch(productReelCaption({ ...pick, source: 'owner_pick', max_price: 0, days: 0 }), /下がっています/);
});

test('商品紹介リール: 12:15 JST に予約。前後 30 分に既存の Instagram 行があれば 12:45。定時が遅れたら 15 分後、15:00 JST を過ぎたら出さない', () => {
  const early = new Date('2026-12-18T00:10:00Z');
  assert.equal(productReelSlot('2026-12-18', [], early).toISOString(), '2026-12-18T03:15:00.000Z');
  assert.equal(productReelSlot('2026-12-18', ['2026-12-18T03:00:00Z'], early).toISOString(), '2026-12-18T03:45:00.000Z');
  assert.equal(productReelSlot('2026-12-18', [], new Date('2026-12-18T04:00:00Z')).toISOString(), '2026-12-18T04:15:00.000Z');
  assert.equal(productReelSlot('2026-12-18', [], new Date('2026-12-18T06:30:00Z')), null);
});

test('商品紹介リール: 予約の行（REEL・APPROVED・utm 付き）と、指名の D1 への写しと posted_at', () => {
  const pick = { date: '2026-12-18', source: 'owner_pick', pick_ref: '生え際 ペン', record_key: 'RAKUTEN:shop:pen1', product_path: '/product?key=RAKUTEN%3Ashop%3Apen1' };
  const sql = productReelInsertSql({ pick, mediaUrl: 'https://hoshilu.app/social/reels/product/20261218.mp4', scheduledAt: new Date('2026-12-18T03:15:00Z'), caption: "PR｜it's", now: new Date('2026-12-17T10:00:00Z') });
  assert.match(sql, /INSERT OR IGNORE INTO social_post_queue/);
  assert.match(sql, /'hoshilu-product-reel-instagram-20261218','INSTAGRAM','hoshilu-product-reel'/);
  assert.match(sql, /'2026-12-18T03:15:00.000Z','APPROVED',1/);
  assert.match(sql, /'REEL','auto_product_reel:owner_pick','2026-12-18'/);
  assert.match(sql, /utm_source=instagram&utm_medium=reel&utm_campaign=hoshilu-product-reel&utm_content=20261218/);
  assert.match(sql, /PR｜it''s/, 'SQL の文字はエスケープする');
  assert.match(picksSyncSql([{ query: "a'b" }]), /'HOSHILU','product_picks','PICKS','\[\{"query":"a''b"\}\]'/);
  const marked = markPickPosted([{ query: '生え際 ペン', added: '2026-12-17' }, { query: '加湿器' }], pick);
  assert.deepEqual(marked[0], { query: '生え際 ペン', added: '2026-12-17', posted_at: '2026-12-18', record_key: 'RAKUTEN:shop:pen1' });
  assert.deepEqual(marked[1], { query: '加湿器' });
  // 指名のファイル: 最初の行は大隆さんがきっかけにした「生え際 ペン」
  const picks = JSON.parse(readFileSync(new URL('../ops/social/product-picks.json', import.meta.url), 'utf8'));
  assert.equal(picks[0].query, '生え際 ペン');
  assert.equal(picks[0].by, 'owner');
});

// 2026-12-17 動画の中身（受信箱 2026-12-17-cowork-auto-product-reels-video-spec.md が優先）
import { productFeatures } from '../src/product-reels.mjs';
import { productReelCaptionV2, productReelHtml, productReelScenes, SAFE_AREA, REEL_SECONDS } from '../scripts/product-reel-lib.mjs';

test('商品紹介リール（中身）: 指名は Yahoo! の JAN → 楽天の同じ JAN（既存の C-1 判定）で両方の価格をそろえる', async () => {
  const db = fakeDb();
  const now = new Date('2026-12-17T10:00:00Z');
  db.rows.set('HOSHILU|product_picks|PICKS', { payload_json: JSON.stringify([{ query: '生え際 ペン', by: 'owner' }]), expires_at: '2099-12-31T00:00:00Z' });
  const env = { PRODUCT_DB: db, RAKUTEN_APPLICATION_ID: 'a', RAKUTEN_ACCESS_KEY: 'k', YAHOO_SHOPPING_CLIENT_ID: 'y'.repeat(30) };
  const jan = '4573606170119';
  const fetcher = async (raw) => {
    const url = new URL(String(raw));
    if (/yahoo/u.test(url.hostname)) return Response.json({ hits: [{ name: '生え際 ペン ウォータープルーフ', price: 2180, url: 'https://store.shopping.yahoo.co.jp/s/p.html', janCode: jan, inStock: true, code: 's_p', image: { medium: 'https://item-shopping.c.yimg.jp/i/p.jpg' } }] });
    return Response.json({ Items: [{ itemName: `生え際 ペン JAN:${jan}`, itemCaption: `JANコード：${jan}`, itemCode: 'shop:pen1', itemPrice: 2480, itemUrl: 'https://item.rakuten.co.jp/shop/pen1/', mediumImageUrls: ['https://thumbnail.image.rakuten.co.jp/p.jpg'], availability: 1 }] });
  };
  const pick = await resolveProductReelPick(env, { now, forDate: '2026-12-18', fetcher, record: async () => {}, drops: async () => [] });
  assert.equal(pick.type, 'price_gap');
  assert.equal(pick.record_key, 'RAKUTEN:shop:pen1');
  assert.equal(pick.yahoo_record_key, `JAN:${jan}`);
  assert.deepEqual(pick.offers.map((offer) => [offer.label, offer.price]), [['Yahoo!ショッピング', 2180], ['楽天市場', 2480]]);
  assert.equal(pick.gap, 300);
  assert.deepEqual(pick.features, ['汗・水に強いタイプ']);
  assert.equal(pick.label, '生え際ペン');
});

test('商品紹介リール（中身）: 特徴は販売ページの言葉だけ（2 つまで）。効能は作らない', () => {
  assert.deepEqual(productFeatures('白髪隠し ペンタイプ 生え際 ウォータープルーフ 全3色'), ['汗・水に強いタイプ', '全3色']);
  assert.deepEqual(productFeatures('加湿器 大容量 4L 日本製'), ['日本製', '大容量']);
  assert.deepEqual(productFeatures('ふつうの商品'), []);
});

test('商品紹介リール（中身）: 12 秒の場面・1 行目に結論の PR キャプション・安全域の検査がある', () => {
  const pick = { date: '2026-12-18', checked_on: '2026-12-17', source: 'owner_pick', type: 'price_gap', query: '生え際 ペン', label: '生え際ペン', product_name: '【公式】生え際 ペン', features: ['汗・水に強いタイプ', '全3色'], offers: [{ label: 'Yahoo!ショッピング', price: 2180 }, { label: '楽天市場', price: 2480 }], gap: 300, price: 2480, marketplace_label: '楽天市場' };
  const scenes = productReelScenes({ ...pick, seen_on: 'instagram' });
  assert.equal(scenes.hook.kicker, 'SNSで見かける');
  assert.equal(scenes.hook.headline, '同じ商品で 300円差', '最初の 1 秒に値段の差（統括レビュー）');
  assert.equal(scenes.ctaPrice, 'Yahoo!ショッピング 2,180円');
  assert.equal(productReelScenes(pick).hook.kicker, '', '根拠（seen_on）が無い指名は「SNSで見かける」と言わない');
  assert.deepEqual(scenes.hook.question, ['楽天とYahoo!、', 'どっちが安い？']);
  assert.equal(scenes.verdict, '300円の差');
  assert.equal(scenes.checked, '12/17 確認・送料は販売ページで確認');
  const caption = productReelCaptionV2(pick);
  assert.match(caption.split('\n')[0], /^PR｜楽天とYahoo!で300円の差｜生え際ペン$/);
  assert.doesNotMatch(caption, /最安/);
  assert.ok((caption.match(/#/gu) || []).length <= 6);
  const html = productReelHtml({ pick, photo: 'data:image/png;base64,AA==', proof: 'data:image/png;base64,AA==' });
  assert.match(html, /window\.seek=/);
  assert.match(html, /window\.check=/);
  assert.match(html, new RegExp(`"top":${SAFE_AREA.top}`));
  assert.equal(REEL_SECONDS, 12, '統括 12/18: 12 秒');
  // 値下がりの型
  const drop = productReelScenes({ ...pick, source: 'price_drop', type: 'price_drop', offers: [{ label: '楽天市場', price: 8800 }], max_price: 11000, price: 8800 });
  assert.equal(drop.hook.kicker, '値下がり中の');
  assert.equal(drop.hook.headline, '2週間で 2,200円 下がった');
  assert.equal(drop.verdict, '2週間で 2,200円 下がった');
});

test('商品紹介リール: 値下がりで選んだ後に指名が足されたら、指名で選び直す（指名が優先）', async () => {
  const db = fakeDb();
  const now = new Date('2026-12-17T10:00:00Z');
  const env = { PRODUCT_DB: db, RAKUTEN_APPLICATION_ID: 'a', RAKUTEN_ACCESS_KEY: 'k' };
  const drop = { record_key: 'RAKUTEN:s:1', product_name: '加湿器', latest_price: 8800, max_price: 11000, drop_rate: 20, days: 5, focus: 1, image_url: 'https://x/a.jpg', marketplace: 'RAKUTEN_JP', history: HELD_11000 };
  const current = async () => ({ status: 'OK', candidates: [{ offers: [{ price: 8800, marketplace: 'RAKUTEN_JP' }] }] });
  const first = await resolveProductReelPick(env, { now, forDate: '2026-12-18', drops: async () => [drop], current });
  assert.equal(first.source, 'price_drop');
  db.rows.set('HOSHILU|product_picks|PICKS', { payload_json: JSON.stringify([{ query: '生え際 ペン', by: 'owner' }]), expires_at: '2099-12-31T00:00:00Z' });
  const fetcher = async () => Response.json({ Items: [{ itemName: '生え際 ペン', itemCode: 'shop:pen1', itemPrice: 1980, itemUrl: 'https://item.rakuten.co.jp/shop/pen1/', mediumImageUrls: ['https://thumbnail.image.rakuten.co.jp/p.jpg'], availability: 1 }] });
  const second = await resolveProductReelPick(env, { now, forDate: '2026-12-18', fetcher, record: async () => {}, drops: async () => [drop], current });
  assert.equal(second.source, 'owner_pick');
  assert.equal(second.record_key, 'RAKUTEN:shop:pen1');
  const third = await resolveProductReelPick(env, { now, forDate: '2026-12-18', fetcher: async () => { throw new Error('no call'); }, drops: async () => [], current });
  assert.equal(third.record_key, 'RAKUTEN:shop:pen1', '指名で選んだ後は選び直さない');
});

// 2026-12-17 受信箱 2026-12-17-cowork-product-reels-threads.md
import { productKeyFromShortId, productShortId, productShortRedirect } from '../src/product-reels.mjs';
import { AMAZON_CAPTION_LINE, productReelThreadsCaption, productReelThreadsInsertSql, productReelThreadsLink, THREADS_DISCLOSURE } from '../scripts/product-reel-lib.mjs';

test('Threads: 商品ページへ直行する ASCII だけの /p/<id>（日本語・% を入れない）。開くと /product?key=… へ 302', () => {
  const key = 'RAKUTEN:at-life:12337186';
  const id = productShortId(key);
  assert.match(id, /^[A-Za-z0-9_-]+$/);
  assert.equal(productKeyFromShortId(id), key);
  assert.equal(productShortId('RAKUTEN:<script>'), '');
  assert.equal(productKeyFromShortId('%E3%81%82'), '');
  const response = productShortRedirect(`https://hoshilu.app/p/${id}?utm_source=threads&utm_medium=social&utm_campaign=hoshilu-product-reel&utm_content=20261218&qa=1&x=1`);
  assert.equal(response.status, 302);
  const to = new URL(response.headers.get('location'));
  assert.equal(to.pathname, '/product');
  assert.equal(to.searchParams.get('key'), key);
  assert.equal(to.searchParams.get('utm_source'), 'threads');
  assert.equal(to.searchParams.get('qa'), '1');
  assert.equal(to.searchParams.get('x'), null);
  assert.equal(new URL(productShortRedirect('https://hoshilu.app/p/!!').headers.get('location')).pathname, '/', '知らない id はトップへ');
  assert.match(readFileSync(new URL('../src/index.mjs', import.meta.url), 'utf8'), /url\.pathname\.startsWith\('\/p\/'\)\) return productShortRedirect\(request\.url\)/);
});

test('Threads: 同じ動画を 15 分後に。1 行目に結論、PR、確認日・送料、文末にアフィリエイトの一文。リンクは ASCII だけ', () => {
  const pick = { date: '2026-12-18', checked_on: '2026-12-17', source: 'owner_pick', type: 'price_gap', query: '生え際 ペン', label: '生え際ペン', product_name: 'x', offers: [{ label: '楽天市場', price: 796 }, { label: 'Yahoo!ショッピング', price: 1050 }], gap: 254, price: 796, record_key: 'RAKUTEN:at-life:12337186', product_path: '/product?key=RAKUTEN%3Aat-life%3A12337186' };
  const caption = productReelThreadsCaption(pick);
  assert.equal(caption.split('\n')[0], '楽天市場とYahoo!ショッピングで254円差｜生え際ペン');
  assert.match(caption, /PR｜楽天市場 796円／Yahoo!ショッピング 1,050円（12\/17 確認・送料は販売ページで確認）/);
  assert.ok(caption.endsWith(THREADS_DISCLOSURE));
  assert.doesNotMatch(caption, /最安/);
  const link = productReelThreadsLink(pick);
  assert.match(link, /^https:\/\/hoshilu\.app\/p\/[A-Za-z0-9_-]+\?utm_source=threads&utm_medium=social&utm_campaign=hoshilu-product-reel&utm_content=20261218$/);
  assert.ok([caption, link].join('\n').length <= 500);
  const sql = productReelThreadsInsertSql({ pick, mediaUrl: 'https://hoshilu.app/social/reels/product/20261218.mp4', scheduledAt: new Date('2026-12-18T03:30:00Z'), now: new Date('2026-12-17T10:00:00Z') });
  assert.match(sql, /'hoshilu-product-reel-threads-20261218','THREADS','hoshilu-product-reel'/);
  assert.match(sql, /'2026-12-18T03:30:00.000Z','APPROVED',1/);
  assert.match(sql, /'REEL','auto_product_reel:owner_pick','2026-12-18',0,'hoshilu-product-reel-instagram-20261218'/);
});

// 2026-12-17 統括レビュー・video-spec「頻度と安全装置」・ai-actress（許可の分離）
import { recheckProductReelPrices, largePhotoUrl, assertProductReelCurrent } from '../src/product-reels.mjs';
import { reviewState, productReelInsertSql as insertV2 } from '../scripts/product-reel-lib.mjs';

test('商品紹介リール: 写真は大きいサイズ（楽天の _ex=600x600）', () => {
  assert.equal(largePhotoUrl('https://thumbnail.image.rakuten.co.jp/@0_mall/a/cabinet/x.jpg?_ex=128x128'), 'https://thumbnail.image.rakuten.co.jp/@0_mall/a/cabinet/x.jpg?_ex=600x600');
  assert.equal(largePhotoUrl('https://thumbnail.image.rakuten.co.jp/@0_mall/a/cabinet/x.jpg'), 'https://thumbnail.image.rakuten.co.jp/@0_mall/a/cabinet/x.jpg?_ex=600x600');
  assert.equal(largePhotoUrl('http://x/a.jpg'), '');
});

test('商品紹介リール: 最初の 3 本は統括の合格があるものだけ予約。4 本目からは確認なし', () => {
  assert.equal(reviewState({ queuedCount: 0, required: 3, approvals: [], pickDate: '2026-12-18' }).ok, false);
  assert.equal(reviewState({ queuedCount: 0, required: 3, approvals: [{ date: '2026-12-18', ok: true, by: 'cowork' }], pickDate: '2026-12-18' }).ok, true);
  assert.equal(reviewState({ queuedCount: 2, required: 3, approvals: [{ date: '2026-12-18', ok: false }], pickDate: '2026-12-18' }).ok, false);
  assert.equal(reviewState({ queuedCount: 3, required: 3, approvals: [], pickDate: '2026-12-21' }).ok, true);
  const sql = insertV2({ pick: { date: '2026-12-18', source: 'owner_pick', product_path: '/product?key=RAKUTEN%3Aa%3A1' }, mediaUrl: 'https://hoshilu.app/social/reels/product/20261218.mp4', scheduledAt: new Date('2026-12-19T03:15:00Z'), caption: 'PR｜x', slotDate: '2026-12-19' });
  assert.match(sql, /'hoshilu-product-reel-instagram-20261219'/, '出す日の post_id');
  assert.match(sql, /'product-reel-pick:2026-12-18','REEL'/, '選んだ日は creative_asset_id に残す');
});

test('商品紹介リール: 投稿の直前に価格を取り直し、1 円でも違う・在庫切れ・別の販売ページなら出さない', async () => {
  const pick = { record_key: 'RAKUTEN:shop:pen1', yahoo_record_key: 'JAN:4573606170119', yahoo_url: 'https://store.shopping.yahoo.co.jp/s/p.html', offers: [{ marketplace: 'RAKUTEN_JP', price: 796 }, { marketplace: 'YAHOO_JP', price: 1050 }] };
  const current = (price, stock = 'IN_STOCK') => async () => ({ status: 'OK', candidates: [{ offers: [{ price, stock_status: stock }] }] });
  const yahoo = (price, url = pick.yahoo_url) => async () => [{ offers: [{ price, product_url: url, stock_status: 'IN_STOCK' }] }];
  assert.deepEqual(await recheckProductReelPrices({}, pick, { current: current(796), yahooSearch: yahoo(1050) }), { ok: true });
  assert.equal((await recheckProductReelPrices({}, pick, { current: current(797), yahooSearch: yahoo(1050) })).reason, 'RAKUTEN_PRICE_796_TO_797');
  assert.equal((await recheckProductReelPrices({}, pick, { current: current(796, 'OUT_OF_STOCK'), yahooSearch: yahoo(1050) })).reason, 'RAKUTEN_OUT_OF_STOCK');
  assert.equal((await recheckProductReelPrices({}, pick, { current: current(796), yahooSearch: yahoo(1050, 'https://other') })).reason, 'YAHOO_LISTING_NOT_FOUND');
  assert.equal((await recheckProductReelPrices({}, pick, { current: async () => ({ status: 'NOT_FOUND', candidates: [] }), yahooSearch: yahoo(1050) })).reason, 'RAKUTEN_NOT_FOUND');
  // 公開の時の止め方: 理由つきで REVIEW_REQUIRED（social-publisher の既存の処理）
  const source = readFileSync(new URL('../src/social-publisher.mjs', import.meta.url), 'utf8');
  assert.match(source, /await assertProductReelCurrent\(env, row, \{ fetcher: fetchImpl \}\);\s*const externalId = await publishSocialPost/);
  assert.match(source, /message\.startsWith\('PRODUCT_REEL_RECHECK_FAILED:'\)/);
  // Threads は Instagram が止まっていたら出さない
  const db = { prepare: () => ({ bind: () => ({ first: async () => ({ status: 'REVIEW_REQUIRED' }) }) }) };
  await assert.rejects(assertProductReelCurrent({ PRODUCT_DB: db }, { campaign_id: 'hoshilu-product-reel', platform: 'THREADS', crosspost_group_id: 'hoshilu-product-reel-instagram-20261218', creative_asset_id: 'product-reel-pick:2026-12-18' }), /PRODUCT_REEL_RECHECK_FAILED:INSTAGRAM_REVIEW_REQUIRED/);
  await assertProductReelCurrent({}, { campaign_id: 'other' });
});

test('許可の分離: 火・金の楽しいリールは fun_reels_enabled が true の時だけ（kill_switch を戻しても動かない）。商品紹介リールの AI 女優は別の設定', () => {
  const themes = JSON.parse(readFileSync(new URL('../ops/runway/auto/themes.json', import.meta.url), 'utf8'));
  assert.equal(themes.fun_reels_enabled, false);
  const script = readFileSync(new URL('../scripts/auto-runway-reel.mjs', import.meta.url), 'utf8');
  assert.ok(script.indexOf("themes.fun_reels_enabled !== true") > 0 && script.indexOf("themes.fun_reels_enabled !== true") < script.indexOf('runwayGenerationPaused(d1(RUNWAY_POLICY_SQL))'));
  const settings = JSON.parse(readFileSync(new URL('../ops/social/product-reel-settings.json', import.meta.url), 'utf8'));
  assert.equal(settings.first_reviews_required, 3);
  assert.deepEqual(settings.ai_actress.weekdays, ['mon', 'wed', 'fri']);
  // 2027-01-01 大隆さん「月・水・金で続ける」: 12 月の 9 本＋1 月の最大 26 本
  assert.equal(settings.ai_actress.max_jobs, 35);
  // BGM（大隆さん 12/17）: 女優が話す間も 0.3、その後 0.7
  const reelScript = readFileSync(new URL('../scripts/product-reel.mjs', import.meta.url), 'utf8');
  // 統括 12/17: 声も BGM も -14 LUFS にそろえ、声の間の BGM は約 10 dB 下・その後はそのまま
  assert.match(reelScript, /const LOUDNORM = 'loudnorm=I=-14:TP=-1\.5:LRA=11,aresample=44100';/);
  assert.match(reelScript, /const BGM_UNDER_VOICE = 0\.32;/);
  assert.match(reelScript, /const BGM_FULL = 1\.0;/);
  assert.match(reelScript, /alimiter=limit=0\.89\[aout\]/);
});

// 2026-12-17 受信箱 …-product-reels-ai-actress.md・…-today.md
import { actressDay, actressLine, ACTRESS_FORBIDDEN, actressTheme } from '../scripts/product-reel-actress.mjs';
import { productReelStoryInsertSql, productReelHtml as htmlV3 } from '../scripts/product-reel-lib.mjs';

test('AI 女優: 月・水・金と追加の日（今夜の 12/17 木）だけ。試しの期間の外・許可が無い時は作らない', () => {
  const settings = JSON.parse(readFileSync(new URL('../ops/social/product-reel-settings.json', import.meta.url), 'utf8'));
  assert.equal(actressDay(settings, '2026-12-17').ok, true, '12/17 木は今夜の 1 本目として足す');
  assert.equal(actressDay(settings, '2026-12-18').ok, true, '金');
  assert.equal(actressDay(settings, '2026-12-19').ok, false, '土は 0 円版');
  assert.equal(actressDay(settings, '2027-01-04').ok, true, '1 月も月・水・金（2027-01-01 大隆さん）');
  assert.equal(actressDay(settings, '2027-02-01').ok, false, '試しの期間の外（1 月末まで）');
  assert.equal(actressDay({ ai_actress: { ...settings.ai_actress, enabled: false } }, '2026-12-18').ok, false);
});

test('AI 女優: セリフに数字・商品名・ブランド名・サービス名・体験や効能・推奨を入れない。商品は持たせない', () => {
  const themes = JSON.parse(readFileSync(new URL('../ops/runway/auto/themes.json', import.meta.url), 'utf8'));
  for (const pick of [
    { offers: [{ price: 796 }, { price: 1050 }], seen_on: 'instagram', label: '生え際ペン', product_name: '東京企画 白髪かくし' },
    { offers: [{ price: 796 }, { price: 1050 }] }, { offers: [{ price: 8800 }], type: 'price_drop' }, { offers: [{ price: 796 }] }
  ]) {
    const line = actressLine(pick);
    assert.doesNotMatch(line, /\d|円|生え際|白髪|東京企画|ホシル|HOSHILU|楽天|ヤフー|Yahoo/u, line);
    for (const word of ACTRESS_FORBIDDEN) assert.ok(!line.includes(word), `${word} in ${line}`);
  }
  const theme = actressTheme({ offers: [{ price: 1 }, { price: 2 }] });
  assert.ok(theme.caption.includes('AI生成'));
  assert.match(themes.concept_rules, /小道具は一切なし/);
  assert.match(themes.concept_rules, /固有名詞・ブランド名・サービス名・数字は発話しない/);
});

test('AI 女優版の画面: 最初の 6.5 秒は透明の背景に字幕と本物の写真（AI 表示つき）。ストーリーズは 30 分後に同じ動画', () => {
  const pick = { date: '2026-12-17', source: 'owner_pick', seen_on: 'instagram', label: '生え際ペン', offers: [{ label: '楽天市場', price: 796 }, { label: 'Yahoo!ショッピング', price: 1150 }], gap: 354 };
  const html = htmlV3({ pick, photo: 'data:image/png;base64,AA==', proof: 'data:image/png;base64,AA==', actress: true });
  assert.match(html, /background:transparent/);
  assert.match(html, /id="sa"/);
  assert.match(html, /この動画はAI生成・AI加工映像です/);
  assert.match(html, /同じ商品で 354円差/);
  const sql = productReelStoryInsertSql({ pick, mediaUrl: 'https://hoshilu.app/social/reels/product/20261217.mp4', scheduledAt: new Date('2026-12-17T13:30:00Z'), slotDate: '2026-12-17' });
  assert.match(sql, /'hoshilu-product-reel-story-20261217','INSTAGRAM','hoshilu-product-reel','product-reel-story-20261217'/);
  assert.match(sql, /'STORY'/);
  assert.match(sql, /'hoshilu-product-reel-instagram-20261217',''\);$/);
});

// 2026-12-17: Threads の行だけ形式の値（'VIDEO'）が表の決まりに合わず入らなかった。本物の表の定義（migrations）で 3 行とも入ることを確かめる
test('product reel: IG, Threads and Story rows all satisfy the real social_post_queue schema', async () => {
  const { DatabaseSync } = await import('node:sqlite');
  const { readdirSync, readFileSync: readSql } = await import('node:fs');
  const lib = await import('../scripts/product-reel-lib.mjs');
  const db = new DatabaseSync(':memory:');
  for (const file of readdirSync(new URL('../migrations/', import.meta.url)).filter((name) => name.endsWith('.sql')).sort()) {
    db.exec(readSql(new URL(`../migrations/${file}`, import.meta.url), 'utf8'));
  }
  const pick = { date: '2026-12-17', source: 'owner_pick', type: 'where_to_buy', record_key: 'RAKUTEN:d-start:10008843', product_name: '生え際ペン', price: 1020,
    offers: [{ marketplace: 'RAKUTEN_JP', label: '楽天市場', price: 1020 }], marketplace_label: '楽天市場', product_path: '/product?key=RAKUTEN%3Ad-start%3A10008843', features: [], checked_on: '2026-12-17' };
  const mediaUrl = 'https://hoshilu.app/social/reels/product/20261217.mp4';
  const slot = new Date('2026-12-17T13:00:00Z');
  db.exec([
    lib.productReelInsertSql({ pick, mediaUrl, scheduledAt: slot, caption: 'PR｜test', now: slot, slotDate: '2026-12-17', aiGenerated: true }),
    lib.productReelThreadsInsertSql({ pick, mediaUrl, scheduledAt: new Date(slot.getTime() + 15 * 60e3), now: slot, slotDate: '2026-12-17', aiGenerated: true }),
    lib.productReelStoryInsertSql({ pick, mediaUrl, scheduledAt: new Date(slot.getTime() + 30 * 60e3), now: slot, slotDate: '2026-12-17' })
  ].join('\n').replaceAll('INSERT OR IGNORE', 'INSERT'));
  const rows = db.prepare("SELECT post_id,platform,content_format FROM social_post_queue WHERE campaign_id='hoshilu-product-reel' ORDER BY scheduled_at").all();
  assert.deepEqual(rows.map((row) => [row.platform, row.content_format]), [['INSTAGRAM', 'REEL'], ['THREADS', 'REEL'], ['INSTAGRAM', 'STORY']]);
});

// 2026-12-17 夜: 22:00 の公開直前の値段確認で楽天 API が一時的に失敗し、3 本とも人の確認待ちで止まった。一時的な失敗だけはやり直す
test('product reel recheck: only a temporary Rakuten API failure is retried, price changes still stop the post', async () => {
  const { isRetryableProductReelRecheck } = await import('../src/social-publisher.mjs');
  assert.equal(isRetryableProductReelRecheck('PRODUCT_REEL_RECHECK_FAILED:RAKUTEN_API_FAILURE'), true);
  assert.equal(isRetryableProductReelRecheck('PRODUCT_REEL_RECHECK_FAILED:RAKUTEN_UNAVAILABLE'), true);
  for (const reason of ['RAKUTEN_PRICE_1020_TO_1100', 'RAKUTEN_OUT_OF_STOCK', 'RAKUTEN_NOT_FOUND', 'YAHOO_LISTING_NOT_FOUND', 'INSTAGRAM_REVIEW_REQUIRED', 'PICK_MISSING']) {
    assert.equal(isRetryableProductReelRecheck(`PRODUCT_REEL_RECHECK_FAILED:${reason}`), false, reason);
  }
  const source = (await import('node:fs')).readFileSync(new URL('../src/social-publisher.mjs', import.meta.url), 'utf8');
  assert.match(source, /isRetryableProductReelRecheck\(message\) && attempts < SOCIAL_PUBLISH_MAX_ATTEMPTS/);
  assert.match(source, /\(isTransientSocialPublishError\(message\) \|\| recheckRetryable\) && attempts < SOCIAL_PUBLISH_MAX_ATTEMPTS/);
});

// 2026-12-17 夜: 公開直前の確認が楽天の一時的な失敗で止まった。数秒あけて 2 回まで取り直し、それでも駄目なら HTTP 状態を理由に残す
test('product reel recheck: a temporary Rakuten failure is retried, and the HTTP status is kept in the reason', async () => {
  const { recheckProductReelPrices: recheck } = await import('../src/product-reels.mjs');
  const { isRetryableProductReelRecheck } = await import('../src/social-publisher.mjs');
  const pick = { record_key: 'RAKUTEN:d-start:10008843', offers: [{ marketplace: 'RAKUTEN_JP', price: 1020 }] };
  const waits = [];
  const wait = async (ms) => { waits.push(ms); };
  let calls = 0;
  const flaky = async (env, key, fetcher) => {
    calls += 1;
    await fetcher('https://openapi.rakuten.co.jp/x');
    return calls < 3 ? { status: 'API_FAILURE', candidates: [] } : { status: 'OK', candidates: [{ offers: [{ price: 1020, stock_status: 'IN_STOCK' }] }] };
  };
  const fetcher429 = async () => ({ ok: false, status: 429 });
  assert.deepEqual(await recheck({}, pick, { current: flaky, fetcher: fetcher429, wait }), { ok: true });
  assert.equal(calls, 3);
  assert.deepEqual(waits, [2000, 4000]);
  const always = async (env, key, fetcher) => { await fetcher('https://openapi.rakuten.co.jp/x'); return { status: 'API_FAILURE', candidates: [] }; };
  const failed = await recheck({}, pick, { current: always, fetcher: fetcher429, wait });
  assert.equal(failed.reason, 'RAKUTEN_API_FAILURE_429');
  assert.equal(isRetryableProductReelRecheck(`PRODUCT_REEL_RECHECK_FAILED:${failed.reason}`), true);
  // 値段の違いはやり直さずすぐ止める
  let priceCalls = 0;
  const changed = async () => { priceCalls += 1; return { status: 'OK', candidates: [{ offers: [{ price: 1100, stock_status: 'IN_STOCK' }] }] }; };
  assert.equal((await recheck({}, pick, { current: changed, wait })).reason, 'RAKUTEN_PRICE_1020_TO_1100');
  assert.equal(priceCalls, 1);
});

// 統括 12/17（1 本目）の直し: 「SNSで見かける」・7 秒の真ん中に写真・「値段を毎日記録」・AI 表記は黒帯の上・値下がりでない時に #値下がり を付けない
test('product reel review-1 fixes: wording, photo in the price scene, readable AI label, no #値下がり unless it dropped', async () => {
  const lib = await import('../scripts/product-reel-lib.mjs');
  const pick = { date: '2026-12-18', source: 'owner_pick', type: 'where_to_buy', seen_on: 'instagram', query: '生え際 ペン', product_name: '生え際ペン 2本セット', label: '生え際ペン', price: 1020,
    offers: [{ marketplace: 'RAKUTEN_JP', label: '楽天市場', price: 1020 }], checked_on: '2026-12-18' };
  const scenes = lib.productReelScenes(pick);
  assert.equal(scenes.hook.kicker, 'SNSで見かける');
  assert.equal(scenes.verdict, '値段を毎日記録');
  const caption = lib.productReelCaptionV2(pick);
  assert.doesNotMatch(caption, /#値下がり/u);
  const html = lib.productReelHtml({ pick, photo: 'data:image/png;base64,AA', proof: 'data:image/png;base64,AA', actress: true });
  assert.match(html, /id="p3"/u, '値段が 1 つの時は真ん中に写真');
  assert.match(html, /background:rgba\(0,0,0,\.6\)[^>]*>この動画はAI生成・AI加工映像です/u);
  assert.doesNotMatch(lib.productReelHtml({ pick: { ...pick, offers: [...pick.offers, { marketplace: 'YAHOO_JP', label: 'Yahoo!ショッピング', price: 1100 }] }, photo: 'x', proof: 'x' }), /id="p3"/u);
  assert.match(lib.productReelCaptionV2({ ...pick, type: 'price_drop', max_price: 1200 }), /#値下がり/u);
});

// 大隆さん 12/18「AI女優の言葉や行動は毎回同じはやめてね」
test('AI 女優: セリフ・行動・服は日によって変わり、直近の回と同じものを避ける。どの言い方も禁止の言葉なし', async () => {
  const lib = await import('../scripts/product-reel-actress.mjs');
  for (const lines of Object.values(lib.ACTRESS_LINES)) {
    assert.ok(lines.length >= 4);
    for (const line of lines) {
      assert.doesNotMatch(line, /\d|円|ホシル|HOSHILU|楽天|ヤフー|Yahoo/u, line);
      for (const word of lib.ACTRESS_FORBIDDEN) assert.ok(!line.includes(word), `${word} in ${line}`);
      assert.ok([...line].length <= 36, `6.5 秒で言い切れる長さ: ${line}`);
    }
  }
  for (const action of lib.ACTRESS_ACTIONS) assert.doesNotMatch(action, /持って|持ち|スマホ|画面|看板|文字/u, action);
  const pick = { offers: [{ price: 1020 }], seen_on: 'instagram' };
  // 1 週間の月・水・金（6 回）で、続けて同じセリフ・行動・服にならない
  const recent = { lines: [], actions: [], outfits: [] };
  const days = ['2026-12-18', '2026-12-21', '2026-12-23', '2026-12-25', '2026-12-28', '2026-12-30'];
  const seen = [];
  for (const date of days) {
    const theme = lib.actressTheme(pick, { date, recent });
    assert.ok(!recent.lines.slice(0, 3).includes(theme.spoken_line), `${date} のセリフが直近と同じ`);
    assert.ok(!recent.actions.slice(0, 5).includes(theme.actions[0]), `${date} の行動が直近と同じ`);
    assert.ok(!recent.outfits.slice(0, 5).includes(theme.outfit), `${date} の服が直近と同じ`);
    assert.notEqual(theme.actions[0], theme.actions[1], '作り直しは別の行動');
    assert.match(theme.scenes[0], /両手に何も持たず/u);
    seen.push(theme.spoken_line);
    recent.lines.unshift(theme.spoken_line); recent.actions.unshift(theme.actions[0]); recent.outfits.unshift(theme.outfit);
  }
  assert.ok(new Set(seen).size >= 4, '6 回で 4 種類以上のセリフ');
  // 同じ日に作り直しても同じ選び（記録と生成がずれない）
  assert.deepEqual(lib.actressTheme(pick, { date: '2026-12-18' }), lib.actressTheme(pick, { date: '2026-12-18' }));
});

// 統括メモ 12/18: 取り消し行だけの日は止めず -r2 で入れる。動いている行（APPROVED/PUBLISHING/PUBLISHED）がある日は入れない
test('product reel slot: cancelled rows only → new post_id (-r2), active row → skip', async () => {
  const lib = await import('../scripts/product-reel-lib.mjs');
  const base = 'hoshilu-product-reel-instagram-20261218';
  assert.deepEqual(lib.productReelSlotRevision([], '2026-12-18'), { active: false, rev: '' });
  assert.deepEqual(lib.productReelSlotRevision([{ post_id: base, status: 'CANCELLED' }], '2026-12-18'), { active: false, rev: 'r2' });
  assert.deepEqual(lib.productReelSlotRevision([{ post_id: base, status: 'CANCELLED' }, { post_id: `${base}-r2`, status: 'REVIEW_REQUIRED' }], '2026-12-18'), { active: false, rev: 'r3' });
  for (const status of ['APPROVED', 'PUBLISHING', 'PUBLISHED']) {
    assert.equal(lib.productReelSlotRevision([{ post_id: base, status: 'CANCELLED' }, { post_id: `${base}-r2`, status }], '2026-12-18').active, true, status);
  }
  // 別の日の行・似た名前の行は数えない
  assert.deepEqual(lib.productReelSlotRevision([{ post_id: 'hoshilu-product-reel-instagram-20261217', status: 'PUBLISHED' }, { post_id: `${base}-x`, status: 'APPROVED' }], '2026-12-18'), { active: false, rev: '' });
  // 3 行とも同じ版の post_id、Threads・ストーリーズの crosspost は同じ版の Instagram を指す
  const pick = { date: '2026-12-18', source: 'owner_pick', product_path: '/product?key=RAKUTEN%3Aa%3A1', record_key: 'RAKUTEN:a:1', name: 'x', price: 1000, offers: [{ mall: 'RAKUTEN', price: 1000 }] };
  const at = new Date('2026-12-19T03:15:00Z');
  const ig = lib.productReelInsertSql({ pick, mediaUrl: 'https://hoshilu.app/m.mp4', scheduledAt: at, caption: 'PR｜x', slotDate: '2026-12-18', rev: 'r2' });
  const story = lib.productReelStoryInsertSql({ pick, mediaUrl: 'https://hoshilu.app/m.mp4', scheduledAt: at, slotDate: '2026-12-18', rev: 'r2' });
  assert.match(ig, /'hoshilu-product-reel-instagram-20261218-r2','INSTAGRAM'/u);
  assert.match(story, /'hoshilu-product-reel-story-20261218-r2','INSTAGRAM'/u);
  assert.match(story, /'hoshilu-product-reel-instagram-20261218-r2',''\);$/u);
  assert.equal(lib.productReelThreadsPostId('2026-12-18', 'r2'), 'hoshilu-product-reel-threads-20261218-r2');
  // 版なしは今までと同じ id
  assert.equal(lib.productReelPostId('2026-12-18'), base);
});

// 2026-12-18: 販売ページの商品名の「おすすめ」で自動検査が止まった（コイズミ セラミックヒーター）
test('product reel: seller claim words in the product name and features are not shown', async () => {
  const lib = await import('../scripts/product-reel-lib.mjs');
  const pick = { date: '2026-12-18', source: 'owner_pick', type: 'price_gap', label: 'セラミックヒーター', query: 'セラミックヒーター 人感センサー',
    product_name: '【在庫処分】 コイズミ セラミックヒーター スリム おしゃれ おすすめ 正規品 効果抜群 人感センサー',
    features: ['おすすめの人感センサー', '人感センサー付き'],
    offers: [{ marketplace: 'RAKUTEN_JP', label: '楽天市場', price: 7980 }, { marketplace: 'YAHOO_JP', label: 'Yahoo!ショッピング', price: 7998 }], gap: 18 };
  const text = `${lib.productReelCaptionV2(pick)} ${JSON.stringify(lib.productReelScenes(pick))}`;
  assert.doesNotMatch(text, /おすすめ|効果/u);
  assert.match(text, /コイズミ セラミックヒーター/u);
  assert.deepEqual(lib.productReelScenes(pick).features, ['人感センサー付き']);
});

// 12/18: 作ってある AI 女優の回を使い直す時は、その回のセリフで検査する（セリフの選び方を変えた後でも検査がずれない）
test('AI 女優: 作ってある回のセリフを user_concept から取り出す', async () => {
  const { spokenLineFromConcept } = await import('../scripts/product-reel-actress.mjs');
  const { buildUserConcept } = await import('../scripts/auto-runway-reel-lib.mjs');
  const line = '同じ商品なのに、お店によって値段がちがうの、知ってた？';
  const concept = buildUserConcept({ concept_rules: '小道具は一切なし。' }, { scenes: ['明るい部屋で話す。'], spoken_line: line });
  assert.equal(spokenLineFromConcept(concept), line);
  assert.equal(spokenLineFromConcept(''), '');
});

// 統括 12/18（受信箱 2026-12-18-cowork-product-reels-grow.md）: 冒頭 1 秒・12 秒・保存/コメントの一言・夜 21:45 の枠
test('grow: 12 秒の並び・冒頭は見出しと 0.5 秒後の写真・最後に保存の一言・キャプション 2 行目に質問', async () => {
  const lib = await import('../scripts/product-reel-lib.mjs');
  assert.equal(lib.REEL_SECONDS, 12);
  assert.equal(lib.ACTRESS_HOOK_SECONDS, 5.5);
  assert.equal(lib.REEL_CTA_FROM, 9);
  const pick = { date: '2026-12-18', source: 'owner_pick', type: 'price_gap', label: 'セラミックヒーター', query: 'セラミックヒーター 人感センサー', product_name: 'コイズミ セラミックヒーター',
    offers: [{ marketplace: 'RAKUTEN_JP', label: '楽天市場', price: 7980 }, { marketplace: 'YAHOO_JP', label: 'Yahoo!ショッピング', price: 7998 }], gap: 18 };
  const html = lib.productReelHtml({ pick, photo: 'data:image/png;base64,AA', proof: 'data:image/png;base64,AA', actress: true, chart: false });
  assert.match(html, /id="sc"/u, '最後の 3 秒は女優の CTA');
  assert.match(html, /保存して、あとで値段を比べてね/u);
  assert.match(html, /\(t-0\.5\)\/\.45/u, '写真は 0.5 秒後に下から');
  assert.match(html, /"chart":false/u, 'グラフが無い商品は証拠の画面を省く');
  const caption = lib.productReelCaptionV2(pick).split('\n');
  assert.match(caption[0], /^PR｜/u);
  assert.equal(caption[1], 'あなたは楽天派？Yahoo!派？');
  assert.ok(caption.includes('保存して、あとで値段を比べてね。'));
  assert.equal(lib.productReelQuestion({ query: 'リップ', offers: [{}] }), 'これ、気になってた人いる？');
  assert.equal(lib.productReelCategory({ query: '加湿器' }), 'appliance');
  for (const line of caption) assert.doesNotMatch(line, /使ってみた|効果|効いた|おすすめ|最安/u, line);
});

test('grow: 女優のセリフは商品の種類ごと・5.5 秒で言い切れる長さ・禁止の言葉なし・「冬」は冬だけ。夜の枠は交互', async () => {
  const lib = await import('../scripts/product-reel-actress.mjs');
  for (const query of ['生え際 ペン', '加湿器', 'ワイドパンツ', 'チョコ', 'なにか']) {
    for (const type of ['price_gap', 'price_drop', 'where_to_buy']) {
      const pick = { query, type, offers: type === 'price_gap' ? [{}, {}] : [{}], seen_on: query === '生え際 ペン' ? 'instagram' : '' };
      for (const line of lib.actressLineOptions(pick, '2026-12-18')) {
        assert.ok([...line].length <= 28, `5.5 秒で言い切れる長さ: ${line}`);
        assert.doesNotMatch(line, /\d|円|ホシル|HOSHILU|楽天|ヤフー|Yahoo/u, line);
        for (const word of lib.ACTRESS_FORBIDDEN) assert.ok(!line.includes(word), `${word} in ${line}`);
      }
    }
  }
  assert.ok(lib.actressLineOptions({ query: '加湿器' }, '2026-12-18').some((line) => line.startsWith('冬、')));
  assert.ok(!lib.actressLineOptions({ query: '加湿器' }, '2027-06-18').some((line) => line.startsWith('冬、')));
  const theme = lib.actressTheme({ query: '加湿器', offers: [{}, {}] }, { date: '2026-12-21' });
  assert.match(theme.scenes[0], /^最初の1秒は驚いた顔のアップ/u);
  assert.match(theme.scenes[0], /セリフは最初の5秒で言い終え/u);
  const settings = JSON.parse(readFileSync(new URL('../ops/social/product-reel-settings.json', import.meta.url), 'utf8'));
  const nights = ['2026-12-21', '2026-12-23', '2026-12-25', '2026-12-28', '2026-12-30'].map((date) => lib.nightSlotDay(settings, date));
  assert.deepEqual(nights, [true, false, true, false, true], '月・水・金で交互（2 週間で半分ずつ）');
  assert.equal(lib.nightSlotDay(settings, '2026-12-19'), false, '0 円版の日（土）は昼のまま');
  assert.equal(lib.nightSlotDay({ ai_actress: { ...settings.ai_actress, night_slot: false } }, '2026-12-21'), false);
  const reelScript = readFileSync(new URL('../scripts/product-reel.mjs', import.meta.url), 'utf8');
  assert.match(reelScript, /nightSlotDay\(settings, date\) \? `\$\{date\}T12:45:00Z`/u, '夜は 21:45 JST（12:45Z）');
});

// 12/18 作り直し: 女優の声が 5.5 秒の切れ目まで続いていた（言葉の途中で切れる）→ 話し終わり＋0.3 秒で切る（4.5〜6.5 秒）
test('grow: AI 女優の部分は話し終わりで切る', async () => {
  const { actressHookSeconds } = await import('../scripts/product-reel-actress.mjs');
  assert.equal(actressHookSeconds(0), 5.5, '聞き取れない時は 5.5 秒');
  assert.equal(actressHookSeconds(5.9), 6.2);
  assert.equal(actressHookSeconds(3), 4.5, '短くても 4.5 秒');
  assert.equal(actressHookSeconds(7.6), 6.5, '長くても 6.5 秒（価格の比べを残す）');
  const reelScript = readFileSync(new URL('../scripts/product-reel.mjs', import.meta.url), 'utf8');
  assert.match(reelScript, /const HOOK = actressCut \? actressHookSeconds\(actressCut\.speech_end\)/u);
  const actress = readFileSync(new URL('../scripts/product-reel-actress.mjs', import.meta.url), 'utf8');
  assert.match(actress, /"end": end, "segment_end": max\(\[s\.end for s in segments\] or \[0\]\)/u, '聞き取りは映像全体・話し終わりの時刻も返す');
});

// 統括 12/18（2 本目の合格メモ）: 価格差が 300 円未満か 3% 未満の時は冒頭に差額を出さない。商品の種類の文字を途中で切らない
test('grow: small price gaps are not the hook, and the product label is not cut mid-word', async () => {
  const lib = await import('../scripts/product-reel-lib.mjs');
  const actress = await import('../scripts/product-reel-actress.mjs');
  const { productReelLabel } = await import('../src/product-reels.mjs');
  const weak = { date: '2026-12-18', source: 'owner_pick', type: 'price_gap', label: 'セラミックヒーター', query: 'セラミックヒーター 人感センサー', product_name: 'ヒーター',
    offers: [{ marketplace: 'RAKUTEN_JP', label: '楽天市場', price: 7980 }, { marketplace: 'YAHOO_JP', label: 'Yahoo!ショッピング', price: 7998 }], gap: 18 };
  assert.equal(lib.weakPriceGap(weak), true);
  assert.equal(lib.productReelScenes(weak).hook.headline, '楽天市場で 7,980円');
  assert.match(lib.productReelCaptionV2(weak).split('\n')[0], /^PR｜セラミックヒーター、楽天市場で7,980円$/u);
  assert.ok(actress.actressLineOptions(weak, '2026-12-18').every((line) => !/値段がちがう|ちがうんだって|どのお店/u.test(line)));
  const strong = { ...weak, offers: [{ marketplace: 'RAKUTEN_JP', label: '楽天市場', price: 7980 }, { marketplace: 'YAHOO_JP', label: 'Yahoo!ショッピング', price: 8480 }], gap: 500 };
  assert.equal(lib.weakPriceGap(strong), false);
  assert.equal(lib.productReelScenes(strong).hook.headline, '同じ商品で 500円差');
  assert.equal(lib.weakPriceGap({ offers: [{ price: 20000 }, { price: 20400 }] }), true, '400 円差でも 3% 未満は弱い');
  assert.equal(productReelLabel('セラミックヒーター 人感センサー'), 'セラミックヒーター');
  assert.equal(productReelLabel('生え際 ペン'), '生え際ペン');
});

// 2026-12-18 20:13 巡回: 12/19 分で楽天の【中古】と Yahoo! の新品を「3,800円の差」と並べていた
test('商品紹介リール: 中古・訳あり・アウトレット・並行輸入は選ばず、予約済みでも投稿直前の確認で止める', async () => {
  const list = [candidate('u:1', '【中古】 リファ ストレートアイロン プロ'), candidate('n:2', 'リファ ストレートアイロン プロ 正規品')];
  assert.equal(pickMatchingCandidate(list, 'リファ ストレートアイロン').record_key, 'RAKUTEN:n:2');
  assert.equal(pickMatchingCandidate([list[0]], 'リファ ストレートアイロン'), null);
  assert.equal(pickMatchingCandidate([candidate('o:3', 'リファ ストレートアイロン アウトレット')], 'リファ ストレートアイロン'), null);
  const pick = { record_key: 'RAKUTEN:l-renew:10009656', product_name: '【中古】 CWD2 D ReFa リファストレートアイロン プロ', yahoo_record_key: 'JAN:4974011801917', yahoo_url: 'https://store.shopping.yahoo.co.jp/s/p.html', offers: [{ marketplace: 'RAKUTEN_JP', price: 19200 }, { marketplace: 'YAHOO_JP', price: 23000 }] };
  let called = 0;
  const current = async () => { called += 1; return { status: 'OK', candidates: [{ offers: [{ price: 19200, stock_status: 'IN_STOCK' }] }] }; };
  assert.equal((await recheckProductReelPrices({}, pick, { current, yahooSearch: async () => [] })).reason, 'CONDITION_USED');
  assert.equal(called, 0, '値段を取りに行く前に止める');
  const { isRetryableProductReelRecheck } = await import('../src/social-publisher.mjs');
  assert.equal(isRetryableProductReelRecheck('PRODUCT_REEL_RECHECK_FAILED:CONDITION_USED'), false, '再試行しない（REVIEW_REQUIRED で止まる）');
  const script = readFileSync(new URL('../scripts/product-reel.mjs', import.meta.url), 'utf8');
  assert.match(script, /post_id LIKE 'hoshilu-product-reel-instagram-%'/, '統括の確認の本数はリール本体だけを数える（ストーリーズを数えない）');
});

// 12/19 大隆さん「声が途切れたり、何言ってるかわからない」: 12/18 の回はセリフの前に崩れた声が入り、セリフが途中で切れていたのに検査を通った
test('AI 女優: 声がはっきり台本どおりで、切れ目までに言い終わる回だけ使う（実際の聞き取り結果で確かめる）', async () => {
  const { clearSpeech } = await import('../scripts/product-reel-actress.mjs');
  const { similarity } = await import('../scripts/auto-runway-reel-lib.mjs');
  const check = (text, end, line) => clearSpeech({ text, end }, line, similarity(text, line));
  // 12/17 の 1 本目（はっきり・6.26 秒で言い終わり）→ 使う
  assert.equal(check('これ気になってたやつ 今の値段チェックしてみて', 6.26, 'これ、気になってたやつ！いまの値段、チェックしてみて！').ok, true);
  // 12/18 の 2 本目（前に崩れた声・後ろが切れた）→ 使わない
  const bad = check('あら、2月でお会いのです。同じ商品なのに、お店によって', 6.0, '同じ商品なのに、お店によって値段がちがうの、知ってた？');
  assert.equal(bad.ok, false);
  assert.ok(bad.problems.includes('speech_unclear'));
  // 台本に無い言葉が多い・言い終わりが遅い
  assert.ok(check('えっと、あのね、これ気になってたやつ、いまの値段チェックしてみて、ほんとに見てね', 6.0, 'これ、気になってたやつ！いまの値段、チェックしてみて！').problems.includes('speech_extra_words'));
  assert.ok(check('これ気になってたやつ 今の値段チェックしてみて', 7.2, 'これ、気になってたやつ！いまの値段、チェックしてみて！').problems.includes('speech_too_long'));
  const actress = readFileSync(new URL('../scripts/product-reel-actress.mjs', import.meta.url), 'utf8');
  assert.match(actress, /セリフの前後に、ほかの言葉・あいさつ・独り言・声を出さない。/u);
  assert.match(actress, /if \(!clear\.ok\) problems\.push\(\.\.\.clear\.problems\);/u);
});

// 12/20: 12/21 の a1・a2 は 5.2 秒で言い終わっていたのに、区切りの終わり（7.0 秒）で測って speech_too_long で落とした
test('AI 女優: 話し終わりは最後の言葉の終わりで測る（区切りの終わりで測らない）', async () => {
  const { TRANSCRIBE_PY, clearSpeech } = await import('../scripts/product-reel-actress.mjs');
  const { similarity } = await import('../scripts/auto-runway-reel-lib.mjs');
  assert.match(TRANSCRIBE_PY, /word_timestamps=True/u);
  assert.match(TRANSCRIBE_PY, /end = max\(\[w\.end for w in words\] or \[s\.end for s in segments\] or \[0\]\)/u);
  // 12/21 a2 の実際の聞き取り（言葉の終わり 5.26 秒）→ 使う
  const line = 'これ、うちにも欲しい！いまの値段、見てみて！';
  const text = 'これ、うちにも欲しい!今の値段見てみて!';
  assert.equal(clearSpeech({ text, end: 5.26 }, line, similarity(text, line)).ok, true);
});

// 12/19 大隆さん「全部消す」: 印を付けた公開済みの Threads 投稿だけを消す（Instagram はこの接続では消せない）
test('owner-requested retraction deletes only marked Threads/X posts and keeps the record', async () => {
  const { DatabaseSync } = await import('node:sqlite');
  const { retractRequestedPosts, RETRACT_REQUESTED_BY_OWNER } = await import('../src/social-publisher.mjs');
  const db = new DatabaseSync(':memory:');
  db.exec(`CREATE TABLE social_post_queue(post_id TEXT PRIMARY KEY,platform TEXT,status TEXT,external_post_id TEXT,last_error TEXT,scheduled_at TEXT,updated_at TEXT)`);
  const add = db.prepare('INSERT INTO social_post_queue VALUES (?,?,?,?,?,?,?)');
  add.run('hoshilu-product-reel-threads-20261218-r2', 'THREADS', 'PUBLISHED', 't1', RETRACT_REQUESTED_BY_OWNER, '2026-12-18T13:00:00Z', '');
  add.run('hoshilu-product-reel-instagram-20261218-r2', 'INSTAGRAM', 'PUBLISHED', 'i1', RETRACT_REQUESTED_BY_OWNER, '2026-12-18T12:45:00Z', '');
  add.run('other-threads', 'THREADS', 'PUBLISHED', 't2', '', '2026-12-18T11:00:00Z', '');
  const wrap = (sql) => { const st = db.prepare(sql); let args = []; const api = { bind: (...v) => { args = v; return api; }, first: async () => st.get(...args) || null, all: async () => ({ results: st.all(...args) }), run: async () => st.run(...args) }; return api; };
  const calls = [];
  const fetchImpl = async (url, init) => { calls.push([String(url).split('?')[0], init?.method]); return new Response('{"success":true}', { status: 200 }); };
  const result = await retractRequestedPosts({ PRODUCT_DB: { prepare: wrap }, THREADS_ACCESS_TOKEN: 'x' }, new Date('2026-12-19T03:00:00Z'), fetchImpl);
  assert.deepEqual(result.post_ids, ['hoshilu-product-reel-threads-20261218-r2']);
  assert.ok(calls.some(([url, method]) => url === 'https://graph.threads.net/v1.0/t1' && method === 'DELETE'));
  assert.ok(!calls.some(([url]) => /t2|i1/u.test(url)), '印の無い投稿・Instagram は触らない');
  assert.deepEqual({ ...db.prepare("SELECT status,last_error,external_post_id FROM social_post_queue WHERE post_id='hoshilu-product-reel-threads-20261218-r2'").get() }, { status: 'CANCELLED', last_error: 'RETRACTED_BY_OWNER', external_post_id: 't1' });
  assert.equal(db.prepare("SELECT status FROM social_post_queue WHERE post_id='other-threads'").get().status, 'PUBLISHED');
});

// 12/19 大隆さん「削除したのは修正して作らないの？」: 消した日の作り直し（--remake）は、行が全部取り消しの時だけ・前の商品のまま・女優は a3 から
test('remake after owner deletion: only when every row is cancelled, reuse the old pick, actress attempts a3/a4, post_id -r3', async () => {
  const reelScript = readFileSync(new URL('../scripts/product-reel.mjs', import.meta.url), 'utf8');
  assert.match(reelScript, /status IN \('APPROVED','PUBLISHING','PUBLISHED'\)`\);\n  if \(active\.length\) finish\(\{ ok: false, reason: 'REMAKE_REFUSED_ACTIVE_ROWS'/u);
  assert.match(reelScript, /const \{ pick \} = remakePick \? \{ pick: remakePick \}/u);
  assert.match(reelScript, /firstAttempt: Number\(args\.actress_from \|\| 1\)/u);
  assert.match(reelScript, /const postDate = \[meta\.post_date, args\.post_date, meta\.pick\?\.date\]/u, '指定の post_date を先に使う（12/28 からは商品の日付も）');
  const actress = readFileSync(new URL('../scripts/product-reel-actress.mjs', import.meta.url), 'utf8');
  assert.match(actress, /for \(let attempt = first; attempt <= first \+ 1; attempt \+= 1\)/u, '作るのは 2 回まで');
  const lib = await import('../scripts/product-reel-lib.mjs');
  const base = 'hoshilu-product-reel-instagram-20261218';
  assert.deepEqual(lib.productReelSlotRevision([{ post_id: base, status: 'CANCELLED' }, { post_id: `${base}-r2`, status: 'CANCELLED' }], '2026-12-18'), { active: false, rev: 'r3' });
  const workflow = readFileSync(new URL('../../../.github/workflows/product-reel.yml', import.meta.url), 'utf8');
  for (const input of ['remake', 'actress_from', 'post_date']) assert.match(workflow, new RegExp(`\\n      ${input}:\\n        type: string`, 'u'), input);
});

// 2026-12-19 統括メモ: 12/19 分が CONDITION_USED で止まった。中古・再生品を出している店は、その店の新品表記の出品も選ばない
test('商品紹介リール: 同じ検索結果に中古・再生品を出している楽天の店は、その店の他の出品も選ばない', () => {
  const list = [
    candidate('l-renew:1', '【中古】 リファ ストレートアイロン プロ'),
    candidate('l-renew:2', 'リファ ストレートアイロン プロ 美品'),
    candidate('shop-b:3', 'リファ ストレートアイロン プロ 正規品')
  ];
  assert.deepEqual([...usedShopsOf(list)], ['l-renew']);
  assert.equal(pickMatchingCandidate(list, 'リファ ストレートアイロン').record_key, 'RAKUTEN:shop-b:3');
  assert.equal(pickMatchingCandidate(list.slice(0, 2), 'リファ ストレートアイロン'), null, '中古の店しか無ければ選ばない');
  assert.equal(usedShopsOf([candidate('x:1', 'リファ アウトレット')]).size, 0, 'アウトレット・訳ありだけの店は店ごとには外さない（出品ごとに外す）');
  assert.equal(pickMatchingCandidate([candidate('x:1', 'リファ ストレートアイロン アウトレット'), candidate('x:2', 'リファ ストレートアイロン 正規品')], 'リファ ストレートアイロン').record_key, 'RAKUTEN:x:2');
});

// 12/19: 中古の決まり（#930）より前に置いた 12/19 の商品（リファ【中古】）は使わずに選び直す。作り直しで商品を選び直す --repick
test('stale used pick is re-resolved, and --repick fetches a fresh pick', async () => {
  const { productReelConditionOf } = await import('../src/product-reels.mjs');
  assert.ok(productReelConditionOf('【中古】 CWD2 D ReFa リファストレートアイロン プロ').includes('used'));
  assert.equal(productReelConditionOf('ハイブリッド加湿器 5L 上部給水'), '');
  const worker = readFileSync(new URL('../src/product-reels.mjs', import.meta.url), 'utf8');
  assert.match(worker, /Number\(cached\[0\]\.v\) === PICK_VERSION && !productReelConditionOf\(cached\[0\]\.product_name\)/u);
  const reelScript = readFileSync(new URL('../scripts/product-reel.mjs', import.meta.url), 'utf8');
  assert.match(reelScript, /remakePick = args\.repick !== 'true' && old\.pick/u);
  const workflow = readFileSync(new URL('../../../.github/workflows/product-reel.yml', import.meta.url), 'utf8');
  assert.match(workflow, /\n      repick:\n        type: string/u);
});

// 12/19 加湿器の回: 「楽天1位」を外した跡の「 」が残り、商品の種類の「5L」が「5l」になっていた
test('product name leaves no empty brackets, and the label keeps the case of the query', async () => {
  const lib = await import('../scripts/product-reel-lib.mjs');
  const { productReelLabel } = await import('../src/product-reels.mjs');
  assert.equal(lib.shortProductName('【クーポンで最安5580円】「楽天1位」加湿器 ハイブリッド加湿器 大容量 5L', 40), '加湿器 ハイブリッド加湿器 大容量 5L');
  assert.equal(productReelLabel('ハイブリッド加湿器 5L'), 'ハイブリッド加湿器5L');
});

// 12/19 大隆さん「次の女優ありのときも、まずは加湿器を出したら？」: again_on の日だけ、出した指名をもう一度選ぶ
test('a pick with again_on is chosen again on that day only', () => {
  const worker = readFileSync(new URL('../src/product-reels.mjs', import.meta.url), 'utf8');
  assert.match(worker, /const againToday = \(pick\) => \/\^\\d\{4\}-\\d\{2\}-\\d\{2\}\$\/u\.test\(String\(pick\?\.again_on \|\| ''\)\) && String\(pick\.again_on\) === date;/u);
  assert.match(worker, /const again = againToday\(pick\);/u);
  assert.match(worker, /if \(!ref \|\| \(\(pick\.posted_at \|\| used\.refs\.has\(ref\)\) && !again\)\) continue;/u);
  const picks = JSON.parse(readFileSync(new URL('../ops/social/product-picks.json', import.meta.url), 'utf8'));
  const humidifier = picks.find((pick) => pick.query === 'ハイブリッド加湿器 5L');
  assert.equal(humidifier.again_on, '2026-12-21', '12/21（月・AI 女優の日）');
  const settings = JSON.parse(readFileSync(new URL('../ops/social/product-reel-settings.json', import.meta.url), 'utf8'));
  assert.ok(settings.ai_actress.weekdays.includes('mon'));
});

// ---------- 2026-12-20 仮想100人テスト（シミュレーション）の直し・大隆さん「全部改善実行してよい」 ----------
import { photoCandidates } from '../src/product-reels.mjs';
import { flatPriceLine, photoPriceText, photoPriceNote, PHOTO_PRICE_NOTE_TAIL, productReelQuestion, shippingNote } from '../scripts/product-reel-lib.mjs';
test('仮想100人テストの直し: 1 か所だけの時は「どこで」と聞かない・「〜」をやめる・送料は確かめた時だけ「送料込み」', () => {
  const one = { date: '2026-12-21', checked_on: '2026-12-20', source: 'owner_pick', type: 'where_to_buy', query: '加湿器', label: '加湿器', product_name: '【クーポンで最安5580円】加湿器 5L', offers: [{ label: '楽天市場', price: 6780, shipping_included: true }], price: 6780, marketplace_label: '楽天市場' };
  const scenes = productReelScenes(one);
  assert.deepEqual(scenes.hook.question, ['この加湿器、', '今いくら？']);
  assert.ok(!scenes.hook.question.join('').includes('どこで'));
  assert.deepEqual(productReelScenes({ ...one, label: 'ハイブリッド加湿器5L' }).hook.question, ['これ、', '今いくら？'], '長い名前は「これ、」');
  assert.equal(scenes.ctaPrice, '楽天市場 6,780円');
  assert.equal(scenes.checked, '12/20 確認・送料込み');
  assert.equal(shippingNote({ offers: [{ shipping_included: true }, { shipping_included: false }] }), '送料は販売ページで確認', '1 か所でも未確認なら言い切らない');
  assert.equal(shippingNote({}), '送料は販売ページで確認', '前に選んだ商品（送料の情報なし）');
});

test('仮想100人テストの直し: 値段がずっと同じ時はキャプション 2 行目で事実を言う・リンクの先のどこにあるかを書く', () => {
  const one = { date: '2026-12-21', checked_on: '2026-12-20', source: 'owner_pick', type: 'where_to_buy', query: '加湿器', label: '加湿器', product_name: '加湿器 5L', offers: [{ label: '楽天市場', price: 6780 }], price: 6780, marketplace_label: '楽天市場' };
  const flat = productReelCaptionV2({ ...one, flat_days: 23 }).split('\n');
  assert.equal(flat[1], 'HOSHILUの記録では23日間 6,780円のまま。急いで買わなくて大丈夫');
  assert.equal(productReelCaptionV2({ ...one, flat_days: 5 }).split('\n')[1], productReelQuestion(one), '7 日より短い時はいつもの質問');
  assert.equal(flatPriceLine({ ...one, flat_days: 30, offers: [{ price: 1 }, { price: 2 }] }), '', '2 か所の時は言わない');
  const caption = productReelCaptionV2(one);
  assert.match(caption, /@hoshilu\.app のプロフィールのリンク → トップの「Instagram」の棚に、この加湿器があります。/);
  assert.doesNotMatch(caption, /最安/);  // 12/20 大隆さん「Amazonも比較に入るように」: 値段は書かず、商品ページの入口を案内する
  assert.ok(caption.split('\n').includes(AMAZON_CAPTION_LINE));
  assert.doesNotMatch(AMAZON_CAPTION_LINE, /\d|円|最安/u);
  assert.match(productReelThreadsCaption(one), /今の値段と価格の記録はこちら（Amazonでも探せます）/u);
});

test('仮想100人テストの直し: 写真の値段の札は OCR の文字で見つけ、どれにもある時は注記を出す', () => {
  // 12/19 の加湿器の写真を tesseract（3 倍・psm 11）で読んだ文字
  assert.ok(photoPriceText('=F BF  SALE  ill  fi  0,080  i  UVライト 42H 連続加湿'));
  assert.ok(photoPriceText('半額 5,580円'));
  assert.ok(photoPriceText('最大 50%'));
  assert.equal(photoPriceText('KOIZUMI セラフラミック ヒーター 人感センサー お任せモード'), '');
  assert.equal(photoPriceText('眉も生え際もこれ1本! 2本セット'), '');
  const base = { pick: { date: '2026-12-21', label: '加湿器', product_name: '加湿器', offers: [{ label: '楽天市場', price: 6780 }], price: 6780, marketplace_label: '楽天市場' }, photo: 'data:image/png;base64,AA==', proof: 'data:image/png;base64,AA==' };
  assert.ok(productReelHtml({ ...base, photoNote: true }).includes(PHOTO_PRICE_NOTE_TAIL));
  assert.ok(!productReelHtml(base).includes(PHOTO_PRICE_NOTE_TAIL));
  const script = readFileSync(new URL('../scripts/product-reel.mjs', import.meta.url), 'utf8');
  assert.match(script, /photoPriceText\(text\)/, '写真ごとに OCR の文字を確かめる');
  assert.match(script, /photoNote \}\)/, '注記の有無を動画に渡す');
  assert.match(readFileSync(new URL('../../../.github/workflows/product-reel.yml', import.meta.url), 'utf8'), /tesseract-ocr tesseract-ocr-jpn/);
  assert.deepEqual(photoCandidates({ image_url: 'https://thumbnail.image.rakuten.co.jp/a.jpg?_ex=128x128', image_urls: ['https://thumbnail.image.rakuten.co.jp/a.jpg?_ex=128x128', 'https://thumbnail.image.rakuten.co.jp/b.jpg'] }, null),
    ['https://thumbnail.image.rakuten.co.jp/a.jpg?_ex=600x600', 'https://thumbnail.image.rakuten.co.jp/b.jpg?_ex=600x600']);
});

test('仮想100人テストの直し: 指名は楽天と Yahoo! の両方で値段がある物を先に選ぶ（again_on の日の指名はそのまま）', async () => {
  const jan = '4573606170119';
  const fetcher = async (raw) => {
    const url = new URL(String(raw));
    const query = url.searchParams.get('query') || url.searchParams.get('keyword') || '';
    if (/yahoo/u.test(url.hostname)) {
      return Response.json({ hits: /生え際/u.test(query) ? [{ name: '生え際 ペン ウォータープルーフ', price: 2180, url: 'https://store.shopping.yahoo.co.jp/s/p.html', janCode: jan, inStock: true, code: 's_p', image: { medium: 'https://item-shopping.c.yimg.jp/i/p.jpg' } }] : [] });
    }
    if (query === jan || /生え際/u.test(query)) return Response.json({ Items: [{ itemName: `生え際 ペン JAN:${jan}`, itemCaption: `JANコード：${jan}`, itemCode: 'shop:pen1', itemPrice: 2480, itemUrl: 'https://item.rakuten.co.jp/shop/pen1/', mediumImageUrls: ['https://thumbnail.image.rakuten.co.jp/p.jpg'], availability: 1, postageFlag: 0 }] });
    return Response.json({ Items: [{ itemName: '加湿器 5L ハイブリッド', itemCode: 'shop:kashitsu', itemPrice: 6780, itemUrl: 'https://item.rakuten.co.jp/shop/kashitsu/', mediumImageUrls: ['https://thumbnail.image.rakuten.co.jp/k1.jpg', 'https://thumbnail.image.rakuten.co.jp/k2.jpg'], availability: 1, postageFlag: 0 }] });
  };
  const envOf = (picks) => {
    const db = fakeDb();
    db.rows.set('HOSHILU|product_picks|PICKS', { payload_json: JSON.stringify(picks), expires_at: '2099-12-31T00:00:00Z' });
    return { PRODUCT_DB: db, RAKUTEN_APPLICATION_ID: 'a', RAKUTEN_ACCESS_KEY: 'k', YAHOO_SHOPPING_CLIENT_ID: 'y'.repeat(30) };
  };
  const now = new Date('2026-12-17T10:00:00Z');
  const opts = { now, forDate: '2026-12-18', fetcher, record: async () => {}, drops: async () => [] };
  const both = await resolveProductReelPick(envOf([{ query: '加湿器 5L', by: 'owner' }, { query: '生え際 ペン', by: 'owner' }]), opts);
  assert.equal(both.query, '生え際 ペン', '2 番目でも両方に値段がある指名を選ぶ');
  assert.equal(both.offers.length, 2);
  const only = await resolveProductReelPick(envOf([{ query: '加湿器 5L', by: 'owner' }]), opts);
  assert.equal(only.query, '加湿器 5L', '両方にある指名が無ければ先頭の物');
  assert.equal(only.offers[0].shipping_included, true, '送料込み（postageFlag 0）を持つ');
  assert.deepEqual(only.photo_urls, ['https://thumbnail.image.rakuten.co.jp/k1.jpg?_ex=600x600', 'https://thumbnail.image.rakuten.co.jp/k2.jpg?_ex=600x600']);
  const again = await resolveProductReelPick(envOf([{ query: '加湿器 5L', by: 'owner', again_on: '2026-12-18', posted_at: '2026-12-11' }, { query: '生え際 ペン', by: 'owner' }]), opts);
  assert.equal(again.query, '加湿器 5L', 'again_on の日の指名はそのまま');
  const againLater = await resolveProductReelPick(envOf([{ query: '生え際 ペン', by: 'owner' }, { query: '加湿器 5L', by: 'owner', again_on: '2026-12-18', posted_at: '2026-12-11' }]), opts);
  assert.equal(againLater.query, '加湿器 5L', 'again_on の日の指名は、並びが後ろでも両方に値段がある指名より先');
});

// 統括 12/20（受信箱 2026-12-20-cowork-product-reels-improve.md）
test('improve: 指名の posted_at は Instagram リールが PUBLISHED になった時だけ', async () => {
  const lib = await import('../scripts/product-reel-lib.mjs');
  const metas = [
    { queued_at: '2026-12-19T10:22:33Z', slot_date: '2026-12-19', post_id: 'hoshilu-product-reel-instagram-20261219-r2', pick: { source: 'owner_pick', pick_ref: 'ハイブリッド加湿器 5L', record_key: 'RAKUTEN:a:1', date: '2026-12-19' } },
    { queued_at: '2026-12-18T09:27:23Z', slot_date: '2026-12-19', post_id: 'hoshilu-product-reel-instagram-20261219', pick: { source: 'owner_pick', pick_ref: 'リファ ストレートアイロン プロ', record_key: 'RAKUTEN:b:2', date: '2026-12-19' } },
    { queued_at: '2026-12-20T04:46:09Z', slot_date: '2026-12-20', post_id: 'hoshilu-product-reel-instagram-20261220', pick: { source: 'price_drop', pick_ref: '', record_key: 'RAKUTEN:c:3', date: '2026-12-20' } },
    { pick: { source: 'owner_pick', pick_ref: 'まだ予約していない', date: '2026-12-21' } },
    { queued_at: 'x', dropped_at: 'y', post_id: 'hoshilu-product-reel-instagram-20261218-r2', pick: { source: 'owner_pick', pick_ref: '取り下げ', date: '2026-12-18' } }
  ];
  const posts = lib.queuedOwnerPickPosts(metas);
  assert.deepEqual(posts.map((post) => post.post_id), ['hoshilu-product-reel-instagram-20261219-r2', 'hoshilu-product-reel-instagram-20261219']);
  const picks = [{ query: 'ハイブリッド加湿器 5L' }, { query: 'リファ ストレートアイロン プロ' }];
  const next = lib.publishedPickPosts(picks, posts, new Set(['hoshilu-product-reel-instagram-20261219-r2']));
  assert.equal(next[0].posted_at, '2026-12-19');
  assert.equal(next[0].record_key, 'RAKUTEN:a:1');
  assert.equal(next[1].posted_at, undefined, 'REVIEW_REQUIRED／CANCELLED で終わった指名は、また選べる');
  assert.deepEqual(lib.publishedPickPosts(picks, posts, new Set()), picks, '公開が無ければ何も書かない');
  const script = readFileSync(new URL('../scripts/product-reel.mjs', import.meta.url), 'utf8');
  assert.doesNotMatch(script, /markPickPosted\(/u, '予約した時に posted_at を書かない');
  assert.match(script, /status='PUBLISHED' AND post_id IN/u);
  const json = JSON.parse(readFileSync(new URL('../ops/social/product-picks.json', import.meta.url), 'utf8'));
  // 12/19 は公開なし（その日の posted_at は書かない）。12/24 に実際に公開されたので、今の記録は 12/24（2026-12-25 にテストを直した）
  assert.notEqual(json.find((entry) => entry.query === 'リファ ストレートアイロン プロ')?.posted_at, '2026-12-19', '12/19 公開なしのリファに 12/19 の posted_at を書かない');
});

test('improve: 0 円版も 12/22〜1/4 は 1 日おきに夜 21:45 JST、AI 女優版の夜枠と重なれば昼', async () => {
  const lib = await import('../scripts/product-reel-actress.mjs');
  const settings = JSON.parse(readFileSync(new URL('../ops/social/product-reel-settings.json', import.meta.url), 'utf8'));
  assert.equal(lib.zeroYenNightDay(settings, '2026-12-21'), false, '期間の前は昼');
  assert.equal(lib.zeroYenNightDay(settings, '2026-12-22'), true);
  assert.equal(lib.zeroYenNightDay(settings, '2026-12-23'), false);
  assert.equal(lib.zeroYenNightDay(settings, '2026-12-24'), true);
  assert.equal(lib.zeroYenNightDay(settings, '2027-01-03'), true);
  assert.equal(lib.zeroYenNightDay(settings, '2027-01-04'), false);
  assert.equal(lib.zeroYenNightDay(settings, '2027-01-05'), false, '期間の後は昼（1/5 に統括が決める）');
  assert.equal(lib.zeroYenNightDay({ zero_yen_night_slot: { ...settings.zero_yen_night_slot, enabled: false } }, '2026-12-22'), false);
  const script = readFileSync(new URL('../scripts/product-reel.mjs', import.meta.url), 'utf8');
  assert.match(script, /!actressCut && zeroYenNightDay\(settings, date\) \? `\$\{date\}T12:45:00Z`/u, '0 円版の夜も 21:45 JST（12:45Z）');
  assert.match(script, /zero-yen night slot overlaps; use the noon slot/u, '重なる時は AI 女優版を優先');
});

test('improve: リールの着地に campaign を入れる（URL に無い時は Instagram/Threads の日付 content から補う）', () => {
  const analytics = readFileSync(new URL('../public/growth-analytics.mjs', import.meta.url), 'utf8');
  assert.match(analytics, /urlAttribution\.campaign = 'hoshilu-product-reel'/u);
  assert.match(analytics, /\['instagram', 'threads'\]\.includes/u);
  const product = readFileSync(new URL('../src/product-detail.mjs', import.meta.url), 'utf8');
  assert.match(product, /growth-analytics\.mjs\?v=27/u, '商品ページも新しい計測を読む');
});

test('12/20 再テストの直し: 写真の値段の注記は大きく（46px・黄色の帯）、注記がある時は写真と商品名を上へ詰めて重ねない', () => {
  const base = { pick: { date: '2026-12-21', label: '加湿器', product_name: '加湿器', offers: [{ label: '楽天市場', price: 6780 }], price: 6780, marketplace_label: '楽天市場' }, photo: 'data:image/png;base64,AA==', proof: 'data:image/png;base64,AA==' };
  const html = productReelHtml({ ...base, photoNote: true });
  // 12/20 3 回目のテスト → 大隆さん ok: どちらを信じればいいかを言い切る（今の値段は、HOSHILU が確かめたいちばん安い値段）
  assert.equal(photoPriceNote(6780), '今の値段は 6,780円（写真の値段はお店の表示）');
  assert.match(html, /id="pn" style="top:1588px;z-index:9" data-safe><span id="pnt" style="display:inline-block;white-space:nowrap;font-size:44px/u);
  assert.match(html, /<span style="color:#e5266f">今の値段は 6,780円<\/span>（写真の値段はお店の表示）/u);
  assert.match(html, /while\(n\.getBoundingClientRect\(\)\.width>950&&f>28\)/u, '1 行に収まるまで小さくする');
  assert.match(html, /id="p1" style="top:560px;width:820px;height:820px;/u);
  assert.match(productReelHtml(base), /id="p1" style="top:560px;width:900px;height:900px;/u, '注記が無い時は今までどおり');
});

// 12/24: 残高不足で止まった回（費用 0）が試しの 9 本の枠を埋め、チャージしても女優が作れなくなっていた
test('AI 女優: 残高不足で Runway に出す前に止まった回は、試しの本数に数えない', () => {
  const actress = readFileSync(new URL('../scripts/product-reel-actress.mjs', import.meta.url), 'utf8');
  assert.match(actress, /FROM runway_generation_jobs WHERE job_id LIKE 'runway-auto-product-reel-%' AND status<>'BUDGET_BLOCKED'/u);
  assert.match(actress, /if \(trialJobs \+ created >= maxJobs\) return \{ ok: false, reason: `AI_ACTRESS_TRIAL_CAP_/u, '枠そのものは残す');
});


// 2026-12-28 大隆さん「キャプションに記載していれば、動画内にaiである記載は不要」→ ストーリーズ（投稿文なし）だけ動画内に残す
test('AI 女優の回: リールの動画内には AI 表示を出さず、ストーリーズ用には表示を入れた動画を別に作って予約する', async () => {
  const lib = await import('../scripts/product-reel-lib.mjs');
  const pick = { date: '2026-12-28', source: 'owner_pick', label: 'Shark', offers: [{ label: '楽天市場', price: 45815 }, { label: 'Yahoo!ショッピング', price: 31790 }], gap: 14025 };
  const html = lib.productReelHtml({ pick, photo: 'x', proof: 'x', actress: true });
  assert.match(html, /\.aiband\{display:none\}body\.ai \.aiband\{display:inline-block\}/u, '既定では出さない');
  assert.match(html, /class="note aiband"[^>]*>この動画はAI生成・AI加工映像です/u);
  assert.match(html, /window\.setAiBand=\(on\)=>document\.body\.classList\.toggle\('ai',Boolean\(on\)\)/u);
  const script = readFileSync(new URL('../scripts/product-reel.mjs', import.meta.url), 'utf8');
  assert.match(script, /compose\('a', 'c', out\);\n  compose\('sa', 'sc', storyOut\);/u, 'リールは表示なし・ストーリーズは表示あり');
  assert.match(script, /productReelStoryInsertSql\(\{ pick: meta\.pick, mediaUrl: meta\.story_media_url \|\| meta\.media_url/u);
  assert.match(script, /caption = actressCut \? `\$\{productReelCaptionV2\(pick\)\}\\n※この動画はAI生成・AI加工映像です`/u, 'リールの投稿文には今までどおり書く');
  assert.match(lib.productReelThreadsInsertSql({ pick: { ...pick, product_path: '/product?key=RAKUTEN%3Aa%3A1', record_key: 'RAKUTEN:a:1' }, mediaUrl: 'https://hoshilu.app/x.mp4', scheduledAt: new Date('2026-12-28T03:30:00Z'), aiGenerated: true }), /※この動画はAI生成・AI加工映像です/u, 'Threads の投稿文にも書く');
});

// 2026-12-28: 作り直した 12/28 の回を 0 時過ぎに予約したら 12/29 の回とぶつかって止まった（大隆さん「次はミスらないで」）
test('予約の日付は 指定 → 商品の日付 → 予約時刻の日付 の順（0 時をまたいでも作った日のまま）', () => {
  const script = readFileSync(new URL('../scripts/product-reel.mjs', import.meta.url), 'utf8');
  assert.match(script, /const postDate = \[meta\.post_date, args\.post_date, meta\.pick\?\.date\]\.find\(\(value\) => datePattern\.test\(String\(value \|\| ''\)\)\) \|\| \(wanted \? jstDate\(wanted\) : slotDate\);/u);
});

// 2026-12-31 統括メモ（受信箱 2026-12-17-cowork-auto-product-reels.md・14 日後の振り返り「Claude Code へ 1」）
import { productReelGapTooLarge } from '../src/product-reels.mjs';

function gapEnv() {
  const db = fakeDb();
  db.rows.set('HOSHILU|product_picks|PICKS', { payload_json: JSON.stringify([{ query: 'デロンギ 全自動', by: 'cowork' }]), expires_at: '2099-12-31T00:00:00Z' });
  return { PRODUCT_DB: db, RAKUTEN_APPLICATION_ID: 'a', RAKUTEN_ACCESS_KEY: 'k', YAHOO_SHOPPING_CLIENT_ID: 'y'.repeat(30) };
}
const gapJan = '8004399331280';
const gapFetcher = (yahooPrice, rakutenPrices) => async (raw) => {
  const url = new URL(String(raw));
  if (/yahoo/u.test(url.hostname)) return Response.json({ hits: [{ name: 'デロンギ 全自動 コーヒーマシン', price: yahooPrice, url: 'https://store.shopping.yahoo.co.jp/s/d.html', janCode: gapJan, inStock: true, code: 's_d', image: { medium: 'https://item-shopping.c.yimg.jp/i/d.jpg' } }] });
  return Response.json({ Items: rakutenPrices.map((price, index) => ({ itemName: `デロンギ 全自動 コーヒーマシン JAN:${gapJan}`, itemCaption: `JANコード：${gapJan}`, itemCode: `shop${index}:item${index}`, itemPrice: price, itemUrl: `https://item.rakuten.co.jp/shop${index}/item${index}/`, mediumImageUrls: ['https://thumbnail.image.rakuten.co.jp/d.jpg'], availability: 1 })) });
};

test('商品紹介リール（価格差）: 同じ JAN の楽天の出品のうち、検索の一番上ではなくいちばん安い店で比べる', async () => {
  const pick = await resolveProductReelPick(gapEnv(), { now: new Date('2026-12-31T10:00:00Z'), forDate: '2027-01-01', fetcher: gapFetcher(100000, [152297, 108000, 120000]), record: async () => {}, drops: async () => [] });
  assert.equal(pick.type, 'price_gap');
  assert.equal(pick.record_key, 'RAKUTEN:shop1:item1');
  assert.deepEqual(pick.offers.map((offer) => offer.price), [100000, 108000]);
  assert.equal(pick.gap, 8000);
  assert.equal(pick.gap_suppressed, undefined);
});

test('商品紹介リール（価格差）: 差が安い方の 30% を超える日は価格差の型にせず、楽天 1 件の「今の価格と価格の記録」にする', async () => {
  const pick = await resolveProductReelPick(gapEnv(), { now: new Date('2026-12-31T10:00:00Z'), forDate: '2027-01-01', fetcher: gapFetcher(106189, [152297]), record: async () => {}, drops: async () => [] });
  assert.equal(pick.type, 'where_to_buy');
  assert.equal(pick.gap, 0);
  assert.deepEqual(pick.offers.map((offer) => [offer.marketplace, offer.price]), [['RAKUTEN_JP', 152297]]);
  assert.equal(pick.gap_suppressed.reason, 'GAP_OVER_30PCT');
  const scenes = productReelScenes({ ...pick, label: 'デロンギ' });
  assert.doesNotMatch(scenes.hook.headline, /差/u);
  assert.doesNotMatch(productReelCaptionV2({ ...pick, label: 'デロンギ' }), /の差/u);
});

test('商品紹介リール（価格差）: 30% ちょうどまでは価格差の型のまま', () => {
  assert.equal(productReelGapTooLarge([{ price: 1000 }, { price: 1300 }]), false);
  assert.equal(productReelGapTooLarge([{ price: 1000 }, { price: 1301 }]), true);
  assert.equal(productReelGapTooLarge([{ price: 1000 }]), false);
});

// 2026-12-31 統括メモ（同上・判断 1）: 値下がりを週 2 本以上（指名が並んでいても、前の 7 日に値下がりが 2 本未満なら値下がりを先に）
function weekDb({ dropDays = [], ownerDays = [] } = {}) {
  const db = fakeDb();
  const queued = [];
  const cache = [];
  for (const [day, source] of [...dropDays.map((d) => [d, 'price_drop']), ...ownerDays.map((d) => [d, 'owner_pick'])]) {
    queued.push({ creative_asset_id: `product-reel-pick:${day}`, jst_publish_date: day });
    cache.push({ category_id: `product_reel_${day.replaceAll('-', '')}`, payload_json: JSON.stringify([{ date: day, source, record_key: `RAKUTEN:old:${day}` }]) });
  }
  const prepare = db.prepare.bind(db);
  db.prepare = (sql) => {
    const stmt = prepare(sql);
    return { bind(...args) {
      const bound = stmt.bind(...args);
      if (/FROM social_post_queue/u.test(sql)) return { ...bound, async all() { return { results: queued }; } };
      if (/category_id LIKE 'product_reel_%'/u.test(sql)) return { ...bound, async all() { return { results: cache }; } };
      return bound;
    } };
  };
  db.rows.set('HOSHILU|product_picks|PICKS', { payload_json: JSON.stringify([{ query: '生え際 ペン', by: 'cowork' }]), expires_at: '2099-12-31T00:00:00Z' });
  return db;
}
const weekDrop = { record_key: 'RAKUTEN:s:9', product_name: '加湿器 スチーム式', latest_price: 8800, max_price: 11000, drop_rate: 20, days: 5, focus: 1, image_url: 'https://x/a.jpg', marketplace: 'RAKUTEN_JP', history: HELD_11000 };
const weekCurrent = async () => ({ status: 'OK', candidates: [{ offers: [{ price: 8600, marketplace: 'RAKUTEN_JP' }] }] });
const weekFetcher = async () => Response.json({ Items: [{ itemName: '生え際 ペン', itemCode: 'shop:pen1', itemPrice: 1980, itemUrl: 'https://item.rakuten.co.jp/shop/pen1/', mediumImageUrls: ['https://thumbnail.image.rakuten.co.jp/p.jpg'], availability: 1 }] });

test('商品紹介リール（週 2 本の値下がり）: 前の 7 日に値下がりが 1 本なら、指名が並んでいても値下がりを先に選び、その日は選び直さない', async () => {
  const db = weekDb({ dropDays: ['2026-12-27'], ownerDays: ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31'] });
  const env = { PRODUCT_DB: db, RAKUTEN_APPLICATION_ID: 'a', RAKUTEN_ACCESS_KEY: 'k' };
  const now = new Date('2026-12-31T10:00:00Z');
  const pick = await resolveProductReelPick(env, { now, forDate: '2027-01-01', fetcher: weekFetcher, record: async () => {}, drops: async () => [weekDrop], current: weekCurrent });
  assert.equal(pick.source, 'price_drop');
  assert.equal(pick.drop_turn, true);
  // 作る時の確かめ直し（2027-01-02 決定 2）: 前の値段が 7 日以上ついたままなら、置いた値下がりをそのまま使う
  const again = await resolveProductReelPick(env, { now, forDate: '2027-01-01', fetcher: async () => { throw new Error('no call'); }, drops: async () => [weekDrop], current: weekCurrent });
  assert.equal(again.record_key, 'RAKUTEN:s:9', '後から指名があっても、値下がりの番で選んだ日は選び直さない');
});

test('商品紹介リール（2027-01-02 統括 決定 2）: 置いてある値下がりの選び（drop_turn）も、作る時に前の値段が 7 日未満なら指名に切り替える', async () => {
  // 1/2 のアディダス: #973 より前に 13,200 円の記録 1 日で置かれた drop_turn の選びが、そのまま作られて公開された
  const db = weekDb({ ownerDays: ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31'] });
  const env = { PRODUCT_DB: db, RAKUTEN_APPLICATION_ID: 'a', RAKUTEN_ACCESS_KEY: 'k' };
  const now = new Date('2027-01-01T06:00:00Z');
  const placed = { date: '2027-01-02', source: 'price_drop', type: 'price_drop', record_key: 'RAKUTEN:abc-mart:10148972', product_name: 'アディダス OZGAIA', price: 8789, max_price: 13200, drop_turn: true, v: 2, tried: [] };
  db.rows.set('HOSHILU|product_reel_20270102|PICK', { payload_json: JSON.stringify([placed]), expires_at: '2099-12-31T00:00:00Z', updated_at: now.toISOString() });
  const short = { record_key: 'RAKUTEN:abc-mart:10148972', product_name: 'アディダス OZGAIA', latest_price: 8789, max_price: 13200, drop_rate: 33, days: 5, focus: 1, image_url: 'https://x/s.jpg', marketplace: 'RAKUTEN_JP',
    history: [{ date: '2026-12-28', price: 13200 }, ...['2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01'].map((date) => ({ date, price: 8789 }))] };
  const pick = await resolveProductReelPick(env, { now, forDate: '2027-01-02', fetcher: weekFetcher, record: async () => {}, drops: async () => [short], current: weekCurrent });
  assert.equal(pick.source, 'owner_pick', '前の値段が 1 日だけの値下がりは、置いてあっても作らない');
  assert.equal(pick.record_key, 'RAKUTEN:shop:pen1');
  assert.ok(pick.tried.includes('RAKUTEN:abc-mart:10148972'));
  // 記録が読めない（値下がり一覧に無い）時も使わない。指名が無ければ、7 日以上の値下がりだけから選び直す（外した商品は選ばない）
  const db2 = fakeDb();
  db2.rows.set('HOSHILU|product_reel_20270102|PICK', { payload_json: JSON.stringify([placed]), expires_at: '2099-12-31T00:00:00Z', updated_at: now.toISOString() });
  const other = await resolveProductReelPick({ PRODUCT_DB: db2 }, { now, forDate: '2027-01-02', drops: async () => [short, weekDrop], current: weekCurrent });
  assert.equal(other.record_key, 'RAKUTEN:s:9');
  const none = await resolveProductReelPick({ PRODUCT_DB: fakeDb() }, { now, forDate: '2027-01-02', drops: async () => [], current: weekCurrent });
  assert.equal(none.source, 'none');
});

test('商品紹介リール（週 2 本の値下がり）: 前の 7 日に値下がりが 2 本あれば指名が先。8 日以上前の値下がりは数えない', async () => {
  const now = new Date('2026-12-31T10:00:00Z');
  const enough = await resolveProductReelPick({ PRODUCT_DB: weekDb({ dropDays: ['2026-12-25', '2026-12-29'] }), RAKUTEN_APPLICATION_ID: 'a', RAKUTEN_ACCESS_KEY: 'k' },
    { now, forDate: '2027-01-01', fetcher: weekFetcher, record: async () => {}, drops: async () => [weekDrop], current: weekCurrent });
  assert.equal(enough.source, 'owner_pick');
  const old = await resolveProductReelPick({ PRODUCT_DB: weekDb({ dropDays: ['2026-12-24', '2026-12-29'] }), RAKUTEN_APPLICATION_ID: 'a', RAKUTEN_ACCESS_KEY: 'k' },
    { now, forDate: '2027-01-01', fetcher: weekFetcher, record: async () => {}, drops: async () => [weekDrop], current: weekCurrent });
  assert.equal(old.source, 'price_drop', '12/24 は 1/1 の前の 7 日（12/25〜12/31）に入らない');
});

test('商品紹介リール（週 2 本の値下がり）: 値下がりの番でも、出せる値下がりが無ければ指名で出す', async () => {
  const pick = await resolveProductReelPick({ PRODUCT_DB: weekDb(), RAKUTEN_APPLICATION_ID: 'a', RAKUTEN_ACCESS_KEY: 'k' },
    { now: new Date('2026-12-31T10:00:00Z'), forDate: '2027-01-01', fetcher: weekFetcher, record: async () => {}, drops: async () => [], current: weekCurrent });
  assert.equal(pick.source, 'owner_pick');
  assert.equal(pick.record_key, 'RAKUTEN:shop:pen1');
});

test('2026-12-31: 店の割引率（85%OFF! など）はリールの題・キャプションに出さない（綿100% は残す）', () => {
  const pick = {
    date: '2027-01-01', source: 'price_drop', type: 'price_drop', label: '85%OFF! 元祖裏起毛', query: '', record_key: 'RAKUTEN:x:1',
    product_name: '85%OFF!【期間限定：4,890円→1枚749円！】【年間ランキング6位】元祖裏起毛 レギンス レディース',
    offers: [{ marketplace: 'RAKUTEN_JP', label: '楽天市場', price: 999, shipping_included: true }], price: 999, max_price: 1590, days: 15,
    marketplace_label: '楽天市場', checked_on: '2026-12-31', features: []
  };
  const scenes = productReelScenes(pick);
  assert.equal(scenes.hook.title, '元祖裏起毛');
  const text = `${productReelCaptionV2(pick)} ${JSON.stringify(scenes)}`;
  assert.doesNotMatch(text, /85%|OFF|期間限定|4,890/u);
  assert.equal(shortProductName('綿100% タオル 半額 SALE'), '綿100% タオル');
});

// 2027-01-01 統括メモ（受信箱 2027-01-01-cowork-product-reel-failed-silent.md）: 1/1 分が選びの後に止まったのに実行は緑だった
import { productReelExitCode, productReelFailureRecord } from '../scripts/product-reel-lib.mjs';

test('商品紹介リール: 作れなかった日（ok:false）は終了コード 1、確認待ち・作成済み・枠が過ぎた（ok:true）は 0', () => {
  for (const reason of ['CURRENT_PRICE_NOT_SHOWN', 'LOW_RES_PHOTO', 'PHOTO_FETCH_FAILED', 'QA_FAILED', 'NO_PRODUCT:none', 'MEDIA_NOT_SERVED_404', 'THREADS_LINK_NOT_ASCII']) {
    assert.equal(productReelExitCode({ ok: false, reason }), 1, reason);
  }
  assert.equal(productReelExitCode({ ok: true, awaiting_review: true }), 0);
  assert.equal(productReelExitCode({ ok: true, skipped: 'ALREADY_BUILT' }), 0);
  assert.equal(productReelExitCode({ ok: true, skipped: 'SLOT_PASSED' }), 0);
  assert.equal(productReelExitCode({ ok: false, reason: 'REMAKE_PICK_MISSING' }, 1), 1, '呼ぶ側が決めた code はそのまま');
  const script = readFileSync(new URL('../scripts/product-reel.mjs', import.meta.url), 'utf8');
  assert.match(script, /process\.exit\(productReelExitCode\(outcome, code\)\)/u);
  assert.doesNotMatch(script, /const finish = \(outcome, code = 0\)/u, 'ok:false を 0 で終える元の形に戻さない');
  // 作れなかった日の記録（<日付>.failed.json）は、workflow の「Record the reel」（if: always()）が product-reels ごとコミットする
  const workflow = readFileSync(new URL('../../../.github/workflows/product-reel.yml', import.meta.url), 'utf8');
  assert.match(workflow, /for p in tools\/line-worker\/ops\/social\/product-picks\.json tools\/line-worker\/ops\/social\/product-reels /u);
});

test('商品紹介リール: 作れなかった理由は <日付>.failed.json に残す（<日付>.json ではないので作成済みに数えない。最新 10 回まで）', () => {
  const at = new Date('2026-12-31T06:01:00Z');
  const first = productReelFailureRecord({ date: '2027-01-01', outcome: { ok: false, reason: 'CURRENT_PRICE_NOT_SHOWN', record_key: 'RAKUTEN:darkangel:10036257' }, pick: { source: 'price_drop', type: 'price_drop', record_key: 'RAKUTEN:darkangel:10036257', query: '見せない' }, at });
  assert.deepEqual(first, { date: '2027-01-01', last_reason: 'CURRENT_PRICE_NOT_SHOWN', attempts: [{ at: '2026-12-31T06:01:00.000Z', reason: 'CURRENT_PRICE_NOT_SHOWN', record_key: 'RAKUTEN:darkangel:10036257', source: 'price_drop', type: 'price_drop' }] });
  let record = first;
  for (let i = 0; i < 12; i += 1) record = productReelFailureRecord({ date: '2027-01-01', outcome: { ok: false, reason: `R${i}` }, previous: record, at });
  assert.equal(record.attempts.length, 10);
  assert.equal(record.last_reason, 'R11');
  assert.ok(!/^\d{4}-\d{2}-\d{2}\.json$/u.test('2027-01-01.failed.json'));
});

import { productReelVerdictTop } from '../scripts/product-reel-lib.mjs';

test('商品紹介リール: 値下がりの型の結論（2 行）は 1300px・幅 880px に置き、下の安全域を越えない（1/1・1/2 の QA_FAILED の原因）', () => {
  const pick = { date: '2027-01-02', source: 'price_drop', type: 'price_drop', record_key: 'RAKUTEN:abc-mart:10148972', label: 'レディース アディダス', features: [],
    offers: [{ marketplace: 'RAKUTEN_JP', label: '楽天市場', price: 8789, shipping_included: true }], gap: 0, seen_on: '', product_name: 'レディース アディダス',
    price: 8789, marketplace: 'RAKUTEN_JP', product_path: '/product?key=x', max_price: 13200, drop_rate: 33, days: 4, drop_turn: true, marketplace_label: '楽天市場', v: 2 };
  const scenes = productReelScenes(pick);
  assert.equal(scenes.verdict, '2週間で 4,411円 下がった');
  assert.equal(productReelVerdictTop(scenes), 1300);
  const html = productReelHtml({ pick, photo: 'data:image/png;base64,AA==', proof: 'data:image/png;base64,AA==' });
  assert.match(html, /<div class="txt" style="top:1300px" data-safe><span class="verdict" id="v" style="max-width:880px;font-size:100px">/u);
  // 短い結論（1 行）と、2 つの値段の比べは今までどおり
  assert.equal(productReelVerdictTop({ prices: [{ price: 1 }], verdict: '値段を毎日記録' }), 1380);
  assert.equal(productReelVerdictTop({ prices: [{ price: 1 }, { price: 2 }], verdict: '1,200円の差' }), 1300);
  const gapHtml = productReelHtml({ pick: { ...pick, type: 'price_gap', max_price: 0, offers: [...pick.offers, { marketplace: 'YAHOO_JP', label: 'Yahoo!ショッピング', price: 9989 }] }, photo: 'x', proof: 'x' });
  assert.match(gapHtml, /<span class="verdict" id="v">/u, '2 つの値段の比べの結論は字の大きさを変えない');
});

test('商品紹介リール: QA_FAILED の記録には、落ちた検査の名前とはみ出した位置を残す（商品名は入れない）', () => {
  const record = productReelFailureRecord({ date: '2027-01-02', outcome: { ok: false, reason: 'QA_FAILED', checks: { size_1080x1920: true, text_inside_safe_area: false }, safety: ['6.7s txt:1380-1691', '6.7s v:1386-1685'] },
    pick: { source: 'price_drop', type: 'price_drop', record_key: 'RAKUTEN:abc-mart:10148972', product_name: '見せない' }, at: new Date('2027-01-01T10:56:15Z') });
  assert.deepEqual(record.attempts[0].failed_checks, ['text_inside_safe_area']);
  assert.deepEqual(record.attempts[0].safety, ['6.7s txt:1380-1691', '6.7s v:1386-1685']);
  assert.doesNotMatch(JSON.stringify(record), /見せない/u);
});

test('商品紹介リール（値下がり）: 前の値段が 7 日未満しかついていない商品は選ばない（短い期間だけ上がった値段と比べない）', async () => {
  // 2027-01-01 統括メモ: ロボロック Saros 20 は 3 日だけ 249,800 円→元の 179,800 円。1/2 の選び（13,200 円の記録 1 日）も同じ形
  const now = new Date('2027-01-02T01:00:00Z');
  const spike = { record_key: 'RAKUTEN:r:1', product_name: 'ロボット掃除機', latest_price: 179800, max_price: 249800, drop_rate: 28, days: 15, focus: 1, image_url: 'https://x/r.jpg', marketplace: 'RAKUTEN_JP',
    history: [...['2026-12-19', '2026-12-20'].map((date) => ({ date, price: 249800 })), ...['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25'].map((date) => ({ date, price: 179800 }))] };
  const held = { record_key: 'RAKUTEN:s:1', product_name: '加湿器 スチーム式', latest_price: 8800, max_price: 11000, drop_rate: 20, days: 8, focus: 1, image_url: 'https://x/a.jpg', marketplace: 'RAKUTEN_JP', history: HELD_11000 };
  const current = async () => ({ status: 'OK', candidates: [{ offers: [{ price: 8600, marketplace: 'RAKUTEN_JP' }] }] });
  assert.equal(productReelHeldDays(spike), 2);
  assert.equal(productReelHeldDays(held), 7);
  assert.equal(productReelHeldDays({ max_price: 100 }), 0, '記録が無い時は 0（選ばない）');
  const pick = await resolveProductReelPick({ PRODUCT_DB: fakeDb() }, { now, forDate: '2027-01-02', drops: async () => [{ ...spike, drop_rate: 90 }, held], current });
  assert.equal(pick.record_key, 'RAKUTEN:s:1', '下がり幅が大きくても、前の値段が 2 日だけの商品は飛ばす');
  const none = await resolveProductReelPick({ PRODUCT_DB: fakeDb() }, { now, forDate: '2027-01-03', drops: async () => [spike], current });
  assert.equal(none.source, 'none');
});
