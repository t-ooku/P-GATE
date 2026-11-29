import {
  isRakutenAffiliateProductUrl,
  isRakutenDirectProductUrl
} from './rakuten-url-policy.mjs';
import { filterCategoryMismatches } from './knowledge-search.mjs';
import { safeProviderErrorCode } from './provider-error-code.mjs';
import { headNounGateQueryFor } from './query-expansion.mjs';
import { hasHeadNounMatch } from './search-head-noun.mjs';
import { hasC1ListingOptions, hasUnambiguousListedJan, isC1Jan } from './rakuten-jan-bridge.mjs';

const API_URL = 'https://openapi.rakuten.co.jp/ichibams/api/IchibaItem/Search/20260701';
// The migrated Rakuten endpoint regularly needs more than 2.5 seconds before
// the first response byte (live observations on 2026-08-20: 3.8-6.5s). Keep
// the provider budget below the public /api/knowledge 15s fetch deadline, but
// long enough that a healthy Rakuten response is not discarded as a timeout.
export const RAKUTEN_REQUEST_TIMEOUT_MS = 7000;

function boundedRequestSignal(signal, timeoutMs = RAKUTEN_REQUEST_TIMEOUT_MS) {
  const timeout = AbortSignal.timeout(Math.max(100,
    Math.min(RAKUTEN_REQUEST_TIMEOUT_MS, Number(timeoutMs) || RAKUTEN_REQUEST_TIMEOUT_MS)));
  return signal ? AbortSignal.any([signal, timeout]) : timeout;
}

export function rakutenApiConfigured(env = {}) {
  return Boolean(String(env.RAKUTEN_APPLICATION_ID || '').trim() && String(env.RAKUTEN_ACCESS_KEY || '').trim());
}

function unwrapItem(value) {
  return value?.Item || value?.item || value || {};
}

