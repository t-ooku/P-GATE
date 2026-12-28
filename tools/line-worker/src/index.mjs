import { recruitmentVerified, TRIAL_PENDING_COPY, TRIAL_COPY } from '../public/seller-trial-policy.mjs';
import { goRateExceeded, goRateLimitedResponse } from './outbound-rate-guard.mjs';
import { verifyPhotoSearchResult } from './photo-candidate-verify.mjs';
import { recordPriceObservations } from './price-observations.mjs';
import { handleProductDetailRoutes } from './product-detail.mjs';
import { handleLiffWatchPage, handleLiffWatchStart, handleLineWatchMessage, handleLineWatchOpen, handleLineWatchStart, recordLineWatchReturned, runLinePriceWatchCycle } from './line-price-watch.mjs';
import { searchPrItems } from './search-pr.mjs';
import { handleSellerListingPilotRoutes } from './seller-listing-pilot.mjs';
import { queueUsualDueNotifications } from './usual-reminders.mjs';
import { runIndexNowSubmission } from './indexnow.mjs';
import { admitTokenlessSearch } from './tokenless-search.mjs';
import { gateDeviceSearch, handleDevicePauseAdminRoute } from './device-search-pause.mjs';
import { handleSellerRoutes, readSellerSession } from './seller-auth.mjs';
import { targetPriceProductKey } from './target-price-product-key.mjs';
import { handleSellerBusinessInquiryRoutes } from './seller-business-inquiries.mjs';
import { handleCreatorInquiryRoutes } from './creator-inquiries.mjs';
import { handleSellerOutreachRoutes, outreachReadiness, runSellerOutreachCycle } from './seller-outreach.mjs';
import { bumpIdentifyCacheHit, identifyCacheKey, purgeExpiredIdentifyCache, readIdentifyCache, writeIdentifyCache } from './ai-identify-cache.mjs';
import { identifyCandidateFromAnalysis, isIdentifyPreviewKey, readIdentifyPreviews, readMultimodalIdentifyCache, storeMultimodalIdentifyCache, withPreviewBudget } from './identify-route.mjs';
import { purgeIdentifyLatencyLog, recordIdentifyLatency } from './identify-latency.mjs';
import { createStageClock, purgeKnowledgeLatencyLog, recordKnowledgeLatency } from './knowledge-latency.mjs';
import { readIdentifyMemory, rememberIdentifyAnswer } from './identify-memory.mjs';
import { handlePriceWatchDemandRoute } from './price-watch-demand.mjs';
import { authorizeAdminRequest, handleAdminAuthRoutes } from './admin-auth.mjs';
import { handlePromotionDashboardRoutes } from './promotion-dashboard.mjs';
import { purgeAdminAuthRecords } from './admin-login-guard.mjs';
import { purgeSellerAuthRecords } from './seller-login-guard.mjs';
import { handleMemberRoutes, lineLoginConfigured } from './member-auth.mjs';
import { emailLoginConfigured } from './member-email-auth.mjs';
import { syncProducts } from './product-index-v2.mjs';
import { applyIndexedSearchPolicy, applyTeacherDatasetExclusions, filterCategoryMismatches, rankMerchantCandidates, suggestedKeywordOptions, teacherDatasetExclusionCount } from './knowledge-search.mjs';
import { lookupTeacherDatasetEntry } from './search-quality/teacher-dataset-lookup.mjs';
import { creatorsApiConfigured, searchAmazonCreators } from './amazon-creators-api.mjs';
import {
  accessoryTargetQuery,
  buildDeviceAccessorySearchKeywords,
  buildMarketplaceSearchKeywords
} from '../public/marketplace-search-keywords-v2.mjs';
import {
  filterRakutenCandidatesForJanSource,
  hasUniqueJanKeyword,
  rakutenApiConfigured,
  searchRakutenMarketplace,
  searchRakutenMarketplaceWithFallback
} from './rakuten-marketplace-api.mjs';
import { bridgeRakutenJan, verifiedSameJanComparisonOffers, mergeVerifiedJanCandidates, comparisonEvidenceSummary } from './rakuten-jan-bridge.mjs';
import {
  fetchYahooHighRatingRanking, searchYahooShopping, withYahooRequestGate, yahooShoppingApiConfigured
} from './yahoo-shopping-api.mjs';
import { YAHOO_REQUEST_INTERVAL_MS } from './yahoo-request-coordinator.mjs';
export { YahooRequestCoordinator } from './yahoo-request-coordinator.mjs';
import { marketplaceForProductUrl, PRODUCT_MARKETPLACES as PRODUCT_MARKETPLACE_LIST } from './marketplace-product-url-policy.mjs';
import { marketplaceOfferStats, syncMarketplaceOffers } from './marketplace-offer-feed.mjs';
import { discoverProductsWithAi } from './ai-product-discovery.mjs';
import { knownRefinementDimensions, refinementDimensionLabel, suggestRefinementChips } from './search-refinement-policy.mjs';
import { analyzeChatTurn, chatIntentConfigured, refineMarketplaceSearchQuery } from './ai-chat-intent.mjs';
import {
  analyzeSearchInput, normalizeInlineSearchImage, normalizeSocialPostUrl,
  searchInputAnalysisConfigured, isIndependentSearchText as isIndependentSearchInputText
} from './search-input-analysis.mjs';
import { googleVisualWebDetectionConfigured } from './google-visual-web-detection.mjs';
import { sanitizeAiOutputList, sanitizeAiOutputText } from './ai-output-safety.mjs';
import { readBoundedJson } from './bounded-json.mjs';
import { safeProviderErrorCode } from './provider-error-code.mjs';
import { MARKETPLACE_RANKING_CAPABILITIES, marketplaceRankingResult, rankingCategoryConfirmationResult } from './marketplace-ranking.mjs';
import { cachedBuzzShelfResult, recordBuzzSnapshots, warmBuzzShelves } from './buzz-shelf.mjs';
import { handleBuzzNotificationRoutes, queueBuzzThemeNotifications } from './buzz-notifications.mjs';
import { filterRankingCategoryCandidates } from './ranking-category-eligibility.mjs';
import {
  relatedProductRecommendationQueries, resolveRelatedProductRecommendationQueries
} from './related-product-recommendations.mjs';
import { rankHoshiluPopularity } from './hoshilu-popularity-ranking.mjs';
import {
  buildAiCheapestRanking, buildPriceComparison, realPriceRows, referencePriceRows,
  priceComparisonConfigured, requestAiPriceEstimates
} from './ai-price-comparison.mjs';
import { recordOutboundCommerceEvent, isBrowserNavigation } from './outbound-commerce-event.mjs';
import { handleSellerBillingAdminRoutes, handleStripeWebhook, sellerBillingReadiness, settleQualifiedClickCharge } from './seller-billing.mjs';
import { referralCategoryFor } from './seller-referral-category.mjs';
import { handleExperienceRoutes } from './experience-layer.mjs';
import { activeShops, handlePublicShopDirectoryRoute, handleSellerShopAdminRoutes, handleShopRoutes, publicShopRef, shopForOffer } from './seller-shop.mjs';
import { handleSearchSuggestRoute } from './search-suggest-api.mjs';
import { handleCreatorKpiRoutes } from './creator-kpi.mjs';
import { aiChatCandidatePreviews } from './ai-chat-preview.mjs';
import { buildApparelMarketplaceDestinations } from './apparel-marketplaces.mjs';
import { handleMemberWishRoutes } from './member-wish-v2.mjs';
import { handleMemberUsualRoutes } from './member-usual.mjs';
import { handleUsualAlternativesRoute } from './usual-alternatives.mjs';
import { unifyResults } from './unified-results.mjs';
import { photoMarketplaceQuery, searchPhotoMarketplaces, unusedPhotoKeywords } from './photo-marketplace-query.mjs';
import { handleMemberTodayRoute } from './today-hoshilu.mjs';
import { handleSellerDemandCheckRoute } from './seller-demand-check.mjs';
import { handleSellerFreePeriodReportRoute } from './seller-free-period-report.mjs';
import { handleDemandSocialCopyRoute } from './demand-social-copy.mjs';
import { handleSellerCandidateRoutes } from './seller-candidates.mjs';
import { handleSellerPriceOfferRoute } from './seller-price-offer.mjs';
import { deliverDueWebNotifications, handleMywatchRoutes } from './mywatch-routes.mjs';
import { handleInsightRoutes, runInsightScan } from './insight-routes.mjs';
import { handleShopDemandRoutes, runShopDemandRematch } from './shop-demand.mjs';
import { purgeTargetPriceObservations, runTargetPriceScan } from './target-price-watch.mjs';
import { persistMarketplacePrices, purgeExpiredMarketplacePrices } from './marketplace-price-cache.mjs';
import { deliverDueMemberNotifications } from './member-notification-delivery.mjs';
import { handleUnmetDemandRoutes } from './unmet-demand-routes.mjs';
import { handleContractPolicySyncRoutes } from './contract-policy-routes.mjs';
import { decideContractPolicy, findContractInD1, jstDateKey, knowledgeKeyForQuery } from './contract-policy.mjs';
import { handleMultilingualSyncRoutes } from './multilingual-seo-routes.mjs';
import { attachMultilingualContent } from './multilingual-seo.mjs';
import { handleProductIdentifierSyncRoutes } from './product-identifier-routes.mjs';
import { recordEvents as recordKpiEvents } from './measurement.mjs';
import { recordEvents as recordMarketplaceKpiEvents, refreshMarketplaceKpiSummary } from './marketplace-measurement.mjs';
import { refreshAnonymousBenchmark } from './benchmark.mjs';
import {
  runSpApiScheduledSync, spApiConfiguredTenants
} from './sp-api-d1-repository.mjs';
import { handleSpApiAdminRoutes } from './sp-api-admin-routes.mjs';
import { handleSpApiSellerRoutes } from './sp-api-seller-routes.mjs';
import { requestedColorPatterns, semanticSearchGroups } from './search-intelligence.mjs';
import {
  expandSearchQuery, findExpansionRule, headNounGateQuery, headNounGateQueryFor, expansionBroadKeyword
} from './query-expansion.mjs';
import { APPAREL_CATEGORY_JA_LABELS } from './apparel-vocabulary.mjs';
import {
  buildOrganizedApparelQuery, colorLabelFromEnglishTerms, stripSentencePunctuation,
  extractApparelProductType, ensureApparelProductTypeTerm, BROAD_APPAREL_CATEGORIES,
  ensureApparelQualifierTerms
} from './apparel-query-attributes.mjs';
import {
  handleSocialAdminRoutes, runDueSocialPosts, socialPublisherReadinessWithStoredCredentials
} from './social-publisher.mjs';
import { handleInstagramOAuthRoutes, instagramOAuthReadiness } from './instagram-oauth.mjs';
import { handleXOAuthRoutes, xOAuthReadiness } from './x-oauth.mjs';
import { runSocialAutopilotCycle } from './social-autopilot.mjs';
import {
  handleRunwayGenerationRoutes, runRunwayGenerationCycle, runwayGenerationReadiness
} from './runway-generation.mjs';
import { handleRunwayMediaRoute } from './social-media-r2.mjs';
import { handleSlideReelRoute } from './instagram-reels.mjs';
import { handleProductReelPickRoute, productShortRedirect } from './product-reels.mjs';
import { handleHomeReelShelfRoute } from './home-reel-shelf.mjs';
import { renderSeoPage, seoHubPaths, seoPagePaths } from './seo-pages.mjs';
import { MEDIA_GENRE_PATHS, MEDIA_PATHS, MEDIA_SCENE_PATHS, handleOwnedMediaRoutes, handleTopDropsApi } from './owned-media.mjs';
import { searchModeForMarketplace } from './marketplace-search-mode.mjs';
import {
  classifyGrowthTraffic, handleGrowthEvent, isCrawlerUserAgent, recordSearchOperationalFailure,
  recordSearchProviderDegradation
} from './growth-events.mjs';
import {
  applySellerPriority, sellerPriorityContext
} from './seller-priority-console.mjs';
import {
  runMarketplaceContentCycle, handleMarketplaceSaleRoutes
} from './marketplace-sales.mjs';
import { runDeepCanaryCycle, runMarketplaceCanaryCatchup } from './deep-canary.mjs';
import { runSearchQaCanary, runPrioritySearchQaCanary, searchQaCanaryDue } from './search-qa-canary.mjs';
import { extractSearchOrigin, orderMarketplaceDestinations } from './search-origin.mjs';
import { applyHeadNounGate, hasHeadNounMatch } from './search-head-noun.mjs';
import { runReliabilityControlledCron } from './reliability-control.mjs';
import { OFFICIAL_STORE_SEARCHES, officialStoreForProductUrl } from './official-mall-stores.mjs';
import { searchGoogleMalls, googleMallSearchConfigured, purgeGoogleMallSearchLog } from './google-mall-search.mjs';
import { handleGoogleMallDiagnosticRoute } from './google-mall-diagnostic.mjs';
import { identifyProductUrl } from './product-url-identify.mjs';
import { runWishIdleStop } from './wish-idle-stop.mjs';
const encoder = new TextEncoder();
const ALLOWED_DESTINATION_DOMAINS = [
  'amazon.co.jp', 'amazon.com', 'rakuten.co.jp',
  'shopping.yahoo.co.jp', 'store.shopping.yahoo.co.jp',
  'qoo10.jp', 'shein.com', 'zozo.jp', 'shop-list.com',
  'musinsa.com', 'buyma.com', 'snkrdunk.com',
  // v4.2 項目14: 新規5モール(ロフト/ハンズ/マツキヨココカラ/@cosme/ABC-MART)。
  'loft.co.jp', 'hands.net', 'matsukiyococokara-online.com', 'matsukiyo.co.jp',
  'cosme.com', 'abc-mart.net'
];
// v4.2 項目17 / v4.3 項目18: マーケットプレイスごとの検索モード。
// 'integrated' はHOSHILUが実際に商品データを取得できるAPI連携先
// (Rakuten/Yahoo)、'direct' はHOSHILUが商品データを持たず、その
// モール自身の検索結果ページへディープリンクするだけの先。UI側(app.js)が
// この区分をハードコードし直さなくて済むよう、/api/knowledge のレスポンスに
// 各リンクの mode を載せる(signedMarketplaceSearchLinks参照)。
// marketplace-search-mode.mjs がここが唯一の判定元(v4.3のAI最安比較
// (ai-price-comparison.mjs)も同じ定義を再利用する)。
const RELEASE = '1.22.1';
const CANONICAL_HOST = 'hoshilu.app';
const CANONICAL_CONTENT_PATHS = new Set([...seoPagePaths, ...seoHubPaths, ...MEDIA_PATHS, ...MEDIA_GENRE_PATHS, ...MEDIA_SCENE_PATHS, '/for-sellers', '/for-creators', '/creator-terms']);
const DOCUMENT_SECURITY_HEADERS = Object.freeze({
  'content-security-policy': "default-src 'self'; script-src 'self' https://challenges.cloudflare.com; style-src 'self'; img-src 'self' data: https:; connect-src 'self' https://challenges.cloudflare.com; frame-src https://challenges.cloudflare.com; object-src 'none'; base-uri 'self'; form-action 'self'",
  'permissions-policy': 'camera=(self), microphone=(), geolocation=()',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'strict-transport-security': 'max-age=31536000',
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY'
});
const REQUIRED_ENV = [
  'GAS_BACKEND_URL', 'GAS_BRIDGE_SECRET', 'LINK_SIGNING_SECRET',
  'TURNSTILE_SITE_KEY', 'TURNSTILE_SECRET_KEY',
  'GEMINI_API_KEY',
  'ADMIN_AUTH_ID', 'ADMIN_AUTH_PASSWORD', 'ADMIN_SESSION_SECRET',
  'SELLER_AUTH_ID', 'SELLER_AUTH_PASSWORD', 'AUTH_SESSION_SECRET',
  'SELLER_ALLOWED_TENANTS'
];
const unsafeExampleValue = (value) =>
  /replace[-_ ]?with|change[-_ ]?me|changeme|placeholder/i.test(String(value || ''));

function bytesToBase64(bytes) {
  let binary = '';
  for (const byte of new Uint8Array(bytes)) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function base64ToBytes(value) {
  const binary = atob(value);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

function toBase64Url(value) {
  return value.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(value) {
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/');
  return normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
}

const hmacKeyPromises = new Map();

async function hmacKey(secret) {
  const cacheKey = String(secret || '');
  if (!hmacKeyPromises.has(cacheKey)) {
    // Production uses only a small fixed set of signing secrets. Keep the map
    // bounded so malformed/test inputs cannot grow isolate memory forever.
    if (hmacKeyPromises.size >= 8) hmacKeyPromises.clear();
    hmacKeyPromises.set(cacheKey, crypto.subtle.importKey(
      'raw', encoder.encode(cacheKey), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']
    ));
  }
  return hmacKeyPromises.get(cacheKey);
}

async function hmac(value, secret) {
  const key = await hmacKey(secret);
  return crypto.subtle.sign('HMAC', key, encoder.encode(value));
}

export async function verifyLineSignature(rawBody, signature, secret) {
  if (!signature || !secret) return false;
  try {
    const expected = new Uint8Array(await hmac(rawBody, secret));
    const received = base64ToBytes(signature);
    if (expected.length !== received.length) return false;
    let mismatch = 0;
    for (let i = 0; i < expected.length; i += 1) mismatch |= expected[i] ^ received[i];
    return mismatch === 0;
  } catch {
    return false;
  }
}

// 商品詳細の購入先リンク（/go の署名トークン）。so=PRODUCT_DETAIL で「商品詳細→購入先クリック」を分けて数える。
export function productDetailSigner(url, env) {
  return async ({ d, m, j }) => {
    const sessionHash = await hashUser(url.searchParams.get('s') || '');
    const seed = crypto.randomUUID();
    // 2026-12-19 統括メモ（計測の穴）: 着地の utm_content（API は c=、商品ページの本文の SEO ボタンはページの utm_content）を
    // event_id の末尾に「:c=<値>」で残す（英数字・_・.・- だけ、40 文字まで）。既存行は変えない。
    const landing = productDetailLandingContent(url.searchParams.get('c') || url.searchParams.get('utm_content'));
    const token = await createTrackToken({
      u: sessionHash, r: seed, a: '', d, exp: Math.floor(Date.now() / 1000) + 86400 * 7,
      j: `${seed}:${j}${landing ? `:c=${landing}` : ''}`, c: 'PWA', m, so: 'PRODUCT_DETAIL'
    }, env.LINK_SIGNING_SECRET);
    return `${url.origin}/go?token=${encodeURIComponent(token)}`;
  };
}

// 2026-12-19: 商品ページの購入先クリックに残す着地の utm_content（例 20261219）。それ以外の文字は落とす。
export function productDetailLandingContent(value) {
  return String(value || '').trim().replace(/[^A-Za-z0-9_.-]/gu, '').slice(0, 40);
}

export async function createTrackToken(payload, secret) {
  const body = toBase64Url(bytesToBase64(encoder.encode(JSON.stringify(payload))));
  const signature = toBase64Url(bytesToBase64(await hmac(body, secret)));
  return `${body}.${signature}`;
}

export async function verifyTrackToken(token, secret, nowSeconds = Math.floor(Date.now() / 1000)) {
  const parts = String(token || '').split('.');
  if (parts.length !== 2) throw new Error('TRACK_TOKEN_FORMAT_INVALID');
  const expected = new Uint8Array(await hmac(parts[0], secret));
  const received = base64ToBytes(fromBase64Url(parts[1]));
  if (expected.length !== received.length) throw new Error('TRACK_TOKEN_SIGNATURE_INVALID');
  let mismatch = 0;
  for (let i = 0; i < expected.length; i += 1) mismatch |= expected[i] ^ received[i];
  if (mismatch !== 0) throw new Error('TRACK_TOKEN_SIGNATURE_INVALID');
  const payload = JSON.parse(new TextDecoder().decode(base64ToBytes(fromBase64Url(parts[0]))));
  if (!Number.isFinite(Number(payload.exp)) || Number(payload.exp) < nowSeconds) throw new Error('TRACK_TOKEN_EXPIRED');
  return payload;
}

export function isAllowedDestination(destination) {
  try {
    const url = new URL(destination);
    const host = url.hostname.toLowerCase().replace(/\.$/, '');
    return url.protocol === 'https:' && !url.username && !url.password
      && ALLOWED_DESTINATION_DOMAINS.some((domain) => host === domain || host.endsWith(`.${domain}`));
  } catch {
    return false;
  }
}

export function decorateAmazonAssociateDestination(destination, associateTag = '') {
  const source = String(destination || '');
  const tag = String(associateTag || '').trim();
  try {
    const url = new URL(source);
    const host = url.hostname.toLowerCase().replace(/\.$/, '');
    // 2026-08-17: 以前は /s と /dp・/gp/product だけをタグ付け対象にしていた
    // ため、Amazon公式のセール系ページ(/deals、/gp/goldbox、公式情報フィードが
    // 収集した各種キャンペーンURL)へ送客してもアフィリエイトタグが付かず、
    // クリックが発生しても適格販売になりようがなかった。
    // Amazonアソシエイトは対象ページの種類を限定していないので、
    // amazon.co.jp 配下は一律でタグ付けする。
    //
    // amazon.com は対象外のまま。アソシエイトは国ごとに別アカウントで、
    // JP用のタグ(hoshilu00-22)を .com へ付けても報酬は発生しない
    // (跨ぐにはOneLinkと各国アカウントが要る)。付けても無意味なうえ、
    // 「タグ付き=収益化済み」という誤解を生むので付けない。
    if (url.protocol !== 'https:' || (host !== 'amazon.co.jp' && !host.endsWith('.amazon.co.jp'))) {
      return source;
    }
    if (!/^[a-z0-9][a-z0-9-]{1,49}$/i.test(tag)) {
      url.searchParams.delete('tag');
      return url.toString();
    }
    url.searchParams.set('tag', tag);
    return url.toString();
  } catch {
    return source;
  }
}

// バリューコマースで提携済み(かつMyLink利用可能)の広告主ドメインだけを、
// クリック計測用のreferral URLで包む。フロントの直リンクはLinkSwitch
// (linkswitch-init.js + vcdal.js)がクリック時に変換するが、/go経由の
// 商品リンクはhrefがhoshilu.appなのでLinkSwitchが効かない。そこで
// /goのリダイレクト先で同じ変換をサーバー側から行う(2026-09-02)。
// 追加する場合は、必ずバリューコマース管理画面で提携済みになってから
// ドメインを足すこと。未提携の広告主を包むとクリックが無効になる。
// 楽天市場販促プログラムは2026-09-14に提携承認を確認済み。
// search/itemの直リンクだけを対象にし、楽天APIが返す既存の
// hb.afl.rakuten.co.jpアフィリエイトURLは二重計測を避けるため包まない。
// Amazonは別プログラム(タグ方式)。
const VALUE_COMMERCE_PARTNERED_HOSTS = Object.freeze([
  'shopping.yahoo.co.jp',            // Yahoo!ショッピング(LINEヤフー)
  'qoo10.jp',                        // Qoo10 (eBay Japan)
  'hands.net',                       // ハンズ ネットストア
  'matsukiyococokara-online.com',    // マツキヨココカラオンラインストア
  'shein.com'                        // SHEIN (jp.shein.com) 2026-09-18 大隆さん決定・提携承認後に有効
]);
const VALUE_COMMERCE_EXACT_PARTNERED_HOSTS = new Set([
  'search.rakuten.co.jp',            // 楽天市場の商品検索
  'item.rakuten.co.jp'               // 楽天市場の商品詳細
]);

function isValueCommerceRakutenDestination(destination) {
  try {
    const url = new URL(String(destination || ''));
    const host = url.hostname.toLowerCase().replace(/\.$/, '');
    return url.protocol === 'https:' && VALUE_COMMERCE_EXACT_PARTNERED_HOSTS.has(host);
  } catch {
    return false;
  }
}

// 2026-11-16: バリューコマースの pid は広告主（プログラム）ごとに違う。共通の VC_PID で包むと別の広告主へ着地する
// （Qoo10→Yahoo!、Yahoo!→マツキヨの事故）。VC_GO_REFERRAL_PIDS に「ドメイン:pid」をカンマ区切りで書いたモールだけ、
// そのモールの pid で包む。pid は大隆さんが管理画面の MyLink で作ったコードから取る。
export function valueCommercePidForHost(destination, pidsSetting = '') {
  const pairs = String(pidsSetting || '').split(',').map((entry) => entry.trim()).filter(Boolean)
    .map((entry) => entry.split(':').map((part) => part.trim().toLowerCase()))
    .filter(([host, pid]) => host && /^\d{1,12}$/.test(pid || ''));
  if (!pairs.length) return '';
  try {
    const url = new URL(String(destination || ''));
    if (url.protocol !== 'https:') return '';
    const host = url.hostname.toLowerCase().replace(/\.$/, '');
    // 提携済み一覧（VALUE_COMMERCE_PARTNERED_HOSTS）に無いドメインは、設定に書かれていても包まない。
    const partnered = VALUE_COMMERCE_PARTNERED_HOSTS.some((p) => host === p || host.endsWith(`.${p}`));
    if (!partnered) return '';
    const hit = pairs.find(([allowed]) => host === allowed || host.endsWith(`.${allowed}`));
    return hit ? hit[1] : '';
  } catch {
    return '';
  }
}

export function decorateValueCommerceDestination(destination, sid = '', pid = '') {
  const source = String(destination || '');
  const siteId = String(sid || '').trim();
  const adSpaceId = String(pid || '').trim();
  if (!/^\d{1,12}$/.test(siteId) || !/^\d{1,12}$/.test(adSpaceId)) return source;
  try {
    const url = new URL(source);
    if (url.protocol !== 'https:') return source;
    const host = url.hostname.toLowerCase().replace(/\.$/, '');
    const partnered = VALUE_COMMERCE_EXACT_PARTNERED_HOSTS.has(host)
      || VALUE_COMMERCE_PARTNERED_HOSTS.some(
        (allowed) => host === allowed || host.endsWith(`.${allowed}`)
      );
    if (!partnered) return source;
    const referral = new URL('https://ck.jp.ap.valuecommerce.com/servlet/referral');
    referral.searchParams.set('sid', siteId);
    referral.searchParams.set('pid', adSpaceId);
    referral.searchParams.set('vc_url', url.toString());
    return referral.toString();
  } catch {
    return source;
  }
}

const SELLER_PLAN_PRIORITY = Object.freeze({
  PARTNER: 0,
  PRO: 1,
  GROWTH: 2,
  LITE: 3
});

function offerIsActive(offer) {
  const state = String(
    offer?.listing_status || offer?.status || offer?.seller_status || ''
  ).toUpperCase();
  return offer?.active !== false
    && !['INACTIVE','REMOVED','DELETED','SUSPENDED','CLOSED'].includes(state)
    && !['OUT_OF_STOCK','UNAVAILABLE'].includes(String(offer?.stock_status || 'UNKNOWN').toUpperCase())
    && isAllowedDestination(offer?.product_url);
}

export function rankSellerOffers(offers = []) {
  return (Array.isArray(offers) ? offers : [])
    .map((offer, index) => ({ offer, index }))
    .filter(({ offer }) => offerIsActive(offer))
    .sort((left, right) => {
      const priority = Number(right.offer?.priority_listing === true) - Number(left.offer?.priority_listing === true);
      if (priority) return priority;
      if (left.offer?.priority_listing === true && right.offer?.priority_listing === true) {
        const leftPriorityTime = Date.parse(left.offer?.priority_started_at || '') || Number.MAX_SAFE_INTEGER;
        const rightPriorityTime = Date.parse(right.offer?.priority_started_at || '') || Number.MAX_SAFE_INTEGER;
        if (leftPriorityTime !== rightPriorityTime) return leftPriorityTime - rightPriorityTime;
      }
      const leftPlan = SELLER_PLAN_PRIORITY[String(left.offer?.seller_plan || left.offer?.plan || 'LITE').toUpperCase()] ?? SELLER_PLAN_PRIORITY.LITE;
      const rightPlan = SELLER_PLAN_PRIORITY[String(right.offer?.seller_plan || right.offer?.plan || 'LITE').toUpperCase()] ?? SELLER_PLAN_PRIORITY.LITE;
      const leftTime = Date.parse(left.offer?.registered_at || left.offer?.created_at || '') || Number.MAX_SAFE_INTEGER;
      const rightTime = Date.parse(right.offer?.registered_at || right.offer?.created_at || '') || Number.MAX_SAFE_INTEGER;
      return leftPlan - rightPlan || leftTime - rightTime || left.index - right.index;
    })
    .map(({ offer }) => offer);
}

export function candidateDestination(candidate) {
  const approvedOffer = rankSellerOffers(candidate?.offers)[0];
  if (approvedOffer) return { url: approvedOffer.product_url, offer: approvedOffer };
  return { url: '', offer: null };
}

export function marketplaceForDestination(destination) {
  const productMarketplace = marketplaceForProductUrl(destination);
  if (productMarketplace) return productMarketplace;
  try {
    const host = new URL(destination).hostname.toLowerCase().replace(/\.$/, '');
    if (host === 'amazon.co.jp' || host.endsWith('.amazon.co.jp') || host === 'amazon.com' || host.endsWith('.amazon.com')) return 'AMAZON_JP';
    if (host === 'rakuten.co.jp' || host.endsWith('.rakuten.co.jp')) return 'RAKUTEN_JP';
    if (host === 'qoo10.jp' || host.endsWith('.qoo10.jp')) return 'QOO10_JP';
    if (host === 'shein.com' || host.endsWith('.shein.com')) return 'SHEIN_JP';
    if (host === 'shopping.yahoo.co.jp' || host.endsWith('.shopping.yahoo.co.jp') || host === 'store.shopping.yahoo.co.jp' || host.endsWith('.store.shopping.yahoo.co.jp')) return 'YAHOO_JP';
  } catch {}
  return '';
}

const PRODUCT_MARKETPLACES = new Set(PRODUCT_MARKETPLACE_LIST);

// 2026-08-07: the results area is now two rows - the upper row holds
// candidates whose total cost including shipping was actually confirmed on a
// connected marketplace, the lower row holds candidates that really exist but
// whose price/stock could not be confirmed. Each row shows up to 30, so the
// worker has to be allowed to send up to 60. This was 30 for a single row;
// leaving it there meant the lower row could only ever be filled by starving
// the upper one.
export const CLIENT_CANDIDATE_LIMIT = 60;
export const CLIENT_CANDIDATE_ROW_LIMIT = 30;

export function isProductDetailDestination(destination) {
  return isAllowedDestination(destination) && Boolean(marketplaceForProductUrl(destination));
}

export function productMarketplaceOffers(offers = []) {
  const seen = new Set();
  return rankSellerOffers(offers).filter((offer) => {
    const marketplace = offer?.marketplace || marketplaceForDestination(offer?.product_url);
    if (!PRODUCT_MARKETPLACES.has(marketplace) || seen.has(marketplace) || !isProductDetailDestination(offer?.product_url)) return false;
    seen.add(marketplace);
    return true;
  }).map((offer) => ({ ...offer, marketplace: offer.marketplace || marketplaceForDestination(offer.product_url) })).slice(0, 10);
}

export function legacyAmazonProductLead(candidate = {}) {
  const asin = String(candidate.asin || '').trim().toUpperCase();
  const destination = String(candidate.amazon_jp_url || '').trim();
  if (!/^[A-Z0-9]{10}$/.test(asin) || !isProductDetailDestination(destination)) return '';
  if (marketplaceForDestination(destination) !== 'AMAZON_JP') return '';
  return new RegExp(`/(?:dp|gp/product)/${asin}(?:[/?]|$)`, 'i').test(new URL(destination).pathname)
    ? destination : '';
}

function offerSummary(offer) {
  if (!offer) return '';
  const labels = { AMAZON_JP: 'Amazon', RAKUTEN_JP: '楽天市場', YAHOO_JP: 'Yahoo!ショッピング' };
  const marketplace = labels[offer.marketplace] || offer.marketplace || '';
  const total = Number(offer.total_cost ?? (Number(offer.price || 0) + Number(offer.shipping_fee || 0)));
  const price = Number.isFinite(total) && total > 0
    ? `${offer.currency || 'JPY'} ${Math.round(total).toLocaleString('ja-JP')}` : '';
  const delivery = Number(offer.delivery_days || 0) > 0 ? `配送目安 ${Number(offer.delivery_days)}日` : '';
  return [marketplace, price, delivery].filter(Boolean).join(' / ');
}

export function isUsableProductQuery(query) {
  const value = String(query || '').normalize('NFKC').trim();
  return value.length >= 2 || /^[\p{Script=Han}\p{Script=Katakana}]$/u.test(value);
}

// A deictic phrase such as "これ" only makes sense together with the image or
// post. If multimodal interpretation fails, searching that phrase across
// marketplaces would look like success while returning unrelated products.
export function isIndependentSearchText(query) {
  return isIndependentSearchInputText(query);
}

// General shopper APIs only need proof that the processing notice was shown;
// they do not collect an affirmative consent checkbox. `consent: true` remains
// accepted during the rolling upgrade so an older cached PWA can still search.
// Seller and measurement consent use separate validators and must not call this.
export function requireProcessingNotice(payload = {}) {
  const input = payload && typeof payload === 'object' ? payload : {};
  if (input.processing_notice_shown === true || input.consent === true) return true;
  throw new Error('PROCESSING_NOTICE_REQUIRED');
}

async function readPublicApiJson(request, maximumBytes) {
  const parsed = await readBoundedJson(request, maximumBytes);
  if (parsed.ok) return parsed.value;
  throw new Error(parsed.error === 'REQUEST_TOO_LARGE'
    ? 'REQUEST_TOO_LARGE' : 'REQUEST_JSON_INVALID');
}

function publicApiErrorStatus(code, clientErrors, fallbackStatus = 500) {
  if (code === 'REQUEST_TOO_LARGE') return 413;
  if (code === 'REQUEST_JSON_INVALID' || clientErrors.includes(code)) return 400;
  return fallbackStatus;
}

export function validateKnowledgeRequest(payload) {
  payload = payload || {};
  const query = String(payload.query || '').trim();
  const socialUrl = normalizeSocialPostUrl(payload.social_url);
  const searchImage = normalizeInlineSearchImage(payload.image);
  const sessionId = String(payload.session_id || '').trim();
  const turnstileToken = String(payload.turnstile_token || '').trim();
  requireProcessingNotice(payload);
  if (query.length > 200 || (!isUsableProductQuery(query) && !socialUrl && !searchImage)) {
    throw new Error('QUERY_LENGTH_INVALID');
  }
  if (!/^[A-Za-z0-9_-]{16,100}$/.test(sessionId)) throw new Error('SESSION_ID_INVALID');
  // 2026-09-24: 文字だけの検索に限り、トークン無しを受け付ける（上限付き。src/tokenless-search.mjs）。
  // 写真・投稿URLは Vision を呼ぶので、これまでどおりトークン必須。
  if (turnstileToken.length > 2048 || (!turnstileToken && (socialUrl || searchImage))) throw new Error('TURNSTILE_TOKEN_INVALID');
  const language = ['JA','EN','ZH','KO'].includes(payload.language) ? payload.language : 'JA';
  const searchAttempt = Number.isInteger(payload.search_attempt)
    ? Math.min(2, Math.max(1, payload.search_attempt)) : 1;
  const cleanAttribution = (value) => String(value || '').trim()
    .replace(/[^\p{L}\p{N}_.-]/gu, '').slice(0, 80);
  const attribution = {
    source: cleanAttribution(payload.source),
    medium: cleanAttribution(payload.medium),
    campaign: cleanAttribution(payload.campaign),
    content: cleanAttribution(payload.content)
  };
  const deferPreviews = payload.defer_previews === true;
  // 「これですか？」で利用者が「違う」と答えた候補名。次の候補出しに渡し、D1にも残す。
  const rejectedCandidates = (Array.isArray(payload.rejected_candidates) ? payload.rejected_candidates : [])
    .map((value) => sanitizeAiOutputText(redactSearchPersonalData(String(value || '')), 160)).filter(Boolean).slice(0, 8);
  // YES を押したときに、元の質問文（言い換え後ではなく利用者が入力したもの）を受け取る。
  // これがあると「同じ質問には前回当たった答えを D1 から返す」ができる。
  const identifyOriginalQuery = String(payload.identify_original_query || '').trim().slice(0, 200);
  const rawAiCandidate = payload.ai_candidate_fallback && typeof payload.ai_candidate_fallback === 'object'
    ? payload.ai_candidate_fallback : null;
  const cleanCandidateText = (value, max) => sanitizeAiOutputText(
    redactSearchPersonalData(String(value || '')), max
  );
  const aiCandidateName = cleanCandidateText(rawAiCandidate?.name, 160);
  const aiCandidateFallback = aiCandidateName ? {
    name: aiCandidateName,
    brand: cleanCandidateText(rawAiCandidate?.brand, 120),
    reason: cleanCandidateText(rawAiCandidate?.reason, 300),
    matched_features: sanitizeAiOutputList(
      (Array.isArray(rawAiCandidate?.matched_features) ? rawAiCandidate.matched_features : [])
        .map((value) => redactSearchPersonalData(String(value || ''))),
      8, 100
    ),
    match_score: Math.max(0, Math.min(100, Math.round(Number(rawAiCandidate?.match_score) || 0)))
  } : null;
  return {
    query, session_id: sessionId, turnstile_token: turnstileToken, language, search_attempt: searchAttempt,
    processing_notice_shown: true, attribution, ai_candidate_fallback: aiCandidateFallback,
    social_url: socialUrl, search_image: searchImage, defer_previews: deferPreviews,
    rejected_candidates: rejectedCandidates, identify_original_query: identifyOriginalQuery,
    traffic_class: classifyGrowthTraffic(attribution),
    // 「続き」（間に合わなかったモールの取り直し）用。本検索の応答に付けた署名付きトークンをそのまま返す。
    followup_token: String(payload.followup_token || '').trim().slice(0, 4096)
  };
}

export function mergeAiRefinedSearchQuery(originalQuery, refinedQuery) {
  const original = redactSearchPersonalData(originalQuery).replace(/\s+/gu, ' ').trim().slice(0, 200);
  const refined = redactSearchPersonalData(refinedQuery).replace(/\s+/gu, ' ').trim().slice(0, 200);
  if (refined.length < 2 || refined.toLocaleLowerCase() === original.toLocaleLowerCase()) return original;
  // 「これ」「it」のような指示語は画像・投稿URLが解析できた後には検索条件に
  // ならない。解析結果へ併記するとモールのAND検索を狭めるため、意味を単独で
  // 持たない原文だけは捨てる。色・サイズなど独立した制約は従来どおり残す。
  if (!isIndependentSearchText(original)) return refined;
  // AIが元条件を落としても検索条件を失わないよう、意味のある原文を併記する。
  if (refined.toLocaleLowerCase().includes(original.toLocaleLowerCase())) return refined;
  const refinedBudget = Math.max(0, 199 - original.length);
  const prefix = refined.slice(0, refinedBudget).trim();
  return prefix ? `${prefix} ${original}` : original;
}

// HOSHILU AI Chat (2026-08-05): shares the same session/Turnstile/processing-
// notice gate as /api/knowledge rather than inventing a separate auth path.
export function validateChatRequest(payload) {
  payload = payload || {};
  const sessionId = String(payload.session_id || '').trim();
  const turnstileToken = String(payload.turnstile_token || '').trim();
  requireProcessingNotice(payload);
  if (!/^[A-Za-z0-9_-]{16,100}$/.test(sessionId)) throw new Error('SESSION_ID_INVALID');
  if (!turnstileToken || turnstileToken.length > 2048) throw new Error('TURNSTILE_TOKEN_INVALID');
  const history = Array.isArray(payload.history) ? payload.history.slice(0, 8) : [];
  if (!history.length) throw new Error('CHAT_HISTORY_EMPTY');
  const language = ['JA','EN','ZH','KO'].includes(payload.language) ? payload.language : 'JA';
  const mode = payload.mode === 'IDENTIFY' ? 'IDENTIFY' : 'REFINE';
  return { history, session_id: sessionId, turnstile_token: turnstileToken, language, mode, processing_notice_shown: true };
}

export function getEnvironmentReadiness(env = {}) {
  const missing = REQUIRED_ENV.filter((name) => !String(env[name] || '').trim());
  const weak = ['GAS_BRIDGE_SECRET', 'LINK_SIGNING_SECRET'].filter((name) => {
    const value = String(env[name] || '');
    return value && value.length < 32;
  });
  if (env.ADMIN_AUTH_ID && String(env.ADMIN_AUTH_ID).length < 3) weak.push('ADMIN_AUTH_ID');
  if (env.ADMIN_AUTH_PASSWORD && String(env.ADMIN_AUTH_PASSWORD).length < 8) {
    weak.push('ADMIN_AUTH_PASSWORD');
  }
  if (env.ADMIN_SESSION_SECRET && String(env.ADMIN_SESSION_SECRET).length < 64) {
    weak.push('ADMIN_SESSION_SECRET');
  }
  if (env.SELLER_AUTH_ID && String(env.SELLER_AUTH_ID).length < 3) weak.push('SELLER_AUTH_ID');
  if (env.SELLER_AUTH_PASSWORD && String(env.SELLER_AUTH_PASSWORD).length < 12) {
    weak.push('SELLER_AUTH_PASSWORD');
  }
  if (env.AUTH_SESSION_SECRET && String(env.AUTH_SESSION_SECRET).length < 64) {
    weak.push('AUTH_SESSION_SECRET');
  }
  const sellerTenantValue = String(env.SELLER_ALLOWED_TENANTS || env.SELLER_TENANT || '').trim();
  const sellerTenantsValid = sellerTenantValue
    .split(',').map((value) => value.trim().toLowerCase()).filter(Boolean)
    .every((value) => /^[a-z0-9_-]{1,32}$/.test(value));
  if (sellerTenantValue && !sellerTenantsValid) weak.push('SELLER_ALLOWED_TENANTS');
  for (const name of REQUIRED_ENV) {
    if (env[name] && unsafeExampleValue(env[name]) && !weak.includes(name)) weak.push(name);
  }
  for (const name of ['SELLER_AUTH_ID', 'SELLER_AUTH_PASSWORD', 'AUTH_SESSION_SECRET']) {
    if (env[name] && unsafeExampleValue(env[name]) && !weak.includes(name)) weak.push(name);
  }
  let backendUrlValid = false;
  try {
    const url = trustedGasUrl(env.GAS_BACKEND_URL);
    backendUrlValid = !unsafeExampleValue(url.href);
  } catch {}
  const lineSecret = Boolean(String(env.LINE_CHANNEL_SECRET || '').trim());
  const lineToken = Boolean(String(env.LINE_CHANNEL_ACCESS_TOKEN || '').trim());
  const lineConfigured = lineSecret && lineToken;
  const linePartial = lineSecret !== lineToken;
  const mywatchSecret = String(env.MYWATCH_CRON_SECRET || '');
  const unmetDemandSecret = String(env.UNMET_DEMAND_SYNC_SECRET || '');
  const spApiClientId = Boolean(String(env.SPAPI_LWA_CLIENT_ID || '').trim());
  const spApiClientSecret = Boolean(String(env.SPAPI_LWA_CLIENT_SECRET || '').trim());
  const spApiTenants = spApiConfiguredTenants(env);
  const spApiRefreshConfigured = ['ITG','ITT','MC2'].filter((tenant) =>
    Boolean(String(env[`SPAPI_REFRESH_TOKEN_${tenant}`] || '').trim()));
  const adminConfigured = ['ADMIN_AUTH_ID', 'ADMIN_AUTH_PASSWORD', 'ADMIN_SESSION_SECRET']
    .every((name) => Boolean(String(env[name] || '').trim()));
  const sellerAuthNames = ['SELLER_AUTH_ID', 'SELLER_AUTH_PASSWORD', 'AUTH_SESSION_SECRET'];
  const sellerAuthValuesPresent = sellerAuthNames.filter((name) => Boolean(String(env[name] || '').trim()));
  const sellerAuthConfigured = sellerAuthValuesPresent.length === sellerAuthNames.length &&
    Boolean(sellerTenantValue) && sellerTenantsValid;
  const sellerAuthPartial = (sellerAuthValuesPresent.length > 0 || Boolean(sellerTenantValue)) &&
    !sellerAuthConfigured;
  const adminValues = [
    env.ADMIN_AUTH_ID, env.ADMIN_AUTH_PASSWORD, env.ADMIN_SESSION_SECRET,
    env.SELLER_AUTH_ID, env.SELLER_AUTH_PASSWORD, env.AUTH_SESSION_SECRET,
    env.SOCIAL_ADMIN_SECRET, env.GAS_BRIDGE_SECRET, env.LINK_SIGNING_SECRET
  ].filter((value) => Boolean(String(value || ''))).map(String);
  const adminCredentialsDistinct = adminConfigured &&
    new Set(adminValues).size === adminValues.length;
  const searchInputConfigured = searchInputAnalysisConfigured(env);
  const visualWebDetectionConfigured = googleVisualWebDetectionConfigured(env);
  const yahooConfigured = yahooShoppingApiConfigured(env);
  const yahooCoordinatorConfigured = Boolean(
    env.YAHOO_REQUEST_COORDINATOR?.idFromName && env.YAHOO_REQUEST_COORDINATOR?.get
  );
  if (yahooConfigured && !yahooCoordinatorConfigured) missing.push('YAHOO_REQUEST_COORDINATOR');
  if (env.GEMINI_API_KEY && !searchInputConfigured && !weak.includes('GEMINI_API_KEY')) {
    weak.push('GEMINI_API_KEY');
  }
  const ready = missing.length === 0 && weak.length === 0 && backendUrlValid &&
    !linePartial && !sellerAuthPartial && adminCredentialsDistinct && searchInputConfigured;
  return {
    ready,
    release: RELEASE,
    missing,
    weak,
    checks: {
      gas_backend_https: backendUrlValid,
      gas_backend_trusted: backendUrlValid,
      pwa_configured: missing.length === 0 && weak.length === 0 && backendUrlValid &&
        searchInputConfigured,
      line_configured: lineConfigured,
      line_partial: linePartial,
      mywatch_configured: mywatchSecret.length >= 32,
      mywatch_weak: Boolean(mywatchSecret) && mywatchSecret.length < 32,
      unmet_demand_sync_configured: unmetDemandSecret.length >= 32,
      unmet_demand_sync_weak: Boolean(unmetDemandSecret) && unmetDemandSecret.length < 32,
      sp_api_base_configured: spApiClientId && spApiClientSecret,
      sp_api_partial: spApiClientId !== spApiClientSecret ||
        (spApiRefreshConfigured.length > 0 && !(spApiClientId && spApiClientSecret)),
      sp_api_configured_tenants: spApiTenants,
      sp_api_configured_tenant_count: spApiTenants.length,
      admin_auth_configured: adminConfigured,
      admin_auth_weak: weak.some((name) => name.startsWith('ADMIN_')),
      admin_credentials_distinct: adminCredentialsDistinct,
      seller_auth_configured: sellerAuthConfigured,
      seller_auth_partial: sellerAuthPartial,
      seller_auth_weak: weak.some((name) =>
        sellerAuthNames.includes(name) || name === 'SELLER_ALLOWED_TENANTS'),
      amazon_associate_link_configured: String(env.AMAZON_ASSOCIATE_TAG || '').trim() === 'hoshilu00-22',
      amazon_creators_configured: creatorsApiConfigured(env),
      rakuten_marketplace_configured: rakutenApiConfigured(env),
      yahoo_shopping_configured: yahooConfigured,
      yahoo_request_coordinator_configured: yahooCoordinatorConfigured,
      social_autopilot_enabled: env.SOCIAL_AUTOPILOT_ENABLED === 'true',
      // 診断用（2026-08-08追加）: verifyTurnstile()はTURNSTILE_SECRET_KEY未設定だと
      // TURNSTILE_NOT_CONFIGURED を投げるが、そのエラーコードはhandleAiChatApi等の
      // clientErrors許可リストに含まれていないため、本番でTURNSTILE_SECRET_KEYが
      // 未設定だとAIチャット系エンドポイントが全件HTTP 500になる。この仮説を
      // /health だけで即座に確認できるようにする。
      turnstile_configured: Boolean(String(env.TURNSTILE_SECRET_KEY || '').trim()),
      search_input_analysis_configured: searchInputConfigured,
      google_visual_web_detection_configured: visualWebDetectionConfigured,
      ai_chat_configured: chatIntentConfigured(env),
      ai_price_comparison_configured: priceComparisonConfigured(env)
    }
  };
}

function boundedRequestSignal(signal, timeoutMs) {
  const timeout = AbortSignal.timeout(Math.max(100, Number(timeoutMs) || 5000));
  return signal ? AbortSignal.any([signal, timeout]) : timeout;
}

async function verifyTurnstile(token, env, remoteIp, signal) {
  if (!env.TURNSTILE_SECRET_KEY) throw new Error('TURNSTILE_NOT_CONFIGURED');
  // 空のトークンは siteverify に送るまでもなく無効（2026-09-24 以降、文字検索の検証器は空を通すため）。
  if (!String(token || '').trim()) throw new Error('TURNSTILE_TOKEN_INVALID');
  let response;
  try {
    response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ secret: env.TURNSTILE_SECRET_KEY, response: token, remoteip: remoteIp || undefined }),
      redirect: 'manual',
      signal: boundedRequestSignal(signal, 5000)
    });
  } catch (error) {
    if (error?.name === 'TimeoutError' || error?.name === 'AbortError') throw new Error('TURNSTILE_TIMEOUT');
    throw error;
  }
  if (!response.ok) throw new Error('TURNSTILE_HTTP_ERROR');
  const result = await response.json();
  if (!result.success) throw new Error('TURNSTILE_VERIFICATION_FAILED');
}

