import assert from 'node:assert/strict';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import {
  codexKpiSnapshotSummary, handlePromotionDashboardRoutes, promotionDashboardSummary
} from '../src/promotion-dashboard.mjs';
import { assertReadOnlySql, createCloudflareReadOnlyD1 } from '../scripts/read-codex-kpi-snapshot.mjs';

const migration = readFileSync(new URL('../migrations/0006_social_post_queue.sql', import.meta.url), 'utf8');
const unmetMigration = readFileSync(new URL('../migrations/0004_unmet_demand_events.sql', import.meta.url), 'utf8');
const growthMigration = readFileSync(new URL('../migrations/0012_growth_events.sql', import.meta.url), 'utf8');
const trafficMigration = readFileSync(new URL('../migrations/0013_growth_event_traffic_class.sql', import.meta.url), 'utf8');
const visitorMigration = readFileSync(new URL('../migrations/0047_growth_visitor_sessions.sql', import.meta.url), 'utf8');

function d1(db) {
  return {
    async batch(statements) {
      return statements.map(item => ({ results: item.__statement.all(...item.__values) }));
    },
    prepare(sql) {
      const statement = db.prepare(sql);
      return {
        bind(...values) {
          return {
            __statement: statement,
            __values: values,
            async all() { return { results: statement.all(...values) }; },
            async first() { return statement.get(...values) || null; },
            async run() { statement.run(...values); return { meta: { changes: 1 } }; }
          };
        },
        async all() { return { results: statement.all() }; },
        async first() { return statement.get() || null; },
        async run() { statement.run(); return { meta: { changes: 1 } }; }
      };
    }
  };
}

function setup() {
  const db = new DatabaseSync(':memory:'); db.exec(migration); db.exec(unmetMigration); db.exec(growthMigration); db.exec(trafficMigration); db.exec(visitorMigration);
  db.exec(`CREATE TABLE member_notification_destinations(member_id TEXT,channel TEXT,verified_at TEXT); INSERT INTO member_notification_destinations VALUES('m1','LINE','2026-08-01'),('m1','EMAIL','2026-08-02'),('m2','EMAIL','2026-08-03'),('email-alias','EMAIL','2026-08-04'),('email-alias','IDENTITY_ALIAS','2026-08-04');`);
  const insert = db.prepare(`INSERT INTO social_post_queue
    (post_id,platform,caption,scheduled_at,status,published_at,external_post_id,last_error,created_at,updated_at)
    VALUES (?,?,?,?,?,?,?,?,?,?)`);
  insert.run('x-next', 'X', '次のX', '2026-08-10T11:00:00.000Z', 'APPROVED', '', '', '', '2026-08-10T00:00:00Z', '2026-08-10T00:00:00Z');
  insert.run('ig-live', 'INSTAGRAM', '公開済みリール', '2026-08-09T11:15:00.000Z', 'PUBLISHED', '2026-08-09T11:16:00.000Z', 'ig-1', '', '2026-08-09T00:00:00Z', '2026-08-09T11:16:00Z');
  insert.run('ig-fail', 'INSTAGRAM', '失敗リール', '2026-08-08T11:15:00.000Z', 'FAILED', '', '', 'API_ERROR', '2026-08-08T00:00:00Z', '2026-08-08T11:16:00Z');
  const event = db.prepare(`INSERT INTO growth_events
    (event_id,event_type,locale,source,medium,campaign,content,marketplace,occurred_at,traffic_class,visitor_id,session_id)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`);
  const v1 = '550e8400-e29b-41d4-a716-446655440000';
  const v2 = '750e8400-e29b-41d4-a716-446655440000';
  const s1 = '650e8400-e29b-41d4-a716-446655440000';
  const s2 = '850e8400-e29b-41d4-a716-446655440000';
  const s3 = '950e8400-e29b-41d4-a716-446655440000';
  const typed1 = `search_${'a'.repeat(64)}`;
  const typed2 = `search_${'b'.repeat(64)}`;
  const typedOrphan = `search_${'c'.repeat(64)}`;
  for (const [id, type, at, marketplace = '', visitor = v1, session = s1] of [
    ['e0', 'landing_view', '2026-08-09T11:59:00Z'],
    ['e1', 'search_started', '2026-08-09T12:00:00Z'],
    [`${typed1}:input`, 'search_input_text', '2026-08-09T12:00:00Z'],
    [`${typed1}:completed`, 'search_completed_text', '2026-08-09T12:01:00Z'],
    [`${typed1}:outbound`, 'search_outbound_text', '2026-08-09T12:02:00Z'],
    ['e2', 'search_completed', '2026-08-09T12:01:00Z'],
    ['continuous1', 'continuous_search_saved', '2026-08-09T12:02:30Z'],
    ['registered1', 'member_registered', '2026-08-09T12:03:00Z'],
    ['e3', 'price_comparison_opened', '2026-08-09T12:01:30Z'],
    ['e4', 'marketplace_click', '2026-08-09T12:02:00Z', 'RAKUTEN_JP'],
    ['e5', 'landing_view', '2026-08-09T13:00:00Z', '', v2, s2],
    ['e6', 'search_started', '2026-08-09T13:01:00Z', '', v2, s2],
    [`${typed2}:input`, 'search_input_screenshot_social_url', '2026-08-09T13:01:00Z', '', v2, s2],
    [`${typedOrphan}:completed`, 'search_completed_text', '2026-08-09T13:01:05Z', '', v2, s2],
    ['e7', 'search_dead_end', '2026-08-09T13:01:10Z', '', v2, s2],
    ['continuous2', 'continuous_search_saved', '2026-08-09T13:02:00Z', '', v2, s2],
    ['e8', 'landing_view', '2026-08-09T14:00:00Z', '', v1, s3]
  ]) event.run(id, type, 'JA', 'instagram', 'social', 'campaign', '', marketplace, at, 'ATTRIBUTED', visitor, session);
  event.run('continuous-enabled1', 'continuous_search_enabled', 'JA', 'worker', 'member_wish',
    'authenticated_enable', '', '', '2026-08-09T12:02:31Z', 'UNATTRIBUTED', '', '');
  for (const [id, type, source] of [
    ['diagnostic-backend', 'search_backend_failed', 'worker'],
    ['diagnostic-provider', 'search_provider_degraded', 'worker'],
    ['diagnostic-client', 'search_client_degraded', 'browser']
  ]) event.run(id, type, 'JA', source, 'search', 'internal_diagnostic', '', '',
    '2026-08-09T12:02:32Z', 'UNATTRIBUTED', '', '');
  const oldSession = 'a50e8400-e29b-41d4-a716-446655440000';
  for (const [id, type, at, marketplace = ''] of [
    ['old0', 'landing_view', '2026-08-01T11:59:00Z'], ['old1', 'search_started', '2026-08-01T12:00:00Z'],
    ['old2', 'search_completed', '2026-08-01T12:01:00Z'], ['old3', 'marketplace_click', '2026-08-01T12:02:00Z', 'AMAZON_JP']
  ]) event.run(id, type, 'JA', 'x', 'social', 'old', '', marketplace, at, 'ATTRIBUTED', v1, oldSession);
  event.run('qa', 'marketplace_click', 'JA', 'instagram', 'qa', 'test', '', 'RAKUTEN_JP', '2026-08-09T12:03:00Z', 'QA', v1, s1);
  return db;
}

