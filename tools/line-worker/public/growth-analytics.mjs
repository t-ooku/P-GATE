import { growthMarketplace } from './growth-marketplaces.mjs';
import { growthSessionId, growthVisitorId } from './growth-identity.mjs';

const params = new URLSearchParams(location.search);
let seoContext = null;
try {
  const stored = JSON.parse(sessionStorage.getItem('hoshilu_seo_context') || 'null');
  if (stored?.article_id && Date.now() - Number(stored.created_at || 0) < 30 * 60 * 1000) seoContext = stored;
  else sessionStorage.removeItem('hoshilu_seo_context');
} catch {}
// params.has() ではなく実値で判定する。?utm_source= のように空値で付いてくる
// URLだと has() が真になり、UTMが実質無いのにSEO文脈のフォールバックまで
// 止まって、流入元が丸ごと不明になっていた。
const hasUrlAttribution = ['utm_source', 'utm_medium', 'utm_campaign', 'campaign', 'utm_content']
  .some((name) => String(params.get(name) || '').trim() !== '');
const urlAttribution = {
  source: params.get('utm_source') || (!hasUrlAttribution && seoContext ? `seo_${seoContext.content_kind === 'hub' ? 'hub' : 'article'}` : ''),
  medium: params.get('utm_medium') || (!hasUrlAttribution && seoContext ? 'internal' : ''),
  campaign: params.get('utm_campaign') || params.get('campaign') || (!hasUrlAttribution && seoContext ? String(seoContext.search_intent || '').slice(0, 80) : ''),
  content: params.get('utm_content') || (!hasUrlAttribution && seoContext ? String(seoContext.article_id).slice(0, 64) : '')
};
// 2026-12-20 統括（受信箱 2026-12-20-cowork-product-reels-improve.md 決定 2）: 12/19 の商品紹介リールの着地 5 件は
// utm_source=instagram・utm_content=20261219 だけで、utm_campaign（と utm_medium）が URL に無かった（campaign 空で記録）。
// URL に utm_campaign がある時はそのまま使う。無く、Instagram／Threads から日付だけの utm_content（YYYYMMDD）で来た時は、
// 商品紹介リール（hoshilu-product-reel）として補う。補った行は medium も空なら 'reel_inferred' にして、URL にあった値と分けられるようにする。
const PRODUCT_REEL_CONTENT = /^20\d{6}$/u;
if (!urlAttribution.campaign && PRODUCT_REEL_CONTENT.test(String(urlAttribution.content || ''))
  && ['instagram', 'threads'].includes(String(urlAttribution.source || '').toLowerCase())) {
  urlAttribution.campaign = 'hoshilu-product-reel';
  if (!urlAttribution.medium) urlAttribution.medium = 'reel_inferred';
}
// 2026-12-07 指示書 2026-12-07-cowork-kpi-exclude-bots-and-tests.md: 本番確認・ヘルスチェック・/s/ の確認は ?qa=1 を付けて開く。
// サーバーの既存 QA 判定（source が qa で始まる・medium=qa → traffic_class='QA'）に載せ、セッション中は引き継ぐ（下の保存）。
if (params.get('qa') === '1') {
  urlAttribution.source = 'qa_check';
  urlAttribution.medium = 'qa';
}

// 流入元はセッションが続く限り引き継ぐ。
//
// これが無かったため、UTM付きで着地しても2ページ目以降のイベントは
// source='' になっていた。セッションIDは growth-identity.mjs が30分の
// スライディングTTLで維持するので、リロード・戻る・/privacy等への遷移・
// インストール済みPWAの再起動(start_urlにUTMは付かない)のたびに、同じ
// セッションの残りのイベントが「直接・不明」へ落ちる。
// 特に socialPromotionSummary はセッションではなく生イベントを数えるので、
// X/Instagramのファネルは初回ページ以降が丸ごと欠測していた。
//
// 内部SEO文脈(hoshilu_seo_context)は既にこの方式で引き継がれており、
// 外部からのUTMだけが引き継がれていなかった。この非対称は意図した設計
// ではなく実装漏れと判断して揃える。
//
// 個人を特定する情報は入れない(UTMの4項目のみ)。sessionStorageなので
// タブを閉じれば消える。
const ATTRIBUTION_KEY = 'hoshilu_growth_attribution';
const ATTRIBUTION_TTL_MS = 30 * 60 * 1000;
function storedAttribution() {
  try {
    const stored = JSON.parse(sessionStorage.getItem(ATTRIBUTION_KEY) || 'null');
    if (!stored || Date.now() - Number(stored.created_at || 0) >= ATTRIBUTION_TTL_MS) return null;
    if (!stored.source && !stored.medium && !stored.campaign && !stored.content) return null;
    return {
      source: String(stored.source || ''), medium: String(stored.medium || ''),
      campaign: String(stored.campaign || ''), content: String(stored.content || '')
    };
  } catch { return null; }
}
const hasUrlValue = Boolean(urlAttribution.source || urlAttribution.medium
  || urlAttribution.campaign || urlAttribution.content);