export function normalizeRakutenItems(payload = {}, { observedAt } = {}) {
  const values = payload.items || payload.Items || [];
  return values.slice(0, 30).map((value, index) => {
    const item = unwrapItem(value);
    const affiliateUrl = String(item.affiliateUrl || '').trim();
    const regularUrl = String(item.itemUrl || item.itemUrlPC || '').trim();
    const productUrl = isRakutenAffiliateProductUrl(affiliateUrl)
      ? affiliateUrl
      : (isRakutenDirectProductUrl(regularUrl) ? regularUrl : '');
    const imageUrls = [...(Array.isArray(item.mediumImageUrls) ? item.mediumImageUrls : []), ...(Array.isArray(item.smallImageUrls) ? item.smallImageUrls : [])]
      .map((value) => String(value?.imageUrl || value || '').trim())
      .filter((value) => /^https:\/\//i.test(value));
    const uniqueImageUrls = [...new Set(imageUrls)].slice(0, 8);
    const image = uniqueImageUrls[0] || '';
    const itemCode = String(item.itemCode || item.productId || '').trim();
    const name = String(item.itemName || item.productName || '').trim();
    const price = Number(item.itemPrice || item.minPrice || 0);
    const shippingIncluded = Number(item.postageFlag) === 0;
    const jan = uniqueJanKeyword(`${name} ${item.itemCaption || ''}`);
    const inStock = item.availability === 1 || item.availability === '1';
    return {
      rank: index + 1,
      record_key: itemCode ? `RAKUTEN:${itemCode}` : `RAKUTEN:${productUrl}`,
      product_name: name,
      display_name: name,
      description: String(item.catchcopy || item.itemCaption || '').trim().slice(0, 500),
      image,
      image_url: image,
      image_urls: uniqueImageUrls,
      stock: productUrl ? 1 : 0,
      marketplace_source: 'RAKUTEN_ICHIBA_API',
      offers: productUrl ? [{
        marketplace: 'RAKUTEN_JP',
        product_url: productUrl,
        price,
        shipping_fee: shippingIncluded ? 0 : null,
        total_cost: shippingIncluded ? price : 0,
        shipping_fee_confirmed: shippingIncluded,
        currency: 'JPY',
        stock_status: inStock ? 'IN_STOCK' : item.availability === 0 || item.availability === '0' ? 'OUT_OF_STOCK' : 'UNKNOWN',
        ...(observedAt ? { observed_at: observedAt } : {}),
        ...(observedAt && inStock && jan && !hasC1ListingOptions(name, item.itemCaption, item.catchcopy)
          ? { jan, title: name } : {}),
        source: 'rakuten_ichiba_api'
      }] : [],
      evidence: { matched_terms: [], information_score: 0 }
    };
  }).filter((item) => item.product_name && item.offers.length);
}

export function uniqueJanKeyword(value) {
  const values = [...new Set([...String(value || '').normalize('NFKC')
    .matchAll(/(?<!\p{Nd})([0-9]{13})(?!\p{Nd})/gu)]
    .map((match) => match[1])
    .filter((jan) => isC1Jan(jan)))];
  return values.length === 1 ? values[0] : '';
}

export function hasUniqueJanKeyword(value) {
  return Boolean(uniqueJanKeyword(value));
}

export function filterRakutenCandidatesForJanSource(sourceQuery, candidates, allowExactJan = false) {
  const jan = uniqueJanKeyword(sourceQuery);
  if (!jan || !Array.isArray(candidates)) return Array.isArray(candidates) ? candidates : [];
  return candidates.filter((candidate) => {
    const offers = Array.isArray(candidate?.offers) ? candidate.offers : [];
    const isRakuten = String(candidate?.record_key || '').startsWith('RAKUTEN:')
      || offers.some((offer) => offer?.marketplace === 'RAKUTEN_JP');
    if (!isRakuten) return true;
    return allowExactJan && offers.some((offer) =>
      offer?.marketplace === 'RAKUTEN_JP' && String(offer?.jan || '') === jan);
  });
}

export async function searchRakutenMarketplace(env, keywords, fetcher = fetch, requestId = '', options = {}) {
  if (!rakutenApiConfigured(env)) return [];
  if (options.signal?.aborted) return [];
  const query = String(keywords || '').normalize('NFKC').trim().slice(0, 200);
  const itemCode = String(options.itemCode || '').trim();
  const janMode = options.exactJan !== undefined;
  // A valid JAN is an exact identifier. Never send it through the broad keyword
  // lane, where Rakuten can return adjacent capacities, sets or selectable
  // variants. The opt-in C-1 exactJan lane is the only path allowed to add a
  // Rakuten offer for a JAN query.
  if (!janMode && hasUniqueJanKeyword(query)) return [];
  if (janMode && (!isC1Jan(options.exactJan) || query !== options.exactJan || itemCode || options.shopCode)) return [];
  if (itemCode && !/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,145}$/.test(itemCode)) return [];
  if (!query && !itemCode) return [];
  const url = new URL(API_URL);
  url.searchParams.set('applicationId', String(env.RAKUTEN_APPLICATION_ID).trim());
  url.searchParams.set('accessKey', String(env.RAKUTEN_ACCESS_KEY).trim());
  if (itemCode) url.searchParams.set('itemCode', itemCode);
  else url.searchParams.set('keyword', query);
  // shopCodeは公式ドキュメントでkeywordと併用可と明記されている
  // (「検索キーワード・ジャンルID・商品コード・ショップコードのいずれかが必須」)。
  // 楽天市場内のモール公式店(ハンズ/マツキヨ/@cosme/ABC-MART)を名指しで
  // 引くために使う。
  const shopCode = String(options.shopCode || '').trim();
  if (shopCode) {
    url.searchParams.set('shopCode', shopCode);
    // 1店舗内の検索なので30件も要らない。呼び出し1回あたりの負荷を下げる。
    url.searchParams.set('hits', '10');
  } else {
    url.searchParams.set('hits', '30');
  }
  url.searchParams.set('formatVersion', '2');
  url.searchParams.set('elements', 'itemName,itemCode,itemPrice,itemUrl,affiliateUrl,mediumImageUrls,smallImageUrls,catchcopy,itemCaption,availability,postageFlag');
  const affiliateId = String(env.RAKUTEN_AFFILIATE_ID || '').trim();
  if (affiliateId) url.searchParams.set('affiliateId', affiliateId);
  // 2026-08 Rakuten platform migration: the new openapi.rakuten.co.jp
  // endpoint enforces the app's registered "許可されたウェブサイト" (allowed
  // website) via the request's HTTP Referer, rejecting server-to-server
  // calls with no Referer as 403 REQUEST_CONTEXT_BODY_HTTP_REFERRER_MISSING
  // (reproduced directly against this exact endpoint/credentials). A backend
  // fetch has no natural Referer, so both Referer and Origin must be set
  // explicitly to the app's registered hoshilu.app website.
  const request = async (requestUrl) => {
    const response = await fetcher(requestUrl.toString(), {
      headers: { accept: 'application/json', referer: 'https://hoshilu.app/', origin: 'https://hoshilu.app' },
      redirect: 'manual',
      signal: boundedRequestSignal(options.signal, options.requestTimeoutMs)
    });
    if (response.ok) return response.json();
    const error = new Error('RAKUTEN_MARKETPLACE_SEARCH_FAILED');
    error.status = Number(response.status) || 0;
    // Never inspect/log provider error prose; it may echo the search query.
    error.providerCode = safeProviderErrorCode('', response.status, 'RAKUTEN_PROVIDER_FAILED');
    throw error;
  };
  // v3.2/v3.4 CTO instruction: 楽天だけの①API送信/②レスポンス件数を、同一
  // requestIdで必ずログ出力する。
  // v4.2 項目12 プライバシー監査: 同意画面の「質問本文はサーバーログへ
  // 保存しません」という約束を守るため、ユーザーの検索文に由来する
  // keywords文字列そのものはログへ出さず、文字数だけを残す。
  console.info('RAKUTEN_PIPELINE_TRACE', { requestId, stage: '1_api_request', keywords_length: String(query || '').length, affiliate_id_present: Boolean(affiliateId) });
  const payload = await request(url);
  if (janMode) {
    // Require one explicitly printed valid JAN, not success of a fuzzy keyword
    // search. Accept explicitly available goods only. Never retry in C-1 mode.
    const fields = payload?.items || payload?.Items || [];
    if (!Array.isArray(fields)) return [];
    const items = fields.filter((value) => {
      const item = unwrapItem(value);
      return (item.availability === 1 || item.availability === '1')
        // Rakuten can place the selectable-variant warning in catchcopy while
        // itemName/itemCaption still look like one exact SKU. Treat all three
        // returned listing fields as one safety boundary before C-1 evidence
        // is allowed into a comparison group.
        && !hasC1ListingOptions(item.itemName, item.itemCaption, item.catchcopy)
        && hasUnambiguousListedJan(options.exactJan, item.itemName, item.itemCaption);
    });
    const observed_at = new Date().toISOString();
    return normalizeRakutenItems({ items }).map((item) => ({
      ...item,
      offers: item.offers.map((offer) => ({
        ...offer, jan: options.exactJan, title: item.product_name, observed_at
      }))
    }));
  }
  const rawItemCount = (payload?.items || payload?.Items || []).length;
  const normalized = normalizeRakutenItems(payload, { observedAt: new Date().toISOString() });
  console.info('RAKUTEN_PIPELINE_TRACE', {
    requestId,
    stage: '2_api_response',
    keywords_length: String(query || '').length,
    raw_item_count: rawItemCount,
    normalized_item_count: normalized.length,
    dropped_by_normalization: rawItemCount - normalized.length
  });
  if (normalized.length || !rawItemCount || !affiliateId) {
    return normalized;
  }

  // If Rakuten changes its affiliate redirect shape, never expose an unverified
  // redirect. Re-fetch the same confirmed items as direct official product URLs.
  url.searchParams.delete('affiliateId');
  console.info('RAKUTEN_PIPELINE_TRACE', { requestId, stage: '2b_api_retry_without_affiliate', keywords_length: String(query || '').length });
  const retried = normalizeRakutenItems(await request(url), { observedAt: new Date().toISOString() });
  console.info('RAKUTEN_PIPELINE_TRACE', { requestId, stage: '2c_api_retry_response', keywords_length: String(query || '').length, normalized_item_count: retried.length });
  return retried;
}