async function hashUser(value) {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(String(value || '')));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

// HOSHILU GAS→Web移行 (docs/HOSHILU_GAS_TO_WEB_MIGRATION_BRIEF_2026-08-06.md §3,
// gas/MeasurementEngine.gs, gas/MarketplaceMeasurementEngine.gs): Worker→GASの
// callGas(env,'TRACK',...)は変更せず、その並走としてD1へも同じイベントを記録
// する。gas/LineIntegration.gs track()と同じくチャネルごとに1件だけ設定された
// 契約(env.LINE_CONTRACT_ID/env.PWA_CONTRACT_ID)からtenant/account_type/
// account_idを補い、campaign_idは`${channel}_PILOT`、experiment_variantは
// 'P_GATE'固定とする。契約が未設定・D1未同期の間は無条件でno-op。
async function recordMeasurementEventsToD1(env, channel, events) {
  if (!env.PRODUCT_DB || !Array.isArray(events) || !events.length) return;
  const contractId = String((channel === 'PWA' ? env.PWA_CONTRACT_ID : env.LINE_CONTRACT_ID) || '').trim();
  if (!contractId) return;
  try {
    const contract = await findContractInD1(env, contractId);
    if (!contract) return;
    const campaignId = `${channel}_PILOT`;
    const kpiEvents = events.map((event) => ({
      event_id: event.event_id, occurred_at: event.occurred_at, event_type: event.event_type,
      tenant: contract.tenant, account_type: contract.account_type, account_id: contract.account_id,
      session_id: event.user_hash, recommendation_id: event.recommendation_id, campaign_id: campaignId,
      experiment_variant: 'P_GATE', asin: event.asin, consent: true, source: channel
    }));
    await recordKpiEvents(env, kpiEvents);
    const marketplaceEvents = events.filter((event) => event.marketplace).map((event) => ({
      event_id: event.event_id, occurred_at: event.occurred_at, tenant: contract.tenant,
      account_type: contract.account_type, account_id: contract.account_id, session_id: event.user_hash,
      recommendation_id: event.recommendation_id, asin: event.asin, marketplace: event.marketplace,
      event_type: event.event_type, channel, consent: true
    }));
    if (marketplaceEvents.length) await recordMarketplaceKpiEvents(env, marketplaceEvents);
  } catch (error) {
    console.warn('KPI_D1_RECORD_FALLBACK', { channel, error: String(error.message || error) });
  }
}

const TRUSTED_GAS_HOSTS = new Set(['script.google.com', 'script.googleusercontent.com']);
const GAS_REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);
const GAS_MAX_REDIRECTS = 2;

function trustedGasUrl(value) {
  let url;
  try { url = new URL(String(value || '')); } catch { throw new Error('GAS_URL_INVALID'); }
  if (url.protocol !== 'https:' || url.port || url.username || url.password ||
      !TRUSTED_GAS_HOSTS.has(url.hostname.toLowerCase())) {
    throw new Error('GAS_URL_NOT_TRUSTED');
  }
  if (!url.pathname.startsWith('/macros/')) throw new Error('GAS_URL_NOT_TRUSTED');
  return url;
}

export async function fetchTrustedGasBackend(urlValue, init, fetchImpl = fetch) {
  let url = trustedGasUrl(urlValue);
  const options = { ...init, redirect: 'manual' };
  for (let redirectCount = 0; ; redirectCount += 1) {
    const response = await fetchImpl(url.toString(), options);
    if (!GAS_REDIRECT_STATUSES.has(response.status)) return response;
    if (redirectCount >= GAS_MAX_REDIRECTS) throw new Error('GAS_REDIRECT_LIMIT');
    const location = response.headers.get('location');
    if (!location) throw new Error('GAS_REDIRECT_INVALID');
    try {
      url = trustedGasUrl(new URL(location, url).toString());
    } catch {
      throw new Error('GAS_REDIRECT_NOT_TRUSTED');
    }
  }
}

async function callGas(env, action, body) {
  // 2026-10-03 検索時間短縮: KNOWLEDGE は D1・AI 変換と並列で、1.2 秒で返らなければ D1 の結果だけで進む。
  // 2026-11-15: D1 実測（7 日・320 回）で 1.2 秒以内に返った回は 0。毎回 1.2 秒まるごと待っていたので 0.4 秒に縮める
  // （結果は今と同じ＝D1 だけで進む）。戻す時は GAS_KNOWLEDGE_TIMEOUT_MS=1200。
  const knowledgeTimeoutMs = Math.max(100, Math.min(5000, Number(env.GAS_KNOWLEDGE_TIMEOUT_MS) || 400));
  const timeoutMs = action === 'KNOWLEDGE' ? knowledgeTimeoutMs : action === 'EVENT' ? 3000 : 5000;
  const response = await fetchTrustedGasBackend(env.GAS_BACKEND_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ bridge_secret: env.GAS_BRIDGE_SECRET, action, ...body }),
    signal: AbortSignal.timeout(timeoutMs)
  });
  if (!response.ok) throw new Error(`GAS_HTTP_${response.status}`);
  const payload = await response.json();
  if (!payload.ok) throw new Error(payload.error?.code || 'GAS_RESPONSE_ERROR');
  return payload.result;
}

export async function buildReplyMessages(result, origin, env, event) {
  const candidates = Array.isArray(result.candidates) ? result.candidates.slice(0, 3) : [];
  const messages = [{ type: 'text', text: String(result.message || '商品を見つけられませんでした。').slice(0, 5000) }];
  const userId = event.source?.userId || event.source?.groupId || event.source?.roomId || '';
  const userHash = await hashUser(userId || event.webhookEventId);
  for (const candidate of candidates) {
    const selected = candidateDestination(candidate);
    const destination = selected.url;
    let trackingUrl = '';
    if (isAllowedDestination(destination)) {
      const token = await createTrackToken({
        u: userHash, r: result.query_id || event.webhookEventId, a: candidate.asin,
        d: destination, exp: Math.floor(Date.now() / 1000) + 86400 * 7,
        j: `${event.webhookEventId}:${candidate.asin}`, c: 'LINE',
        m: selected.offer?.marketplace || marketplaceForDestination(destination)
      }, env.LINK_SIGNING_SECRET);
      trackingUrl = `${origin}/go?token=${encodeURIComponent(token)}`;
    }
    const lines = [
      `${candidate.rank || messages.length}. ${candidate.display_name || candidate.product_name || candidate.asin}`,
      candidate.description || '', offerSummary(selected.offer), trackingUrl
    ].filter(Boolean);
    messages.push({ type: 'text', text: lines.join('\n').slice(0, 5000) });
  }
  return messages.slice(0, 4);
}

async function replyToLine(replyToken, messages, env) {
  const response = await fetch('https://api.line.me/v2/bot/message/reply', {
    method: 'POST',
    headers: {
      authorization: `Bearer ${env.LINE_CHANNEL_ACCESS_TOKEN}`,
      'content-type': 'application/json'
    },
    body: JSON.stringify({ replyToken, messages }),
    redirect: 'manual'
  });
  if (!response.ok) throw new Error(`LINE_REPLY_${response.status}`);
}

async function pushToLine(userId, messages, env) {
  if (!userId || !messages.length) return;
  const response = await fetch('https://api.line.me/v2/bot/message/push', {
    method: 'POST',
    headers: {
      authorization: `Bearer ${env.LINE_CHANNEL_ACCESS_TOKEN}`,
      'content-type': 'application/json'
    },
    body: JSON.stringify({ to: userId, messages: messages.slice(0, 5) }),
    redirect: 'manual'
  });
  if (!response.ok) throw new Error(`LINE_PUSH_${response.status}`);
}

async function buildLineProductCards(result, origin, env, event) {
  const candidates = Array.isArray(result?.candidates) ? result.candidates.slice(0, 3) : [];
  if (!candidates.length) return [];
  const userId = event.source?.userId || '';
  const userHash = await hashUser(userId || event.webhookEventId);
  const bubbles = [];
  for (const candidate of candidates) {
    const selected = candidateDestination(candidate);
    if (!isAllowedDestination(selected.url)) continue;
    const token = await createTrackToken({
      u: userHash, r: result.query_id || event.webhookEventId, a: candidate.asin,
      d: selected.url, exp: Math.floor(Date.now() / 1000) + 86400 * 7,
      j: `${event.webhookEventId}:${candidate.asin}:PUSH`, c: 'LINE',
      m: selected.offer?.marketplace || marketplaceForDestination(selected.url)
    }, env.LINK_SIGNING_SECRET);
    const trackingUrl = `${origin}/go?token=${encodeURIComponent(token)}`;
    const bubble = {
      type: 'bubble',
      body: {
        type: 'box', layout: 'vertical', spacing: 'md',
        contents: [
          { type: 'text', text: String(candidate.display_name || candidate.product_name || candidate.asin), weight: 'bold', wrap: true, size: 'md' },
          { type: 'text', text: String(candidate.description || offerSummary(selected.offer) || '候補の商品です。'), wrap: true, size: 'sm', color: '#666666', maxLines: 3 }
        ]
      },
      footer: {
        type: 'box', layout: 'vertical',
        contents: [{ type: 'button', style: 'primary', color: '#6C4CFF', action: { type: 'uri', label: '商品を見る', uri: trackingUrl } }]
      }
    };
    const imageUrl = String(candidate.image_url || candidate.image || '').trim();
    if (/^https:\/\//i.test(imageUrl)) {
      bubble.hero = { type: 'image', url: imageUrl, size: 'full', aspectRatio: '1:1', aspectMode: 'cover' };
    }
    bubbles.push(bubble);
  }
  if (!bubbles.length) return [];
  return [
    { type: 'text', text: '商品候補が見つかりました。近いものを選んで確認できます。' },
    { type: 'flex', altText: 'HOSHILUの商品候補', contents: { type: 'carousel', contents: bubbles } }
  ];
}

const delay = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

async function pushCompletedLineSearch(event, origin, env) {
  const userId = event.source?.userId;
  if (!userId) return;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    await delay(attempt === 0 ? 2500 : 3500);
    try {
      const result = await callGas(env, 'EVENT', { event });
      if (result?.status === 'PROCESSING') continue;
      const messages = await buildLineProductCards(result, origin, env, event);
      if (messages.length) await pushToLine(userId, messages, env);
      return;
    } catch (error) {
      console.error('LINE_ASYNC_SEARCH_FAILED', String(error?.message || error));
    }
  }
}

export async function buildLineFallbackMessages(event, origin, env) {
  const query = String(event?.message?.text || '').trim().slice(0, 200);
  if (!query) {
    return [{ type: 'text', text: '探しているものを文章で送ってください。見た目・用途・見た場所など、覚えていることだけで大丈夫です。' }];
  }
  const isLightUpCase = /(?:スマホ|phone|iphone|携帯).*(?:ケース|case)|(?:ケース|case).*(?:スマホ|phone|iphone|携帯)/iu.test(query)
    && /(?:光|led|発光|蓄光|ネオン|luminous|glow)/iu.test(query);
  const directions = isLightUpCase
    ? [
        { label: 'LEDで光るケース', query: `${query} LED 電源式 発光` },
        { label: 'iPhone対応を探す', query: `${query} iPhone MagSafe 対応機種` },
        { label: '蓄光・ネオン系', query: `${query} 蓄光 夜光 ネオン glow in the dark` }
      ]
    : [
        { label: '条件に近い商品', query },
        { label: '特徴を重視して探す', query: `${query} 特徴` },
        { label: '似た商品まで広げる', query: `${query} 類似商品` }
      ];
  const userId = event.source?.userId || event.source?.groupId || event.source?.roomId || '';
  const userHash = await hashUser(userId || event.webhookEventId || crypto.randomUUID());
  const recommendationId = String(event.webhookEventId || crypto.randomUUID());
  const bubbles = [];
  for (let index = 0; index < directions.length; index += 1) {
    const direction = directions[index];
    const destination = buildAmazonSearchDestination(direction.query, env.AMAZON_ASSOCIATE_TAG);
    let url = destination;
    try {
      const token = await createTrackToken({
        u: userHash, r: recommendationId, a: '', d: destination,
        exp: Math.floor(Date.now() / 1000) + 60 * 30,
        j: `${recommendationId}:LINE_FALLBACK:${index + 1}`,
        c: 'LINE', m: 'AMAZON_JP', t: 'SEARCH_FALLBACK',
        g: 'unclassified', x: 'UNATTRIBUTED'
      }, env.LINK_SIGNING_SECRET);
      url = `${origin}/go?token=${encodeURIComponent(token)}`;
    } catch {}
    bubbles.push({
      type: 'bubble',
      body: {
        type: 'box', layout: 'vertical', spacing: 'md',
        contents: [
          { type: 'text', text: `候補 ${index + 1}`, size: 'xs', color: '#6C4CFF', weight: 'bold' },
          { type: 'text', text: direction.label, size: 'md', weight: 'bold', wrap: true },
          { type: 'text', text: buildAmazonSearchKeywords(direction.query), size: 'xs', color: '#777777', wrap: true, maxLines: 3 }
        ]
      },
      footer: {
        type: 'box', layout: 'vertical',
        contents: [{ type: 'button', style: 'primary', color: '#6C4CFF', action: { type: 'uri', label: 'Amazonで商品を見る', uri: url } }]
      }
    });
  }
  return [
    {
      type: 'text',
      text: `広告：以下はAmazonアソシエイトリンクです。Amazonのアソシエイトとして、HOSHILUは適格販売により収入を得ています。\n「${query}」から、近い商品を探せる3候補を作りました。横にスライドして選べます。`.slice(0, 5000)
    },
    { type: 'flex', altText: `「${query}」の商品検索候補3件`, contents: { type: 'carousel', contents: bubbles } },
    {
      type: 'text',
      text: 'さらに近づけるキーワードを選べます。覚えているものをタップしてください。',
      quickReply: {
        items: suggestedKeywordOptions(query, 'JA').map((keyword) => ({
          type: 'action',
          action: {
            type: 'message',
            label: String(keyword).slice(0, 20),
            text: `${query} / ${keyword}`.slice(0, 300)
          }
        }))
      }
    }
  ];
}

async function processLineEvent(event, origin, env, ctx) {
  try {
    const result = await callGas(env, 'EVENT', { event });
    if (result.status === 'PROCESSING') {
      await replyToLine(event.replyToken, await buildLineFallbackMessages(event, origin, env), env);
      await pushCompletedLineSearch(event, origin, env);
      return;
    }
    const messages = await buildReplyMessages(result, origin, env, event);
    await replyToLine(event.replyToken, messages, env);
    const userId = event.source?.userId || event.source?.groupId || event.source?.roomId || '';
    const events = impressionEvents(result, event, await hashUser(userId || event.webhookEventId));
    if (events.length) {
      ctx.waitUntil(callGas(env, 'TRACK', { events, channel: 'LINE' }));
      ctx.waitUntil(recordMeasurementEventsToD1(env, 'LINE', events));
    }
  } catch (error) {
    console.error('LINE_EVENT_FAILED', String(error?.message || error));
    await replyToLine(event.replyToken, await buildLineFallbackMessages(event, origin, env), env);
    await pushCompletedLineSearch(event, origin, env);
  }
}

function impressionEvents(result, event, userHash) {
  return (result.candidates || []).slice(0, 3).map((candidate) => ({
    event_id: `${event.webhookEventId}:IMPRESSION:${candidate.asin}`,
    occurred_at: new Date().toISOString(), user_hash: userHash,
    recommendation_id: result.query_id || event.webhookEventId,
    asin: candidate.asin, event_type: 'IMPRESSION'
  }));
}

// 2026-11-08 値下がりの「LINEで知らせる」: 「見張る：番号」「やめる」は検索に回さず、ここで返信まで済ませる。
async function processLineEventWithWatch(event, origin, env, ctx) {
  try {
    const handled = await handleLineWatchMessage(event, env, {
      reply: (text) => replyToLine(event.replyToken, [{ type: 'text', text }], env)
    });
    if (handled) return;
  } catch (error) {
    console.error('LINE_WATCH_MESSAGE_FAILED', String(error?.message || error).slice(0, 80));
  }
  return processLineEvent(event, origin, env, ctx);
}

async function handleWebhook(request, env, ctx) {
  const rawBody = await request.text();
  const valid = await verifyLineSignature(rawBody, request.headers.get('x-line-signature'), env.LINE_CHANNEL_SECRET);
  if (!valid) return new Response('unauthorized', { status: 401 });
  const payload = JSON.parse(rawBody);
  if (!Array.isArray(payload.events) || payload.events.length === 0) return new Response('ok');
  const origin = new URL(request.url).origin;
  const tasks = payload.events
    .filter((event) => event.replyToken)
    .map((event) => processLineEventWithWatch(event, origin, env, ctx));
  if (tasks.length) ctx.waitUntil(Promise.allSettled(tasks));
  return new Response('ok');
}

async function handleRedirect(request, env, ctx) {
  try {
    const token = new URL(request.url).searchParams.get('token');
    const payload = await verifyTrackToken(token, env.LINK_SIGNING_SECRET);
    if (!isAllowedDestination(payload.d)) return new Response('destination not allowed', { status: 400 });
    // 2026-12-17: 同じ接続元から 10 分に 20 回を超えたら購入先へ飛ばさない（楽天アフィリエイトへの自動クリックを防ぐ。outbound-rate-guard.mjs）。
    if (await goRateExceeded(request, { secret: env.LINK_SIGNING_SECRET, disabled: String(env.GO_RATE_GUARD_ENABLED || '').toLowerCase() === 'false' })) {
      return goRateLimitedResponse();
    }
    const occurredAt = new Date().toISOString();
    const events = trackingEventsForPayload(payload, occurredAt);
    const channel = payload.c === 'PWA' ? 'PWA' : 'LINE';
    // 2026-10-31: 商品ページを検索エンジンに出した 10/25 から、/go（商品詳細から）が 7 日で 756 件。
    // 全部 seo リンク・セッション無しで、人のクリックは 9 件だった（クローラが「楽天市場で買う」を辿っていた）。
    // 名乗っているクローラは送客・前払い消化・計測に数えない（リダイレクトはそのまま返す）。
    if (isCrawlerUserAgent(request.headers.get('user-agent'))) {
      return Response.redirect(payload.d, 302);
    }
    if (payload.t === 'SEARCH_FALLBACK') {
      ctx.waitUntil(recordUnmetDemandEvent(env, payload, occurredAt, channel));
    }
    ctx.waitUntil(callGas(env, 'TRACK', { events, channel }));
    ctx.waitUntil(recordMeasurementEventsToD1(env, channel, events));
    // v4.3 Priority 5 (section 27-28): 送客計測基盤。既存の計測(callGas/
    // recordMeasurementEventsToD1)には一切手を加えず、追加でこのイベントも
    // 記録する。失敗してもリダイレクト自体は絶対に止めない(下のrecord
    // OutboundCommerceEvent内部で例外を握りつぶす設計)。
    ctx.waitUntil(recordOutboundCommerceEvent(env, payload, occurredAt, { browser: isBrowserNavigation(request.headers) }));
    // 2026-09-04 前払い送客料: 優先出品(sp)・セラーID付きの有効クリックだけ、
    // ジャンル単価を無料枠→前払い残高の順に消化する。失敗してもリダイレクトは止めない。
    ctx.waitUntil(settleQualifiedClickCharge(env, payload, occurredAt));
    // Amazonはタグ付与、バリューコマース提携モール(Yahoo!・Qoo10等)は
    // referral URLで包む。対象ドメインが重ならないため合成しても安全で、
    // どちらにも該当しないリンクは素通りする。
    // 2026-09-02: 実機で「Qoo10のリンクが別モールへ着地する」報告があり、
    // referral経由の着地先が確認できるまでVC_GO_REFERRAL_ENABLEDで
    // 無効化中。送客の正しさは収益より常に優先する。
    const amazonDecorated = decorateAmazonAssociateDestination(payload.d, env.AMAZON_ASSOCIATE_TAG);
    // 2026-11-16: モールごとの pid（VC_GO_REFERRAL_PIDS）があるモールはその pid で包む。
    const perMallPid = valueCommercePidForHost(amazonDecorated, env.VC_GO_REFERRAL_PIDS);
    const valueCommerceEnabled = String(env.VC_GO_REFERRAL_ENABLED) === 'true'
      || (
        String(env.VC_RAKUTEN_GO_REFERRAL_ENABLED) === 'true'
        && String(payload.m || '').toUpperCase() === 'RAKUTEN_JP'
        && isValueCommerceRakutenDestination(amazonDecorated)
      );
    // 楽天（検索・商品の直リンクだけ）は楽天市場販促プログラム専用の pid（VC_RAKUTEN_PID）で包む。無ければ包まない。
    const rakutenPid = /^\d{1,12}$/.test(String(env.VC_RAKUTEN_PID || '')) ? String(env.VC_RAKUTEN_PID) : '';
    const rakutenDirect = String(payload.m || '').toUpperCase() === 'RAKUTEN_JP' && isValueCommerceRakutenDestination(amazonDecorated);
    const destination = perMallPid
      ? decorateValueCommerceDestination(amazonDecorated, env.VC_SID, perMallPid)
      : rakutenDirect && rakutenPid
        ? decorateValueCommerceDestination(amazonDecorated, env.VC_SID, rakutenPid)
        : valueCommerceEnabled
          ? decorateValueCommerceDestination(amazonDecorated, env.VC_SID, env.VC_PID)
          : amazonDecorated;
    return Response.redirect(destination, 302);
  } catch (error) {
    return new Response(String(error.message || error), { status: 400 });
  }
}