// 2026-09-17 第2指示書 §19: UTM の無い着地は全部「直接・不明」になっていた（30日で着地セッションの約7割）。
// 検索エンジン・SNS・他サイトからの参照元（document.referrer）のホストだけを読んで source/medium を補う。
// パスやクエリは読まない（個人を特定しうる情報を送らない）。自サイト内の遷移は流入元にしない。
const REFERRER_SOURCES = [
  [/(^|\.)google\./, 'google', 'organic'], [/(^|\.)yahoo\./, 'yahoo', 'organic'], [/(^|\.)bing\.com$/, 'bing', 'organic'],
  [/(^|\.)duckduckgo\.com$/, 'duckduckgo', 'organic'], [/(^|\.)instagram\.com$/, 'instagram', 'social'],
  [/(^|\.)threads\.(net|com)$/, 'threads', 'social'], [/^(t\.co|x\.com|(www\.)?twitter\.com)$/, 'x', 'social'],
  [/(^|\.)tiktok\.com$/, 'tiktok', 'social'], [/(^|\.)youtube\.com$|^youtu\.be$/, 'youtube', 'social'],
  [/(^|\.)facebook\.com$|^l\.facebook\.com$|^lm\.facebook\.com$/, 'facebook', 'social'],
  [/(^|\.)line\.me$|(^|\.)naver\.jp$/, 'line', 'social'], [/(^|\.)pinterest\./, 'pinterest', 'social'],
  [/(^|\.)note\.com$/, 'note', 'referral'], [/(^|\.)ameblo\.jp$/, 'ameba', 'referral']
];
function referrerAttribution() {
  try {
    if (!document.referrer) return null;
    const host = new URL(document.referrer).hostname.toLowerCase();
    if (!host || host === location.hostname || host.endsWith('.hoshilu.app') || host === 'hoshilu.app') return null;
    const known = REFERRER_SOURCES.find(([pattern]) => pattern.test(host));
    if (known) return { source: known[1], medium: known[2], campaign: '', content: '' };
    return { source: host.replace(/^www\./, '').slice(0, 60), medium: 'referral', campaign: '', content: '' };
  } catch { return null; }
}
// 新しいUTMで着地したなら、そちらが最新の流入元。保存済みより優先する。UTM も保存済みも無ければ参照元。
const attribution = hasUrlValue ? urlAttribution : (storedAttribution() || referrerAttribution() || urlAttribution);
if (!hasUrlValue && attribution.source && !storedAttribution()) {
  try { sessionStorage.setItem(ATTRIBUTION_KEY, JSON.stringify({ ...attribution, created_at: Date.now() })); } catch {}
}
if (hasUrlValue) {
  try {
    sessionStorage.setItem(ATTRIBUTION_KEY, JSON.stringify({ ...attribution, created_at: Date.now() }));
  } catch {}
}
// 2026-09-04 総合実行指示書 §66–70: Creator 別計測URL。
// ?creator_id=&campaign_id=&creative_id=（短縮 cr / cp / cv も可）で着地したら、この訪問者の
// イベント全部に Creator・施策・クリエイティブを付ける。UTM より長く（30日・localStorage）
// 引き継ぐのは、SNS で見て後日ふらっと戻る動きを Creator の成果として数えるため。
// 新しい Creator URL で着地したらそちらが優先（ラストタッチ）。個人を特定する情報は入れない。
const CREATOR_KEY = 'hoshilu_creator_attribution';
const CREATOR_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const creatorSafeId = (value) => { const v = String(value || '').trim().toLowerCase(); return /^[a-z0-9][a-z0-9_-]{0,63}$/.test(v) ? v : ''; };
const urlCreator = {
  creator_id: creatorSafeId(params.get('creator_id') || params.get('creator') || params.get('cr')),
  campaign_id: creatorSafeId(params.get('campaign_id') || params.get('cp')),
  creative_id: creatorSafeId(params.get('creative_id') || params.get('creative') || params.get('cv'))
};
function storedCreator() {
  try {
    const stored = JSON.parse(localStorage.getItem(CREATOR_KEY) || 'null');
    if (!stored?.creator_id || Date.now() - Number(stored.created_at || 0) >= CREATOR_TTL_MS) return null;
    return { creator_id: creatorSafeId(stored.creator_id), campaign_id: creatorSafeId(stored.campaign_id), creative_id: creatorSafeId(stored.creative_id) };
  } catch { return null; }
}
const creator = urlCreator.creator_id ? urlCreator : (storedCreator() || { creator_id: '', campaign_id: '', creative_id: '' });
if (urlCreator.creator_id) {
  try { localStorage.setItem(CREATOR_KEY, JSON.stringify({ ...creator, created_at: Date.now() })); } catch {}
  // UTM が無い Creator URL でも、既存の流入元集計（source/medium）に載るよう補う。
  if (!attribution.source) attribution.source = 'creator';
  if (!attribution.medium) attribution.medium = 'influencer';
  if (!attribution.campaign) attribution.campaign = creator.campaign_id || creator.creator_id;
  try { sessionStorage.setItem(ATTRIBUTION_KEY, JSON.stringify({ ...attribution, created_at: Date.now() })); } catch {}
}
if (creator.creator_id) Object.assign(attribution, creator);
window.HoshiluGrowthAttribution = Object.freeze({ ...attribution });
// 2026-09-06 大隆さん指示（§27）: 希望価格ウォッチの登録も「どこから来た人か」を
// 数えられるようにする。session_id は30分で切り替わるので、値ではなく取得関数を渡す。
window.HoshiluGrowthIdentity = Object.freeze({ visitorId: () => growthVisitorId(), sessionId: () => growthSessionId() });
const locale = () => String(document.documentElement.lang || 'ja').split('-')[0].toUpperCase();
const visitorId = growthVisitorId();
const send = (event_type, extra = {}) => {
  const body = JSON.stringify({ event_type, locale: locale(), visitor_id: visitorId, session_id: growthSessionId(), ...attribution, ...extra });
  if (typeof navigator.sendBeacon === 'function') {
    try {
      if (navigator.sendBeacon('/api/events', new Blob([body], { type: 'application/json' })) === true) return;
    } catch {}
  }
  fetch('/api/events', { method: 'POST', headers: { 'content-type': 'application/json' }, body, keepalive: true }).catch(() => {});
};

