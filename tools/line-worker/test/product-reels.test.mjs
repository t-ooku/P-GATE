import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pickMatchingCandidate, productReelDate, rakutenItemCodeFromUrl, resolveProductReelPick } from '../src/product-reels.mjs';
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
  const drop = { record_key: 'RAKUTEN:s:1', product_name: '加湿器 スチーム式', latest_price: 8800, max_price: 11000, drop_rate: 20, days: 5, focus: 1, image_url: 'https://x/a.jpg', marketplace: 'RAKUTEN_JP' };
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

test('商品紹介リール: キャプションは PR｜で始まり、最安と断定しない・送料別・体験や効能を言わない', () => {
  const pick = { date: '2026-12-18', source: 'price_drop', product_name: '【最安値挑戦】【送料無料】加湿器 スチーム式 大容量 4L 上から給水', price: 8800, max_price: 11000, days: 5, marketplace: 'RAKUTEN_JP', marketplace_label: '楽天市場', product_path: '/product?key=RAKUTEN%3As%3A1', query: '加湿器 最安', record_key: 'RAKUTEN:s:1' };
  const caption = productReelCaption(pick);
  assert.match(caption, /^PR｜加湿器 スチーム式/);
  assert.doesNotMatch(caption, /最安/);
  assert.match(caption, /楽天市場で 8,800円（12\/18 HOSHILU 確認・送料別）/);
  assert.match(caption, /この2週間のHOSHILUの記録の最高値 11,000円 より 2,200円 下がっています（5日分の記録）/);
  assert.match(caption, /@hoshilu\.app のプロフィールのリンクから/);
  assert.match(caption, /#価格比較 #値下がり #楽天市場/);
  const overlays = productReelOverlays(pick);
  assert.equal(overlays.length, 3);
  assert.match(overlays[0].sub, /8,800円/);
  assert.equal(shortProductName('【公式】★限定★ 生え際 ペン ブラウン'), '生え際 ペン ブラウン');
  // 前の晩に翌日の分を作った時は、価格を確かめた日を出す
  assert.match(productReelCaption({ ...pick, checked_on: '2026-12-17' }), /（12\/17 HOSHILU 確認・送料別）/);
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

test('商品紹介リール（中身）: 15 秒の場面・1 行目に結論の PR キャプション・安全域の検査がある', () => {
  const pick = { date: '2026-12-18', checked_on: '2026-12-17', source: 'owner_pick', type: 'price_gap', query: '生え際 ペン', label: '生え際ペン', product_name: '【公式】生え際 ペン', features: ['汗・水に強いタイプ', '全3色'], offers: [{ label: 'Yahoo!ショッピング', price: 2180 }, { label: '楽天市場', price: 2480 }], gap: 300, price: 2480, marketplace_label: '楽天市場' };
  const scenes = productReelScenes(pick);
  assert.equal(scenes.hook.kicker, 'SNSで話題の');
  assert.deepEqual(scenes.hook.question, ['楽天とYahoo!、', 'どっちが安い？']);
  assert.equal(scenes.verdict, '300円の差');
  assert.equal(scenes.checked, '12/17 確認・送料別');
  const caption = productReelCaptionV2(pick);
  assert.match(caption.split('\n')[0], /^PR｜楽天とYahoo!で300円の差｜生え際ペン$/);
  assert.doesNotMatch(caption, /最安/);
  assert.ok((caption.match(/#/gu) || []).length <= 6);
  const html = productReelHtml({ pick, photo: 'data:image/png;base64,AA==', proof: 'data:image/png;base64,AA==' });
  assert.match(html, /window\.seek=/);
  assert.match(html, /window\.check=/);
  assert.match(html, new RegExp(`"top":${SAFE_AREA.top}`));
  assert.equal(REEL_SECONDS, 15);
  // 値下がりの型
  const drop = productReelScenes({ ...pick, source: 'price_drop', type: 'price_drop', offers: [{ label: '楽天市場', price: 8800 }], max_price: 11000, price: 8800 });
  assert.equal(drop.hook.kicker, '値下がり速報');
  assert.equal(drop.verdict, '2週間で 2,200円 下がった');
});

test('商品紹介リール: 値下がりで選んだ後に指名が足されたら、指名で選び直す（指名が優先）', async () => {
  const db = fakeDb();
  const now = new Date('2026-12-17T10:00:00Z');
  const env = { PRODUCT_DB: db, RAKUTEN_APPLICATION_ID: 'a', RAKUTEN_ACCESS_KEY: 'k' };
  const drop = { record_key: 'RAKUTEN:s:1', product_name: '加湿器', latest_price: 8800, max_price: 11000, drop_rate: 20, days: 5, focus: 1, image_url: 'https://x/a.jpg', marketplace: 'RAKUTEN_JP' };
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
import { productReelThreadsCaption, productReelThreadsInsertSql, productReelThreadsLink, THREADS_DISCLOSURE } from '../scripts/product-reel-lib.mjs';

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

test('Threads: 同じ動画を 15 分後に。1 行目に結論、PR、確認日・送料別、文末にアフィリエイトの一文。リンクは ASCII だけ', () => {
  const pick = { date: '2026-12-18', checked_on: '2026-12-17', source: 'owner_pick', type: 'price_gap', query: '生え際 ペン', label: '生え際ペン', product_name: 'x', offers: [{ label: '楽天市場', price: 796 }, { label: 'Yahoo!ショッピング', price: 1050 }], gap: 254, price: 796, record_key: 'RAKUTEN:at-life:12337186', product_path: '/product?key=RAKUTEN%3Aat-life%3A12337186' };
  const caption = productReelThreadsCaption(pick);
  assert.equal(caption.split('\n')[0], '楽天市場とYahoo!ショッピングで254円差｜生え際ペン');
  assert.match(caption, /PR｜楽天市場 796円／Yahoo!ショッピング 1,050円（12\/17 確認・送料別）/);
  assert.ok(caption.endsWith(THREADS_DISCLOSURE));
  assert.doesNotMatch(caption, /最安/);
  const link = productReelThreadsLink(pick);
  assert.match(link, /^https:\/\/hoshilu\.app\/p\/[A-Za-z0-9_-]+\?utm_source=threads&utm_medium=social&utm_campaign=hoshilu-product-reel&utm_content=20261218$/);
  assert.ok([caption, link].join('\n').length <= 500);
  const sql = productReelThreadsInsertSql({ pick, mediaUrl: 'https://hoshilu.app/social/reels/product/20261218.mp4', scheduledAt: new Date('2026-12-18T03:30:00Z'), now: new Date('2026-12-17T10:00:00Z') });
  assert.match(sql, /'hoshilu-product-reel-threads-20261218','THREADS','hoshilu-product-reel'/);
  assert.match(sql, /'2026-12-18T03:30:00.000Z','APPROVED',1/);
  assert.match(sql, /'VIDEO','auto_product_reel:owner_pick','2026-12-18',0,'hoshilu-product-reel-instagram-20261218'/);
});
