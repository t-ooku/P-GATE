import { authorizeAdminRequest } from './admin-auth.mjs';
import { socialPublisherReadiness } from './social-publisher.mjs';
import { kpiExclusionSummarySql, kpiSql, normalizeKpiExclusion } from './kpi-human-filter.mjs';

const PLATFORMS = ['X', 'INSTAGRAM', 'TIKTOK'];
const SCHEDULES = Object.freeze({
  X: '毎日20:15（22歳設定v2 AI女優リール。20:00の非動画枠は追加投稿）',
  INSTAGRAM: '毎日20:15（22歳設定v2 AI女優リール）',
  TIKTOK: '未接続'
});
const SOURCE_BY_PLATFORM = Object.freeze({ X: 'x', INSTAGRAM: 'instagram', TIKTOK: 'tiktok' });
const FUNNEL_EVENTS = Object.freeze([
  'landing_view', 'search_started', 'search_completed', 'search_failed', 'ai_result_clicked',
  'ranking_result_clicked', 'price_comparison_opened', 'marketplace_click', 'returning_visit'
]);
const emptyFunnel = () => Object.fromEntries(FUNNEL_EVENTS.map(event => [event, 0]));
const VALUE_EVENT_SQL = "'ai_result_clicked','ranking_result_clicked','price_comparison_opened','wish_saved','continuous_search_saved','share_started','marketplace_click'";
const IDENTITY_INELIGIBLE_EVENT_SQL = "'continuous_search_enabled','search_backend_failed','search_provider_degraded','search_client_degraded'";
// Keep the management dashboard on the user journey it reports.  In September 2026,
// crawler-generated shop_viewed rows flooded the event table; scanning unrelated event
// types made the authenticated 30-day dashboard time out even though the KPI rows were
// intact.  The event_type + occurred_at index can serve this allow-list directly.
const BUSINESS_EVENT_SQL = [
  'landing_view', 'search_started', 'search_completed', 'search_failed', 'search_dead_end',
  'ai_result_clicked', 'ranking_result_clicked', 'price_comparison_opened', 'wish_saved',
  'continuous_search_saved', 'share_started', 'marketplace_click', 'member_registered',
  'target_price_watch_set', 'continuous_search_enabled', 'search_backend_failed',
  'search_provider_degraded', 'search_client_degraded',
  // 2026-12-24 大隆さん「商品ページからも数える」: 今の主な流れは リール・トップの棚 → 商品ページ → 購入先 で、検索を通らない
  // （直近 7 日の購入先クリック 4 回はすべて商品ページから・検索した訪問は 0）。商品発見・モール送客は
  // 「検索成功 か 商品ページを開いた」訪問で数え、検索だけの数は search_value_sessions / search_outbound_sessions に残す。
  'product_detail_view'
].map(value => `'${value}'`).join(',');
const SEARCH_INPUT_EVENTS = Object.freeze({
  search_input_text: ['TEXT', 'attempts'],
  search_input_screenshot: ['SCREENSHOT', 'attempts'],
  search_input_camera: ['CAMERA', 'attempts'],
  search_input_social_url: ['SOCIAL_URL', 'attempts'],
  search_input_text_screenshot: ['TEXT_SCREENSHOT', 'attempts'],
  search_input_text_camera: ['TEXT_CAMERA', 'attempts'],
  search_input_text_social_url: ['TEXT_SOCIAL_URL', 'attempts'],
  search_input_screenshot_social_url: ['SCREENSHOT_SOCIAL_URL', 'attempts'],
  search_input_camera_social_url: ['CAMERA_SOCIAL_URL', 'attempts'],
  search_input_text_screenshot_social_url: ['TEXT_SCREENSHOT_SOCIAL_URL', 'attempts'],
  search_input_text_camera_social_url: ['TEXT_CAMERA_SOCIAL_URL', 'attempts'],
  search_completed_text: ['TEXT', 'completed'],
  search_completed_screenshot: ['SCREENSHOT', 'completed'],
  search_completed_camera: ['CAMERA', 'completed'],
  search_completed_social_url: ['SOCIAL_URL', 'completed'],
  search_completed_text_screenshot: ['TEXT_SCREENSHOT', 'completed'],
  search_completed_text_camera: ['TEXT_CAMERA', 'completed'],
  search_completed_text_social_url: ['TEXT_SOCIAL_URL', 'completed'],
  search_completed_screenshot_social_url: ['SCREENSHOT_SOCIAL_URL', 'completed'],
  search_completed_camera_social_url: ['CAMERA_SOCIAL_URL', 'completed'],
  search_completed_text_screenshot_social_url: ['TEXT_SCREENSHOT_SOCIAL_URL', 'completed'],
  search_completed_text_camera_social_url: ['TEXT_CAMERA_SOCIAL_URL', 'completed'],
  search_outbound_text: ['TEXT', 'outbound'],
  search_outbound_screenshot: ['SCREENSHOT', 'outbound'],
  search_outbound_camera: ['CAMERA', 'outbound'],
  search_outbound_social_url: ['SOCIAL_URL', 'outbound'],
  search_outbound_text_screenshot: ['TEXT_SCREENSHOT', 'outbound'],
  search_outbound_text_camera: ['TEXT_CAMERA', 'outbound'],
  search_outbound_text_social_url: ['TEXT_SOCIAL_URL', 'outbound'],
  search_outbound_screenshot_social_url: ['SCREENSHOT_SOCIAL_URL', 'outbound'],
  search_outbound_camera_social_url: ['CAMERA_SOCIAL_URL', 'outbound'],
  search_outbound_text_screenshot_social_url: ['TEXT_SCREENSHOT_SOCIAL_URL', 'outbound'],
  search_outbound_text_camera_social_url: ['TEXT_CAMERA_SOCIAL_URL', 'outbound']
});
const SEARCH_INPUT_EVENT_SQL = Object.keys(SEARCH_INPUT_EVENTS).map(value => `'${value}'`).join(',');
const ANNUAL_TRAFFIC_TARGET = Object.freeze({
  start_at: '2026-08-13T15:00:00.000Z',
  end_at: '2027-08-13T15:00:00.000Z',
  visitors: 1_000_000,
  daily_pace: 2740,
  monthly_pace: 83334
});
const CODEX_KPI_COUNT_KEYS = Object.freeze([
  'visitors', 'repeat_visitors', 'sessions', 'landing_sessions', 'search_sessions',
  'completed_search_sessions', 'failed_search_sessions', 'value_sessions',
  'comparison_sessions', 'outbound_sessions', 'wish_sessions',
  'continuous_search_save_sessions', 'continuous_search_enabled_count',
  'share_sessions', 'registration_sessions', 'watch_set_sessions', 'watch_set_count',
  'events', 'identity_eligible_events', 'identified_events'
]);
const CODEX_KPI_RATE_KEYS = Object.freeze([
  'visit_to_search', 'visit_to_watch_set', 'search_completion', 'search_failure', 'value_realization',
  'comparison_reach', 'marketplace_outbound', 'repeat_visitor', 'registration',
  'tracking_coverage'
]);
const SOCIAL_QUEUE_STATUSES = Object.freeze([
  'APPROVED', 'PUBLISHING', 'PUBLISHED', 'FAILED', 'CANCELLED', 'REVIEW_REQUIRED'
]);

function noStoreJson(value, init = {}) {
  const headers = new Headers(init.headers);
  headers.set('cache-control', 'no-store');
  headers.set('x-content-type-options', 'nosniff');
  return Response.json(value, { ...init, headers });
}

const safeCount = value => Math.max(0, Math.round(Number(value || 0)));
// 2026-12-24: 該当なし（SQL の AVG が NULL）を 0 秒と出していた（Number(null) は 0）。該当なしは null のまま（画面は「—」）
const safeNumber = value => value === null || value === undefined || value === '' ? null : Number.isFinite(Number(value)) ? Math.max(0, Number(value)) : null;
const percentage = (numerator, denominator) => denominator > 0
  ? Math.round((numerator / denominator) * 1000) / 10 : null;
const iso = value => new Date(value).toISOString();
const shiftDays = (value, days) => new Date(new Date(value).getTime() + days * 86400000);

