// 2026-12-07 指示書 docs/handoff/claude-inbox/2026-12-07-cowork-kpi-exclude-bots-and-tests.md（大隆さん 12/6「PDCA」）
// KPI の「人（推定）」を出すための除外条件。KPI 画面・Codex KPI スナップショット・毎朝の KPI 報告は、ここ 1 か所の条件で数える。
//
// 事実（本番 D1、12/2〜12/6）:
//  - 1 台（source=google）が 1 日 8〜24 セッション、検索だけ繰り返してクリック 0 → 商品発見率（全部）が 14% まで下がって見えた。
//  - /s/ の本番反映直後に、landing_view だけ・1 秒未満のセッションが同じ分に十数件ずつ（点検の一斉アクセス）。
//
// 除外（表示用の集計だけ。growth_events の行は書き換えない・消さない）:
//  1. 自動の疑い visitor: 1 日（JST）に 10 セッション以上、または 30 分以内に始まったセッションが 3 つ以上。
//     期間内のその visitor のセッションを全部外す。device_pauses の端末キーは秘密鍵付きハッシュで
//     growth_events の visitor_id と突き合わせられないため、visitor 単位の判定だけにする（指示書で可）。
//     2026-12-25 大隆さん「今すぐ直して」: 「30 分に 3 つ以上」は、商品ページを開いた・購入先を押した訪問を数えない。
//     訪問の印がタブごとに別だったため、商品ページを新しいタブで開くたびに別の訪問になり、
//     12/23 に商品ページを読んで 5 秒後に楽天を押した人が「6 分で 7 訪問」で外れていた（PDCA バックログ A5）。
//     「1 日 10 セッション以上」は今までどおり全部の訪問で数える。
//  2. 点検セッション: landing_view だけで 2 秒未満に終わったセッションが、同じ分（UTC の分）に 5 件以上かたまっている分の、その全セッション。
// 判定に使うのは KPI のイベント（BUSINESS_EVENT_SQL と同じ種類）だけ。全種類を読むと shop_viewed 等で 30 日の集計が重くなるため。
// QA（traffic_class='QA'）は従来どおり先に外す。

export const KPI_HUMAN_RULES = Object.freeze({
  sessionsPerDay: 10,
  burstSessions: 3,
  burstMinutes: 30,
  probeMaxSeconds: 2,
  probePerMinute: 5
});

// ?1=開始（ISO）、?2=終了（ISO）。eventTypeSql は "'landing_view','search_started',..." の形。
// 返すのは WITH の後ろに並べる CTE（先頭に WITH は付けない）: kpi_raw / kpi_sessions / kpi_ordered /
// kpi_auto_visitors / kpi_quick / kpi_probe_sessions。
export function kpiExclusionCtes(eventTypeSql) {
  const r = KPI_HUMAN_RULES;
  return `kpi_raw AS (
  SELECT visitor_id,session_id,event_type,occurred_at FROM growth_events
  WHERE event_type IN (${eventTypeSql}) AND occurred_at>=?1 AND occurred_at<?2 AND traffic_class<>'QA' AND session_id<>''
), kpi_sessions AS (
  SELECT session_id,MAX(visitor_id) AS visitor_id,MIN(occurred_at) AS started_at,MAX(occurred_at) AS ended_at,
    MIN(CASE WHEN event_type='landing_view' THEN 1 ELSE 0 END) AS landing_only,
    MAX(CASE WHEN event_type IN ('product_detail_view','marketplace_click') THEN 1 ELSE 0 END) AS engaged
  FROM kpi_raw GROUP BY session_id
), kpi_ordered AS (
  SELECT visitor_id,started_at,
    LEAD(started_at,${r.burstSessions - 1}) OVER (PARTITION BY visitor_id ORDER BY started_at) AS burst_end_at
  FROM kpi_sessions WHERE visitor_id<>'' AND engaged=0
), kpi_auto_visitors AS (
  SELECT visitor_id FROM kpi_sessions WHERE visitor_id<>''
    GROUP BY visitor_id,date(started_at,'+9 hours') HAVING COUNT(*)>=${r.sessionsPerDay}
  UNION
  SELECT visitor_id FROM kpi_ordered
    WHERE burst_end_at IS NOT NULL AND (julianday(burst_end_at)-julianday(started_at))*1440<=${r.burstMinutes}
), kpi_quick AS (
  SELECT session_id,substr(started_at,1,16) AS minute FROM kpi_sessions
  WHERE landing_only=1 AND (julianday(ended_at)-julianday(started_at))*86400<${r.probeMaxSeconds}
), kpi_probe_sessions AS (
  SELECT session_id FROM kpi_quick
  WHERE minute IN (SELECT minute FROM kpi_quick GROUP BY minute HAVING COUNT(*)>=${r.probePerMinute})
)`;
}