function redactSearchPersonalData(query) {
  return String(query || '')
    .normalize('NFKC')
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/giu, ' ')
    // 電話番号は「単独の数字列」だけを落とす。JAN(4902175435297 など)の内部に
    // 0始まりの並びが含まれても識別子を壊さない(2026-09-02 実機: 写真のJANが
    // 「49」に削られ、無関係な商品が出た)。
    .replace(/(?<!\d)(?:\+?81[-\s]?)?0\d{1,4}[-\s]?\d{1,4}[-\s]?\d{3,4}(?!\d)/gu, ' ')
    .replace(/(?<![\d+])\+81[-\s]?\d{1,4}[-\s]?\d{1,4}[-\s]?\d{3,4}(?!\d)/gu, ' ')
    .replace(/\s+/gu, ' ')
    .trim()
    .slice(0, 200);
}

const AMAZON_JP_QUERY_ALIASES = [
  [/(?:手机壳|手機殼|휴대폰 케이스|스마트폰 케이스)/iu, ['スマホケース','phone','case']],
  [/(?:耳机|耳機|이어폰|헤드폰)/iu, ['イヤホン','earphones']],
  [/(?:充电器|充電器|充电宝|充電寶|충전기|보조 배터리)/iu, ['充電器','charger']],
  [/(?:水杯|水瓶|保温杯|保溫杯|물병|텀블러)/iu, ['水筒','bottle']],
  [/(?:雨伞|雨傘|折叠伞|折疊傘|우산|양산)/iu, ['折りたたみ傘','umbrella']],
  [/(?:风扇|風扇|선풍기|휴대용 팬)/iu, ['携帯扇風機','fan']],
  [/(?:灯|燈|조명|램프)/iu, ['ライト','lamp']],
  [/(?:发光|發光|会亮|會亮|빛나는|발광|light[- ]?up|glowing)/iu, ['LED','光る']],
  [/(?:蓄光|夜光|glow[- ]?in[- ]?the[- ]?dark)/iu, ['蓄光','夜光','glow in the dark']],
  [/(?:ネオン|neon)/iu, ['ネオン','neon']],
  [/(?:対応機種|機種対応|compatible)/iu, ['対応機種','compatible']],
  [/(?:透明|투명|clear|transparent)/iu, ['透明']],
  [/(?:小巧|小型|작은|소형|small|mini)/iu, ['小型']],
  [/(?:轻量|輕量|가벼운|경량|lightweight)/iu, ['軽量']],
  [/(?:折叠|折疊|접이식|foldable|folding)/iu, ['折りたたみ']]
];

function dedupeCaseInsensitive(values) {
  const seen = new Set();
  const output = [];
  for (const value of values) {
    const text = String(value || '');
    const key = text.toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    output.push(text);
  }
  return output;
}

// buildMarketplaceSearchKeywords()'s per-product builders (marketplace-
// search-keywords-v2.mjs) only recognize a narrow, product-specific
// attribute vocabulary (capacity, wattage, connector, etc.). A JPY budget
// phrase like "1万円以下" is not part of that vocabulary for most products,
// so it is silently dropped whenever the builder recognizes the product
// category (e.g. "1万円以下で軽いモバイルバッテリー" -> "モバイルバッテリー").
// This restores just the price constraint - not a full原文-vs-category
// rewrite - when it is missing from the specialized/compact result.
const PRICE_CONSTRAINT_PATTERN = /(?:¥|￥)?\s*\d[\d,]*\s*(?:万|千)?\s*円\s*(?:以下|未満|以内|まで)/u;

function extractMissingPriceConstraint(originalQuery, builtKeywords) {
  const match = String(originalQuery || '').match(PRICE_CONSTRAINT_PATTERN);
  if (!match) return '';
  return String(builtKeywords || '').includes(match[0]) ? '' : match[0];
}

// v3.5 real-report fix: marketplace-search-keywords-v2.mjs's GENERIC_PRODUCTS
// dictionary recognizes the broad category ("トップス") but not every
// specific garment noun (e.g. "カットソー" is not in that file at all, only
// in apparel-query-attributes.mjs's finer-grained PRODUCT_TYPE_PATTERNS). A
// query naming both ("カットソー トップス") builds specialized keywords from
// whichever term the dictionary recognizes and silently drops the other -
// so what the user typed and what actually gets searched on Rakuten/Amazon
// diverge. Reinserts the specific garment noun when it survived detection
// but not into the built keyword string.
// 実装は apparel-query-attributes.mjs に移動(全モールから使うため)。

function structuredMarketplaceTerms(query) {
  const segments = String(query || '')
    .split(/\s*(?:\/|／|\||｜)\s*/u)
    .map((segment) => segment.replace(/^[\s,、。・]+|[\s,、。・]+$/gu, '').trim())
    .filter((segment) => segment.length >= 2 && segment.length <= 80);
  if (segments.length < 2) return [];
  return [...new Set(segments)].slice(0, 6);
}
export function buildAmazonSearchKeywords(query) {
  const asinTerms = String(query || '').toUpperCase().match(/\bB[A-Z0-9]{9}\b/g) || [];
  const cleaned = stripSentencePunctuation(redactSearchPersonalData(query));
  if (!cleaned) return '';
  // Teacher Dataset connection (2026-08-05 v3.1): a query that exactly
  // matches a committed teacher-dataset entry (see
  // evaluation/teacher-dataset/*.json, compiled by
  // scripts/compile-teacher-dataset-rules.mjs) uses its GPT/human-authored
  // search terms directly instead of the regex-based builders below. This
  // only fires on an exact/normalized match, so it cannot change behavior
  // for any query that is not literally one of the authored teacher entries.
  const teacherEntry = lookupTeacherDatasetEntry(query);
  if (teacherEntry?.search_terms?.ja?.length) return teacherEntry.search_terms.ja.join(' ');
  // 2026-09-04 大隆さん実機報告（「底開口 水筒」）: query-expansion の正式名詞が
  // ここで「水筒」まで削られ、展開が無意味になっていた。展開規則が当たったときは
  // その正式名詞をそのままモールへ渡す。
  const expansionKeywords = findExpansionRule(query)?.marketplaceKeywords || '';
  if (expansionKeywords) return expansionKeywords;
  // 2026-09-03 実機報告: 「水筒用 洗浄ブラシ」がモールへ「水筒 bottle」として
  // 渡っていた。「X用 Y」で商品(Y)が落ちている場合は、英語や意味的キーワードを
  // 足さず、利用者が入力した文をそのままモールへ渡す。
  const accessoryQuery = accessoryTargetQuery(cleaned);
  if (accessoryQuery) return accessoryQuery;
  const specializedKeywords = buildMarketplaceSearchKeywords(cleaned, 'AMAZON_JP');
  if (/バラン/u.test(specializedKeywords)) return specializedKeywords;
  const structuredTerms = structuredMarketplaceTerms(cleaned);
  if (structuredTerms.length) {
    const hasJapaneseTerms = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(cleaned);
    const isJapanesePortableUmbrella = hasJapaneseTerms &&
      /(?:日傘|折りたたみ(?:傘)?|晴雨兼用|携帯(?:用)?(?:傘)?)/u.test(cleaned);
    const structuredSemanticTerms = semanticSearchGroups(cleaned)
      .flatMap((group) => group.terms || [])
      .map((term) => String(term).toLowerCase().trim())
      .filter((term) => term && !isJapanesePortableUmbrella);
    const structuredLocalizedTerms = AMAZON_JP_QUERY_ALIASES
      .filter(([pattern]) => pattern.test(cleaned))
      .flatMap(([, terms]) => terms)
      .filter((term) =>
        !isJapanesePortableUmbrella ||
        /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(String(term))
      );
    return [...new Set([
      ...asinTerms.map((term) => term.toLowerCase()),
      ...structuredTerms,
      ...structuredLocalizedTerms,
      ...structuredSemanticTerms
    ])].slice(0, 12).join(' ');
  }
  const semanticGroups = semanticSearchGroups(cleaned);
  // specializedKeywords already preserves the original meaning while
  // stripping SNS/context filler ("SNSで見た" etc.) via the shared
  // marketplace-search-keywords-v2 fallback, so it is the primary text
  // rather than the raw cleaned string.
  // 2026-08-08 report: 「ブラウス 夏用 丈長め おしゃれ」 dropped every
  // qualifying word except the product noun. ensureApparelQualifierTerms
  // restores the season/style/length words GENERIC_ATTRIBUTES never knew
  // about (see its doc comment in apparel-query-attributes.mjs).
  const primaryText = ensureApparelQualifierTerms(
    cleaned,
    ensureApparelProductTypeTerm(cleaned, specializedKeywords || cleaned)
  );
  // 2026-08-08 再発報告: 「夏用、丈長め、おしゃれ、ブラウス」がAmazonで
  // 「ブラウス トップス」として届いていた。ensureApparelProductTypeTerm は
  // primaryText から広いカテゴリ語(トップス等)を落とすが、この
  // categoryJapaneseLabels 補完は RULES テーブル由来のカテゴリ語を
  // primaryText への部分文字列一致だけで足すため、落としたばかりの
  // 広いカテゴリ語を無条件に積み直してしまっていた。具体的な商品種別
  // (extractApparelProductType)が取れており、かつユーザー自身がその
  // 広いカテゴリ語を書いていない場合は、ensureApparelProductTypeTerm と
  // 同じ基準で補完しない。
  const detectedProductType = extractApparelProductType(cleaned);
  const categoryJapaneseLabels = semanticGroups
    .map((group) => APPAREL_CATEGORY_JA_LABELS.get(group.category))
    .filter((label) => label && !primaryText.includes(label))
    .filter((label) => !(
      detectedProductType && BROAD_APPAREL_CATEGORIES.includes(label) && !cleaned.includes(label)
    ));
  // The original text is always the primary search term (never dropped, see
  // the カットソー fix). A known Japanese category label is added alongside
  // it as a supplement. English category words are only added when we do
  // NOT already have a Japanese label for the matched category - otherwise
  // they would add nothing but risk narrowing an already-good Japanese
  // query with unrelated English AND-terms.
  const semanticTerms = categoryJapaneseLabels.length ? [] : semanticGroups
    .flatMap((group) => group.terms || [])
    .map((term) => String(term).toLowerCase().trim())
    .filter(Boolean);
  const directTerms = cleaned
    .toLowerCase()
    .match(/[a-z][a-z0-9-]{2,}/g) || [];
  const localizedTerms = AMAZON_JP_QUERY_ALIASES
    .filter(([pattern]) => pattern.test(cleaned))
    .flatMap(([, terms]) => terms);
  const missingPriceConstraint = extractMissingPriceConstraint(cleaned, primaryText);
  const optimized = dedupeCaseInsensitive([
    primaryText,
    ...(missingPriceConstraint ? [missingPriceConstraint] : []),
    ...asinTerms.map((term) => term.toLowerCase()),
    ...localizedTerms,
    ...categoryJapaneseLabels,
    ...directTerms,
    ...semanticTerms
  ])
    .filter((term) => !['with', 'from', 'that', 'this', 'type', 'size'].includes(term.toLowerCase()))
    .slice(0, 12);
  return optimized.join(' ');
}

export function buildAmazonSearchDestination(query, associateTag = '') {
  const keywords = buildAmazonSearchKeywords(query);
  if (!keywords) return '';
  const url = new URL('https://www.amazon.co.jp/s');
  url.searchParams.set('k', keywords);
  const tag = String(associateTag || '').trim();
  if (/^[a-z0-9][a-z0-9-]{1,49}$/i.test(tag)) url.searchParams.set('tag', tag);
  return url.toString();
}

export function buildRakutenSearchKeywords(query) {
  let cleaned = stripSentencePunctuation(redactSearchPersonalData(query)
    .replace(/\bB[A-Z0-9]{9}\b/giu, ' ')
    .replace(/\s+/gu, ' ')
    .trim());
  if (!cleaned) return '';
  // Teacher Dataset connection (2026-08-05 v3.1) - see the matching comment
  // in buildAmazonSearchKeywords above.
  const teacherEntry = lookupTeacherDatasetEntry(query);
  if (teacherEntry?.search_terms?.ja?.length) return teacherEntry.search_terms.ja.join(' ');
  // 2026-09-03 実機報告: 「水筒用 洗浄ブラシ」がモールへ「水筒 bottle」として
  // 渡っていた。「X用 Y」で商品(Y)が落ちている場合は、英語や意味的キーワードを
  // 足さず、利用者が入力した文をそのままモールへ渡す。
  const accessoryQuery = accessoryTargetQuery(cleaned);
  if (accessoryQuery) return accessoryQuery;
  const specializedKeywords = buildMarketplaceSearchKeywords(cleaned, 'RAKUTEN_JP');
  if (/バラン/u.test(specializedKeywords)) return specializedKeywords;
  if (/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(cleaned)) {
    cleaned = cleaned
      .replace(/\b[a-z][a-z-]{2,}\b/g, ' ')
      .replace(/\s+/gu, ' ')
      .trim();
  }
  const structuredTerms = structuredMarketplaceTerms(cleaned);
  if (structuredTerms.length) return structuredTerms.join(' ');
  const rakutenKeywords = ensureApparelQualifierTerms(
    cleaned,
    ensureApparelProductTypeTerm(cleaned, buildMarketplaceSearchKeywords(cleaned, 'RAKUTEN_JP') || cleaned)
  );
  const missingPriceConstraint = extractMissingPriceConstraint(cleaned, rakutenKeywords);
  return missingPriceConstraint ? `${rakutenKeywords} ${missingPriceConstraint}` : rakutenKeywords;
}

// 2026-09-04 大隆さん実機報告（「底開口 水筒」）: AI が検索語へ直した結果（例「ドウシシャ
// sokomo そこまで洗えるボトル」）も、この後の組み立てで「水筒」1語まで削られていた。
// AI 変換があった検索（query と fallbackQuery が異なる）では、AI の短い検索語を
// そのまま第1候補にする。長すぎる文・句読点混じりは対象外（AND 検索で0件になるだけ）。
export function dedupeQueryTokens(query) {
  const seen = new Set();
  return String(query || '').split(/\s+/u).filter((token) => {
    if (!token) return false;
    const key = token.normalize('NFKC').toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).join(' ');
}

export function verbatimRefinedQueryCandidate(query, fallbackQuery = '') {
  const refined = stripSentencePunctuation(redactSearchPersonalData(query)).replace(/\s+/gu, ' ').trim();
  const original = String(fallbackQuery || '').normalize('NFKC').replace(/\s+/gu, ' ').trim();
  if (!refined || !original || refined === original) return '';
  if (lookupTeacherDatasetEntry(query)) return '';
  const tokens = refined.split(' ');
  if (tokens.length > 6 || refined.length > 40) return '';
  // 文（句読点・「ありますか」「ください」等）はそのまま渡さない（AND 検索で0件になるだけ）。
  if (/[。、！？!?]/u.test(String(query || '')) || /(ですか|ますか|ください|下さい|欲しい|ほしい|探して|教えて)$/u.test(refined)) return '';
  return refined;
}

export function buildRakutenSearchKeywordCandidates(query, fallbackQuery = '') {
  // 2026-09-04 大隆さん実機報告（「底開口 水筒」→ 楽天へは「水筒」だけが渡っていた）:
  // query-expansion の正式名詞（例「そこまで洗えるボトル 水筒」）を第1候補にし、
  // 語を削った一般語は従来どおり後ろの候補に残す。
  const expansionPrimary = findExpansionRule(query)?.marketplaceKeywords || findExpansionRule(fallbackQuery)?.marketplaceKeywords || '';
  const verbatimRefined = verbatimRefinedQueryCandidate(query, fallbackQuery);
  const primary = buildRakutenSearchKeywords(query);
  const rememberedProduct = buildRakutenSearchKeywords(
    String(query || '').split('/')[0]
  );
  const normalized = String(query || '').normalize('NFKC');
  const explicitProduct = [
    'カットソー', 'ローテーブル', 'センターテーブル', 'ダイニングテーブル',
    'サイドテーブル', 'Tシャツ', 'ブラウス', 'シャツ', 'ニット',
    'カーディガン', 'ワンピース', 'スカート', 'パンツ', 'ジャケット',
    'ソファ', 'チェア', 'デスク', 'ベッド', '本棚', 'ラック'
  ].find((term) => normalized.includes(term)) || '';
  const broadProduct = explicitProduct === 'ローテーブル' ? 'センターテーブル' : explicitProduct;
  // AIが特定したブランド識別子を長い文章の中へ埋めたままだと、モール側の
  // AND検索で0件になり得る。英数字の商品・ブランド識別子を第2候補として
  // 単独検索し、LILMOON等に限らず同じ形の失敗へ一般化して対応する。
  const identifier = String(query || '').normalize('NFKC').match(/\b[A-Za-z][A-Za-z0-9-]{2,}\b/u)?.[0] || '';
  // AI変換語で該当商品が0件だった時だけ使う原文側の安全網。先頭候補の
  // 成功時は呼ばれないため、通常の検索速度を落とさない。
  const fallback = fallbackQuery && String(fallbackQuery).normalize('NFKC') !== String(query).normalize('NFKC')
    ? buildRakutenSearchKeywords(fallbackQuery) : '';
  // 再検索は最大3回に抑えつつ、AI変換語・AIが見つけた識別子の次に
  // 必ずAI前の検索条件へ到達できる順序にする。従来の商品語フォールバックは
  // AI変換が無い検索ではこれまでどおり第2候補に残る。
  // 2026-10-17 固定QA dark_ink_name_pen: 展開規則の機能語＋カテゴリ語(「濃く書ける お名前ペン」)がモールで
  // 0件・全件カテゴリ違いの時、次に試す語を規則のカテゴリ語(「お名前ペン」)にする(AI の短い変換語がある時はその次)。
  // 以前は2番目が利用者の長い原文で、AND 検索ではほぼ0件だった。展開規則に当たらない検索の候補は変えない。
  const expansionBroad = expansionPrimary ? (expansionBroadKeyword(query) || expansionBroadKeyword(fallbackQuery)) : '';
  return [...new Set([expansionPrimary, verbatimRefined, expansionBroad, primary, identifier, fallback, rememberedProduct, broadProduct].filter(Boolean))].slice(0, 3);
}

// "条件整理検索" (organized-conditions) candidate: for apparel-body queries,
// reconstruct a clean "audience + category + sleeve + color + features"
// phrase (e.g. "レディース トップス 長袖 白 涼しい おしゃれ") as a second
// fallback tier between the raw-text candidate and the bare category-only
// candidate, so a marketplace whose relevance engine struggles with a long
// free-form sentence still gets a well-formed, condition-preserving query
// to try before falling back to a single bare category word.
function organizedApparelCandidate(query) {
  const groups = semanticSearchGroups(query);
  const category = groups.find((group) => group.category !== 'color')?.category;
  if (!category) return '';
  const categoryLabel = APPAREL_CATEGORY_JA_LABELS.get(category) || '';
  if (!categoryLabel) return '';
  const colorGroup = groups.find((group) => group.category === 'color');
  const colorLabel = colorGroup ? colorLabelFromEnglishTerms(colorGroup.terms) : '';
  return buildOrganizedApparelQuery(query, { categoryLabel, colorLabel });
}

export function buildMarketplaceApiKeywordCandidates(query, primaryKeywords = '', fallbackKeywords = '', originalQuery = '') {
  const rakutenCandidates = buildRakutenSearchKeywordCandidates(query, originalQuery);
  const verbatimRefined = verbatimRefinedQueryCandidate(query, originalQuery);
  const organized = organizedApparelCandidate(query);
  const identifier = String(query || '').normalize('NFKC').match(/\b[A-Za-z][A-Za-z0-9-]{2,}\b/u)?.[0] || '';
  const expansionPrimary = findExpansionRule(query)?.marketplaceKeywords || '';
  // 2026-10-17: 展開規則のカテゴリ語を、機能語＋カテゴリ語の次の候補にする(buildRakutenSearchKeywordCandidates と同じ理由)。
  const expansionBroad = expansionPrimary ? expansionBroadKeyword(query) : '';
  return [...new Set([expansionPrimary, verbatimRefined, expansionBroad, primaryKeywords, organized, identifier, fallbackKeywords, ...rakutenCandidates].map((value) =>
    String(value || '').normalize('NFKC').trim()).filter(Boolean))].slice(0, 5);
}

// AI変換語を主経路にしつつ、変換語で適合商品が1件も残らない場合だけ
// AI前の検索条件へ戻す。両方をAND連結しないので、人物名などの曖昧な手掛かりが
// 正しい商品名検索を0件化する問題も避ける。
export function filterSearchCandidatesWithFallback(refinedQuery, fallbackQuery, candidates = []) {
  const refined = filterCategoryMismatches(refinedQuery, candidates);
  if (refined.length || !fallbackQuery || fallbackQuery === refinedQuery) return refined;
  return filterCategoryMismatches(fallbackQuery, candidates);
}

// 2026-10-03 検索時間 2 秒短縮: 締め切りに遅れたレーン(LATE)と、締め切りに収まらないので
// 呼ばなかったレーン(SKIPPED)は「0件」(NO_RESULTS)と区別する（間に合わなかった ≠ 無かった）。
export function summarizeMarketplaceSearchOutcomes(searches = [], outcomes = [], acceptedCounts = [], { lateLanes = [], skippedLanes = [] } = {}) {
  const late = new Set(lateLanes);
  const skipped = new Set(skippedLanes);
  const sources = searches.map((search, index) => {
    const outcome = outcomes[index];
    const key = String(search?.key || '');
    const fulfilled = outcome?.status === 'fulfilled';
    const returned = fulfilled && Array.isArray(outcome.value) ? outcome.value.length : 0;
    const accepted = Math.max(0, Number(acceptedCounts[index]) || 0);
    const status = !fulfilled ? 'REQUEST_FAILED'
      : returned ? (accepted ? 'AVAILABLE' : 'FILTERED_OUT')
        : late.has(key) ? 'LATE' : skipped.has(key) ? 'SKIPPED' : 'NO_RESULTS';
    return { source: key, status, returned, accepted };
  });
  return {
    checked: sources.length > 0,
    all_requests_failed: sources.length > 0 && sources.every((source) => source.status === 'REQUEST_FAILED'),
    any_request_succeeded: sources.some((source) => !['REQUEST_FAILED', 'LATE', 'SKIPPED'].includes(source.status)),
    sources
  };
}

// query is optional: when provided, a keyword candidate is only accepted if
// at least one of its results survives filterCategoryMismatches, not just
// if the raw response was non-empty. Without this, a marketplace that
// returns some non-empty but entirely category-mismatched results for the
// first (broadest) keyword candidate would stop the cascade there and never
// try the cleaner, more specific candidates that follow.
// 2026-09-21 大隆さん指示「検索時間を短くしてほしい。平均10秒掛かってる」:
// モール検索レーンに実時間の締め切りを置く。Yahoo! は 1 リクエストあたり
// YAHOO_REQUEST_INTERVAL_MS(2.1秒) で全体直列化されるため、キーワード候補を
// 3 通り試すと最悪 4.2 秒、公式店レーンを足すと 6.3 秒がそのまま待ち時間になり、
// Promise.allSettled がそれを待っていた。
// 締め切りに間に合ったモールの結果だけで返し、間に合わなかったレーンは
// waitUntil へ逃がして価格キャッシュにだけ反映する（結果は捨てるが、取得は捨てない）。
// 締め切り超過は「そのモールが0件」ではなく「間に合わなかった」であり、
// 0件と混同しない（主幹指示書: 計測不能と0を区別する）。
// 2026-10-03 大隆さん指示: 間に合わなかったモールは「さらに見る」で後から取れるようになったので、締め切りを 4.5 → 3.5 秒に下げる。
export const MARKETPLACE_STAGE_BUDGET_MS = 3500;
export function marketplaceStageBudgetMs(env = {}) {
  const value = Number(env.MARKETPLACE_STAGE_BUDGET_MS);
  return Number.isFinite(value) && value >= 1000 && value <= 20000
    ? Math.floor(value) : MARKETPLACE_STAGE_BUDGET_MS;
}
const STAGE_TIMED_OUT = Symbol('MARKETPLACE_STAGE_TIMED_OUT');
export function withMarketplaceStageBudget(run, budgetMs, { onLate } = {}) {
  // race に負けた側の rejection を必ず受け止める（unhandled rejection を出さない）。
  const settled = Promise.resolve(run).then(
    (value) => ({ ok: true, value }),
    (error) => ({ ok: false, error })
  );
  let timer = null;
  const deadline = new Promise((resolve) => { timer = setTimeout(() => resolve(STAGE_TIMED_OUT), budgetMs); });
  return Promise.race([settled, deadline]).then((outcome) => {
    if (outcome !== STAGE_TIMED_OUT) {
      if (timer) clearTimeout(timer);
      if (outcome.ok) return outcome.value;
      throw outcome.error;
    }
    if (typeof onLate === 'function') onLate(settled);
    return [];
  });
}

export async function searchMarketplaceApiWithFallback(
  searcher, keywordCandidates, query = '', fallbackQuery = '', options = {}
) {
  // Evaluate the bounded variants in preference order and stop on the first
  // useful response. Yahoo! documents a one-query-per-second ceiling; firing
  // every fallback at once both violates that ceiling and spends requests that
  // cannot affect the selected result. The provider module supplies the shared
  // provider-rate gate for the occasional second/third attempt.
  const maxVariants = Math.max(1, Math.min(3, Number(options.maxVariants) || 3));
  const variants = [...new Set((keywordCandidates || [])
    .map((value) => String(value || '').normalize('NFKC').trim())
    .filter(Boolean))].slice(0, maxVariants);
  // 2026-10-03 検索時間 2 秒短縮（実測: 2 候補目まで試すと Yahoo! カタログ自体が 3 回中 2 回締め切りに遅れた）:
  // 2 候補目以降は「待ち間隔 + 応答時間」が締め切りまでに収まる時だけ試す。収まらない時は
  // 1 候補目の結果（0件）で返し、段階全体を締め切りまで引き延ばさない。
  const deadlineAt = Number(options.deadlineAt) || 0;
  const nextVariantCostMs = Math.max(0, Number(options.nextVariantCostMs) || 0);
  // 2026-10-17 固定QA dark_ink_name_pen: 採用できる結果でも、検索文の主名詞に一致する商品が1件も
  // 無い(全件カテゴリ違い)なら控えにして次の語を試す。次の語でも一致が無い・試せない・失敗した時は
  // 控え(最初の採用可能な結果)を返すので、従来より結果が減ることはない。
  const gateQuery = query ? headNounGateQueryFor(query) : '';
  let mismatchedFallback = null;
  for (const [index, keywords] of variants.entries()) {
    if (index > 0 && deadlineAt && Date.now() + nextVariantCostMs > deadlineAt) break;
    // A transport/provider rejection is not query-quality feedback. Stop
    // immediately instead of multiplying auth/rate/upstream failures across
    // alternate keywords.
    let response;
    try {
      response = await searcher(keywords);
    } catch (error) {
      if (mismatchedFallback) return mismatchedFallback;
      throw error;
    }
    const candidates = Array.isArray(response) ? response : [];
    if (!candidates.length) continue;
    if (!query) return candidates;
    const accepted = filterSearchCandidatesWithFallback(query, fallbackQuery, candidates);
    if (!accepted.length) continue;
    if (hasHeadNounMatch(gateQuery, accepted)) return candidates;
    mismatchedFallback ||= candidates;
  }
  return mismatchedFallback || [];
}

function containsOfficialMarketplaceCandidate(candidates = [], marketplace = '') {
  return (Array.isArray(candidates) ? candidates : []).some((candidate) =>
    (Array.isArray(candidate?.offers) ? candidate.offers : []).some((offer) =>
      officialStoreForProductUrl(offer?.product_url)?.marketplace === marketplace));
}

export function buildRakutenSearchDestination(query) {
  const keywords = buildRakutenSearchKeywords(query);
  if (!keywords) return '';
  return `https://search.rakuten.co.jp/search/mall/${encodeURIComponent(keywords)}/`;
}
const QOO10_QUERY_ALIASES = [
  [/(?=.*\biphone\b)(?=.*(?:モバイルバッテリー|携帯バッテリー|power\s*bank|portable\s+(?:battery|charger)|充电宝|充電寶|移动电源|行動電源|보조\s*배터리))/isu, ['iPhone モバイルバッテリー']],
  [/(?=.*\biphone\b)(?=.*(?:充電ケーブル|充電コード|ライトニングケーブル|lightning\s*(?:cable|cord)|usb[- ]?c\s*(?:cable|cord)|charging\s*(?:cable|cord)|数据线|數據線|充电线|充電線|충전\s*케이블|라이트닝\s*케이블))/isu, ['iPhone ケーブル']],
  [/(?=.*\biphone\b)(?=.*(?:イヤホン|ヘッドホン|earphones?|earbuds?|headphones?|耳机|耳機|이어폰|헤드폰))/isu, ['iPhone イヤホン']],
  [/(?=.*\biphone\b)(?=.*(?:充電器|充電台|チャージャー|充電アダプター|acアダプター|charger|charging\s*station|power\s*adapter|充电器|充電器|充电座|充電座|충전기|충전\s*어댑터))/isu, ['iPhone 充電器']],
  [/(?=.*\biphone\b)(?=.*(?:保護フィルム|画面フィルム|ガラスフィルム|screen\s*protector|protective\s*film|tempered\s*glass|保护膜|保護膜|钢化膜|鋼化膜|보호\s*필름|강화\s*유리))/isu, ['iPhone 保護フィルム']],
  [/(?=.*\biphone\b)(?=.*(?:スマホスタンド|携帯スタンド|phone\s*stand|mobile\s*stand|phone\s*holder|支架|手机架|手機架|거치대|스탠드))/isu, ['iPhone スタンド']],
  [/(?=.*\biphone\b)(?=.*(?:ケース|カバー|case|cover|手机壳|手機殼|保护壳|保護殼|케이스|커버))/isu, ['iPhoneケース']],
  [/\bgalaxy\b/iu, ['Galaxy ケース']],
  [/\bpixel\b/iu, ['Google Pixel ケース']],
  [/\bcasetify\b|スマホ(?:ケース|カバー)|携帯(?:ケース|カバー)/iu, ['スマホケース']],
];

export function buildQoo10SearchKeywords(query) {
  const cleaned = stripSentencePunctuation(redactSearchPersonalData(query)
    .replace(/\bB[A-Z0-9]{9}\b/giu, ' ')
    .replace(/\s+/g, ' ')
    .trim());
  if (!cleaned) return '';
  // 2026-09-03 実機報告: 「水筒用 洗浄ブラシ」がモールへ「水筒 bottle」として
  // 渡っていた。「X用 Y」で商品(Y)が落ちている場合は、英語や意味的キーワードを
  // 足さず、利用者が入力した文をそのままモールへ渡す。
  const accessoryQuery = accessoryTargetQuery(cleaned);
  if (accessoryQuery) return accessoryQuery;
  const deviceAccessoryTerms = buildDeviceAccessorySearchKeywords(cleaned);
  if (deviceAccessoryTerms) return deviceAccessoryTerms;
  // ensureApparelProductTypeTerm for the same reason as SHEIN above: the
  // compact builder returns the broad category ("トップス") and drops the
  // specific garment the user typed ("ブラウス"). ensureApparelQualifierTerms
  // additionally restores season/style/length words (2026-08-08 report:
  // 「ブラウス 夏用 丈長め おしゃれ」 reached Qoo10 as just 「ブラウス」).
  const compactTerms = ensureApparelQualifierTerms(
    cleaned,
    ensureApparelProductTypeTerm(cleaned, buildMarketplaceSearchKeywords(cleaned, 'QOO10_JP'))
  );
  if (compactTerms !== cleaned) {
    const missingPriceConstraint = extractMissingPriceConstraint(cleaned, compactTerms);
    return missingPriceConstraint ? `${compactTerms} ${missingPriceConstraint}` : compactTerms;
  }
  const structuredTerms = structuredMarketplaceTerms(cleaned);
  if (structuredTerms.length) return structuredTerms.join(' ');
  const localizedTerms = QOO10_QUERY_ALIASES
    .filter(([pattern]) => pattern.test(cleaned))
    .flatMap(([, terms]) => terms);
  if (localizedTerms.length) return dedupeCaseInsensitive([cleaned, localizedTerms[0]]).join(' ');
  const semanticGroups = semanticSearchGroups(cleaned);
  const categoryJapaneseLabels = semanticGroups
    .map((group) => APPAREL_CATEGORY_JA_LABELS.get(group.category))
    .filter((label) => label && !cleaned.includes(label));
  // Same principle as buildAmazonSearchKeywords: keep the original query as
  // the primary term and only ever supplement it, never replace it, with
  // category words. English category words are skipped when a Japanese
  // label already covers the same category.
  const semanticTerms = categoryJapaneseLabels.length ? [] : semanticGroups
    .flatMap((group) => group.terms || [])
    .map((term) => String(term).toLowerCase().trim())
    .filter(Boolean);
  const directTerms = cleaned
    .toLowerCase()
    .match(/[a-z][a-z0-9-]{2,}/g) || [];
  const optimized = dedupeCaseInsensitive([cleaned, ...categoryJapaneseLabels, ...directTerms, ...semanticTerms])
    .filter((term) => !['with', 'from', 'that', 'this', 'type', 'size'].includes(term.toLowerCase()))
    .slice(0, 4);
  return optimized.join(' ');
}

export function buildQoo10SearchDestination(query) {
  const keywords = buildQoo10SearchKeywords(query);
  if (!keywords) return '';
  const url = new URL('https://www.qoo10.jp/s/');
  url.searchParams.set('keyword', keywords);
  return url.toString();
}

export function buildSheinSearchDestination(query) {
  const cleaned = redactSearchPersonalData(query)
    .replace(/\bB[A-Z0-9]{9}\b/giu, ' ')
    .replace(/\s+/gu, ' ')
    .trim();
  // ensureApparelProductTypeTerm: buildMarketplaceSearchKeywords collapses
  // "ブラウス" to "トップス", so without this SHEIN receives the broad category
  // and loses the word that actually narrows the search (reported 2026-08-07).
  // ensureApparelQualifierTerms additionally restores season/style/length
  // words (reported 2026-08-08: 「ブラウス 夏用 丈長め おしゃれ」 reached
  // SHEIN as just 「ブラウス」).
  const keywords = ensureApparelQualifierTerms(
    cleaned,
    ensureApparelProductTypeTerm(cleaned, buildMarketplaceSearchKeywords(cleaned, 'SHEIN_JP'))
  );
  if (!keywords) return '';
  return `https://jp.shein.com/pdsearch/${encodeURIComponent(keywords)}/`;
}

export function buildYahooShoppingSearchDestination(query) {
  const cleaned = redactSearchPersonalData(query);
  // ensureApparelProductTypeTerm: buildMarketplaceSearchKeywords collapses
  // "ブラウス" to "トップス", so without this Yahoo received only the broad
  // category and lost the word that actually narrows the search (reported
  // 2026-08-07, still present for Yahoo specifically as of 2026-08-08 - the
  // Amazon/Rakuten/SHEIN builders already call this, Yahoo never did).
  // ensureApparelQualifierTerms restores season/style/length words on top.
  const keywords = ensureApparelQualifierTerms(
    cleaned,
    ensureApparelProductTypeTerm(cleaned, buildMarketplaceSearchKeywords(cleaned, 'YAHOO_JP'))
  );
  if (!keywords) return '';
  const url = new URL('https://shopping.yahoo.co.jp/search');
  url.searchParams.set('p', keywords);
  return url.toString();
}

export function marketplaceSearchDestinations(query, env = {}, options = {}) {
  // モール横断ボタンは「同じ条件を各店で確認する」導線。検索語の意味まで
  // 店ごとに書き換えると比較できないため、HOSHILUが一度だけ整理した共通語を
  // URLパラメータ名・文字コードだけ各店仕様に合わせて渡す。
  const amazonKeywords = options.preservePhotoKeywords === true
    ? redactSearchPersonalData(query) : buildAmazonSearchKeywords(query);
  if (!amazonKeywords) return [];
  // ASINはAmazon内では有効な商品識別子だが、他モールでは検索ノイズになる。
  // 共通条件は維持しつつ、Amazon以外へ渡す入口で一度だけ除去する。
  const sharedKeywords = amazonKeywords.replace(/\bB[A-Z0-9]{9}\b/giu, ' ').replace(/\s+/g, ' ').trim();
  const amazon = new URL('https://www.amazon.co.jp/s');
  amazon.searchParams.set('k', amazonKeywords);
  const priceAscending = options.sort === 'PRICE_ASC';
  if (priceAscending) amazon.searchParams.set('s', 'price-asc-rank');
  const associateTag = String(env.AMAZON_ASSOCIATE_TAG || '').trim();
  if (/^[a-z0-9][a-z0-9-]{1,49}$/i.test(associateTag)) amazon.searchParams.set('tag', associateTag);
  const destinations = [
    { marketplace: 'AMAZON_JP', label: 'Amazonで探す', destination: amazon.toString(), sort_applied: priceAscending }
  ];
  // ASINだけの入力では、意味のない空検索を他12モールへ作らない。
  if (!sharedKeywords) return destinations;
  const yahoo = new URL('https://shopping.yahoo.co.jp/search');
  yahoo.searchParams.set('p', sharedKeywords);
  if (priceAscending) yahoo.searchParams.set('X', '2');
  const qoo10 = new URL('https://www.qoo10.jp/s/');
  qoo10.searchParams.set('keyword', sharedKeywords);
  if (priceAscending) qoo10.searchParams.set('sortType', 'SORT_PRICE_ASC');
  const rakuten = new URL(`https://search.rakuten.co.jp/search/mall/${encodeURIComponent(sharedKeywords)}/`);
  if (priceAscending) rakuten.searchParams.set('s', '2');
  const shein = new URL(`https://jp.shein.com/pdsearch/${encodeURIComponent(sharedKeywords)}/`);
  if (priceAscending) shein.searchParams.set('sort', 'price_asc');
  // §7: 出所(Qoo10/SHEIN/Instagram 等)と韓国系の手がかりで先頭モールを変える。
  // 手がかりが無ければ従来どおり Amazon → 楽天 → Yahoo! → Qoo10 → SHEIN。
  return orderMarketplaceDestinations(destinations.concat([
    { marketplace: 'RAKUTEN_JP', label: '楽天市場で探す', destination: rakuten.toString(), sort_applied: priceAscending },
    { marketplace: 'YAHOO_JP', label: 'Yahoo!ショッピングで探す', destination: yahoo.toString(), sort_applied: priceAscending },
    { marketplace: 'QOO10_JP', label: 'Qoo10で探す', destination: qoo10.toString(), sort_applied: priceAscending },
    { marketplace: 'SHEIN_JP', label: 'SHEINで探す', destination: shein.toString(), sort_applied: priceAscending }
  ], buildApparelMarketplaceDestinations(query, sharedKeywords, options)), {
    origin: options.sourceOrigin || '', korean: options.korean === true
  });
}

async function signedMarketplaceSearchLinks(query, context) {
  const destinations = marketplaceSearchDestinations(query, context.env, {
    sort: context.sort, sourceOrigin: context.sourceOrigin, korean: context.korean,
    preservePhotoKeywords: context.preservePhotoKeywords
  }).filter((item) => isAllowedDestination(item.destination));
  return Promise.all(destinations.map(async (item) => {
    const token = await createTrackToken({
      u: context.sessionHash, r: context.seed, a: context.asin || '', d: item.destination,
      exp: Math.floor(Date.now() / 1000) + 86400 * 7,
      j: `${context.seed}:${context.asin || 'QUERY'}:${item.marketplace}_SEARCH`,
      c: 'PWA', m: item.marketplace, t: 'SEARCH_FALLBACK', g: context.category,
      x: context.trafficClass
    }, context.env.LINK_SIGNING_SECRET);
    return {
      marketplace: item.marketplace, label: item.label,
      url: `${context.origin}/go?token=${encodeURIComponent(token)}`,
      mode: searchModeForMarketplace(item.marketplace),
      ...(context.sort === 'PRICE_ASC' ? { sort: item.sort_applied === true ? 'PRICE_ASC' : '' } : {})
    };
  }));
}

async function decoratedRelatedCategoryGroups(groups, context) {
  return Promise.all((Array.isArray(groups) ? groups : []).slice(0, 3).map(async (group, index) => ({
    query: String(group?.query || '').trim().slice(0, 100),
    reason: String(group?.reason || '').trim().slice(0, 200),
    marketplace_search_links: await signedMarketplaceSearchLinks(group?.query, {
      ...context, seed: `${context.seed}:RELATED_CATEGORY_${index}`
    })
  })));
}
export async function recordUnmetDemandEvent(
  env,
  payload,
  occurredAt,
  channel = 'PWA'
) {
  if (!env?.PRODUCT_DB || payload?.t !== 'SEARCH_FALLBACK') return false;
  const category = String(payload.g || 'unclassified')
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '')
    .slice(0, 64) || 'unclassified';
  const demandHash = await hashUser(String(payload.d || ''));
  await env.PRODUCT_DB.prepare(`INSERT OR IGNORE INTO unmet_demand_events
    (event_id,occurred_at,user_hash,demand_hash,category,marketplace,
     destination_type,contract_match,demand_status,channel,traffic_class)
    VALUES(?1,?2,?3,?4,?5,?6,?7,0,'UNMET',?8,?9)`)
    .bind(
      String(payload.j || ''),
      occurredAt,
      String(payload.u || ''),
      demandHash,
      category,
      String(payload.m || 'AMAZON_JP'),
      'AMAZON_SEARCH_FALLBACK',
      channel,
      ['QA', 'ATTRIBUTED', 'UNATTRIBUTED'].includes(payload.x) ? payload.x : 'UNATTRIBUTED'
    )
    .run();
  return true;
}