const SESSION_METRICS_SQL = `WITH base AS (
  SELECT visitor_id,session_id,event_type,traffic_class,occurred_at
  FROM growth_events
  WHERE event_type IN (${BUSINESS_EVENT_SQL})
    AND occurred_at>=?1 AND occurred_at<?2 AND traffic_class<>'QA' /*HUMAN*/
), session_flags AS (
  SELECT session_id,
    MAX(CASE WHEN event_type='landing_view' THEN 1 ELSE 0 END) AS landed,
    MAX(CASE WHEN event_type='search_started' THEN 1 ELSE 0 END) AS searched,
    MAX(CASE WHEN event_type='search_completed' THEN 1 ELSE 0 END) AS completed,
    MAX(CASE WHEN event_type='product_detail_view' THEN 1 ELSE 0 END) AS product,
    MAX(CASE WHEN event_type IN ('search_failed','search_dead_end') THEN 1 ELSE 0 END) AS failed,
    MAX(CASE WHEN event_type IN (${VALUE_EVENT_SQL}) THEN 1 ELSE 0 END) AS valued,
    MAX(CASE WHEN event_type='price_comparison_opened' THEN 1 ELSE 0 END) AS compared,
    MAX(CASE WHEN event_type='marketplace_click' THEN 1 ELSE 0 END) AS outbound,
    MAX(CASE WHEN event_type IN ('wish_saved','continuous_search_saved') THEN 1 ELSE 0 END) AS wished,
    MAX(CASE WHEN event_type='continuous_search_saved' THEN 1 ELSE 0 END) AS continuous_search_saved,
    MAX(CASE WHEN event_type='share_started' THEN 1 ELSE 0 END) AS shared,
    MAX(CASE WHEN event_type='member_registered' THEN 1 ELSE 0 END) AS registered,
    MAX(CASE WHEN event_type='target_price_watch_set' THEN 1 ELSE 0 END) AS watch_set,
    MAX(CASE WHEN traffic_class='ATTRIBUTED' THEN 1 ELSE 0 END) AS attributed,
    MIN(CASE WHEN event_type='search_started' THEN occurred_at END) AS search_at,
    MIN(CASE WHEN event_type='search_completed' THEN occurred_at END) AS completed_at,
    MIN(CASE WHEN event_type IN (${VALUE_EVENT_SQL}) THEN occurred_at END) AS value_at
  FROM base WHERE session_id<>'' GROUP BY session_id
), visitor_flags AS (
  SELECT visitor_id,COUNT(DISTINCT session_id) AS session_count
  FROM base WHERE visitor_id<>'' GROUP BY visitor_id
)
SELECT
  (SELECT COUNT(*) FROM visitor_flags) AS visitors,
  (SELECT COUNT(*) FROM visitor_flags WHERE session_count>=2) AS repeat_visitors,
  COUNT(*) AS sessions,
  SUM(landed) AS landing_sessions,
  SUM(searched) AS search_sessions,
  SUM(CASE WHEN searched=1 AND completed=1 THEN 1 ELSE 0 END) AS completed_search_sessions,
  SUM(CASE WHEN searched=1 AND failed=1 THEN 1 ELSE 0 END) AS failed_search_sessions,
  SUM(product) AS product_sessions,
  SUM(CASE WHEN completed=1 OR product=1 THEN 1 ELSE 0 END) AS found_sessions,
  SUM(CASE WHEN completed=1 AND valued=1 THEN 1 ELSE 0 END) AS search_value_sessions,
  SUM(CASE WHEN (completed=1 OR product=1) AND valued=1 THEN 1 ELSE 0 END) AS value_sessions,
  SUM(CASE WHEN completed=1 AND compared=1 THEN 1 ELSE 0 END) AS comparison_sessions,
  SUM(CASE WHEN (completed=1 OR product=1) AND outbound=1 THEN 1 ELSE 0 END) AS outbound_sessions,
  SUM(CASE WHEN completed=1 AND outbound=1 THEN 1 ELSE 0 END) AS search_outbound_sessions,
  SUM(CASE WHEN completed=1 AND wished=1 THEN 1 ELSE 0 END) AS wish_sessions,
  SUM(continuous_search_saved) AS continuous_search_save_sessions,
  (SELECT COUNT(*) FROM base WHERE event_type='continuous_search_enabled') AS continuous_search_enabled_count,
  SUM(CASE WHEN completed=1 AND shared=1 THEN 1 ELSE 0 END) AS share_sessions,
  SUM(CASE WHEN landed=1 AND registered=1 THEN 1 ELSE 0 END) AS registration_sessions,
  SUM(watch_set) AS watch_set_sessions,
  (SELECT COUNT(*) FROM base WHERE event_type='target_price_watch_set') AS watch_set_count,
  SUM(attributed) AS attributed_sessions,
  ROUND(AVG(CASE WHEN search_at IS NOT NULL AND completed_at>=search_at
    THEN (julianday(completed_at)-julianday(search_at))*86400 END),1) AS avg_search_seconds,
  ROUND(AVG(CASE WHEN completed=1 AND search_at IS NOT NULL AND value_at>=search_at
    THEN (julianday(value_at)-julianday(search_at))*86400 END),1) AS avg_value_seconds,
  (SELECT COUNT(*) FROM base) AS events,
  (SELECT COUNT(*) FROM base WHERE event_type NOT IN (${IDENTITY_INELIGIBLE_EVENT_SQL})) AS identity_eligible_events,
  (SELECT COUNT(*) FROM base WHERE event_type NOT IN (${IDENTITY_INELIGIBLE_EVENT_SQL})
    AND visitor_id<>'' AND session_id<>'') AS identified_events,
  (SELECT MAX(occurred_at) FROM base) AS last_event_at
FROM session_flags`;

const SOURCE_BREAKDOWN_SQL = `WITH base AS (
  SELECT visitor_id,session_id,event_type,source,medium
  FROM growth_events WHERE event_type IN (${BUSINESS_EVENT_SQL})
    AND occurred_at>=?1 AND occurred_at<?2 AND traffic_class<>'QA' /*HUMAN*/ AND session_id<>''
), sessions AS (
  SELECT session_id,MAX(visitor_id) AS visitor_id,
    COALESCE(NULLIF(MAX(source),''),'DIRECT') AS source,
    COALESCE(NULLIF(MAX(medium),''),'NONE') AS medium,
    MAX(CASE WHEN event_type='search_started' THEN 1 ELSE 0 END) AS searched,
    MAX(CASE WHEN event_type='search_completed' THEN 1 ELSE 0 END) AS completed,
    MAX(CASE WHEN event_type='product_detail_view' THEN 1 ELSE 0 END) AS product,
    MAX(CASE WHEN event_type IN (${VALUE_EVENT_SQL}) THEN 1 ELSE 0 END) AS valued,
    MAX(CASE WHEN event_type='marketplace_click' THEN 1 ELSE 0 END) AS outbound,
    MAX(CASE WHEN event_type='target_price_watch_set' THEN 1 ELSE 0 END) AS watch_set
  FROM base GROUP BY session_id
)
SELECT source,medium,COUNT(*) AS sessions,
  COUNT(DISTINCT CASE WHEN visitor_id<>'' THEN visitor_id END) AS visitors,
  SUM(searched) AS search_sessions,
  SUM(CASE WHEN searched=1 AND completed=1 THEN 1 ELSE 0 END) AS completed_search_sessions,
  SUM(CASE WHEN completed=1 OR product=1 THEN 1 ELSE 0 END) AS found_sessions,
  SUM(CASE WHEN (completed=1 OR product=1) AND valued=1 THEN 1 ELSE 0 END) AS value_sessions,
  SUM(CASE WHEN (completed=1 OR product=1) AND outbound=1 THEN 1 ELSE 0 END) AS outbound_sessions,
  SUM(watch_set) AS watch_set_sessions
FROM sessions GROUP BY source,medium
ORDER BY value_sessions DESC,outbound_sessions DESC,sessions DESC LIMIT 10`;

// 2026-09-03 §17: モール別に「出た」「押された」を並べる。表示(marketplace_shown)
// は2026-09-03に計測を開始したため、それ以前の期間は impressions が0になる。
// 0を「表示されなかった」と読み違えないよう、クリック率は表示が1件以上ある
// 場合だけ算出し、無い場合は null(未計測)を返す。
const MARKETPLACE_BREAKDOWN_SQL = `SELECT marketplace,
    COUNT(DISTINCT CASE WHEN event_type='marketplace_click' THEN session_id END) AS outbound_sessions,
    COUNT(DISTINCT CASE WHEN event_type='marketplace_shown' THEN session_id END) AS shown_sessions,
    SUM(CASE WHEN event_type='marketplace_click' THEN 1 ELSE 0 END) AS clicks,
    SUM(CASE WHEN event_type='marketplace_shown' THEN 1 ELSE 0 END) AS impressions
  FROM growth_events WHERE occurred_at>=?1 AND occurred_at<?2 AND traffic_class<>'QA' /*HUMAN*/
  AND event_type IN ('marketplace_click','marketplace_shown') AND marketplace<>'' AND session_id<>''
  GROUP BY marketplace ORDER BY outbound_sessions DESC,impressions DESC,marketplace ASC LIMIT 15`;

