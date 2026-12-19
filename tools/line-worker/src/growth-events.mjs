const EVENTS = new Set([
  'landing_view',
  // セラー獲得LPの上流KPI。問い合わせ完了はブラウザ値を信用せず、
  // seller_business_inquiries をサーバ側の正本として別集計する。
  'seller_landing_view',
  'seller_cta_clicked',
  // 2026-10-10 大隆さん決定（Claude 担当: Seller LP から問い合わせまでの離脱改善）: CTA の先が見えていなかった。
  // フォームの段階（入力開始→送信を押した→失敗の理由→受付できた）を数える。入力内容・URL・連絡先は送らない。
  // 受付できた件数はブラウザ値を信用せず、引き続き seller_business_inquiries だけを正本にする（受付イベントは作らない）。
  'seller_form_started',
  'seller_form_submit_attempt',
  'seller_form_failed',
  'target_price_watch_started',
  'target_price_watch_save_clicked',
  'target_price_notification_registration_started',
  'target_price_auth_completed',
  'target_price_watch_save_failed_auth',
  'target_price_watch_save_failed_validation',
  'target_price_watch_save_failed_limit',
  'target_price_watch_save_failed_rate_limited',
  'target_price_watch_save_failed_server',
  'target_price_watch_save_failed_rejected',
  'target_price_watch_save_failed_network',
  // 2026-09-19 大隆さん決定「トップの主役は値下がり待ち」: 第一画面の入力→検索実行を数える（検索文は送らない）
  'hero_price_watch_submitted',
  'notification_opened',
  // 2026-09-04 Experience Layer: 使用感の閲覧・投稿（Worker が記録。/api/events からは受けない想定だが許可リストに置く）
  'experience_viewed',
  'experience_posted',
  // 2026-09-04 ショップページ: 閲覧・フォロー・クーポン遷移（Worker が記録）
  'shop_viewed',
  // 2026-09-21: shop_viewed は HTML 配信時にサーバーが記録するため visitor_id/session_id が空で、
  // 人の閲覧とクローラを構造的に区別できない。ブラウザが実際に描画した閲覧だけをこの別イベントで
  // 数え、KPI が「計測できた閲覧」と「計測不能」を分けられるようにする（shop_viewed は据え置き）。
  'shop_view_confirmed',
  'shop_followed',
  'shop_unfollowed',
  'coupon_clicked',
  // 2026-09-17 SHOP強化 P0 §17: 横断検索・探し中需要・後日マッチ（Worker が記録。検索文は入れない）
  'shop_search_completed',
  'shop_demand_saved',
  'shop_demand_matched',
  // 検索開始前にブラウザの入力検証で止まる場合もあるため、押した瞬間
  // (search_attempted)と検証で止められた瞬間(search_blocked)を分けて記録する。
  // 検索文そのものは保存しない。
  // 2026-10-19 大隆さん OK（入口の改善案 3）: 例を押して始めた検索と、トップの値下がりから商品を開いた回数（中身は送らない）
  'search_example_clicked',
  'top_drop_clicked',
  // 2026-12-18 トップの「Instagramで紹介中」の棚: 見えた・押した（content=home_reel_shelf.<日付>.<商品キー>）
  'home_reel_shelf_view',
  'home_reel_shelf_click',
  // 2026-12-19 棚の画像を押して、その場でリールを再生した
  'home_reel_shelf_play',
  'search_attempted',
  'search_blocked',
  'search_started',
  // 2026-09-11 #261: 着地後の自動検索がトークン待ちのまま始まらなかった訪問。
  'search_inbound_pending',
  // 同上。画面が非表示（事前読み込み）または自動化ブラウザだった着地。
  'search_inbound_pending_hidden',
  // Privacy-safe input mix: each accepted execution emits exactly one fixed
  // enum event. Raw query text, social URLs and image data are not accepted.
  'search_input_text',
  'search_input_screenshot',
  'search_input_camera',
  'search_input_social_url',
  'search_input_text_screenshot',
  'search_input_text_camera',
  'search_input_text_social_url',
  'search_input_screenshot_social_url',
  'search_input_camera_social_url',
  'search_input_text_screenshot_social_url',
  'search_input_text_camera_social_url',
  'search_completed_text',
  'search_completed_screenshot',
  'search_completed_camera',
  'search_completed_social_url',
  'search_completed_text_screenshot',
  'search_completed_text_camera',
  'search_completed_text_social_url',
  'search_completed_screenshot_social_url',
  'search_completed_camera_social_url',
  'search_completed_text_screenshot_social_url',
  'search_completed_text_camera_social_url',
  'search_outbound_text',
  'search_outbound_screenshot',
  'search_outbound_camera',
  'search_outbound_social_url',
  'search_outbound_text_screenshot',
  'search_outbound_text_camera',
  'search_outbound_text_social_url',
  'search_outbound_screenshot_social_url',
  'search_outbound_camera_social_url',
  'search_outbound_text_screenshot_social_url',
  'search_outbound_text_camera_social_url',
  'search_completed',
  'search_failed',
  'search_dead_end',
  'search_degraded',
  'ai_result_clicked',
  'ranking_result_clicked',
  'price_comparison_opened',
  // 2026-10-02 指示書「今ほしい人が買うためのサービス」§12: 商品詳細の閲覧。購入先クリックは marketplace_click(content=product_detail)。
  'product_detail_view',
  'returning_visit',
  // Anonymous registration funnel stages. The final conversion remains the
  // server-owned member_registered event below; these fixed browser events
  // only show where prospective members leave the flow.
  'registration_nudge_shown',
  'registration_nudge_clicked',
  'registration_login_viewed',
  'registration_line_started',
  'registration_email_code_requested',
  'wish_saved',
  // 2026-09-15 指示書 §21/§27: AI の「これですか？」に対する はい／違う。
  // 候補名・検索文は送らない（固定2値の回数だけ）。「違う率」の分母は result_confirmed + result_rejected。
  'result_confirmed',
  'result_rejected',
  'continuous_search_saved',
  // 2026-09-03 §17: モール別のクリック率を出すには「出た回数」が要る。
  // 検索結果に導線が出たモールを、実行1回につき1モール1件だけ記録する。
  // 検索文・商品名・URLは送らない(モール名の列挙のみ)。
  'marketplace_shown',
  // 2026-11-14 P0: distinguish a directly linked product offer from hidden
  // comparison-panel links, generic mall searches, or no purchase destination.
  // Four fixed enums only; never send product text, price, search query or URL.
  'search_result_direct_offer_rendered',
  'search_result_direct_offer_collapsed',
  'search_result_marketplace_search_only',
  'search_result_no_destination',
  'marketplace_click',
  'marketplace_fallback_click',
  'share_started',
  'seo_article_view',
  // 2026-10-14: 記事・買い物ノートにどこから来たか（参照元のホスト名から分類した固定値だけ。URL のパス・クエリは送らない）。
  'seo_article_landing',
  'seo_search_transition',
  'seo_feature_transition',
  'seo_hub_view',
  'seo_hub_search_transition',
  'seo_comparison_view',
  'seo_evidence_view',
  'seo_review_guide_view',
  'seo_identity_guide_view',
  // Registration and inquiry conversions are server-owned events. They must
  // never be accepted from the anonymous browser endpoint because doing so
  // would let anyone inflate business KPIs.
]);
const LOCALES = new Set(['JA', 'EN', 'ZH', 'KO']);
const SEARCH_INPUT_SUFFIXES = new Set([
  'text', 'screenshot', 'camera', 'social_url', 'text_screenshot', 'text_camera',
  'text_social_url', 'screenshot_social_url', 'camera_social_url',
  'text_screenshot_social_url', 'text_camera_social_url'
]);
const SEARCH_PROVIDER_DEGRADATION_COMPONENTS = new Set([
  'ai_chat_primary', 'ai_chat_all',
  'query_structurer_primary', 'query_structurer_all',
  'search_input_analysis', 'visual_web_detection'
]);
const SEARCH_PROVIDER_DEGRADATION_CODES = new Set([
  'AI_PROVIDER_TIMEOUT', 'AI_PROVIDER_RATE_LIMITED', 'AI_PROVIDER_UPSTREAM_5XX',
  'AI_PROVIDER_REQUEST_REJECTED', 'AI_PROVIDER_AUTH_FAILED',
  'AI_PROVIDER_INVALID_JSON', 'AI_PROVIDER_OUTPUT_LIMIT',
  'AI_PROVIDER_NETWORK_FAILED', 'AI_PROVIDER_FAILED', 'AI_PROVIDER_NOT_CONFIGURED',
  'AI_PROVIDERS_NOT_CONFIGURED', 'AI_ALL_PROVIDERS_FAILED',
  'SEARCH_INPUT_ANALYSIS_FAILED', 'SEARCH_INPUT_ANALYSIS_NOT_CONFIGURED',
  'SEARCH_INPUT_ANALYSIS_EMPTY', 'SEARCH_INPUT_ANALYSIS_NO_PUBLIC_EVIDENCE',
  'GOOGLE_VISUAL_WEB_DETECTION_FAILED',
  'GOOGLE_VISUAL_WEB_DETECTION_MONTHLY_LIMIT_REACHED',
  'GOOGLE_VISUAL_WEB_DETECTION_BUDGET_GUARD_UNAVAILABLE'
]);
const CLIENT_SEARCH_FAILURE_CODE_PATTERN = /^(?:AI|CONSENT|KNOWLEDGE|ORIGIN|REQUEST|SEARCH|TURNSTILE)_[A-Z0-9_]{2,72}$/u;
const MARKETPLACES = new Set([
  '', 'AMAZON_JP', 'RAKUTEN_JP', 'YAHOO_JP', 'QOO10_JP', 'SHEIN_JP',
  'ZOZOTOWN_JP', 'SHOPLIST_JP', 'MUSINSA_JP', 'BUYMA_JP', 'SNKRDUNK_JP',
  // v4.2 項目14で追加された5モール。SHOPLIST_JP/MUSINSA_JPは新規の検索導線
  // からは外れたが、既存クリックイベントの後方互換のためこのSetには残す。
  'LOFT_JP', 'HANDS_JP', 'MATSUKIYO_JP', 'COSME_JP', 'ABCMART_JP'
]);