export function trackingEventsForPayload(payload, occurredAt) {
  const searchFallback = payload?.t === 'SEARCH_FALLBACK';
  return ['CLICK', 'OUTBOUND'].map((eventType) => ({
    event_id: `${payload.j}:${eventType}`,
    occurred_at: occurredAt,
    user_hash: payload.u,
    recommendation_id: payload.r,
    asin: searchFallback ? 'SEARCHFALL' : payload.a,
    event_type: eventType,
    marketplace: payload.m || marketplaceForDestination(payload.d),
    destination_type: searchFallback ? 'AMAZON_SEARCH_FALLBACK' : 'PRODUCT_DETAIL',
    contract_match: searchFallback ? false : payload.cm !== false,
    demand_status: searchFallback ? 'UNMET' : 'MATCHED'
  }));
}

function startGoogleMallSearch(env, query) {
  return googleMallSearchConfigured(env)
    ? searchGoogleMalls(env, buildAmazonSearchKeywords(query).replace(/\bB[A-Z0-9]{9}\b/giu, ' '), { excludeMarketplaces: [] })
      .catch(() => ({ items: [], source: 'error', reason: 'UNHANDLED' }))
    : Promise.resolve({ items: [], source: 'disabled', reason: 'NOT_CONFIGURED' });
}

export async function decoratePwaResult(result, request, env, sessionHash, query = '', language = 'JA', originHint = {}, pendingGoogleMallSearch = null) {
  const origin = new URL(request.url).origin;
  const seed = result.query_id || crypto.randomUUID();
  // 2026-09-20 GPT 指示書 §12〜§13（大隆さん承認）: 楽天・Yahoo! は API 検索のまま。その他のモールは、
  // 「そのモールから HOSHILU 自身の結果が 0 件」のときだけ公式 Google Agent Search へフォールバック。
  // モール単位で判定するので、楽天・Yahoo! に候補があっても ZOZO/Qoo10 等が 0 件ならそのモールは Google で出す。
  // 本検索と並行に走らせ、失敗しても本検索を止めない。
  const displayCandidates = mergeVerifiedJanCandidates(
    filterCategoryMismatches(query, result.candidates || []).slice(0, CLIENT_CANDIDATE_LIMIT)
  );
  const presentMarketplaces = new Set();
  // Count only offers that will actually be shown. Rejected categories,
  // search-page URLs and candidates beyond the display limit are still zero.
  for (const candidate of displayCandidates) {
    const offers = productMarketplaceOffers(candidate.offers);
    for (const offer of offers) {
      const marketplace = String(offer?.marketplace || marketplaceForDestination(offer?.product_url) || '').toUpperCase();
      if (marketplace) presentMarketplaces.add(marketplace);
    }
    if (!offers.length && legacyAmazonProductLead(candidate)) presentMarketplaces.add('AMAZON_JP');
  }
  // 2026-09-22: Google結果はモール単位で捨てず、unifyResultsで重複排除する。
  // 本検索からは先行実行したPromiseを受け取り、他の経路ではここで開始する。
  const googleMallPromise = pendingGoogleMallSearch || startGoogleMallSearch(env, query);
  const candidates = [];
  // 2026-09-04 ショップページ（Business）: 商品カードに「この商品を扱うショップ」を出す。
  const [priorityContext, shops] = await Promise.all([
    sellerPriorityContext(env, displayCandidates), activeShops(env)
  ]);
  const demandCategory = semanticSearchGroups(query)
    .map((group) => group.category)
    .find((category) => category && category !== 'color') || 'unclassified';
  // 送客料のジャンル（/for-sellers の価格表と同じ11区分）。トークンに入れて /go で単価を決める。
  const referralCategory = referralCategoryFor(demandCategory, query);
  let autoComparisonAssigned = false;
  for (const candidate of displayCandidates) {
    const copy = sanitizePublicCandidate(candidate);
    const verifiedAutoOffers = autoComparisonAssigned
      ? [] : verifiedSameJanComparisonOffers(candidate);
    const productOffers = productMarketplaceOffers(
      applySellerPriority(candidate, candidate.offers, priorityContext)
    );
    const selected = productOffers.length ? { url: productOffers[0].product_url, offer: productOffers[0] } : { url: '', offer: null };
    const destination = selected.url;
    copy.offers = [];
    const rankingOffers = originHint.rankingEvidence ? [] : null;
    const signedOffers = new Map();
    const signOffer = async (offer, offerIndex) => {
      const key = `${offer.marketplace}\n${offer.product_url}`;
      if (signedOffers.has(key)) return signedOffers.get(key);
      const publicOffer = sanitizePublicOffer(offer);
      const offerToken = await createTrackToken({
        u: sessionHash, r: seed, a: candidate.asin, d: offer.product_url,
        exp: Math.floor(Date.now() / 1000) + 86400 * 7,
        j: `${seed}:${candidate.asin}:${offer.marketplace || offerIndex}`, c: 'PWA',
        m: offer.marketplace || marketplaceForDestination(offer.product_url),
        sid: offer.seller_id || '', hpid: candidate.hoshilu_product_id || '',
        sp: offer.priority_listing === true, so: 'HOSHILU',
        tn: offer.tenant || '', rc: referralCategory
      }, env.LINK_SIGNING_SECRET);
      publicOffer.tracking_url = `${origin}/go?token=${encodeURIComponent(offerToken)}`;
      signedOffers.set(key, publicOffer);
      return publicOffer;
    };
    for (const [offerIndex, offer] of productOffers.entries()) {
      const publicOffer = await signOffer(offer, offerIndex);
      copy.offers.push(publicOffer);
      rankingOffers?.push({ ...offer, tracking_url: publicOffer.tracking_url });
    }
    // Card destination priority is independent of the cheapest verified offer
    // per mall. Sign the proven comparison rows themselves; do not silently
    // drop one because a different shop won the card destination selection.
    const autoRows = await Promise.all(verifiedAutoOffers.map((offer, index) => signOffer(offer, `AUTO_${index}`)));
    if (new Set(autoRows.map((offer) => offer.marketplace)).size >= 2) {
      copy.auto_price_comparison = { mode: 'AUTO_VERIFIED_REAL', real: autoRows.sort((a, b) => a.price - b.price) };
      autoComparisonAssigned = true;
    }
    if (rankingOffers) originHint.rankingEvidence.set(copy, rankingOffers);
    if (!copy.offers.length) {
      const productLead = legacyAmazonProductLead(candidate);
      if (productLead) {
        const leadToken = await createTrackToken({
          u: sessionHash, r: seed, a: candidate.asin, d: productLead,
          exp: Math.floor(Date.now() / 1000) + 86400 * 7,
          j: `${seed}:${candidate.asin}:AMAZON_PRODUCT_LEAD`, c: 'PWA',
          m: 'AMAZON_JP', t: 'PRODUCT_LEAD', cm: false
        }, env.LINK_SIGNING_SECRET);
        copy.offers.push({
          marketplace: 'AMAZON_JP', price: 0, shipping_fee: 0, total_cost: 0,
          shipping_fee_confirmed: false, currency: 'JPY', stock_status: 'UNKNOWN',
          verification_status: 'UNVERIFIED',
          tracking_url: `${origin}/go?token=${encodeURIComponent(leadToken)}`
        });
      }
    }
    if (shops.length) {
      const shop = productOffers.map((offer) => shopForOffer(shops, { tenant: offer.tenant, sellerId: offer.seller_id })).find(Boolean)
        || shopForOffer(shops, { tenant: candidate.source_tenant || candidate.tenant || '' });
      if (shop) copy.shop = publicShopRef(shop);
    }
    copy.selected_offer = selected.offer ? copy.offers[0] || sanitizePublicOffer(selected.offer) : null;
    if (!copy.selected_offer && copy.offers.length) copy.selected_offer = copy.offers[0];
    copy.tracking_url = '';
    if (isAllowedDestination(destination)) {
      const token = await createTrackToken({
        u: sessionHash, r: seed, a: candidate.asin, d: destination,
        exp: Math.floor(Date.now() / 1000) + 86400 * 7,
        j: `${seed}:${candidate.asin}`, c: 'PWA',
        m: selected.offer?.marketplace || marketplaceForDestination(destination),
        sid: selected.offer?.seller_id || '', hpid: candidate.hoshilu_product_id || '',
        sp: selected.offer?.priority_listing === true, so: 'HOSHILU',
        tn: selected.offer?.tenant || '', rc: referralCategory
      }, env.LINK_SIGNING_SECRET);
      copy.tracking_url = `${origin}/go?token=${encodeURIComponent(token)}`;
    }
    candidates.push(copy);
  }
  const photoKeywords = originHint.photoKeywords || '';
  const marketplaceSearchLinks = await signedMarketplaceSearchLinks(photoKeywords || query, {
    env, origin, sessionHash, seed, category: demandCategory,
    trafficClass: result.traffic_class || 'UNATTRIBUTED',
    sourceOrigin: originHint.origin || '', korean: originHint.korean === true,
    preservePhotoKeywords: Boolean(photoKeywords)
  });
  const amazonSearchUrl = marketplaceSearchLinks
    .find((link) => link.marketplace === 'AMAZON_JP')?.url || '';
  const aiDiscovery = await aiDiscoveryWithSignedCandidateLinks(result.ai_discovery, {
    env, origin, sessionHash, seed, category: demandCategory,
    trafficClass: result.traffic_class || 'UNATTRIBUTED'
  });
  const googleMall = await googleMallPromise;
  const googleMallResults = await signedGoogleMallResults(googleMall, {
    env, origin, sessionHash, seed, category: demandCategory,
    trafficClass: result.traffic_class || 'UNATTRIBUTED'
  });
  // 2026-10-09 大隆さん決定「一番上にPR枠を最大2件」: 月額契約店の商品で、検索語の条件をすべて満たすものだけ。
  const searchPr = await searchPrItems(env, query);
  // 2026-11-15 Cowork 依頼: 写真から読んだ検索語の時だけ、名前の語が当たらない候補を外し、味ちがいを下げる。
  const photoSearch = result?.search_input_analysis?.applied === true && result?.search_input_analysis?.sources?.image === true;
  const decorated = {
    ...result,
    candidates,
    amazon_search_url: amazonSearchUrl,
    amazon_search_keywords: photoKeywords || buildAmazonSearchKeywords(query),
    search_keywords: photoKeywords || buildAmazonSearchKeywords(query),
    marketplace_search_links: marketplaceSearchLinks,
    refinement_chips: refinementChipsForQuery(query, language),
    ...(aiDiscovery ? { ai_discovery: aiDiscovery } : {}),
    google_mall_results: googleMallResults,
    // 2026-09-22 指示書「検索結果UI統合改修」: HOSHILU商品とWeb検索商品を
    // 同じ物差し（judgeTitle）で並べ、重複を外し、最大60件にして1本で返す。
    // 並べる仕事はここでやる。ブラウザで並べ直すと、Web結果が遅れて届くたびに
    // カードの位置が動く（§28）。
    unified_results: unifyResults({
      candidates,
      googleItems: googleMallResults?.items || [],
      query,
      sponsored: searchPr,
      photo: photoSearch
    })
  };
  if (result.traffic_class === 'QA') decorated.unified_results.comparison_diagnostics = {
    ...comparisonEvidenceSummary(displayCandidates),
    displayed_auto_groups: candidates.filter(c => c.auto_price_comparison?.mode === 'AUTO_VERIFIED_REAL').length
  };
  return {
    ...decorated,
    ...photoClarificationOverride(result, photoSearch, candidates.length + (decorated.unified_results?.items?.length || 0))
  };
}

// 2026-11-15 Cowork 依頼（#776 の後も 3 枚中 2 枚で出た）: 写真検索で商品が 1 件以上出ている時は、
// 「それは何に使うものですか？」「色・大きさ・素材のうち…」「今は特定できないため…」を出さない。
// 写真の読み取りで商品名が決まっているので、聞き返しは要らない。商品 0 件の時は従来どおり（行き止まりにしない）。
// 文字の検索・接続失敗などの別の案内文は変えない（聞き返しの文で始まる時だけ外す）。
export function photoClarificationOverride(result, photoSearch, shownCount) {
  if (!photoSearch || !(shownCount > 0) || !result?.clarification) return {};
  const question = String(result?.clarification?.question || '');
  const message = String(result?.message || '');
  const override = { clarification: { ...(result?.clarification || {}), required: false, options: [] } };
  if (question && message.startsWith(question)) override.message = '';
  return override;
}

// Google 検索の結果を 13 モールの /go 経由リンクに包む（計測・送客先の許可リスト検査は既存と同じ）。
// 価格は「ページ記載の価格（確認時点）」として listed_price_jpy に残し、API 確認価格と混ぜない。
async function signedGoogleMallResults(googleMall, context) {
  const items = Array.isArray(googleMall?.items) ? googleMall.items : [];
  const decorated = [];
  for (const [index, item] of items.entries()) {
    if (!isAllowedDestination(item.url)) continue;
    const token = await createTrackToken({
      u: context.sessionHash, r: context.seed, a: '', d: item.url,
      exp: Math.floor(Date.now() / 1000) + 86400 * 7,
      j: `${context.seed}:GOOGLE_${index}:${item.marketplace}`,
      c: 'PWA', m: item.marketplace, t: 'GOOGLE_MALL', g: context.category,
      x: context.trafficClass, cm: false
    }, context.env.LINK_SIGNING_SECRET);
    decorated.push({
      title: item.title, snippet: item.snippet, marketplace: item.marketplace, mall_label: item.mall_label,
      image_url: item.image_url, listed_price_jpy: item.listed_price_jpy, product_url: item.url,
      tracking_url: `${context.origin}/go?token=${encodeURIComponent(token)}`,
      product_page: item.product_page === true
    });
  }
  return { source: String(googleMall?.source || 'disabled'), items: decorated };
}

// Condition search (Phase C item 11, 2026-08-07). search-refinement-policy
// has carried a complete, tested condition model since before this change,
// but nothing ever called it - the AI free-text box was the only way in.
// Surfacing its chips on the search response is what merges the two into one
// model: a chip's label is appended to the very same query string the AI
// search already reads, so "AI検索" and "条件検索" are two entry points to
// one condition, not two parallel search paths.
//
// Chips are grouped per dimension for the client, and dimensions the query
// already pins down are dropped so the panel narrows as conditions are added
// rather than re-offering a decision the user has made.
function refinementChipsForQuery(query, language) {
  const locale = String(language || 'JA').toLowerCase();
  const context = { known_dimensions: knownRefinementDimensions(query, locale) };
  const groups = new Map();
  // 2026-09-01: detailed search now exposes 28 colors plus separate apparel,
  // adult-shoe, kids and baby size groups. There are 115 chips when nothing
  // is known, so keep headroom rather than silently truncating the final
  // groups as the earlier 60-chip cap would have done.
  for (const chip of suggestRefinementChips(context, locale, 160)) {
    if (!groups.has(chip.dimension)) {
      groups.set(chip.dimension, {
        dimension: chip.dimension,
        label: refinementDimensionLabel(chip.dimension, locale),
        values: []
      });
    }
    groups.get(chip.dimension).values.push({
      value: chip.value,
      label: chip.label,
      ...(chip.swatch ? { swatch: chip.swatch } : {})
    });
  }
  return [...groups.values()].filter((group) => group.label && group.values.length);
}

// AI Search v2 STEP2 (spec section 8): each AI-generated product candidate
// needs its own marketplace search buttons, not just the top candidate's
// match score/reason. Per [hoshilu-ssot] rule "商品URLは許可ドメイン・正規化・
// 追跡URL生成を経由する", these must be the same signed /go tracking links
// the whole-query fallback uses - never client-built raw marketplace URLs -
// so this reuses signedMarketplaceSearchLinks per candidate, keyed by that
// candidate's own AI-generated search_keywords (falling back to its name).
async function aiDiscoveryWithSignedCandidateLinks(aiDiscovery, context) {
  const candidates = aiDiscovery?.analysis?.product_candidates;
  if (!Array.isArray(candidates) || !candidates.length) return aiDiscovery;
  const decorated = [];
  for (const [index, candidate] of candidates.entries()) {
    const candidateQuery = candidate.search_keywords?.[0] || candidate.name;
    const marketplace_search_links = await signedMarketplaceSearchLinks(candidateQuery, {
      ...context, seed: `${context.seed}:CANDIDATE_${index}`
    });
    decorated.push({ ...candidate, marketplace_search_links });
  }
  return { ...aiDiscovery, analysis: { ...aiDiscovery.analysis, product_candidates: decorated } };
}

export const decoratePwaResultForTest = decoratePwaResult;

