import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import cryptoModule from 'node:crypto';
import { buildOutboundCommerceEvent, recordOutboundCommerceEvent } from '../src/outbound-commerce-event.mjs';
import worker, { createTrackToken, decorateAmazonAssociateDestination, decorateValueCommerceDestination, valueCommercePidForHost } from '../src/index.mjs';

globalThis.crypto ??= cryptoModule.webcrypto;
globalThis.btoa ??= (value) => Buffer.from(value, 'binary').toString('base64');
globalThis.atob ??= (value) => Buffer.from(value, 'base64').toString('binary');

const migration = readFileSync(new URL('../migrations/0043_outbound_commerce_events.sql', import.meta.url), 'utf8');

function sqliteD1() {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(migration);
  const db = {
    prepare(sql) {
      const statement = sqlite.prepare(sql);
      return {
        bind(...values) {
          return {
            run: async () => { const result = statement.run(...values); return { meta: { changes: Number(result.changes || 0) } }; },
            first: async () => statement.get(...values) || null
          };
        }
      };
    }
  };
  return { sqlite, db };
}

// v4.3 指示書 Priority 5 (section 27-30)。

test('v4.3項目28: 送客イベントは指示書section28の最低限フィールドをすべて持つ', () => {
  const event = buildOutboundCommerceEvent({
    u: 'session-hash-abc', r: 'query-intent-id-123', a: 'B000TEST', m: 'AMAZON_JP',
    d: 'https://amazon.co.jp/dp/B000TEST', j: 'seed:asin:AMAZON_JP', hpid: 'HP_deadbeef', sid: 'seller-1', sp: true
  }, '2026-08-08T00:00:00Z');
  assert.deepEqual(Object.keys(event).sort(), [
    'destination_marketplace', 'event_id', 'event_type', 'hoshilu_product_id', 'occurred_at',
    'organic_or_sponsored', 'search_intent_id', 'seller_id', 'session_id', 'source_marketplace'
  ].sort());
  assert.equal(event.destination_marketplace, 'AMAZON_JP');
  assert.equal(event.seller_id, 'seller-1');
  assert.equal(event.organic_or_sponsored, 'SPONSORED');
  assert.equal(event.search_intent_id, 'query-intent-id-123');
  assert.equal(event.session_id, 'session-hash-abc');
  assert.equal(event.hoshilu_product_id, 'HP_deadbeef');
});

test('v4.3項目28: 未知のフィールド(hoshilu_product_id/seller_id等)はNULLになり捏造しない', () => {
  const event = buildOutboundCommerceEvent({ u: 'h', r: 'q1', m: 'RAKUTEN_JP', j: 'seed:x' }, '2026-08-08T00:00:00Z');
  assert.equal(event.hoshilu_product_id, null);
  assert.equal(event.seller_id, null);
  assert.equal(event.organic_or_sponsored, 'ORGANIC');
});

test('v4.3項目29: 検索文そのものはどのフィールドにも含まれない(search_intent_idは既存の匿名クエリIDの再利用)', () => {
  const event = buildOutboundCommerceEvent({ u: 'h', r: 'anonymous-query-id-not-text', m: 'AMAZON_JP', j: 'seed:x' }, '2026-08-08T00:00:00Z');
  const values = Object.values(event).join('|');
  assert.doesNotMatch(values, /顔用扇風機|カバンに入る/);
  assert.equal(event.search_intent_id, 'anonymous-query-id-not-text');
});

test('recordOutboundCommerceEvent: D1未設定時は何もせず例外も投げない', async () => {
  await assert.doesNotReject(recordOutboundCommerceEvent({}, { u: 'h', m: 'AMAZON_JP', j: 'x' }, '2026-08-08T00:00:00Z'));
});

