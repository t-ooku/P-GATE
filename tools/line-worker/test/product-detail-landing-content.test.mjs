import test from 'node:test';
import assert from 'node:assert/strict';
import { productDetailSigner, productDetailLandingContent, verifyTrackToken } from '../src/index.mjs';
import { buildOutboundCommerceEvent } from '../src/outbound-commerce-event.mjs';

// 2026-12-19 統括メモ（受信箱 2026-12-17-cowork-auto-product-reels.md「計測の穴」）:
// 商品ページからの購入先クリックに、商品のキーと着地の utm_content を残す（新しい行から）。
const env = { LINK_SIGNING_SECRET: 'test-secret-for-landing-content' };
const tokenOf = (link) => new URL(link).searchParams.get('token');

test('商品詳細の購入先リンク: API の c= の utm_content を event_id に残す（商品のキーも入る）', async () => {
  const url = new URL('https://hoshilu.app/api/product?key=RAKUTEN%3Amypita%3A10009327&s=abc&c=20261219');
  const link = await productDetailSigner(url, env)({ d: 'https://item.rakuten.co.jp/mypita/10009327/', m: 'RAKUTEN_JP', j: 'RAKUTEN:mypita:10009327:RAKUTEN_JP' });
  const payload = await verifyTrackToken(tokenOf(link), env.LINK_SIGNING_SECRET);
  assert.equal(payload.so, 'PRODUCT_DETAIL');
  const event = buildOutboundCommerceEvent(payload, '2026-12-19T05:00:00Z');
  assert.match(event.event_id, /^[0-9a-f-]{36}:RAKUTEN:mypita:10009327:RAKUTEN_JP:c=20261219:OUTBOUND_COMMERCE$/u);
  assert.equal(event.source_marketplace, 'PRODUCT_DETAIL');
});

test('商品詳細の購入先リンク: 本文の SEO ボタンはページの utm_content を使い、無ければ今までどおり', async () => {
  const page = new URL('https://hoshilu.app/product?key=RAKUTEN%3Aa%3A1&utm_source=instagram&utm_content=20261219');
  const seo = await verifyTrackToken(tokenOf(await productDetailSigner(page, env)({ d: 'https://item.rakuten.co.jp/a/1/', m: 'RAKUTEN_JP', j: 'RAKUTEN:a:1:RAKUTEN_JP:seo' })), env.LINK_SIGNING_SECRET);
  assert.match(seo.j, /:RAKUTEN:a:1:RAKUTEN_JP:seo:c=20261219$/u);
  const plain = await verifyTrackToken(tokenOf(await productDetailSigner(new URL('https://hoshilu.app/api/product?key=RAKUTEN%3Aa%3A1'), env)({ d: 'https://item.rakuten.co.jp/a/1/', m: 'RAKUTEN_JP', j: 'RAKUTEN:a:1:RAKUTEN_JP' })), env.LINK_SIGNING_SECRET);
  assert.match(plain.j, /^[0-9a-f-]{36}:RAKUTEN:a:1:RAKUTEN_JP$/u, 'utm_content が無い時は形を変えない');
});

test('着地の utm_content は英数字・_・.・- だけ、40 文字まで（検索文や記号は残さない）', () => {
  assert.equal(productDetailLandingContent('20261219'), '20261219');
  assert.equal(productDetailLandingContent('hand-cream_20261211'), 'hand-cream_20261211');
  assert.equal(productDetailLandingContent('<script>:x y'), 'scriptxy');
  assert.equal(productDetailLandingContent('リファ'), '');
  assert.equal(productDetailLandingContent('a'.repeat(60)).length, 40);
  assert.equal(productDetailLandingContent(null), '');
});