export function sanitizePublicCandidate(candidate) {
  const source = candidate || {};
  const publicText = (value, limit) => String(value || '').trim().slice(0, limit);
  // 公開境界はdenylist（既知の内部項目だけ削除）にしない。候補生成元へ将来
  // 仕入原価・社内スコア等が追加されても、ここへ明示しない限りAPIへ流れない。
  const copy = {
    rank: Math.max(0, Number(source.rank) || 0),
    asin: publicText(source.asin, 32),
    target_product_key: targetPriceProductKey(source),
    product_name: publicText(source.product_name, 500),
    display_name: publicText(source.display_name, 500),
    manufacturer: publicText(source.manufacturer, 200),
    related_category: publicText(source.related_category, 100),
    recommendation_reason: publicText(source.recommendation_reason, 200),
    review_average: Math.max(0, Math.min(5, Number(source.review_average) || 0)),
    review_count: Math.max(0, Number(source.review_count) || 0),
    review_url: /^https:\/\//i.test(String(source.review_url || '')) ? publicText(source.review_url, 1000) : '',
    hoshilu_popularity_rank: Math.max(0, Number(source.hoshilu_popularity_rank) || 0),
    hoshilu_popularity_score: Math.max(0, Number(source.hoshilu_popularity_score) || 0),
    hoshilu_popularity_confidence: Math.max(0, Math.min(100, Number(source.hoshilu_popularity_confidence) || 0)),
    ai_cheapest_rank: Math.max(0, Number(source.ai_cheapest_rank) || 0),
    ai_cheapest_price_source: ['CONFIRMED_TOTAL', 'OBSERVED_ITEM_PRICE', 'AI_ESTIMATE'].includes(String(source.ai_cheapest_price_source || '')) ? String(source.ai_cheapest_price_source) : '',
    ai_cheapest_price_min: Math.max(0, Number(source.ai_cheapest_price_min) || 0),
    ai_cheapest_price_max: Math.max(0, Number(source.ai_cheapest_price_max) || 0),
    ai_cheapest_price_confidence: ['HIGH', 'MEDIUM', 'LOW'].includes(String(source.ai_cheapest_price_confidence || '')) ? String(source.ai_cheapest_price_confidence) : '',
    description: publicText(source.description, 1000),
    available: Number(source.stock || 0) > 0,
    tracking_url: ''
  };
  const imageUrls = [...(Array.isArray(source.image_urls) ? source.image_urls : []), source.image, source.image_url]
    .map((value) => String(value || '').trim())
    .filter((value) => /^https:\/\//i.test(value));
  copy.image_urls = [...new Set(imageUrls)].slice(0, 8);
  copy.image = copy.image_urls[0] || '';
  copy.image_url = copy.image_urls[0] || '';
  copy.offers = (Array.isArray(source.offers) ? source.offers : []).slice(0, 10).map(sanitizePublicOffer);
  if (source.evidence) {
    copy.evidence = {
      matched_terms: Array.isArray(source.evidence.matched_terms)
        ? source.evidence.matched_terms.map((value) => publicText(value, 100)).filter(Boolean).slice(0, 6) : [],
      information_score: Number(source.evidence.information_score || 0)
    };
  }
  return copy;
}

export function popularitySignalsForObservedCandidate(candidate, index, total, priceRange = {}) {
  const reviewCount = Math.max(0, Number(candidate.review_count) || 0);
  const reviewAverage = Math.max(0, Math.min(5, Number(candidate.review_average) || 0));
  const rank = Math.max(1, Number(candidate.rank) || index + 1);
  const price = Number(candidate.offers?.[0]?.total_cost || candidate.offers?.[0]?.price || 0);
  const observedMarketplaces = new Set((candidate.offers || []).map((offer) => String(offer.marketplace || '')).filter(Boolean));
  const hasMarketplacePopularity = /RANKING_API|YAHOO_SHOPPING_API/u.test(String(candidate.marketplace_source || ''));
  const low = Number(priceRange.low) || 0; const high = Number(priceRange.high) || 0;
  const priceSignal = price > 0 ? (high > low ? 1 - (price - low) / (high - low) : 0.5) : null;
  const observedTimes = [candidate.observed_at, candidate.updated_at, ...(candidate.offers || []).map((offer) => offer.observed_at)]
    .map((value) => Date.parse(String(value || ''))).filter(Number.isFinite);
  const newestObservedAt = observedTimes.length ? Math.max(...observedTimes) : null;
  const ageDays = newestObservedAt === null ? null : Math.max(0, (Date.now() - newestObservedAt) / 86400000);
  return {
    marketplace_popularity: hasMarketplacePopularity ? Math.max(0, 1 - (rank - 1) / Math.max(1, total)) : null,
    review_confidence: reviewCount ? (reviewAverage / 5) * Math.min(1, Math.log10(reviewCount + 1) / 3) : null,
    marketplace_coverage: observedMarketplaces.size ? Math.min(1, observedMarketplaces.size / 3) : null,
    price_competitiveness: priceSignal,
    hoshilu_demand: Number.isFinite(Number(candidate.hoshilu_demand_signal)) ? Number(candidate.hoshilu_demand_signal) : null,
    // API由来か否かではなく、正規に観測した時刻だけで鮮度を評価する。
    // 30日を超えるデータは0点だが、日時自体は根拠として明示される。
    freshness: ageDays === null ? null : Math.max(0, 1 - ageDays / 30)
  };
}

function rankingCandidateKey(candidate = {}) {
  const identifier = String(candidate.hoshilu_product_id || candidate.record_key || candidate.asin || '').trim().toUpperCase();
  return identifier || String(candidate.product_name || candidate.display_name || '').normalize('NFKC').toLowerCase().replace(/\s+/gu, '').slice(0, 160);
}

function mergeObservedRankingCandidates(groups = []) {
  const merged = new Map();
  for (const candidate of groups.flat()) {
    const key = rankingCandidateKey(candidate); if (!key) continue;
    const existing = merged.get(key);
    if (!existing) { merged.set(key, candidate); continue; }
    const offers = [...(existing.offers || []), ...(candidate.offers || [])];
    const seen = new Set();
    merged.set(key, { ...existing, ...candidate,
      review_average: Math.max(Number(existing.review_average) || 0, Number(candidate.review_average) || 0),
      review_count: Math.max(Number(existing.review_count) || 0, Number(candidate.review_count) || 0),
      image_urls: [...new Set([...(existing.image_urls || []), ...(candidate.image_urls || [])])].slice(0, 8),
      offers: offers.filter((offer) => { const offerKey = `${offer.marketplace}:${offer.product_url}`; if (seen.has(offerKey)) return false; seen.add(offerKey); return true; })
    });
  }
  return [...merged.values()];
}

async function handleHoshiluRankingApi(request, env) {
  try {
    const payload = await readPublicApiJson(request, 4000);
    const input = validateRankingRequest({ ...payload, marketplace: 'RAKUTEN_JP' });
    await verifyTurnstile(input.turnstile_token, env, request.headers.get('cf-connecting-ip'));
    if (input.confirmation_only && !input.category_selection) {
      const result = await rankingCategoryConfirmationResult(env, input.query, fetch);
      return Response.json({ ok: true, result }, { headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });
    }
    const rankingQuery = String(input.category_selection?.label || input.query).split('›').pop().trim();
    const [rakutenOutcome, yahooOutcome, indexedOutcome] = await Promise.allSettled([
      marketplaceRankingResult(env, input.query, 'RAKUTEN_JP', fetch, input.category_selection),
      yahooShoppingApiConfigured(env)
        ? fetchYahooHighRatingRanking(env, rankingQuery, fetch).catch((error) => {
          console.warn('YAHOO_HIGH_RATING_RANKING_FALLBACK', {
            status: Number(error?.status) || 0,
            code: String(error?.message || 'YAHOO_HIGH_RATING_RANKING_FAILED').slice(0, 80)
          });
          return searchYahooShopping(env, rankingQuery, fetch, { sort: '-review_count' });
        })
        : [],
      applyIndexedSearchPolicy({ candidates: [] }, env, rankingQuery, 'JA', { force_product_presentation: true })
    ]);
    if (rakutenOutcome.status !== 'fulfilled') throw rakutenOutcome.reason;
    const resolution = rakutenOutcome.value;
    if (resolution.mode === 'clarification') return Response.json({ ok: true, result: resolution });
    // API接続の有無でモールを除外しない。楽天/Yahoo!の公式API候補に加え、
    // D1へ正規に取り込まれた全モールの商品・オファーを候補母集団へ含める。
    // データが無いモールの商品をAIで創作することはしない。
    const mergedObserved = mergeObservedRankingCandidates([
      (resolution.candidates || []).map((candidate) => ({ ...candidate, ranking_category_verified: true })),
      yahooOutcome.status === 'fulfilled' ? yahooOutcome.value : [],
      indexedOutcome.status === 'fulfilled' ? indexedOutcome.value?.candidates || [] : []
    ]);
    // 価格順へ並べる前に、小ジャンルの商品本体だけへ絞る。レコメンド商品や
    // 説明文・SEO用ハッシュタグだけが一致した周辺商品を、安さだけで上位へ
    // 押し上げない。楽天公式genre内の商品は構造化カテゴリを根拠にし、
    // その他モールは商品名そのものの小ジャンル一致を必須にする。
    const categoryQuery = String(resolution.category.label || rankingQuery).split('›').pop().trim();
    const observed = filterCategoryMismatches(
      categoryQuery,
      filterRankingCategoryCandidates(mergedObserved, resolution.category)
    );
    const prices = observed.map((candidate) => Number(candidate.offers?.[0]?.total_cost || candidate.offers?.[0]?.price || 0)).filter((price) => price > 0);
    const priceRange = { low: prices.length ? Math.min(...prices) : 0, high: prices.length ? Math.max(...prices) : 0 };
    const ranked = rankHoshiluPopularity(observed.map((candidate, index) => ({
      ...candidate,
      popularity_signals: popularitySignalsForObservedCandidate(candidate, index, observed.length, priceRange)
    }))).slice(0, 30);
    const rankingEvidence = new Map();
    const decorated = await decoratePwaResult(
      { query_id: crypto.randomUUID(), candidates: ranked }, request, env,
      await hashUser(input.session_id), rankingQuery, 'JA', { rankingEvidence }
    );
    const aiCheapestCandidates = buildAiCheapestRanking(decorated.candidates, {
      evidenceFor: (candidate) => rankingEvidence.get(candidate)
    }).slice(0, 30);
    return Response.json({ ok: true, result: {
      mode: 'hoshilu_organic', category: resolution.category,
      ranking_type: 'HOSHILU総合人気ランキング',
      methodology: 'API接続の有無を問わず、HOSHILUが正規に観測できた商品・モール順位・口コミ・価格・モール横断性を合成。未取得データは加点せず、スポンサーは順位へ混ぜません。',
      marketplace_scope: MARKETPLACE_RANKING_CAPABILITIES.map(({ marketplace_id, label }) => ({ marketplace_id, label })),
      candidates: decorated.candidates,
      ai_cheapest: {
        ranking_type: 'HOSHILU最安値ランキング',
        methodology: '在庫あり・確認から24時間以内・商品ページへのリンクがある商品価格を比較します。別々の2モール以上で確認できた商品だけを掲載します。',
        disclaimer: '送料は購入先で確認してください。',
        candidates: aiCheapestCandidates,
        estimated_count: 0,
        unpriced_count: Math.max(0, ranked.length - aiCheapestCandidates.length)
      },
      sponsors: []
    } }, { headers: { 'cache-control': 'public, max-age=300', 'x-content-type-options': 'nosniff' } });
  } catch (error) {
    const code = String(error.message || 'HOSHILU_RANKING_FAILED');
    const client = ['PROCESSING_NOTICE_REQUIRED','CONSENT_REQUIRED','RANKING_QUERY_REQUIRED','RANKING_CATEGORY_SELECTION_INVALID','SESSION_ID_INVALID','TURNSTILE_TOKEN_INVALID','TURNSTILE_VERIFICATION_FAILED'];
    return Response.json({ ok: false, error: code }, { status: publicApiErrorStatus(code, client, 502) });
  }
}

function sanitizePublicOffer(offer) {
  const shippingFeeConfirmed = offer?.shipping_fee_confirmed === true
    || Number(offer?.shipping_fee_confirmed) === 1
    || (offer?.shipping_fee_confirmed !== false && offer?.shipping_fee_confirmed !== 0
      && offer?.shipping_fee !== undefined && offer?.shipping_fee !== null
      && offer?.total_cost !== undefined && offer?.total_cost !== null);
  // 楽天/Yahoo!内のモール公式店(ZOZOTOWN・ハンズ・マツキヨ・@cosme・
  // ABC-MART)なら、その旨をUI表示用に付ける。順位には使わない。
  // 詳細は official-mall-stores.mjs のコメント参照。
  const officialStore = officialStoreForProductUrl(offer?.product_url);
  return {
    marketplace: String(offer?.marketplace || ''),
    price: Number(offer?.price || 0),
    shipping_fee: Number(offer?.shipping_fee || 0),
    total_cost: shippingFeeConfirmed
      ? Number(offer?.total_cost ?? (Number(offer?.price || 0) + Number(offer?.shipping_fee || 0))) : 0,
    shipping_fee_confirmed: shippingFeeConfirmed,
    ...(typeof (offer?.observed_at || offer?.fetched_at) === 'string'
      && /^\d{4}-\d{2}-\d{2}T/u.test(offer.observed_at || offer.fetched_at)
      && Number.isFinite(Date.parse(offer.observed_at || offer.fetched_at))
      ? { observed_at: new Date(offer.observed_at || offer.fetched_at).toISOString() } : {}),
    currency: String(offer?.currency || 'JPY'),
    stock_status: String(offer?.stock_status || 'UNKNOWN'),
    delivery_days: Number(offer?.delivery_days || 0),
    priority_listing: offer?.priority_listing === true,
    ...(officialStore ? { official_store: officialStore } : {})
  };
}

// Round-robin interleave across marketplace sources before ranking, so a
// single source's candidates never occupy every early tie-break "position"
// ahead of another equally-scored source (see MARKETPLACE_RANKING_RESULT
// comment above for the bug this fixes).
export function interleaveCandidatesBySource(groups = []) {
  const result = [];
  const maxLength = Math.max(0, ...groups.map((group) => (Array.isArray(group) ? group.length : 0)));
  for (let index = 0; index < maxLength; index += 1) {
    for (const group of groups) {
      if (Array.isArray(group) && group[index]) result.push(group[index]);
    }
  }
  return result;
}

// HOSHILU AI Chat (2026-08-05, CTO instruction: "少ないチャットで各モールから
// 希望にそう商品を提示"): REFINEは検索語だけ、IDENTIFYは確認用の商品仮説を
// 1件だけ返す。どちらも価格・在庫・URLは返さず、YES後の商品実在確認は既存の
// /api/knowledge（モールAPI/D1）だけが行う。質問本文はログへ保存しない。
function queueSearchProviderDegradation(env, ctx, requestId, degradation) {
  const record = recordSearchProviderDegradation(env, {
    requestId,
    component: degradation?.component,
    provider: degradation?.provider,
    code: degradation?.code
  }).catch((error) => {
    console.error('SEARCH_PROVIDER_DEGRADATION_TELEMETRY_FAILED', {
      requestId,
      code: String(error?.message || error).toUpperCase().replace(/[^A-Z0-9_]/gu, '_').slice(0, 80)
    });
  });
  if (ctx?.waitUntil) ctx.waitUntil(record); else void record;
}

// 2026-09-06 大隆さん指示: 写真・投稿URLの検索も「まず Gemini が特定 → これですか？ →
// YES でホシルが探す」の順にする。ここは候補を1つ返すだけで、在庫・価格・購入先は扱わない
// （それは /api/knowledge の責任）。文字だけの質問は /api/ai-chat（IDENTIFY）が担当する。
async function handleIdentifyApi(request, env, ctx) {
  const requestId = crypto.randomUUID();
  const startedAt = Date.now();
  const headers = { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'x-request-id': requestId };
  // 「これですか？」が出るまで何秒かかっているかを段階ごとに残す（ミリ秒だけ）。
  // 2026-11-14 Cowork 依頼: どの経路で答えたか（provider）・どこで落ちたか（diagnostic）・
  // 入力の種類も固定語彙で残す。写真・検索語・候補名は入れない。
  let latencyDetail = { provider: '', diagnostic: '', inputKind: '' };
  const logLatency = (cacheState, aiMs, previewMs) => {
    const record = recordIdentifyLatency(env, {
      route: 'identify', cacheState, aiMs, previewMs, totalMs: Date.now() - startedAt, ...latencyDetail
    });
    if (ctx?.waitUntil) ctx.waitUntil(record); else void record;
  };
  let analysisStartedAtForLog = 0;
  let cacheStateForLog = 'off';
  try {
    const requestOrigin = request.headers.get('origin');
    const ownOrigin = new URL(request.url).origin;
    if (requestOrigin && requestOrigin !== ownOrigin) return Response.json({ ok: false, error: 'ORIGIN_NOT_ALLOWED', request_id: requestId }, { status: 403, headers });
    const parsedBody = await readBoundedJson(request, 3100000);
    if (!parsedBody.ok) {
      const tooLarge = parsedBody.error === 'REQUEST_TOO_LARGE';
      return Response.json({ ok: false, error: tooLarge ? 'REQUEST_TOO_LARGE' : 'REQUEST_JSON_INVALID', request_id: requestId }, { status: tooLarge ? 413 : 400, headers });
    }
    const input = validateKnowledgeRequest(parsedBody.value);
    if (!input.social_url && !input.search_image) throw new Error('IDENTIFY_INPUT_REQUIRED');
    await verifyTurnstile(input.turnstile_token, env, request.headers.get('cf-connecting-ip'));
    const waitUntil = ctx?.waitUntil ? (promise) => ctx.waitUntil(promise) : null;
    // 2026-09-06 大隆さん指示: 「違う」と言われた候補は次に出さない。写真からの2問目以降も
    // 写真を使ったまま、別の候補を出す（文字だけの会話に落とさない）。
    const rejectedCandidates = input.rejected_candidates;
    if (rejectedCandidates.length) {
      const remember = rememberIdentifyAnswer(env, {
        query: input.query, language: input.language, rejected: rejectedCandidates[0]
      });
      if (waitUntil) waitUntil(remember); else void remember;
    }
    const cacheInput = { image: input.search_image, socialUrl: input.social_url, query: input.query };
    // 「違う」のあとは同じ答えを返してはいけないので、キャッシュは使わない。
    const { cacheKey, cached } = rejectedCandidates.length
      ? { cacheKey: '', cached: null }
      : await readMultimodalIdentifyCache(env, cacheInput, input.language, { waitUntil });
    if (cached) {
      logLatency('hit', 0, 0);
      return Response.json({ ok: true, result: { ...cached, cached: true }, request_id: requestId }, {
        headers: { ...headers, 'x-identify-cache': 'hit' }
      });
    }
    // 画面は撮影か画像選択かを送っていないので、今は url / image の2種類（camera/screenshot は未区別）。
    latencyDetail = { ...latencyDetail, inputKind: input.social_url ? 'url' : 'image' };
    cacheStateForLog = cacheKey ? 'miss' : 'off';
    const analysisStartedAt = Date.now();
    analysisStartedAtForLog = analysisStartedAt;
    const analysis = await analyzeSearchInput({
      query: input.query, social_url: input.social_url, image: input.search_image
    }, input.language, env, fetch, { rejectedCandidates });
    const analysisMs = Date.now() - analysisStartedAt;
    analysisStartedAtForLog = 0;
    latencyDetail = { ...latencyDetail, provider: analysis?.provider || '', diagnostic: analysis?.diagnostic || '' };
    const candidate = identifyCandidateFromAnalysis(analysis);
    if (!candidate) {
      logLatency(cacheKey ? 'miss' : 'off', analysisMs, 0);
      return Response.json({ ok: true, result: { candidate_name: '', candidate_previews: [] }, request_id: requestId }, { headers });
    }
    const sessionHash = await hashUser(input.session_id);
    const seed = `AI_IDENTIFY:${crypto.randomUUID()}`;
    const category = semanticSearchGroups(candidate.refined_query)
      .map((group) => group.category).find((value) => value && value !== 'color') || 'unclassified';
    const previewPromise = aiChatCandidatePreviews(env, candidate.refined_query, {
      requestId, createTrackToken, origin: ownOrigin, sessionHash, seed
    }).catch(() => []);
    const marketplaceSearchLinks = await signedMarketplaceSearchLinks(candidate.refined_query, {
      env, origin: ownOrigin, sessionHash, seed, category, trafficClass: input.traffic_class
    }).catch(() => []);
    // 2026-09-06 大隆さん指示（待たせない）: 参考画像を待たずにカードを出す。
    // 画像は Worker 側で取り切ってキャッシュへ書き、画面は previews_key で取りに来る。
    if (input.defer_previews && cacheKey) {
      const finishPreviews = previewPromise.then((previews) => {
        storeMultimodalIdentifyCache(env, cacheKey, {
          ...candidate, marketplace_search_links: marketplaceSearchLinks, candidate_previews: previews
        }, input.language);
      });
      if (waitUntil) waitUntil(finishPreviews); else void finishPreviews;
      logLatency('miss', analysisMs, 0);
      return Response.json({
        ok: true,
        result: { ...candidate, marketplace_search_links: marketplaceSearchLinks, candidate_previews: [], previews_key: cacheKey },
        request_id: requestId
      }, { headers: { ...headers, 'x-identify-cache': 'miss' } });
    }
    const previewStartedAt = Date.now();
    const candidatePreviews = await withPreviewBudget(previewPromise);
    const previewMs = Date.now() - previewStartedAt;
    const result = { ...candidate, marketplace_search_links: marketplaceSearchLinks, candidate_previews: candidatePreviews };
    storeMultimodalIdentifyCache(env, cacheKey, result, input.language, { waitUntil });
    logLatency(cacheKey ? 'miss' : 'off', analysisMs, previewMs);
    return Response.json({ ok: true, result, request_id: requestId }, { headers: { ...headers, 'x-identify-cache': cacheKey ? 'miss' : 'off' } });
  } catch (error) {
    const code = String(error.message || 'IDENTIFY_FAILED').slice(0, 80);
    const clientErrors = ['PROCESSING_NOTICE_REQUIRED', 'SESSION_ID_INVALID', 'TURNSTILE_TOKEN_INVALID', 'QUERY_LENGTH_INVALID', 'IDENTIFY_INPUT_REQUIRED', 'TURNSTILE_VERIFICATION_FAILED'];
    const status = publicApiErrorStatus(code, clientErrors, 500);
    if (analysisStartedAtForLog) {
      // 写真の解析で落ちた件も「どこで落ちたか」だけ残す（数えられないと救済率が出せない）。
      latencyDetail = { ...latencyDetail, provider: 'FAILED', diagnostic: String(error?.diagnostic || code) };
      logLatency(cacheStateForLog, Date.now() - analysisStartedAtForLog, 0);
    }
    console.error('IDENTIFY_REQUEST_FAILED', { requestId, code, status });
    return Response.json({ ok: false, error: code, request_id: requestId }, { status, headers });
  }
}

async function handleAiChatApi(request, env, ctx) {
  const requestId = crypto.randomUUID();
  try {
    const requestOrigin = request.headers.get('origin');
    const ownOrigin = new URL(request.url).origin;
    if (requestOrigin && requestOrigin !== ownOrigin) return Response.json({ ok: false, error: 'ORIGIN_NOT_ALLOWED' }, { status: 403 });
    const body = await readPublicApiJson(request, 4000);
    const input = validateChatRequest(body);
    await verifyTurnstile(input.turnstile_token, env, request.headers.get('cf-connecting-ip'));
    // 2026-09-06 大隆さん指示（読み込み時間の最短化）: 「これですか？」の1問目は、同じ質問なら
    // 同じ候補になる。2回目以降は Gemini も参考画像も呼ばず、D1 の1回読みだけで即返す。
    // 「いいえ」で候補を変える2問目以降（履歴が伸びた後）は毎回考え直す＝キャッシュしない。
    const cacheable = input.mode === 'IDENTIFY' && input.history.length === 1;
    // 2026-09-06 大隆さん指示: 一度やった検索は D1 から答える。
    // 前に YES をもらった候補があれば Gemini を呼ばずにそれを返す。
    // 「違う」と言われた候補は、次の候補出しに渡して同じ間違いを繰り返さない。
    const memory = input.mode === 'IDENTIFY'
      ? await readIdentifyMemory(env, input.history[0]?.text, input.language)
      : { key: '', confirmed: null, rejected: [] };
    if (cacheable && memory.confirmed) {
      const confirmedQuery = memory.confirmed.refined_query || memory.confirmed.candidate_name;
      const confirmedPreviews = await withPreviewBudget(aiChatCandidatePreviews(env, confirmedQuery, {
        requestId, createTrackToken, origin: ownOrigin, sessionHash: await hashUser(input.session_id),
        seed: `AI_CHAT:${crypto.randomUUID()}`
      }).catch(() => []));
      return Response.json({
        ok: true,
        result: { ...memory.confirmed, candidate_previews: confirmedPreviews, needs_clarification: false, answered_from: 'confirmed' },
        request_id: requestId
      }, { headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'x-request-id': requestId, 'x-identify-cache': 'hit' } });
    }
    // 会話の履歴に残っている「提示したのに違うと言われた候補」を記憶に残す。
    if (input.mode === 'IDENTIFY' && input.history.length > 1) {
      const lastAssistant = [...input.history].reverse().find((turn) => turn.role === 'assistant')?.text || '';
      if (lastAssistant) {
        const remember = rememberIdentifyAnswer(env, {
          query: input.history[0]?.text, language: input.language, rejected: lastAssistant
        });
        if (ctx?.waitUntil) ctx.waitUntil(remember); else void remember;
      }
    }
    const cacheKey = cacheable ? await identifyCacheKey(input.history[0]?.text, input.language, input.mode) : '';
    if (cacheKey) {
      const cached = await readIdentifyCache(env, cacheKey);
      if (cached) {
        const bump = bumpIdentifyCacheHit(env, cacheKey);
        if (ctx?.waitUntil) ctx.waitUntil(bump); else void bump;
        // モール検索リンクは署名付きで毎回作り直す（外部通信なし・キャッシュに署名は残さない）。
        const cachedQuery = cached.refined_query || cached.candidate_name;
        const cachedCategory = semanticSearchGroups(cachedQuery)
          .map((group) => group.category).find((value) => value && value !== 'color') || 'unclassified';
        const cachedLinks = await signedMarketplaceSearchLinks(cachedQuery, {
          env, origin: ownOrigin, sessionHash: await hashUser(input.session_id),
          seed: `AI_CHAT:${crypto.randomUUID()}`, category: cachedCategory, trafficClass: 'UNATTRIBUTED'
        }).catch(() => []);
        return Response.json({ ok: true, result: { ...cached, marketplace_search_links: cachedLinks, needs_clarification: false, cached: true }, request_id: requestId }, {
          headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'x-request-id': requestId, 'x-identify-cache': 'hit' }
        });
      }
    }
    let result = await analyzeChatTurn(input.history, input.language, env, fetch, {
      mode: input.mode,
      telemetryComponent: 'ai_chat',
      onProviderDegraded: (degradation) => queueSearchProviderDegradation(
        env, ctx, requestId, degradation
      )
    });
    // 2026-09-05 大隆さん指示: 自由会話モードで条件が固まった時(refined_query)も参考画像を出す。
    const previewQuery = input.mode === 'IDENTIFY'
      ? (result.candidate_name ? (result.refined_query || result.candidate_name) : '')
      : (!result.needs_clarification && result.refined_query ? result.refined_query : '');
    if (previewQuery) {
      const candidateQuery = previewQuery;
      const category = semanticSearchGroups(candidateQuery)
        .map((group) => group.category).find((value) => value && value !== 'color') || 'unclassified';
      const sessionHash = await hashUser(input.session_id);
      const seed = `AI_CHAT:${crypto.randomUUID()}`;
      // 2026-09-04 大隆さん指示: 候補名と一緒に参考画像（楽天上位3件）も出す。
      const [marketplaceSearchLinks, candidatePreviews] = await Promise.all([
        signedMarketplaceSearchLinks(candidateQuery, {
          env, origin: ownOrigin, sessionHash, seed, category, trafficClass: 'UNATTRIBUTED'
        }),
        aiChatCandidatePreviews(env, candidateQuery, { requestId, createTrackToken, origin: ownOrigin, sessionHash, seed })
      ]);
      result = { ...result, marketplace_search_links: marketplaceSearchLinks, candidate_previews: candidatePreviews };
    }
    if (cacheKey) {
      const store = writeIdentifyCache(env, cacheKey, result, { language: input.language });
      if (ctx?.waitUntil) ctx.waitUntil(store); else void store;
    }
    return Response.json({ ok: true, result, request_id: requestId }, {
      headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'x-request-id': requestId, 'x-identify-cache': cacheKey ? 'miss' : 'off' }
    });
  } catch (error) {
    const code = String(error.message || 'CHAT_FAILED').slice(0, 80);
    const clientErrors = ['PROCESSING_NOTICE_REQUIRED', 'CONSENT_REQUIRED', 'SESSION_ID_INVALID', 'TURNSTILE_TOKEN_INVALID', 'CHAT_HISTORY_EMPTY', 'TURNSTILE_VERIFICATION_FAILED'];
    const status = publicApiErrorStatus(code, clientErrors, 500);
    console.error('AI_CHAT_REQUEST_FAILED', { requestId, code, status });
    if (status >= 500) {
      const record = recordSearchOperationalFailure(env, { requestId, code, component: 'ai_chat' }).catch((telemetryError) => {
        console.error('AI_CHAT_OPERATIONAL_TELEMETRY_FAILED', {
          requestId, code: String(telemetryError?.message || telemetryError).slice(0, 80)
        });
      });
      if (ctx?.waitUntil) ctx.waitUntil(record); else void record;
    }
    return Response.json({ ok: false, error: code, request_id: requestId }, {
      status, headers: { 'cache-control': 'no-store', 'x-request-id': requestId }
    });
  }
}

// v4.3 指示書 Priority 3 (section 12-18): AI最安比較。/api/knowledge が既に
// 返した実オファー(candidate.offers、Integratedモールの確認済み価格)と、
// Directモールに対するAI推定価格帯を1つの比較結果へ合成して返す。
// AI呼び出しはこのエンドポイントに限定され、通常検索(/api/knowledge)側の
// 商品カード・MATCHESには一切影響しない(section 11: この機能のみの例外)。
// 2026-08-17: AMAZON_JPを追加した。それまでAmazonはこの一覧から漏れており、
// AI最安比較にAmazonの行が一切出ない状態だった。根拠になっていたのは
// test/price-comparison-api.test.mjs に残る「AMAZON_JPはIntegratedなので
// direct一覧には残らない」という前提だが、これは古い。
// src/marketplace-search-mode.mjs(モール分類の唯一の判定元)は
// INTEGRATED_MARKETPLACES = {RAKUTEN_JP, YAHOO_JP} と定義し、
// 「Amazonは公式API未接続のため外部検索導線として扱う」と明記している。
// つまりAmazonはdirect側であり、integratedでもdirectでもない隙間に落ちていた。
// Amazonアソシエイトは2027-02-09までに適格販売3件が必要で
// (claude/hoshilu_amazon_status_2026-08-17.md)、最安比較は購入意図が最も
// 高い場面なので、ここに出ないことの実害が大きい。
//
// 価格は捏造しない: 実価格はAPI未接続で取得できないため、Amazonの行は
// AI推定(免責文つき)か「価格推定できません」+価格の安い順検索リンクの
// どちらかにしかならない。section17の方針をそのまま踏襲する。
const KNOWN_DIRECT_MARKETPLACES = new Set([
  'AMAZON_JP',
  'QOO10_JP', 'SHEIN_JP', 'ZOZOTOWN_JP', 'SHOPLIST_JP', 'MUSINSA_JP', 'BUYMA_JP',
  'SNKRDUNK_JP', 'LOFT_JP', 'HANDS_JP', 'MATSUKIYO_JP', 'COSME_JP', 'ABCMART_JP'
]);
// 6→7。directモールは先頭から上限件数だけ採用されるので、6のままAmazonを
// 足すと既存モールが1つ押し出される。既存の比較内容を減らさずAmazonを
// 加えるために1枠だけ広げた。
const MAX_PRICE_COMPARISON_DIRECT_MARKETPLACES = 7;

export function validatePriceComparisonRequest(payload) {
  payload = payload || {};
  const sessionId = String(payload.session_id || '').trim();
  const turnstileToken = String(payload.turnstile_token || '').trim();
  requireProcessingNotice(payload);
  if (!/^[A-Za-z0-9_-]{16,100}$/.test(sessionId)) throw new Error('SESSION_ID_INVALID');
  if (!turnstileToken || turnstileToken.length > 2048) throw new Error('TURNSTILE_TOKEN_INVALID');
  const title = String(payload.product?.title || '').trim().slice(0, 200);
  if (!title) throw new Error('PRICE_COMPARISON_PRODUCT_TITLE_REQUIRED');
  const brand = String(payload.product?.brand || '').trim().slice(0, 100);
  const category = String(payload.product?.category || '').trim().slice(0, 100);
  const searchQuery = finalPriceComparisonSearchQuery(payload.search_query, { title, category });
  const realOffers = (Array.isArray(payload.real_offers) ? payload.real_offers : []).slice(0, 10);
  const directMarketplaces = [...new Set(
    (Array.isArray(payload.direct_marketplaces) ? payload.direct_marketplaces : [])
      .map((item) => String(item || '').trim().toUpperCase())
      .filter((item) => KNOWN_DIRECT_MARKETPLACES.has(item))
  )].slice(0, MAX_PRICE_COMPARISON_DIRECT_MARKETPLACES);
  const language = ['JA', 'EN', 'ZH', 'KO'].includes(payload.language) ? payload.language : 'JA';
  return {
    product: { title, brand, category },
    search_query: searchQuery || title,
    real_offers: realOffers,
    direct_marketplaces: directMarketplaces,
    language,
    session_id: sessionId,
    turnstile_token: turnstileToken,
    processing_notice_shown: true
  };
}

// ランキングの表示名（例: 「コンタクトレンズ・ケア用品 › カラーコンタクト
// レンズ」）を、そのままモールの検索欄へ渡さない。最終小分類だけを使い、
// 末尾が階層記号で終わる不完全値は商品カテゴリ、最後に商品名へ戻す。
export function finalPriceComparisonSearchQuery(value, product = {}) {
  const clean = (input, limit = 200) => redactSearchPersonalData(input)
    .normalize('NFKC').replace(/\s+/gu, ' ').trim().slice(0, limit);
  const leaf = (input) => clean(input).split(/[>›»→]/u).map((part) => part.trim()).filter(Boolean).at(-1) || '';
  const raw = clean(value);
  const incompleteHierarchy = /[>›»→]\s*$/u.test(raw);
  const categoryLeaf = leaf(product.category);
  const selected = incompleteHierarchy ? (categoryLeaf || clean(product.title)) : (leaf(raw) || categoryLeaf || clean(product.title));
  return selected.slice(0, 200);
}

async function handlePriceComparisonApi(request, env) {
  try {
    const requestOrigin = request.headers.get('origin');
    const ownOrigin = new URL(request.url).origin;
    if (requestOrigin && requestOrigin !== ownOrigin) return Response.json({ ok: false, error: 'ORIGIN_NOT_ALLOWED' }, { status: 403 });
    const input = validatePriceComparisonRequest(await readPublicApiJson(request, 6000));
    await verifyTurnstile(input.turnstile_token, env, request.headers.get('cf-connecting-ip'));
    const real = realPriceRows(input.real_offers);
    // 既に実価格が確認できているDirectモールは無い(realPriceRowsはIntegrated
    // のみを返す)ため、依頼されたdirect_marketplacesは常にそのままAI推定の
    // 対象になる。
    // 2026-11-14 指示書 §4・§6: 取得できない価格をAI推定で埋めない。AI推定は既定で止める
    // (PRICE_COMPARISON_AI_ESTIMATES='true' のときだけ、参考の価格帯として別枠で出す)。
    const aiEstimatesEnabled = String(env.PRICE_COMPARISON_AI_ESTIMATES || '').toLowerCase() === 'true';
    const aiPromise = !aiEstimatesEnabled ? Promise.resolve({ estimates: [], provider: null }) : requestAiPriceEstimates(
        {
          title: input.product.title,
          brand: input.product.brand,
          category: input.product.category,
          language: input.language,
          // 同じ商品についてAPIで確認できた実価格を、AIが広い参考価格帯を
          // 作るための根拠として渡す。実価格をそのまま複製する指示ではない。
          referencePriceHint: real[0]?.total_cost || 0
        },
        input.direct_marketplaces, env, fetch
      ).catch((error) => {
      console.warn('AI_PRICE_COMPARISON_ESTIMATE_UNAVAILABLE', { status: Number(error?.status) || 0 });
      return { estimates: [], provider: null };
    });
    // 署名付き検索リンクはAI推定を待つ必要がないため並列に生成する。
    const linksPromise = signedMarketplaceSearchLinks(input.search_query, {
      env,
      origin: ownOrigin,
      sessionHash: await hashUser(input.session_id),
      seed: `PRICE_COMPARE:${crypto.randomUUID()}`,
      category: 'price_comparison',
      trafficClass: 'UNATTRIBUTED',
      sort: 'PRICE_ASC'
    });
    const [aiResult, signedLinks] = await Promise.all([aiPromise, linksPromise]);
    const comparisonMarketplaces = new Set([...input.direct_marketplaces, ...real.map((row) => row.marketplace)]);
    const comparison = buildPriceComparison({
      reference: referencePriceRows(input.real_offers),
      real,
      aiEstimates: aiResult.estimates,
      requestedDirectMarketplaces: input.direct_marketplaces,
      searchLinks: signedLinks.filter((link) => comparisonMarketplaces.has(link.marketplace))
        .map((link) => ({ ...link, search_query: buildAmazonSearchKeywords(input.search_query), search_sort: link.sort })),
      language: input.language
    });
    return Response.json({ ok: true, result: comparison }, {
      headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }
    });
  } catch (error) {
    const code = String(error.message || 'PRICE_COMPARISON_FAILED');
    const clientErrors = ['PROCESSING_NOTICE_REQUIRED', 'CONSENT_REQUIRED', 'SESSION_ID_INVALID', 'TURNSTILE_TOKEN_INVALID', 'TURNSTILE_VERIFICATION_FAILED', 'PRICE_COMPARISON_PRODUCT_TITLE_REQUIRED'];
    const status = publicApiErrorStatus(code, clientErrors, 500);
    return Response.json({ ok: false, error: code }, { status });
  }
}

export function validateRankingRequest(payload = {}) {
  requireProcessingNotice(payload);
  const query = redactSearchPersonalData(payload.query).slice(0, 200).trim();
  if (!isUsableProductQuery(query)) throw new Error('RANKING_QUERY_REQUIRED');
  const marketplace = String(payload.marketplace || '').trim().toUpperCase();
  if (!MARKETPLACE_RANKING_CAPABILITIES.some((item) => item.marketplace_id === marketplace)) throw new Error('RANKING_MARKETPLACE_INVALID');
  const sessionId = String(payload.session_id || '').trim();
  if (!/^[A-Za-z0-9_-]{16,100}$/.test(sessionId)) throw new Error('SESSION_ID_INVALID');
  const turnstileToken = String(payload.turnstile_token || '').trim();
  if (!turnstileToken || turnstileToken.length > 2048) throw new Error('TURNSTILE_TOKEN_INVALID');
  let categorySelection = null;
  if (payload.category_selection !== undefined && payload.category_selection !== null) {
    const value = payload.category_selection;
    const genreId = String(value?.genre_id || '').trim();
    const id = String(value?.id || value?.value || '').trim();
    const label = redactSearchPersonalData(value?.label).slice(0, 100).trim();
    const source = String(value?.source || '').trim();
    if (!/^\d{3,12}$/u.test(genreId) || !/^[a-z0-9_]{3,80}$/u.test(id) || label.length < 1 || !['STATIC_REGISTRY','RAKUTEN_GENRE_API'].includes(source)) throw new Error('RANKING_CATEGORY_SELECTION_INVALID');
    categorySelection = { genre_id: genreId, id, label, source };
  }
  return { query, marketplace, session_id: sessionId, turnstile_token: turnstileToken,
    processing_notice_shown: true, category_selection: categorySelection,
    confirmation_only: payload.confirmation_only === true };
}

async function handleRankingApi(request, env) {
  try {
    const origin = request.headers.get('origin');
    if (origin && origin !== new URL(request.url).origin) return Response.json({ ok: false, error: 'ORIGIN_NOT_ALLOWED' }, { status: 403 });
    const input = validateRankingRequest(await readPublicApiJson(request, 4000));
    await verifyTurnstile(input.turnstile_token, env, request.headers.get('cf-connecting-ip'));
    let result = await marketplaceRankingResult(env, input.query, input.marketplace, fetch, input.category_selection);
    // 専用ランキングAPI/ページを確認できないモールは、架空順位や未検証URLを
    // 作らず、既存の検証済み検索URLビルダーへフォールバックする。
    if (result.mode === 'direct_link') {
      const direct = marketplaceSearchDestinations(input.query, env).find((item) => item.marketplace === input.marketplace);
      if (direct && isAllowedDestination(direct.destination)) result = { ...result, direct_url: direct.destination, direct_label: `${result.marketplace.label}で${result.category.label}を探す` };
    }
    return Response.json({ ok: true, result }, { headers: { 'cache-control': 'public, max-age=300', 'x-content-type-options': 'nosniff' } });
  } catch (error) {
    const code = String(error.message || 'RANKING_FAILED');
    const client = ['PROCESSING_NOTICE_REQUIRED','CONSENT_REQUIRED','RANKING_QUERY_REQUIRED','RANKING_MARKETPLACE_INVALID','RANKING_CATEGORY_SELECTION_INVALID','SESSION_ID_INVALID','TURNSTILE_TOKEN_INVALID','TURNSTILE_VERIFICATION_FAILED'];
    return Response.json({ ok: false, error: code }, { status: publicApiErrorStatus(code, client, 502) });
  }
}

