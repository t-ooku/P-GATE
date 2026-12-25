import assert from 'node:assert/strict';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { promotionDashboardSummary, codexKpiSnapshotSummary } from '../src/promotion-dashboard.mjs';
import { KPI_HUMAN_RULES, kpiSql } from '../src/kpi-human-filter.mjs';
import { shortSearchRedirect } from '../src/amazon-picks-threads.mjs';
import { isCrawlerUserAgent } from '../src/growth-events.mjs';

const read = name => readFileSync(new URL(`../migrations/${name}`, import.meta.url), 'utf8');

function d1(db) {
  const bound = (statement, values) => ({
    __statement: statement, __values: values,
    async all() { return { results: statement.all(...values) }; },
    async first() { return statement.get(...values) || null; }
  });
  return {
    async batch(statements) { return statements.map(item => ({ results: item.__statement.all(...item.__values) })); },
    prepare(sql) {
      const statement = db.prepare(sql);
      return { bind: (...values) => bound(statement, values), all: async () => ({ results: statement.all() }), first: async () => statement.get() || null };
    }
  };
}

const NOW = new Date('2026-12-07T00:00:00.000Z');
const uuid = (prefix, n) => `${prefix}${String(n).padStart(4, '0')}-e29b-41d4-a716-446655440000`;
const at = (base, seconds) => new Date(Date.parse(base) + seconds * 1000).toISOString();

function setup() {
  const db = new DatabaseSync(':memory:');
  for (const name of ['0006_social_post_queue.sql', '0004_unmet_demand_events.sql', '0012_growth_events.sql',
    '0013_growth_event_traffic_class.sql', '0047_growth_visitor_sessions.sql']) db.exec(read(name));
  db.exec("CREATE TABLE member_notification_destinations(member_id TEXT,channel TEXT,verified_at TEXT)");
  const insert = db.prepare(`INSERT INTO growth_events
    (event_id,event_type,locale,source,medium,campaign,content,marketplace,occurred_at,traffic_class,visitor_id,session_id)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`);
  let id = 0;
  const event = (type, when, visitor, session, marketplace = '') =>
    insert.run(`ev${id++}`, type, 'JA', 'google', 'organic', '', '', marketplace, when, 'ATTRIBUTED', visitor, session);
  // 人: 2 人。1 人は検索→発見→送客、もう 1 人は検索成功だけ（2 日に分けて 2 セッション）。
  const humanA = uuid('1000', 1); const humanB = uuid('1000', 2);
  event('landing_view', '2026-12-05T03:00:00.000Z', humanA, uuid('2000', 1));
  event('search_started', '2026-12-05T03:00:05.000Z', humanA, uuid('2000', 1));
  event('search_completed', '2026-12-05T03:00:09.000Z', humanA, uuid('2000', 1));
  event('marketplace_click', '2026-12-05T03:00:30.000Z', humanA, uuid('2000', 1), 'AMAZON_JP');
  for (const [n, day] of [[2, '2026-12-03'], [3, '2026-12-04']]) {
    event('landing_view', `${day}T05:00:00.000Z`, humanB, uuid('2000', n));
    event('search_started', `${day}T05:00:02.000Z`, humanB, uuid('2000', n));
    event('search_completed', `${day}T05:00:06.000Z`, humanB, uuid('2000', n));
  }
  // 機械 1: 1 日（JST）に 10 セッション、40 分おき（30 分 3 回の条件には当たらない）。検索だけ繰り返す。
  const botDay = uuid('3000', 1);
  for (let i = 0; i < KPI_HUMAN_RULES.sessionsPerDay; i += 1) {
    const s = uuid('4000', i); const start = at('2026-12-03T00:00:00.000Z', i * 40 * 60);
    event('landing_view', start, botDay, s); event('search_started', start, botDay, s); event('search_completed', at(start, 3), botDay, s);
  }
  // 機械 2: 30 分以内に 3 セッション（1 日 3 回だけ）。
  const botBurst = uuid('3000', 2);
  for (let i = 0; i < 3; i += 1) {
    const s = uuid('5000', i); const start = at('2026-12-02T01:00:00.000Z', i * 10 * 60);
    event('landing_view', start, botBurst, s); event('search_started', at(start, 1), botBurst, s); event('search_completed', at(start, 2), botBurst, s);
  }
  // 点検: 同じ分に、landing_view だけ・2 秒未満のセッションが 5 件（別々の visitor）。
  for (let i = 0; i < KPI_HUMAN_RULES.probePerMinute; i += 1) {
    event('landing_view', at('2026-12-05T15:07:00.000Z', i * 5), uuid('6000', i), uuid('7000', i));
  }
  // 同じ分に 4 件だけの「着地だけ」は点検にしない（人の直帰）。
  for (let i = 0; i < KPI_HUMAN_RULES.probePerMinute - 1; i += 1) {
    event('landing_view', at('2026-12-06T09:30:00.000Z', i * 5), uuid('8000', i), uuid('9000', i));
  }
  return db;
}

