// 2026-10-02 大隆さん指示書「HOSHILUを『今ほしい人が買うためのサービス』へ再設計する」§9「商品詳細」
//
// 最重要画面。順序は 商品 → 現在価格 → 過去価格との比較 → 価格推移 → 購入先 → 購入 → 口コミ → 今買わない人へ。
// - 現在価格は、いま API に取りに行って確認できた値だけ（楽天 itemCode / Yahoo! JAN・商品コード）。取れなければ「未取得」。
// - 過去価格は price_observations（HOSHILU が自分で記録した分だけ）。記録開始日を必ず出す。将来の価格は予言しない。
// - 購入先リンクは既存の /go（署名トークン）を通す。計測・アフィリエイト・許可リストは既存と同じ。
// - 検索本文・会員IDは扱わない。
// - 2026-10-25 大隆さん「購入サイト送客を無料で100倍にする方法は？」→「初めて良い」: 記録が SEO_MIN_DAYS 日以上ある商品だけ、
//   HOSHILU が記録した価格（今いくら・30日の最安/最高・推移）を本文に入れて検索エンジンに公開する（index）。記録が足りない商品は noindex のまま。
//   本文はサーバーで組み立て（D1 だけ読む。外部 API は呼ばない）、開いたあと product-detail.mjs が最新の価格に差し替える。
import { rakutenApiConfigured, searchRakutenMarketplace } from './rakuten-marketplace-api.mjs';
import { yahooShoppingApiConfigured, searchYahooShopping } from './yahoo-shopping-api.mjs';
import { recordPriceObservations, priceHistorySummary } from './price-observations.mjs';
import { isInvalidJanProductKey, isUniqueJan } from './jan-validity.mjs';
import { latestObservation } from './line-price-watch.mjs';
import { loadSharedPriceDrops } from './owned-media.mjs';
import { renderProductMore } from './product-related.mjs';

const MALL_LABEL = { RAKUTEN_JP: '楽天市場', YAHOO_JP: 'Yahoo!ショッピング' };
const KEY_PATTERN = /^(?:RAKUTEN:[A-Za-z0-9][A-Za-z0-9_.:-]{0,145}|YAHOO:[A-Za-z0-9][A-Za-z0-9_.:-]{0,120}|JAN:\d{8}(?:\d{5})?)$/u;

// 12/20 仮想100人テスト・大隆さん ok: 見出しに販売店の宣伝文（【クーポンで最安5580円】「楽天1位」など）がそのまま出ると、
// HOSHILU が「最安」と言っているように見え、今の値段とも食い違う。かっこで囲んだ宣伝文と「最安」系の言葉を外す（途中で切らない）
const PROMO_IN_QUOTES = /OFF|％|%|円|SALE|セール|ポッキリ|クーポン|ポイント|位|最安|限定|送料無料|激安|半額/iu;
export function productDisplayName(name = '') {
  const raw = String(name || '').replace(/\s+/gu, ' ').trim();
  const text = raw
    .replace(/【[^】]*】|［[^］]*］|\[[^\]]*\]|≪[^≫]*≫|《[^》]*》|★[^★]*★|☆[^☆]*☆|◆[^◆]*◆|＼[^／]*／/gu, ' ')
    .replace(/「[^」]*」|『[^』]*』/gu, (quoted) => (PROMO_IN_QUOTES.test(quoted) ? ' ' : quoted))
    .replace(/最安値?(?:挑戦|保証)?|楽天\d+位/gu, ' ')
    .replace(/\s+/gu, ' ').trim();
  return text.length >= 4 ? text : raw;
}

