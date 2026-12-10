import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const DEFAULT_BASE_URL = 'https://hoshilu.app/';
const REQUIRED_HEALTH_CHECKS = [
  'turnstile_configured',
  'search_input_analysis_configured',
  'ai_chat_configured',
  'amazon_associate_link_configured',
  'rakuten_marketplace_configured',
  'yahoo_shopping_configured',
  'yahoo_request_coordinator_configured'
];
const ASSET_MARKERS = Object.freeze({
  'app.js': ['KNOWLEDGE_HTTP_TIMEOUT_MS', 'SEARCH_DEADLINE_EXCEEDED', 'SEARCH_SUPERSEDED', 'tokenCallbackTimeoutMs', 'maxAttempts', 'takeReadyTurnstileToken', 'hoshilu00-22', 'sponsored nofollow noopener noreferrer', 'emergencyRelatedCategoryRecommendations', "marketplace:'ABCMART_JP'"],
  'ai-search-ui.mjs': ['AI_CHAT_HTTP_TIMEOUT_MS', 'tokenCallbackTimeoutMs'],
  'growth-analytics.mjs': ['SEARCH_WATCHDOG_MS', 'search-execution-started', 'search_dead_end', 'search_degraded', 'marketplace_fallback_click'],
  'ai-search-layout-fix.css': ['result-row-recommended', 'related-category-card', 'overflow-x:auto'],
  'wish-carousel.css': ['share-discovery-actions', 'share-gmail-button', 'grid-column: 1 / -1'],
  'hero-fixes.css': ['.journey-heading h2 span', 'overflow-wrap: anywhere', 'word-break: normal']
});
const REQUIRED_PAGE_SECURITY_HEADERS = Object.freeze([
  'strict-transport-security',
  'content-security-policy',
  'permissions-policy',
  'referrer-policy',
  'x-content-type-options',
  'x-frame-options'
]);

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function responseText(response, label) {
  assert(response?.ok, `${label}:HTTP_${Number(response?.status) || 0}`);
  return response.text();
}

async function responseJson(response, label) {
  const text = await responseText(response, label);
  try { return JSON.parse(text); } catch { throw new Error(`${label}:INVALID_JSON`); }
}

export function criticalAssetPaths(indexHtml = '') {
  const paths = [];
  for (const name of Object.keys(ASSET_MARKERS)) {
    const escaped = name.replaceAll('.', '\\.');
    const match = String(indexHtml).match(new RegExp(`(?:(?:src|href)=["'])(/[^"']*${escaped}\\?v=\\d+)(?:["'])`, 'u'));
    if (match) paths.push(match[1]);
  }
  return paths;
}

function probeRequest(baseUrl, pathname, turnstileToken = '', requestTimeoutMs = 10000) {
  return new Request(new URL(pathname, baseUrl), {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'user-agent': 'HOSHILU-Production-Monitor/1.0' },
    body: JSON.stringify({
      query: 'monitor probe',
      history: [{ role: 'user', content: 'monitor probe' }],
      processing_notice_shown: true,
      session_id: 'monitor_session_20260813',
      turnstile_token: turnstileToken
    }),
    signal: AbortSignal.timeout(requestTimeoutMs)
  });
}

async function checkTraceableValidation(fetcher, baseUrl, pathname, expectedError, checks, turnstileToken = '', requestTimeoutMs = 10000) {
  const response = await fetcher(probeRequest(baseUrl, pathname, turnstileToken, requestTimeoutMs));
  assert(response.status === 400, `${pathname}:EXPECTED_400_GOT_${response.status}`);
  const payload = await response.json();
  assert(payload?.ok === false && payload?.error === expectedError, `${pathname}:VALIDATION_RESPONSE_CHANGED`);
  const headerId = String(response.headers.get('x-request-id') || '');
  assert(headerId.length >= 16 && headerId === String(payload.request_id || ''), `${pathname}:REQUEST_ID_MISSING`);
  checks.push(`${pathname} validation and request ID`);
}

