import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GO_RATE_RULES, goRateExceeded, goRateLimitedResponse } from '../src/outbound-rate-guard.mjs';

// 2026-12-17 大隆さん「A: 楽天のアカウントを守るのを優先して」（12/16 に自動操作で /go が 390 回・楽天のクリック 281 件）
function fakeCache() {
  const store = new Map();
  return {
    store,
    async match(request) { const body = store.get(request.url); return body === undefined ? undefined : new Response(body); },
    async put(request, response) { store.set(request.url, await response.text()); }
  };
}
const req = (ip) => new Request('https://hoshilu.app/go?token=x', { headers: ip ? { 'cf-connecting-ip': ip } : {} });

test('/go の連続押下: 同じ接続元は 10 分に 20 回まで。21 回目から止め、別の接続元・次の 10 分は止めない', async () => {
  const cache = fakeCache();
  const now = Date.parse('2026-12-16T10:40:00Z');
  const results = [];
  for (let i = 0; i < 25; i += 1) results.push(await goRateExceeded(req('203.0.113.9'), { cache, now: now + i * 6000, secret: 's' }));
  assert.deepEqual(results.map((value, index) => [index + 1, value]).filter(([, value]) => value).map(([n]) => n), [21, 22, 23, 24, 25]);
  assert.equal(await goRateExceeded(req('198.51.100.7'), { cache, now, secret: 's' }), false, '別の接続元は数えない');
  assert.equal(await goRateExceeded(req('203.0.113.9'), { cache, now: now + GO_RATE_RULES.windowMs, secret: 's' }), false, '次の 10 分は 0 から');
  assert.ok([...cache.store.keys()].every((key) => !key.includes('203.0.113.9')), 'IP をそのまま置かない');
});

test('/go の連続押下: 接続元が分からない・キャッシュが無い・止める設定の時は止めない', async () => {
  const cache = fakeCache();
  for (let i = 0; i < 30; i += 1) assert.equal(await goRateExceeded(req(''), { cache }), false);
  assert.equal(await goRateExceeded(req('203.0.113.9'), { cache: null }), false);
  const broken = { async match() { throw new Error('x'); }, async put() {} };
  assert.equal(await goRateExceeded(req('203.0.113.9'), { cache: broken }), false, 'キャッシュの失敗で購入先へのリンクを止めない');
  const busy = fakeCache();
  for (let i = 0; i < 30; i += 1) await goRateExceeded(req('203.0.113.9'), { cache: busy, now: 0 });
  assert.equal(await goRateExceeded(req('203.0.113.9'), { cache: busy, now: 0, disabled: true }), false);
});

test('/go の連続押下: 止めた時は 429 の「少し待ってください」（購入先の URL を出さない・索引させない）', async () => {
  const response = goRateLimitedResponse();
  assert.equal(response.status, 429);
  assert.equal(response.headers.get('retry-after'), '600');
  assert.equal(response.headers.get('cache-control'), 'no-store');
  const html = await response.text();
  assert.match(html, /少し待ってください/);
  assert.doesNotMatch(html, /rakuten|amazon|valuecommerce/iu);
  // 計測・送客料の消化・リダイレクトより前に判定する
  const source = readFileSync(new URL('../src/index.mjs', import.meta.url), 'utf8');
  const handler = source.slice(source.indexOf('async function handleRedirect'), source.indexOf('function redactSearchPersonalData'));
  assert.ok(handler.indexOf('goRateExceeded(') > 0 && handler.indexOf('goRateExceeded(') < handler.indexOf('isCrawlerUserAgent('));
  assert.ok(handler.indexOf('goRateExceeded(') < handler.indexOf('recordOutboundCommerceEvent('));
});