const DAILY_SQL = `WITH sessions AS (
  SELECT substr(occurred_at,1,10) AS day,session_id,MAX(visitor_id) AS visitor_id,
    MAX(CASE WHEN event_type='search_started' THEN 1 ELSE 0 END) AS searched,
    MAX(CASE WHEN event_type='search_completed' THEN 1 ELSE 0 END) AS completed,
    MAX(CASE WHEN event_type='product_detail_view' THEN 1 ELSE 0 END) AS product,
    MAX(CASE WHEN event_type IN (${VALUE_EVENT_SQL}) THEN 1 ELSE 0 END) AS valued,
    MAX(CASE WHEN event_type='marketplace_click' THEN 1 ELSE 0 END) AS outbound
  FROM growth_events WHERE event_type IN (${BUSINESS_EVENT_SQL})
    AND occurred_at>=?1 AND occurred_at<?2 AND traffic_class<>'QA' /*HUMAN*/ AND session_id<>''
  GROUP BY substr(occurred_at,1,10),session_id
)
SELECT day,COUNT(DISTINCT CASE WHEN visitor_id<>'' THEN visitor_id END) AS visitors,
  SUM(searched) AS search_sessions,
  SUM(CASE WHEN (completed=1 OR product=1) AND valued=1 THEN 1 ELSE 0 END) AS value_sessions,
  SUM(CASE WHEN (completed=1 OR product=1) AND outbound=1 THEN 1 ELSE 0 END) AS outbound_sessions
FROM sessions GROUP BY day ORDER BY day`;

// 指示書 §33: 「検索 → モール到達」の時間とタップ数(2026-09-03)。
// セッションごとに最初の search_started から最初の marketplace_click までの
// 秒数と、その間の操作回数(候補タップ・価格比較・モールタップ)を出す。
// タップ1回 = 本命候補の直下の導線からそのままモールへ(P0-1 の実測)。
const SEARCH_TO_MALL_SQL = `WITH base AS (
  SELECT session_id,event_type,occurred_at FROM growth_events
  WHERE occurred_at>=?1 AND occurred_at<?2 AND traffic_class<>'QA' /*HUMAN*/ AND session_id<>''
    AND event_type IN ('search_started','marketplace_click','ai_result_clicked','price_comparison_opened')
), anchors AS (
  SELECT session_id,
    MIN(CASE WHEN event_type='search_started' THEN occurred_at END) AS search_at
  FROM base GROUP BY session_id
), reached AS (
  SELECT anchors.session_id,anchors.search_at,MIN(base.occurred_at) AS mall_at
  FROM anchors JOIN base ON base.session_id=anchors.session_id
  WHERE base.event_type='marketplace_click' AND anchors.search_at IS NOT NULL AND base.occurred_at>=anchors.search_at
  GROUP BY anchors.session_id
)
SELECT reached.session_id,
  ROUND((julianday(reached.mall_at)-julianday(reached.search_at))*86400,1) AS seconds,
  (SELECT COUNT(*) FROM base WHERE base.session_id=reached.session_id
    AND base.event_type IN ('ai_result_clicked','price_comparison_opened')
    AND base.occurred_at>=reached.search_at AND base.occurred_at<reached.mall_at) + 1 AS taps
FROM reached ORDER BY reached.mall_at DESC LIMIT 2000`;

const SEARCH_INPUT_MIX_SQL = `WITH typed AS (
    SELECT event_type,SUBSTR(event_id,1,71) AS execution_key
    FROM growth_events WHERE occurred_at>=?1 AND occurred_at<?2 AND traffic_class<>'QA' /*HUMAN*/
      AND event_type IN (${SEARCH_INPUT_EVENT_SQL})
      AND event_id LIKE 'search_%'
  ), attempts AS (
    SELECT DISTINCT execution_key FROM typed WHERE event_type LIKE 'search_input_%'
  )
  SELECT typed.event_type,COUNT(DISTINCT typed.execution_key) AS searches
  FROM typed JOIN attempts USING(execution_key) GROUP BY typed.event_type`;

function normalizedMetrics(row = {}) {
  const fields = [
    'visitors', 'repeat_visitors', 'sessions', 'landing_sessions', 'search_sessions',
    'completed_search_sessions', 'failed_search_sessions', 'value_sessions',
    'product_sessions', 'found_sessions', 'search_value_sessions', 'search_outbound_sessions',
    'comparison_sessions', 'outbound_sessions', 'wish_sessions', 'continuous_search_save_sessions',
    'continuous_search_enabled_count', 'share_sessions',
    'registration_sessions', 'watch_set_sessions', 'watch_set_count',
    'attributed_sessions', 'events', 'identity_eligible_events', 'identified_events'
  ];
  const metrics = Object.fromEntries(fields.map(field => [field, safeCount(row[field])]));
  return {
    ...metrics,
    avg_search_seconds: safeNumber(row.avg_search_seconds),
    avg_value_seconds: safeNumber(row.avg_value_seconds),
    last_event_at: row.last_event_at || '',
    rates: {
      visit_to_search: percentage(metrics.search_sessions, metrics.landing_sessions),
      search_completion: percentage(metrics.completed_search_sessions, metrics.search_sessions),
      search_failure: percentage(metrics.failed_search_sessions, metrics.search_sessions),
      // 分母は「検索成功 か 商品ページを開いた」訪問（2026-12-24）
      value_realization: percentage(metrics.value_sessions, metrics.found_sessions),
      comparison_reach: percentage(metrics.comparison_sessions, metrics.completed_search_sessions),
      marketplace_outbound: percentage(metrics.outbound_sessions, metrics.found_sessions),
      repeat_visitor: percentage(metrics.repeat_visitors, metrics.visitors),
      registration: percentage(metrics.registration_sessions, metrics.landing_sessions),
      // 2026-09-06 大隆さん指示（§27）: 訪問→Watch Set率。内部・テスト会員の登録は
      // traffic_class='QA' で書くので、この分母・分子の両方から自動的に外れる。
      visit_to_watch_set: percentage(metrics.watch_set_sessions, metrics.landing_sessions),
      attributed_sessions: percentage(metrics.attributed_sessions, metrics.sessions),
      tracking_coverage: percentage(metrics.identified_events, metrics.identity_eligible_events)
    }
  };
}

function fillDaily(start, end, rows = []) {
  const byDay = new Map(rows.map(row => [row.day, row]));
  const daily = [];
  for (let cursor = new Date(start); cursor < end; cursor = shiftDays(cursor, 1)) {
    const day = cursor.toISOString().slice(0, 10);
    const row = byDay.get(day) || {};
    daily.push({ day, visitors: safeCount(row.visitors), search_sessions: safeCount(row.search_sessions),
      value_sessions: safeCount(row.value_sessions), outbound_sessions: safeCount(row.outbound_sessions) });
  }
  return daily;
}

// 2026-12-17 受信箱 2026-12-17-cowork-product-reels-threads.md §4: 同じ流入元が種類（medium）違いで 2 行に分かれていた
// （threads の参照元由来と utm 由来など）。数え方は変えず、表示の前に流入元ごとに 1 行へ足し合わせる。
function sourceRows(rows = []) {
  const merged = new Map();
  for (const row of rows) {
    const source = String(row.source || 'DIRECT').toLowerCase();
    const medium = String(row.medium || 'NONE').toLowerCase();
    const current = merged.get(source);
    if (!current) { merged.set(source, { ...row, source, medium }); continue; }
    for (const field of ['visitors', 'sessions', 'search_sessions', 'completed_search_sessions', 'value_sessions', 'outbound_sessions', 'watch_set_sessions']) {
      current[field] = safeCount(current[field]) + safeCount(row[field]);
    }
    if (!current.medium.split('+').includes(medium)) current.medium = `${current.medium}+${medium}`;
  }
  return [...merged.values()].map(row => ({
    source: String(row.source || 'DIRECT').toLowerCase(),
    medium: String(row.medium || 'NONE').toLowerCase(),
    visitors: safeCount(row.visitors), sessions: safeCount(row.sessions),
    search_sessions: safeCount(row.search_sessions), completed_search_sessions: safeCount(row.completed_search_sessions),
    value_sessions: safeCount(row.value_sessions),
    outbound_sessions: safeCount(row.outbound_sessions),
    // 流入元ごとの「希望価格を入れた人」。どのチャネルが本命の行動に繋がったかを見る。
    watch_set_sessions: safeCount(row.watch_set_sessions),
    watch_set_rate: percentage(safeCount(row.watch_set_sessions), safeCount(row.sessions)),
    value_rate: percentage(safeCount(row.value_sessions), safeCount(row.found_sessions ?? row.completed_search_sessions))
  }));
}

function marketplaceRows(rows = []) {
  return rows.map(row => {
    const impressions = safeCount(row.impressions);
    const clicks = safeCount(row.clicks);
    return {
      marketplace: String(row.marketplace || ''),
      outbound_sessions: safeCount(row.outbound_sessions),
      shown_sessions: safeCount(row.shown_sessions),
      impressions,
      clicks,
      // 表示の実測が無いモールは率を作らない(推測値を実数として出さない)。
      click_rate: impressions > 0 ? percentage(clicks, impressions) : null
    };
  });
}