test('販促ダッシュボードは各チャネルを分離して予定・公開・失敗を集計する', async () => {
  const db = setup();
  const summary = await promotionDashboardSummary({
    PRODUCT_DB: d1(db), X_USER_ACCESS_TOKEN: 'x',
    INSTAGRAM_ACCESS_TOKEN: 'ig', INSTAGRAM_ACCOUNT_ID: 'account',
    SOCIAL_AUTOPILOT_ENABLED: 'true'
  }, new Date('2026-08-10T00:00:00.000Z'));
  assert.deepEqual(summary.channels.map(channel => channel.platform), ['X', 'INSTAGRAM', 'TIKTOK']);
  assert.equal(summary.channels[0].next.post_id, 'x-next');
  assert.equal(summary.channels[1].counts.published, 1);
  assert.equal(summary.channels[1].counts.failed, 1);
  assert.equal(summary.channels[2].configured, false);
  assert.match(summary.channels[0].schedule, /毎日20:15.*22歳設定v2 AI女優/);
  assert.match(summary.channels[1].schedule, /毎日20:15.*22歳設定v2 AI女優/);
  assert.equal(summary.channels[1].funnel_7d.search_started, 2);
  assert.equal(summary.channels[1].funnel_7d.marketplace_click, 1);
  assert.equal(summary.channels[1].funnel_rates_7d.search_completion, 50);
  assert.equal(summary.channels[1].funnel_rates_7d.marketplace_outbound, 100);
  assert.equal(summary.business_kpis.status, 'READY');
  assert.equal(summary.business_kpis.registered_members, 2);
  assert.equal(summary.business_kpis.annual_traffic_goal.visitors, 1000000);
  assert.equal(summary.business_kpis.annual_traffic_goal.daily_pace, 2740);
  assert.equal(summary.business_kpis.annual_traffic_goal.monthly_pace, 83334);
  assert.equal(summary.business_kpis.annual_traffic_goal.actual_visitors, 0);
  const period = summary.business_kpis.periods['7d'];
  assert.equal(period.current.visitors, 2);
  assert.equal(period.current.sessions, 3);
  assert.equal(period.current.repeat_visitors, 1);
  assert.equal(period.current.search_sessions, 2);
  assert.equal(period.current.completed_search_sessions, 1);
  assert.equal(period.current.registration_sessions, 1);
  assert.equal(period.current.rates.registration, 33.3);
  assert.equal(period.current.failed_search_sessions, 1);
  assert.equal(period.current.value_sessions, 1);
  assert.equal(period.current.outbound_sessions, 1);
  assert.equal(period.current.wish_sessions, 1);
  assert.equal(period.current.continuous_search_save_sessions, 2);
  assert.equal(period.current.continuous_search_enabled_count, 1);
  assert.equal(period.current.sessions, 3, 'server-owned enabled event must not create a synthetic session');
  assert.equal(period.current.rates.tracking_coverage, 100,
    'server-owned and diagnostic events are not eligible for anonymous browser identity coverage');
  assert.equal(period.current.identity_eligible_events, period.current.identified_events,
    'the coverage numerator and denominator exclude the same internal event types');
  assert.equal(period.current.avg_value_seconds, 90);
  // 指示書 §33: 検索→モール到達の時間とタップ数(s1: 12:00 開始 → 12:01:30 価格比較 → 12:02 モール)
  assert.equal(period.search_to_mall.sessions, 1);
  assert.equal(period.search_to_mall.median_seconds, 120);
  assert.equal(period.search_to_mall.avg_taps, 2);
  assert.equal(period.search_to_mall.one_tap_sessions, 0);
  assert.equal(period.search_to_mall.one_tap_rate, 0);
  assert.equal(period.current.rates.search_completion, 50);
  assert.equal(period.current.rates.value_realization, 100);
  assert.equal(period.previous.value_sessions, 1);
  assert.equal(period.sources[0].source, 'instagram');
  assert.equal(period.marketplaces[0].marketplace, 'RAKUTEN_JP');
  assert.equal(period.daily.at(-1).value_sessions, 1);
  assert.equal(period.search_input_mix.total_searches, 2);
  assert.equal(period.search_input_mix.counts.TEXT, 1);
  assert.equal(period.search_input_mix.counts.SCREENSHOT_SOCIAL_URL, 1);
  assert.equal(period.search_input_mix.counts.TEXT_SCREENSHOT_SOCIAL_URL, 0);
  assert.equal(period.search_input_mix.rates.TEXT, 50);
  assert.equal(period.search_input_mix.rates.SCREENSHOT_SOCIAL_URL, 50);
  assert.equal(period.search_input_mix.performance.TEXT.attempts, 1);
  assert.equal(period.search_input_mix.performance.TEXT.completed, 1);
  assert.equal(period.search_input_mix.performance.TEXT.outbound, 1);
  assert.equal(period.search_input_mix.performance.TEXT.success_rate, 100);
  assert.equal(period.search_input_mix.performance.TEXT.outbound_rate, 100);
  assert.equal(period.search_input_mix.performance.SCREENSHOT_SOCIAL_URL.success_rate, 0);
  assert.equal(period.search_input_mix.performance.SCREENSHOT_SOCIAL_URL.outbound_rate, 0);
  assert.match(period.search_input_mix.rate_definition, /成功率=成功÷受理/);
  assert.match(period.search_input_mix.rate_definition, /送客CVR=送客した検索÷受理/);
  assert.deepEqual(summary.business_kpis.search_input_mix['7d'], period.search_input_mix);
  assert.equal(summary.business_kpis.search_input_mix['30d'].total_searches, 2);
});

