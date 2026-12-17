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