function searchInputMix(rows = []) {
  const types = [...new Set(Object.values(SEARCH_INPUT_EVENTS).map(([type]) => type))];
  const performance = Object.fromEntries(types.map(type => [type, { attempts: 0, completed: 0, outbound: 0 }]));
  for (const row of rows) {
    const [type, stage] = SEARCH_INPUT_EVENTS[String(row.event_type || '')] || [];
    if (type && stage) performance[type][stage] = safeCount(row.searches);
  }
  const counts = Object.fromEntries(types.map(type => [type, performance[type].attempts]));
  const total = Object.values(counts).reduce((sum, value) => sum + value, 0);
  for (const type of types) {
    const row = performance[type];
    row.mix_rate = percentage(row.attempts, total);
    row.success_rate = percentage(row.completed, row.attempts);
    row.outbound_rate = percentage(row.outbound, row.attempts);
    row.attempt_to_outbound_rate = percentage(row.outbound, row.attempts);
  }
  return {
    total_searches: total,
    rate_definition: '構成比=受理検索内、成功率=成功÷受理、送客CVR=送客した検索÷受理（同一検索の複数クリックは1件）',
    counts,
    rates: Object.fromEntries(types.map(type => [type, performance[type].mix_rate])),
    performance
  };
}

function searchToMall(rows = []) {
  const seconds = rows.map(row => Number(row.seconds)).filter(value => Number.isFinite(value) && value >= 0).sort((a, b) => a - b);
  const taps = rows.map(row => safeCount(row.taps)).filter(value => value > 0);
  const quantile = (values, q) => values.length ? values[Math.min(values.length - 1, Math.floor(values.length * q))] : null;
  const average = values => values.length ? Math.round(values.reduce((sum, value) => sum + value, 0) / values.length * 10) / 10 : null;
  const oneTap = taps.filter(value => value === 1).length;
  return {
    definition: '検索開始から最初のモール遷移まで（QA除外、セッション単位）。タップ=候補タップ・価格比較・モールタップの合計、1タップ=本命候補からそのままモールへ',
    sessions: rows.length,
    median_seconds: quantile(seconds, 0.5),
    p90_seconds: quantile(seconds, 0.9),
    avg_seconds: average(seconds),
    avg_taps: average(taps),
    one_tap_sessions: oneTap,
    one_tap_rate: percentage(oneTap, taps.length)
  };
}

function comparison(current, previous) {
  const countKeys = ['visitors', 'sessions', 'search_sessions', 'completed_search_sessions', 'value_sessions', 'outbound_sessions'];
  const rateKeys = ['visit_to_search', 'search_completion', 'search_failure', 'value_realization', 'marketplace_outbound', 'repeat_visitor'];
  return {
    counts: Object.fromEntries(countKeys.map(key => [key, previous[key] > 0
      ? Math.round(((current[key] - previous[key]) / previous[key]) * 1000) / 10
      : current[key] > 0 ? null : 0])),
    rates: Object.fromEntries(rateKeys.map(key => [key,
      current.rates[key] === null || previous.rates[key] === null ? null
        : Math.round((current.rates[key] - previous.rates[key]) * 10) / 10]))
  };
}

function improvementInsights(current, previous, sources) {
  if (!current.events) return [{ tone: 'info', title: '計測開始待ち', detail: '本番イベントが届くと、改善優先順位を自動表示します。' }];
  const insights = [];
  if ((current.rates.tracking_coverage ?? 0) < 90) {
    insights.push({ tone: 'warning', title: '計測データを先に整える',
      detail: `匿名ID付与率は${current.rates.tracking_coverage ?? 0}%です。率の判断は90%以上になってから行います。` });
  }
  if (current.search_sessions < 20) {
    insights.push({ tone: 'info', title: '判断保留', detail: `検索セッションは${current.search_sessions}件です。まず20件以上を集め、率より実数と不具合を確認します。` });
  } else {
    const stages = [
      { title: '訪問と検索開始の併有', from: current.landing_sessions, to: current.search_sessions, rate: current.rates.visit_to_search },
      { title: '検索開始と成功の併有', from: current.search_sessions, to: current.completed_search_sessions, rate: current.rates.search_completion },
      { title: '検索成功と商品発見の併有', from: current.completed_search_sessions, to: current.value_sessions, rate: current.rates.value_realization },
      { title: '商品発見とモール送客の併有', from: current.value_sessions, to: current.outbound_sessions,
        rate: percentage(current.outbound_sessions, current.value_sessions) }
    ].filter(stage => stage.from > 0);
    const largest = stages.sort((a, b) => (b.from - b.to) - (a.from - a.to))[0];
    if (largest) insights.push({ tone: 'action', title: `最優先：${largest.title}`,
      detail: `${largest.from}件中${largest.to}件が次段階と同一セッション、未併有${Math.max(0, largest.from - largest.to)}件（併有率${largest.rate ?? 0}%）。発生順序は未保証です。` });
  }
  const rateDeltas = comparison(current, previous).rates;
  const regressions = [
    ['検索開始率', rateDeltas.visit_to_search], ['検索成功率', rateDeltas.search_completion],
    ['価値到達率', rateDeltas.value_realization], ['モール送客率', rateDeltas.marketplace_outbound]
  ].filter(([, delta]) => delta !== null && delta <= -5).sort((a, b) => a[1] - b[1]);
  if (regressions[0]) insights.push({ tone: 'danger', title: `${regressions[0][0]}が悪化`,
    detail: `直前期間より${Math.abs(regressions[0][1])}ポイント低下しています。変更履歴と流入元を確認してください。` });
  const best = sources.filter(row => row.search_sessions >= 3).sort((a, b) => b.value_rate - a.value_rate)[0];
  if (best) insights.push({ tone: 'success', title: `質の高い流入：${best.source}`,
    detail: `${best.search_sessions}検索、価値到達率${best.value_rate ?? 0}%です。量を増やせるか検証します。` });
  return insights.slice(0, 4);
}

async function periodSummary(env, now, days) {
  const end = new Date(now);
  const start = shiftDays(end, -days);
  const previousStart = shiftDays(start, -days);
  // 2026-12-07: 主表示は「人（推定）」（src/kpi-human-filter.mjs の条件で機械・点検を除外）。今の値（全部）は all_current に残す。
  const human = sql => kpiSql(sql, BUSINESS_EVENT_SQL);
  const statements = [
    env.PRODUCT_DB.prepare(human(SESSION_METRICS_SQL)).bind(iso(start), iso(end)),
    env.PRODUCT_DB.prepare(human(SESSION_METRICS_SQL)).bind(iso(previousStart), iso(start)),
    env.PRODUCT_DB.prepare(human(SOURCE_BREAKDOWN_SQL)).bind(iso(start), iso(end)),
    env.PRODUCT_DB.prepare(human(MARKETPLACE_BREAKDOWN_SQL)).bind(iso(start), iso(end)),
    env.PRODUCT_DB.prepare(human(DAILY_SQL)).bind(iso(start), iso(end)),
    env.PRODUCT_DB.prepare(human(SEARCH_INPUT_MIX_SQL)).bind(iso(start), iso(end)),
    env.PRODUCT_DB.prepare(human(SEARCH_TO_MALL_SQL)).bind(iso(start), iso(end)),
    env.PRODUCT_DB.prepare(kpiSql(SESSION_METRICS_SQL, BUSINESS_EVENT_SQL, { human: false })).bind(iso(start), iso(end)),
    env.PRODUCT_DB.prepare(kpiExclusionSummarySql(BUSINESS_EVENT_SQL)).bind(iso(start), iso(end))
  ];
  const results = typeof env.PRODUCT_DB.batch === 'function'
    ? await env.PRODUCT_DB.batch(statements)
    : await Promise.all([statements[0].first(), statements[1].first(), statements[2].all(), statements[3].all(), statements[4].all(), statements[5].all(), statements[6].all(), statements[7].first(), statements[8].first()]);
  const first = result => Array.isArray(result?.results) ? result.results[0] || {} : result || {};
  const rows = result => Array.isArray(result?.results) ? result.results : [];
  const current = normalizedMetrics(first(results[0]));
  const previous = normalizedMetrics(first(results[1]));
  const sources = sourceRows(rows(results[2]));
  const marketplaces = marketplaceRows(rows(results[3]));
  return {
    days, start_at: iso(start), end_at: iso(end), current, previous,
    basis: 'HUMAN_ESTIMATED',
    all_current: normalizedMetrics(first(results[7])),
    excluded: normalizeKpiExclusion(first(results[8])),
    comparison: comparison(current, previous),
    daily: fillDaily(start, end, rows(results[4])), sources, marketplaces,
    search_input_mix: searchInputMix(rows(results[5])),
    search_to_mall: searchToMall(rows(results[6])),
    insights: improvementInsights(current, previous, sources)
  };
}