function clean(value, length = 80) {
  return String(value || '').trim().replace(/[^\p{L}\p{N}_.-]/gu, '').slice(0, length);
}

// 2026-09-04 Creator 別計測URL: creator_id / campaign_id / creative_id。
// 値の文法は campaign-attribution.mjs の SAFE_ID と同じ（英数字で始まり、英数字・_・- のみ、64文字まで）。
export function creatorSafeId(value) {
  const normalized = String(value || '').trim().toLowerCase();
  return /^[a-z0-9][a-z0-9_-]{0,63}$/.test(normalized) ? normalized : '';
}

function anonymousId(value) {
  const normalized = String(value || '').trim().toLowerCase();
  return /^[a-f0-9-]{20,64}$/.test(normalized) ? normalized : '';
}

function clientSearchFailureCode(value) {
  const code = String(value || '').trim().toUpperCase();
  return CLIENT_SEARCH_FAILURE_CODE_PATTERN.test(code) ? code : 'SEARCH_CLIENT_FAILURE';
}

function searchInputStage(eventType) {
  const match = String(eventType || '').match(/^search_(input|completed|outbound)_(.+)$/u);
  if (!match || !SEARCH_INPUT_SUFFIXES.has(match[2])) return null;
  return { stage: match[1], suffix: match[2] };
}

