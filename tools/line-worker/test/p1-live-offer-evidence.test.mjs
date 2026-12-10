import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { searchRakutenMarketplace, normalizeRakutenItems } from '../src/rakuten-marketplace-api.mjs';
import { searchYahooShopping, normalizeYahooShoppingItems } from '../src/yahoo-shopping-api.mjs';
import { mergeVerifiedJanCandidates, verifiedSameJanComparisonOffers, comparisonEvidenceSummary } from '../src/rakuten-jan-bridge.mjs';
import { sanitizePublicCandidate, decoratePwaResult } from '../src/index.mjs';
import { unifyResults } from '../src/unified-results.mjs';

const jan = '4901234567894'; // Synthetic valid fixture, not the products' real JAN.
const title = 'Isntree 超低分子ヒアルロン酸トナー 300ml';
const date = '2026-11-29T10:00:00.000Z', at = Date.parse(date);
const rawR = { itemName: title, itemCaption: `JAN ${jan}`, itemPrice: 1799, availability: 1,
  itemUrl: 'https://item.rakuten.co.jp/qa-fixture/toner/', itemCode: 'qa-fixture:toner' };
const rawY = { name: title, janCode: jan, inStock: true, price: 1899,
  url: 'https://store.shopping.yahoo.co.jp/qa-fixture/toner.html' };
const r = (over = {}) => normalizeRakutenItems({ items: [{ ...rawR, ...over }] }, { observedAt: date })[0];
const y = (over = {}) => normalizeYahooShoppingItems({ hits: [{ ...rawY, ...over }] }, { observedAt: date })[0];

test('ordinary API responses carry actual receipt time even with C-1 disabled; normalization alone invents none', async () => {
  const start = Date.now();
  const [rakuten] = await searchRakutenMarketplace({ RAKUTEN_APPLICATION_ID: 'fixture', RAKUTEN_ACCESS_KEY: 'fixture' }, title,
    async () => Response.json({ items: [rawR] }));
  const [yahoo] = await searchYahooShopping({ YAHOO_SHOPPING_CLIENT_ID: 'fixture' }, title,
    async () => Response.json({ hits: [rawY] }), { captureJanEvidence: false });
  for (const candidate of [rakuten, yahoo]) {
    const time = Date.parse(candidate.offers[0].observed_at);
    assert.ok(time >= start && time <= Date.now());
    assert.equal(candidate.offers[0].jan, jan);
    const clean = sanitizePublicCandidate(candidate);
    assert.equal(clean.offers[0].observed_at, candidate.offers[0].observed_at);
  }
  assert.equal(normalizeRakutenItems({ items: [rawR] })[0].offers[0].observed_at, undefined);
  assert.equal(normalizeYahooShoppingItems({ hits: [rawY] })[0].offers[0].observed_at, undefined);
});

test('ordinary catalog evidence can form a two-mall comparison without a lookup or input mutation', () => {
  for (const name of [title, 'VT リードルショット300 50ml']) {
    const source = [r({ itemName: name }), y({ name })];
    const merged = mergeVerifiedJanCandidates(source, at);
    assert.equal(source[1].offers.length, 1);
    const offers = verifiedSameJanComparisonOffers(merged[1], at);
    assert.deepEqual(offers.map(o => [o.marketplace, o.price]), [['RAKUTEN_JP', 1799], ['YAHOO_JP', 1899]]);
    assert.equal(mergeVerifiedJanCandidates(merged, at)[1].offers.length, 2, 'idempotent');
  }
});

test('missing, invalid or shared JAN, selectable variants, sets and capacity conflicts never qualify', () => {
  const invalid = [
    { itemCaption: '' }, { itemCaption: 'JAN 0000000000000' },
    { itemCaption: `JAN ${jan} 4582356615597` },
    { catchcopy: '容量を選択してください' }, { itemName: title + ' 2個セット' },
    { itemName: title.replace('300ml', '200ml') },
    { availability: undefined }, { availability: 0 }
  ];
  for (const changed of invalid) {
    const merged = mergeVerifiedJanCandidates([r(changed), y()], at);
    assert.deepEqual(verifiedSameJanComparisonOffers(merged[1], at), [], JSON.stringify(changed));
  }
  for (const changed of [{ inStock: undefined }, { inStock: false }, { janCode: '0000000000000' }, { description: 'タイプを選択' }]) {
    const merged = mergeVerifiedJanCandidates([r(), y(changed)], at);
    assert.deepEqual(verifiedSameJanComparisonOffers(merged[1], at), []);
  }
});

test('absent, stale and future price timestamps, search URLs and unknown stock remain rejected', () => {
  for (const changed of [
    { observed_at: undefined }, { observed_at: '2026-11-27T09:59:59Z' },
    { observed_at: '2026-11-29T10:00:01Z' }, { stock_status: 'UNKNOWN' },
    { product_url: 'https://search.rakuten.co.jp/search/mall/toner/' }, { source: 'AI_ESTIMATE' }
  ]) {
    const candidate = r(); candidate.offers[0] = { ...candidate.offers[0], ...changed };
    const merged = mergeVerifiedJanCandidates([candidate, y()], at);
    assert.deepEqual(verifiedSameJanComparisonOffers(merged[1], at), []);
  }
  const sameMall = { ...y(), offers: [y().offers[0], { ...y().offers[0], price: 1700 }] };
  assert.deepEqual(verifiedSameJanComparisonOffers(sameMall, at), []);
});