test('KPI は人（推定）を主に、全部と除いた件数を並べる（growth_events は変えない）', async () => {
  const db = setup();
  const before = db.prepare('SELECT COUNT(*) AS n FROM growth_events').get().n;
  const summary = await promotionDashboardSummary({ PRODUCT_DB: d1(db) }, NOW);
  const period = summary.business_kpis.periods['7d'];
  assert.equal(period.basis, 'HUMAN_ESTIMATED');
  // 人: humanA 1 + humanB 2 + 直帰 4 = 7 セッション。
  assert.equal(period.current.sessions, 7);
  assert.equal(period.current.search_sessions, 3);
  assert.equal(period.current.completed_search_sessions, 3);
  assert.equal(period.current.value_sessions, 1);
  assert.equal(period.current.outbound_sessions, 1);
  assert.equal(period.current.rates.value_realization, 33.3);
  // 全部: 7 + 機械 10 + 3 + 点検 5 = 25。
  assert.equal(period.all_current.sessions, 25);
  assert.equal(period.all_current.search_sessions, 16);
  assert.equal(period.all_current.rates.value_realization, 6.3);
  assert.deepEqual({ ...period.excluded, rules: undefined }, {
    rules: undefined, sessions: 25, human_sessions: 7, auto_visitors: 2, auto_sessions: 13, probe_sessions: 5
  });
  // 日別・流入元も人の数。
  assert.equal(period.daily.find(day => day.day === '2026-12-03').search_sessions, 1);
  assert.equal(period.sources.reduce((sum, row) => sum + row.search_sessions, 0), 3);
  // 既存の行は書き換え・削除しない。
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM growth_events').get().n, before);
});

test('Codex の KPI スナップショット（毎朝の報告）も同じ条件の人（推定）で数え、全部と除外数を添える', async () => {
  const snapshot = await codexKpiSnapshotSummary({ PRODUCT_DB: d1(setup()) }, NOW);
  const period = snapshot.periods['7d'];
  assert.equal(period.basis, 'HUMAN_ESTIMATED');
  assert.equal(period.current.counts.search_sessions, 3);
  assert.equal(period.all_current.counts.search_sessions, 16);
  assert.deepEqual(period.excluded, { auto_visitors: 2, auto_sessions: 13, probe_sessions: 5 });
  assert.equal(snapshot.north_star.actual_7d, 1);
  assert.equal(JSON.stringify(snapshot).includes('3000'), false, 'visitor IDs are not exposed');
});

test('kpiSql: WITH の有無どちらにも前置きでき、human=false は今の SQL のまま', () => {
  const plain = "SELECT COUNT(*) FROM growth_events WHERE occurred_at>=?1 AND occurred_at<?2 AND traffic_class<>'QA' /*HUMAN*/";
  assert.equal(kpiSql(plain, "'landing_view'", { human: false }).includes('kpi_'), false);
  assert.match(kpiSql(plain, "'landing_view'"), /^WITH kpi_raw AS[\s\S]*kpi_probe_sessions[\s\S]*\) SELECT COUNT/);
  assert.match(kpiSql('WITH base AS (SELECT 1 /*HUMAN*/) SELECT * FROM base', "'landing_view'"), /^WITH kpi_raw AS[\s\S]*\), base AS \(SELECT 1 AND COALESCE/);
});