test('販促ダッシュボードはクローラー由来のshop_viewed洪水を経営KPI集計から外す', async () => {
  const db = setup();
  const event = db.prepare(`INSERT INTO growth_events
    (event_id,event_type,locale,source,medium,campaign,content,marketplace,occurred_at,traffic_class,visitor_id,session_id)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`);
  for (let index = 0; index < 1000; index += 1) {
    event.run(`crawler-shop-${index}`, 'shop_viewed', 'JA', 'worker', 'shop', 'with-care', 'search', '',
      '2026-08-09T15:00:00Z', 'ATTRIBUTED', `crawler-${index}`, `crawler-session-${index}`);
  }

  const summary = await promotionDashboardSummary(
    { PRODUCT_DB: d1(db), SOCIAL_AUTOPILOT_ENABLED: 'false' }, new Date('2026-08-10T00:00:00.000Z')
  );
  const current = summary.business_kpis.periods['7d'].current;
  assert.equal(summary.business_kpis.status, 'READY');
  assert.equal(current.visitors, 2);
  assert.equal(current.sessions, 3);
  assert.equal(current.events, 16, '計測イベントも経営ファネル対象だけを数える');
});

test('カメラ検索の固定入力区分ごとに受理・成功・送客CVを分離して集計する', async () => {
  const db = setup();
  const event = db.prepare(`INSERT INTO growth_events
    (event_id,event_type,locale,source,medium,campaign,content,marketplace,occurred_at,traffic_class,visitor_id,session_id)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`);
  const visitor = '750e8400-e29b-41d4-a716-446655440000';
  const session = '850e8400-e29b-41d4-a716-446655440000';
  const cameraExecutions = [
    [`search_${'d'.repeat(64)}`, [
      ['input', 'search_input_camera'],
      ['completed', 'search_completed_camera'],
      ['outbound', 'search_outbound_camera']
    ]],
    [`search_${'e'.repeat(64)}`, [
      ['input', 'search_input_text_camera'],
      ['completed', 'search_completed_text_camera']
    ]],
    [`search_${'f'.repeat(64)}`, [
      ['input', 'search_input_camera_social_url'],
      ['outbound', 'search_outbound_camera_social_url']
    ]],
    [`search_${'1'.repeat(64)}`, [
      ['input', 'search_input_text_camera_social_url']
    ]]
  ];
  for (const [executionKey, stages] of cameraExecutions) {
    for (const [stage, type] of stages) {
      event.run(`${executionKey}:${stage}`, type, 'JA', 'instagram', 'social', 'camera-search', '', '',
        '2026-08-09T15:00:00Z', 'ATTRIBUTED', visitor, session);
    }
  }

  const summary = await promotionDashboardSummary({
    PRODUCT_DB: d1(db), SOCIAL_AUTOPILOT_ENABLED: 'false'
  }, new Date('2026-08-10T00:00:00.000Z'));
  const mix = summary.business_kpis.periods['7d'].search_input_mix;

  assert.equal(mix.total_searches, 6);
  assert.equal(mix.counts.CAMERA, 1);
  assert.equal(mix.counts.TEXT_CAMERA, 1);
  assert.equal(mix.counts.CAMERA_SOCIAL_URL, 1);
  assert.equal(mix.counts.TEXT_CAMERA_SOCIAL_URL, 1);
  assert.deepEqual(mix.performance.CAMERA, {
    attempts: 1, completed: 1, outbound: 1,
    mix_rate: 16.7, success_rate: 100, outbound_rate: 100, attempt_to_outbound_rate: 100
  });
  assert.deepEqual(mix.performance.TEXT_CAMERA, {
    attempts: 1, completed: 1, outbound: 0,
    mix_rate: 16.7, success_rate: 100, outbound_rate: 0, attempt_to_outbound_rate: 0
  });
  assert.deepEqual(mix.performance.CAMERA_SOCIAL_URL, {
    attempts: 1, completed: 0, outbound: 1,
    mix_rate: 16.7, success_rate: 0, outbound_rate: 100, attempt_to_outbound_rate: 100
  });
  assert.deepEqual(mix.performance.TEXT_CAMERA_SOCIAL_URL, {
    attempts: 1, completed: 0, outbound: 0,
    mix_rate: 16.7, success_rate: 0, outbound_rate: 0, attempt_to_outbound_rate: 0
  });
});

