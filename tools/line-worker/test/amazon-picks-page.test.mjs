import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AMAZON_ASSOCIATE_NOTE,
  AMAZON_PICKS_THEMES,
  amazonPicksPageQa,
  amazonPicksThemeFor,
  handleAmazonPicksRoutes,
  pickAmazonItem,
  shortProductName
} from '../src/amazon-picks-page.mjs';

const NOW = new Date('2026-12-06T00:15:00Z'); // 12/6 09:15 JST

function item(asin, name, { price = 1980, stock = 1, status } = {}) {
  return {
    asin, product_name: name, description: '', stock,
    image_url: `https://m.media-amazon.com/images/I/${asin}.jpg`,
    offers: [{ marketplace: 'AMAZON_JP', product_url: `https://www.amazon.co.jp/dp/${asin}`, price, stock_status: status || (stock ? 'IN_STOCK' : 'OUT_OF_STOCK') }]
  };
}

const noWait = async () => {};
const signed = [];
const sign = async ({ d, a, m }) => {
  signed.push({ d, a, m });
  return `https://hoshilu.app/go?token=t${signed.length}`;
};

test('/picks/latest は今日（JST）のページへ 302、utm はそのまま', async () => {
  const res = await handleAmazonPicksRoutes(new Request('https://hoshilu.app/picks/latest?utm_source=instagram&utm_medium=profile&utm_campaign=amazon_picks'), {}, { sign, now: NOW, search: async () => [], rakuten: async () => [], wait: noWait });
  assert.equal(res.status, 302);
  assert.equal(res.headers.get('location'), '/picks/20261206?utm_source=instagram&utm_medium=profile&utm_campaign=amazon_picks');
  const bare = await handleAmazonPicksRoutes(new Request('https://hoshilu.app/picks'), {}, { sign, now: NOW });
  assert.equal(bare.headers.get('location'), '/picks/20261206');
});

test('未来の日付・初回より前・形式違いは /picks/latest へ。関係ないパスは null', async () => {
  for (const path of ['/picks/20261207', '/picks/20261205', '/picks/2026120', '/picks/20261340', '/picks/abc']) {
    const res = await handleAmazonPicksRoutes(new Request(`https://hoshilu.app${path}`), {}, { sign, now: NOW, search: async () => [], rakuten: async () => [], wait: noWait });
    assert.equal(res.status, 302, path);
    assert.equal(res.headers.get('location'), '/picks/latest', path);
  }
  assert.equal(await handleAmazonPicksRoutes(new Request('https://hoshilu.app/pick'), {}, { sign, now: NOW }), null);
  assert.equal(await handleAmazonPicksRoutes(new Request('https://hoshilu.app/picks/latest', { method: 'POST' }), {}, { sign, now: NOW }), null);
});

test('ページ: 3 商品・PR とアソシエイト表記・価格に時刻・Amazon へは /go（AMAZON_JP）・自動 QA が通る', async () => {
  signed.length = 0;
  const theme = amazonPicksThemeFor('20261206');
  const byQuery = {
    [theme.queries[0]]: [item('B000000001', '【楽天1位】ふわふわ 着る毛布 ガウン')],
    [theme.queries[1]]: [item('B000000002', '卓上 加湿器 USB 小型', { stock: 0 }), item('B000000003', '卓上 加湿器 静音')],
    [theme.queries[2]]: [item('B000000001', '重複'), item('B000000004', '電気ひざ掛け 充電式', { price: 4980 })]
  };
  const res = await handleAmazonPicksRoutes(new Request('https://hoshilu.app/picks/20261206'), {}, {
    sign, now: NOW, search: async (_env, query) => byQuery[query] || [], rakuten: async () => [], wait: noWait
  });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('cache-control'), 'private, no-store');
  const html = await res.text();
  assert.match(html, /<span class="picks-pr-label">PR<\/span>/u);
  assert.ok(html.includes(AMAZON_ASSOCIATE_NOTE));
  assert.ok(html.includes('12/6 09:15 時点'));
  assert.ok(html.includes('¥4,980'));
  assert.ok(!html.includes('楽天1位'));
  assert.ok(html.includes('https://m.media-amazon.com/images/I/B000000003.jpg'));
  assert.deepEqual(signed.map((s) => s.a), ['B000000001', 'B000000003', 'B000000004']);
  assert.ok(signed.every((s) => s.m === 'AMAZON_JP' && s.d.startsWith('https://www.amazon.co.jp/dp/')));
  assert.deepEqual(amazonPicksPageQa(html), { ok: true, reasons: [] });
  assert.doesNotMatch(html, /noindex/u);
});