async function businessKpiSummary(env, now) {
  let registeredMembers = 0;
  try {
    const row = await env.PRODUCT_DB.prepare(`SELECT COUNT(DISTINCT destination.member_id) AS total
      FROM member_notification_destinations destination
      WHERE destination.verified_at<>'' AND destination.channel IN ('LINE','EMAIL')
      AND NOT EXISTS (
        SELECT 1 FROM member_notification_destinations alias
        WHERE alias.member_id=destination.member_id AND alias.channel='IDENTITY_ALIAS' AND alias.verified_at<>''
      )`).first();
    registeredMembers = safeCount(row?.total);
  } catch {}
  try {
    const [period7d, period30d] = await Promise.all([
      periodSummary(env, now, 7), periodSummary(env, now, 30)
    ]);
    const annualTraffic = await env.PRODUCT_DB.prepare(`SELECT COUNT(DISTINCT visitor_id) AS visitors
      FROM growth_events WHERE event_type='landing_view' AND occurred_at>=?1 AND occurred_at<?2
      AND traffic_class<>'QA' AND visitor_id<>''`)
      .bind(ANNUAL_TRAFFIC_TARGET.start_at, ANNUAL_TRAFFIC_TARGET.end_at).first();
    const annualVisitors = safeCount(annualTraffic?.visitors);
    return {
      status: 'READY', north_star: '商品発見セッション', registered_members: registeredMembers,
      definition: '検索成功と商品・ランキング・価格比較・お気に入り・共有・モール送客のいずれかが同一セッションにある重複なしセッション（モール送客を含む、発生順序は未保証）',
      annual_traffic_goal: {
        ...ANNUAL_TRAFFIC_TARGET,
        metric: 'QAアクセスを除く匿名ユニーク訪問者',
        actual_visitors: annualVisitors,
        remaining_visitors: Math.max(0, ANNUAL_TRAFFIC_TARGET.visitors - annualVisitors),
        progress_percent: Math.round((annualVisitors / ANNUAL_TRAFFIC_TARGET.visitors) * 10000) / 100
      },
      search_input_mix: { '7d': period7d.search_input_mix, '30d': period30d.search_input_mix },
      periods: { '7d': period7d, '30d': period30d }
    };
  } catch (error) {
    console.error(JSON.stringify({ event: 'promotion_kpi_query_failed', error: String(error?.message || error).slice(0, 120) }));
    return { status: 'UNAVAILABLE', error: 'KPI_DATA_UNAVAILABLE', registered_members: registeredMembers, periods: {} };
  }
}

function codexMetricSet(metrics = {}) {
  return {
    counts: Object.fromEntries(CODEX_KPI_COUNT_KEYS.map(key => [key, safeCount(metrics[key])])),
    rates_percent: Object.fromEntries(CODEX_KPI_RATE_KEYS.map(key => [key,
      metrics.rates?.[key] === null || metrics.rates?.[key] === undefined
        ? null : safeNumber(metrics.rates[key])])),
    avg_search_seconds: safeNumber(metrics.avg_search_seconds),
    avg_value_seconds: safeNumber(metrics.avg_value_seconds),
    last_event_at: String(metrics.last_event_at || '')
  };
}

function codexPeriod(period = {}) {
  const performance = period.search_input_mix?.performance || {};
  return {
    start_at: String(period.start_at || ''),
    end_at: String(period.end_at || ''),
    // 2026-12-07: current/previous は「人（推定）」。全部（機械・点検を含む今までの値）と除いた件数を並べる。
    basis: String(period.basis || 'HUMAN_ESTIMATED'),
    current: codexMetricSet(period.current),
    previous: codexMetricSet(period.previous),
    all_current: codexMetricSet(period.all_current),
    excluded: {
      auto_visitors: safeCount(period.excluded?.auto_visitors),
      auto_sessions: safeCount(period.excluded?.auto_sessions),
      probe_sessions: safeCount(period.excluded?.probe_sessions)
    },
    change_percent: {
      counts: Object.fromEntries(CODEX_KPI_COUNT_KEYS
        .filter(key => Object.hasOwn(period.comparison?.counts || {}, key))
        .map(key => [key, period.comparison.counts[key]])),
      rates_points: Object.fromEntries(CODEX_KPI_RATE_KEYS
        .filter(key => Object.hasOwn(period.comparison?.rates || {}, key))
        .map(key => [key, period.comparison.rates[key]]))
    },
    search_input: Object.fromEntries(Object.keys(SEARCH_INPUT_EVENTS)
      .map(key => SEARCH_INPUT_EVENTS[key][0]).filter((value, index, values) => values.indexOf(value) === index)
      .map(type => [type, {
        attempts: safeCount(performance[type]?.attempts),
        completed: safeCount(performance[type]?.completed),
        outbound: safeCount(performance[type]?.outbound),
        mix_rate_percent: safeNumber(performance[type]?.mix_rate),
        success_rate_percent: safeNumber(performance[type]?.success_rate),
        outbound_rate_percent: safeNumber(performance[type]?.outbound_rate)
      }]))
  };
}

function codexPriority(period = {}) {
  const counts = period.current?.counts || {};
  const rates = period.current?.rates_percent || {};
  if ((rates.tracking_coverage ?? 0) < 90) {
    return { status: 'HOLD', code: 'MEASUREMENT_COVERAGE',
      evidence: { actual_percent: rates.tracking_coverage ?? 0, required_percent: 90 } };
  }
  if ((counts.search_sessions || 0) < 20) {
    return { status: 'HOLD', code: 'SAMPLE_GATHERING',
      evidence: { search_sessions: counts.search_sessions || 0, required_search_sessions: 20 } };
  }
  const stages = [
    ['VISIT_TO_SEARCH', counts.landing_sessions, counts.search_sessions, rates.visit_to_search],
    ['SEARCH_COMPLETION', counts.search_sessions, counts.completed_search_sessions, rates.search_completion],
    ['VALUE_REALIZATION', counts.completed_search_sessions, counts.value_sessions, rates.value_realization],
    ['MARKETPLACE_OUTBOUND', counts.value_sessions, counts.outbound_sessions,
      percentage(counts.outbound_sessions, counts.value_sessions)]
  ].filter(([, from]) => from > 0)
    .map(([code, from, to, rate]) => {
      const unpaired = Math.max(0, from - to);
      return { code, from, to, lost: unpaired, unpaired, rate_percent: rate,
        definition: 'same-session co-occurrence; event order not guaranteed' };
    })
    .sort((left, right) => right.unpaired - left.unpaired);
  const priority = stages[0];
  return priority
    ? { status: 'ACTION', code: priority.code, evidence: priority }
    : { status: 'HOLD', code: 'NO_FUNNEL_SAMPLE', evidence: {} };
}

async function codexSocialKpis(env, now) {
  const since = shiftDays(now, -7).toISOString();
  const [queueResult, funnelResult] = await Promise.all([
    env.PRODUCT_DB.prepare(`SELECT platform,status,COUNT(*) AS total,
      MAX(CASE WHEN status='PUBLISHED' THEN published_at ELSE '' END) AS last_published_at
      FROM social_post_queue GROUP BY platform,status`).all(),
    env.PRODUCT_DB.prepare(`SELECT LOWER(source) AS source,event_type,COUNT(*) AS total
      FROM growth_events WHERE occurred_at>=?1 AND traffic_class='ATTRIBUTED'
      AND LOWER(source) IN ('x','instagram','tiktok')
      AND event_type IN ('landing_view','search_started','search_completed','search_failed',
        'ai_result_clicked','ranking_result_clicked','price_comparison_opened','marketplace_click','returning_visit')
      GROUP BY LOWER(source),event_type`).bind(since).all()
  ]);
  const channels = new Map(PLATFORMS.map(platform => [platform, {
    queue: Object.fromEntries(SOCIAL_QUEUE_STATUSES.map(status => [status.toLowerCase(), 0])),
    last_published_at: '', funnel_7d: emptyFunnel()
  }]));
  for (const row of queueResult.results || []) {
    const channel = channels.get(String(row.platform || ''));
    const status = String(row.status || '');
    if (!channel || !SOCIAL_QUEUE_STATUSES.includes(status)) continue;
    channel.queue[status.toLowerCase()] = safeCount(row.total);
    if (status === 'PUBLISHED') channel.last_published_at = String(row.last_published_at || '');
  }
  for (const row of funnelResult.results || []) {
    const platform = PLATFORMS.find(value => SOURCE_BY_PLATFORM[value] === String(row.source || '').toLowerCase());
    const channel = channels.get(platform);
    if (channel && FUNNEL_EVENTS.includes(row.event_type)) channel.funnel_7d[row.event_type] = safeCount(row.total);
  }
  return Object.fromEntries(PLATFORMS.map(platform => {
    const channel = channels.get(platform);
    return [platform, {
      ...channel,
      rates_percent_7d: {
        visit_to_search: percentage(channel.funnel_7d.search_started, channel.funnel_7d.landing_view),
        search_completion: percentage(channel.funnel_7d.search_completed, channel.funnel_7d.search_started),
        marketplace_outbound: percentage(channel.funnel_7d.marketplace_click, channel.funnel_7d.search_completed)
      }
    }];
  }));
}