// 2026-10-12: 希望価格の「開始2件・保存0件」を、入力内容を送らず固定段階だけで切り分ける。
// 保存完了は引き続きサーバー正本 target_price_watch_set だけを成果にする。
const targetPriceFetch = window.fetch.bind(window);
const targetPriceFailureEvent = (status) => {
  if (status === 401 || status === 403) return 'target_price_watch_save_failed_auth';
  if (status === 400 || status === 422) return 'target_price_watch_save_failed_validation';
  if (status === 409) return 'target_price_watch_save_failed_limit';
  if (status === 429) return 'target_price_watch_save_failed_rate_limited';
  if (status >= 500) return 'target_price_watch_save_failed_server';
  return 'target_price_watch_save_failed_rejected';
};
const growthRequestBody = (init) => {
  if (typeof init?.body !== 'string') return null;
  try { return JSON.parse(init.body); } catch { return null; }
};
window.fetch = async (input, init) => {
  const rawUrl = String(typeof input === 'string' ? input : input?.url || '');
  let pathname = '';
  try { pathname = new URL(rawUrl, location.origin).pathname; } catch {}
  const method = String(init?.method || input?.method || 'GET').toUpperCase();
  const body = growthRequestBody(init);
  const isTargetPriceSave = method === 'POST' && pathname === '/api/member/wishes'
    && Number(body?.target_price_jpy) >= 100;
  const isWatchEmailVerify = method === 'POST' && pathname === '/api/member/email/verify'
    && body?.registration_context?.source === 'watch';
  try {
    const response = await targetPriceFetch(input, init);
    if (isTargetPriceSave && !response.ok) send(targetPriceFailureEvent(response.status));
    if (isWatchEmailVerify && response.ok) send('target_price_auth_completed');
    return response;
  } catch (error) {
    if (isTargetPriceSave) send('target_price_watch_save_failed_network');
    throw error;
  }
};