async function checkAnonymousEventIngestion(fetcher, baseUrl, checks, requestTimeoutMs = 10000) {
  const response = await fetcher(new Request(new URL('/api/events', baseUrl), {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'user-agent': 'HOSHILU-Production-Monitor/1.0' },
    body: JSON.stringify({
      event_type: 'landing_view', locale: 'JA',
      source: 'qa_production_monitor', medium: 'qa', campaign: 'reliability_monitor'
    }),
    signal: AbortSignal.timeout(requestTimeoutMs)
  }));
  if (response.status !== 202) {
    // 失敗時は応答本文の先頭だけをログへ残し、原因コード
    // (例: EVENT_STORE_WRITE_FAILED とそのD1エラー概要) を特定できるようにする。
    const detail = String(await response.text().catch(() => '')).replace(/\s+/g, ' ').slice(0, 300);
    assert(false, `/api/events:EXPECTED_202_GOT_${response.status}:${detail}`);
  }
  const payload = await response.json();
  assert(payload?.ok === true, '/api/events:INGESTION_FAILED');
  checks.push('/api/events anonymous QA ingestion');
}

async function checkCanonicalHttpRedirect(fetcher, origin, checks, warnings, requestTimeoutMs = 10000) {
  const source = new URL('/', origin);
  source.protocol = 'http:';
  const target = new URL('/', origin);
  target.protocol = 'https:';
  const response = await fetcher(source, {
    redirect: 'manual',
    headers: { 'user-agent': 'HOSHILU-Production-Monitor/1.0' },
    signal: AbortSignal.timeout(requestTimeoutMs)
  });
  // Some hosted runners transparently upgrade HTTP before fetch() exposes the
  // response. Treat that runner-specific 200 as advisory; HTTPS HSTS remains a
  // required, independently verified response header below.
  if (response.status === 200) {
    warnings.push('HTTP apex redirect: SKIP (runner returned 200 after a transparent upgrade)');
    return;
  }
  assert([301, 308].includes(response.status), `HTTP_APEX_REDIRECT_STATUS:${response.status}`);
  const location = response.headers.get('location');
  assert(location && new URL(location, source).toString() === target.toString(), `HTTP_APEX_REDIRECT_LOCATION:${location || 'missing'}`);
  checks.push('HTTP apex permanently redirects to canonical HTTPS');
}

async function checkNotFoundSemantics(fetcher, origin, checks, nonce, requestTimeoutMs = 10000) {
  const paths = [
    `/__hoshilu-monitor-missing-${nonce}`,
    `/ja/__hoshilu-monitor-missing-${nonce}`,
    `/api/__hoshilu-monitor-missing-${nonce}`
  ];
  for (const pathname of paths) {
    const response = await fetcher(new URL(pathname, origin), {
      redirect: 'manual',
      headers: { 'user-agent': 'HOSHILU-Production-Monitor/1.0' },
      signal: AbortSignal.timeout(requestTimeoutMs)
    });
    assert(response.status === 404, `${pathname}:EXPECTED_404_GOT_${response.status}`);
  }
  checks.push('unknown public, Japanese and API routes return 404');
}

async function checkGuideHub(fetcher, origin, checks, cacheBust, requestTimeoutMs = 10000) {
  const pathname = '/ja/guides';
  const canonical = new URL(pathname, origin).toString();
  const response = await fetcher(new URL(`${pathname}?${cacheBust}`, origin), {
    redirect: 'manual',
    headers: { accept: 'text/html', 'user-agent': 'HOSHILU-Production-Monitor/1.0' },
    signal: AbortSignal.timeout(requestTimeoutMs)
  });
  const html = await responseText(response, pathname);
  assert(html.includes(`<link rel="canonical" href="${canonical}">`), 'GUIDE_HUB_SELF_CANONICAL_MISSING');
  for (const name of REQUIRED_PAGE_SECURITY_HEADERS) {
    assert(String(response.headers.get(name) || '').trim().length > 0, `GUIDE_HUB_SECURITY_HEADER_MISSING:${name}`);
  }

  const head = await fetcher(new URL(pathname, origin), {
    method: 'HEAD',
    redirect: 'manual',
    headers: { accept: 'text/html', 'user-agent': 'HOSHILU-Production-Monitor/1.0' },
    signal: AbortSignal.timeout(requestTimeoutMs)
  });
  assert(head.status === 200, `GUIDE_HUB_HEAD_STATUS:${head.status}`);

  const sitemap = await responseText(await fetcher(new URL(`/sitemap.xml?${cacheBust}`, origin), {
    headers: { accept: 'application/xml', 'user-agent': 'HOSHILU-Production-Monitor/1.0' },
    signal: AbortSignal.timeout(requestTimeoutMs)
  }), '/sitemap.xml');
  assert(sitemap.includes(`<loc>${canonical}</loc>`), 'GUIDE_HUB_SITEMAP_ENTRY_MISSING');
  checks.push('/ja/guides GET/HEAD, self-canonical, sitemap and security headers');
}