// 12/20 仮想100人テスト「楽天しか出ない（Amazonと並べたい）」33人・大隆さん「Amazonも比較に入るように」:
// Amazon の値段はまだ確かめられない（Creators API の鍵が未設定）。商品ページから Amazon の検索結果へ進めるようにする。
// 検索語は JAN があれば JAN、無ければ宣伝文を外した商品名の頭の言葉（5 語・40 字まで）。値段は出さない・最安と言わない。
// タグ（アソシエイト）は /go が付ける。Amazon の商品画像は使わない。
export const AMAZON_SEARCH_NOTE = 'Amazonの値段は、HOSHILUではまだ確かめていません。同じ商品か・値段・送料を、Amazonの検索結果で確かめてください。';
export function amazonSearchQuery(name = '', key = '') {
  const jan = /^JAN:(\d{8}|\d{13})$/u.exec(String(key || ''));
  if (jan) return jan[1];
  const tokens = [];
  for (const token of productDisplayName(name).replace(/[!-/:-@[-`{-~、。・！？「」『』（）()／|｜]+/gu, ' ').split(/\s+/u)) {
    if (!token || tokens.includes(token)) continue;
    if (tokens.length >= 5 || [...tokens, token].join(' ').length > 40) break;
    tokens.push(token);
  }
  return tokens.join(' ');
}
export function amazonSearchDestination(name = '', key = '') {
  const query = amazonSearchQuery(name, key);
  if (!query) return '';
  const url = new URL('https://www.amazon.co.jp/s');
  url.searchParams.set('k', query);
  return url.toString();
}
async function signAmazonSearch(sign, name, key) {
  const destination = amazonSearchDestination(name, key);
  if (!sign || !destination) return '';
  try { return await sign({ d: destination, m: 'AMAZON_JP', j: `${key}:AMAZON_JP:search` }); } catch { return ''; }
}

export function normalizeProductKey(value) {
  const key = String(value || '').trim();
  if (!KEY_PATTERN.test(key) || /^(?:RAKUTEN|YAHOO):https?:/iu.test(key)) return '';
  return key;
}

// 2026-10-25 Codex 本番確認: `JAN:0000000000000` の記録に別々の商品（19 店舗・17 商品名）が混ざり、SSR の h1 と開いたあとの商品が入れ替わった。
// 検索エンジンに出すのは「1 つの商品を指すと言えるキー」だけ。JAN はチェックデジット一致・同一数字の並びでない・
// 店内コード（GS1 の 13 桁 02/04/2x、8 桁 0/2 始まり）でないものに限る。満たさない JAN は従来どおり noindex（ページ自体は開ける）。
export { isUniqueJan };

export function isSeoIndexableKey(key) {
  const normalized = normalizeProductKey(key);
  if (!normalized) return false;
  return normalized.startsWith('JAN:') ? isUniqueJan(normalized.slice(4)) : true;
}

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/gu, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

const json = (body, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

// いまの価格を API に確認しに行く。候補の中から record_key が一致するものだけを採用する（タイトル一致では混ぜない）。
export async function fetchCurrentProduct(env, key, fetcher = fetch) {
  let candidates = [];
  let provider = '';
  try {
    if (key.startsWith('RAKUTEN:')) {
      provider = 'RAKUTEN_JP';
      if (rakutenApiConfigured(env)) candidates = await searchRakutenMarketplace(env, '', fetcher, '', { itemCode: key.slice(8) });
    } else {
      provider = 'YAHOO_JP';
      // JAN は Yahoo! の検索語としてそのまま使える。商品コードは店舗内コードで検索できないため JAN 無しの Yahoo! 商品は未取得になり得る。
      const query = key.startsWith('JAN:') ? key.slice(4) : '';
      if (query && yahooShoppingApiConfigured(env)) candidates = await searchYahooShopping(env, query, fetcher);
    }
  } catch {
    return { provider, status: 'API_FAILURE', candidates: [] };
  }
  const matched = candidates.filter((candidate) => String(candidate?.record_key || '') === key);
  return { provider, status: matched.length ? 'OK' : 'NOT_FOUND', candidates: matched };
}

function presentOffer(candidate, offer, trackingUrl) {
  const shippingConfirmed = offer.shipping_fee_confirmed === true;
  const shipping = shippingConfirmed ? Number(offer.shipping_fee) || 0 : null;
  const price = Number(offer.price) || 0;
  return {
    marketplace: offer.marketplace,
    marketplace_label: MALL_LABEL[offer.marketplace] || offer.marketplace,
    seller_id: String(offer.seller_id || ''),
    price,
    shipping_fee: shipping,
    shipping_fee_confirmed: shippingConfirmed,
    total: shipping === null ? null : price + shipping,
    stock_status: String(offer.stock_status || 'UNKNOWN'),
    delivery_days: Number.isInteger(offer.delivery_days) ? offer.delivery_days : null,
    tracking_url: trackingUrl,
    review_average: Number(candidate.review_average) || 0,
    review_count: Number(candidate.review_count) || 0,
    review_url: /^https:\/\//iu.test(String(candidate.review_url || '')) ? String(candidate.review_url) : ''
  };
}

export async function buildProductDetail(env, key, { fetcher = fetch, now = new Date(), sign = null, origin = 'https://hoshilu.app', record = recordPriceObservations } = {}) {
  // 2026-11-22 大隆さん「ok」: グラフ直下の LINE 見張りボタンは、HOSHILU の記録が直近にある商品だけ（この表示で記録する前に確かめる）。
  const [current, watchable] = await Promise.all([
    fetchCurrentProduct(env, key, fetcher),
    hasFreshObservation(env, key, now)
  ]);
  const candidate = current.candidates[0] || null;
  if (candidate) await record(env, current.candidates, { source: 'product_detail', now }).catch(() => {});
  const offers = [];
  for (const [index, offer] of (candidate?.offers || []).entries()) {
    if (!Number(offer?.price) || !/^https:\/\//iu.test(String(offer?.product_url || ''))) continue;
    const trackingUrl = sign ? await sign({ d: offer.product_url, m: offer.marketplace, j: `${key}:${offer.marketplace || index}` }) : '';
    offers.push(presentOffer(candidate, offer, trackingUrl));
  }
  const history = await priceHistorySummary(env, key, { now });
  const amazonSearchUrl = candidate ? await signAmazonSearch(sign, candidate.display_name || candidate.product_name || '', key) : '';
  return {
    ok: true,
    key,
    product: candidate ? {
      name: productDisplayName(candidate.display_name || candidate.product_name || ''),
      image_url: /^https:\/\//iu.test(String(candidate.image_url || '')) ? String(candidate.image_url) : '',
      marketplace: current.provider,
      marketplace_label: MALL_LABEL[current.provider] || current.provider
    } : null,
    current: { status: current.status, fetched_at: now.toISOString(), offers },
    history: history || { record_key: key, measurable: false, reason: 'HISTORY_UNAVAILABLE' },
    line_watch: watchable && Boolean(history?.measurable),
    amazon_search_url: amazonSearchUrl
  };
}

// LINE の値下がり見張り（/line/watch）が受け付ける商品か。記録が無い・古い（3 日より前）商品は false（AI の推定価格で見張らない）。
export async function hasFreshObservation(env, key, now = new Date()) {
  if (!env?.PRODUCT_DB || !key) return false;
  try { return Boolean(await latestObservation(env.PRODUCT_DB, key, now)); } catch { return false; }
}

export const LINE_WATCH_LABEL = 'この値段より下がったらLINEで知らせる';
export const productLineWatchHref = (key) => `/line/watch?key=${encodeURIComponent(key)}&from=product`;

const PAGE_HEAD_START = `<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">`;
const PAGE_HEAD_END = `<meta name="referrer" content="no-referrer"><link rel="stylesheet" href="/styles.css"><link rel="stylesheet" href="/product-detail.css?v=8"><link rel="icon" href="/icons/icon.svg">`;
const PAGE_SCRIPTS = `<script type="module" src="/growth-analytics.mjs?v=27"></script><script type="module" src="/product-detail.mjs?v=12"></script>`;
const PAGE_FOOTER = `<footer><span>© HOSHILU</span><span class="associate-disclosure">Amazonのアソシエイトとして、HOSHILUは適格販売により収入を得ています。楽天アフィリエイト、およびバリューコマース（Yahoo!ショッピング等）のリンクから収入を得る場合があります。価格・送料・在庫は取得時点の確認値で、購入前に販売先でご確認ください。</span></footer>`;
const PAGE_HEADER = `<header class="topbar"><a class="brand" href="/"><img src="/icons/icon.svg" width="40" height="40" alt=""><span>HOSHILU</span></a></header>`;
export const SEO_MIN_DAYS = 14;
export const SITEMAP_PRODUCTS_PATH = '/sitemap-products.xml';
const SITEMAP_PRODUCTS_LIMIT = 20000;

const yen = (value) => `¥${Number(value).toLocaleString('ja-JP')}`;
const slashDate = (value) => String(value || '').replace(/-/gu, '/');
export const productCanonical = (key, origin = 'https://hoshilu.app') => `${origin}/product?key=${encodeURIComponent(key)}`;

// 検索エンジンに出す材料（D1 の記録だけ。外部 API は呼ばない）。記録が SEO_MIN_DAYS 日未満・商品名が無いときは null（noindex のまま）。
export async function productSeoSnapshot(env, key, { now = new Date() } = {}) {
  const db = env?.PRODUCT_DB;
  if (!db || !key || !isSeoIndexableKey(key)) return null;
  let latest = null;
  let days = 0;
  try {
    latest = await db.prepare(`SELECT product_name, product_url, marketplace, price, total, shipping, stock_status, observed_date
      FROM price_observations WHERE record_key=?1 AND product_name<>'' ORDER BY observed_date DESC, COALESCE(total, price) ASC LIMIT 1`).bind(key).first();
    const counted = await db.prepare('SELECT COUNT(DISTINCT observed_date) AS days FROM price_observations WHERE record_key=?1').bind(key).first();
    days = Number(counted?.days || 0);
  } catch {
    return null;
  }
  if (!latest || !String(latest.product_name || '').trim() || days < SEO_MIN_DAYS) return null;
  const history = await priceHistorySummary(env, key, { now });
  if (!history?.measurable) return null;
  const [image, offers] = await Promise.all([productSeoImage(db, key), latestOfferRange(db, key, latest.observed_date)]);
  return {
    image,
    offers,
    key,
    name: productDisplayName(latest.product_name).slice(0, 200),
    product_url: /^https:\/\//iu.test(String(latest.product_url || '')) ? String(latest.product_url) : '',
    marketplace: String(latest.marketplace || ''),
    marketplace_label: MALL_LABEL[latest.marketplace] || String(latest.marketplace || ''),
    latest_price: Number(latest.total ?? latest.price),
    shipping_included: latest.total !== null && latest.total !== undefined,
    stock_status: String(latest.stock_status || 'UNKNOWN'),
    latest_date: String(latest.observed_date),
    days,
    history
  };
}

// 2026-12-18 受信箱 2026-12-18-cowork-search-console-product-markup.md: 構造化データの image。
// D1 に保存した楽天・Yahoo! の一覧（marketplace_ranking_cache）の中の、この商品の写真。外部 API は呼ばない。
// 見つからない商品は Product の構造化データを出さない（Search Console の「image がありません」の無効アイテムを作らない）。
const NOT_ALLOWED_IMAGE_HOST = /(^|\.)(amazon|media-amazon|ssl-images-amazon)\./u;
export function seoImageUrl(value) {
  try {
    const url = new URL(String(value || ''));
    if (url.protocol !== 'https:' || NOT_ALLOWED_IMAGE_HOST.test(url.hostname)) return '';
    // 楽天のサムネイルは大きいサイズ（600px）を求める
    if (url.hostname === 'thumbnail.image.rakuten.co.jp') url.searchParams.set('_ex', '600x600');
    return url.toString();
  } catch { return ''; }
}
export async function productSeoImage(db, key) {
  try {
    const row = await db.prepare(`SELECT payload_json FROM marketplace_ranking_cache WHERE marketplace_id IN ('RAKUTEN_JP','YAHOO_JP')
      AND instr(payload_json, ?1) > 0 ORDER BY updated_at DESC LIMIT 1`).bind(`"record_key":${JSON.stringify(key)}`).first();
    const items = JSON.parse(row?.payload_json || '[]');
    const item = (Array.isArray(items) ? items : []).find((candidate) => String(candidate?.record_key || '') === key);
    return seoImageUrl(item?.image_url || (Array.isArray(item?.image_urls) ? item.image_urls[0] : ''));
  } catch { return ''; }
}
// その日に記録した販売先の価格の幅（AggregateOffer 用。D1 の実測だけ）
async function latestOfferRange(db, key, date) {
  try {
    const row = await db.prepare(`SELECT COUNT(*) AS n, MIN(COALESCE(total, price)) AS lo, MAX(COALESCE(total, price)) AS hi
      FROM price_observations WHERE record_key=?1 AND observed_date=?2 AND price>0`).bind(key, date).first();
    const n = Number(row?.n || 0);
    return n > 0 ? { count: n, low: Number(row.lo), high: Number(row.hi) } : null;
  } catch { return null; }
}

// サーバー側の推移グラフ（public/product-detail.mjs の chart と同じ寸法・見た目。文字は価格の最高・最安だけ）
export function priceChartSvg(series) {
  const points = (series || []).filter((p) => Number(p.price) > 0);
  if (points.length < 2) return '';
  const W = 320; const H = 120; const padX = 8; const padY = 14;
  const dates = points.map((p) => Date.parse(p.date));
  const prices = points.map((p) => Number(p.price));
  const minD = Math.min(...dates); const maxD = Math.max(...dates) || minD + 1;
  const minP = Math.min(...prices); const maxP = Math.max(...prices);
  const x = (d) => padX + (maxD === minD ? 0 : (d - minD) / (maxD - minD)) * (W - padX * 2);
  const y = (p) => H - padY - (maxP === minP ? 0.5 : (p - minP) / (maxP - minP)) * (H - padY * 2);
  let d = '';
  for (let i = 0; i < points.length; i += 1) {
    const gap = i > 0 && (dates[i] - dates[i - 1]) > 36 * 60 * 60 * 1000;
    d += `${i === 0 || gap ? 'M' : 'L'}${x(dates[i]).toFixed(1)},${y(prices[i]).toFixed(1)} `;
  }
  const dots = points.map((_, i) => `<circle class="product-chart-dot" cx="${x(dates[i]).toFixed(1)}" cy="${y(prices[i]).toFixed(1)}" r="2.2"></circle>`).join('');
  return `<svg class="product-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="価格推移 ${esc(points[0].date)} から ${esc(points[points.length - 1].date)}。最安 ${esc(yen(minP))}、最高 ${esc(yen(maxP))}。"><path class="product-chart-line" d="${d.trim()}"></path>${dots}<text class="product-chart-label" x="${padX}" y="10" text-anchor="start">${esc(yen(maxP))}</text><text class="product-chart-label" x="${W - padX}" y="${H - 2}" text-anchor="end">${esc(yen(minP))}</text></svg>`;
}

function seoTitle(snapshot) {
  const name = snapshot.name.length > 60 ? `${snapshot.name.slice(0, 59)}…` : snapshot.name;
  return `${name}｜今いくら？価格推移と最安値（${snapshot.marketplace_label}）| HOSHILU`;
}

function seoDescription(snapshot) {
  const h = snapshot.history;
  const d30 = h.d30 ? `30日間の最安 ${yen(h.d30.min)}・最高 ${yen(h.d30.max)}（記録 ${h.d30.days_observed}日）。` : '';
  return `${snapshot.marketplace_label}の価格を HOSHILU が ${slashDate(h.recording_since)} から毎日記録。${slashDate(snapshot.latest_date)} の価格 ${yen(snapshot.latest_price)}。${d30}買う前に、今の値段が安いか高いかを過去の記録で確かめられます。`.slice(0, 160);
}

function comparisonLines(history, current) {
  const lines = [];
  if (history.seven_days_ago) lines.push(`7日前 ${yen(history.seven_days_ago.price)}`);
  if (history.d30) lines.push(`30日 最安 ${yen(history.d30.min)} ／ 最高 ${yen(history.d30.max)}（記録 ${history.d30.days_observed}日）`);
  if (history.d90 && history.d90.days_observed > (history.d30?.days_observed || 0)) lines.push(`90日 最安 ${yen(history.d90.min)} ／ 中央値 ${yen(history.d90.median)} ／ 最高 ${yen(history.d90.max)}`);
  const d90Longer = history.d90 && history.d90.days_observed > (history.d30?.days_observed || 0);
  const base = d90Longer && history.d90.days_observed >= 14 ? history.d90 : history.d30?.days_observed >= 7 ? history.d30 : null;
  if (current && base) {
    const diff = Math.round((current - base.median) / base.median * 100);
    const label = base === history.d90 ? '90' : '30';
    if (diff <= -3) lines.push(`${slashDate(history.latest.date)} の価格は${label}日中央値より約${Math.abs(diff)}％安い`);
    else if (diff >= 3) lines.push(`${slashDate(history.latest.date)} の価格は${label}日中央値より約${diff}％高い`);
    else lines.push(`${slashDate(history.latest.date)} の価格は${label}日中央値とほぼ同じ`);
    if (current <= base.min) lines.push('HOSHILU価格記録開始後の最安値');
  }
  return lines;
}

// 2026-12-18 受信箱 …-search-console-product-markup.md（統括決定）: HOSHILU は売り手ではない（買うのは楽天市場・Yahoo!ショッピング）。
// Google の案内では、そのページで買えない商品（比較・レビュー）は「商品スニペット」向けで、「販売者のリスティング」は自分で売るページ向け。
// そこで Offer（販売者のリスティング扱い・返品ポリシーや送料を求められる）をやめ、商品スニペットが受け付ける AggregateOffer にする。
// 返品ポリシー・送料（hasMerchantReturnPolicy / shippingDetails）は書かない（事実と違うため）。写真が無い商品は出さない。
export function productJsonLdData(snapshot, canonical) {
  if (!snapshot?.image) return null;
  const range = snapshot.offers || { count: 1, low: snapshot.latest_price, high: snapshot.latest_price };
  return {
    '@context': 'https://schema.org', '@type': 'Product', name: snapshot.name, url: canonical, image: [snapshot.image],
    description: `HOSHILU が ${slashDate(snapshot.history.recording_since)} から記録している ${snapshot.marketplace_label} の価格推移。`,
    offers: { '@type': 'AggregateOffer', lowPrice: String(range.low), highPrice: String(range.high), offerCount: String(range.count), priceCurrency: 'JPY' }
  };
}

function jsonLd(snapshot, canonical) {
  const data = productJsonLdData(snapshot, canonical);
  if (!data) return '';
  return `<script type="application/ld+json">${JSON.stringify(data).replace(/</gu, '\\u003c')}</script>`;
}

// 本文（サーバー側）。public/product-detail.mjs と同じ順序・同じクラス名。開いたあとに最新の価格へ差し替わる。
export function renderProductSeoBody(snapshot, buyUrl = '', { lineWatch = false, amazonUrl = '' } = {}) {
  const h = snapshot.history;
  const lines = comparisonLines(h, snapshot.latest_price).map((line) => `<li>${esc(line)}</li>`).join('');
  const buy = buyUrl ? `<p class="product-buy-row"><a class="product-buy" href="${esc(buyUrl)}" rel="nofollow sponsored noopener noreferrer">${esc(snapshot.marketplace_label)}で買う</a></p>` : '';
  const photo = snapshot.image ? `<img src="${esc(snapshot.image)}" alt="" width="96" height="96" loading="eager" decoding="async" referrerpolicy="no-referrer">` : '';
  return `<section class="product-head">${photo}<div class="product-head-text"><h1 class="product-name">${esc(snapshot.name)}</h1><p class="product-mall">${esc(snapshot.marketplace_label)} で確認した商品</p></div></section>
<section class="product-now"><h2>今いくら？</h2><p class="product-now-price">${esc(yen(snapshot.latest_price))}</p><p class="product-now-note">${snapshot.shipping_included ? '送料込み' : '送料未確認・商品価格のみ'} ／ ${esc(snapshot.marketplace_label)} ／ ${esc(slashDate(snapshot.latest_date))} の記録（開くと最新の価格を確認します）</p>${buy}</section>
<section class="product-history"><h2>過去の価格と比べる</h2><ul class="product-history-list">${lines}</ul><p class="product-history-since">HOSHILUでの価格記録開始：${esc(slashDate(h.recording_since))}（記録は1日1回。無い日は空白のままにしています）</p>${priceChartSvg(h.series)}${lineWatch ? `<p class="product-line-watch-row"><a class="product-line-watch" href="${esc(productLineWatchHref(snapshot.key))}" rel="nofollow">${LINE_WATCH_LABEL}</a></p>` : ''}</section>
<section class="product-offers"><h2>買う場所を選ぶ</h2>${buy ? `<p class="product-offer-note">上の「${esc(snapshot.marketplace_label)}で買う」から販売ページへ進めます。価格・送料・在庫は販売先でご確認ください。</p>` : '<p>販売先のリンクは、開いたあとに最新の価格と一緒に表示します。</p>'}${amazonUrl ? `<p class="product-buy-row product-amazon-row"><a class="product-buy product-buy-amazon" href="${esc(amazonUrl)}" rel="nofollow sponsored noopener noreferrer">Amazonでも探す</a></p><p class="product-offer-note">${AMAZON_SEARCH_NOTE}</p>` : ''}</section>`;
}

export function renderProductPage(key, snapshot = null, { origin = 'https://hoshilu.app', buyUrl = '', lineWatch = false, drops = [], amazonUrl = '' } = {}) {
  const canonical = productCanonical(key, origin);
  const indexable = Boolean(snapshot);
  const head = indexable
    ? `<meta name="robots" content="index,follow"><link rel="canonical" href="${esc(canonical)}"><meta name="description" content="${esc(seoDescription(snapshot))}"><meta property="og:title" content="${esc(seoTitle(snapshot))}"><meta property="og:description" content="${esc(seoDescription(snapshot))}"><meta property="og:url" content="${esc(canonical)}"><meta property="og:type" content="product">${jsonLd(snapshot, canonical)}`
    : '<meta name="robots" content="noindex">';
  const title = indexable ? seoTitle(snapshot) : '今いくら？｜ホシル';
  const main = indexable
    ? `<main class="product-detail" id="productDetail" data-key="${esc(key)}">${renderProductSeoBody(snapshot, buyUrl, { lineWatch, amazonUrl })}<p class="product-detail-loading" id="productStatus" role="status" hidden></p></main>`
    : `<main class="product-detail" id="productDetail" data-key="${esc(key)}">
  <p class="product-detail-loading" id="productStatus" role="status">価格を確認しています…</p>
</main>`;
  // 2026-12-11: main の外（JS が描き直さない所）に、価格の動きの文章・似た商品の値下がり・関連のリンクを置く
  const more = indexable ? renderProductMore(snapshot, drops) : '';
  const body = `${PAGE_HEADER}\n${main}\n${more}\n${PAGE_FOOTER}\n${PAGE_SCRIPTS}`;
  const headers = indexable
    ? { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=600, s-maxage=3600' }
    : { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' };
  return new Response(`${PAGE_HEAD_START}${head}${PAGE_HEAD_END}<title>${esc(title)}</title></head><body>${body}</body></html>`, { headers });
}

// 商品を 1 つに決められない鍵のときの画面。商品名で探し直す入口（トップの検索へ ?q= で渡す）と、今週の値下がりへの道を出す。
// 価格・商品名・購入リンクは出さない。検索エンジンには載せない。
export function renderProductSearchAgainPage({ status = 200 } = {}) {
  const main = `<main class="product-detail" id="productDetail">
<section class="product-again"><h1 class="product-name">ホシルで、この商品を探します</h1>
<p class="product-again-lead">商品名を入れると、楽天市場・Yahoo!ショッピングなどから、今の価格をまとめて探します。</p>
<form class="product-again-form" action="/" method="get" role="search"><label class="product-again-label" for="productAgainQuery">探したい商品</label><input class="product-again-input" id="productAgainQuery" name="q" type="search" inputmode="search" enterkeyhint="search" maxlength="200" placeholder="例：ロムアンド グラスティングカラーグロス 04" required><button class="product-buy product-again-button" type="submit">ホシルで探す</button></form></section>
<section class="product-again-more"><h2>ほかの探し方</h2><p class="product-buy-row"><a class="product-again-link" href="/media/price-drops">今週値下がりした商品を見る</a></p><p class="product-buy-row"><a class="product-again-link" href="/">写真やあいまいな言葉で探す</a></p></section>
</main>`;
  return new Response(`${PAGE_HEAD_START}<meta name="robots" content="noindex">${PAGE_HEAD_END}<title>商品を探す｜ホシル</title></head><body>${PAGE_HEADER}\n${main}\n${PAGE_FOOTER}</body></html>`, {
    status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' }
  });
}

// 検索エンジン向けの商品一覧（記録 SEO_MIN_DAYS 日以上・商品名あり）。D1 だけ読む。1 時間キャッシュ。
// 2026-12-11: 価格が一度も動いていない商品は載せない（Search Console で商品ページの大半が未登録。記録に動きのある、
// 見る価値の高いページに Google の巡回を集める）。ページ自体は今までどおり開ける・index のまま。
export async function renderProductsSitemap(env, { origin = 'https://hoshilu.app' } = {}) {
  const db = env?.PRODUCT_DB;
  let rows = [];
  try {
    rows = db ? (await db.prepare(`SELECT record_key, MAX(observed_date) AS lastmod FROM price_observations
      WHERE product_name<>'' GROUP BY record_key HAVING COUNT(DISTINCT observed_date)>=?1 AND MIN(price)<MAX(price) ORDER BY lastmod DESC LIMIT ?2`).bind(SEO_MIN_DAYS, SITEMAP_PRODUCTS_LIMIT).all()).results || [] : [];
  } catch {
    rows = [];
  }
  const indexable = rows.filter((row) => isSeoIndexableKey(row.record_key));
  const urls = indexable
    .map((row) => `<url><loc>${esc(productCanonical(row.record_key, origin))}</loc><lastmod>${esc(row.lastmod)}</lastmod><changefreq>daily</changefreq></url>`).join('\n');
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`, {
    headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600, s-maxage=21600', 'x-product-count': String(indexable.length) }
  });
}

// index.mjs から呼ぶ。sign は createTrackToken を包んだ関数（セッション・署名鍵は index 側が持つ）。
export async function handleProductDetailRoutes(request, env, ctx, deps = {}) {
  const url = new URL(request.url);
  if (request.method !== 'GET') return null;
  if (url.pathname === SITEMAP_PRODUCTS_PATH) return renderProductsSitemap(env, { origin: url.origin });
  if (url.pathname === '/product') {
    const key = normalizeProductKey(url.searchParams.get('key'));
    // 2026-11-14 大隆さん「『商品が見つかりません』はだめ。表示して。ほかの AI に頼られて離脱する」:
    // 開けない鍵（形が違う・無効/共通の JAN）でも行き止まりにしない。ホシルで探し直す画面を出す。
    // D1・外部照会・購入リンクの署名はしない（別の商品の価格やリンクを出さない）。
    if (!key) return renderProductSearchAgainPage({ status: 404 });
    if (isInvalidJanProductKey(key)) return renderProductSearchAgainPage({ status: 200 });
    const snapshot = await productSeoSnapshot(env, key, { now: deps.now || new Date() });
    let buyUrl = '';
    if (snapshot?.product_url && deps.sign) {
      try { buyUrl = await deps.sign({ d: snapshot.product_url, m: snapshot.marketplace, j: `${key}:${snapshot.marketplace}:seo` }); } catch { buyUrl = ''; }
    }
    const amazonUrl = snapshot ? await signAmazonSearch(deps.sign, snapshot.name, key) : '';
    const lineWatch = snapshot ? await hasFreshObservation(env, key, deps.now || new Date()) : false;
    let drops = [];
    if (snapshot) {
      try { drops = (await loadSharedPriceDrops(env, deps.now || new Date(), deps.cache)) || []; } catch { drops = []; }
    }
    return renderProductPage(key, snapshot, { origin: url.origin, buyUrl, lineWatch, drops, amazonUrl });
  }
  if (url.pathname === '/api/product') {
    const key = normalizeProductKey(url.searchParams.get('key'));
    if (!key || isInvalidJanProductKey(key)) return json({ ok: false, error: 'PRODUCT_KEY_INVALID' }, 400);
    try {
      const detail = await buildProductDetail(env, key, { fetcher: deps.fetcher || fetch, sign: deps.sign || null, origin: url.origin });
      return json(detail);
    } catch {
      return json({ ok: false, error: 'PRODUCT_UNAVAILABLE' }, 503);
    }
  }
  return null;
}