export async function codexKpiSnapshotSummary(env, now = new Date()) {
  const generatedAt = new Date(now);
  if (!env.PRODUCT_DB || !Number.isFinite(generatedAt.getTime())) {
    throw new Error('CODEX_KPI_INPUT_INVALID');
  }
  const [business, social] = await Promise.all([
    businessKpiSummary(env, generatedAt), codexSocialKpis(env, generatedAt)
  ]);
  if (business.status !== 'READY') throw new Error('CODEX_KPI_DATA_UNAVAILABLE');
  const periods = {
    '7d': codexPeriod(business.periods['7d']),
    '30d': codexPeriod(business.periods['30d'])
  };
  return {
    schema: 'hoshilu.codex-kpi.aggregate.v1',
    generated_at: generatedAt.toISOString(),
    privacy: {
      scope: 'AGGREGATE_ONLY',
      personal_data: false,
      raw_search_text: false,
      raw_event_ids: false,
      post_text_or_ids: false,
      arbitrary_utm_values: false
    },
    north_star: {
      code: 'PRODUCT_DISCOVERY_SESSIONS',
      actual_7d: periods['7d'].current.counts.value_sessions,
      actual_30d: periods['30d'].current.counts.value_sessions
    },
    annual_anonymous_visitors: {
      target: safeCount(business.annual_traffic_goal.visitors),
      actual: safeCount(business.annual_traffic_goal.actual_visitors),
      remaining: safeCount(business.annual_traffic_goal.remaining_visitors),
      progress_percent: safeNumber(business.annual_traffic_goal.progress_percent),
      daily_pace_target: safeCount(business.annual_traffic_goal.daily_pace),
      monthly_pace_target: safeCount(business.annual_traffic_goal.monthly_pace)
    },
    registered_members: safeCount(business.registered_members),
    periods,
    social,
    improvement_priority: codexPriority(periods['7d'])
  };
}

async function socialPromotionSummary(env, now) {
  const warnings = [];
  const query = async (label, operation, fallback = { results: [] }) => {
    try { return await operation(); } catch (error) {
      warnings.push(label);
      console.error(JSON.stringify({ event: 'promotion_social_query_failed', query: label,
        error: String(error?.message || error).slice(0, 120) }));
      return fallback;
    }
  };
  const queue = await query('queue_counts', () => env.PRODUCT_DB.prepare(`SELECT platform,status,COUNT(*) AS total,
    MAX(CASE WHEN status='PUBLISHED' THEN published_at ELSE '' END) AS last_published_at
    FROM social_post_queue GROUP BY platform,status ORDER BY platform,status`).all());
  const upcoming = await query('upcoming_posts', () => env.PRODUCT_DB.prepare(`SELECT post_id,platform,caption,scheduled_at,status
    FROM social_post_queue WHERE status IN ('APPROVED','PUBLISHING') AND scheduled_at>=?1
    ORDER BY scheduled_at ASC LIMIT 30`).bind(now.toISOString()).all());
  const recent = await query('recent_posts', () => env.PRODUCT_DB.prepare(`SELECT post_id,platform,caption,scheduled_at,published_at,
    status,external_post_id,last_error FROM social_post_queue
    WHERE status IN ('PUBLISHED','FAILED') ORDER BY updated_at DESC LIMIT 30`).all());
  const since = shiftDays(now, -7).toISOString();
  const funnelResult = await query('social_funnel', () => env.PRODUCT_DB.prepare(`SELECT LOWER(source) AS source,event_type,COUNT(*) AS total
    FROM growth_events WHERE occurred_at>=?1 AND traffic_class='ATTRIBUTED'
    AND LOWER(source) IN ('x','instagram','tiktok') GROUP BY LOWER(source),event_type`).bind(since).all());
  const readiness = socialPublisherReadiness(env);
  const grouped = new Map(PLATFORMS.map(platform => [platform, {
    platform, configured: Boolean(readiness[platform]), schedule: SCHEDULES[platform],
    counts: { approved: 0, publishing: 0, published: 0, failed: 0, cancelled: 0, review_required: 0 },
    next: null, recent: [], last_published_at: '', funnel_7d: emptyFunnel(),
    funnel_rates_7d: { search_completion: null, comparison_reach: null, marketplace_outbound: null }
  }]));
  for (const row of queue.results || []) {
    const channel = grouped.get(row.platform);
    if (!channel) continue;
    channel.counts[String(row.status || '').toLowerCase()] = safeCount(row.total);
    if (row.last_published_at > channel.last_published_at) channel.last_published_at = row.last_published_at;
  }
  for (const row of upcoming.results || []) {
    const channel = grouped.get(row.platform);
    if (channel && !channel.next) channel.next = row;
  }
  for (const row of recent.results || []) {
    const channel = grouped.get(row.platform);
    if (channel && channel.recent.length < 5) channel.recent.push(row);
  }
  for (const row of funnelResult.results || []) {
    const platform = PLATFORMS.find(value => SOURCE_BY_PLATFORM[value] === String(row.source || '').toLowerCase());
    const channel = grouped.get(platform);
    if (channel && FUNNEL_EVENTS.includes(row.event_type)) channel.funnel_7d[row.event_type] = safeCount(row.total);
  }
  for (const channel of grouped.values()) {
    const funnel = channel.funnel_7d;
    channel.funnel_rates_7d = {
      search_completion: percentage(funnel.search_completed, funnel.search_started),
      comparison_reach: percentage(funnel.price_comparison_opened, funnel.search_completed),
      marketplace_outbound: percentage(funnel.marketplace_click, funnel.search_completed)
    };
  }
  return { warnings, channels: PLATFORMS.map(platform => grouped.get(platform)) };
}

// 2026-09-17 第2指示書 §18: KPI ダッシュボードを「経営KPI／検索品質／SHOP・Seller／流入・販促」に分ける。
// 検索品質と SHOP・Seller は growth_events の回数（QA 除外、検索文なし）と需要テーブルの件数だけ。推定売上・CV は出さない（§23）。
const TAB_EVENT_TYPES = Object.freeze([
  'search_started', 'search_completed', 'search_failed', 'search_dead_end', 'search_degraded',
  'result_confirmed', 'result_rejected', 'wish_saved', 'continuous_search_saved', 'target_price_watch_set', 'notification_opened',
  'shop_search_completed', 'shop_demand_saved', 'shop_demand_matched',
  'shop_viewed', 'shop_followed', 'shop_unfollowed', 'coupon_clicked', 'seller_landing_view', 'seller_cta_clicked',
  // 2026-10-10: Seller 相談フォームの段階（入力開始・送信を押した・失敗）。受付件数は seller_business_inquiries が正本。
  'seller_form_started', 'seller_form_submit_attempt', 'seller_form_failed',
  // 2026-09-18 大隆さん指示 P1（SHOP 強化と KPI の接続）: 横断検索開始率の分母
  'landing_view',
  // 2026-10-02 指示書「今ほしい人が買うためのサービス」§12: 購入導線（検索→商品詳細→購入先クリック）
  'product_detail_view', 'marketplace_click', 'price_comparison_opened'
]);
const TAB_EVENT_SQL = `SELECT event_type,campaign,content,COUNT(*) AS total FROM growth_events
  WHERE occurred_at>=?1 AND occurred_at<?2 AND traffic_class<>'QA'
  AND event_type IN (${TAB_EVENT_TYPES.map(value => `'${value}'`).join(',')})
  GROUP BY event_type,campaign,content`;

// 2026-12-21 週次 PDCA（A1）: 検索成功率が 100% を超えていた（開始 14・成功 15）。回数どうしで割っていたため、
// 開始の記録が無い成功（SNS から来た時の自動検索・再試行など）があると超える。率は「検索を始めた訪問のうち成功した訪問」で出し、
// 開始の記録が無い成功は別に数えて見えるようにする（同じ訪問の中の発生順は見ない）。
const SEARCH_SESSION_SQL = `WITH s AS (SELECT session_id,
    MAX(CASE WHEN event_type='search_started' THEN 1 ELSE 0 END) AS started,
    MAX(CASE WHEN event_type='search_completed' THEN 1 ELSE 0 END) AS completed,
    MAX(CASE WHEN event_type IN ('search_failed','search_dead_end') THEN 1 ELSE 0 END) AS failed
  FROM growth_events WHERE occurred_at>=?1 AND occurred_at<?2 AND traffic_class<>'QA' AND session_id<>''
    AND event_type IN ('search_started','search_completed','search_failed','search_dead_end')
  GROUP BY session_id)
SELECT COALESCE(SUM(started),0) AS started_sessions,
  COALESCE(SUM(CASE WHEN started=1 AND completed=1 THEN 1 ELSE 0 END),0) AS completed_sessions,
  COALESCE(SUM(CASE WHEN started=1 AND failed=1 THEN 1 ELSE 0 END),0) AS failed_sessions,
  COALESCE(SUM(CASE WHEN started=0 AND completed=1 THEN 1 ELSE 0 END),0) AS completed_without_start_sessions
FROM s`;
async function searchSessions(env, start, end) {
  try {
    const row = await env.PRODUCT_DB.prepare(SEARCH_SESSION_SQL).bind(iso(start), iso(end)).first();
    return { started: safeCount(row?.started_sessions), completed: safeCount(row?.completed_sessions), failed: safeCount(row?.failed_sessions), completed_without_start: safeCount(row?.completed_without_start_sessions) };
  } catch {
    return null;
  }
}
// 率は訪問の単位。訪問の数が取れない時だけ回数で出し、それでも 100% を超えないようにする
export function searchCompletionRates(counts = {}, sessions = null) {
  if (sessions) {
    return {
      completion_rate: percentage(sessions.completed, sessions.started),
      failure_rate: percentage(sessions.failed, sessions.started),
      search_sessions: sessions.started, completed_search_sessions: sessions.completed,
      completed_without_start_sessions: sessions.completed_without_start
    };
  }
  const started = counts.started || 0;
  return {
    completion_rate: percentage(Math.min(counts.completed || 0, started), started),
    failure_rate: percentage(Math.min(counts.failed || 0, started), started),
    search_sessions: null, completed_search_sessions: null, completed_without_start_sessions: null
  };
}