test('recordOutboundCommerceEvent: D1へ永続化し、同じevent_idの再送は冪等(二重計上しない)', async () => {
  const { sqlite, db } = sqliteD1();
  const env = { PRODUCT_DB: db };
  const payload = { u: 'session-hash', r: 'q1', m: 'LOFT_JP', j: 'seed:asin:LOFT_JP' };
  await recordOutboundCommerceEvent(env, payload, '2026-08-08T00:00:00Z');
  await recordOutboundCommerceEvent(env, payload, '2026-08-08T00:00:01Z');
  const rows = sqlite.prepare('SELECT * FROM outbound_commerce_events').all();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].destination_marketplace, 'LOFT_JP');
  assert.equal(rows[0].session_id, 'session-hash');
});

test('recordOutboundCommerceEvent: D1エラーは握りつぶされ、呼び出し元(/goリダイレクト)を止めない', async () => {
  const failingDb = { prepare() { throw new Error('D1_UNAVAILABLE'); } };
  await assert.doesNotReject(recordOutboundCommerceEvent({ PRODUCT_DB: failingDb }, { u: 'h', m: 'AMAZON_JP', j: 'x' }, '2026-08-08T00:00:00Z'));
});

test('Amazon送客URLだけに現在のアソシエイトIDを付け、既存の検索条件を保つ', () => {
  const decorated = new URL(decorateAmazonAssociateDestination(
    'https://www.amazon.co.jp/dp/B000000ABC?tag=old-tag-22&ref_=test',
    'hoshilu00-22'
  ));
  assert.equal(decorated.searchParams.get('tag'), 'hoshilu00-22');
  assert.equal(decorated.searchParams.get('ref_'), 'test');
  assert.equal(
    new URL(decorateAmazonAssociateDestination(
      'https://www.amazon.co.jp/%E5%95%86%E5%93%81%E5%90%8D/dp/B000000ABC?tag=old-tag-22',
      'hoshilu00-22'
    )).searchParams.get('tag'),
    'hoshilu00-22'
  );
  assert.equal(
    decorateAmazonAssociateDestination('https://search.rakuten.co.jp/search/mall/test/', 'hoshilu00-22'),
    'https://search.rakuten.co.jp/search/mall/test/'
  );
  // 2026-08-17: セール系ページもタグ付け対象になった。HOSHILU自身のサイトから
  // 出ていく送客なので、他人のタグが載っていてもHOSHILUのタグへ差し替える
  // (/dp と同じ扱い)。これが無いと、Amazonのセールページへ何件送客しても
  // 適格販売にならない。
  assert.equal(
    new URL(decorateAmazonAssociateDestination(
      'https://www.amazon.co.jp/deals?tag=other-22', 'hoshilu00-22'
    )).searchParams.get('tag'),
    'hoshilu00-22'
  );
  assert.equal(
    new URL(decorateAmazonAssociateDestination(
      'https://www.amazon.co.jp/gp/goldbox', 'hoshilu00-22'
    )).searchParams.get('tag'),
    'hoshilu00-22'
  );
  // amazon.com は対象外のまま。アソシエイトは国ごとに別アカウントで、
  // JP用タグ(hoshilu00-22)を .com へ付けても報酬は発生しないため。
  assert.equal(
    decorateAmazonAssociateDestination('https://www.amazon.com/dp/B000000ABC?tag=other-20', 'hoshilu00-22'),
    'https://www.amazon.com/dp/B000000ABC?tag=other-20'
  );
  assert.equal(
    decorateAmazonAssociateDestination('https://www.amazon.com/deals', 'hoshilu00-22'),
    'https://www.amazon.com/deals'
  );
  assert.equal(
    new URL(decorateAmazonAssociateDestination(
      'https://www.amazon.co.jp/s?k=humidifier&tag=other-22', ''
    )).searchParams.has('tag'),
    false
  );
});

