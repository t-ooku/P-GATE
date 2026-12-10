import { AUTO_RENEW_OFFER, TRIAL_COPY, TRIAL_PENDING_COPY } from './seller-trial-policy.mjs?v=1980-1';
import { growthSessionId, growthVisitorId } from './growth-identity.mjs';

const form = document.querySelector('#sellerBusinessForm');
const status = document.querySelector('#formStatus');
const turnstileContainer = document.querySelector('#turnstile');
const growthParams = new URLSearchParams(location.search);
const sellerAttribution = {
  source: growthParams.get('utm_source') || '',
  medium: growthParams.get('utm_medium') || '',
  campaign: growthParams.get('utm_campaign') || '',
  content: growthParams.get('utm_content') || ''
};

function sendSellerEvent(event_type, extra = {}) {
  const body = JSON.stringify({
    event_type, locale: 'JA', visitor_id: growthVisitorId(), session_id: growthSessionId(),
    ...sellerAttribution, ...extra
  });
  if (typeof navigator.sendBeacon === 'function') {
    try {
      if (navigator.sendBeacon('/api/events', new Blob([body], { type: 'application/json' }))) return;
    } catch {}
  }
  fetch('/api/events', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body, keepalive: true
  }).catch(() => {});
}

// 2026-10-16（#644 と同じ基準）: SNS 投稿の数分後に 2 件ずつ同時に来るリンク先取得が来訪に混ざっていた。
// 2026-10-23（Codex 受信箱 seller-form-failed-diagnosis）: 確認欄の読込失敗は画面に出る前（先読み・リンク取得）にも起きる。
// 閲覧を数えた後だけ失敗として送り、それまでは保留する。
// 2026-11-02 Cowork 依頼 §1・§2: 1.5 秒表示の基準でも、自動の閲覧が数えられていた（11/1 01:10 JST の 10 分で 103 セッション・
// 操作 0。Threads のセラー投稿の約 4 分後に 2 件ずつ、閲覧と確認欄の失敗が同じ秒に出る）。セラー向けの長いページは、
// 人なら読むためにスクロール・タップ・キー入力をする。人が触った時だけ閲覧として数え、確認欄の失敗もその後だけ送る。
// 自動操作のブラウザ（navigator.webdriver が true）は触っても数えない。
// 2026-11-03 Codex 受信箱 seller-synthetic-interaction-guard: スクリプトが作った合成イベント（isTrusted が false・欠落）でも
// 閲覧が送れていた。ブラウザが本物の操作と判定したイベント（isTrusted === true）だけで数える。これは「操作のあった匿名セッション」で、
// 実在の人の人数ではない（実ブラウザを外から操作する自動化もある）。入力内容・UA は見ない。
let sellerLandingCounted = false;
const failuresBeforeLanding = [];
const SELLER_LANDING_EVENTS = Object.freeze(['pointerdown', 'keydown', 'touchstart', 'wheel']);
(() => {
  if (globalThis.navigator?.webdriver === true) return;
  let sent = false;
  const fire = (event) => {
    if (sent || event?.isTrusted !== true) return;
    sent = true;
    for (const type of SELLER_LANDING_EVENTS) removeEventListener(type, fire, true);
    sendSellerEvent('seller_landing_view', { content: sellerAttribution.content || 'for-sellers' });
    sellerLandingCounted = true;
    for (const code of failuresBeforeLanding.splice(0)) sendSellerEvent('seller_form_failed', { content: code });
  };
  for (const type of SELLER_LANDING_EVENTS) addEventListener(type, fire, { capture: true, passive: true });
})();