const SEARCH_WATCHDOG_MS = 75000;
const searchWatches = new Map();
// One enum event is emitted per accepted search execution. The enum contains
// presence flags only; the query, URL and image never enter analytics.
const SEARCH_INPUT_EVENT = Object.freeze({
  TEXT: 'search_input_text',
  SCREENSHOT: 'search_input_screenshot',
  CAMERA: 'search_input_camera',
  SOCIAL_URL: 'search_input_social_url',
  TEXT_SCREENSHOT: 'search_input_text_screenshot',
  TEXT_CAMERA: 'search_input_text_camera',
  TEXT_SOCIAL_URL: 'search_input_text_social_url',
  SCREENSHOT_SOCIAL_URL: 'search_input_screenshot_social_url',
  CAMERA_SOCIAL_URL: 'search_input_camera_social_url',
  TEXT_SCREENSHOT_SOCIAL_URL: 'search_input_text_screenshot_social_url',
  TEXT_CAMERA_SOCIAL_URL: 'search_input_text_camera_social_url'
});
const SEARCH_COMPLETED_INPUT_EVENT = Object.freeze({
  TEXT: 'search_completed_text', SCREENSHOT: 'search_completed_screenshot',
  CAMERA: 'search_completed_camera', SOCIAL_URL: 'search_completed_social_url',
  TEXT_SCREENSHOT: 'search_completed_text_screenshot', TEXT_CAMERA: 'search_completed_text_camera',
  TEXT_SOCIAL_URL: 'search_completed_text_social_url',
  SCREENSHOT_SOCIAL_URL: 'search_completed_screenshot_social_url',
  CAMERA_SOCIAL_URL: 'search_completed_camera_social_url',
  TEXT_SCREENSHOT_SOCIAL_URL: 'search_completed_text_screenshot_social_url',
  TEXT_CAMERA_SOCIAL_URL: 'search_completed_text_camera_social_url'
});
const SEARCH_OUTBOUND_INPUT_EVENT = Object.freeze({
  TEXT: 'search_outbound_text', SCREENSHOT: 'search_outbound_screenshot',
  CAMERA: 'search_outbound_camera', SOCIAL_URL: 'search_outbound_social_url',
  TEXT_SCREENSHOT: 'search_outbound_text_screenshot', TEXT_CAMERA: 'search_outbound_text_camera',
  TEXT_SOCIAL_URL: 'search_outbound_text_social_url',
  SCREENSHOT_SOCIAL_URL: 'search_outbound_screenshot_social_url',
  CAMERA_SOCIAL_URL: 'search_outbound_camera_social_url',
  TEXT_SCREENSHOT_SOCIAL_URL: 'search_outbound_text_screenshot_social_url',
  TEXT_CAMERA_SOCIAL_URL: 'search_outbound_text_camera_social_url'
});
let lastCompletedSearch = null;
const clearSearchWatch = executionId => {
  const watch = searchWatches.get(String(executionId || ''));
  if (!watch) return;
  clearTimeout(watch.timer);
  searchWatches.delete(String(executionId));
  return watch;
};
const armSearchWatch = (executionId, inputType) => {
  clearSearchWatch(executionId);
  const watch = { inputType, timer: 0 };
  watch.timer = setTimeout(() => {
    if (searchWatches.get(executionId) !== watch) return;
    searchWatches.delete(executionId);
    // No query text or exception body is sent. A timeout means the real
    // result/degraded terminal events never arrived for this execution.
    send('search_dead_end');
  }, SEARCH_WATCHDOG_MS);
  searchWatches.set(executionId, watch);
};
const startSearchWatch = event => {
  const executionId = String(event.detail?.executionId || '');
  if (!/^[a-f0-9-]{20,64}$/iu.test(executionId)) return;
  const inputType = String(event.detail?.inputType || '');
  const inputEvent = SEARCH_INPUT_EVENT[inputType];
  if (inputEvent) send(inputEvent, { execution_id: executionId });
  clearSearchWatch(executionId);
  lastCompletedSearch = inputEvent ? { executionId, inputType, outboundSent: false } : null;
  // AI確認の即時モール導線はattemptだけを記録する。本検索へ進むまで
  // dead-end監視を始めず、通常のダイアログ終了を失敗扱いしない。
  if (event.detail?.watchdog === false) return;
  armSearchWatch(executionId, inputEvent ? inputType : '');
};
const resumeSearchWatch = event => {
  const executionId = String(event.detail?.executionId || '');
  if (!lastCompletedSearch || lastCompletedSearch.executionId !== executionId) return;
  armSearchWatch(executionId, lastCompletedSearch.inputType);
};
const cancelSearchWatch = event => {
  const executionId = String(event.detail?.executionId || '');
  clearSearchWatch(executionId);
  if (lastCompletedSearch?.executionId === executionId) lastCompletedSearch = null;
};
const completeSearchWatch = event => {
  const executionId = String(event.detail?.executionId || '');
  const watch = clearSearchWatch(executionId);
  const completedEvent = SEARCH_COMPLETED_INPUT_EVENT[watch?.inputType];
  if (completedEvent) {
    send(completedEvent, { execution_id: executionId });
    if (!lastCompletedSearch || lastCompletedSearch.executionId !== executionId) {
      lastCompletedSearch = { executionId, inputType: watch.inputType, outboundSent: false };
    }
  }
  send('search_completed');
  // Record what the just-rendered result offers, not only whether some mall
  // anchor exists elsewhere in the document. No search text or URLs leave.
  const destinationStage = classifySearchResultDestination(executionId);
  if (destinationStage) send(destinationStage);
  collectMarketplaceImpressions(executionId);
};