test('v4.3項目27: GET /go は既存どおり302リダイレクトしつつ、送客イベントも記録する', async () => {
  const { sqlite, db } = sqliteD1();
  const secret = 'l'.repeat(32);
  const token = await createTrackToken({
    u: 'session-hash-xyz', r: 'query-intent-999', a: 'B000000ABC', d: 'https://amazon.co.jp/dp/B000000ABC',
    exp: Math.floor(Date.now() / 1000) + 3600, j: 'seed:B000000ABC:AMAZON_JP', c: 'PWA', m: 'AMAZON_JP'
  }, secret);
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => Response.json({ ok: true, result: {} });
  try {
    const request = new Request(`https://hoshilu.app/go?token=${encodeURIComponent(token)}`);
    const env = {
      LINK_SIGNING_SECRET: secret,
      AMAZON_ASSOCIATE_TAG: 'hoshilu00-22',
      GAS_BACKEND_URL: 'https://script.google.com/macros/s/test-deployment/exec',
      GAS_BRIDGE_SECRET: 'g'.repeat(32),
      PRODUCT_DB: db
    };
    const waitUntilPromises = [];
    const context = { waitUntil: (p) => waitUntilPromises.push(p) };
    const response = await worker.fetch(request, env, context);
    assert.equal(response.status, 302);
    assert.equal(response.headers.get('location'), 'https://amazon.co.jp/dp/B000000ABC?tag=hoshilu00-22');
    await Promise.all(waitUntilPromises);
    const rows = sqlite.prepare('SELECT * FROM outbound_commerce_events').all();
    assert.equal(rows.length, 1);
    assert.equal(rows[0].destination_marketplace, 'AMAZON_JP');
    assert.equal(rows[0].search_intent_id, 'query-intent-999');
    assert.equal(rows[0].session_id, 'session-hash-xyz');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

// 2026-10-31: 商品ページ（SEO）の「楽天市場で買う」をクローラが 7 日で 756 回辿り、送客に数えられていた。
test('名乗っているクローラの /go はリダイレクトだけ返し、送客・計測には数えない。robots.txt と nofollow でも辿らせない', async () => {
  const { sqlite, db } = sqliteD1();
  const secret = 'b'.repeat(32);
  const token = await createTrackToken({
    u: '', r: 'seo-intent', a: 'shop:10001', d: 'https://item.rakuten.co.jp/shop/10001/',
    exp: Math.floor(Date.now() / 1000) + 3600, j: 'shop:10001:RAKUTEN_JP:seo', c: 'PWA', m: 'RAKUTEN_JP'
  }, secret);
  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (...args) => { calls.push(args); return Response.json({ ok: true, result: {} }); };
  try {
    const env = { LINK_SIGNING_SECRET: secret, GAS_BACKEND_URL: 'https://script.google.com/macros/s/test-deployment/exec', GAS_BRIDGE_SECRET: 'g'.repeat(32), PRODUCT_DB: db };
    const pending = [];
    const context = { waitUntil: (p) => pending.push(p) };
    const bot = await worker.fetch(new Request(`https://hoshilu.app/go?token=${encodeURIComponent(token)}`, {
      headers: { 'user-agent': 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)' }
    }), env, context);
    assert.equal(bot.status, 302);
    assert.equal(bot.headers.get('location'), 'https://item.rakuten.co.jp/shop/10001/');
    await Promise.all(pending);
    assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM outbound_commerce_events').get().n, 0);
    assert.equal(calls.length, 0, 'GAS の計測も呼ばない');
    const human = await worker.fetch(new Request(`https://hoshilu.app/go?token=${encodeURIComponent(token)}`, {
      headers: { 'user-agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' }
    }), env, context);
    assert.equal(human.status, 302);
    await Promise.all(pending);
    assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM outbound_commerce_events').get().n, 1, '人のクリックは今までどおり数える');
  } finally {
    globalThis.fetch = originalFetch;
  }
  const robots = readFileSync(new URL('../public/robots.txt', import.meta.url), 'utf8');
  assert.match(robots, /^Disallow: \/go$/mu);
  const detail = readFileSync(new URL('../src/product-detail.mjs', import.meta.url), 'utf8');
  assert.match(detail, /class="product-buy" href="\$\{esc\(buyUrl\)\}" rel="nofollow sponsored noopener noreferrer"/u);
});

// 2026-09-02: /go経由の商品リンクもバリューコマース提携モールなら
// referral URLで包んで収益化する(フロント直リンクのLinkSwitchと対)。
test('提携済みモールの/go先はバリューコマースreferralで包まれ、元URLを完全保持する', () => {
  const wrapped = new URL(decorateValueCommerceDestination(
    'https://www.qoo10.jp/g/123456?banner=abc', '3779199', '892690168'
  ));
  assert.equal(wrapped.origin, 'https://ck.jp.ap.valuecommerce.com');
  assert.equal(wrapped.pathname, '/servlet/referral');
  assert.equal(wrapped.searchParams.get('sid'), '3779199');
  assert.equal(wrapped.searchParams.get('pid'), '892690168');
  assert.equal(wrapped.searchParams.get('vc_url'), 'https://www.qoo10.jp/g/123456?banner=abc');
  const yahoo = new URL(decorateValueCommerceDestination(
    'https://store.shopping.yahoo.co.jp/example/item123.html', '3779199', '892690168'
  ));
  assert.equal(yahoo.searchParams.get('vc_url'), 'https://store.shopping.yahoo.co.jp/example/item123.html');
});

// 2026-09-18 大隆さん決定「シーインもやろう」: SHEIN(jp.shein.com)を提携モールに追加。
// バリューコマース管理画面で提携承認済みになってから有効化する(未提携ならクリック無効)。
test('SHEINの/go先もバリューコマースreferralで包まれる', () => {
  const destination = 'https://jp.shein.com/pdsearch/%E3%83%96%E3%83%A9%E3%82%A6%E3%82%B9/?sort=price_asc';
  const wrapped = new URL(decorateValueCommerceDestination(destination, '3779199', '892690168'));
  assert.equal(wrapped.origin, 'https://ck.jp.ap.valuecommerce.com');
  assert.equal(wrapped.searchParams.get('vc_url'), destination);
  assert.equal(
    decorateValueCommerceDestination('https://jp.shein.com.evil.example/x', '3779199', '892690168'),
    'https://jp.shein.com.evil.example/x'
  );
});

test('承認済み楽天の直リンクだけを包み、既存の楽天アフィリエイトURLは保持する', () => {
  for (const destination of [
    'https://search.rakuten.co.jp/search/mall/test/',
    'https://item.rakuten.co.jp/example/item-123/'
  ]) {
    const wrapped = new URL(decorateValueCommerceDestination(destination, '3779199', '892690168'));
    assert.equal(wrapped.origin, 'https://ck.jp.ap.valuecommerce.com');
    assert.equal(wrapped.searchParams.get('vc_url'), destination);
  }
  const officialAffiliateUrl = 'https://hb.afl.rakuten.co.jp/hgc/example/?pc=https%3A%2F%2Fitem.rakuten.co.jp%2Fexample%2Fitem-123%2F';
  assert.equal(
    decorateValueCommerceDestination(officialAffiliateUrl, '3779199', '892690168'),
    officialAffiliateUrl
  );
  assert.equal(
    decorateValueCommerceDestination('https://search.rakuten.co.jp.evil.example/search/mall/test/', '3779199', '892690168'),
    'https://search.rakuten.co.jp.evil.example/search/mall/test/'
  );
});

test('対象外のリンクはバリューコマースreferralで包まない', () => {
  // Amazonは別プログラム(タグ方式)なので包まない。
  assert.equal(
    decorateValueCommerceDestination('https://amazon.co.jp/dp/B000000ABC?tag=hoshilu00-22', '3779199', '892690168'),
    'https://amazon.co.jp/dp/B000000ABC?tag=hoshilu00-22'
  );
  // 設定不備(sid/pidが数値でない・空)の場合は素通りして送客自体は止めない。
  assert.equal(
    decorateValueCommerceDestination('https://www.qoo10.jp/g/1', '', ''),
    'https://www.qoo10.jp/g/1'
  );
  assert.equal(
    decorateValueCommerceDestination('https://www.qoo10.jp/g/1', 'abc', '892690168'),
    'https://www.qoo10.jp/g/1'
  );
  // https以外・不正URLも素通り。
  assert.equal(
    decorateValueCommerceDestination('http://www.qoo10.jp/g/1', '3779199', '892690168'),
    'http://www.qoo10.jp/g/1'
  );
  // 偽装ドメイン(qoo10.jp.evil.example)は包まない。
  assert.equal(
    decorateValueCommerceDestination('https://qoo10.jp.evil.example/g/1', '3779199', '892690168'),
    'https://qoo10.jp.evil.example/g/1'
  );
});

test('GET /go はQoo10先をバリューコマースreferral経由で302し、送客イベントも従来どおり記録する', async () => {
  const { sqlite, db } = sqliteD1();
  const secret = 'l'.repeat(32);
  const token = await createTrackToken({
    u: 'session-hash-vc1', r: 'query-intent-vc1', a: 'Q000000001', d: 'https://www.qoo10.jp/g/123456',
    exp: Math.floor(Date.now() / 1000) + 3600, j: 'seed:Q000000001:QOO10_JP', c: 'PWA', m: 'QOO10_JP'
  }, secret);
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => Response.json({ ok: true, result: {} });
  try {
    const request = new Request(`https://hoshilu.app/go?token=${encodeURIComponent(token)}`);
    const env = {
      LINK_SIGNING_SECRET: secret,
      AMAZON_ASSOCIATE_TAG: 'hoshilu00-22',
      VC_SID: '3779199',
      VC_PID: '892690168',
      VC_GO_REFERRAL_ENABLED: 'true',
      GAS_BACKEND_URL: 'https://script.google.com/macros/s/test-deployment/exec',
      GAS_BRIDGE_SECRET: 'g'.repeat(32),
      PRODUCT_DB: db
    };
    const waitUntilPromises = [];
    const context = { waitUntil: (p) => waitUntilPromises.push(p) };
    const response = await worker.fetch(request, env, context);
    assert.equal(response.status, 302);
    const location = new URL(response.headers.get('location'));
    assert.equal(location.origin, 'https://ck.jp.ap.valuecommerce.com');
    assert.equal(location.searchParams.get('sid'), '3779199');
    assert.equal(location.searchParams.get('pid'), '892690168');
    assert.equal(location.searchParams.get('vc_url'), 'https://www.qoo10.jp/g/123456');
    await Promise.all(waitUntilPromises);
    const rows = sqlite.prepare('SELECT * FROM outbound_commerce_events').all();
    assert.equal(rows.length, 1);
    assert.equal(rows[0].destination_marketplace, 'QOO10_JP');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('VC_GO_REFERRAL_ENABLEDがtrue以外なら/goは従来どおり直接リダイレクトする', async () => {
  const { db } = sqliteD1();
  const secret = 'l'.repeat(32);
  const token = await createTrackToken({
    u: 'session-hash-vc2', r: 'query-intent-vc2', a: 'Q000000002', d: 'https://www.qoo10.jp/g/654321',
    exp: Math.floor(Date.now() / 1000) + 3600, j: 'seed:Q000000002:QOO10_JP', c: 'PWA', m: 'QOO10_JP'
  }, secret);
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => Response.json({ ok: true, result: {} });
  try {
    const env = {
      LINK_SIGNING_SECRET: secret,
      AMAZON_ASSOCIATE_TAG: 'hoshilu00-22',
      VC_SID: '3779199',
      VC_PID: '892690168',
      VC_GO_REFERRAL_ENABLED: 'false',
      GAS_BACKEND_URL: 'https://script.google.com/macros/s/test-deployment/exec',
      GAS_BRIDGE_SECRET: 'g'.repeat(32),
      PRODUCT_DB: db
    };
    const context = { waitUntil: () => {} };
    const response = await worker.fetch(new Request(`https://hoshilu.app/go?token=${encodeURIComponent(token)}`), env, context);
    assert.equal(response.status, 302);
    assert.equal(response.headers.get('location'), 'https://www.qoo10.jp/g/654321');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('楽天専用フラグは楽天の直リンクだけをreferralで包み、Qoo10には影響しない', async () => {
  const { db } = sqliteD1();
  const secret = 'r'.repeat(32);
  const makeToken = (marketplace, destination, itemId) => createTrackToken({
    u: 'session-hash-rakuten-vc', r: 'query-intent-rakuten-vc', a: itemId, d: destination,
    exp: Math.floor(Date.now() / 1000) + 3600, j: `seed:${itemId}:${marketplace}`, c: 'PWA', m: marketplace
  }, secret);
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => Response.json({ ok: true, result: {} });
  try {
    const env = {
      LINK_SIGNING_SECRET: secret,
      AMAZON_ASSOCIATE_TAG: 'hoshilu00-22',
      VC_SID: '3779199',
      VC_PID: '892690168',
      VC_GO_REFERRAL_ENABLED: 'false',
      VC_RAKUTEN_GO_REFERRAL_ENABLED: 'true',
      GAS_BACKEND_URL: 'https://script.google.com/macros/s/test-deployment/exec',
      GAS_BRIDGE_SECRET: 'g'.repeat(32),
      PRODUCT_DB: db
    };
    const context = { waitUntil: () => {} };
    const rakutenUrl = 'https://search.rakuten.co.jp/search/mall/%E9%9D%B4/';
    const rakutenResponse = await worker.fetch(new Request(
      `https://hoshilu.app/go?token=${encodeURIComponent(await makeToken('RAKUTEN_JP', rakutenUrl, 'R000000001'))}`
    ), env, context);
    const rakutenLocation = new URL(rakutenResponse.headers.get('location'));
    assert.equal(rakutenLocation.origin, 'https://ck.jp.ap.valuecommerce.com');
    assert.equal(rakutenLocation.searchParams.get('vc_url'), rakutenUrl);

    const qoo10Url = 'https://www.qoo10.jp/g/7654321';
    const qoo10Response = await worker.fetch(new Request(
      `https://hoshilu.app/go?token=${encodeURIComponent(await makeToken('QOO10_JP', qoo10Url, 'Q000000003'))}`
    ), env, context);
    assert.equal(qoo10Response.headers.get('location'), qoo10Url);

    const mismatchedResponse = await worker.fetch(new Request(
      `https://hoshilu.app/go?token=${encodeURIComponent(await makeToken('RAKUTEN_JP', qoo10Url, 'Q000000004'))}`
    ), env, context);
    assert.equal(mismatchedResponse.headers.get('location'), qoo10Url);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('楽天専用フラグでも楽天APIの既存アフィリエイトURLは二重に包まない', async () => {
  const { db } = sqliteD1();
  const secret = 'r'.repeat(32);
  const affiliateUrl = 'https://hb.afl.rakuten.co.jp/hgc/example/?pc=https%3A%2F%2Fitem.rakuten.co.jp%2Fexample%2Fitem-123%2F';
  const token = await createTrackToken({
    u: 'session-hash-rakuten-affiliate', r: 'query-intent-rakuten-affiliate', a: 'R000000002', d: affiliateUrl,
    exp: Math.floor(Date.now() / 1000) + 3600, j: 'seed:R000000002:RAKUTEN_JP', c: 'PWA', m: 'RAKUTEN_JP'
  }, secret);
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => Response.json({ ok: true, result: {} });
  try {
    const response = await worker.fetch(new Request(`https://hoshilu.app/go?token=${encodeURIComponent(token)}`), {
      LINK_SIGNING_SECRET: secret,
      AMAZON_ASSOCIATE_TAG: 'hoshilu00-22',
      VC_SID: '3779199',
      VC_PID: '892690168',
      VC_GO_REFERRAL_ENABLED: 'false',
      VC_RAKUTEN_GO_REFERRAL_ENABLED: 'true',
      GAS_BACKEND_URL: 'https://script.google.com/macros/s/test-deployment/exec',
      GAS_BRIDGE_SECRET: 'g'.repeat(32),
      PRODUCT_DB: db
    }, { waitUntil: () => {} });
    assert.equal(response.headers.get('location'), affiliateUrl);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

// 2026-11-16: pid は広告主ごと。VC_GO_REFERRAL_PIDS（ドメイン:pid）のモールだけ、そのモールの pid で包む
test('VC_GO_REFERRAL_PIDS のモールだけ、そのモールの pid で referral に包む（共通 pid は使わない）', async () => {
  const { db } = sqliteD1();
  const secret = 'h'.repeat(32);
  const makeToken = (marketplace, destination, itemId) => createTrackToken({
    u: 'session-hash-vc-pids', r: 'query-intent-vc-pids', a: itemId, d: destination,
    exp: Math.floor(Date.now() / 1000) + 3600, j: `seed:${itemId}:${marketplace}`, c: 'PWA', m: marketplace
  }, secret);
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => Response.json({ ok: true, result: {} });
  try {
    const env = {
      LINK_SIGNING_SECRET: secret, AMAZON_ASSOCIATE_TAG: 'hoshilu00-22', VC_SID: '3779199', VC_PID: '892690168',
      VC_GO_REFERRAL_ENABLED: 'false', VC_RAKUTEN_GO_REFERRAL_ENABLED: 'false',
      VC_GO_REFERRAL_PIDS: 'shopping.yahoo.co.jp:892749632, evil.example:123, hands.net:abc',
      GAS_BACKEND_URL: 'https://script.google.com/macros/s/test-deployment/exec', GAS_BRIDGE_SECRET: 'g'.repeat(32), PRODUCT_DB: db
    };
    const go = async (m, d, id) => (await worker.fetch(new Request(`https://hoshilu.app/go?token=${encodeURIComponent(await makeToken(m, d, id))}`), env, { waitUntil: () => {} })).headers.get('location');
    const yahoo = 'https://store.shopping.yahoo.co.jp/kscojp/1121834584.html';
    const yahooLocation = new URL(await go('YAHOO_JP', yahoo, 'Y1'));
    assert.equal(yahooLocation.origin, 'https://ck.jp.ap.valuecommerce.com');
    assert.equal(yahooLocation.searchParams.get('pid'), '892749632', 'Yahoo! は Yahoo! の pid');
    assert.equal(yahooLocation.searchParams.get('sid'), '3779199');
    assert.equal(yahooLocation.searchParams.get('vc_url'), yahoo);
    // pid が書かれていないモールは直リンクのまま（共通 pid で包まない）
    assert.equal(await go('QOO10_JP', 'https://www.qoo10.jp/g/1', 'Q1'), 'https://www.qoo10.jp/g/1');
    assert.equal(await go('HANDS_JP', 'https://hands.net/goods/1/', 'H1'), 'https://hands.net/goods/1/', 'pid が数字でない設定は無視');
    // 提携一覧に無い・偽装・http・空設定は包まない
    assert.equal(valueCommercePidForHost('https://evil.example/x', env.VC_GO_REFERRAL_PIDS), '');
    assert.equal(valueCommercePidForHost('https://shopping.yahoo.co.jp.evil.example/x', env.VC_GO_REFERRAL_PIDS), '');
    assert.equal(valueCommercePidForHost('http://store.shopping.yahoo.co.jp/a', env.VC_GO_REFERRAL_PIDS), '');
    assert.equal(valueCommercePidForHost(yahoo, ''), '');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

// 2026-11-16: 楽天の直リンクは楽天市場販促プログラム専用 pid（VC_RAKUTEN_PID）で包む。hb.afl は包まない
test('VC_RAKUTEN_PID があれば楽天の検索・商品の直リンクだけを楽天専用 pid で包む', async () => {
  const { db } = sqliteD1();
  const secret = 'k'.repeat(32);
  const makeToken = (marketplace, destination, itemId) => createTrackToken({
    u: 'session-hash-vc-rakuten-pid', r: 'query-intent-vc-rakuten-pid', a: itemId, d: destination,
    exp: Math.floor(Date.now() / 1000) + 3600, j: `seed:${itemId}:${marketplace}`, c: 'PWA', m: marketplace
  }, secret);
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => Response.json({ ok: true, result: {} });
  try {
    const env = {
      LINK_SIGNING_SECRET: secret, AMAZON_ASSOCIATE_TAG: 'hoshilu00-22', VC_SID: '3779199', VC_PID: '892690168',
      VC_GO_REFERRAL_ENABLED: 'false', VC_RAKUTEN_GO_REFERRAL_ENABLED: 'false', VC_RAKUTEN_PID: '892749652',
      GAS_BACKEND_URL: 'https://script.google.com/macros/s/test-deployment/exec', GAS_BRIDGE_SECRET: 'g'.repeat(32), PRODUCT_DB: db
    };
    const go = async (m, d, id) => (await worker.fetch(new Request(`https://hoshilu.app/go?token=${encodeURIComponent(await makeToken(m, d, id))}`), env, { waitUntil: () => {} })).headers.get('location');
    const search = 'https://search.rakuten.co.jp/search/mall/anua/';
    const location = new URL(await go('RAKUTEN_JP', search, 'R1'));
    assert.equal(location.origin, 'https://ck.jp.ap.valuecommerce.com');
    assert.equal(location.searchParams.get('pid'), '892749652');
    assert.equal(location.searchParams.get('vc_url'), search);
    const afl = 'https://hb.afl.rakuten.co.jp/hgc/example/?pc=https%3A%2F%2Fitem.rakuten.co.jp%2Fexample%2Fitem-1%2F';
    assert.equal(await go('RAKUTEN_JP', afl, 'R2'), afl, '楽天アフィリエイトの URL は包まない');
    assert.equal(await go('QOO10_JP', 'https://www.qoo10.jp/g/1', 'Q1'), 'https://www.qoo10.jp/g/1', '楽天の pid を他モールに使わない');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

// 2026-12-28 週次 PDCA（バックログ A2）: /go 406 件に対してブラウザで押した人は 4 人。ブラウザの印（Sec-Fetch）で人と機械を分けて数える
test('/go: ブラウザで押した印（Sec-Fetch）がある通過だけを OUTBOUND_COMMERCE_CLICK、無ければ別の種類で記録する', async () => {
  const { isBrowserNavigation, OUTBOUND_EVENT_NO_BROWSER_SIGNAL } = await import('../src/outbound-commerce-event.mjs');
  const h = (o) => new Headers(o);
  assert.equal(isBrowserNavigation(h({ 'sec-fetch-mode': 'navigate', 'sec-fetch-site': 'same-origin' })), true, 'ホシルのページから押した');
  assert.equal(isBrowserNavigation(h({ 'sec-fetch-mode': 'navigate', 'sec-fetch-site': 'cross-site', 'sec-fetch-user': '?1' })), true, 'LINE などから利用者が押した');
  assert.equal(isBrowserNavigation(h({})), false, '印なし（名乗らない機械の多く）');
  assert.equal(isBrowserNavigation(h({ 'sec-fetch-mode': 'no-cors', 'sec-fetch-site': 'same-origin' })), false, '画像などの読み込み');
  assert.equal(buildOutboundCommerceEvent({ u: 'h', m: 'RAKUTEN_JP', j: 'a' }, '2026-12-28T00:00:00Z').event_type, 'OUTBOUND_COMMERCE_CLICK', '既定は今までと同じ');
  assert.equal(buildOutboundCommerceEvent({ u: 'h', m: 'RAKUTEN_JP', j: 'b' }, '2026-12-28T00:00:00Z', { browser: false }).event_type, OUTBOUND_EVENT_NO_BROWSER_SIGNAL);
  const index = readFileSync(new URL('../src/index.mjs', import.meta.url), 'utf8');
  assert.match(index, /recordOutboundCommerceEvent\(env, payload, occurredAt, \{ browser: isBrowserNavigation\(request\.headers\) \}\)/u);
});