test('商品が取れない時（API 未設定・失敗）は Amazon の検索結果へのリンクでページを出す', async () => {
  signed.length = 0;
  const res = await handleAmazonPicksRoutes(new Request('https://hoshilu.app/picks/20261206'), {}, {
    sign, now: NOW, search: async () => { throw new Error('AMAZON_CREATORS_SEARCH_FAILED'); }, rakuten: async () => [], wait: noWait
  });
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.equal(signed.length, 3);
  assert.ok(signed.every((s) => s.d.startsWith('https://www.amazon.co.jp/s?k=') && s.a === ''));
  assert.ok(!/¥\d/u.test(html));
  assert.equal(amazonPicksPageQa(html).ok, true);
});

test('出さない商品（酒・サプリ・医薬品など）と、書かない言葉の残る商品名は選ばない', () => {
  assert.equal(pickAmazonItem([item('B1', 'ビタミン サプリメント'), item('B2', '日本酒 ギフト'), item('B3', '第2類医薬品 かぜ薬')]), null);
  assert.equal(pickAmazonItem([item('B4', 'No.1 加湿器')]), null);
  // 在庫が分からない（UNKNOWN）・価格が無い商品は出す（本番の API は在庫を返さないことが多い）。在庫なしは出さない。
  assert.equal(pickAmazonItem([item('B5', '加湿器', { price: 0, stock: 0, status: 'UNKNOWN' })]).asin, 'B5');
  assert.equal(pickAmazonItem([item('B7', '加湿器', { stock: 0 })]), null);
  assert.equal(pickAmazonItem([item('B6', '【送料無料】加湿器')]).asin, 'B6');
  assert.equal(shortProductName('【楽天1位】 加湿器  小型'), '加湿器 小型');
  assert.equal(shortProductName('あ'.repeat(60)).length, 48);
});

test('テーマ: 日替わりで 2 日続けて同じにならない・季節外は出ない・どのテーマも 3 つ', () => {
  for (const theme of AMAZON_PICKS_THEMES) assert.equal(theme.queries.length, 3, theme.id);
  let prev = null;
  for (let d = 0; d < 90; d += 1) {
    const date = new Date(Date.UTC(2026, 11, 6 + d));
    const key = `${date.getUTCFullYear()}${String(date.getUTCMonth() + 1).padStart(2, '0')}${String(date.getUTCDate()).padStart(2, '0')}`;
    const theme = amazonPicksThemeFor(key);
    assert.ok(theme, key);
    if (key > '20261224' && key < '20271201') assert.notEqual(theme.id, 'xmas-petit-gift', key);
    if (key > '20270115' && key < '20271220') assert.notEqual(theme.id, 'new-year-change', key);
    if (prev) assert.notEqual(theme.id, prev, key);
    prev = theme.id;
  }
});

test('自動 QA は表記の欠け・書かない言葉・時刻の無い価格・/go 以外のリンクで落とす', () => {
  const ok = `<span>PR</span>${AMAZON_ASSOCIATE_NOTE} ¥1,000 12/6 09:15 時点 `
    + ['a', 'b', 'c'].map((x) => `<a class="picks-buy" href="https://hoshilu.app/go?token=${x}">`).join('');
  assert.equal(amazonPicksPageQa(ok).ok, true);
  assert.deepEqual(amazonPicksPageQa(ok.replace('>PR<', '><')).reasons, ['PR_LABEL_MISSING']);
  assert.deepEqual(amazonPicksPageQa(ok.replace(AMAZON_ASSOCIATE_NOTE, '')).reasons, ['ASSOCIATE_NOTE_MISSING']);
  assert.deepEqual(amazonPicksPageQa(`${ok}最安`).reasons, ['BANNED_WORD']);
  assert.deepEqual(amazonPicksPageQa(ok.replace('12/6 09:15 時点', '')).reasons, ['PRICE_WITHOUT_TIME']);
  assert.deepEqual(amazonPicksPageQa(ok.replace('https://hoshilu.app/go?token=a', 'https://www.amazon.co.jp/dp/X')).reasons, ['BUY_LINK_INVALID']);
});