test('点検は QA: /s/ は ?qa=1 を引き継ぎ、自分の撮影ブラウザ（auto-reel）は KPI から外れる', () => {
  const redirect = shortSearchRedirect('https://hoshilu.app/s/neckwarmer?utm_source=threads&qa=1');
  assert.equal(new URL(redirect.headers.get('location')).searchParams.get('qa'), '1');
  const plain = shortSearchRedirect('https://hoshilu.app/s/neckwarmer?utm_source=threads');
  assert.equal(new URL(plain.headers.get('location')).searchParams.has('qa'), false);
  assert.equal(isCrawlerUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Safari/604.1 HOSHILU-auto-reel'), true);
  assert.equal(isCrawlerUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Safari/604.1'), false);
});

test('?qa=1 の着地は既存の QA 判定に載る（画面側）', () => {
  const growth = readFileSync(new URL('../public/growth-analytics.mjs', import.meta.url), 'utf8');
  assert.match(growth, /params\.get\('qa'\) === '1'\) \{\s*urlAttribution\.source = 'qa_check';\s*urlAttribution\.medium = 'qa';/);
  const seo = readFileSync(new URL('../public/seo-article-analytics.mjs', import.meta.url), 'utf8');
  assert.match(seo, /queryParams\.get\('qa'\) === '1'/);
  const health = readFileSync(new URL('../scripts/check-production-health.mjs', import.meta.url), 'utf8');
  assert.match(health, /const cacheBust = `qa=1&monitor=/);
});

// 2026-12-25 大隆さん「今すぐ直して」（PDCA バックログ A5）: 商品ページを新しいタブで開くたびに別の訪問になり、
// 12/23 に商品ページを読んで楽天を押した人が「30 分に 3 訪問以上」で外れていた
test('30 分に 3 訪問以上の決まりは、商品ページ・購入先クリックのある訪問を数えない（検索だけの連打は今までどおり外す）', async () => {
  const db = setup();
  const insert = db.prepare(`INSERT INTO growth_events
    (event_id,event_type,locale,source,medium,campaign,content,marketplace,occurred_at,traffic_class,visitor_id,session_id)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`);
  const person = uuid('1100', 1);
  // 6 分で 4 訪問。どれも商品ページを開き、2 回は 5 秒後に楽天を押す（12/23 の実際の動き）
  for (let i = 0; i < 4; i += 1) {
    const s = uuid('1200', i); const start = at('2026-12-05T20:04:00.000Z', i * 100);
    insert.run(`p${i}a`, 'product_detail_view', 'JA', '', '', '', '', '', start, 'UNATTRIBUTED', person, s);
    insert.run(`p${i}b`, 'landing_view', 'JA', '', '', '', '', '', at(start, 2), 'UNATTRIBUTED', person, s);
    if (i % 2) insert.run(`p${i}c`, 'marketplace_click', 'JA', '', '', '', 'product_detail_top', 'RAKUTEN_JP', at(start, 7), 'UNATTRIBUTED', person, s);
  }
  const summary = await promotionDashboardSummary({ PRODUCT_DB: d1(db) }, NOW);
  const period = summary.business_kpis.periods['7d'];
  assert.equal(period.current.sessions, 7 + 4, '人として残る');
  assert.equal(period.current.outbound_sessions, 1 + 2, '商品ページからの楽天クリック 2 回も数える');
  assert.equal(period.excluded.auto_visitors, 2, '検索だけ 30 分 3 回の機械と、1 日 10 回の機械は今までどおり外す');
  const filter = readFileSync(new URL('../src/kpi-human-filter.mjs', import.meta.url), 'utf8');
  assert.match(filter, /FROM kpi_sessions WHERE visitor_id<>'' AND engaged=0/u);
});