// query is optional: when provided, a keyword candidate is only accepted if
// at least one result survives filterCategoryMismatches (see the matching
// change in index.mjs's searchMarketplaceApiWithFallback for why - a
// non-empty but entirely category-mismatched response must not stop the
// fallback cascade before a cleaner candidate is tried).
export async function searchRakutenMarketplaceWithFallback(
  env,
  keywordCandidates,
  fetcher = fetch,
  query = '',
  requestId = '',
  fallbackQuery = '',
  options = {}
) {
  if (options.signal?.aborted) return [];
  const candidates = [...new Set(
    (Array.isArray(keywordCandidates) ? keywordCandidates : [keywordCandidates])
      .map((value) => String(value || '').normalize('NFKC').trim())
      .filter(Boolean)
  )].slice(0, 3);
  // Run all bounded variants concurrently, then inspect them in preference
  // order. Selection quality is unchanged, while latency is capped at one
  // provider timeout window instead of primary + fallback windows.
  const outcomes = await Promise.allSettled(candidates.map((keywords) =>
    searchRakutenMarketplace(env, keywords, fetcher, requestId, options)));
  let firstFailure = null;
  // 2026-10-17 固定QA dark_ink_name_pen: 採用できる結果でも主名詞に一致する商品が1件も無ければ
  // 控えにして次の語の結果を見る。どの語でも一致が無ければ控え(最初の採用可能な結果)を返す。
  const gateQuery = query ? headNounGateQueryFor(query) : '';
  let mismatchedFallback = null;
  for (const outcome of outcomes) {
    if (outcome.status !== 'fulfilled') {
      firstFailure ||= outcome.reason;
      continue;
    }
    const results = Array.isArray(outcome.value) ? outcome.value : [];
    if (!results.length) continue;
    if (!query) return results;
    let accepted = filterCategoryMismatches(query, results);
    // AI変換語に一致しない結果でも、AI前の検索条件には適合するなら採用する。
    // 原文とAI語をAND結合しないため、誤変換時にも正しい商品を救済できる。
    if (!accepted.length && fallbackQuery && fallbackQuery !== query) accepted = filterCategoryMismatches(fallbackQuery, results);
    if (!accepted.length) continue;
    if (hasHeadNounMatch(gateQuery, accepted)) return results;
    mismatchedFallback ||= results;
  }
  if (mismatchedFallback) return mismatchedFallback;
  if (firstFailure && outcomes.every((outcome) => outcome.status === 'rejected')) throw firstFailure;
  return [];
}