// HOSHILU GAS→Web移行 (docs/HOSHILU_GAS_TO_WEB_MIGRATION_BRIEF_2026-08-06.md §3,
// gas/ContractPolicyEngine.gs): D1優先・GASフォールバックで走らせる契約ポリシー判定。
// callGas('KNOWLEDGE')はgas/LineIntegration.gs answerPublic()経由で既に
// ContractPolicyEngine.decide()を内部適用しているが、それはGAS自身が
// 返した候補にしか及ばない。D1索引検索(result.candidates)はGAS側のロジックを
// 経由しないため、ここでD1に同期済みの契約ポリシーを追加で適用する。
// env.PWA_CONTRACT_ID / env.PWA_DEFAULT_CATEGORY が未設定、または対象契約が
// まだ gas/ContractPolicySyncEngine.gs でD1へpushされていない間は無条件でno-op
// し、既存の(GAS側で判定済みの)結果をそのまま素通しする。
async function applyD1ContractPolicy(env, result, query, requestId) {
  const contractId = String(env.PWA_CONTRACT_ID || '').trim();
  const category = String(env.PWA_DEFAULT_CATEGORY || '').trim();
  const candidates = Array.isArray(result?.candidates) ? result.candidates : [];
  if (!contractId || !category || candidates.length === 0) return result;
  try {
    const policy = await decideContractPolicy(env, {
      contract_id: contractId,
      category,
      date_jst: jstDateKey(),
      knowledge_key: await knowledgeKeyForQuery(query),
      answer_payload: candidates.map((candidate) => ({
        asin: candidate.asin, rank: candidate.rank, evidence: candidate.evidence?.source_hash || ''
      }))
    });
    if (!policy.allowed) {
      console.info('CONTRACT_POLICY_D1_BLOCKED', { requestId, reason: policy.reason });
      return { ...result, candidates: [], policy_reason: policy.reason, disclosure_required: false };
    }
    return { ...result, policy_reason: policy.reason, disclosure_required: policy.disclosure_required };
  } catch (error) {
    // D1未同期(CONTRACT_NOT_FOUND)やストア未設定・一時的なD1障害はすべて
    // フォールバック対象: GAS側で既に判定済みの結果をそのまま使い、
    // ここではブロックしない(段階移行中はGAS側を権威として残す)。
    console.warn('CONTRACT_POLICY_D1_FALLBACK', { requestId, error: String(error.message || error) });
    return result;
  }
}

// HOSHILU GAS→Web移行 (docs/HOSHILU_GAS_TO_WEB_MIGRATION_BRIEF_2026-08-06.md §3,
// gas/MultilingualSeoEngine.gs): D1索引検索由来の候補(candidate.tenantを持つ)
// へ、D1に同期済みの承認済み別名・多言語コンテンツを補う。GAS由来の候補は
// 既にgas/KnowledgeEngine.gs answer()内でMultilingualSeoEngine.attachAliases/
// attachLocalizedContent済み(=descriptionが入っている)なので上書きしない。
// D1未設定・クエリ失敗時はno-op。返却直前にtenant(内部専用フィールド)を除去する。
async function applyD1MultilingualContent(env, result, language) {
  const candidates = Array.isArray(result?.candidates) ? result.candidates : [];
  const enriched = candidates.length ? await attachMultilingualContent(env, candidates, language) : candidates;
  // 2026-09-04 ショップページ: どの事業者の商品かは検索結果の「この商品を扱うショップ」に
  // 必要なので source_tenant として残す（sanitizePublicCandidate の許可リスト外＝公開JSONには出ない）。
  const cleaned = enriched.map(({ tenant, ...candidate }) => (tenant ? { ...candidate, source_tenant: tenant } : candidate));
  return candidates.length ? { ...result, candidates: cleaned } : result;
}

function confirmedAiCandidateDiscovery(candidate, query) {
  if (!candidate?.name) return null;
  return {
    triggered: true,
    configured: true,
    provider: 'AI_CHAT_CONFIRMED',
    candidates: [],
    analysis: {
      category: '',
      intent_summary: '',
      features: candidate.matched_features || [],
      product_candidates: [{ ...candidate, search_keywords: [query || candidate.name], selected_by_user: true }],
      search_keywords: [query || candidate.name],
      multilingual_keywords: { ja: [], en: [], zh: [], ko: [] }
    }
  };
}

export function interpretedSearchInputDiscovery(candidate, query, provider = 'GEMINI_MULTIMODAL_SEARCH_INPUT') {
  if (!candidate?.name) return null;
  return {
    triggered: true,
    configured: true,
    provider,
    candidates: [],
    analysis: {
      category: '',
      intent_summary: '',
      features: candidate.matched_features || [],
      product_candidates: [{
        ...candidate,
        search_keywords: [query || candidate.name],
        selected_by_user: false,
        identification_status: 'AI_HYPOTHESIS'
      }],
      search_keywords: [query || candidate.name],
      multilingual_keywords: { ja: [], en: [], zh: [], ko: [] }
    }
  };
}

// A photo or social-post search has already paid the latency cost of Vision
// and Gemini to identify the product. Waiting for every Rakuten/Yahoo catalog
// and official-store request after that regularly pushes the response past the
// mobile browser budget. Return the identification plus HOSHILU's signed
// marketplace search links first; normal text searches keep the live catalog
// fan-out and therefore preserve their verified product-card behavior.
export function shouldRunLiveMarketplaceSearch(hasInterpretedDiscovery, env = {}) {
  return !hasInterpretedDiscovery
    && (rakutenApiConfigured(env) || yahooShoppingApiConfigured(env));
}

async function safeAiProductDiscovery(query, language, env) {
  try {
    return await discoverProductsWithAi(query, language, env);
  } catch (error) {
    console.warn('AI_PRODUCT_DISCOVERY_UNAVAILABLE', {
      status: Number(error?.status) || 0,
      provider_code: safeProviderErrorCode(error?.providerCode, error?.status)
    });
    return { triggered: true, configured: true, candidates: [], unavailable: true };
  }
}

// 2026-10-03 大隆さん指示「Yahoo!・ZOZO 以外も、間に合わなかったら『さらに見る』で後から出す」:
// レーンの作り方を 1 か所にまとめ、本検索（AI 変換と並行して先に開始）と「続き」（間に合わなかった
// レーンだけを長めの締め切りで取り直す）の両方で使う。続きは本検索の応答に付けた短命の署名付き
// トークン（セッションと展開後検索語のハッシュ、対象レーン名、3 分）がある時だけ受け付け、
// ボット確認・トークン無し枠は消費しない。検索文そのものはトークンにも D1 にも入れない。
export const MARKETPLACE_FOLLOWUP_BUDGET_MS = 6000;
export const MARKETPLACE_FOLLOWUP_TOKEN_TTL_SECONDS = 180;
const FOLLOWUP_LANE_STATUSES = new Set(['LATE', 'SKIPPED', 'REQUEST_FAILED']);
const FOLLOWUP_LANE_ALIASES = { rakuten_catalog_refined: 'rakuten_catalog_connected', yahoo_catalog_refined: 'yahoo_catalog_connected' };
// 間に合わなかった（LATE）・呼べなかった（SKIPPED）・落ちた（REQUEST_FAILED）レーンを、続きで取り直す名前に直す。
export function followupLaneKeys(status) {
  const keys = (Array.isArray(status?.sources) ? status.sources : [])
    .filter((source) => FOLLOWUP_LANE_STATUSES.has(String(source?.status || '')))
    .map((source) => FOLLOWUP_LANE_ALIASES[source.source] || String(source.source || ''))
    .filter((key) => /^[a-z0-9_]{1,40}$/u.test(key));
  return [...new Set(keys)];
}
// ensureApparelProductTypeTerm: buildMarketplaceSearchKeywords with no marketplace code collapses
// "ブラウス" to the broad category "トップス" alone (reported 2026-08-07/08). Restore the noun here.
export function yahooKeywordsFor(query) {
  return ensureApparelQualifierTerms(query, ensureApparelProductTypeTerm(query, buildMarketplaceSearchKeywords(query)));
}
// 2026-08-10正式運用: 公開検索でAPI取得するのは楽天・Yahoo!のみ。Amazon は検索リンクとして扱う。
// only を渡すと、その名前のレーンだけを作る（続き用）。
export function startMarketplaceLanes({
  env, requestId, query, stageDeadlineAt, skippedLanes, only = null, photoQuery = null,
  rakutenCatalogFetch = fetch, captureJanEvidence = false
}) {
  const marketplaceSearches = [];
  const yahooFollowUpCostMs = YAHOO_REQUEST_INTERVAL_MS + 1500;
  const yahooQueueTimeoutMs = () => Math.max(500, stageDeadlineAt - Date.now());
  const wanted = (key) => !only || only.has(key);
  const useRakuten = rakutenApiConfigured(env) && wanted('rakuten_catalog_connected');
  const useYahoo = yahooShoppingApiConfigured(env) && wanted('yahoo_catalog_connected');
  const rakutenKeywords = () => buildRakutenSearchKeywordCandidates(query, query);
  const yahooKeywords = () => buildMarketplaceApiKeywordCandidates(query, yahooKeywordsFor(query), yahooKeywordsFor(query), query);
  const photoRuns = photoQuery ? searchPhotoMarketplaces([
    ...(useRakuten ? [{
      key: 'rakuten', retryCostMs: 1000, maxVariants: 3,
      search: (keywords, remainingMs) => searchRakutenMarketplace(env, keywords, fetch, requestId, {
        requestTimeoutMs: remainingMs, signal: AbortSignal.timeout(remainingMs)
      }),
      legacy: ({ available, slots, tried }) => searchRakutenMarketplaceWithFallback(
        env, unusedPhotoKeywords(rakutenKeywords(), tried, slots), fetch, query, requestId, query,
        { requestTimeoutMs: available, signal: AbortSignal.timeout(available) }
      )
    }] : []),
    ...(useYahoo ? [{
      key: 'yahoo', retryCostMs: yahooFollowUpCostMs, maxVariants: 2,
      search: (keywords, remainingMs) => searchYahooShopping(env, keywords, fetch, {
        queueTimeoutMs: yahooQueueTimeoutMs(), signal: AbortSignal.timeout(remainingMs)
      }),
      legacy: ({ available, slots, tried }) => {
        const signal = AbortSignal.timeout(available);
        return searchMarketplaceApiWithFallback(
          (keywords) => searchYahooShopping(env, keywords, fetch, { queueTimeoutMs: yahooQueueTimeoutMs(), signal }),
          unusedPhotoKeywords(yahooKeywords(), tried, slots), query, query,
          { maxVariants: slots, deadlineAt: stageDeadlineAt, nextVariantCostMs: yahooFollowUpCostMs }
        );
      }
    }] : [])
  ], photoQuery, { deadlineAt: stageDeadlineAt }) : {};
  let yahooCatalogRun = null;
  if (useRakuten) marketplaceSearches.push({
    key: 'rakuten_catalog_connected',
    run: photoRuns.rakuten ?? searchRakutenMarketplaceWithFallback(
      env, rakutenKeywords(), rakutenCatalogFetch, query, requestId, query
    )
  });
  if (useYahoo) {
    // 2026-09-21 検索時間短縮: Yahoo! は 1 リクエスト 2.1 秒の全体間隔で直列化される。候補は 2 通りまで、
    // 待ち行列の上限も段階の締め切りまでに合わせる。2026-10-03: 2 候補目は締め切りに収まる時だけ。
    yahooCatalogRun = photoRuns.yahoo ?? searchMarketplaceApiWithFallback(
      (keywords) => searchYahooShopping(env, keywords, fetch, {
        queueTimeoutMs: yahooQueueTimeoutMs(), captureJanEvidence
      }),
      yahooKeywords(),
      query,
      query,
      { maxVariants: 2, deadlineAt: stageDeadlineAt, nextVariantCostMs: yahooFollowUpCostMs }
    );
    marketplaceSearches.push({ key: 'yahoo_catalog_connected', run: yahooCatalogRun });
  }
  // 2026-08-18のユーザー指摘「楽天市場とYahoo!ショッピングしか出ないね」への対応。
  // 楽天のshopCode / Yahoo!のseller_idでモール公式店を名指しし、そのモールの商品を確実に検索結果へ載せる。
  // 合流処理が Promise.allSettled で個別の失敗を握りつぶし、提供元ごとにラウンドロビンで混ぜてから
  // 一度だけ順位付けするので、1店舗が落ちても本体検索に影響せず、順位付けもモール中立のまま。
  // 検索語は本体と同じ展開後クエリ。店舗ごとの絞り込み段階は持たない（1店舗あたり必ず1回）。
  // OFFICIAL_STORE_SEARCH_ENABLED='false' でコード変更なしに止められる。
  if (env.OFFICIAL_STORE_SEARCH_ENABLED !== 'false') {
    const officialStoreKeywords = photoQuery?.primary || yahooKeywordsFor(query) || query;
    for (const store of OFFICIAL_STORE_SEARCHES) {
      if (!wanted(store.key)) continue;
      if (store.platform === 'RAKUTEN' && !rakutenApiConfigured(env)) continue;
      if (store.platform === 'YAHOO' && !yahooShoppingApiConfigured(env)) continue;
      marketplaceSearches.push({
        key: store.key,
        run: store.platform === 'RAKUTEN'
          ? searchRakutenMarketplace(env, officialStoreKeywords, fetch, requestId, { shopCode: store.shopCode })
          : (async () => {
            // Keep the generic and seller-specific requests in one Yahoo
            // lane. A provider failure stops the lane, and a generic hit
            // from this official store makes the extra request unnecessary.
            const catalogCandidates = await yahooCatalogRun;
            if (containsOfficialMarketplaceCandidate(catalogCandidates, store.marketplace)) return [];
            // 2026-10-03 検索時間 2 秒短縮（実測: この公式店レーンが 3 回中 3 回締め切りに遅れ、段階を 4.5 秒に
            // 固定していた）: 追加の 1 回が締め切りに収まらない時は呼ばず SKIPPED にする（0件とは区別）。
            // 裏で走らせても Yahoo! の待ち行列を占めて次の人の検索を遅らせるだけなので、裏にも回さない。
            if (Date.now() + yahooFollowUpCostMs > stageDeadlineAt) { skippedLanes.push(store.key); return []; }
            return searchYahooShopping(env, officialStoreKeywords, fetch, {
              sellerId: store.sellerId, queueTimeoutMs: yahooQueueTimeoutMs()
            });
          })()
      });
    }
  }
  // 合流（allSettled）までの間に別の段階で例外が出ても unhandled rejection にしない（結果の扱いは合流で決める）。
  for (const item of marketplaceSearches) Promise.resolve(item.run).catch(() => {});
  return { marketplaceSearches, yahooCatalogRun };
}

// 「続き」: 本検索で間に合わなかったレーンだけを、長めの締め切りで取り直す。
async function handleKnowledgeFollowup(request, env, ctx, input, requestId) {
  const headers = { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'x-request-id': requestId };
  let payload = null;
  try { payload = await verifyTrackToken(input.followup_token, env.LINK_SIGNING_SECRET); } catch { payload = null; }
  const searchOrigin = extractSearchOrigin(input.query);
  const expandedQuery = expandSearchQuery(searchOrigin.query);
  const sessionHash = await hashUser(input.session_id);
  if (!payload || payload.t !== 'SEARCH_FOLLOWUP' || payload.u !== sessionHash || payload.q !== await hashUser(expandedQuery.query)) {
    throw new Error('FOLLOWUP_TOKEN_INVALID');
  }
  const only = new Set((Array.isArray(payload.l) ? payload.l : []).map((key) => String(key)));
  const stageStartedAt = Date.now();
  const stageDeadlineAt = stageStartedAt + MARKETPLACE_FOLLOWUP_BUDGET_MS;
  const skippedLanes = [];
  const lateLanes = [];
  const { marketplaceSearches } = startMarketplaceLanes({ env, requestId, query: expandedQuery.query, stageDeadlineAt, skippedLanes, only });
  const outcomes = await Promise.allSettled(marketplaceSearches.map((item) =>
    withMarketplaceStageBudget(item.run, MARKETPLACE_FOLLOWUP_BUDGET_MS, { onLate: () => lateLanes.push(item.key) })));
  const perSource = outcomes.map((outcome) => (outcome.status === 'fulfilled' && Array.isArray(outcome.value)
    ? filterSearchCandidatesWithFallback(expandedQuery.query, expandedQuery.query, outcome.value) : []));
  const acceptedCounts = perSource.map((candidates) => candidates.length);
  const candidates = rankMerchantCandidates([], interleaveCandidatesBySource(perSource), expandedQuery.query).slice(0, CLIENT_CANDIDATE_LIMIT);
  // 検索文は載せない（プライバシー境界）。
  console.info('SEARCH_MARKETPLACE_FOLLOWUP_MS', {
    request_id: requestId, elapsed_ms: Date.now() - stageStartedAt, budget_ms: MARKETPLACE_FOLLOWUP_BUDGET_MS,
    lanes: marketplaceSearches.map((item) => item.key), late_lanes: lateLanes, skipped_lanes: skippedLanes, accepted: acceptedCounts
  });
  const priceWrite = persistMarketplacePrices(env, outcomes.flatMap((outcome) =>
    outcome.status === 'fulfilled' && Array.isArray(outcome.value) ? outcome.value : []));
  if (ctx?.waitUntil) ctx.waitUntil(priceWrite); else await priceWrite;
  const result = {
    query_id: crypto.randomUUID(), traffic_class: input.traffic_class, followup: true, candidates,
    marketplace_search_status: summarizeMarketplaceSearchOutcomes(marketplaceSearches, outcomes, acceptedCounts, { lateLanes, skippedLanes })
  };
  const decorated = await decoratePwaResult(
    result, request, env, sessionHash, expandedQuery.query, input.language,
    { origin: searchOrigin.origin, korean: searchOrigin.korean },
    Promise.resolve({ items: [], source: 'disabled', reason: 'FOLLOWUP' })
  );
  const elapsed = Date.now() - stageStartedAt;
  if (ctx?.waitUntil) ctx.waitUntil(recordKnowledgeLatency(env, {
    inputKind: 'followup', trafficClass: input.traffic_class,
    stages: { marketplace_ms: elapsed, total_ms: elapsed },
    lanes: marketplaceSearches.length, lateLanes: lateLanes.length, lateLaneKeys: lateLanes, resultCount: candidates.length
  }));
  return Response.json({ ok: true, result: decorated }, { headers });
}