// 2026-10-16 Cowork 依頼 §1・§2: 申込ボタンはフォームの説明の先頭に飛んでいて、スマホでは最初の入力欄が
// 1.6 画面ぶん下だった。AI販促担当のボタンからも 1,980円の相談として送られ、どのプランか分からなかった。
// ボタンを押したら最初の入力欄を画面の中に出し、AI販促担当のボタンなら関心プランを隠し欄に入れる。
const CTA_PLAN = {
  'pricing-light': ['PROMO_LIGHT', 'AI販促担当 Light の相談として送ります'],
  'pricing-standard': ['PROMO_STANDARD', 'AI販促担当 Standard の相談として送ります']
};
export function ctaPlan(cta) {
  return CTA_PLAN[String(cta || '')] || ['', ''];
}
const planInput = form?.querySelector('[name="plan_interest"]');
const planNote = document.querySelector('#formPlanNote');
const firstInput = form?.querySelector('[name="organization_name"]');
// 2026-12-03 大隆さん承認: 検索を止めた端末の画面から来た時は、相談内容に受付番号を最初から入れる（受付番号以外は聞かない）。
const deviceRef = String(growthParams.get('device_ref') || '').toUpperCase();
const deviceMessage = form?.querySelector('[name="message"]');
if (/^[A-Z0-9]{4}-[A-Z0-9]{4}$/u.test(deviceRef) && deviceMessage && !deviceMessage.value) {
  deviceMessage.value = `検索の停止の解除（受付番号 ${deviceRef}）`;
}
document.addEventListener('click', (event) => {
  const link = event.target instanceof Element ? event.target.closest('[data-seller-cta]') : null;
  if (!link) return;
  sendSellerEvent('seller_cta_clicked', { content: link.dataset.sellerCta || 'unknown' });
  if (link.getAttribute('href') !== '#businessForm' || !firstInput) return;
  const [plan, note] = ctaPlan(link.dataset.sellerCta);
  if (planInput) planInput.value = plan;
  if (planNote) { planNote.textContent = note; planNote.hidden = !note; }
  event.preventDefault();
  firstInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
  history.replaceState(null, '', '#businessForm');
});