test('the unified card uses item price even when shipping reverses totals; total-only stays unknown', () => {
  const candidate = { display_name: title, offers: [{ ...r().offers[0], price: 1799, total_cost: 2800,
    shipping_fee: 1001, shipping_fee_confirmed: true, tracking_url: 'https://hoshilu.app/go?token=fixture' }] };
  const row = unifyResults({ query: title, candidates: [candidate] }).items[0];
  assert.equal(row.price_jpy, 1799);
  assert.equal(row.price_observed_at, date);
  candidate.offers[0].price = undefined;
  assert.equal(unifyResults({ query: title, candidates: [candidate] }).items[0].price_jpy, null);
});

test('QA summary separates missing identity, attribute mismatch and delivery without disclosing product data', () => {
  const source = mergeVerifiedJanCandidates([r(), y()], at);
  const summary = comparisonEvidenceSummary(source, at);
  assert.deepEqual(summary.by_mall.RAKUTEN_JP, { offers: 1, valid_jan: 1, in_stock: 1, fresh: 1, qualified: 1 });
  assert.equal(summary.shared_jan_pairs, 1);
  assert.equal(summary.same_sku_pairs, 1);
  assert.equal(summary.qualified_groups, 1);
  assert.equal(comparisonEvidenceSummary([r({ itemCaption: '' }), y()], at).by_mall.RAKUTEN_JP.valid_jan, 0);
  const mismatch = comparisonEvidenceSummary([r(), y({ name: title + ' 単品' })], at);
  assert.equal(mismatch.shared_jan_pairs, 1);
  assert.equal(mismatch.same_sku_pairs, 0, 'one-sided single/pack evidence remains unconfirmed');
  assert.doesNotMatch(JSON.stringify(summary), /4901234567894|Isntree|https:|qa-fixture/);
});

test('decoration signs the cheapest verified rows even when another shop is the card destination', async () => {
  const now = new Date().toISOString();
  const rakuten = (price) => ({ ...r(), record_key: `RAKUTEN:fixture:${price}`,
    offers: [{ ...r().offers[0], observed_at: now, price, product_url: `https://item.rakuten.co.jp/qa-fixture/item${price}/` }] });
  const yahoo = { ...y(), offers: [{ ...y().offers[0], observed_at: now }] };
  const result = await decoratePwaResult({ traffic_class: 'QA', candidates: [rakuten(1890), rakuten(1799), yahoo] },
    new Request('https://hoshilu.app/api/knowledge'), { LINK_SIGNING_SECRET: 'fixture' }, 'qa-fixture', title);
  const group = result.candidates.find(c => c.auto_price_comparison);
  assert.ok(group, 'a valid group must survive card destination selection');
  assert.deepEqual(group.auto_price_comparison.real.map(o => o.price), [1799, 1899]);
  assert.ok(group.auto_price_comparison.real.every(o => o.tracking_url.startsWith('https://hoshilu.app/go?token=')));
  assert.equal(group.offers.find(o => o.marketplace === 'RAKUTEN_JP').price, 1890, 'ordinary destination priority is preserved');
  assert.equal(result.unified_results.comparison_diagnostics.displayed_auto_groups, 1);
  const regular = await decoratePwaResult({ candidates: [] }, new Request('https://hoshilu.app/api/knowledge'),
    { LINK_SIGNING_SECRET: 'fixture' }, 'fixture', title);
  assert.equal(regular.unified_results.comparison_diagnostics, undefined);
});

test('a verified comparison renders above cards even when its candidate is beyond the first page; one auto event, no fetch', () => {
  class Element {
    children = []; attrs = {}; className = ''; dataset = {};
    append(...children) { this.children.push(...children); }
    replaceChildren(...children) { this.children = children; }
    addEventListener() {}
    setAttribute(key, value) { this.attrs[key] = value; }
    querySelector(selector) { return this.children.find(x => x?.className?.split(' ').includes(selector.slice(1))) || null; }
  }
  const events = [], listeners = new Map(); let fetches = 0;
  const document = { createElement: () => new Element(), querySelector: () => null,
    addEventListener: (name, fn) => listeners.set(name, fn), dispatchEvent: event => events.push(event.type) };
  const window = {};
  runInNewContext(readFileSync(new URL('../public/ai-price-comparison-ui.mjs', import.meta.url), 'utf8'), {
    document, window, fetch: () => { fetches++; throw Error('must not fetch'); },
    CustomEvent: class { constructor(type) { this.type = type; } }
  });
  const real = [r().offers[0], y().offers[0]].map((offer, i) => ({ ...offer, tracking_url: `https://hoshilu.app/go?token=${i}` }));
  const candidate = { auto_price_comparison: { mode: 'AUTO_VERIFIED_REAL', real } };
  const host = new Element(); host.append(new Element());
  window.HoshiluPriceComparison.attachAutomatic(host, [...Array(20).fill({}), candidate]);
  const list = new Element(); list.className = 'unified-list'; host.append(list);
  assert.equal(host.children[1].className, 'price-compare-inline');
  assert.equal(host.children[2], list);
  window.HoshiluPriceComparison.attach(new Element(), candidate);
  assert.equal(events.filter(x => x === 'hoshilu:price-comparison-auto-opened').length, 1);
  assert.equal(fetches, 0);
  const source = readFileSync(new URL('../public/unified-results-ui.mjs', import.meta.url), 'utf8');
  assert.ok(source.indexOf('attachAutomatic?.(host, state.candidates)') < source.indexOf('host.append(list);'));
});