// 2026-09-03 §17: モール別の表示率・クリック率を実数で出すため、検索結果に
// 導線が出たモールを記録する。結果行は非同期に描画されるので、完了直後から
// 数回だけ画面を見て、実行1回につき1モール1件だけ送る。送るのはモール名の
// 列挙だけで、検索文・商品名・URL・画像は一切送らない。
const MARKETPLACE_IMPRESSION_DELAYS_MS = Object.freeze([300, 1500, 4000]);
const marketplaceImpressions = new Map();
const MARKETPLACE_LINK_SELECTOR = '.buy-link,.offer-link,.price-offer,.product-primary-link,.price-compare-link,.price-compare-search-link';

const DIRECT_OFFER_LINK_SELECTOR = '.offer-link[href],.price-offer[href],.product-primary-link[href],.unified-card-listing .unified-card-link[href]';
const GENERIC_MALL_LINK_SELECTOR = '.marketplace-search-link[href],.price-compare-search-link[href],.all-marketplaces-button[href]';
// One fixed enum per completed initial result render. This is DOM/layout
// evidence, not proof that the user saw the button inside the viewport, or
// that a merchant completed a sale. Distinguish hidden price panels from a
// direct listing shown in layout and from generic mall search fallbacks.
function classifySearchResultDestination(executionId) {
  const key = String(executionId || '');
  if (!/^[a-f0-9-]{20,64}$/iu.test(key)) return '';
  const root = document.getElementById?.('resultCards');
  if (!root || String(root.dataset?.searchExecutionId || '') !== key) return '';
  const directLinks = Array.from(root.querySelectorAll(DIRECT_OFFER_LINK_SELECTOR));
  const rendered = directLinks.some(link =>
    typeof link.getClientRects === 'function' && link.getClientRects().length > 0
    && !link.closest?.('.hidden,[hidden],[aria-hidden="true"]'));
  if (rendered) return 'search_result_direct_offer_rendered';
  if (directLinks.length) return 'search_result_direct_offer_collapsed';
  if (root.querySelector(GENERIC_MALL_LINK_SELECTOR)) return 'search_result_marketplace_search_only';
  return 'search_result_no_destination';
}
function collectMarketplaceImpressions(executionId) {
  const key = String(executionId || '');
  if (!key || marketplaceImpressions.has(key)) return;
  const seen = new Set();
  marketplaceImpressions.set(key, seen);
  if (marketplaceImpressions.size > 20) {
    marketplaceImpressions.delete(marketplaceImpressions.keys().next().value);
  }
  const sweep = () => {
    for (const link of document.querySelectorAll(MARKETPLACE_LINK_SELECTOR)) {
      if (link.closest('.ranking-product-card,.buzz-home-card')) continue;
      const marketplace = growthMarketplace(link.dataset?.marketplace, link.textContent);
      if (!marketplace || seen.has(marketplace)) continue;
      seen.add(marketplace);
      send('marketplace_shown', { marketplace });
    }
  };
  for (const delay of MARKETPLACE_IMPRESSION_DELAYS_MS) setTimeout(sweep, delay);
}