// 2026-10-14 大隆さん指示「今後も定期的に更新しながら自動運用。更新するたびにバグチェックして」:
// ホシルの買い物ノート（/media・/media/price-drops）。中身は毎日自動で変わるので、5 分ごとの監視で壊れていないかを見る。
// 壊れている（ページが返らない・価格記録を読めない・作りが崩れた）は失敗、データが少ないだけ（値下がり 0 件・棚 0）は警告。
export function inspectOwnedMediaHtml(html = '', pathname = '/media') {
  const count = (pattern) => (html.match(pattern) || []).length;
  const drops = count(/class="media-drop"/g);
  const images = count(/media-drop-figure"><img /g) + count(/media-tile-figure"><img /g);
  const charts = count(/class="media-spark"/g);
  const tiles = count(/class="media-tile"/g);
  const failures = [];
  const warnings = [];
  if (!/owned-media\.css\?v=\d+/.test(html)) failures.push(`OWNED_MEDIA_STYLESHEET_MISSING:${pathname}`);
  if (!html.includes(`<link rel="canonical" href="https://hoshilu.app${pathname}">`)) failures.push(`OWNED_MEDIA_CANONICAL_MISSING:${pathname}`);
  if (html.includes('価格の記録を読み込めませんでした')) failures.push(`OWNED_MEDIA_PRICE_RECORD_UNAVAILABLE:${pathname}`);
  if (!html.includes('広告（アフィリエイト）を含みます')) failures.push(`OWNED_MEDIA_AD_DISCLOSURE_MISSING:${pathname}`);
  if (!drops && !html.includes('条件に合う大きな値下がりはありませんでした')) failures.push(`OWNED_MEDIA_DROPS_SECTION_BROKEN:${pathname}`);
  if (!drops) warnings.push(`OWNED_MEDIA_NO_DROPS:${pathname}`);
  if ((drops + tiles) && !images) warnings.push(`OWNED_MEDIA_NO_IMAGES:${pathname}`);
  if (drops && !charts) warnings.push(`OWNED_MEDIA_NO_PRICE_HISTORY:${pathname}`);
  if (!tiles) warnings.push(`OWNED_MEDIA_NO_RANKING_SHELVES:${pathname}`);
  return { drops, images, charts, tiles, failures, warnings };
}

async function checkOwnedMedia(fetcher, origin, checks, warnings, cacheBust, requestTimeoutMs = 10000) {
  const summary = [];
  for (const pathname of ['/media', '/media/price-drops']) {
    const response = await fetcher(new URL(`${pathname}?${cacheBust}`, origin), {
      redirect: 'manual',
      headers: { accept: 'text/html', 'user-agent': 'HOSHILU-Production-Monitor/1.0' },
      signal: AbortSignal.timeout(requestTimeoutMs)
    });
    const html = await responseText(response, pathname);
    for (const name of REQUIRED_PAGE_SECURITY_HEADERS) {
      assert(String(response.headers.get(name) || '').trim().length > 0, `OWNED_MEDIA_SECURITY_HEADER_MISSING:${pathname}:${name}`);
    }
    const result = inspectOwnedMediaHtml(html, pathname);
    assert(!result.failures.length, result.failures[0]);
    warnings.push(...result.warnings);
    summary.push(`${pathname} drops=${result.drops} images=${result.images} charts=${result.charts} tiles=${result.tiles}`);
  }
  checks.push(`owned media (${summary.join('; ')})`);
}

async function checkOptionalWww(fetcher, origin, checks, warnings, requestTimeoutMs = 5000) {
  const www = new URL('/', origin);
  www.hostname = `www.${origin.hostname}`;
  try {
    const response = await fetcher(www, {
      redirect: 'manual',
      headers: { 'user-agent': 'HOSHILU-Production-Monitor/1.0' },
      signal: AbortSignal.timeout(Math.min(5000, requestTimeoutMs))
    });
    const location = response.headers.get('location');
    const redirectsToApex = [301, 302, 307, 308].includes(response.status)
      && location
      && new URL(location, www).hostname === origin.hostname;
    if (redirectsToApex) checks.push('www redirects to apex');
    else warnings.push(`www.hoshilu.app: WARNING (HTTP ${response.status}; apex redirect is not configured)`);
  } catch {
    warnings.push('www.hoshilu.app: SKIP (DNS or endpoint unavailable)');
  }
}