test('経営KPIが未移行でもSNS運用部分は表示できる', async () => {
  const db = setup();
  db.exec('DROP TABLE growth_events');
  const summary = await promotionDashboardSummary({ PRODUCT_DB: d1(db), SOCIAL_AUTOPILOT_ENABLED: 'false' }, new Date('2026-08-10T00:00:00.000Z'));
  assert.equal(summary.ok, true);
  assert.equal(summary.business_kpis.status, 'UNAVAILABLE');
  assert.equal(summary.channels.length, 3);
  assert.ok(summary.social_warnings.includes('social_funnel'));
});

test('販促ダッシュボードAPIは管理認証が無ければ拒否する', async () => {
  const response = await handlePromotionDashboardRoutes(
    new Request('https://hoshilu.app/api/admin/promotion-dashboard'),
    { PRODUCT_DB: d1(setup()) }
  );
  assert.equal(response.status, 401);
  assert.equal((await response.json()).error, 'UNAUTHORIZED');
});

test('Codex KPI snapshotは集計値だけを返し本文・ID・任意UTMを含めない', async () => {
  const snapshot = await codexKpiSnapshotSummary({ PRODUCT_DB: d1(setup()) }, new Date('2026-08-10T00:00:00.000Z'));
  assert.equal(snapshot.schema, 'hoshilu.codex-kpi.aggregate.v1');
  assert.equal(snapshot.privacy.personal_data, false);
  assert.equal(snapshot.annual_anonymous_visitors.target, 1_000_000);
  assert.equal(snapshot.periods['7d'].current.counts.visitors, 2);
  assert.equal(snapshot.periods['7d'].current.counts.search_sessions, 2);
  assert.equal(snapshot.periods['7d'].current.counts.outbound_sessions, 1);
  assert.equal(snapshot.social.INSTAGRAM.queue.published, 1);
  assert.equal(snapshot.social.INSTAGRAM.funnel_7d.search_started, 2);
  assert.equal(snapshot.improvement_priority.code, 'SAMPLE_GATHERING');
  const serialized = JSON.stringify(snapshot).toLowerCase();
  for (const secretValue of ['次のx', '公開済みリール', '失敗リール', 'x-next', 'ig-live',
    '550e8400-e29b-41d4-a716-446655440000', 'campaign']) {
    assert.equal(serialized.includes(secretValue.toLowerCase()), false, secretValue);
  }
  for (const forbiddenKey of ['visitor_id', 'session_id', 'caption', 'external_post_id', 'post_id', 'source', 'medium', 'campaign', 'content']) {
    assert.equal(Object.hasOwn(snapshot, forbiddenKey), false);
    assert.equal(serialized.includes(`\"${forbiddenKey}\":`), false, forbiddenKey);
  }
});

test('Codex KPI D1 adapterはSELECT/WITH以外と複文を拒否する', async () => {
  assert.equal(assertReadOnlySql('SELECT COUNT(*) FROM growth_events'), 'SELECT COUNT(*) FROM growth_events');
  assert.match(assertReadOnlySql('WITH sample AS (SELECT 1) SELECT * FROM sample'), /^WITH/u);
  for (const sql of [
    'UPDATE growth_events SET event_type=\'x\'',
    'DELETE FROM growth_events',
    'SELECT 1; SELECT 2',
    'PRAGMA table_info(growth_events)'
  ]) assert.throws(() => assertReadOnlySql(sql), /CODEX_KPI_SQL/u);

  const requests = [];
  const d1Binding = createCloudflareReadOnlyD1({
    accountId: 'account', apiToken: 'token', databaseId: 'database',
    fetcher: async (_url, init) => {
      requests.push(JSON.parse(init.body));
      return { ok: true, async json() { return { success: true, result: [{ success: true, results: [{ total: 3 }] }] }; } };
    }
  });
  assert.deepEqual(await d1Binding.prepare('SELECT COUNT(*) AS total FROM growth_events WHERE occurred_at>=?1').bind('2026-08-01').first(), { total: 3 });
  assert.equal(requests.length, 1);
  assert.deepEqual(requests[0].params, ['2026-08-01']);
});