// 2026-10-16 実測（D1、QA 除く）: Threads からの着地 57 件のうち 52 件は投稿の 40〜90 秒後に来ていて、
// どれも着地 1 件だけで終わり、自動検索（1.5 秒待つ）にも届いていなかった。名前を名乗らない
// リンク先取得が、ブラウザと同じ UA で数秒だけページを開いている。人の訪問として数えないよう、
// 画面に 1.5 秒出ていたか、人が触った（ホイール・タップ・キー入力。scroll はページの組み立てでも起きるので使わない）時点で 1 回だけ数える。
const LANDING_VIEW_VISIBLE_MS = 1500;
// 2026-11-02 Cowork 依頼 §1: 11/1 01:10 JST に 10 分で約 140 件、操作の無い閲覧が別々の visitor で入った（UA は保存しないので名前は分からない）。
// 自動操作のブラウザ（navigator.webdriver が true。Puppeteer・Playwright・Selenium など）は、表示されていても訪問に数えない。
const isAutomatedBrowser = (nav = globalThis.navigator) => nav?.webdriver === true;
(() => {
  if (isAutomatedBrowser()) return;
  let sent = false;
  let timer = 0;
  const events = ['pointerdown', 'keydown', 'touchstart', 'wheel'];
  const fire = () => {
    if (sent) return;
    sent = true;
    clearTimeout(timer);
    document.removeEventListener('visibilitychange', arm);
    for (const type of events) removeEventListener(type, fire, true);
    send('landing_view');
  };
  function arm() {
    clearTimeout(timer);
    if (document.visibilityState === 'visible') timer = setTimeout(fire, LANDING_VIEW_VISIBLE_MS);
  }
  document.addEventListener('visibilitychange', arm);
  for (const type of events) addEventListener(type, fire, { capture: true, passive: true });
  arm();
})();
if (location.pathname === '/login.html') send('registration_login_viewed');
// 2026-09-21: shop_viewed はショップページの HTML 配信時にサーバーが記録しているため、
// visitor_id / session_id が常に空で、実際の閲覧者と JS を実行しないクローラを構造的に
// 区別できない（UA 判定だけが頼り）。ブラウザが実際に描画した閲覧だけを別イベントとして
// 数え、KPI 側が「計測できた閲覧」と「計測不能」を分けられるようにする。
// 既存の shop_viewed の数え方は変えない（KPI 定義の変更は ChatGPT 側の判断）。
{
  const shopPath = /^\/shop\/([A-Za-z0-9_-]{1,40})(?:\/|$)/.exec(location.pathname);
  if (shopPath) send('shop_view_confirmed', { content: shopPath[1] });
}
try {
  const visitKey = 'hoshilu_last_visit_at';
  const previous = Number(localStorage.getItem(visitKey) || 0);
  const now = Date.now();
  if (previous > 0 && now - previous >= 30 * 60 * 1000) send('returning_visit');
  localStorage.setItem(visitKey, String(now));
} catch {}

document.addEventListener('submit', event => {
  if (event.target?.id === 'knowledgeForm') send('search_started');
});