function tabCounts(rows = []) {
  const byType = {};
  const byCampaign = {};
  const byContent = {};
  for (const row of rows) {
    const type = String(row.event_type || '');
    const total = safeCount(row.total);
    byType[type] = (byType[type] || 0) + total;
    const campaign = String(row.campaign || '').toUpperCase();
    const content = String(row.content || '');
    if (campaign) { byCampaign[type] = byCampaign[type] || {}; byCampaign[type][campaign] = (byCampaign[type][campaign] || 0) + total; }
    if (content) { byContent[type] = byContent[type] || {}; byContent[type][content] = (byContent[type][content] || 0) + total; }
  }
  return { byType, byCampaign, byContent };
}

function searchQualityPeriod(counts, sessions = null) {
  const c = counts.byType;
  const started = c.search_started || 0;
  const completed = c.search_completed || 0;
  const failed = (c.search_failed || 0) + (c.search_dead_end || 0);
  const confirmed = c.result_confirmed || 0;
  const rejected = c.result_rejected || 0;
  return {
    search_started: started, search_completed: completed, search_failed: failed, search_degraded: c.search_degraded || 0,
    ...searchCompletionRates({ started, completed, failed }, sessions),
    result_confirmed: confirmed, result_rejected: rejected, rejected_rate: percentage(rejected, confirmed + rejected),
    wish_saved: c.wish_saved || 0, continuous_search_saved: c.continuous_search_saved || 0,
    target_price_watch_set: c.target_price_watch_set || 0, notification_opened: c.notification_opened || 0
  };
}

function shopSellerPeriod(counts) {
  const c = counts.byType;
  const states = counts.byCampaign.shop_search_completed || {};
  const savedBy = counts.byContent.shop_demand_saved || {};
  const searches = c.shop_search_completed || 0;
  return {
    shop_searches: searches,
    shop_search_exact: states.EXACT || 0, shop_search_near: states.NEAR || 0, shop_search_none: states.NONE || 0,
    zero_result_rate: percentage(states.NONE || 0, searches),
    demand_saved: c.shop_demand_saved || 0, demand_saved_member: savedBy.member || 0, demand_saved_guest: savedBy.guest || 0,
    demand_to_search_rate: percentage(c.shop_demand_saved || 0, (states.NONE || 0) + (states.NEAR || 0)),
    demand_matched: c.shop_demand_matched || 0,
    shop_viewed: c.shop_viewed || 0, shop_followed: c.shop_followed || 0, shop_unfollowed: c.shop_unfollowed || 0, coupon_clicked: c.coupon_clicked || 0,
    seller_landing_view: c.seller_landing_view || 0, seller_cta_clicked: c.seller_cta_clicked || 0,
    seller_cta_rate: percentage(c.seller_cta_clicked || 0, c.seller_landing_view || 0),
    seller_form_started: c.seller_form_started || 0, seller_form_submit_attempt: c.seller_form_submit_attempt || 0,
    seller_form_failed: c.seller_form_failed || 0,
    // 2026-09-18 大隆さん指示 P1: 追加 KPI（計測できる範囲だけ。推定値は出さない）
    //   横断検索開始率 = SHOP 横断検索 ÷ 着地（landing_view、クローラ除外は着地側の判定に従う）
    //   完全一致率・近似商品率 = 横断検索のうち EXACT / NEAR
    //   0件→ホシっとく率 = 0件の検索から保存された需要 ÷ 0件の検索（従来の demand_to_search_rate は近い・0件の合算）
    //   後日マッチ率 = 一致して通知 ÷ 需要保存
    //   ショップをホシる率 = ホシる ÷ ショップ閲覧
    //   未計測（イベント未実装）: 商品→ショップ遷移率、マッチ通知→再訪率
    landing_view: c.landing_view || 0,
    shop_search_start_rate: percentage(searches, c.landing_view || 0),
    exact_rate: percentage(states.EXACT || 0, searches),
    near_rate: percentage(states.NEAR || 0, searches),
    zero_to_demand_rate: percentage((counts.byCampaign.shop_demand_saved || {}).NONE || 0, states.NONE || 0),
    demand_match_rate: percentage(c.shop_demand_matched || 0, c.shop_demand_saved || 0),
    shop_follow_rate: percentage(c.shop_followed || 0, c.shop_viewed || 0)
  };
}

// 2026-10-02 指示書「今ほしい人が買うためのサービス」§12: 購入導線。
// 訪問 → 検索 → 商品詳細 → 購入先クリック。回数と、計測できる率だけ。購入成果は推定しない。
// 商品詳細の入口（content）: search＝検索結果カード / buzz＝BUZZ カード / 空＝直接・不明。
// 購入先クリックは 2 系統: ブラウザのイベント（marketplace_click, content=product_detail）と、/go を実際に通った件数（outbound_commerce_events, source_marketplace=PRODUCT_DETAIL）。
function buyFunnelPeriod(counts, outbound = {}, sessions = null) {
  const c = counts.byType;
  const detailBy = counts.byContent.product_detail_view || {};
  const clickBy = counts.byContent.marketplace_click || {};
  const detailViews = c.product_detail_view || 0;
  const detailFromSearch = detailBy.search || 0;
  const detailFromBuzz = detailBy.buzz || 0;
  const detailClicks = clickBy.product_detail || 0;
  return {
    landing_view: c.landing_view || 0,
    search_started: c.search_started || 0,
    search_completed: c.search_completed || 0,
    search_completion_rate: searchCompletionRates({ started: c.search_started || 0, completed: c.search_completed || 0 }, sessions).completion_rate,
    price_comparison_opened: c.price_comparison_opened || 0,
    product_detail_view: detailViews,
    product_detail_from_search: detailFromSearch,
    product_detail_from_buzz: detailFromBuzz,
    // 検索→商品詳細到達率: 検索成功のうち、検索結果から商品詳細を開いた割合
    search_to_detail_rate: percentage(detailFromSearch, c.search_completed || 0),
    marketplace_click: c.marketplace_click || 0,
    detail_marketplace_click: detailClicks,
    // 商品詳細→購入先クリック率
    detail_to_click_rate: percentage(detailClicks, detailViews),
    // /go を実際に通った件数（サーバー側の記録）
    detail_outbound_go: outbound.detail ?? null,
    outbound_go_total: outbound.total ?? null,
    detail_outbound_go_browser: outbound.detail_browser ?? null,
    outbound_go_total_browser: outbound.total_browser ?? null,
    // 訪問→購入先クリック（全体）
    landing_to_click_rate: percentage(c.marketplace_click || 0, c.landing_view || 0)
  };
}

async function outboundByPeriod(env, start, end) {
  try {
    // 2026-12-28（バックログ A2）: ブラウザの印（Sec-Fetch）があった通過を分けて数える。印の記録は 12/28 から（それより前は全部「印あり」の扱い）
    const rows = (await env.PRODUCT_DB.prepare(`SELECT source_marketplace, event_type, COUNT(*) AS total FROM outbound_commerce_events
      WHERE occurred_at>=?1 AND occurred_at<?2 GROUP BY source_marketplace, event_type`).bind(iso(start), iso(end)).all())?.results || [];
    let total = 0; let detail = 0; let detailBrowser = 0; let totalBrowser = 0;
    for (const row of rows) {
      const n = safeCount(row.total);
      const browser = String(row.event_type || '') !== 'OUTBOUND_COMMERCE_CLICK_NO_BROWSER_SIGNAL';
      total += n; if (browser) totalBrowser += n;
      if (String(row.source_marketplace) === 'PRODUCT_DETAIL') { detail += n; if (browser) detailBrowser += n; }
    }
    return { total, detail, detail_browser: detailBrowser, total_browser: totalBrowser };
  } catch { return { total: null, detail: null, detail_browser: null, total_browser: null }; }
}

// 価格記録の進み具合（§5）: 行数・商品数・記録開始日。表が無ければ null（未計測）。
async function priceRecordingStock(env) {
  try {
    const row = await env.PRODUCT_DB.prepare(`SELECT COUNT(*) AS rows, COUNT(DISTINCT record_key) AS products, MIN(observed_date) AS since, MAX(observed_date) AS latest FROM price_observations`).first();
    return { rows: safeCount(row?.rows), products: safeCount(row?.products), since: row?.since || null, latest: row?.latest || null };
  } catch { return { rows: null, products: null, since: null, latest: null }; }
}