async function searchExecutionEventId(event) {
  const stage = searchInputStage(event.event_type);
  if (!stage) return crypto.randomUUID();
  const bytes = new TextEncoder().encode(`hoshilu-growth-search:${event.session_id}:${event.execution_id}`);
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  const executionKey = `search_${Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join('')}`;
  return `${executionKey}:${stage.stage}`;
}

// 2026-09-11 実測: 7日間で seo_article_view 147件・訪問者146人、記事ごとに同じ日に
// 6〜11件ずつまとまって入り、その後の検索開始は1人だけ。JSを実行する検索エンジンや
// SNSのリンク先取得（クローラ）が「読者」として数えられていた。UAが既知のクローラなら
// KPI から外れる既存の枠（traffic_class='QA'）に入れる。人のブラウザ名（LINEアプリ内
// ブラウザ等）はここに含めない。UAは保存しない。
const CRAWLER_USER_AGENT_PATTERN = /(?:googlebot|google-inspectiontool|adsbot-google|mediapartners-google|bingbot|bingpreview|yandex(?:bot|images)|duckduckbot|baiduspider|applebot|petalbot|ahrefsbot|semrushbot|mj12bot|dotbot|gptbot|oai-searchbot|claudebot|anthropic-ai|perplexitybot|bytespider|ccbot|amazonbot|facebookexternalhit|facebookcatalog|meta-externalagent|twitterbot|linkedinbot|slackbot|discordbot|telegrambot|whatsapp\/|pinterestbot|headlesschrome|lighthouse|chrome-lighthouse|gtmetrix|pingdom|uptimerobot|\bbot\b|crawler|spider)/iu;
export function isCrawlerUserAgent(value) {
  const ua = String(value || '').slice(0, 512);
  // Our own screenshot browsers deliberately identify themselves. Exclude
  // their future events from acquisition KPIs without retaining the UA or
  // rewriting historical visits. Ordinary Safari/in-app browsers stay intact.
  return ua ? CRAWLER_USER_AGENT_PATTERN.test(ua) || /\bHOSHILU-(?:SocialScreens\/[0-9.]+|auto-reel\b)/iu.test(ua) : false;
}