// Focus alone can come from previews/autofocus. Count the first trusted edit,
// without inspecting or transmitting field values. This is interaction evidence,
// not proof of a unique human; older consultation events remain focus-only.
let sellerFormStarted = false;
function recordSellerFormInput(event) {
  if (sellerFormStarted || event.isTrusted !== true) return;
  sellerFormStarted = true;
  sendSellerEvent('seller_form_started', { content: 'consultation_input' });
}
form?.addEventListener('input', recordSellerFormInput, { passive: true });
form?.addEventListener('change', recordSellerFormInput, { passive: true });
const failureSent = new Set();
function sendFormFailure(reason) {
  const code = String(reason || 'unknown').replace(/[^a-z0-9_:-]/giu, '_').slice(0, 60);
  if (failureSent.has(code)) return;
  failureSent.add(code);
  if (!sellerLandingCounted) { failuresBeforeLanding.push(code); return; }
  sendSellerEvent('seller_form_failed', { content: code });
}
// ショップURLは「https://」を付け忘れても、http:// でも送れるようにする。ブラウザの URL 欄は http:// を通すが、
// サーバは https だけを受けるため「入力内容をご確認ください」で止まっていた。送る前に https:// に整える（サーバの規則は変えない）。
const storefrontInput = form?.querySelector('[name="storefront_url"]');
export function normalizeStorefrontUrl(value) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  if (/^https:\/\//iu.test(raw)) return raw;
  if (/^http:\/\//iu.test(raw)) return raw.replace(/^http:\/\//iu, 'https://');
  if (/^[^\s/@]+\.[^\s/@]+/u.test(raw) && !/^[a-z][a-z0-9+.-]*:/iu.test(raw)) return `https://${raw}`;
  return raw;
}
function tidyStorefront() {
  if (!storefrontInput) return;
  const next = normalizeStorefrontUrl(storefrontInput.value);
  if (next !== storefrontInput.value) storefrontInput.value = next;
}
storefrontInput?.addEventListener('blur', tidyStorefront);

let turnstileToken = '';
let submitAfterTurnstile = false;
let turnstileWidget = null;
// 2026-09-03: Turnstileが出ないとフォームは一切送信できず、しかも画面上は
// 「確認を完了してください」としか出ないため、利用者は何を押せばいいのか
// 分からない。読み込みに失敗した事実と、次に何をすればいいかを必ず出す。
let turnstileFailure = '';

// 高さ0のまま消えると、押すものが無いことに利用者が気づけない。枠を確保する。
// スタイルはこのファイルだけで完結させる(for-sellers.cssは触らない)。
if (turnstileContainer) {
  turnstileContainer.style.minHeight = '70px';
  turnstileContainer.style.margin = '4px 0';
  turnstileContainer.style.display = 'grid';
  turnstileContainer.style.alignContent = 'center';
}

// 2026-10-24: Threads / Instagram / LINE などのアプリ内ブラウザでは Turnstile が出ないことが多い
//（10/22 Threads からの来訪者が turnstile_unavailable で止まり、相談が 0 件だった）。
// アプリ内ブラウザでは 15 秒待たせず、赤いエラーも出さず、最初から「このまま送れます」と案内する。
// 送信はトークン無しでサーバが件数を絞って受け付ける（FOR_SELLERS_FALLBACK）。
export function isInAppBrowser(userAgent = navigator.userAgent) {
  return /\b(Instagram|Barcelona|Threads|FBAN|FBAV|FB_IAB|Line\/|MicroMessenger|Twitter|TikTok|BytedanceWebview)\b/iu.test(String(userAgent || ''));
}
const inAppBrowser = isInAppBrowser();
const TURNSTILE_WAIT_MS = inAppBrowser ? 4000 : 15000;

function showTurnstileFailure(reason, { quiet = false } = {}) {
  turnstileFailure = reason;
  sendFormFailure(quiet ? 'turnstile_unavailable_inapp' : 'turnstile_unavailable');
  status.className = quiet ? 'status' : 'status error';
  // 確認欄が動かない環境でも送信できる。サーバ側で件数を絞って受け付ける。
  status.style.whiteSpace = 'pre-line';
  status.textContent = quiet
    ? 'このブラウザでは確認欄が表示されないことがあります。そのまま「内容を送信」を押してください（受け付けます）。'
    : `${reason}\nこのまま「内容を送信」を押しても受け付けます。`;
  if (quiet) return;
  if (!turnstileContainer || turnstileContainer.querySelector('.turnstile-retry')) return;
  const retry = document.createElement('button');
  retry.type = 'button';
  retry.className = 'turnstile-retry';
  retry.textContent = '確認欄を再読み込みする';
  retry.style.cssText = 'justify-self:start;padding:10px 14px;border:1px solid #ded7ff;border-radius:12px;background:#fff;color:#5140ba;font:inherit;font-weight:800;cursor:pointer';
  retry.addEventListener('click', () => {
    retry.disabled = true;
    turnstileContainer.replaceChildren();
    turnstileFailure = '';
    status.className = 'status';
    status.textContent = '確認欄を読み込んでいます…';
    initializeTurnstile().then(() => { status.textContent = ''; }, error => showTurnstileFailure(error.message));
  });
  turnstileContainer.append(retry);
}

// api.js は async defer で読み込むため実行順が保証されない。出現を待ってから使う。
async function waitForTurnstileApi(timeoutMs = TURNSTILE_WAIT_MS) {
  const deadline = Date.now() + timeoutMs;
  while (!window.turnstile?.render) {
    if (Date.now() > deadline) return null;
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  return window.turnstile;
}

async function initializeTurnstile() {
  if (!turnstileContainer) throw new Error('確認欄を表示できませんでした。ページを再読み込みしてください。');
  let sitekey = '';
  try {
    const response = await fetch('/api/config', { cache: 'no-store' });
    const config = response.ok ? await response.json() : {};
    sitekey = String(config.turnstile_site_key || '');
  } catch { sitekey = ''; }
  if (!sitekey) throw new Error('確認欄の設定を取得できませんでした。通信環境を変えて再読み込みしてください。');
  const api = await waitForTurnstileApi();
  if (!api) {
    if (inAppBrowser) { showTurnstileFailure('in_app_browser', { quiet: true }); return; }
    throw new Error('確認欄を読み込めませんでした。アプリ内ブラウザではなくSafariやChromeで開くと表示されます。');
  }
  // 検索画面(app.js)と同じ設定にそろえる。要素をそのまま渡し、失効・再試行は
  // Turnstile側に任せる。セレクタ文字列だと再読み込み時に前の枠を掴んでしまう。
  turnstileWidget = api.render(turnstileContainer, {
    sitekey, theme: 'light', size: 'flexible',
    retry: 'auto', 'retry-interval': 3000,
    'refresh-expired': 'auto', 'refresh-timeout': 'auto',
    callback: token => {
      turnstileToken = token; turnstileFailure = '';
      // 自動確認の途中で「送信」を押していた人は、確認が済んだらそのまま送る（もう一度押させない）。
      if (submitAfterTurnstile) { submitAfterTurnstile = false; form?.requestSubmit?.(); }
    },
    'expired-callback': () => { turnstileToken = ''; },
    'timeout-callback': () => { turnstileToken = ''; },
    'unsupported-callback': () => {
      if (inAppBrowser) showTurnstileFailure('in_app_browser', { quiet: true });
      else showTurnstileFailure('このブラウザは確認欄に対応していません。SafariやChromeで開いてください。');
      return true;
    },
    'error-callback': code => {
      turnstileToken = '';
      if (inAppBrowser) showTurnstileFailure('in_app_browser', { quiet: true });
      else showTurnstileFailure(`確認欄でエラーが発生しました(${String(code || 'unknown').slice(0, 24)})。再読み込みしてください。`);
      return false;
    }
  });
  if (turnstileWidget === undefined) throw new Error('確認欄を表示できませんでした。ページを再読み込みしてください。');
}

initializeTurnstile().catch(error => showTurnstileFailure(error.message));

let inquiryRequestId = crypto.randomUUID();
let inquirySubmitting = false;
form?.addEventListener('submit', async event => {
  event.preventDefault();
  if (inquirySubmitting) return;
  tidyStorefront();
  sendSellerEvent('seller_form_submit_attempt', { content: 'consultation' });
  if (!form.reportValidity()) {
    const invalid = form.querySelector(':invalid');
    sendFormFailure(`browser_validation:${invalid?.name || 'unknown'}`);
    return;
  }
  status.className = 'status';
  // 確認欄が読み込めていない環境では、トークン無しのまま送る。サーバ側で
  // 件数を絞って受け付けるので、問い合わせ口が完全に塞がることはない。
  if (!turnstileToken && !turnstileFailure) {
    status.textContent = '不正送信防止の確認を完了してください。';
    // 2026-10-10: 確認欄が裏で自動確認している最中に押した時は、確認が済み次第そのまま送る。
    submitAfterTurnstile = true;
    sendFormFailure('turnstile_pending');
    return;
  }
  submitAfterTurnstile = false;
  const button = form.querySelector('button[type="submit"]');
  const data = new FormData(form);
  const payload = {
    inquiry_type: data.get('inquiry_type'), organization_type: data.get('organization_type'),
    organization_name: data.get('organization_name'), contact_name: data.get('contact_name'),
    contact_email: data.get('contact_email'), storefront_url: data.get('storefront_url'),
    marketplaces: data.getAll('marketplaces'), monthly_order_range: data.get('monthly_order_range'),
    plan_interest: data.get('plan_interest'), payment_preference: data.get('payment_preference'),
    message: data.get('message'), company_website: data.get('company_website'),
    request_id: inquiryRequestId, privacy_consent: data.get('privacy_consent') === 'on',
    marketing_consent: data.get('marketing_consent') === 'on', turnstile_token: turnstileToken
  };
  inquirySubmitting = true;
  button.disabled = true;
  status.textContent = '送信しています…';
  // A lost response can follow a successful save. Keep the request ID and inputs
  // until an acknowledged receipt, so retry cannot create a second inquiry.
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20000);
  try {
    const response = await fetch('/api/seller-business/inquiries', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload), signal: controller.signal
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result.ok) {
      sendFormFailure(result.error ? String(result.error).toLowerCase() : `http_${response.status}`);
      let message = '受付結果を確認できませんでした。入力内容を残しています。同じ画面でもう一度送信してください。';
      if (result.error === 'TURNSTILE_FAILED') message = '不正送信防止の確認をやり直して、もう一度送信してください。入力内容は残っています。';
      else if (result.error === 'VALIDATION_FAILED') message = '入力内容と必須の同意欄をご確認ください。入力内容は残っています。';
      else if (response.status === 429) message = '送信が混み合っています。時間をおいて同じ画面でもう一度送信してください。入力内容は残っています。';
      status.className = 'status error';
      status.textContent = message;
      return;
    }
    inquiryRequestId = crypto.randomUUID();
    form.reset();
    turnstileToken = '';
    if (turnstileWidget !== null) window.turnstile?.reset(turnstileWidget);
    status.className = 'status success';
    status.textContent = `受付しました。受付番号：${result.inquiry_id || '確認待ち'}。内容を確認後、担当者からご連絡します。`;
  } catch (error) {
    sendFormFailure(error?.name === 'AbortError' ? 'timeout' : 'network');
    status.className = 'status error';
    status.textContent = '受付結果を確認できませんでした。入力内容を残しています。通信環境を確認し、同じ画面でもう一度送信してください。';
  } finally {
    clearTimeout(timeout);
    inquirySubmitting = false;
    button.disabled = false;
    if (!status.classList.contains('success')) {
      turnstileToken = '';
      if (turnstileWidget !== null) window.turnstile?.reset(turnstileWidget);
    }
  }
});