async function handleKnowledgeApi(request, env, ctx, options = {}) {
  // Create this before validation so even rejected requests can be matched
  // to a Worker log without retaining the user's query text.
  const requestId = crypto.randomUUID();
  // 2026-10-03 大隆さん指示（検索時間を 2 秒短くする）: 段階ごとの所要時間を D1 に残す。
  // 残すのはミリ秒・入力の種類・レーン数だけ。検索文・画像・セッションIDは渡さない（src/knowledge-latency.mjs）。
  const stageClock = createStageClock();
  const latency = { lanes: 0, lateLanes: [], googleSettledAt: 0 };
  try {
    const requestOrigin = request.headers.get('origin');
    const ownOrigin = new URL(request.url).origin;
    if (requestOrigin && requestOrigin !== ownOrigin) return Response.json({ ok: false, error: 'ORIGIN_NOT_ALLOWED', request_id: requestId }, { status: 403, headers: { 'x-request-id': requestId } });
    // One client-compressed screenshot may be included as base64. The image
    // validator still caps decoded bytes at 2 MiB; this ceiling only accounts
    // for base64 and JSON overhead.
    const parsedBody = await readBoundedJson(request, 3100000);
    if (!parsedBody.ok) {
      const tooLarge = parsedBody.error === 'REQUEST_TOO_LARGE';
      return Response.json({ ok: false, error: tooLarge ? 'REQUEST_TOO_LARGE' : 'REQUEST_JSON_INVALID', request_id: requestId }, {
        status: tooLarge ? 413 : 400,
        headers: { 'cache-control': 'no-store', 'x-request-id': requestId }
      });
    }
    const body = parsedBody.value;
    const validatedInput = validateKnowledgeRequest(body);
    // 検索品質カナリア(src/search-qa-canary.mjs)だけが options.internalQa で
    // Turnstile検証を省略できる。公開ルートは常に3引数で呼ばれ、到達不能。
    // 「続き」（間に合わなかったモールの取り直し）は本検索で発行した署名付きトークンで通す。
    if (validatedInput.followup_token && options.internalQa !== true) {
      return await handleKnowledgeFollowup(request, env, ctx, validatedInput, requestId);
    }
    if (options.internalQa !== true) {
      if (validatedInput.turnstile_token) {
        await verifyTurnstile(validatedInput.turnstile_token, env, request.headers.get('cf-connecting-ip'));
      } else {
        // 2026-09-24: アプリ内ブラウザでトークンが出ない人のため、上限付きで通す。
        // 上限を超えたら TURNSTILE_TOKENLESS_* を返し、画面は従来の「セキュリティ確認を完了して」に戻る。
        await admitTokenlessSearch(env, request);
      }
      // 2026-12-03 大隆さん承認: 同じ端末から異常な検索が続いたら止める（DEVICE_PAUSE_MODE=enforce の時だけ 429）。
      // Gemini・モール API の前で判定する。カナリア（internalQa）と「続き」は数えない。
      await gateDeviceSearch(env, request, ctx);
    }
    stageClock.mark('gate_ms');
    const submittedQuery = validatedInput.query;
    // 2026-09-06 大隆さん指示: 一度当たった答えは D1 に残し、次の同じ質問に使う。
    // YES を押したときだけ（ai_candidate_fallback が付いているとき）記録する。
    // 2026-09-24: 共有の答え置き場なので、ボット確認を通った依頼（またはカナリア）だけが書ける。
    // トークン無しで通した検索からは書かない（誰でも答えを差し替えられないように）。
    const verifiedHuman = options.internalQa === true || Boolean(validatedInput.turnstile_token);
    if (verifiedHuman && validatedInput.ai_candidate_fallback && validatedInput.identify_original_query) {
      const remember = rememberIdentifyAnswer(env, {
        query: validatedInput.identify_original_query,
        language: validatedInput.language,
        confirmed: validatedInput.ai_candidate_fallback
      });
      if (ctx?.waitUntil) ctx.waitUntil(remember); else void remember;
    }
    // 「Instagramで見た」「Amazonで見た」等の出所は商品語から外し、モール導線の
    // 表示順(§7)にだけ使う(2026-09-03, src/search-origin.mjs)。
    const searchOrigin = extractSearchOrigin(submittedQuery);
    const hasMultimodalInput = Boolean(validatedInput.social_url || validatedInput.search_image);
    // 所要時間ログ用の入力の種類（本文は持たない）: 確認済み候補／写真／投稿URL／文字。
    const latencyInputKind = validatedInput.ai_candidate_fallback ? 'confirmed'
      : validatedInput.search_image ? 'image' : validatedInput.social_url ? 'social' : 'text';
    let searchInputAnalysis = null;
    // 2026-11-15: 写真・投稿URLの解析がどの経路で答えたか／どこで落ちたかを固定語彙で残す（写真・検索語は入れない）
    const analysisStartedAt = Date.now();
    // ai_ms = Gemini にかかった時間、preview_ms = Vision にかかった時間（2026-11-15 から。分からない時は全体／0）
    const logKnowledgeAnalysis = (provider, diagnostic, stageMs = null) => {
      // どの設定で答えたかを固定の印で足す: _NG=検索を引かなかった／_TLOW など=考える深さ／_TREJECTED=深さの指定を断られた／_JP=袋の日本語に差し替えた／_QS=飾りの英文をカテゴリに置き換えた／_QD=数字の読み違いを OCR の数字に戻した
      const flags = stageMs ? `${stageMs.grounding_skipped ? '_NG' : ''}${stageMs.thinking ? `_T${String(stageMs.thinking).replace(/[^A-Z]/gu, '')}` : ''}${stageMs.japanese_text_applied ? '_JP' : ''}${stageMs.query_guard === 'SENTENCE' ? '_QS' : stageMs.query_guard === 'DIGIT' ? '_QD' : ''}` : '';
      diagnostic = `${diagnostic}${diagnostic ? flags : ''}`.slice(0, 80);
      const record = recordIdentifyLatency(env, {
        route: 'knowledge', cacheState: 'off', aiMs: stageMs ? Number(stageMs.gemini) || 0 : Date.now() - analysisStartedAt, previewMs: stageMs ? Number(stageMs.vision) || 0 : 0, totalMs: Date.now() - analysisStartedAt,
        provider, diagnostic, inputKind: validatedInput.search_image ? 'image' : 'url'
      });
      if (ctx?.waitUntil) ctx.waitUntil(record); else void record;
    };
    if (hasMultimodalInput) {
      try {
        searchInputAnalysis = await analyzeSearchInput({
          query: submittedQuery,
          social_url: validatedInput.social_url,
          image: validatedInput.search_image
        }, validatedInput.language, env, fetch);
        logKnowledgeAnalysis(searchInputAnalysis?.provider || '', searchInputAnalysis?.diagnostic || '', searchInputAnalysis?.stage_ms || null);
        if (searchInputAnalysis.visual_fallback_code) {
          queueSearchProviderDegradation(env, ctx, requestId, {
            component: 'visual_web_detection', provider: 'google_cloud_vision',
            code: searchInputAnalysis.visual_fallback_code
          });
        }
      } catch (error) {
        // An independently meaningful phrase can still reach the real
        // marketplace search if vision/grounding is temporarily unavailable.
        // Screenshot/URL-only requests and deictic text such as "これ" cannot
        // be interpreted without that evidence, so they fail explicitly.
        logKnowledgeAnalysis('FAILED', String(error?.diagnostic || error?.message || ''));
        if (!isIndependentSearchText(submittedQuery)) throw error;
        queueSearchProviderDegradation(env, ctx, requestId, {
          component: 'search_input_analysis', provider: 'gemini',
          code: String(error?.message || 'SEARCH_INPUT_ANALYSIS_FAILED').slice(0, 80)
        });
      }
    }
    stageClock.mark('analysis_ms');
    const analyzedQuery = searchInputAnalysis?.refined_query || '';
    const originalQuery = analyzedQuery
      ? mergeAiRefinedSearchQuery(searchOrigin.query, analyzedQuery) : searchOrigin.query;
    const analysisCandidate = searchInputAnalysis?.candidate_name ? {
      name: searchInputAnalysis.candidate_name,
      brand: searchInputAnalysis.candidate_brand,
      reason: searchInputAnalysis.candidate_reason,
      matched_features: searchInputAnalysis.matched_features,
      match_score: searchInputAnalysis.match_score
    } : null;
    // v4.2 項目1・2・3: 商品名を知らなくても探せる検索。ここで1回だけ展開
    // すれば、D1検索・3モールのキーワード生成・filterCategoryMismatches・
    // semanticSearchGroups が下流ですべて自動的に恩恵を受ける(詳細は
    // query-expansion.mjs のコメント参照)。該当ルールが無ければ
    // input.query は元のまま変わらない。
    const expandedQuery = expandSearchQuery(originalQuery);
    // Do not retain or pass the raw inline image/social URL farther down the
    // product-search pipeline after it has been interpreted.
    let input = {
      ...validatedInput,
      query: expandedQuery.query,
      social_url: '',
      search_image: null,
      ai_candidate_fallback: validatedInput.ai_candidate_fallback
    };
    // v3.4 CTO instruction: every checkpoint in the marketplace search trace
    // (API送信/レスポンス件数/accepted件数/Teacher Dataset補正件数/ranking
    // 入力・出力件数/モール別件数/UI送信件数) must share one requestId so the
    // full path for a single search can be reconstructed from logs alone.
    // v4.2 項目12 プライバシー監査: 同意画面は「質問本文はサーバーログへ
    // 保存しません」と明示しているため、ユーザーの検索文そのもの(query /
    // original_query)はここを含むどのSEARCH_TRACEにも出力しない。段階の
    // 追跡に必要な情報(文字数・展開の有無・展開ルールID)だけを残す。
    console.info('SEARCH_TRACE', {
      requestId,
      stage: '0_request_received',
      query_length: input.query.length,
      query_expanded: expandedQuery.expanded,
      query_expansion_rule: expandedQuery.expansion?.rule_id || null,
      input_text: Boolean(submittedQuery),
      input_social_url: Boolean(validatedInput.social_url),
      input_image: Boolean(validatedInput.search_image),
      input_image_bytes: validatedInput.search_image?.byte_length || 0
    });
    // 2026-10-03 大隆さん指示「あと 2 秒短くして」（段階別ログの実測: 確認 0.3 秒 → GAS・D1・AI 変換 2.0 秒 →
    // モール検索、と直列だった）: モール検索（楽天・Yahoo!・公式店）は AI 変換の完了を待たず、展開後の検索語で
    // ここから始める。AI が検索語を変えた時だけ、変えた語の追加レーンを後から足す（下の queryWasAiRefined）。
    // 段階の締め切り（4.5 秒）はここを起点に 1 つ決め、Yahoo! の追加呼び出しは締め切りに収まる時だけにする。
    // 2026-08-10正式運用: 公開検索でAPI取得するのは楽天・Yahoo!のみ。Amazon は検索リンクとして扱う。
    // 写真・投稿URLの解釈で商品仮説が出た時は、従来どおりモール検索を走らせない（低遅延の引き渡し）。
    const marketplaceSearches = [];
    const skippedLanes = [];
    const stageBudgetMs = marketplaceStageBudgetMs(env);
    const stageStartedAt = Date.now();
    const stageDeadlineAt = stageStartedAt + stageBudgetMs;
    const yahooFollowUpCostMs = YAHOO_REQUEST_INTERVAL_MS + 1500;
    const yahooQueueTimeoutMs = () => Math.max(500, stageDeadlineAt - Date.now());
    const shouldSearchMarketplaces = shouldRunLiveMarketplaceSearch(Boolean(analysisCandidate?.name), env);
    // Keep recognized names for catalog lookup and the existing mall search
    // links. Independent text constraints and URL searches keep their path.
    const photoQuery = validatedInput.search_image && !validatedInput.social_url
      && !input.ai_candidate_fallback && !isIndependentSearchText(searchOrigin.query)
      ? photoMarketplaceQuery(redactSearchPersonalData(analyzedQuery), analysisCandidate?.brand, analysisCandidate?.name)
      : null;
    // C-1 is opt-in after the before cohort is captured and C-3 is released.
    // Text search only: #788 photo paths keep their existing calls and budgets.
    const captureJanEvidence = String(env.C1_RAKUTEN_JAN_ENABLED || '') === 'true'
      && !validatedInput.search_image && !validatedInput.social_url
      && rakutenApiConfigured(env) && yahooShoppingApiConfigured(env);
    let rakutenCatalogRequests = 0;
    const rakutenCatalogFetch = captureJanEvidence ? (...args) => {
      rakutenCatalogRequests += 1;
      return fetch(...args);
    } : fetch;
    let yahooCatalogRun = null;
    if (shouldSearchMarketplaces) {
      const lanes = startMarketplaceLanes({
        env, requestId, query: expandedQuery.query, stageDeadlineAt, skippedLanes,
        photoQuery, rakutenCatalogFetch, captureJanEvidence
      });
      marketplaceSearches.push(...lanes.marketplaceSearches);
      yahooCatalogRun = lanes.yahooCatalogRun;
    }
    // 通常検索でもAIを検索語変換器として使う。ただし既存DB/GAS検索と並列に
    // 走らせるため、Gemini待ちを丸ごと検索時間へ上乗せしない。
    const aiRefinementTask = input.ai_candidate_fallback || searchInputAnalysis
      ? Promise.resolve({
        needs_clarification: false,
        refined_query: input.query,
        configured: true,
        provider: searchInputAnalysis ? searchInputAnalysis.provider : 'AI_CHAT_CONFIRMED'
      })
      : refineMarketplaceSearchQuery(originalQuery, input.language, env, fetch, {
        onProviderDegraded: (degradation) => queueSearchProviderDegradation(
          env, ctx, requestId, degradation
        )
      });
    const [gasOutcome, indexedOutcome, aiRefinementOutcome] = await Promise.allSettled([
      callGas(env, 'KNOWLEDGE', { request: { query: input.query, consent: true } }),
      applyIndexedSearchPolicy({ candidates: [] }, env, input.query, input.language, {
        force_product_presentation: true
      }),
      aiRefinementTask
    ]);
    const aiRefinement = aiRefinementOutcome.status === 'fulfilled' ? aiRefinementOutcome.value : null;
    // AIが作った短い検索語を主検索へ使い、元の文章は先行して実行済みの
    // GAS/D1結果として残す。両方を1本のAND検索文へ連結すると、人物名など
    // 商品タイトルに無い手掛かりまで必須語になり0件化するため。
    const aiRefinedQuery = aiRefinement && !aiRefinement.needs_clarification
      ? redactSearchPersonalData(aiRefinement.refined_query).replace(/\s+/gu, ' ').trim().slice(0, 200) : '';
    const aiExpandedQuery = expandSearchQuery(aiRefinedQuery || originalQuery);
    const queryWasAiRefined = aiExpandedQuery.query !== expandedQuery.query;
    // 2026-09-04 大隆さん実機報告: 検索窓に「そこまで洗えるボトル 水筒 底が外せる 水筒 洗いやすい」の
    // ように同じ語が重複して出ていた（展開の正式名詞＋AI変換語の連結）。重複語は落として渡す。
    input = { ...input, query: dedupeQueryTokens(queryWasAiRefined ? aiExpandedQuery.query : expandedQuery.query) };
    // AI が検索語を変えた時だけ、変えた語のレーンを足す。楽天は直列制限が無いので並行に 1 本。Yahoo! は
    // 先に走らせた展開語の結果が使えなかった時だけ、締め切りに収まるなら 1 回（合計は従来と同じ最大 2 候補）。
    if (shouldSearchMarketplaces && queryWasAiRefined) {
      if (rakutenApiConfigured(env)) marketplaceSearches.push({
        key: 'rakuten_catalog_refined',
        run: searchRakutenMarketplaceWithFallback(
          env, buildRakutenSearchKeywordCandidates(input.query, expandedQuery.query), rakutenCatalogFetch,
          input.query, requestId, expandedQuery.query
        )
      });
      if (yahooShoppingApiConfigured(env) && yahooCatalogRun) {
        const refinedQuery = input.query;
        const baseRun = yahooCatalogRun;
        marketplaceSearches.push({
          key: 'yahoo_catalog_refined',
          run: (async () => {
            const base = await baseRun.then((value) => value, () => []);
            if (filterSearchCandidatesWithFallback(refinedQuery, expandedQuery.query, Array.isArray(base) ? base : []).length) return [];
            if (Date.now() + yahooFollowUpCostMs > stageDeadlineAt) { skippedLanes.push('yahoo_catalog_refined'); return []; }
            return searchYahooShopping(env, yahooKeywordsFor(refinedQuery) || refinedQuery, fetch, {
              queueTimeoutMs: yahooQueueTimeoutMs(), captureJanEvidence
            });
          })()
        });
      }
      for (const item of marketplaceSearches) Promise.resolve(item.run).catch(() => {});
    }
    // The effective query is now final. Overlap Google's existing single search
    // with D1 enrichment and live marketplaces instead of starting it after them.
    // Reuse the promise in decoration so quotas, candidates and ranking stay intact.
    // 所要時間ログ: Google 検索がいつ終わったかを控え、応答組み立てで待った分（google_wait_ms）を出す。
    const googleMallPromise = startGoogleMallSearch(env, input.query)
      .then((value) => { latency.googleSettledAt = Date.now(); return value; });
    if (ctx?.waitUntil) ctx.waitUntil(googleMallPromise);
    const gasResult = gasOutcome.status === 'fulfilled' ? gasOutcome.value : { candidates: [], message: '' };
    let result = indexedOutcome.status === 'fulfilled' ? indexedOutcome.value : gasResult;
    if (indexedOutcome.status === 'fulfilled' && (gasResult?.candidates || []).length) {
      result = {
        ...gasResult,
        ...result,
        candidates: rankMerchantCandidates(result.candidates, gasResult.candidates, input.query)
      };
    }
    // Preserve the conventional HOSHILU lane before the Gemini-refined lane
    // adds candidates. Users make frequent, preference-heavy searches (bags,
    // materials, shapes), so neither lane may overwrite the other.
    const originalSearchCandidates = filterCategoryMismatches(
      expandedQuery.query, result?.candidates || []
    );
    // AIがブランド/商品名を補った場合はD1も短い再検索を行う。外部APIだけ
    // でなく、HOSHILU内の確認済み商品データにもAI変換を反映する。
    if (queryWasAiRefined) {
      try {
        const refinedIndexed = await applyIndexedSearchPolicy({ candidates: [] }, env, input.query, input.language, {
          force_product_presentation: true
        });
        result = { ...result, candidates: rankMerchantCandidates(
          result.candidates || [], refinedIndexed.candidates || [], input.query
        ) };
      } catch {}
    }
    result = { ...result, ai_query_refinement: {
      applied: queryWasAiRefined,
      provider: queryWasAiRefined ? String(aiRefinement?.provider || '') : '',
      configured: aiRefinement?.configured === true,
      // 同じ利用者の画面へだけ返し、検索窓と実際のAPI送信語を一致させる。
      effective_query: input.query !== submittedQuery ? input.query : ''
    } };
    if (searchInputAnalysis) {
      result.search_input_analysis = {
        applied: true,
        provider: searchInputAnalysis.provider,
        candidate_name: searchInputAnalysis.candidate_name,
        candidate_brand: searchInputAnalysis.candidate_brand,
        candidate_reason: searchInputAnalysis.candidate_reason,
        matched_features: searchInputAnalysis.matched_features,
        match_score: searchInputAnalysis.match_score,
        visual_pipeline: searchInputAnalysis.visual_pipeline,
        web_match_tier: searchInputAnalysis.web_match_tier,
        sources: {
          text: Boolean(submittedQuery),
          social_url: Boolean(validatedInput.social_url),
          image: Boolean(validatedInput.search_image)
        }
      };
    }
    result = await applyD1MultilingualContent(env, result, input.language);
    result = await applyD1ContractPolicy(env, result, input.query, requestId);
    stageClock.mark('lookup_ms');
    const confirmedDiscovery = confirmedAiCandidateDiscovery(input.ai_candidate_fallback, input.query);
    const interpretedDiscovery = interpretedSearchInputDiscovery(
      analysisCandidate,
      input.query,
      searchInputAnalysis?.provider
    );
    let aiDiscoveryPromise = null;
    if (!confirmedDiscovery && !interpretedDiscovery
      && !(result?.candidates || []).length) {
      // When local/GAS data has no candidate, start AI fallback while Rakuten
      // and Yahoo are searched. This removes a full AI round-trip from the
      // zero-result critical path without spending AI calls when local data
      // already has products.
      aiDiscoveryPromise = safeAiProductDiscovery(originalQuery, input.language, env);
    }
    // 2026-08-10正式運用: 公開検索でAPI取得するのは楽天・Yahoo!のみ。
    // Amazon Creators API実装は接続審査後に再有効化できる形で残すが、
    // 未接続の現在はAmazonを他の外部モールと同じ検索リンクとして扱う。
    // Only take the low-latency handoff after Vision/Gemini produced a usable
    // product hypothesis. If image/social analysis failed but the visitor also
    // supplied independent text, preserve the normal live catalog search.
    if (shouldSearchMarketplaces) {
      // 実時間の締め切り付きで待つ。間に合わなかったレーンは結果に入れず、
      // 取得自体は waitUntil で走り切らせて価格キャッシュにだけ反映する。
      // レーンは AI 変換と並行して先に走っている。締め切りは起点から 1 つなので、残り時間で待つ。
      const stageRemainingMs = Math.max(0, stageDeadlineAt - Date.now());
      const lateLanes = [];
      const outcomes = await Promise.allSettled(marketplaceSearches.map((item) =>
        withMarketplaceStageBudget(item.run, stageRemainingMs, {
          onLate: (settled) => {
            lateLanes.push(item.key);
            if (!ctx?.waitUntil) return;
            ctx.waitUntil(settled.then((late) => (late.ok && Array.isArray(late.value) && late.value.length
              ? persistMarketplacePrices(env, late.value) : null)).catch(() => {}));
          }
        })));
      // 検索文は載せない（プライバシー境界）。どのレーンが締め切りに間に合わなかったかだけ残す。
      console.info('SEARCH_MARKETPLACE_STAGE_MS', {
        request_id: requestId, elapsed_ms: Date.now() - stageStartedAt,
        budget_ms: stageBudgetMs, lanes: marketplaceSearches.length, late_lanes: lateLanes, skipped_lanes: skippedLanes
      });
      latency.lanes = marketplaceSearches.length;
      latency.lateLanes = lateLanes;
      const priceWrite = persistMarketplacePrices(env, outcomes.flatMap(outcome =>
        outcome.status === 'fulfilled' && Array.isArray(outcome.value) ? outcome.value : []));
      if (ctx?.waitUntil) ctx.waitUntil(priceWrite); else await priceWrite;
      // v3.2 CTO diagnosis: this loop used to call
      // rankMerchantCandidates(...).slice(0, 10) on every iteration, so
      // whichever source was processed first (amazon_catalog_connected is
      // pushed before rakuten_catalog_connected/yahoo_catalog_connected
      // above) could already fill all 10 slots with equally-scored
      // candidates before a later source's candidates were even merged in -
      // and since rankMerchantCandidates ties on arrival position, a
      // later-processed source's candidates always lost that tie and were
      // sliced away, structurally starving Rakuten/Yahoo even when their
      // candidates were equally valid. Reproduced and confirmed with a
      // logged trace (10 equally-scored Amazon candidates + 1 accepted
      // Rakuten candidate -> Rakuten dropped every time). Fixed by
      // collecting every source's accepted candidates first, interleaving
      // them round-robin across sources (so no single source's candidates
      // occupy every early "position" tie-break slot), and ranking+slicing
      // exactly once after all sources have reported in.
      const perSourceCandidates = [];
      const acceptedCounts = [];
      outcomes.forEach((outcome, index) => {
        const source = marketplaceSearches[index];
        result = { ...(result || {}), [source.key]: outcome.status === 'fulfilled' };
        if (outcome.status !== 'fulfilled') {
          console.warn('MARKETPLACE_PRODUCT_SEARCH_FAILED', {
            requestId,
            source: source.key,
            status: Number(outcome.reason?.status) || 0,
            provider_code: safeProviderErrorCode(outcome.reason?.providerCode, outcome.reason?.status)
          });
          perSourceCandidates.push({ key: source.key, candidates: [] });
          acceptedCounts.push(0);
          return;
        }
        const returnedCount = Array.isArray(outcome.value) ? outcome.value.length : 0;
        const candidates = filterSearchCandidatesWithFallback(input.query, expandedQuery.query, outcome.value);
        const teacherExcluded = teacherDatasetExclusionCount(input.query, outcome.value);
        console.info('MARKETPLACE_PRODUCT_SEARCH_RESULT', {
          requestId,
          source: source.key,
          returned: returnedCount,
          accepted: candidates.length,
          teacher_dataset_excluded: teacherExcluded
        });
        perSourceCandidates.push({ key: source.key, candidates });
        acceptedCounts.push(candidates.length);
      });
      result.marketplace_search_status = summarizeMarketplaceSearchOutcomes(
        marketplaceSearches, outcomes, acceptedCounts, { lateLanes, skippedLanes }
      );
      // 間に合わなかった・呼べなかった・落ちたレーンがあれば、「さらに見る」で取り直せる続きトークンを付ける。
      const followupLanes = followupLaneKeys(result.marketplace_search_status);
      if (followupLanes.length && env.LINK_SIGNING_SECRET) {
        result.marketplace_followup = {
          lanes: followupLanes,
          token: await createTrackToken({
            t: 'SEARCH_FOLLOWUP', u: await hashUser(input.session_id), q: await hashUser(expandedQuery.query), l: followupLanes,
            exp: Math.floor(Date.now() / 1000) + MARKETPLACE_FOLLOWUP_TOKEN_TTL_SECONDS
          }, env.LINK_SIGNING_SECRET)
        };
      }
      if (options.internalQa === true) result.qa_trace = {
        expansion_rule: expandedQuery.expansion?.rule_id || null,
        expanded_query: expandedQuery.query,
        expansion_primary: expandedQuery.expansion?.primary || null,
        effective_query: input.query,
        rakuten_keyword_candidates: buildRakutenSearchKeywordCandidates(input.query, expandedQuery.query),
        providers: marketplaceSearches.map((source, index) => ({ source: source.key,
          returned: outcomes[index].status === 'fulfilled' ? outcomes[index].value.length : null,
          accepted: acceptedCounts[index] }))
      };
      // v3.4 CTO diagnosis (real production evidence): amazon_creators_
      // configured was false in production - the live Amazon API never
      // even ran - yet results were still Amazon-only with zero Rakuten,
      // even though rakuten_marketplace_configured was true. Root cause:
      // this call previously passed `result.candidates` (the GAS/D1 base
      // pool, populated by applyIndexedSearchPolicy earlier and often
      // already Amazon-heavy) as rankMerchantCandidates' privileged
      // baseCandidates argument, ahead of the newly-fetched marketplace
      // pool in arrival order - the exact same tie-break-loses-late-
      // arrivals bug the interleaving fix above addresses, just one layer
      // higher up. Fixed by treating the base pool as one more source to
      // interleave rather than a privileged first pool.
      let interleavedCandidates = interleaveCandidatesBySource([
        result.candidates || [],
        ...perSourceCandidates.map((item) => item.candidates)
      ]);
      if (captureJanEvidence) {
        const catalogs = marketplaceSearches.map(({ key }, i) => ({ key, outcome: outcomes[i] }))
          .filter(({ key }) => /^(rakuten|yahoo)_catalog_(connected|refined)$/u.test(key));
        // Do not place additional requests when any primary catalog is still
        // in flight or failed; their call budget and return state are not safe.
        if (catalogs.some(({ key }) => key === 'rakuten_catalog_connected')
          && catalogs.some(({ key }) => key === 'yahoo_catalog_connected')
          && catalogs.every(({ key, outcome }) => outcome.status === 'fulfilled' && !lateLanes.includes(key))) {
          const start = Date.now();
          const bridge = await bridgeRakutenJan({
            candidates: interleavedCandidates,
            yahooCandidates: perSourceCandidates
              .filter(({ key }) => /^(yahoo)_catalog_(connected|refined)$/u.test(key))
              .flatMap(({ candidates }) => candidates),
            usedCatalogRequests: rakutenCatalogRequests, deadlineAt: stageDeadlineAt,
            lookup: (jan, limits) => searchRakutenMarketplace(env, jan, rakutenCatalogFetch, requestId, {
              ...limits, exactJan: jan
            })
          });
          interleavedCandidates = bridge.candidates;
          console.info('C1_RAKUTEN_JAN_RESULT', { status: bridge.status, elapsed_ms: Date.now() - start, added: bridge.added });
        }
      }
      const beforeRankingCount = interleavedCandidates.length;
      const rankedAll = rankMerchantCandidates([], interleavedCandidates, input.query);
      const finalSlice = rankedAll.slice(0, CLIENT_CANDIDATE_LIMIT);
      const countByMarketplace = (list) => list.reduce((counts, item) => {
        const marketplace = String(item.record_key || '').startsWith('RAKUTEN:') ? 'RAKUTEN_JP'
          : String(item.offers?.[0]?.marketplace || (item.asin ? 'AMAZON_JP' : 'OTHER'));
        counts[marketplace] = (counts[marketplace] || 0) + 1;
        return counts;
      }, {});
      console.info('SEARCH_TRACE', {
        requestId,
        stage: '9_marketplace_ranking',
        query_length: input.query.length,
        ranking_input_count: beforeRankingCount,
        ranking_output_count: rankedAll.length,
        sent_to_client_count: finalSlice.length,
        by_marketplace_in_final: countByMarketplace(finalSlice),
        rakuten_accepted: perSourceCandidates.find((item) => item.key === 'rakuten_catalog_connected')?.candidates.length || 0,
        rakuten_in_final: finalSlice.filter((item) => String(item.record_key || '').startsWith('RAKUTEN:')).length
      });
      result.candidates = finalSlice;

    }
    // marketplace_ms はモール検索レーンと順位付けまで。0 件時の AI 補完待ちは decorate_ms に入る。
    stageClock.mark('marketplace_ms');
    const refinedCandidates = filterSearchCandidatesWithFallback(
      input.query, expandedQuery.query, result?.candidates || []
    );
    const originalLaneCandidates = filterCategoryMismatches(
      expandedQuery.query, originalSearchCandidates
    );
    // Teacher Dataset excluded_conditions are authored against the user's
    // literal original query text (originalQuery, captured before expansion
    // at the top of this handler), not the AI/feature-rule-expanded text in
    // expandedQuery.query/input.query that every filter above this point
    // actually received. lookupTeacherDatasetEntry() cannot match an
    // expanded string against the teacher dataset's key, so excluded_conditions
    // silently never applied to refinedCandidates/originalLaneCandidates
    // above - confirmed by the 2026-10-06 canary FAIL recurrence of
    // energy_saving_kotatsu (same bug the 2026-10-05 fix above only partially
    // addressed). Apply them here, once, as a final independent pass over the
    // combined candidate pool using the one query string that can actually
    // match the teacher dataset.
    const combinedSearchCandidates = applyTeacherDatasetExclusions(originalQuery, rankMerchantCandidates(
      [], interleaveCandidatesBySource([refinedCandidates, originalLaneCandidates]), expandedQuery.query
    ));
    // AI refinement may remove an exact JAN before marketplace candidates are
    // merged. Reapply the literal source-query identity gate here so fuzzy
    // Rakuten results, cached candidates and official-store lanes cannot leak
    // adjacent capacities, sets or selectable variants into the final list.
    // When C-1 is enabled, only its evidence-bearing exactJan offer survives.
    const janGuardedSearchCandidates = filterRakutenCandidatesForJanSource(
      originalQuery, combinedSearchCandidates, captureJanEvidence
    );
    result = {
      ...(result || {}),
      traffic_class: input.traffic_class,
      search_lanes: {
        gemini_refined_count: refinedCandidates.length,
        hoshilu_original_count: originalLaneCandidates.length
      },
      // 汎用の主名詞ゲート(§10/§11): 検索文の主名詞が商品そのものとして出て
      // いない候補(別カテゴリ・付属品・別語の一部)を後ろへ回す。空にはしない。
      // 2026-09-19: ゲート判定には headNounGateQuery(展開規則のprimaryを末尾にも
      // 足したクエリ)を使う(query-expansion.mjs 参照)。expandedQuery.query 自体は
      // モール検索語生成等の既存用途があるため変えない。
      candidates: applyHeadNounGate(headNounGateQuery(expandedQuery), janGuardedSearchCandidates).slice(0, CLIENT_CANDIDATE_LIMIT)
    };
    if (input.search_attempt >= 2) {
      result.clarification = { ...(result.clarification || {}), required: false, options: [] };
      result.search_guidance = {
        ...(result.search_guidance || {}),
        product_presentation_required: true,
        product_presentation_met: result.candidates.length > 0
      };
    }
    // Keep the selected or interpreted identification visible even when
    // D1/GAS also found products. A user-confirmed AI candidate has precedence
    // over a new image hypothesis and must never be silently overwritten.
    if (confirmedDiscovery || interpretedDiscovery) {
      result.ai_discovery = confirmedDiscovery || interpretedDiscovery;
    }
    if (!result.candidates.length) {
      if (result.marketplace_search_status?.all_requests_failed) {
        result.message = {
          JA: '楽天市場・Yahoo!ショッピングとの接続に失敗しました。時間をおいてもう一度お試しください。',
          EN: 'Could not connect to Rakuten or Yahoo! Shopping. Please try again later.',
          ZH: '无法连接乐天市场或Yahoo!购物，请稍后重试。',
          KO: '라쿠텐 또는 Yahoo! 쇼핑에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.'
        }[input.language] || 'Marketplace connection failed. Please try again later.';
      }
      result.ai_discovery = confirmedDiscovery || interpretedDiscovery
        || await (aiDiscoveryPromise || safeAiProductDiscovery(input.query, input.language, env));
    } else if (aiDiscoveryPromise) {
      // The marketplace search found products after the fallback had already
      // started. Keep the Promise attached to the request lifecycle.
      ctx.waitUntil(aiDiscoveryPromise);
    }
    const sessionHash = await hashUser(input.session_id);
    const qaSearch = input.traffic_class === 'QA' || options.internalQa === true;
    // 2026-10-02 価格推移: API で確認できた価格を1日1行で記録（検索本文・会員IDは入れない）。失敗しても検索は止めない。
    // QAは追加も上書きもせず、公開前後の検証で価格履歴を汚さない。
    if (!qaSearch) ctx.waitUntil(recordPriceObservations(env, result?.candidates, { source: 'search' }).catch(() => {}));
    const decorateStartedAt = Date.now();
    let decorated = await decoratePwaResult(
      result,
      request,
      env,
      sessionHash,
      input.query,
      input.language,
      { origin: searchOrigin.origin, korean: searchOrigin.korean, photoKeywords: photoQuery?.primary },
      googleMallPromise
    );
    // 2026-11-14 Cowork 依頼 第 1 段 3.: 写真検索の上位（最大 6 件）の商品画像と撮った写真を見比べ、
    // 同じ商品を上に、別の商品を下げる（消さない・4 秒まで）。PHOTO_CANDIDATE_VERIFY_ENABLED=true の時だけ。
    decorated = await verifyPhotoSearchResult(decorated, { image: input.search_image, env });
    // JAN identifies one product. Some upstream search responses may already
    // carry a related-products shelf generated from the AI-refined phrase, so
    // enforce the identity boundary again on the final response object.
    decorated = suppressRelatedRecommendationsForIdentityQuery(decorated, submittedQuery);
    // A verified-product recommendation request needs a fresh Turnstile token
    // and marketplace call. Put the safe rule-based category shelf in the main
    // response so mobile users see a horizontal recommendation immediately;
    // the async endpoint replaces it with real marketplace products when ready.
    const immediateRelatedGroups = relatedProductRecommendationQueries(submittedQuery);
    if (immediateRelatedGroups.length) {
      try {
        decorated = { ...decorated, related_category_recommendations: await decoratedRelatedCategoryGroups(
          immediateRelatedGroups,
          { env, origin: ownOrigin, sessionHash, seed: requestId, category: 'related_product',
            trafficClass: input.traffic_class }
        ) };
      } catch (error) {
        // Recommendations are additive. A signing/configuration issue must
        // never turn a successful main product search into an HTTP 500.
        console.warn('RELATED_CATEGORY_FALLBACK_UNAVAILABLE', {
          requestId, code: String(error?.message || 'RELATED_CATEGORY_FAILED').toUpperCase()
            .replace(/[^A-Z0-9_]/gu, '_').slice(0, 80)
        });
      }
    }
    stageClock.mark('decorate_ms');
    stageClock.set('google_wait_ms', latency.googleSettledAt ? Math.max(0, latency.googleSettledAt - decorateStartedAt) : 0);
    const events = (decorated.candidates || []).map((candidate) => ({
      event_id: `${decorated.query_id}:IMPRESSION:${candidate.asin}`,
      occurred_at: new Date().toISOString(), user_hash: sessionHash,
      recommendation_id: decorated.query_id, asin: candidate.asin, event_type: 'IMPRESSION'
    }));
    // 旧GAS/D1の表示イベントにはQA分類を保存する欄がないため送らない。
    if (events.length && !qaSearch) {
      ctx.waitUntil(callGas(env, 'TRACK', { events, channel: 'PWA' }));
      ctx.waitUntil(recordMeasurementEventsToD1(env, 'PWA', events));
    }
    console.info('SEARCH_TRACE', { requestId, stage: '10_ui_sent', query_length: input.query.length, ui_sent_count: (decorated.candidates || []).length });
    // 段階ごとの所要時間を D1 に残す（ミリ秒・入力の種類・レーン名だけ。失敗しても検索は止めない）。
    if (ctx?.waitUntil) ctx.waitUntil(recordKnowledgeLatency(env, {
      inputKind: latencyInputKind,
      trafficClass: input.traffic_class,
      stages: stageClock.stages(),
      lanes: latency.lanes,
      lateLanes: latency.lateLanes.length,
      lateLaneKeys: latency.lateLanes,
      resultCount: (decorated.candidates || []).length
    }));
    return Response.json({ ok: true, result: decorated }, {
      headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'x-request-id': requestId }
    });
  } catch (error) {
    const code = String(error.message || error);
    const clientErrors = [
      'PROCESSING_NOTICE_REQUIRED', 'CONSENT_REQUIRED', 'QUERY_LENGTH_INVALID', 'SESSION_ID_INVALID', 'TURNSTILE_TOKEN_INVALID', 'FOLLOWUP_TOKEN_INVALID',
      'TURNSTILE_VERIFICATION_FAILED', 'SOCIAL_URL_INVALID', 'SOCIAL_URL_UNSUPPORTED',
      'SEARCH_IMAGE_INVALID', 'SEARCH_IMAGE_TYPE_UNSUPPORTED', 'SEARCH_IMAGE_SIGNATURE_INVALID',
      'SEARCH_IMAGE_TOO_LARGE'
    ];
    // 2026-09-24: トークン無しの上限超え・停止中は 429（押し直せば通る話ではないので再試行させない）。
    const status = clientErrors.includes(code) ? 400
      : code.startsWith('TURNSTILE_TOKENLESS_') ? 429
      : code === 'DEVICE_PAUSED' ? 429
      : code.startsWith('SEARCH_INPUT_ANALYSIS_') ? 503 : 500;
    // 止めた端末には受付番号を返す（画面がお問い合わせに添える。端末を特定できる情報は返さない）。
    const pausedRef = code === 'DEVICE_PAUSED' && /^[A-Z0-9]{4}-[A-Z0-9]{4}$/u.test(String(error?.refCode || '')) ? { ref_code: String(error.refCode) } : {};
    // 切り分け用の固定語彙コード(入力断片なし)。利用者向けcodeは変えず、
    // 構造化ログと運用テレメトリだけ段階付きコードで残す。
    const diagnostic = /^[A-Z][A-Z0-9_]{2,79}$/u.test(String(error?.diagnostic || ''))
      ? String(error.diagnostic) : '';
    console.error('KNOWLEDGE_SEARCH_FAILED', { requestId, code: code.slice(0, 80), status, diagnostic });
    if (status >= 500) {
      const record = recordSearchOperationalFailure(env, { requestId, code: diagnostic || code }).catch((telemetryError) => {
        console.error('SEARCH_OPERATIONAL_TELEMETRY_FAILED', {
          requestId, code: String(telemetryError?.message || telemetryError).slice(0, 80)
        });
      });
      if (ctx?.waitUntil) ctx.waitUntil(record); else void record;
    }
    return Response.json({ ok: false, error: code, ...pausedRef, request_id: requestId }, {
      status, headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'x-request-id': requestId }
    });
  }
}

export function suppressRelatedRecommendationsForIdentityQuery(result, query) {
  if (!hasUniqueJanKeyword(query)) return result;
  return {
    ...(result || {}),
    // Marketplace candidates are recall-oriented and do not carry dependable
    // cross-provider JAN evidence. For an exact identity query, keep only the
    // already-built verified/unified web results and omit these broad cards.
    candidates: [],
    ai_discovery: null,
    related_recommendations: [],
    related_category_recommendations: []
  };
}

export function validateRelatedRecommendationsRequest(payload = {}) {
  const input = validateKnowledgeRequest({ ...payload, search_attempt: 1 });
  const sourceInput = payload.source_query == null
    ? input
    : validateKnowledgeRequest({ ...payload, query: payload.source_query, search_attempt: 1 });
  return { query: input.query, source_query: sourceInput.query, language: input.language, session_id: input.session_id,
    turnstile_token: input.turnstile_token, processing_notice_shown: true };
}

// 関連商品は本検索の「価格不明品」ではない。スマホカバー→充電器・
// ストラップのような別カテゴリを、主結果描画後に独立取得する。本検索へ
// 外部API呼び出しを混ぜると初回表示の待ち時間・失敗率・API消費を増やすため、
// 専用エンドポイントに分離する。
const RELATED_RECOMMENDATION_SERVER_BUDGET_MS = 11000;
const RELATED_RESPONSE_RESERVE_MS = 200;

function relatedRemainingMs(deadlineAt) {
  return Math.max(0, Number(deadlineAt) - Date.now());
}

async function searchRelatedCategory(env, query, requestId, options = {}) {
  const remaining = () => relatedRemainingMs(options.deadlineAt);
  const providers = [
    rakutenApiConfigured(env) && (() => {
      const available = remaining();
      if (options.signal?.aborted || available <= RELATED_RESPONSE_RESERVE_MS) return [];
      return searchRakutenMarketplaceWithFallback(
        env, buildRakutenSearchKeywordCandidates(query), fetch, query, requestId, '', {
          signal: options.signal,
          requestTimeoutMs: Math.min(7000, available - RELATED_RESPONSE_RESERVE_MS)
        }
      );
    }),
    options.includeYahoo !== false && yahooShoppingApiConfigured(env) && (() => searchMarketplaceApiWithFallback(
      (keywords) => {
        const available = remaining();
        // Keep 2.5s for the provider and 200ms to serialize the partial
        // response. If that budget is gone, do not consume a global Yahoo slot.
        if (options.signal?.aborted || available <= 3200) return [];
        return searchYahooShopping(env, keywords, fetch, {
          queueTimeoutMs: Math.min(2000, available - 2700),
          requestTimeoutMs: Math.min(2500, available - RELATED_RESPONSE_RESERVE_MS),
          signal: options.signal
        });
      },
      buildMarketplaceApiKeywordCandidates(query, buildMarketplaceSearchKeywords(query)), query, '',
      // AI already supplied a focused related-category query. One variant is
      // enough here and bounds the optional six-group request fanout.
      { maxVariants: 1 }
    ))
  ].filter(Boolean);
  for (const run of providers) {
    if (options.signal?.aborted || remaining() <= RELATED_RESPONSE_RESERVE_MS) return [];
    try {
      const candidates = filterCategoryMismatches(query, await run());
      if (candidates.length) return rankMerchantCandidates([], candidates, query).slice(0, 10);
    } catch (error) {
      if (options.signal?.aborted) return [];
      console.warn('RELATED_RECOMMENDATION_PROVIDER_FAILED', {
        requestId, status: Number(error?.status) || 0,
        provider_code: safeProviderErrorCode(error?.providerCode, error?.status)
      });
    }
  }
  return [];
}

async function handleRelatedRecommendationsApi(request, env) {
  const deadlineAt = Date.now() + RELATED_RECOMMENDATION_SERVER_BUDGET_MS;
  const deadlineController = new AbortController();
  let partialCategories = [];
  // Arm the absolute budget before reading a potentially slow streamed body.
  // No Turnstile, AI, Rakuten, or Yahoo request may begin after this expires.
  const deadlineTimer = setTimeout(() => deadlineController.abort(),
    Math.max(1, relatedRemainingMs(deadlineAt)));
  try {
    const requestOrigin = request.headers.get('origin');
    const ownOrigin = new URL(request.url).origin;
    if (requestOrigin && requestOrigin !== ownOrigin) return Response.json({ ok: false, error: 'ORIGIN_NOT_ALLOWED' }, { status: 403 });
    const inputDeadline = new Promise((_, reject) => {
      if (deadlineController.signal.aborted) {
        reject(new Error('RELATED_RECOMMENDATION_DEADLINE'));
        return;
      }
      deadlineController.signal.addEventListener('abort', () =>
        reject(new Error('RELATED_RECOMMENDATION_DEADLINE')), { once: true });
    });
    const input = validateRelatedRecommendationsRequest(await Promise.race([
      readPublicApiJson(request, 10000), inputDeadline
    ]));
    if (deadlineController.signal.aborted) throw new Error('RELATED_RECOMMENDATION_DEADLINE');
    await verifyTurnstile(input.turnstile_token, env, request.headers.get('cf-connecting-ip'),
      deadlineController.signal);
    const requestId = crypto.randomUUID();
    // Query refinement may deliberately remove identifiers for marketplace recall.
    // Preserve the shopper's original query as the identity-search guard so a
    // valid JAN never opens the broad cross-category recommendation lane.
    if (hasUniqueJanKeyword(input.source_query)) {
      return Response.json({ ok: true, result: { recommendations: [], categories: [] } }, {
        headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'x-request-id': requestId }
      });
    }
    const sessionHash = await hashUser(input.session_id);
    // 3→6。2026-08-18のユーザー指示「『その商品と一緒に使うもの』と横展開
    // どちらも提示して良いよ」「レコメンド30商品の中に織り交ぜて」に対応。
    // 横展開が最大3件、補完提案が最大3件なので、3のままだと横展開だけで
    // 埋まって補完提案が一件も出ない。両方を通したうえで、下の
    // interleaveCandidatesBySource が提案元をラウンドロビンで混ぜ、
    // 30件の中に交互に並ぶようにする。
    const buildResult = async () => {
      const groups = (await resolveRelatedProductRecommendationQueries(
        input.query, input.language, env, fetch, {
          signal: deadlineController.signal,
          timeoutMs: Math.max(100, Math.min(4000,
            relatedRemainingMs(deadlineAt) - RELATED_RESPONSE_RESERVE_MS))
        }
      )).slice(0, 6);
      if (deadlineController.signal.aborted) return { recommendations: [], categories: [] };
      partialCategories = await decoratedRelatedCategoryGroups(groups, {
        env, origin: ownOrigin, sessionHash, seed: requestId, category: 'related_product',
        trafficClass: 'UNATTRIBUTED'
      });
      const decoratedGroups = await Promise.all(groups.map(async (group, index) => {
        // Yahoo is a single optional group and receives the same absolute
        // server deadline as Turnstile, AI, Rakuten, and response decoration.
        const candidates = (await searchRelatedCategory(env, group.query, requestId, {
          includeYahoo: index === 0,
          deadlineAt,
          signal: deadlineController.signal
        }))
          .map((candidate) => ({ ...candidate, related_category: group.query, recommendation_reason: group.reason }));
        if (!candidates.length || deadlineController.signal.aborted) return [];
        const publicResult = await decoratePwaResult(
          { candidates, query_id: `${requestId}:RELATED:${index}` }, request, env,
          sessionHash, group.query, input.language
        );
        return publicResult.candidates.map((candidate) => ({
          ...candidate, related_category: group.query, recommendation_reason: group.reason
        }));
      }));
      return {
        recommendations: interleaveCandidatesBySource(decoratedGroups).slice(0, 30),
        categories: partialCategories
      };
    };
    const deadlineResult = new Promise((resolve) => {
      if (deadlineController.signal.aborted) return resolve({ recommendations: [], categories: partialCategories });
      deadlineController.signal.addEventListener('abort', () =>
        resolve({ recommendations: [], categories: partialCategories }), { once: true });
    });
    const result = await Promise.race([buildResult(), deadlineResult]);
    return Response.json({ ok: true, result }, {
      headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'x-request-id': requestId }
    });
  } catch (error) {
    const code = String(error.message || error);
    const clientErrors = ['PROCESSING_NOTICE_REQUIRED','CONSENT_REQUIRED','QUERY_LENGTH_INVALID','SESSION_ID_INVALID','TURNSTILE_TOKEN_INVALID','TURNSTILE_VERIFICATION_FAILED'];
    return Response.json({ ok: false, error: code }, {
      status: code === 'RELATED_RECOMMENDATION_DEADLINE'
        ? 408
        : publicApiErrorStatus(code, clientErrors, 502),
      headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }
    });
  } finally {
    clearTimeout(deadlineTimer);
    deadlineController.abort();
  }
}

function handlePublicConfig(env) {
  const siteKey = String(env.TURNSTILE_SITE_KEY || '');
  return Response.json({
    turnstile_site_key: siteKey,
    line_login_configured: lineLoginConfigured(env),
    email_login_configured: emailLoginConfigured(env),
    sms_login_configured: false
  }, {
    status: siteKey ? 200 : 503,
    headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }
  });
}

// gas/PreflightEngine.gs CORE_SHEETSの「必須シート」チェックのD1版。この
// migration一式(0037〜0041)で追加した各エンジンの索引テーブルもここに含め、
// デプロイ後にsqlite_master上で実在を横断確認できるようにする。
const CORE_D1_TABLES = [
  'mywatch_notifications', 'import_restriction_knowledge',
  'sp_api_listings', 'sp_api_sync_audit', 'marketplace_sale_events',
  'member_sale_preferences', 'member_buzz_preferences',
  'contracts', 'contract_decisions',
  'product_aliases', 'localized_product_content',
  'kpi_events', 'kpi_summary', 'kpi_uplift',
  'marketplace_kpi_events', 'marketplace_kpi_summary',
  'anonymous_benchmark',
  'social_knowledge_inbox', 'social_knowledge_aggregates', 'social_hashtag_aggregates',
  'product_identifiers', 'instagram_oauth_credentials', 'x_oauth_credentials',
  'google_visual_web_detection_usage_monthly', 'google_mall_search_usage_daily', 'google_mall_search_log',
  'runway_budget_policy', 'runway_budget_periods', 'runway_generation_jobs',
  'runway_generation_attempts', 'runway_cost_reservations',
  'runway_provider_usage_daily', 'runway_approval_grants', 'runway_audit_log'
];

async function databaseFeatureChecks(env) {
  const expected = CORE_D1_TABLES;
  if (!env.PRODUCT_DB) return Object.fromEntries(expected.map((name) => [name, false]));
  try {
    const placeholders = expected.map((_, index) => `?${index + 1}`).join(',');
    const result = await env.PRODUCT_DB.prepare(
      `SELECT name FROM sqlite_master WHERE type='table' AND name IN (${placeholders})`
    ).bind(...expected).all();
    const found = new Set((result?.results || []).map((row) => row.name));
    return Object.fromEntries(expected.map((name) => [name, found.has(name)]));
  } catch {
    return Object.fromEntries(expected.map((name) => [name, false]));
  }
}