// 2026-09-03 §17: モール別のクリック率を実数で出す。表示の実測が無いモールは
// 0%ではなく未計測(null)として返し、推測値を実数として扱わない。
test('モール別内訳は表示回数とクリック率を返し、表示未計測のモールはnullにする', async () => {
  const db = setup();
  const event = db.prepare(`INSERT INTO growth_events
    (event_id,event_type,locale,source,medium,campaign,content,marketplace,occurred_at,traffic_class,visitor_id,session_id)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`);
  const v1 = '550e8400-e29b-41d4-a716-446655440000';
  const s1 = '650e8400-e29b-41d4-a716-446655440000';
  for (const id of ['shown-rakuten-1', 'shown-rakuten-2', 'shown-rakuten-3', 'shown-rakuten-4']) {
    event.run(id, 'marketplace_shown', 'JA', 'instagram', 'social', 'campaign', '', 'RAKUTEN_JP',
      '2026-08-09T12:01:30Z', 'ATTRIBUTED', v1, s1);
  }
  const summary = await promotionDashboardSummary(
    { PRODUCT_DB: d1(db), SOCIAL_AUTOPILOT_ENABLED: 'false' }, new Date('2026-08-10T00:00:00.000Z')
  );
  const period = summary.business_kpis.periods['7d'];
  const rakuten = period.marketplaces.find((row) => row.marketplace === 'RAKUTEN_JP');
  assert.equal(rakuten.impressions, 4);
  assert.equal(rakuten.clicks, 1);
  assert.equal(rakuten.click_rate, 25);
  assert.equal(rakuten.shown_sessions, 1);
  const older = summary.business_kpis.periods['30d'].marketplaces
    .find((row) => row.marketplace === 'AMAZON_JP');
  assert.equal(older.impressions, 0);
  assert.equal(older.click_rate, null, '表示の実測が無いモールは率を作らない');
});