// 2026-10-16: 出品者向けページの実画面（/for-sellers-shots/）が撮れていない・読めないときは、空の枠を出さずに枠ごと外す。
// 掲載見本（listing.jpg）は、まだ撮れていなければ data-fallback（以前の検索結果の画面）に 1 回だけ差し替える。
function dropBrokenRealScreen(img) {
  const fallback = img.getAttribute('data-fallback');
  if (fallback && img.getAttribute('src') !== fallback) {
    img.removeAttribute('data-fallback');
    img.addEventListener('error', () => dropBrokenRealScreen(img), { once: true });
    img.setAttribute('src', fallback);
    return;
  }
  const figure = img.closest('.real-screen, .seller-hero-real, .seller-sample-real');
  if (figure) figure.remove();
}
if (typeof document !== 'undefined' && typeof document.querySelectorAll === 'function') {
  document.querySelectorAll('.real-screen img, .seller-hero-real img, .seller-sample-real img').forEach((img) => {
    if (img.complete && img.naturalWidth === 0) dropBrokenRealScreen(img);
    else img.addEventListener('error', () => dropBrokenRealScreen(img), { once: true });
  });
}

// 2026-10-31 大隆さん OK（改善 2）: 7 日で出品者ページ 15 回・申込ボタン 0 回。スマホでは申込ボタンが 1 画面目に無かった。
// 画面の下に同じ申込ボタンを出す。ほかの申込ボタンかフォームが画面に見えている間は隠す（押した回数は sticky-inquiry で数える）。
const stickyCta = typeof document !== 'undefined' ? document.querySelector('.seller-sticky-cta') : null;
const stickyTargets = stickyCta ? [...document.querySelectorAll('.seller-showcase-hero .hero-actions, .included-cta, #businessForm')] : [];
if (stickyCta && stickyTargets.length && typeof IntersectionObserver === 'function') {
  const visible = new Set();
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (entry.isIntersecting) visible.add(entry.target);
      else visible.delete(entry.target);
    }
    stickyCta.hidden = visible.size > 0;
  });
  stickyTargets.forEach((target) => observer.observe(target));
}