export async function inspectProduction({
  baseUrl = DEFAULT_BASE_URL,
  fetcher = fetch,
  expectedIndexHtml = null,
  assetPolicy = 'source',
  requestTimeoutMs = 10000
} = {}) {
  const origin = new URL(baseUrl);
  const checks = [];
  const fetchTimeoutMs = Math.max(10, Math.min(30000, Number(requestTimeoutMs) || 10000));
  const warnings = [];
  assert(['source', 'live'].includes(assetPolicy), `ASSET_POLICY_INVALID:${assetPolicy}`);

  // 2026-12-07: 点検のアクセスは ?qa=1 を付けて KPI（人の数）から外す。
  const cacheBust = `qa=1&monitor=${Date.now()}`;
  const nonce = `${Date.now().toString(36)}-${crypto.randomUUID()}`;
  await checkCanonicalHttpRedirect(fetcher, origin, checks, warnings, fetchTimeoutMs);
  await checkOptionalWww(fetcher, origin, checks, warnings, fetchTimeoutMs);
  const health = await responseJson(await fetcher(new URL(`/health?${cacheBust}`, origin), {
    headers: { accept: 'application/json', 'user-agent': 'HOSHILU-Production-Monitor/1.0' },
    signal: AbortSignal.timeout(fetchTimeoutMs)
  }), '/health');
  assert(health.ok === true, 'HEALTH_NOT_OK');
  for (const name of REQUIRED_HEALTH_CHECKS) assert(health?.checks?.[name] === true, `HEALTH_CHECK_FALSE:${name}`);
  checks.push(`/health ok (${REQUIRED_HEALTH_CHECKS.length} critical integrations)`);

  const productionHtml = await responseText(await fetcher(new URL(`/?${cacheBust}`, origin), {
    headers: { accept: 'text/html', 'user-agent': 'HOSHILU-Production-Monitor/1.0' },
    signal: AbortSignal.timeout(fetchTimeoutMs)
  }), '/');
  assert(
    productionHtml.includes('Amazonのアソシエイトとして、HOSHILUは適格販売により収入を得ています。'),
    'AMAZON_ASSOCIATE_DISCLOSURE_MISSING'
  );
  checks.push('Amazon Associate disclosure is current');
  const sourceIndex = assetPolicy === 'live'
    ? productionHtml
    : expectedIndexHtml ?? await readFile(new URL('../public/index.html', import.meta.url), 'utf8');
  const expectedAssets = criticalAssetPaths(sourceIndex);
  assert(expectedAssets.length === Object.keys(ASSET_MARKERS).length,
    `${assetPolicy === 'live' ? 'LIVE' : 'LOCAL'}_CRITICAL_ASSET_VERSION_MISSING`);
  for (const path of expectedAssets) {
    assert(productionHtml.includes(path), `PRODUCTION_ASSET_VERSION_MISMATCH:${path}`);
    const asset = await responseText(await fetcher(new URL(path, origin), {
      headers: { accept: '*/*', 'user-agent': 'HOSHILU-Production-Monitor/1.0' },
      signal: AbortSignal.timeout(fetchTimeoutMs)
    }), path);
    assert(asset.length > 1000, `PRODUCTION_ASSET_TOO_SMALL:${path}`);
    const name = Object.keys(ASSET_MARKERS).find((candidate) => path.includes(candidate));
    assert(name, `PRODUCTION_ASSET_MARKERS_UNKNOWN:${path}`);
    for (const marker of ASSET_MARKERS[name]) assert(asset.includes(marker), `PRODUCTION_ASSET_MARKER_MISSING:${name}:${marker}`);
  }
  checks.push(`critical assets current (${expectedAssets.join(', ')})`);

  await checkNotFoundSemantics(fetcher, origin, checks, nonce, fetchTimeoutMs);
  await checkGuideHub(fetcher, origin, checks, cacheBust, fetchTimeoutMs);
  await checkOwnedMedia(fetcher, origin, checks, warnings, cacheBust, fetchTimeoutMs);

  const capabilities = await responseJson(await fetcher(new URL(`/api/ranking-capabilities?${cacheBust}`, origin), {
    headers: { accept: 'application/json', 'user-agent': 'HOSHILU-Production-Monitor/1.0' },
    signal: AbortSignal.timeout(fetchTimeoutMs)
  }), '/api/ranking-capabilities');
  assert(capabilities.ok === true && Array.isArray(capabilities.marketplaces), 'RANKING_CAPABILITIES_INVALID');
  assert(capabilities.marketplaces.length === 13, `RANKING_MARKETPLACE_COUNT:${capabilities.marketplaces.length}`);
  const yahoo = capabilities.marketplaces.find((item) => item.marketplace_id === 'YAHOO_JP');
  assert(yahoo?.status === 'available' && yahoo?.ranking_mode === 'native_api', 'YAHOO_RANKING_NOT_AVAILABLE');
  checks.push('13-mall registry and Yahoo! native ranking');

  await checkTraceableValidation(fetcher, origin, '/api/ai-chat', 'TURNSTILE_VERIFICATION_FAILED', checks, 'hoshilu-production-monitor-invalid-token', fetchTimeoutMs);
  // 2026-09-24: /api/knowledge は文字だけならトークン無しでも上限付きで検索が走る（src/tokenless-search.mjs）。
  // 空トークンで叩くと本物の検索が1回走り、その日の上限も1枠使うので、無効なトークンで検証の入口だけ確かめる。
  await checkTraceableValidation(fetcher, origin, '/api/knowledge', 'TURNSTILE_VERIFICATION_FAILED', checks, 'hoshilu-production-monitor-invalid-token', fetchTimeoutMs);
  await checkAnonymousEventIngestion(fetcher, origin, checks, fetchTimeoutMs);
  return { ok: true, checked_at: new Date().toISOString(), checks, warnings, expected_assets: expectedAssets };
}