// 2026-09-17 第2指示書 §18/§19: KPI を 4 タブに分け、検索品質と SHOP・Seller は回数だけ返す。UTM の無い着地は参照元ホストで流入元を補う。
test('ダッシュボードは検索品質と SHOP・Seller の集計を返し、画面は 4 タブ、参照元から流入元を補う', async () => {
  const db = setup();
  const event = db.prepare(`INSERT INTO growth_events
    (event_id,event_type,locale,source,medium,campaign,content,marketplace,occurred_at,traffic_class,visitor_id,session_id)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`);
  for (const [id, type, campaign, content] of [
    ['ss1', 'shop_search_completed', 'NONE', '0/0'], ['ss2', 'shop_search_completed', 'NEAR', '0/2'], ['ss3', 'shop_search_completed', 'EXACT', '1/0'],
    ['sd1', 'shop_demand_saved', 'NONE', 'guest'], ['sd2', 'shop_demand_saved', 'NEAR', 'member'], ['sm1', 'shop_demand_matched', 'find-fun', 'EXACT'],
    ['rc1', 'result_confirmed', '', ''], ['rr1', 'result_rejected', '', ''],
    ['lv1', 'landing_view', '', ''], ['lv2', 'landing_view', '', ''], ['lv3', 'landing_view', '', ''], ['lv4', 'landing_view', '', ''],
    ['sv1', 'shop_viewed', 'find-fun', 'view'], ['sv2', 'shop_viewed', 'find-fun', 'search'], ['sf1', 'shop_followed', 'find-fun', '']
  ]) event.run(id, type, 'JA', 'worker', 'shop', campaign, content, '', '2026-08-09T12:05:00Z', 'UNATTRIBUTED', '', '');
  event.run('qa-ss', 'shop_search_completed', 'JA', 'codex', 'qa', 'NONE', '0/0', '', '2026-08-09T12:05:00Z', 'QA', '', '');
  const summary = await promotionDashboardSummary({ PRODUCT_DB: d1(db) }, new Date('2026-08-10T00:00:00Z'));
  const shop = summary.shop_seller.periods['7d'];
  assert.equal(summary.shop_seller.status, 'READY');
  assert.equal(shop.shop_searches, 3);
  assert.deepEqual([shop.shop_search_exact, shop.shop_search_near, shop.shop_search_none], [1, 1, 1]);
  assert.equal(shop.demand_saved, 2);
  assert.deepEqual([shop.demand_saved_member, shop.demand_saved_guest], [1, 1]);
  assert.equal(shop.demand_matched, 1);
  assert.equal(shop.zero_result_rate, 33.3);
  // 2026-09-18 大隆さん指示 P1: 計測できる率だけ追加（横断検索開始率・完全一致率・近似率・0件→ホシっとく率・後日マッチ率・ホシる率）
  assert.equal(shop.landing_view, 7, 'setup の着地 3 件 + 追加 4 件');
  assert.equal(shop.shop_search_start_rate, 42.9);
  assert.deepEqual([shop.exact_rate, shop.near_rate], [33.3, 33.3]);
  assert.equal(shop.zero_to_demand_rate, 100, '0件の検索 1 件に対して 0件から保存された需要 1 件（近い商品からの保存は数えない）');
  assert.equal(shop.demand_match_rate, 50);
  assert.equal(shop.shop_follow_rate, 50);
  assert.ok(!('product_to_shop_rate' in shop) && !('match_notification_return_rate' in shop), '未計測の率は出さない');
  // 需要テーブルが無い環境では null（未計測）。推定売上・CV のキーは持たない
  assert.equal(summary.shop_seller.stock.open_demands, null);
  assert.ok(!JSON.stringify(summary.shop_seller).match(/revenue|sales|conversion/i));
  const search = summary.search_quality.periods['7d'];
  assert.equal(search.search_started, 2);
  // 2026-12-21 週次 PDCA（A1）: 成功率は訪問の単位（setup: 訪問 s1 は開始→成功、s2 は開始→行き止まり）
  assert.equal(search.search_sessions, 2);
  assert.equal(search.completed_search_sessions, 1);
  assert.equal(search.completion_rate, 50);
  assert.equal(search.completed_without_start_sessions, 0);
  assert.equal(search.result_rejected, 1);
  assert.equal(search.rejected_rate, 50);
  const html = readFileSync(new URL('../src/admin-sp-api-page.mjs', import.meta.url), 'utf8');
  // 2026-10-02 指示書「今ほしい人が買うためのサービス」§12: 5 つ目のタブ「購入導線」
  for (const tab of ['business', 'search', 'shop', 'acquisition', 'buy']) assert.ok(html.includes(`data-kpi-tab="${tab}"`) && html.includes(`data-kpi-panel="${tab}"`), tab);
  for (const label of ['経営KPI', '検索品質', 'SHOP・Seller', '流入・販促', '購入導線']) assert.ok(html.includes(`>${label}</button>`), label);
  assert.match(html, /admin-promotion\.js\?v=11/);
  const client = readFileSync(new URL('../public/admin-promotion.js', import.meta.url), 'utf8');
  assert.match(client, /前段階との同一セッション併有率/);
  assert.doesNotMatch(client, /前段階から/);
  assert.match(client, /発生順序は未保証/);
  assert.match(client, /時系列CVR・離脱人数・購入数ではありません/);
  const dashboardSource = readFileSync(new URL('../src/promotion-dashboard.mjs', import.meta.url), 'utf8');
  assert.match(dashboardSource, /未併有/);
  assert.match(dashboardSource, /same-session co-occurrence; event order not guaranteed/);
  assert.doesNotMatch(dashboardSource, /離脱\$\{/);
  // 2026-10-24 大隆さん「日次推移は折れ線グラフも付けて」: SVG の折れ線 3 本＋目盛り（inline style は CSP で使えないので属性だけ）
  assert.match(client, /function renderTrend\(data\)/);
  assert.match(client, /svgNode\('polyline', \{ points, fill: 'none', stroke: color/);
  assert.match(client, /svgNode\('circle', \{ cx:/);
  assert.match(client, /class: 'trend-tick'/);
  assert.doesNotMatch(client.slice(client.indexOf('function renderTrend('), client.indexOf('function renderQuality(')), /\.style\./, '折れ線の描画で style を使わない');
  assert.match(html, /admin-promotion\.css\?v=4/);
  const css = readFileSync(new URL('../public/admin-promotion.css', import.meta.url), 'utf8');
  assert.match(css, /\.trend-svg\{display:block;width:100%/);
  assert.match(client, /function renderShopSeller\(\)/);
  assert.match(client, /function activateTab\(name\)/);
  assert.match(client, /payload\.search_quality/);
  const analytics = readFileSync(new URL('../public/growth-analytics.mjs', import.meta.url), 'utf8');
  assert.match(analytics, /function referrerAttribution\(\)/);
  assert.match(analytics, /storedAttribution\(\) \|\| referrerAttribution\(\) \|\| urlAttribution/);
  assert.match(analytics, /new URL\(document\.referrer\)\.hostname/);
  assert.doesNotMatch(analytics, /document\.referrer\)\.(pathname|search)/);
});

// 2026-10-02 指示書「今ほしい人が買うためのサービス」§12: 購入導線（訪問→検索→商品詳細→購入先クリック）。回数と計測できる率だけ。
test('ダッシュボードは購入導線を返す: 商品詳細の入口別・商品詳細からの購入先クリック・/go 実通過・価格記録の進み具合', async () => {
  const db = setup();
  const event = db.prepare(`INSERT INTO growth_events
    (event_id,event_type,locale,source,medium,campaign,content,marketplace,occurred_at,traffic_class,visitor_id,session_id)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`);
  for (const [id, type, content] of [
    ['pd1', 'product_detail_view', 'search'], ['pd2', 'product_detail_view', 'search'], ['pd3', 'product_detail_view', 'buzz'], ['pd4', 'product_detail_view', ''],
    ['mc1', 'marketplace_click', 'product_detail'], ['mc2', 'marketplace_click', ''], ['pc1', 'price_comparison_opened', '']
  ]) event.run(id, type, 'JA', '', '', '', content, type === 'marketplace_click' ? 'RAKUTEN_JP' : '', '2026-08-09T12:05:00Z', 'UNATTRIBUTED', '', '');
  event.run('qa-pd', 'product_detail_view', 'JA', 'codex', 'qa', '', 'search', '', '2026-08-09T12:05:00Z', 'QA', '', '');
  const summary = await promotionDashboardSummary({ PRODUCT_DB: d1(db) }, new Date('2026-08-10T00:00:00Z'));
  assert.equal(summary.buy_funnel.status, 'READY');
  const buy = summary.buy_funnel.periods['7d'];
  assert.equal(buy.product_detail_view, 4, 'QA は除外');
  assert.deepEqual([buy.product_detail_from_search, buy.product_detail_from_buzz], [2, 1]);
  assert.equal(buy.detail_marketplace_click, 1);
  assert.equal(buy.marketplace_click, 3, 'setup の 1 件 + 追加 2 件');
  assert.equal(buy.detail_to_click_rate, 25);
  assert.equal(buy.price_comparison_opened, 2);
  assert.equal(buy.search_started, 2, 'setup の検索開始');
  // outbound_commerce_events / price_observations が無い環境は null（未計測）。0 と断定しない
  assert.equal(buy.detail_outbound_go, null);
  assert.equal(summary.buy_funnel.price_recording.rows, null);
  assert.ok(!JSON.stringify(summary.buy_funnel).match(/revenue|sales|conversion|purchase_estimate/i), '購入成果を推定しない');
  const client = readFileSync(new URL('../public/admin-promotion.js', import.meta.url), 'utf8');
  assert.match(client, /function renderBuyFunnel\(\)/);
  assert.match(client, /payload\.buy_funnel/);
  // 入口の印: 検索結果カードは from=search、BUZZ カードは from=buzz。商品詳細はそれを content に送り、
  // それ以外は着地の utm_content（商品紹介リールの日付など）を残す（2026-12-24。'' で上書きして消さない）
  assert.match(readFileSync(new URL('../public/unified-results-ui.mjs', import.meta.url), 'utf8'), /&from=search`/);
  assert.match(readFileSync(new URL('../public/buzz-home.mjs', import.meta.url), 'utf8'), /&from=buzz`/);
  assert.match(readFileSync(new URL('../public/product-detail.mjs', import.meta.url), 'utf8'), /send\('product_detail_view', \{ content: \['search', 'buzz'\]\.includes\(from\) \? from : String\(window\.HoshiluGrowthAttribution\?\.content \|\| ''\) \}\)/);
  assert.doesNotMatch(readFileSync(new URL('../public/product-detail.mjs', import.meta.url), 'utf8'), /send\('product_detail_view', \{ content: \['search', 'buzz'\]\.includes\(from\) \? from : '' \}\)/, '着地の utm_content を空で上書きしない');
});


test('SHOP・Sellerタブは相談・30日無料開始・有料契約を3プランの実数で返す', async () => {
  const db = setup();
  db.exec(`CREATE TABLE seller_business_inquiries(inquiry_id TEXT PRIMARY KEY);
    INSERT INTO seller_business_inquiries VALUES('SBI_1'),('SBI_2');
    CREATE TABLE seller_listing_pilots(pilot_id TEXT PRIMARY KEY,document_json TEXT NOT NULL);`);
  const insert = db.prepare('INSERT INTO seller_listing_pilots VALUES(?,?)');
  const doc = (offer_version, extra = {}) => JSON.stringify({
    offer_version, starts_at: '2026-10-01T00:00:00.000Z', status: 'PUBLISHED', test: false, ...extra
  });
  insert.run('listing', doc('external-seller-1980-30d-autorenew-v1', { autorenew: { paid: true } }));
  insert.run('light', doc('external-seller-promo-light-30d-autorenew-v1'));
  insert.run('standard', doc('external-seller-promo-standard-30d-autorenew-v1'));
  insert.run('qa', JSON.stringify({ offer_version: 'external-seller-promo-standard-30d-autorenew-v1', starts_at: '2026-10-01T00:00:00.000Z', test: true }));
  const summary = await promotionDashboardSummary({ PRODUCT_DB: d1(db) }, new Date('2026-10-04T00:00:00.000Z'));
  assert.deepEqual(summary.shop_seller.stock, {
    active_shops: null, business_sellers: null, seller_inquiries: 2, seller_trials_started: 3,
    seller_listing_trials_started: 1, seller_light_trials_started: 1, seller_standard_trials_started: 1,
    seller_paid_contracts: 1, open_demands: null, matched_demands: null, demand_groups_5plus: null, shop_follows: null
  });
  const client = readFileSync(new URL('../public/admin-promotion.js', import.meta.url), 'utf8');
  for (const label of ['Seller 相談受付', '30日無料を開始', '有料契約確認済み']) assert.ok(client.includes(label), label);
});

// 2026-12-21 週次 PDCA（A1）: 管理画面の検索成功率が 107.1%（開始 14・成功 15）。開始の記録が無い成功があっても 100% を超えない
test('検索成功率は検索を始めた訪問のうち成功した訪問で出し、開始の記録が無い成功は別に数える', async () => {
  const db = setup();
  const event = db.prepare(`INSERT INTO growth_events
    (event_id,event_type,locale,source,medium,campaign,content,marketplace,occurred_at,traffic_class,visitor_id,session_id)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`);
  // 開始の記録が無い成功（SNS からの自動検索など）を 2 訪問ぶん足す。回数では 成功 3 ＞ 開始 2
  for (const [id, session] of [['auto1', 'a1'], ['auto2', 'a2']]) event.run(id, 'search_completed', 'JA', 'instagram', 'social', '', '', '', '2026-08-09T15:00:00Z', 'ATTRIBUTED', 'v-auto', session);
  const summary = await promotionDashboardSummary({ PRODUCT_DB: d1(db) }, new Date('2026-08-10T00:00:00Z'));
  const search = summary.search_quality.periods['7d'];
  assert.equal(search.search_completed, 3, '回数はそのまま見せる');
  assert.equal(search.search_started, 2);
  assert.equal(search.completion_rate, 50, '訪問の単位: 2 訪問のうち 1');
  assert.equal(search.completed_without_start_sessions, 2);
  assert.ok(search.completion_rate <= 100);
  assert.equal(summary.buy_funnel.periods['7d'].search_completion_rate, 50);
  const { searchCompletionRates } = await import('../src/promotion-dashboard.mjs');
  assert.equal(searchCompletionRates({ started: 14, completed: 15 }).completion_rate, 100, '訪問の数が取れない時も 100% を超えない');
  const client = readFileSync(new URL('../public/admin-promotion.js', import.meta.url), 'utf8');
  assert.match(client, /検索を始めた訪問/);
  assert.match(client, /開始の記録が無い成功/);
});

// 2026-12-24: 該当する訪問が無い時の平均時間を「0秒」と出していた（Number(null) は 0）。該当なしは null（画面は「—」）
test('平均時間は該当なしなら null（0 秒と出さない）', async () => {
  const db = setup();
  const summary = await promotionDashboardSummary({ PRODUCT_DB: d1(db) }, new Date('2027-03-01T00:00:00Z'));
  const period = summary.business_kpis.periods['7d'];
  assert.equal(period.current.avg_value_seconds, null);
  assert.equal(period.current.avg_search_seconds, null);
});

// 2026-12-24 大隆さん「商品ページからも数える」: 直近 7 日の購入先クリック 4 回はすべて商品ページから（検索なし）で、商品発見・モール送客が 0 だった
test('商品発見・モール送客は「検索成功 か 商品ページ」の訪問で数え、検索からの数は内訳に残す', async () => {
  const db = setup();
  const event = db.prepare(`INSERT INTO growth_events
    (event_id,event_type,locale,source,medium,campaign,content,marketplace,occurred_at,traffic_class,visitor_id,session_id)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`);
  // リール → 商品ページ → 楽天（検索なし）
  for (const [id, type, marketplace] of [['pl', 'landing_view', ''], ['pp', 'product_detail_view', ''], ['pm', 'marketplace_click', 'RAKUTEN_JP']]) {
    event.run(id, type, 'JA', 'instagram', 'social', '', type === 'marketplace_click' ? 'product_detail' : '', marketplace, '2026-08-09T16:00:00Z', 'ATTRIBUTED', 'v-reel', 's-reel');
  }
  // 商品ページを開いただけ（購入先へは進まない）
  event.run('po', 'product_detail_view', 'JA', 'instagram', 'social', '', '', '', '2026-08-09T16:30:00Z', 'ATTRIBUTED', 'v-only', 's-only');
  const summary = await promotionDashboardSummary({ PRODUCT_DB: d1(db) }, new Date('2026-08-10T00:00:00Z'));
  const current = summary.business_kpis.periods['7d'].current;
  assert.equal(current.search_value_sessions, 1, 'setup: 検索 → 成功 → モールの訪問 s1');
  assert.equal(current.value_sessions, 2, '検索からの 1 ＋ 商品ページからの 1');
  assert.equal(current.search_outbound_sessions, 1);
  assert.equal(current.outbound_sessions, 2);
  assert.equal(current.product_sessions, 2);
  assert.equal(current.found_sessions, 3, '検索成功 s1 ＋ 商品ページ 2 訪問');
  assert.equal(current.rates.value_realization, 66.7);
  const client = readFileSync(new URL('../public/admin-promotion.js', import.meta.url), 'utf8');
  assert.match(client, /検索・商品ページとの併有率/);
  assert.match(client, /うち検索から \$\{formatNumber\(current\.search_outbound_sessions\)\}/);
});

// 2026-12-28（バックログ A2）: /go の実通過を「ブラウザの印あり」と「印なしも含む全部」に分けて出す
test('購入導線: /go の実通過をブラウザの印ありと全部に分ける', async () => {
  const db = setup();
  db.exec(readFileSync(new URL('../migrations/0043_outbound_commerce_events.sql', import.meta.url), 'utf8'));
  const insert = db.prepare(`INSERT INTO outbound_commerce_events (event_id,event_type,occurred_at,source_marketplace,destination_marketplace,session_id) VALUES (?,?,?,?,?,?)`);
  insert.run('o1', 'OUTBOUND_COMMERCE_CLICK', '2026-08-09T12:00:00Z', 'PRODUCT_DETAIL', 'RAKUTEN_JP', 'a');
  for (let i = 0; i < 5; i += 1) insert.run(`o2${i}`, 'OUTBOUND_COMMERCE_CLICK_NO_BROWSER_SIGNAL', '2026-08-09T12:00:00Z', 'PRODUCT_DETAIL', 'AMAZON_JP', '');
  insert.run('o3', 'OUTBOUND_COMMERCE_CLICK_NO_BROWSER_SIGNAL', '2026-08-09T12:00:00Z', 'HOSHILU', 'QOO10_JP', '');
  const summary = await promotionDashboardSummary({ PRODUCT_DB: d1(db) }, new Date('2026-08-10T00:00:00Z'));
  const buy = summary.buy_funnel.periods['7d'];
  assert.equal(buy.detail_outbound_go, 6);
  assert.equal(buy.detail_outbound_go_browser, 1);
  assert.equal(buy.outbound_go_total, 7);
  assert.equal(buy.outbound_go_total_browser, 1);
  assert.match(readFileSync(new URL('../public/admin-promotion.js', import.meta.url), 'utf8'), /ブラウザの印あり/);
});