// 2026-09-22: shop_viewed が 9/19〜9/21 で 2,859 → 4,264 → 5,242 件に増え続けた。
// 中身はほぼ全部 1ショップ（find-fun）で、同じ期間にブラウザが実際に描画した
// shop_view_confirmed は 5 件しかない。つまり人の閲覧ではない。
// isCrawlerUserAgent は「名乗っているクローラ」しか弾けず、User-Agent を送らない相手や
// curl / python-requests のような相手はすり抜けていた（空文字は false を返す）。
// ページとして読んだ形跡（ブラウザらしい UA と text/html を求める Accept）が無い要求は
// 人の閲覧として数えない。数えられない分を実数に混ぜないための線引きで、
// 0 件と「計測不能」を混同しないために shop_view_confirmed は別に残す。
export function isHumanPageRequest(request) {
  const ua = String(request?.headers?.get?.('user-agent') || '').slice(0, 512);
  if (!ua) return false;
  if (isCrawlerUserAgent(ua)) return false;
  if (!/mozilla\//iu.test(ua)) return false;
  const accept = String(request?.headers?.get?.('accept') || '').slice(0, 512).toLowerCase();
  return accept.includes('text/html');
}

export function classifyGrowthTraffic(event = {}) {
  const source = clean(event.source).toLowerCase();
  const medium = clean(event.medium).toLowerCase();
  const campaign = clean(event.campaign).toLowerCase();
  const content = clean(event.content).toLowerCase();
  // 2026-09-03: campaign.includes('test') は有料広告のキャンペーン名
  // paid_test_202609 を QA と誤判定し、広告からの訪問を全件、集計から落として
  // いた(配信開始前に発見)。QAの実体は source(worker/codex/qa_*)と medium=qa で
  // 判別できており、campaign 側は補助でしかない。誤爆を避けるため先頭一致に絞る。
  // これで paid_test_202609 や latest_* のような正規の名前を落とさなくなる。
  const qaSignal = source.startsWith('codex')
    || source.startsWith('test')
    || source.startsWith('qa')
    || medium === 'qa'
    || campaign.includes('acceptance')
    || campaign.startsWith('test');
  if (qaSignal) return 'QA';
  // 2026-09-04 Creator 別計測URL で着地した訪問は、UTM が無くても流入元あり。
  if (creatorSafeId(event.creator_id)) return 'ATTRIBUTED';
  // 2026-12-18: 棚のイベントの content（home_reel_shelf.…）は置き場所の印で、流入元ではない
  const contentSignal = content && !content.startsWith('home_reel_shelf');
  return source || medium || campaign || contentSignal ? 'ATTRIBUTED' : 'UNATTRIBUTED';
}

export function normalizeGrowthEvent(input = {}) {
  const eventType = String(input.event_type || '').trim().toLowerCase();
  if (!EVENTS.has(eventType)) throw new Error('GROWTH_EVENT_INVALID');
  const locale = String(input.locale || 'JA').trim().toUpperCase();
  const marketplace = String(input.marketplace || '').trim().toUpperCase();
  const event = {
    event_type: eventType,
    locale: LOCALES.has(locale) ? locale : 'JA',
    source: clean(input.source),
    medium: clean(input.medium),
    campaign: clean(input.campaign),
    content: clean(input.content),
    marketplace: MARKETPLACES.has(marketplace) ? marketplace : '',
    visitor_id: anonymousId(input.visitor_id),
    session_id: anonymousId(input.session_id),
    creator_id: creatorSafeId(input.creator_id),
    campaign_id: creatorSafeId(input.campaign_id),
    creative_id: creatorSafeId(input.creative_id)
  };
  if (eventType === 'search_degraded') {
    event.failure_code = clientSearchFailureCode(input.failure_code);
    event.request_id = anonymousId(input.request_id);
    // Fixed two-value dimension: was the search started by the SNS landing
    // auto-run or by the visitor pressing Search. Anything else is 'manual'.
    event.trigger = input.trigger === 'autorun' ? 'autorun' : 'manual';
  }
  if (searchInputStage(eventType)) {
    event.execution_id = anonymousId(input.execution_id);
    if (!event.execution_id || !event.session_id) throw new Error('GROWTH_EVENT_CORRELATION_INVALID');
  }
  return event;
}

// Internal-only operational telemetry. This event type is intentionally not
// in the public EVENTS allowlist, so /api/events cannot forge it. It stores
// only a server request ID and a bounded error code, never the search text.
export async function recordSearchOperationalFailure(env, {
  requestId = '', code = '', component = 'knowledge'
} = {}) {
  if (!env?.PRODUCT_DB) return false;
  const safeComponent = component === 'ai_chat' ? 'ai_chat' : 'knowledge';
  const safeCode = /^[A-Z][A-Z0-9_]{2,79}$/u.test(String(code || ''))
    ? String(code) : (safeComponent === 'ai_chat' ? 'AI_CHAT_INTERNAL_ERROR' : 'KNOWLEDGE_INTERNAL_ERROR');
  const values = [
    crypto.randomUUID(), 'search_backend_failed', 'JA', 'worker', safeComponent,
    safeCode, clean(requestId), '', new Date().toISOString(), 'UNATTRIBUTED', '', ''
  ];
  try {
    await env.PRODUCT_DB.prepare(
      `INSERT INTO growth_events
      (event_id,event_type,locale,source,medium,campaign,content,marketplace,occurred_at,traffic_class,visitor_id,session_id)
      VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12)`
    ).bind(...values).run();
  } catch (error) {
    const message = String(error?.message || error);
    if (!/(?:no column named|has no column named|no such column).*(?:visitor_id|session_id)/i.test(message)) throw error;
    await env.PRODUCT_DB.prepare(
      `INSERT INTO growth_events
      (event_id,event_type,locale,source,medium,campaign,content,marketplace,occurred_at,traffic_class)
      VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9,?10)`
    ).bind(...values.slice(0, 10)).run();
  }
  return true;
}

// Server-owned conversion: only an authenticated member-wish state change may
// call this helper. Every dimension is fixed and no member ID, saved query,
// URL, image, visitor ID or session ID is stored.
export async function recordContinuousSearchEnabled(env, { locale = 'JA', deduplicationKey = '' } = {}) {
  if (!env?.PRODUCT_DB || !deduplicationKey) return false;
  const safeLocale = LOCALES.has(String(locale || '').toUpperCase())
    ? String(locale).toUpperCase() : 'JA';
  const digest = new Uint8Array(await crypto.subtle.digest(
    'SHA-256', new TextEncoder().encode(`hoshilu-continuous-search:${deduplicationKey}`)
  ));
  const eventId = `continuous_search_enabled:${Array.from(
    digest, byte => byte.toString(16).padStart(2, '0')
  ).join('')}`;
  await env.PRODUCT_DB.prepare(
    `INSERT OR IGNORE INTO growth_events
    (event_id,event_type,locale,source,medium,campaign,content,marketplace,occurred_at,traffic_class)
    VALUES(?1,'continuous_search_enabled',?2,'worker','member_wish','authenticated_enable','','',?3,'UNATTRIBUTED')`
  ).bind(eventId, safeLocale, new Date().toISOString()).run();
  return true;
}

// Internal-only provider telemetry. Like search_backend_failed, this event is
// deliberately absent from EVENTS, so a browser cannot manufacture an
// incident through /api/events. Fixed operational dimensions and the Worker
// request ID are the only stored values; search text, conversation history,
// provider responses, and visitor/session identifiers never enter this API.
export async function recordSearchProviderDegradation(env, {
  requestId = '', component = '', provider = '', code = ''
} = {}) {
  if (!env?.PRODUCT_DB) return false;
  const safeComponent = String(component || '');
  const safeProvider = String(provider || '').toLowerCase();
  const safeRequestId = anonymousId(requestId);
  let providerMatchesComponent = false;
  if (safeComponent === 'search_input_analysis') providerMatchesComponent = safeProvider === 'gemini';
  else if (safeComponent === 'visual_web_detection') {
    providerMatchesComponent = safeProvider === 'google_cloud_vision';
  } else if (safeComponent.endsWith('_primary')) providerMatchesComponent = safeProvider === 'gemini';
  else if (safeComponent.endsWith('_all')) providerMatchesComponent = safeProvider === 'all';
  if (!SEARCH_PROVIDER_DEGRADATION_COMPONENTS.has(safeComponent)
    || !providerMatchesComponent || !safeRequestId) return false;
  let fallbackCode = 'AI_PROVIDER_FAILED';
  if (safeComponent === 'search_input_analysis') fallbackCode = 'SEARCH_INPUT_ANALYSIS_FAILED';
  else if (safeComponent === 'visual_web_detection') {
    fallbackCode = 'GOOGLE_VISUAL_WEB_DETECTION_FAILED';
  } else if (safeComponent.endsWith('_all')) fallbackCode = 'AI_ALL_PROVIDERS_FAILED';
  const safeCode = SEARCH_PROVIDER_DEGRADATION_CODES.has(String(code || ''))
    ? String(code) : fallbackCode;
  const values = [
    crypto.randomUUID(), 'search_provider_degraded', 'JA', 'worker', safeComponent,
    safeCode, safeRequestId, safeProvider.toUpperCase(), new Date().toISOString(),
    'UNATTRIBUTED', '', ''
  ];
  try {
    await env.PRODUCT_DB.prepare(
      `INSERT INTO growth_events
      (event_id,event_type,locale,source,medium,campaign,content,marketplace,occurred_at,traffic_class,visitor_id,session_id)
      VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12)`
    ).bind(...values).run();
  } catch (error) {
    const message = String(error?.message || error);
    if (!/(?:no column named|has no column named|no such column).*(?:visitor_id|session_id)/i.test(message)) throw error;
    await env.PRODUCT_DB.prepare(
      `INSERT INTO growth_events
      (event_id,event_type,locale,source,medium,campaign,content,marketplace,occurred_at,traffic_class)
      VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9,?10)`
    ).bind(...values.slice(0, 10)).run();
  }
  return true;
}

// Browser degradation details are stored as a separate operational row so
// campaign attribution on the public search_degraded event remains intact.
// The event type is internal-only and every dimension is fixed or allowlisted.
export async function recordSearchClientDegradation(env, {
  requestId = '', code = '', trafficClass = 'UNATTRIBUTED', trigger = 'manual'
} = {}) {
  if (!env?.PRODUCT_DB) return false;
  const safeRequestId = anonymousId(requestId);
  const safeCode = clientSearchFailureCode(code);
  const safeTrafficClass = ['QA', 'ATTRIBUTED', 'UNATTRIBUTED'].includes(trafficClass)
    ? trafficClass : 'UNATTRIBUTED';
  const component = safeRequestId ? 'knowledge'
    : safeCode.startsWith('TURNSTILE_') ? 'turnstile'
      : safeCode === 'SEARCH_NETWORK_FAILED' ? 'network'
        : ['SEARCH_TIMEOUT', 'SEARCH_DEADLINE_EXCEEDED'].includes(safeCode) ? 'timeout'
          : safeCode === 'SEARCH_RESPONSE_INVALID' ? 'response' : 'client';
  // The otherwise-unused marketplace column carries the fixed trigger value
  // (AUTORUN / MANUAL) so landing auto-run failures can be separated from
  // manual ones without adding any identifier to this row.
  const safeTrigger = trigger === 'autorun' ? 'AUTORUN' : 'MANUAL';
  const values = [
    crypto.randomUUID(), 'search_client_degraded', 'JA', 'browser', component,
    safeCode, safeRequestId, safeTrigger, new Date().toISOString(), safeTrafficClass, '', ''
  ];
  try {
    await env.PRODUCT_DB.prepare(
      `INSERT INTO growth_events
      (event_id,event_type,locale,source,medium,campaign,content,marketplace,occurred_at,traffic_class,visitor_id,session_id)
      VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12)`
    ).bind(...values).run();
  } catch (error) {
    const message = String(error?.message || error);
    if (!/(?:no column named|has no column named|no such column).*(?:visitor_id|session_id)/i.test(message)) throw error;
    await env.PRODUCT_DB.prepare(
      `INSERT INTO growth_events
      (event_id,event_type,locale,source,medium,campaign,content,marketplace,occurred_at,traffic_class)
      VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9,?10)`
    ).bind(...values.slice(0, 10)).run();
  }
  return true;
}

export async function handleGrowthEvent(request, env) {
  const url = new URL(request.url);
  if (request.method !== 'POST' || url.pathname !== '/api/events') return null;
  const origin = request.headers.get('origin');
  if (origin && origin !== url.origin) return Response.json({ ok: false, error: 'ORIGIN_NOT_ALLOWED' }, { status: 403 });
  if (!env.PRODUCT_DB) return Response.json({ ok: false, error: 'EVENT_STORE_UNAVAILABLE' }, { status: 503 });
  let event;
  try {
    event = normalizeGrowthEvent(await request.json());
  } catch {
    return Response.json({ ok: false, error: 'EVENT_INVALID' }, { status: 400 });
  }
  const trafficClass = isCrawlerUserAgent(request.headers.get('user-agent')) ? 'QA' : classifyGrowthTraffic(event);
  if (event.event_type === 'search_dead_end' || event.event_type === 'search_degraded') {
    // Advisory RUM can be forged by a browser, so correlate it to a recent
    // search_started from the same anonymous session before accepting it.
    if (!event.session_id) return Response.json({ ok: false, error: 'EVENT_CORRELATION_REQUIRED' }, { status: 400 });
    try {
      const started = await env.PRODUCT_DB.prepare(
        `SELECT 1 AS found FROM growth_events
         WHERE session_id=?1 AND event_type='search_started'
           AND occurred_at>=?2 LIMIT 1`
      ).bind(event.session_id, new Date(Date.now() - 5 * 60000).toISOString()).first();
      if (!started?.found) return Response.json({ ok: false, error: 'EVENT_CORRELATION_REQUIRED' }, { status: 400 });
    } catch {
      return Response.json({ ok: false, error: 'EVENT_CORRELATION_UNAVAILABLE' }, { status: 503 });
    }
  }
  const typedInputEvent = searchInputStage(event.event_type);
  const values = [
    await searchExecutionEventId(event), event.event_type, event.locale, event.source, event.medium,
    event.campaign, event.content, event.marketplace, new Date().toISOString(), trafficClass,
    event.visitor_id, event.session_id, event.creator_id, event.campaign_id, event.creative_id
  ];
  let identityRecorded = true;
  try {
    try {
      // 2026-09-04 Creator 別計測: creator_id/campaign_id/creative_id（migration 0070）。
      // 列が無い環境では従来の12列へ縮退する。
      try {
        await env.PRODUCT_DB.prepare(
          `INSERT ${typedInputEvent ? 'OR IGNORE ' : ''}INTO growth_events
          (event_id,event_type,locale,source,medium,campaign,content,marketplace,occurred_at,traffic_class,visitor_id,session_id,creator_id,campaign_id,creative_id)
          VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14,?15)`
        ).bind(...values).run();
      } catch (error) {
        const message = String(error?.message || error);
        if (!/(?:no column named|has no column named|no such column).*(?:creator_id|campaign_id|creative_id)/i.test(message)) throw error;
        await env.PRODUCT_DB.prepare(
          `INSERT ${typedInputEvent ? 'OR IGNORE ' : ''}INTO growth_events
          (event_id,event_type,locale,source,medium,campaign,content,marketplace,occurred_at,traffic_class,visitor_id,session_id)
          VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12)`
        ).bind(...values.slice(0, 12)).run();
      }
    } catch (error) {
      const message = String(error?.message || error);
      const visitorColumnsMissing = /(?:no column named|has no column named|no such column).*(?:visitor_id|session_id)/i.test(message);
      if (!visitorColumnsMissing) throw error;
      // Production migrations are intentionally manual. Keep privacy-safe event
      // counts available while migration 0047 is pending, without pretending
      // visitor/session retention metrics are connected.
      identityRecorded = false;
      await env.PRODUCT_DB.prepare(
        `INSERT ${typedInputEvent ? 'OR IGNORE ' : ''}INTO growth_events
        (event_id,event_type,locale,source,medium,campaign,content,marketplace,occurred_at,traffic_class)
        VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9,?10)`
      ).bind(...values.slice(0, 10)).run();
    }
  } catch (error) {
    // 列不足以外のD1書き込み失敗を未処理例外(500)のまま外へ漏らさない。
    // 利用者の入力本文は含めず、原因特定用の短いコードだけを残して503で返す
    // (docs/INCIDENT_AUTO_REMEDIATION_POLICY.md: 追跡ID・HTTP状態・失敗段階で
    // 原因を特定する)。監視は非202で引き続き失敗を検知でき、実利用者の
    // ビーコンは無害に縮退する。
    const code = String(error?.message || error?.name || 'Error').replace(/[\r\n\t]+/g, ' ').slice(0, 120);
    console.error('GROWTH_EVENT_STORE_WRITE_FAILED', { code });
    return Response.json({ ok: false, error: 'EVENT_STORE_WRITE_FAILED', code }, {
      status: 503,
      headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }
    });
  }
  if (event.event_type === 'search_degraded') {
    try {
      await recordSearchClientDegradation(env, {
        requestId: event.request_id,
        code: event.failure_code,
        trafficClass,
        trigger: event.trigger
      });
    } catch (error) {
      console.warn('SEARCH_CLIENT_DEGRADATION_DIAGNOSTIC_FAILED', {
        code: String(error?.name || 'Error').slice(0, 40)
      });
    }
  }
  return Response.json({ ok: true, identity_recorded: identityRecorded }, {
    status: 202,
    headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }
  });
}