async function tabPeriods(env, now) {
  const out = {};
  for (const days of [7, 30]) {
    const end = new Date(now);
    const start = shiftDays(end, -days);
    const result = await env.PRODUCT_DB.prepare(TAB_EVENT_SQL).bind(iso(start), iso(end)).all();
    out[`${days}d`] = { days, start_at: iso(start), end_at: iso(end), counts: tabCounts(result?.results || []), outbound: await outboundByPeriod(env, start, end), sessions: await searchSessions(env, start, end) };
  }
  return out;
}

// 2026-12-18 受信箱 2026-12-18-cowork-home-reel-shelf.md: トップの「Instagramで紹介中」の棚。
// 見えた・押した（Instagram から来た人とそれ以外）と、棚から開いた商品ページ・購入先クリック（utm_medium=home_reel_shelf）。
const REEL_SHELF_SQL = `SELECT event_type,CASE WHEN lower(source)='instagram' THEN 'instagram' ELSE 'other' END AS arrival,COUNT(*) AS total
  FROM growth_events WHERE occurred_at>=?1 AND occurred_at<?2 AND traffic_class<>'QA'
  AND (event_type IN ('home_reel_shelf_view','home_reel_shelf_click')
    OR (medium='home_reel_shelf' AND event_type IN ('product_detail_view','marketplace_click')))
  GROUP BY event_type,arrival`;
export function reelShelfPeriod(rows = []) {
  const out = { view_instagram: 0, view_other: 0, click_instagram: 0, click_other: 0, product_detail_view: 0, marketplace_click: 0 };
  for (const row of rows) {
    const total = safeCount(row.total);
    const arrival = row.arrival === 'instagram' ? 'instagram' : 'other';
    if (row.event_type === 'home_reel_shelf_view') out[`view_${arrival}`] += total;
    else if (row.event_type === 'home_reel_shelf_click') out[`click_${arrival}`] += total;
    else if (row.event_type === 'product_detail_view') out.product_detail_view += total;
    else if (row.event_type === 'marketplace_click') out.marketplace_click += total;
  }
  out.views = out.view_instagram + out.view_other;
  out.clicks = out.click_instagram + out.click_other;
  out.click_rate = percentage(out.clicks, out.views);
  out.click_rate_instagram = percentage(out.click_instagram, out.view_instagram);
  out.click_rate_other = percentage(out.click_other, out.view_other);
  return out;
}
async function reelShelfSummary(env, now) {
  try {
    const periods = {};
    for (const days of [7, 30]) {
      const end = new Date(now);
      const start = shiftDays(end, -days);
      const result = await env.PRODUCT_DB.prepare(REEL_SHELF_SQL).bind(iso(start), iso(end)).all();
      periods[`${days}d`] = { days, start_at: iso(start), end_at: iso(end), ...reelShelfPeriod(result?.results || []) };
    }
    return { status: 'READY', periods };
  } catch {
    return { status: 'UNAVAILABLE', periods: {} };
  }
}

async function optionalCount(env, sql) {
  try { return safeCount((await env.PRODUCT_DB.prepare(sql).first())?.total); } catch { return null; }
}

async function tabSummaries(env, now) {
  try {
    const periods = await tabPeriods(env, now);
    const searchQuality = { status: 'READY', periods: {} };
    const shopSeller = { status: 'READY', periods: {}, stock: {} };
    const buyFunnel = { status: 'READY', periods: {}, price_recording: await priceRecordingStock(env) };
    for (const [key, period] of Object.entries(periods)) {
      searchQuality.periods[key] = { days: period.days, start_at: period.start_at, end_at: period.end_at, ...searchQualityPeriod(period.counts, period.sessions) };
      shopSeller.periods[key] = { days: period.days, start_at: period.start_at, end_at: period.end_at, ...shopSellerPeriod(period.counts) };
      buyFunnel.periods[key] = { days: period.days, start_at: period.start_at, end_at: period.end_at, ...buyFunnelPeriod(period.counts, period.outbound, period.sessions) };
    }
    // 在庫的な数字（今この瞬間）。テーブルが無い環境では null（未計測）
    shopSeller.stock = {
      active_shops: await optionalCount(env, `SELECT COUNT(*) AS total FROM seller_shops WHERE status='ACTIVE'`),
      business_sellers: await optionalCount(env, `SELECT COUNT(*) AS total FROM seller_billing_accounts WHERE plan='BUSINESS' AND status='ACTIVE'`),
      // 売上ファネルは実在する相談・初回公開・支払確認だけを数える。異なる時点の在庫なので推定CV率は作らない。
      seller_inquiries: await optionalCount(env, `SELECT COUNT(*) AS total FROM seller_business_inquiries`),
      seller_trials_started: await optionalCount(env, `SELECT COUNT(*) AS total FROM seller_listing_pilots
        WHERE coalesce(json_extract(document_json,'$.test'),0)=0 AND json_extract(document_json,'$.starts_at') IS NOT NULL`),
      seller_listing_trials_started: await optionalCount(env, `SELECT COUNT(*) AS total FROM seller_listing_pilots
        WHERE coalesce(json_extract(document_json,'$.test'),0)=0 AND json_extract(document_json,'$.starts_at') IS NOT NULL
        AND json_extract(document_json,'$.offer_version')='external-seller-1980-30d-autorenew-v1'`),
      seller_light_trials_started: await optionalCount(env, `SELECT COUNT(*) AS total FROM seller_listing_pilots
        WHERE coalesce(json_extract(document_json,'$.test'),0)=0 AND json_extract(document_json,'$.starts_at') IS NOT NULL
        AND json_extract(document_json,'$.offer_version')='external-seller-promo-light-30d-autorenew-v1'`),
      seller_standard_trials_started: await optionalCount(env, `SELECT COUNT(*) AS total FROM seller_listing_pilots
        WHERE coalesce(json_extract(document_json,'$.test'),0)=0 AND json_extract(document_json,'$.starts_at') IS NOT NULL
        AND json_extract(document_json,'$.offer_version')='external-seller-promo-standard-30d-autorenew-v1'`),
      seller_paid_contracts: await optionalCount(env, `SELECT COUNT(*) AS total FROM seller_listing_pilots
        WHERE coalesce(json_extract(document_json,'$.test'),0)=0
        AND (coalesce(json_extract(document_json,'$.autorenew.paid'),0)=1 OR json_extract(document_json,'$.payment.status')='ACTIVE')`),
      open_demands: await optionalCount(env, `SELECT COUNT(*) AS total FROM shop_demand_requests WHERE status='OPEN'`),
      matched_demands: await optionalCount(env, `SELECT COUNT(*) AS total FROM shop_demand_requests WHERE status='MATCHED'`),
      demand_groups_5plus: await optionalCount(env, `SELECT COUNT(*) AS total FROM (SELECT demand_key FROM shop_demand_requests WHERE status<>'CLOSED' GROUP BY demand_key HAVING COUNT(DISTINCT COALESCE(NULLIF(member_id,''),visitor_hash))>=5)`),
      shop_follows: await optionalCount(env, `SELECT COUNT(*) AS total FROM member_shop_follows`)
    };
    return { search_quality: searchQuality, shop_seller: shopSeller, buy_funnel: buyFunnel };
  } catch (error) {
    console.error(JSON.stringify({ event: 'promotion_tab_query_failed', error: String(error?.message || error).slice(0, 120) }));
    return {
      search_quality: { status: 'UNAVAILABLE', periods: {} },
      shop_seller: { status: 'UNAVAILABLE', periods: {}, stock: {} },
      buy_funnel: { status: 'UNAVAILABLE', periods: {}, price_recording: {} }
    };
  }
}

export async function promotionDashboardSummary(env, now = new Date()) {
  const [businessKpis, social, tabs, reelShelf] = await Promise.all([
    businessKpiSummary(env, now), socialPromotionSummary(env, now), tabSummaries(env, now), reelShelfSummary(env, now)
  ]);
  return {
    ok: true, generated_at: now.toISOString(),
    autopilot_enabled: env.SOCIAL_AUTOPILOT_ENABLED === 'true',
    business_kpis: businessKpis, social_warnings: social.warnings, channels: social.channels,
    search_quality: tabs.search_quality, shop_seller: tabs.shop_seller, buy_funnel: tabs.buy_funnel,
    home_reel_shelf: reelShelf
  };
}

export async function handlePromotionDashboardRoutes(request, env) {
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.pathname !== '/api/admin/promotion-dashboard') return null;
  if (!await authorizeAdminRequest(request, env)) {
    return noStoreJson({ ok: false, error: 'UNAUTHORIZED' }, { status: 401 });
  }
  if (!env.PRODUCT_DB) {
    return noStoreJson({ ok: false, error: 'PRODUCT_DB_NOT_CONFIGURED' }, { status: 503 });
  }
  return noStoreJson(await promotionDashboardSummary(env));
}