export async function runProductionMonitor(options = {}) {
  const attempts = Math.max(1, Math.min(5, Number(options.attempts) || 1));
  const retryMs = Math.max(100, Math.min(30000, Number(options.retryMs) || 5000));
  const deadlineMs = Math.max(10000, Math.min(180000, Number(options.deadlineMs) || 90000));
  const deadlineAt = Date.now() + deadlineMs;
  let lastError;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    if (Date.now() >= deadlineAt) throw lastError || new Error('PRODUCTION_MONITOR_DEADLINE');
    try {
      return await inspectProduction(options);
    } catch (error) {
      lastError = error;
      if (attempt < attempts && Date.now() + retryMs < deadlineAt) await new Promise((resolve) => setTimeout(resolve, retryMs));
    }
  }
  throw lastError;
}

function cliOptions(argv) {
  const value = (name, fallback) => {
    const index = argv.indexOf(name);
    return index >= 0 ? argv[index + 1] : fallback;
  };
  return {
    baseUrl: value('--base-url', process.env.HOSHILU_PRODUCTION_URL || DEFAULT_BASE_URL),
    assetPolicy: value('--asset-policy', process.env.HOSHILU_MONITOR_ASSET_POLICY || 'source'),
    attempts: Number(value('--attempts', process.env.HOSHILU_MONITOR_ATTEMPTS || 1)),
    retryMs: Number(value('--retry-ms', process.env.HOSHILU_MONITOR_RETRY_MS || 5000)),
    deadlineMs: Number(value('--deadline-ms', process.env.HOSHILU_MONITOR_DEADLINE_MS || 90000))
  };
}

async function main() {
  try {
    const result = await runProductionMonitor(cliOptions(process.argv.slice(2)));
    const summary = [
      `## HOSHILU production monitor: PASS`, '', `Checked: ${result.checked_at}`,
      ...result.checks.map((item) => `- ${item}`),
      ...result.warnings.map((item) => `- ${item}`), ''
    ].join('\n');
    console.log(summary);
    if (process.env.GITHUB_STEP_SUMMARY) await import('node:fs/promises').then(({ appendFile }) => appendFile(process.env.GITHUB_STEP_SUMMARY, summary));
  } catch (error) {
    const message = String(error?.message || error);
    const summary = `## HOSHILU production monitor: FAIL\n\n- ${message}\n`;
    console.error(summary);
    if (process.env.GITHUB_STEP_SUMMARY) await import('node:fs/promises').then(({ appendFile }) => appendFile(process.env.GITHUB_STEP_SUMMARY, summary));
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