// growth_events の WHERE に足す条件（人だけ残す）。列名の前に別名が要る時は alias を渡す。
export function kpiHumanCondition(alias = '') {
  const p = alias ? `${alias}.` : '';
  // 古い行の NULL を NOT IN で落とさないよう COALESCE する（NULL NOT IN (...) は偽になる）。
  return `COALESCE(${p}visitor_id,'') NOT IN (SELECT visitor_id FROM kpi_auto_visitors)
    AND COALESCE(${p}session_id,'') NOT IN (SELECT session_id FROM kpi_probe_sessions)`;
}

// 「WITH ...」で始まる SQL か、WITH の無い SELECT に、除外の CTE を前置きする。
// SQL 中の /*HUMAN*/ を「AND <人だけ残す条件>」に置き換える（human=false なら空にして今の値＝全部）。
export function kpiSql(template, eventTypeSql, { human = true } = {}) {
  const sql = String(template);
  if (!human) return sql.replaceAll('/*HUMAN*/', '');
  const filled = sql.replaceAll('/*HUMAN*/', `AND ${kpiHumanCondition()}`);
  const ctes = kpiExclusionCtes(eventTypeSql);
  return /^\s*WITH\s/iu.test(filled)
    ? filled.replace(/^\s*WITH\s/iu, `WITH ${ctes}, `)
    : `WITH ${ctes} ${filled}`;
}

// 「機械・点検として除いた数」。件数だけ返す（visitor_id は出さない）。
export function kpiExclusionSummarySql(eventTypeSql) {
  return `WITH ${kpiExclusionCtes(eventTypeSql)}
SELECT
  (SELECT COUNT(*) FROM kpi_sessions) AS sessions,
  (SELECT COUNT(*) FROM kpi_auto_visitors) AS auto_visitors,
  (SELECT COUNT(*) FROM kpi_sessions WHERE visitor_id IN (SELECT visitor_id FROM kpi_auto_visitors)) AS auto_sessions,
  (SELECT COUNT(*) FROM kpi_probe_sessions
    WHERE session_id NOT IN (SELECT session_id FROM kpi_sessions WHERE visitor_id IN (SELECT visitor_id FROM kpi_auto_visitors))) AS probe_sessions,
  (SELECT COUNT(*) FROM kpi_sessions WHERE visitor_id NOT IN (SELECT visitor_id FROM kpi_auto_visitors)
    AND session_id NOT IN (SELECT session_id FROM kpi_probe_sessions)) AS human_sessions`;
}

const count = value => Math.max(0, Math.round(Number(value || 0)));
export function normalizeKpiExclusion(row = {}) {
  return {
    rules: { ...KPI_HUMAN_RULES },
    sessions: count(row.sessions),
    human_sessions: count(row.human_sessions),
    auto_visitors: count(row.auto_visitors),
    auto_sessions: count(row.auto_sessions),
    probe_sessions: count(row.probe_sessions)
  };
}