async function handleHealth(env) {
  const readiness = getEnvironmentReadiness(env);
  const databaseFeatures = await databaseFeatureChecks(env);
  const instagramOAuth = await instagramOAuthReadiness(env);
  const xOAuth = await xOAuthReadiness(env);
  return Response.json({
    ok: readiness.ready,
    release: readiness.release,
    missing: readiness.missing,
    weak: readiness.weak,
    checks: {
      ...readiness.checks,
      google_visual_web_detection_budget_ready:
        databaseFeatures.google_visual_web_detection_usage_monthly === true,
      database_features: databaseFeatures,
      social_publishers: await socialPublisherReadinessWithStoredCredentials(env),
      instagram_oauth: instagramOAuth,
      x_oauth: xOAuth,
      runway_video_generation: runwayGenerationReadiness(env),
      seller_billing: sellerBillingReadiness(env),
      // 2026-09-06: セラー営業メールの送信可否（差出人とAPIキーが揃っているか）。
      seller_outreach: outreachReadiness(env).ok
    }
  }, {
    status: readiness.ready ? 200 : 503,
    headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }
  });
}

// 2026-09-16 大隆さん指示: SNS プロフィール欄に貼る短縮 URL。流入元が判別できる UTM 付きトップへ 302。
// 追加は表に 1 行足すだけ。utm_medium=profile で日々の投稿（social）と分けて数える。
export const PROFILE_SHORT_LINKS = new Map([
  ['/th', { source: 'threads', content: 'threads-bio' }],
  ['/ig', { source: 'instagram', content: 'instagram-bio' }],
  ['/x', { source: 'x', content: 'x-bio' }],
  ['/tt', { source: 'tiktok', content: 'tiktok-bio' }],
  ['/yt', { source: 'youtube', content: 'youtube-bio' }],
  ['/line', { source: 'line', content: 'line-bio' }]
]);

export function profileShortLinkRedirect(requestUrl) {
  const url = new URL(requestUrl);
  const entry = PROFILE_SHORT_LINKS.get(url.pathname.toLowerCase());
  if (!entry) return null;
  const target = new URL(`https://${CANONICAL_HOST}/`);
  target.searchParams.set('utm_source', entry.source);
  target.searchParams.set('utm_medium', 'profile');
  target.searchParams.set('utm_campaign', 'hoshilu-profile');
  target.searchParams.set('utm_content', entry.content);
  return target.toString();
}

export function canonicalRequestRedirect(requestUrl) {
  const target = new URL(requestUrl);
  const hostname = target.hostname.toLowerCase().replace(/\.$/u, '');
  if (![CANONICAL_HOST, `www.${CANONICAL_HOST}`].includes(hostname)) return null;
  let changed = false;
  if (target.protocol !== 'https:') {
    target.protocol = 'https:';
    changed = true;
  }
  if (hostname !== CANONICAL_HOST) {
    target.hostname = CANONICAL_HOST;
    target.port = '';
    changed = true;
  }
  const cleanLegacyPaths = new Map([
    ['/index.html', '/'], ['/privacy.html', '/privacy'], ['/terms.html', '/terms'],
    ['/for-sellers.html', '/for-sellers'], ['/for-creators.html', '/for-creators'], ['/creator-terms.html', '/creator-terms'], ['/legal.html', '/legal']
  ]);
  if (cleanLegacyPaths.has(target.pathname)) {
    target.pathname = cleanLegacyPaths.get(target.pathname);
    changed = true;
  } else if (target.pathname.length > 1 && target.pathname.endsWith('/')) {
    const withoutTrailingSlash = target.pathname.slice(0, -1);
    if (CANONICAL_CONTENT_PATHS.has(withoutTrailingSlash)) {
      target.pathname = withoutTrailingSlash;
      changed = true;
    }
  }
  return changed ? target.toString() : null;
}

export default {
  async fetch(request, env, ctx) {
    env = withYahooRequestGate(env);
    const url = new URL(request.url);
    const shortLinkTarget = profileShortLinkRedirect(url);
    if (shortLinkTarget) return new Response(null, {
      status: 302,
      headers: { location: shortLinkTarget, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }
    });
    const canonicalTarget = canonicalRequestRedirect(url);
    if (canonicalTarget) return new Response(null, {
      status: 308,
      headers: {
        location: canonicalTarget,
        'cache-control': 'public, max-age=86400',
        'x-content-type-options': 'nosniff'
      }
    });
    const instagramOAuthResponse = await handleInstagramOAuthRoutes(request, env);
    if (instagramOAuthResponse) return instagramOAuthResponse;
    const xOAuthResponse = await handleXOAuthRoutes(request, env);
    if (xOAuthResponse) return xOAuthResponse;
    const runwayMediaResponse = await handleRunwayMediaRoute(request, env);
    if (runwayMediaResponse) return runwayMediaResponse;
    // 2026-12-11: 自動で作ったリール動画（R2 の reels/）。Instagram が投稿の時に取りに来る
    const slideReelResponse = await handleSlideReelRoute(request, env);
    if (slideReelResponse) return slideReelResponse;
    // 2026-12-17: 商品紹介リールのその日の商品（GitHub Actions の scripts/product-reel.mjs が読む）
    const productReelPickResponse = await handleProductReelPickRoute(request, env);
    if (productReelPickResponse) return productReelPickResponse;
    const homeReelShelfResponse = await handleHomeReelShelfRoute(request, env);
    if (homeReelShelfResponse) return homeReelShelfResponse;
    if (request.method === 'GET' && url.pathname === '/og/hoshilu-x-v3.png' && env.ASSETS) {
      return env.ASSETS.fetch(new Request(new URL('/og-hoshilu.png', request.url), request));
    }
    if (request.method === 'POST' && url.pathname === '/api/internal/products/sync') return syncProducts(request, env);
    if (request.method === 'POST' && url.pathname === '/api/internal/marketplace-offers/sync') return syncMarketplaceOffers(request, env);
    const growthEventResponse = await handleGrowthEvent(request, env);
    if (growthEventResponse) return growthEventResponse;
    if (request.method === 'GET' && url.pathname === '/api/internal/marketplace-offers/stats') return marketplaceOfferStats(request, env);
    const unmetDemandResponse = await handleUnmetDemandRoutes(request, env);
    if (unmetDemandResponse) return unmetDemandResponse;
    const contractPolicySyncResponse = await handleContractPolicySyncRoutes(request, env);
    if (contractPolicySyncResponse) return contractPolicySyncResponse;
    const multilingualSyncResponse = await handleMultilingualSyncRoutes(request, env);
    if (multilingualSyncResponse) return multilingualSyncResponse;
    const productIdentifierSyncResponse = await handleProductIdentifierSyncRoutes(request, env);
    if (productIdentifierSyncResponse) return productIdentifierSyncResponse;
    const runwayGenerationResponse = await handleRunwayGenerationRoutes(request, env);
    if (runwayGenerationResponse) return runwayGenerationResponse;
    // 2026-09-04 Stripe Webhook（署名検証・冪等）と、請求アカウントの管理API。
    if (request.method === 'POST' && url.pathname === '/api/stripe/webhook') return handleStripeWebhook(request, env);
    // 2026-09-04 Experience Layer（経験財）: 使用感の集計と投稿。
    const experienceResponse = await handleExperienceRoutes(request, env);
    if (experienceResponse) return experienceResponse;
    const sellerBillingAdminResponse = await handleSellerBillingAdminRoutes(request, env, authorizeAdminRequest);
    if (sellerBillingAdminResponse) return sellerBillingAdminResponse;
    // 2026-09-04 ショップページ（公開 /shop/<slug>・フォロー・クーポン遷移）と管理者代行API。
    const sellerShopAdminResponse = await handleSellerShopAdminRoutes(request, env, authorizeAdminRequest);
    if (sellerShopAdminResponse) return sellerShopAdminResponse;
    // 2026-09-04 Creator 別計測URL（管理者）。
    const creatorKpiResponse = await handleCreatorKpiRoutes(request, env);
    if (creatorKpiResponse) return creatorKpiResponse;
    // 2026-09-19: 商品ページ（/shop/<slug>/product/<asin>）の Demand Match Click 判定で Seller 本人・管理者を除外する。
    const shopResponse = await handleShopRoutes(request, env, { createTrackToken, hashUser, readSeller: readSellerSession, isAdmin: authorizeAdminRequest });
    if (shopResponse) return shopResponse;
    // 検索品質カナリアの手動実行(管理者のみ)。cron と同じ固定クエリを本番経路で
    // 流し、QA記録を残して結果を返す。利用者入力は受け付けない。
    // 2026-12-03: 止めた端末の解除（管理者だけ。受付番号で解除時刻を入れる）。
    const devicePauseAdmin = await handleDevicePauseAdminRoute(request, env, authorizeAdminRequest);
    if (devicePauseAdmin) return devicePauseAdmin;
    const googleMallDiagnostic = await handleGoogleMallDiagnosticRoute(request, env, authorizeAdminRequest);
    if (googleMallDiagnostic) return googleMallDiagnostic;
    if (request.method === 'POST' && url.pathname === '/api/internal/search/qa-canary') {
      if (!await authorizeAdminRequest(request, env)) return Response.json({ ok: false, error: 'UNAUTHORIZED' }, { status: 401 });
      const outcome = await runSearchQaCanary(env, new Date(),
        (qaRequest) => handleKnowledgeApi(qaRequest, env, ctx, { internalQa: true }), { force: true });
      return Response.json({ ok: true, ...outcome }, { headers: { 'cache-control': 'no-store' } });
    }
    const socialResponse = await handleSocialAdminRoutes(request, env);
    if (socialResponse) return socialResponse;
    const promotionDashboardResponse = await handlePromotionDashboardRoutes(request, env);
    if (promotionDashboardResponse) return promotionDashboardResponse;
    // Specialized admin handlers enforce their own auth before the generic /api/admin 404.
    const sellerCandidateResponse = await handleSellerCandidateRoutes(request, env);
    if (sellerCandidateResponse) return sellerCandidateResponse;
    const sellerPilotResponse = await handleSellerListingPilotRoutes(request, env);
    if (sellerPilotResponse) return sellerPilotResponse;
    // 2026-10-02 指示書「今ほしい人が買うためのサービス」§9: 商品詳細（現在価格・過去価格・購入先）。
    // 購入先リンクは検索結果と同じ /go 署名トークン（so=PRODUCT_DETAIL で「商品詳細→購入先クリック」を分けて数える）。
    const productDetailResponse = await handleProductDetailRoutes(request, env, ctx, { sign: productDetailSigner(url, env) });
    if (productDetailResponse) return productDetailResponse;
    // 2026-10-03 指示書 ai-promo-20261003-v2: HOSHILU Seller「AI販促担当」。契約者側は SELLER_PROMO_ENABLED=false の間 404。
    const sellerPromoResponse = await handleSellerPromoRoutes(request, env);
    if (sellerPromoResponse) return sellerPromoResponse;
    const sellerBusinessInquiryResponse = await handleSellerBusinessInquiryRoutes(request, env);
    if (sellerBusinessInquiryResponse) return sellerBusinessInquiryResponse;
    const adminAuthResponse = await handleAdminAuthRoutes(request, env);
    if (adminAuthResponse) return adminAuthResponse;
    const spApiAdminResponse = await handleSpApiAdminRoutes(request, env);
    if (spApiAdminResponse) return spApiAdminResponse;
    const spApiSellerResponse = await handleSpApiSellerRoutes(request, env);
    if (spApiSellerResponse) return spApiSellerResponse;
    const wishResponse = await handleMemberWishRoutes(request, env);
    if (wishResponse) return wishResponse;
    // 2026-09-21 指示書 §2〜§11「いつものホシル」。/api/member/usual/* は
    // /api/member/wishes/* より先に判定する必要はない（prefix が重ならない）。
    // 2026-09-21 指示書 P2「同等品提案」。handleMemberUsualRoutes が
    // /api/member/usual 配下をすべて引き受けるので、こちらを先に判定する。
    const alternativesResponse = await handleUsualAlternativesRoute(request, env);
    if (alternativesResponse) return alternativesResponse;
    const usualResponse = await handleMemberUsualRoutes(request, env);
    if (usualResponse) return usualResponse;
    // 2026-09-21 指示書 §37「今日のHOSHILU」。保存済みの事実をまとめて返すだけ（読み取り専用）。
    const todayResponse = await handleMemberTodayRoute(request, env);
    if (todayResponse) return todayResponse;
    // 2026-09-21 指示書 §31「需要チェック」。/for-sellers の検索窓から呼ぶ公開集計。
    const demandCheckResponse = await handleSellerDemandCheckRoute(request, env);
    if (demandCheckResponse) return demandCheckResponse;
    // 2026-09-21 指示書 §40「無料3か月終了時」。契約者本人の実数だけを返す（読み取り専用）。
    const freePeriodResponse = await handleSellerFreePeriodReportRoute(request, env);
    if (freePeriodResponse) return freePeriodResponse;
    // 2026-09-21 指示書 §32〜§34「実需要を素材にした販促」。下書きを返すだけで自動投稿はしない。
    const demandSocialCopyResponse = await handleDemandSocialCopyRoute(request, env);
    if (demandSocialCopyResponse) return demandSocialCopyResponse;
    // 2026-09-21 指示書 §35・§36「需要起点の営業」「Seller候補管理」。行は消さず DECLINED を残す。
    // 2026-09-21 P2「匿名需要オファー」。値下がり待ちに手を挙げる。この経路は課金しない。
    const priceOfferResponse = await handleSellerPriceOfferRoute(request, env);
    if (priceOfferResponse) return priceOfferResponse;
    const saleResponse = await handleMarketplaceSaleRoutes(request, env);
    if (saleResponse) return saleResponse;
    const buzzNotificationResponse = await handleBuzzNotificationRoutes(request, env);
    if (buzzNotificationResponse) return buzzNotificationResponse;
    const mywatchResponse = await handleMywatchRoutes(request, env);
    if (mywatchResponse) return mywatchResponse;
    const insightResponse = await handleInsightRoutes(request, env);
    if (insightResponse) return insightResponse;
    const memberResponse = await handleMemberRoutes(request, env);
    if (memberResponse) return memberResponse;
    const sellerResponse = await handleSellerRoutes(request, env);
    if (sellerResponse) return sellerResponse;
    // 2026-09-05 大隆さん指示: クリエイター（インフルエンサー）直接募集の応募・報告フォーム。
    // 2026-09-05 夜: 値下がり待ちリスト（5人以上の匿名集計）を公開。
    const priceWatchDemandResponse = await handlePriceWatchDemandRoute(request, env);
    if (priceWatchDemandResponse) return priceWatchDemandResponse;
    // 2026-09-05 夜: 「ショップから探す」の一覧。
    // 2026-09-17 SHOP強化 P0: 全ショップ横断検索・探し中需要（/api/shops/search, /api/shops/demand…）
    const shopDemandResponse = await handleShopDemandRoutes(request, env);
    if (shopDemandResponse) return shopDemandResponse;
    const shopDirectoryResponse = await handlePublicShopDirectoryRoute(request, env);
    if (shopDirectoryResponse) return shopDirectoryResponse;
    const creatorInquiryResponse = await handleCreatorInquiryRoutes(request, env);
    if (creatorInquiryResponse) return creatorInquiryResponse;
    // 2026-09-06 大隆さん決定（Seller獲得マスター指示書 §49）: 営業メールの配信停止（ワンクリック）。
    const sellerOutreachResponse = await handleSellerOutreachRoutes(request, env);
    if (sellerOutreachResponse) return sellerOutreachResponse;
    // 2026-09-06 大隆さん指摘: 検索窓の候補を、辞書だけでなく実際の在庫と教師データからも出す。
    const searchSuggestResponse = await handleSearchSuggestRoute(request, env);
    if (searchSuggestResponse) return searchSuggestResponse;
    if (request.method === 'POST' && url.pathname === '/webhook') return handleWebhook(request, env, ctx);
    if (request.method === 'POST' && url.pathname === '/api/knowledge') return handleKnowledgeApi(request, env, ctx);
    if (request.method === 'POST' && url.pathname === '/api/related-recommendations') return handleRelatedRecommendationsApi(request, env);
    if (request.method === 'POST' && url.pathname === '/api/ai-chat') return handleAiChatApi(request, env, ctx);
    // 2026-09-06 大隆さん指示: 写真・投稿URLも「Gemini が特定 → これですか？ → YES で検索」の順に。
    if (request.method === 'POST' && url.pathname === '/api/identify') return handleIdentifyApi(request, env, ctx);
    // 参考画像だけをあとから取りに来る読み取り専用の口。返すのは公開されている
    // モールの商品画像と名前だけで、鍵は候補のハッシュ（利用者の情報は含まない）。
    if (request.method === 'GET' && url.pathname === '/api/identify/previews') {
      const key = url.searchParams.get('key') || '';
      if (!isIdentifyPreviewKey(key)) return Response.json({ ok: false, error: 'IDENTIFY_PREVIEW_KEY_INVALID' }, { status: 400, headers: { 'cache-control': 'no-store' } });
      const previews = await readIdentifyPreviews(env, key);
      return Response.json({ ok: true, ...previews }, { headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });
    }
    if (request.method === 'POST' && url.pathname === '/api/price-comparison') return handlePriceComparisonApi(request, env);
    if (request.method === 'POST' && url.pathname === '/api/rankings') return handleRankingApi(request, env);
    if (request.method === 'POST' && url.pathname === '/api/hoshilu-rankings') return handleHoshiluRankingApi(request, env);
    if (request.method === 'GET' && url.pathname === '/api/ranking-capabilities') return Response.json({ ok: true, marketplaces: MARKETPLACE_RANKING_CAPABILITIES }, { headers: { 'cache-control': 'public, max-age=3600' } });
    if (request.method === 'GET' && url.pathname === '/api/buzz/shelf') {
      // HOSHILU BUZZ棚(Phase 1)。順位根拠はモール公式ランキングAPIのみ。
      // 上流はmarketplace_ranking_cache(D1・5分)で保護し、レスポンスも5分キャッシュ。
      try {
        // 2026-10-05: 予熱済みの結果全体を 1 回読むだけにする（無い時だけ従来どおり組み上げる）。
        const result = await cachedBuzzShelfResult(env, fetch);
        // v3.1 §11-14/§17/§30: 商品の発見と購入先の解決を分離する。各ジャンル棚へ
        // 「◯◯で探す」検索フォールバック(署名付き/goリンク=モールクリック計測§33)
        // を付与。検索語は検証済み小ジャンル名。「見る」(直接商品URL)とは表示を
        // 混同しない(§14はラベル生成側で「◯◯で探す」固定)。
        const buzzLinkContext = {
          env, origin: url.origin, sessionHash: 'BUZZ_SHELF', seed: 'buzz-shelf',
          asin: '', category: 'BUZZ_SHELF', trafficClass: undefined, sort: undefined
        };
        for (const shelf of result.shelves) {
          if (!shelf.search_keyword) continue;
          // 署名Secret未設定等でリンクを作れなくても、棚表示自体は止めない。
          shelf.search_links = await signedMarketplaceSearchLinks(shelf.search_keyword, buzzLinkContext).catch(() => []);
        }
        return Response.json({ ok: true, result }, { headers: { 'cache-control': 'public, max-age=300', 'x-content-type-options': 'nosniff' } });
      } catch (error) {
        return Response.json({ ok: false, error: String(error?.message || 'BUZZ_SHELF_FAILED').slice(0, 80) }, { status: 502, headers: { 'cache-control': 'no-store' } });
      }
    }
    if (request.method === 'GET' && url.pathname === '/api/config') return handlePublicConfig(env);
    // 2026-09-20 GPT 指示書 §P0「URL 貼り付け→ホシっとく」: 13 モールの商品ページ URL だけを 1 回取りに行き、
    // JSON-LD / OG から商品名・画像・価格（JPY のみ）を読んで「この商品ですか？」カードにする。推測はしない。
    if (request.method === 'POST' && url.pathname === '/api/product-url/identify') {
      let payload = {};
      try { payload = await request.json(); } catch { payload = {}; }
      const result = await identifyProductUrl(env, payload?.url);
      return Response.json({ ok: result.ok, ...(result.ok ? { product: result.product } : { error: result.reason }) }, { status: result.ok ? 200 : 422, headers: { 'cache-control': 'no-store' } });
    }
    if (request.method === 'GET' && url.pathname === '/api/refinement-chips') {
      // Condition search moved into the search panel (2026-08-07 request):
      // the panel is now shown BEFORE a search runs, so its chips can no
      // longer ride along on the search response. Keep this small,
      // language-specific response uncached so a newly deployed condition set
      // is available immediately instead of leaving some clients on the old
      // colors/sizes for up to an hour.
      return new Response(JSON.stringify({ ok: true, groups: refinementChipsForQuery('', url.searchParams.get('language') || 'JA') }), {
        headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }
      });
    }
    if (request.method === 'GET' && url.pathname === '/health') return handleHealth(env);
    if (request.method === 'GET' && url.pathname === '/go') return handleRedirect(request, env, ctx);
    // 2026-11-08 値下がりカードの「もっと下がったらLINEで知らせる」→ LINE を「見張る：番号」入力済みで開く
    // 2026-12-05: Amazon 紹介（Threads）の短い検索リンク。/s/<ASCII id> → /?q=<言葉>（src/amazon-picks-threads.mjs）
    if (request.method === 'GET' && url.pathname.startsWith('/s/')) return shortSearchRedirect(request.url);
    // 2026-12-17: 商品紹介リール（Threads）の短い商品リンク。/p/<ASCII id> → /product?key=…（src/product-reels.mjs）
    if (request.method === 'GET' && url.pathname.startsWith('/p/')) return productShortRedirect(request.url);
    // 2026-12-06: Amazon 紹介のページ /picks/<YYYYMMDD>・/picks/latest（Instagram のプロフィールのリンク先。src/amazon-picks-page.mjs）。
    // 購入先は /go の署名トークン（so=AMAZON_PICKS で outbound_commerce_events.source_marketplace に残り、他の送客と分けて数える）。
    const amazonPicksResponse = await handleAmazonPicksRoutes(request, env, {
      headers: DOCUMENT_SECURITY_HEADERS,
      sign: async ({ d, a, m }) => {
        const seed = crypto.randomUUID();
        const token = await createTrackToken({
          u: await hashUser(`amazon_picks:${seed}`), r: seed, a, d, exp: Math.floor(Date.now() / 1000) + 86400 * 7,
          j: `${seed}:picks:${a || 'search'}`, c: 'PWA', m, so: 'AMAZON_PICKS'
        }, env.LINK_SIGNING_SECRET);
        return `${url.origin}/go?token=${encodeURIComponent(token)}`;
      }
    });
    if (amazonPicksResponse) return amazonPicksResponse;
    if (request.method === 'GET' && url.pathname === '/line/watch') return handleLineWatchStart(request, env, { isCrawler: isCrawlerUserAgent });
    // 2026-11-22: LINE の手前の小さなページから LINE へ進んだ回数（line_watch_line_opened）を数えて LINE を開く
    if (request.method === 'GET' && url.pathname === '/line/watch/open') return handleLineWatchOpen(request, env, { isCrawler: isCrawlerUserAgent });
    // 2026-11-30 Cowork 指示（大隆さん「うん、そうして」）: LIFF で送信なしに見張りを始める（LINE_LIFF_WATCH_ID が無ければ oaMessage に戻す）
    if (request.method === 'GET' && url.pathname === '/line/liff-watch') return handleLiffWatchPage(request, env, { isCrawler: isCrawlerUserAgent });
    if (request.method === 'POST' && url.pathname === '/line/liff-watch/start') return handleLiffWatchStart(request, env);
    if (request.method === 'GET' && url.pathname === '/product' && url.searchParams.get('from') === 'line_watch'
      && !isCrawlerUserAgent(request.headers.get('user-agent'))) ctx.waitUntil(recordLineWatchReturned(env).catch(() => false));
    // 2026-10-14 大隆さん指示「オウンドメディア作って」: ホシルの買い物ノート（/media・/media/price-drops）。
    const ownedMediaResponse = await handleOwnedMediaRoutes(request, env, { headers: DOCUMENT_SECURITY_HEADERS });
    if (ownedMediaResponse) return ownedMediaResponse;
    // 2026-10-19 大隆さん OK: トップの「今日の値下がり」3 つ（値下がりページと同じ記録・並び）
    const topDropsResponse = await handleTopDropsApi(request, env);
    if (topDropsResponse) return topDropsResponse;
    if (request.method === 'GET' || request.method === 'HEAD') {
      const seoPage = renderSeoPage(url.pathname, env);
      if (seoPage) return new Response(request.method === 'HEAD' ? null : seoPage, {
        headers: {
          'content-type': 'text/html; charset=utf-8',
          'cache-control': 'public, max-age=300',
          ...DOCUMENT_SECURITY_HEADERS
        }
      });
    }
    if (url.pathname.startsWith('/api/')) return Response.json({ ok: false, error: 'NOT_FOUND' }, {
      status: 404,
      headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }
    });
    if (env.ASSETS) {
      const asset=await env.ASSETS.fetch(request);
      // 2026-10-03 自社の販促素材 §0: AI販促担当の販売中（SELLER_PROMO_PLANS_ENABLED=true）だけ、LP・特商法・規約を 3 段の料金にする。
      const promoPage=request.method==='GET'&&['/for-sellers','/legal','/terms'].includes(url.pathname)&&asset.ok&&promoPlansEnabled(env);
      if(request.method==='GET'&&['/terms','/for-sellers','/for-creators','/legal'].includes(url.pathname)&&asset.ok&&(recruitmentVerified(env)||promoPage)) {
        let html=await asset.text();
        if(recruitmentVerified(env)) html=html.replaceAll(TRIAL_PENDING_COPY,TRIAL_COPY).replace('<span data-seller-enrollment-pending>現在、この条件での体験開始は準備中です。</span>','');
        if(promoPage) html=applyPromoPlansToPublicPage(url.pathname,html);
        const headers=new Headers(asset.headers);headers.delete('content-length');headers.delete('etag');headers.set('cache-control','no-store');
        return new Response(html,{status:asset.status,headers});
      }
      return asset;
    }
    return new Response('not found', { status: 404, headers: DOCUMENT_SECURITY_HEADERS });
  },
  async scheduled(controller, env, ctx) {
    env = withYahooRequestGate(env);
    const scheduledAt = new Date(controller.scheduledTime);
    // Deep canary uses its own offset trigger so its provider requests never
    // compete with the existing scheduled jobs for Worker outbound sockets.
    if (controller.cron === '7,22,37,52 * * * *') {
      ctx.waitUntil(runReliabilityControlledCron(
        env,
        'cloudflare_deep',
        () => runDeepCanaryCycle(env, scheduledAt)
      ));
      // 検索品質カナリア: 1日1回(07:22 JST)、代表クエリを本番経路で実行し
      // QA記録だけ残す。失敗しても他のジョブを止めない。
      ctx.waitUntil(runPrioritySearchQaCanary(env, scheduledAt,
        (qaRequest) => handleKnowledgeApi(qaRequest, env, ctx, { internalQa: true }))
        .catch(() => console.error('PRIORITY_SEARCH_QA_FAILED')));
      if (searchQaCanaryDue(scheduledAt)) {
        ctx.waitUntil(runSearchQaCanary(env, scheduledAt,
          (qaRequest) => handleKnowledgeApi(qaRequest, env, ctx, { internalQa: true }))
          .catch((error) => { console.error('SEARCH_QA_CANARY_FAILED', { code: String(error?.message || error).slice(0, 80) }); }));
      }
      // 2026-09-20 ホシルバズ: 15 分ごとに棚の D1 キャッシュ（20 分）を温める（楽天 1 req/sec を守って順に取得）。
      ctx.waitUntil(warmBuzzShelves(env, fetch, scheduledAt.getTime()));
      ctx.waitUntil(purgeGoogleMallSearchLog(env, scheduledAt));
      return;
    }
    // Publishing gets its own five-minute trigger. Instagram container polling
    // and X video upload therefore cannot exhaust the regular fanout's shared
    // outbound-request budget, and transient retries do not wait 15 minutes.
    if (controller.cron === '2,7,12,17,22,27,32,37,42,47,52,57 * * * *') {
      ctx.waitUntil(runSocialAutopilotCycle(env, scheduledAt));
      return;
    }
    // One trigger alternates two isolated invocation types. Minutes 5/20/35/50
    // scan INSIGHT; minutes 1/16/31/46 deliver notifications. They never share
    // a Worker invocation, but one composite expression preserves account-level
    // Cron Trigger headroom on both Free and Paid plans.
    if (controller.cron === '1,5,16,20,31,35,46,50 * * * *') {
      if ([5, 20, 35, 50].includes(scheduledAt.getUTCMinutes())) {
        ctx.waitUntil(runInsightScan(env, scheduledAt.toISOString()));
        // 探し中需要の再判定（15 分ごと・最大 15 件）。商品が増えていれば本人に通知する。
        ctx.waitUntil(runShopDemandRematch(env, scheduledAt.toISOString()).catch(() => console.error('SHOP_DEMAND_REMATCH_FAILED')));
      } else {
        // Keep WEB and LINE/email sequential. On conservative Free defaults
        // their combined worst case remains below both invocation limits.
        ctx.waitUntil((async () => {
          const web = await deliverDueWebNotifications(env, scheduledAt);
          const member = await deliverDueMemberNotifications(env, scheduledAt);
          return { web, member };
        })());
      }
      return;
    }
    ctx.waitUntil(runReliabilityControlledCron(
      env,
      'cloudflare_regular',
      async () => {
        // If the isolated deep cron is delayed, retry only stale free
        // marketplace canaries before the regular fanout. Paid AI probes are
        // never authorized by this catch-up path.
        try {
          await runMarketplaceCanaryCatchup(env, scheduledAt);
        } catch {
          // A diagnostic retry must never suppress the established production
          // jobs. Keep the log privacy-safe: no provider response or request data.
          console.error('MARKETPLACE_CANARY_CATCHUP_FAILED');
        }
        return Promise.allSettled([
        runAutoRenewReconciliation(env),
        // Runway is isolated from publishing: a successful generation is persisted
        // to R2 and stops at REVIEW_REQUIRED. It never bypasses the existing APPROVED
        // publication gate, and a failure cannot block either Instagram or X.
        runRunwayGenerationCycle(env, scheduledAt),
        // Delivery runs one and three minutes later in isolated invocations.
        queueBuzzThemeNotifications(env, scheduledAt),
        // 2026-09-25: 「いつものホシル」がもうすぐなくなる頃に、1周期1回だけ知らせる（JST 9〜20時）。
        queueUsualDueNotifications(env, scheduledAt),
        // 2026-09-27: 1日1回（JST 4時台）、新しい・更新したページを IndexNow（Bing ほか）へ知らせる。
        runIndexNowSubmission(env, scheduledAt),
        runMarketplaceContentCycle(env, scheduledAt),
        runSpApiScheduledSync(env, scheduledAt),
        purgeAdminAuthRecords(env, scheduledAt),
        purgeSellerAuthRecords(env, scheduledAt),
        refreshMarketplaceKpiSummary(env),
        // refreshAnonymousBenchmark()はkpi_summaryを読む前に自分でrefreshKpiSummary()
        // を呼ぶ(gas/BenchmarkEngine.gs同様、KPI集計→ベンチマーク算出の順で依存する)。
        // ここで別途refreshKpiSummary(env)を並列実行すると、同じkpi_summaryテーブルへの
        // DELETE+INSERTが競合しPRIMARY KEY衝突を起こすため呼ばない。
        refreshAnonymousBenchmark(env),
        // APIで確認できた価格だけを購入希望額と比較する。AI推定価格は使わない。
        runTargetPriceScan(env, scheduledAt.toISOString()),
        // 希望価格ウォッチの巡回結果（見つかったか・いくらだったか）は90日で消す。
        purgeTargetPriceObservations(env, scheduledAt),
        // 2026-09-20 指示書 §P0/§6: 90 日無反応の探し中は「まだ探し続けますか？」→ 14 日後に「あとで見る」へ（行は消さない）。
        runWishIdleStop(env, scheduledAt),
        purgeExpiredMarketplacePrices(env, scheduledAt),
        // 2026-09-06 大隆さん決定: セラー営業メール。平日09-18時JSTに1サイクル最大3通・
        // 1日最大10通、1アドレス1回だけ。未設定なら何もしない。失敗しても他ジョブを止めない。
        runSellerOutreachCycle(env, scheduledAt),
        // 2026-10-03 AI販促担当: 店ごとの曜日・時刻（既定 月曜 06:00 JST）に週次ジョブ。SELLER_PROMO_ENABLED=false なら何もしない。
        runSellerPromoCycle(env, scheduledAt),
        // 2026-11-08 値下がりの LINE 見張り: 毎日 19:00 JST に 1 回、記録で下がった物だけ知らせる（月の通数上限つき）
        runLinePriceWatchCycle(env, scheduledAt).catch(() => console.error('LINE_WATCH_CYCLE_FAILED')),
        // 「これですか？」確認カードのキャッシュ（7日）を掃除する。
        purgeExpiredIdentifyCache(env, scheduledAt),
        // 「これですか？」の所要時間ログは14日で消す。
        purgeIdentifyLatencyLog(env, scheduledAt),
        // 検索（/api/knowledge）の段階別所要時間ログは14日で消す。
        purgeKnowledgeLatencyLog(env, scheduledAt),
        // HOSHILU BUZZ「急上昇」用の公式ランキング順位スナップショット。
        // 6時間ごとに1回だけ実記録し、migration 0057 未適用なら静かにスキップ。
        recordBuzzSnapshots(env, fetch, scheduledAt.getTime())
        ]);
      }
    ));
  }
};
import { runAutoRenewReconciliation } from './seller-pilot-autorenew.mjs';
import { handleSellerPromoRoutes } from './seller-promo-routes.mjs';
import { applyPromoPlansToPublicPage } from './seller-promo-public-pages.mjs';
import { promoPlansEnabled } from './seller-promo-store.mjs';
import { shortSearchRedirect } from './amazon-picks-threads.mjs';
import { handleAmazonPicksRoutes } from './amazon-picks-page.mjs';
import { runSellerPromoCycle } from './seller-promo-scheduler.mjs';