// 2026-10-19 大隆さん OK（入口の改善案 3）: 検索窓の下の例を押した回数と、トップの「今日の値下がり」から商品を開いた回数。
// 押した例の文言・商品は送らない（回数だけ）。例を押すとそのまま search_started も送られる。
document.addEventListener('click', event => {
  if (event.target?.closest?.('#quickQueries button.chip')) send('search_example_clicked');
  else if (event.target?.closest?.('#topDrops a.top-drop-card')) send('top_drop_clicked');
  else {
    // 2026-12-18 「Instagramで紹介中」の棚: どのリールの商品を押したか（日付と商品キーだけ。検索文は送らない）
    // 画像を押した時はその場で再生（home_reel_shelf_play、reel-shelf.mjs が知らせる）。商品ページへ進んだ時だけ click
    const card = event.target?.closest?.('#reelShelf a.reel-shelf-card, .reel-player a.reel-player-go');
    if (card && !event.target?.closest?.('.reel-shelf-figure[data-video]')) send('home_reel_shelf_click', { content: reelShelfContent(card.dataset.reelDate, card.dataset.reelKey) });
  }
}, true);
function reelShelfContent(date, key) {
  const day = String(date || '').replaceAll('-', '').replace(/[^0-9]/gu, '').slice(0, 8);
  return ['home_reel_shelf', day, String(key || '').replaceAll(':', '.').replace(/[^A-Za-z0-9_.-]/gu, '')].filter(Boolean).join('.').slice(0, 80);
}
// 棚が見えた（reel-shelf.mjs が 1 回だけ知らせる）。Instagram から来た人かどうかは source（instagram）で分かる
window.addEventListener('hoshilu:reel-shelf-view', () => send('home_reel_shelf_view', { content: 'home_reel_shelf.view' }));
window.addEventListener('hoshilu:reel-shelf-play', (event) => send('home_reel_shelf_play', { content: reelShelfContent(event.detail?.date, event.detail?.key) }));

// search_started is emitted only after the browser accepts a submit. Keep a
// separate attempt signal so malformed optional URL input and any future
// native validation can be distinguished from a user who never pressed the
// button. Capture runs before native validation and never includes input data.
document.addEventListener('click', event => {
  const target = event.target?.closest?.('#submitButton, button[type=submit]');
  if (target && target.form?.id === 'knowledgeForm') send('search_attempted');
}, true);

// 検証で止められたことを記録する。invalid はバブリングしないので capture で拾う。
// どのフィールドで止まったかは送らない: extraで content 等を渡すと流入元の
// 項目を上書きしてしまい、traffic_class が ATTRIBUTED に化けて流入元計測を
// 汚す。検索文も従来どおり一切送らない。
document.addEventListener('invalid', event => {
  if (event.target?.form?.id === 'knowledgeForm') send('search_blocked');
}, true);

document.addEventListener('hoshilu:search-execution-started', startSearchWatch);
document.addEventListener('hoshilu:search-knowledge-started', resumeSearchWatch);
document.addEventListener('hoshilu:search-cancelled', cancelSearchWatch);
document.addEventListener('hoshilu:search-completed', completeSearchWatch);
document.addEventListener('hoshilu:search-failed', event => { clearSearchWatch(event.detail?.executionId); send('search_dead_end'); });
document.addEventListener('hoshilu:search-degraded', event => {
  clearSearchWatch(event.detail?.executionId);
  // Attribution is preserved. Only an allowlisted code and UUID-shaped
  // request ID accompany the event; query text and exception bodies do not.
  send('search_degraded', {
    failure_code: event.detail?.errorCode,
    request_id: event.detail?.requestId,
    // 2026-09-11 #261: SNS着地の自動実行か手動かの固定値。識別子は含めない。
    trigger: event.detail?.trigger === 'autorun' ? 'autorun' : 'manual'
  });
});
// 2026-09-11 #261: 着地後の自動検索がセキュリティ確認のトークンを待ったまま
// 始まらなかった訪問を数える（アプリ内ブラウザ／プリフェッチ等の切り分け用）。
// 流入元はそのまま付く。検索文は送らない。
// hidden = 画面が表示されていない／自動化ブラウザ（事前読み込み・bot の疑い）。固定2値のみ。
document.addEventListener('hoshilu:search-inbound-pending', event => send(event.detail?.hidden === true ? 'search_inbound_pending_hidden' : 'search_inbound_pending'));
document.addEventListener('hoshilu:registration-nudge-shown', () => send('registration_nudge_shown'));
document.addEventListener('hoshilu:registration-nudge-clicked', () => send('registration_nudge_clicked'));
document.addEventListener('hoshilu:registration-line-started', () => send('registration_line_started'));
document.addEventListener('hoshilu:registration-email-code-requested', () => send('registration_email_code_requested'));
// 2026-09-15 指示書 §21: 「違う」を数える（候補名は送らない）。
document.addEventListener('click', event => {
  const target = event.target.closest('.ai-chat-confirm-yes,.ai-chat-confirm-no');
  if (!target) return;
  send(target.classList.contains('ai-chat-confirm-no') ? 'result_rejected' : 'result_confirmed');
});
document.addEventListener('hoshilu:wish-saved', event => {
  if (event.detail?.source !== 'continuous_search') {
    send('wish_saved');
    return;
  }
  // A guest save is a browser-observable conversion. Notification enablement
  // is recorded only by the authenticated member-wish endpoint, so a browser
  // cannot forge that business KPI.
  send('continuous_search_saved');
});
document.addEventListener('hoshilu:price-comparison-auto-opened', () => send('price_comparison_opened', { content: 'auto' }));
document.addEventListener('hoshilu:price-comparison-manual-opened', () => send('price_comparison_opened', { content: 'manual' }));