// 2026-09-06 大隆さん指示（成長・SNS自動運用 §27）: 「訪問→Watch Set率」と
// 「Watch Set の流入元」を実数で出せるようにする。希望価格ウォッチの登録は
// これまで growth_events に何も残していなかったので、どこから来た人が登録したのか
// 一切分からなかった。
//
// この関数は Worker からしか呼ばない（EVENTS に入れないので、ブラウザから
// /api/events で偽造できない）。保存するのは流入元と匿名の visitor/session だけで、
// 会員IDも商品名も金額も入れない。event_id は member:wish のハッシュなので、
// 同じウォッチを何度保存し直しても1件にしかならない。
//
// 内部ユーザー（大隆さん本人・テスト会員）の登録は traffic_class='QA' として書く。
// 既存の集計はすべて traffic_class<>'QA' で読むので、自動的に数から外れる。
export async function recordTargetPriceWatchSet(env, {
  memberId = '', wishId = '', locale = 'JA', attribution = {}, visitorId = '', sessionId = '', now = new Date()
} = {}) {
  if (!env?.PRODUCT_DB || !memberId || !wishId) return false;
  const digest = new Uint8Array(await crypto.subtle.digest(
    'SHA-256', new TextEncoder().encode(`hoshilu-target-price-watch-set:${memberId}:${wishId}`)
  ));
  const eventId = `target_price_watch_set:${Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join('')}`;
  const internal = internalMemberIds(env).has(String(memberId));
  const event = {
    source: clean(attribution.source), medium: clean(attribution.medium),
    campaign: clean(attribution.campaign), content: clean(attribution.content)
  };
  const trafficClass = internal ? 'QA' : classifyGrowthTraffic(event);
  const values = [
    eventId, 'target_price_watch_set',
    /^[A-Z]{2}$/.test(String(locale || '').toUpperCase()) ? String(locale).toUpperCase() : 'JA',
    event.source, event.medium, event.campaign, event.content, '',
    now.toISOString(), trafficClass, anonymousId(visitorId), anonymousId(sessionId)
  ];
  try {
    await env.PRODUCT_DB.prepare(
      `INSERT OR IGNORE INTO growth_events
      (event_id,event_type,locale,source,medium,campaign,content,marketplace,occurred_at,traffic_class,visitor_id,session_id)
      VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12)`
    ).bind(...values).run();
  } catch (error) {
    // migration 0047 未適用の環境でも、流入元だけは残す。
    const message = String(error?.message || error);
    if (!/(?:no column named|has no column named|no such column).*(?:visitor_id|session_id)/i.test(message)) throw error;
    await env.PRODUCT_DB.prepare(
      `INSERT OR IGNORE INTO growth_events
      (event_id,event_type,locale,source,medium,campaign,content,marketplace,occurred_at,traffic_class)
      VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9,?10)`
    ).bind(...values.slice(0, 10)).run();
  }
  return true;
}

// 内部・テスト会員の member_id（カンマ区切り）。設定が無ければ誰も除外しない。
export function internalMemberIds(env = {}) {
  return new Set(String(env.INTERNAL_MEMBER_IDS || '').split(',').map((value) => value.trim()).filter(Boolean));
}