test('価格の無い商品は価格を出さず、ボタンだけ（QA も通る）', async () => {
  signed.length = 0;
  const res = await handleAmazonPicksRoutes(new Request('https://hoshilu.app/picks/20261206'), {}, {
    sign, now: NOW, search: async (_env, query) => [item(`B${query.length}X${Math.random().toString(36).slice(2, 6)}`, `${query} 商品`, { price: 0, stock: 0, status: 'UNKNOWN' })], wait: noWait
  });
  const html = await res.text();
  assert.ok(!html.includes('picks-price'));
  assert.equal((html.match(/Amazonで見る/gu) || []).length, 3);
  assert.equal(amazonPicksPageQa(html).ok, true);
});

function rakutenItem(code, name, { price = 2980, image = `https://thumbnail.image.rakuten.co.jp/@0_mall/shop/cabinet/${code}.jpg?_ex=128x128` } = {}) {
  return {
    record_key: `RAKUTEN:${code}`, product_name: name, description: '', image_url: image,
    offers: [{ marketplace: 'RAKUTEN_JP', product_url: `https://item.rakuten.co.jp/shop/${code}/`, price, stock_status: 'IN_STOCK' }]
  };
}

test('Amazon が取れない時は楽天の写真と価格を大きく出す（商品名は出さない）。ボタンは楽天の商品ページ、Amazon は小さく検索', async () => {
  signed.length = 0;
  const waits = [];
  const res = await handleAmazonPicksRoutes(new Request('https://hoshilu.app/picks/20261206'), {}, {
    sign, now: NOW, search: async () => [], wait: async (ms) => { waits.push(ms); },
    rakuten: async (_env, query) => [rakutenItem(`r${query.length}`, `【送料無料】ひみつの商品名 ${query} 2025年モデル`)]
  });
  const html = await res.text();
  assert.equal(res.status, 200);
  assert.ok(!html.includes('ひみつの商品名'));
  assert.equal((html.match(/_ex=600x600/gu) || []).length, 3);
  assert.equal((html.match(/楽天市場で見る/gu) || []).length, 3);
  assert.equal((html.match(/class="picks-also"/gu) || []).length, 3);
  assert.ok(html.includes('¥2,980'));
  assert.ok(html.includes('このページは広告（アフィリエイト）を含みます。'));
  assert.deepEqual(signed.filter((s) => s.m === 'RAKUTEN_JP').length, 3);
  assert.ok(signed.filter((s) => s.m === 'AMAZON_JP').every((s) => s.d.startsWith('https://www.amazon.co.jp/s?k=')));
  assert.deepEqual(waits, [1100, 1100]); // 楽天 API は 1 秒 1 回
  assert.equal(amazonPicksPageQa(html).ok, true);
});

test('楽天も写真・価格が無い・在庫なし・出さない商品なら Amazon の検索ボタンだけ', async () => {
  const res = await handleAmazonPicksRoutes(new Request('https://hoshilu.app/picks/20261206'), {}, {
    sign, now: NOW, search: async () => [], wait: noWait,
    rakuten: async () => [rakutenItem('a', '毛布', { image: '' }), rakutenItem('b', '毛布', { price: 0 }), rakutenItem('c', '日本酒 毛布')]
  });
  const html = await res.text();
  assert.equal((html.match(/picks-card--search/gu) || []).length, 3);
  assert.equal(amazonPicksPageQa(html).ok, true);
});