document.addEventListener('click', event => {
  const target = event.target.closest('a,button');
  if (!target) return;
  if (target.classList.contains('price-compare-button') || target.classList.contains('ai-price-compare-button')) {
    send('price_comparison_opened', { content: target.dataset.comparisonMode === 'auto' ? 'auto' : 'manual' });
  }
  if (target.classList.contains('share-discovery-button') || target.classList.contains('share-copy-button')
    || target.classList.contains('share-gmail-button') || target.classList.contains('social-target')
    || target.dataset.channel === 'line') send('share_started');
  if (target.matches('.buy-link,.offer-link,.price-offer,.product-primary-link,.price-compare-link,.price-compare-search-link,.buzz-home-card,.unified-card-link') && target.tagName === 'A') {
    // LINE is a share handoff, not a product-result click. It was previously
    // misclassified as ai_result_clicked because it reuses the buy-link style.
    if (target.dataset.channel === 'line') return;
    // 統合カード（2026-10-15 追加）は商品名にモール名が入ることがあるので、文字からは推測しない。
    const marketplace = growthMarketplace(target.dataset.marketplace, target.classList.contains('unified-card-link') ? '' : target.textContent);
    send(target.closest('.ranking-product-card,.buzz-home-card') ? 'ranking_result_clicked' : 'ai_result_clicked', marketplace ? { marketplace } : {});
    if (marketplace) {
      send('marketplace_click', { marketplace });
      // 2026-09-06: モール遷移(marketplace_click)は直近30日で195件に対し、
      // 会員登録(member_registered)はD1実測で0件だった。登録導線は「ホシっとく」
      // 保存操作(月3件)にしか出ておらず、最頻の高意図イベントである本クリックの
      // 直後には一度も出ていなかった。member-registration-nudge.mjsへ合図する。
      document.dispatchEvent(new CustomEvent('hoshilu:marketplace-click', { detail: { marketplace } }));
      // Count one conversion per completed search, not every shop click.
      const clickedExecutionId=String(target.closest('[data-search-execution-id]')?.dataset.searchExecutionId||'');
      if (!target.closest('.ranking-product-card,.buzz-home-card') && lastCompletedSearch
        && clickedExecutionId===lastCompletedSearch.executionId && !lastCompletedSearch.outboundSent) {
        const outboundEvent = SEARCH_OUTBOUND_INPUT_EVENT[lastCompletedSearch.inputType];
        if (outboundEvent) {
          send(outboundEvent, { execution_id: lastCompletedSearch.executionId });
          lastCompletedSearch.outboundSent = true;
        }
      }
      if (target.dataset.measurementContext === 'BROWSER_EMERGENCY_FALLBACK') {
        send('marketplace_fallback_click', { marketplace, medium: 'fallback', campaign: 'browser_emergency' });
      }
    }
  }
});

// Funnel entry is client-owned; completion remains server-owned.
document.addEventListener('click', (event) => {
  if (!(event.target instanceof Element)) return;
  if (event.target.closest('.watch-settings-button')) send('target_price_watch_started');
  if (event.target.closest('.watch-save-button')) send('target_price_watch_save_clicked');
  if (event.target.closest('.product-watch-dialog .watch-quick-send,.product-watch-dialog .watch-quick-line')) {
    send('target_price_notification_registration_started');
  }
});
document.addEventListener('notification-destination-opened', (event) => {
  send('notification_opened');
  if (event.detail?.marketplace) send('marketplace_click', { marketplace: event.detail.marketplace });
});