// 2026-09-19 大隆さん指示 §8: LP に「今、HOSHILUで探されています」を実データで出す。
// 架空件数は出さない。公開できる件数（同じ条件を5人以上）に達した需要だけ、検索文ではなく正規化した条件で表示する。
(async () => {
  const box = document.querySelector('#demandNow');
  if (!box) return;
  const escapeHtml = (value) => String(value || '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const notice = (title, text) => { box.innerHTML = `<article><h3>${escapeHtml(title)}</h3><p>${escapeHtml(text)}</p></article>`; };
  // 2026-09-21 指示書 ⑯: 3つの需要（探し中・値下がり待ち・いつものホシル）の実数を LP の先頭に出す。
  // 公開対象がある系統だけ表示する。公開対象ゼロ・集計不能を需要全体のゼロとして見せない。
  const renderTotals = (three) => {
    const strip = document.querySelector('#demandTotals');
    if (!strip) return;
    const lanes = [
      ['探し中', three?.searching, (lane) => `${lane.people}人が待っています`],
      ['値下がり待ち', three?.price_watch, (lane) => `${lane.people}人が待っています`],
      ['いつものホシル', three?.usual, (lane) => `${lane.people}人が継続・30日以内に ${lane.within_30_days}人`]
    ];
    strip.innerHTML = lanes.filter(([, lane]) => lane?.measurable === true && Number(lane.groups) > 0 && Number(lane.people) > 0).map(([label, lane, detail]) => `<div class="demand-total">
      <strong>${escapeHtml(String(lane.groups))}件</strong>
      <span class="demand-total-label">${escapeHtml(label)}（公開対象）</span>
      <span class="demand-total-note">${escapeHtml(detail(lane))}</span>
    </div>`).join('');
  };
  try {
    const response = await fetch('/api/shops/demand/public', { cache: 'no-store' });
    if (!response.ok) throw new Error(`HTTP_${response.status}`);
    const data = await response.json();
    if (data?.ok === false) throw new Error('DEMAND_UNAVAILABLE');
    renderTotals(data?.three_demands);
    const items = Array.isArray(data?.items) ? data.items.slice(0, 6) : [];
    if (!items.length) { notice('公開基準を満たした需要を掲載します', `個人を特定できないよう、同じ条件に${Number(data?.min_people || 5)}人以上が集まった項目だけを表示します。ここに項目がない場合も、HOSHILU全体の需要がゼロという意味ではありません。`); return; }
    box.innerHTML = items.map((item) => `<article><h3>${escapeHtml(item.conditions)}</h3><span class="people">${Number(item.people || 0)}人が探し中</span><span class="state">${item.zero_results > 0 ? `一致商品 0件（${Number(item.zero_results)}回）` : ''}${item.zero_results > 0 && item.near_only > 0 ? '・' : ''}${item.near_only > 0 ? `近い商品だけ（${Number(item.near_only)}回）` : ''}</span></article>`).join('');
  } catch {
    renderTotals(null);
    notice('需要データを読み込めませんでした', '時間をおいて再度お試しください。取得できなかったため、件数は表示していません。');
  }
})();

// Fail closed: do not advertise unverified/off trial conditions.
fetch('/api/seller-pilot/offer',{cache:'no-store'}).then(async r=>r.ok?r.json():null).then(data=>{
  if(data?.enabled&&data.offer_version===AUTO_RENEW_OFFER) {
    document.querySelectorAll('[data-seller-trial-copy]').forEach(el=>{el.textContent=TRIAL_COPY;});
    document.querySelectorAll('script[type="application/ld+json"]').forEach(el=>{el.textContent=el.textContent.replaceAll(TRIAL_PENDING_COPY,TRIAL_COPY);});
  }
}).catch(()=>{});
