const grid = document.querySelector('#channelGrid');
const status = document.querySelector('#promotionStatus');
const refresh = document.querySelector('#refreshPromotion');
const logout = document.querySelector('#adminLogout');
const businessGrid = document.querySelector('#businessKpiGrid');
const northStarGrid = document.querySelector('#northStarGrid');
const unavailable = document.querySelector('#kpiUnavailable');
const insightGrid = document.querySelector('#insightGrid');
const valueFunnel = document.querySelector('#valueFunnel');
const trendChart = document.querySelector('#trendChart');
const qualityGrid = document.querySelector('#qualityGrid');
const sourceTable = document.querySelector('#sourceTable');
const marketplaceTable = document.querySelector('#marketplaceTable');
const searchQualityGrid = document.querySelector('#searchQualityGrid');
const shopSellerGrid = document.querySelector('#shopSellerGrid');
const shopStockGrid = document.querySelector('#shopStockGrid');
const buyFunnelGrid = document.querySelector('#buyFunnelGrid');
const priceRecordingGrid = document.querySelector('#priceRecordingGrid');
const reelShelfGrid = document.querySelector('#reelShelfGrid');
let businessKpis = null;
let kpiPeriod = '7d';

const labels = { X: 'X', INSTAGRAM: 'Instagram', TIKTOK: 'TikTok' };
const marketplaceLabels = {
  AMAZON_JP: 'Amazon', RAKUTEN_JP: '楽天市場', YAHOO_JP: 'Yahoo!ショッピング',
  QOO10_JP: 'Qoo10', SHEIN_JP: 'SHEIN', ZOZOTOWN_JP: 'ZOZOTOWN',
  SHOPLIST_JP: 'SHOPLIST', MUSINSA_JP: 'MUSINSA', BUYMA_JP: 'BUYMA',
  SNKRDUNK_JP: 'スニーカーダンク', LOFT_JP: 'ロフト', HANDS_JP: 'ハンズ',
  MATSUKIYO_JP: 'マツキヨ', COSME_JP: '@cosme', ABCMART_JP: 'ABC-MART'
};
const sourceLabels = {
  direct: '直接・不明', instagram: 'Instagram', x: 'X', tiktok: 'TikTok',
  google: 'Google', yahoo: 'Yahoo!', bing: 'Bing', line: 'LINE'
};
const searchInputLabels = {
  TEXT: '一言', SCREENSHOT: '画像選択', CAMERA: 'カメラ導線', SOCIAL_URL: '投稿URL',
  TEXT_SCREENSHOT: '一言＋画像選択', TEXT_CAMERA: '一言＋カメラ導線', TEXT_SOCIAL_URL: '一言＋投稿URL',
  SCREENSHOT_SOCIAL_URL: '画像選択＋投稿URL',
  CAMERA_SOCIAL_URL: 'カメラ導線＋投稿URL',
  TEXT_SCREENSHOT_SOCIAL_URL: '一言＋画像選択＋投稿URL',
  TEXT_CAMERA_SOCIAL_URL: '一言＋カメラ導線＋投稿URL'
};
const element = (tag, value = '', className = '') => {
  const node = document.createElement(tag);
  node.textContent = value;
  node.className = className;
  return node;
};
const dateTime = value => value ? new Intl.DateTimeFormat('ja-JP', {
  timeZone: 'Asia/Tokyo', month: 'numeric', day: 'numeric', weekday: 'short', hour: '2-digit', minute: '2-digit'
}).format(new Date(value)) : 'データなし';
const dayLabel = value => new Intl.DateTimeFormat('ja-JP', { timeZone: 'Asia/Tokyo', month: 'numeric', day: 'numeric' }).format(new Date(`${value}T00:00:00Z`));
const rate = value => value === null || value === undefined ? '—' : `${value}%`;
const seconds = value => value === null || value === undefined ? '—' : value < 60 ? `${Math.round(value)}秒` : `${Math.round(value / 6) / 10}分`;
const formatNumber = value => new Intl.NumberFormat('ja-JP').format(Number(value || 0));

function metric(label, value, tone = '', note = '') {
  const node = element('div', '', `promotion-metric ${tone}`.trim());
  node.append(element('span', label), element('strong', String(value)));
  if (note) node.append(element('small', note));
  return node;
}

function deltaText(value, unit = '%') {
  if (value === null || value === undefined) return '直前期間：比較不可';
  if (value === 0) return '直前期間と同じ';
  return `直前期間より${value > 0 ? '+' : ''}${value}${unit}`;
}

function northStarCard(label, value, delta, tone, definition, allValue = '') {
  const card = element('article', '', `north-star-card ${tone}`.trim());
  card.append(element('p', label, 'north-star-label'), element('strong', value, 'north-star-value'),
    element('span', delta, 'north-star-delta'));
  if (allValue) card.append(element('small', allValue, 'north-star-all'));
  card.append(element('small', definition, 'north-star-definition'));
  return card;
}

// 2026-12-07: 主表示は「人（推定）」。今の値（機械・点検を含む全部）は小さく横に。
const allText = (data, key) => data.all_current ? `全部 ${formatNumber(data.all_current[key])}` : '';
const allRateText = (data, key) => data.all_current ? `全部 ${rate(data.all_current.rates?.[key])}` : '';
function exclusionText(data) {
  const excluded = data.excluded;
  if (!excluded) return '';
  return `機械・点検として除いた数：自動の疑い ${formatNumber(excluded.auto_visitors)}台（${formatNumber(excluded.auto_sessions)}セッション）・点検 ${formatNumber(excluded.probe_sessions)}セッション`;
}

function renderNorthStar(data) {
  const current = data.current;
  const compared = data.comparison;
  northStarGrid.replaceChildren(
    northStarCard('North Star｜商品発見（人・推定）', formatNumber(current.value_sessions),
      deltaText(compared.counts.value_sessions), 'primary', `検索成功か商品ページと、価値行動が同一セッションにある件数（うち検索から ${formatNumber(current.search_value_sessions)}）。モール送客を含み、発生順序は未保証`,
      allText(data, 'value_sessions')),
    northStarCard('検索・商品ページとの併有率（人・推定）', rate(current.rates.value_realization),
      deltaText(compared.rates.value_realization, 'pt'), 'success', '商品発見セッション ÷（検索成功か商品ページを開いたセッション）（順序CVRではない）',
      allRateText(data, 'value_realization')),
    northStarCard('モール送客（人・推定）', formatNumber(current.outbound_sessions),
      deltaText(compared.counts.outbound_sessions), 'commerce', `検索成功か商品ページと、購入先クリックが同一セッションにある件数（うち検索から ${formatNumber(current.search_outbound_sessions)}）。注文数ではない`,
      allText(data, 'outbound_sessions')),
    northStarCard('登録者（累計）', formatNumber(businessKpis.registered_members),
      '本人確認済み通知先で重複除外', 'member', 'LINE・メールの登録者数')
  );
}

function renderInsights(data) {
  const cards = data.insights.map(item => {
    const card = element('article', '', `insight-card ${item.tone}`);
    card.append(element('strong', item.title), element('p', item.detail));
    return card;
  });
  insightGrid.replaceChildren(...cards);
}

function renderFunnel(data) {
  const current = data.current;
  const stages = [
    ['訪問', current.landing_sessions, null, 'landing_sessions'],
    ['検索開始', current.search_sessions, current.rates.visit_to_search, 'search_sessions'],
    ['検索成功', current.completed_search_sessions, current.rates.search_completion, 'completed_search_sessions'],
    ['商品発見', current.value_sessions, current.rates.value_realization, 'value_sessions'],
    ['モール送客', current.outbound_sessions,
      current.value_sessions > 0 ? Math.round(current.outbound_sessions / current.value_sessions * 1000) / 10 : null, 'outbound_sessions']
  ];
  const maximum = Math.max(1, ...stages.map(([, value]) => value));
  const rows = stages.map(([label, value, conversion, key], index) => {
    const row = element('div', '', 'funnel-row');
    const heading = element('div', '', 'funnel-row-head');
    heading.append(element('strong', label), element('span', formatNumber(value)));
    if (data.all_current) heading.append(element('small', allText(data, key), 'funnel-all'));
    const track = element('div', '', 'funnel-track');
    const fill = element('div', '', `funnel-fill stage-${index + 1}`);
    fill.style.width = `${Math.max(value ? 4 : 0, value / maximum * 100)}%`;
    track.append(fill);
    row.append(heading, track, element('small', conversion === null ? '起点' : `前段階との同一セッション併有率 ${rate(conversion)}`));
    return row;
  });
  const excludedLine = exclusionText(data);
  valueFunnel.replaceChildren(
    element('p', '人（推定）の数。各段階は同一期間・同一セッションの併有です。時系列CVR・離脱人数・購入数ではありません。', 'funnel-note'),
    ...rows,
    ...(excludedLine ? [element('p', excludedLine, 'funnel-note funnel-excluded')] : [])
  );
}

// 2026-10-24 大隆さん「日次推移は折れ線グラフも付けて」: 棒の上に折れ線（検索・商品発見・送客）と目盛りを重ねた SVG。
// 日付の抜け（0 件の日）も横軸に置き、傾きが見えるようにする。inline style は CSP（style-src 'self'）で使えないので属性だけで描く
const TREND_SERIES = [['search_sessions', 'search', '検索', '#9a86f2'], ['value_sessions', 'value', '商品発見', '#6245db'], ['outbound_sessions', 'outbound', '送客', '#22a863']];
function svgNode(tag, attributes = {}) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, String(value));
  return node;
}
function renderTrend(data) {
  const daily = Array.isArray(data.daily) ? data.daily : [];
  const firstActive = daily.findIndex(day => day.visitors || day.search_sessions || day.value_sessions || day.outbound_sessions);
  if (firstActive < 0) {
    trendChart.replaceChildren(element('p', '日別データはまだありません。', 'empty-row'));
    return;
  }
  const days = daily.slice(firstActive);
  const maximum = Math.max(1, ...days.map(day => Math.max(day.search_sessions || 0, day.value_sessions || 0, day.outbound_sessions || 0)));
  const legend = element('div', '', 'chart-legend');
  for (const [, className, name] of TREND_SERIES) {
    const item = element('span', name);
    item.dataset.series = className;
    legend.append(item);
  }
  const width = Math.max(320, days.length * 34 + 40);
  const height = 200;
  const left = 30; const top = 10; const bottom = 24; const right = 8;
  const plotWidth = width - left - right; const plotHeight = height - top - bottom;
  const step = plotWidth / Math.max(1, days.length);
  const x = index => left + step * (index + 0.5);
  const y = value => top + plotHeight - (value / maximum) * plotHeight;
  const svg = svgNode('svg', { viewBox: `0 0 ${width} ${height}`, class: 'trend-svg', role: 'img', 'aria-label': `日別推移 ${days.length}日分（検索・商品発見・送客）` });
  // 目盛り（0・半分・最大）
  const ticks = [...new Set([0, Math.round(maximum / 2), maximum])];
  for (const tick of ticks) {
    svg.append(svgNode('line', { x1: left, x2: width - right, y1: y(tick), y2: y(tick), class: 'trend-grid' }));
    const label = svgNode('text', { x: left - 4, y: y(tick) + 3, 'text-anchor': 'end', class: 'trend-tick' });
    label.textContent = String(tick);
    svg.append(label);
  }
  // 棒（薄く）
  const barWidth = Math.max(3, Math.min(8, step / 4));
  days.forEach((day, index) => {
    TREND_SERIES.forEach(([key, className], seriesIndex) => {
      const value = day[key] || 0;
      if (!value) return;
      const bar = svgNode('rect', { x: x(index) + (seriesIndex - 1) * barWidth - barWidth / 2, y: y(value), width: barWidth, height: Math.max(1, top + plotHeight - y(value)), rx: 1.5, class: `trend-bar ${className}` });
      const title = svgNode('title');
      title.textContent = `${dayLabel(day.day)} ${TREND_SERIES[seriesIndex][2]} ${value}件`;
      bar.append(title);
      svg.append(bar);
    });
  });
  // 折れ線と点
  for (const [key, className, name, color] of TREND_SERIES) {
    const points = days.map((day, index) => `${x(index).toFixed(1)},${y(day[key] || 0).toFixed(1)}`).join(' ');
    svg.append(svgNode('polyline', { points, fill: 'none', stroke: color, 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', class: `trend-line ${className}` }));
    days.forEach((day, index) => {
      const dot = svgNode('circle', { cx: x(index).toFixed(1), cy: y(day[key] || 0).toFixed(1), r: 2.6, fill: color, class: `trend-dot ${className}` });
      const title = svgNode('title');
      title.textContent = `${dayLabel(day.day)} ${name} ${day[key] || 0}件`;
      dot.append(title);
      svg.append(dot);
    });
  }
  // 日付（混まないように間引く）
  const every = days.length > 16 ? Math.ceil(days.length / 8) : days.length > 8 ? 2 : 1;
  days.forEach((day, index) => {
    if (index % every && index !== days.length - 1) return;
    const label = svgNode('text', { x: x(index), y: height - 8, 'text-anchor': 'middle', class: 'trend-day' });
    label.textContent = dayLabel(day.day);
    svg.append(label);
  });
  const frame = element('div', '', 'trend-frame');
  frame.append(svg);
  trendChart.replaceChildren(legend, frame);
}

function renderQuality(data) {
  const current = data.current;
  const coverageTone = (current.rates.tracking_coverage ?? 0) >= 90 ? 'success' : 'danger';
  qualityGrid.replaceChildren(
    metric('匿名ID付与率', rate(current.rates.tracking_coverage), coverageTone, '率分析の信頼性'),
    metric('計測イベント', formatNumber(current.events), '', 'QAを除外'),
    metric('流入判別率', rate(current.rates.attributed_sessions), '', 'UTM等で判別できたセッション'),
    metric('検索失敗率', rate(current.rates.search_failure), current.failed_search_sessions ? 'danger' : '', '失敗イベント ÷ 検索開始（検索正答率ではない）'),
    metric('平均検索時間', seconds(current.avg_search_seconds), '', '開始から成功まで'),
    metric('最終計測', dateTime(current.last_event_at), '', '本番イベントの鮮度')
  );
}

function table(headers, rows) {
  const tableNode = element('table', '', 'data-table');
  const head = document.createElement('thead');
  const headRow = document.createElement('tr');
  headers.forEach(label => headRow.append(element('th', label)));
  head.append(headRow);
  const body = document.createElement('tbody');
  rows.forEach(values => {
    const row = document.createElement('tr');
    values.forEach((value, index) => row.append(element(index ? 'td' : 'th', value)));
    body.append(row);
  });
  tableNode.append(head, body);
  return tableNode;
}

function renderSources(data) {
  if (!data.sources.length) {
    sourceTable.replaceChildren(element('p', '流入元データはまだありません。', 'empty-row'));
    return;
  }
  sourceTable.replaceChildren(table(['流入元', '検索', '商品発見', '価値率', '送客'], data.sources.map(row => [
    sourceLabels[row.source] || row.source, formatNumber(row.search_sessions), formatNumber(row.value_sessions),
    rate(row.value_rate), formatNumber(row.outbound_sessions)
  ])));
}

function renderMarketplaces(data) {
  if (!data.marketplaces.length) {
    marketplaceTable.replaceChildren(element('p', 'モール送客はまだありません。', 'empty-row'));
    return;
  }
  const total = data.marketplaces.reduce((sum, row) => sum + row.outbound_sessions, 0);
  // 2026-09-03 §17: モール別に「表示」「クリック率」を並べる。表示の計測開始は
  // 2026-09-03。それ以前の期間はクリック率がnullで返るので「未計測」と表示し、
  // 0%とは区別する。
  marketplaceTable.replaceChildren(table(['モール', '送客', '構成比', '表示', 'クリック率'], data.marketplaces.map(row => [
    marketplaceLabels[row.marketplace] || row.marketplace, formatNumber(row.outbound_sessions),
    rate(total ? Math.round(row.outbound_sessions / total * 1000) / 10 : null),
    formatNumber(row.impressions || 0),
    row.click_rate === null || row.click_rate === undefined ? '未計測' : rate(row.click_rate)
  ])));
}

function renderDetailKpis(data) {
  const current = data.current;
  const mix = data.search_input_mix || { total_searches: 0, counts: {}, rates: {}, performance: {} };
  const mall = data.search_to_mall || { sessions: 0, one_tap_rate: null, definition: '' };
  const mixNote = Object.keys(searchInputLabels).map(type => {
    const row = mix.performance[type] || {};
    return `${searchInputLabels[type]} 受理${formatNumber(row.attempts)}・成功${formatNumber(row.completed)}（${rate(row.success_rate)}）・送客${formatNumber(row.outbound)}（CVR ${rate(row.outbound_rate)}）`;
  }).join(' / ');
  businessGrid.replaceChildren(
    metric('匿名訪問者', formatNumber(current.visitors)), metric('訪問セッション', formatNumber(current.sessions)),
    metric('再訪ユーザー率', rate(current.rates.repeat_visitor)), metric('検索開始率', rate(current.rates.visit_to_search)),
    metric('検索成功率', rate(current.rates.search_completion)), metric('価格比較到達率', rate(current.rates.comparison_reach)),
    metric('モール送客率', rate(current.rates.marketplace_outbound), 'success'),
    metric('無料会員登録率', rate(current.rates.registration), '',
      `${formatNumber(current.registration_sessions)}登録 ÷ 着地セッション`),
    metric('検索成功後の保存', formatNumber(current.wish_sessions)),
    metric('継続検索の条件保存', formatNumber(current.continuous_search_save_sessions), '', '端末または会員DBへの保存'),
    metric('継続検索の有効化回数', formatNumber(current.continuous_search_enabled_count), '', '認証済み会員DBのOFF→ON・新規有効化'),
    metric('共有開始', formatNumber(current.share_sessions)),
    metric('平均価値到達時間', seconds(current.avg_value_seconds)),
    metric('検索→モール到達 時間', mall.sessions ? `中央値 ${seconds(mall.median_seconds)}` : '—', '',
      mall.sessions ? `${formatNumber(mall.sessions)}セッション・平均 ${seconds(mall.avg_seconds)}・上位90% ${seconds(mall.p90_seconds)}` : 'モール到達セッションなし'),
    metric('検索→モール到達 タップ数', mall.sessions ? `平均 ${mall.avg_taps}回` : '—', mall.one_tap_rate !== null && mall.one_tap_rate >= 50 ? 'success' : '',
      mall.sessions ? `1タップで到達 ${formatNumber(mall.one_tap_sessions)}件（${rate(mall.one_tap_rate)}）｜${mall.definition}` : ''),
    metric('受理検索の入力構成', `${formatNumber(mix.total_searches)}件`, '',
      `${mixNote}｜${mix.rate_definition || '割合は受理検索に占める構成比'}`)
  );
}

// 2026-09-17 第2指示書 §18: 検索品質タブ。回数だけ（QA 除外、検索文なし）
let tabData = { search_quality: null, shop_seller: null, buy_funnel: null };
function renderSearchQuality() {
  if (!searchQualityGrid) return;
  const period = tabData.search_quality?.periods?.[kpiPeriod];
  if (!period) { searchQualityGrid.replaceChildren(element('p', '検索品質データを取得できません。', 'empty-row')); return; }
  searchQualityGrid.replaceChildren(
    metric('検索開始', formatNumber(period.search_started), '', `${period.days}日`),
    // 2026-12-21: 成功率は「検索を始めた訪問のうち成功した訪問」。開始の記録が無い成功は別に出す（100% を超えないように）
    metric('検索成功', formatNumber(period.search_completed), '', `成功率 ${rate(period.completion_rate)}（検索を始めた訪問 ${formatNumber(period.search_sessions)} のうち）`),
    ...(period.completed_without_start_sessions ? [metric('開始の記録が無い成功', formatNumber(period.completed_without_start_sessions), '', '訪問の数。SNS からの自動検索など')] : []),
    metric('検索失敗・行き止まり', formatNumber(period.search_failed), period.search_failed ? 'danger' : '', `失敗率 ${rate(period.failure_rate)}`),
    metric('品質低下（degraded）', formatNumber(period.search_degraded), period.search_degraded ? 'danger' : ''),
    metric('「これです」', formatNumber(period.result_confirmed)),
    metric('「違う」', formatNumber(period.result_rejected), period.rejected_rate !== null && period.rejected_rate >= 30 ? 'danger' : '', `違う率 ${rate(period.rejected_rate)}`),
    metric('ホシっとく（条件保存）', formatNumber(period.wish_saved)),
    metric('継続検索の条件保存', formatNumber(period.continuous_search_saved)),
    metric('希望価格ウォッチ', formatNumber(period.target_price_watch_set)),
    metric('通知を開いた', formatNumber(period.notification_opened))
  );
}
// SHOP・Seller タブ。回数と件数だけ、推定売上・CV は出さない（§23）
function renderShopSeller() {
  if (!shopSellerGrid || !shopStockGrid) return;
  const period = tabData.shop_seller?.periods?.[kpiPeriod];
  if (!period) { shopSellerGrid.replaceChildren(element('p', 'SHOP・Seller データを取得できません。', 'empty-row')); shopStockGrid.replaceChildren(); return; }
  shopSellerGrid.replaceChildren(
    metric('横断検索', formatNumber(period.shop_searches), '', `${period.days}日｜着地 ${formatNumber(period.landing_view)} に対して開始率 ${rate(period.shop_search_start_rate)}`),
    metric('条件に一致', formatNumber(period.shop_search_exact), 'success', `完全一致率 ${rate(period.exact_rate)}`),
    metric('近い商品だけ', formatNumber(period.shop_search_near), '', `近似商品率 ${rate(period.near_rate)}`),
    metric('見つからない', formatNumber(period.shop_search_none), period.shop_search_none ? 'danger' : '', `0件率 ${rate(period.zero_result_rate)}`),
    metric('ホシっとく（需要保存）', formatNumber(period.demand_saved), '', `会員 ${formatNumber(period.demand_saved_member)}・未登録 ${formatNumber(period.demand_saved_guest)}｜0件→ホシっとく率 ${rate(period.zero_to_demand_rate)}｜近い・0件合算 ${rate(period.demand_to_search_rate)}`),
    metric('一致して通知', formatNumber(period.demand_matched), period.demand_matched ? 'success' : '', `後日マッチ率 ${rate(period.demand_match_rate)}｜Seller 登録・同期で HOSHILU が一致と判定`),
    metric('ショップ閲覧', formatNumber(period.shop_viewed), '', 'クローラ除外'),
    metric('ショップをホシる', formatNumber(period.shop_followed), '', `ホシる率 ${rate(period.shop_follow_rate)}｜解除 ${formatNumber(period.shop_unfollowed)}`),
    metric('クーポン押下', formatNumber(period.coupon_clicked)),
    metric('販売者ページ閲覧', formatNumber(period.seller_landing_view), '', `CTA 押下 ${formatNumber(period.seller_cta_clicked)}（${rate(period.seller_cta_rate)}）`)
  );
  const stock = tabData.shop_seller?.stock || {};
  const count = value => value === null || value === undefined ? '未計測' : formatNumber(value);
  shopStockGrid.replaceChildren(
    metric('掲載中ショップ', count(stock.active_shops)),
    metric('Business 契約', count(stock.business_sellers), '', '旧請求基盤の有効契約'),
    metric('Seller 相談受付', count(stock.seller_inquiries), '', '保存済みの相談件数。送信数ではありません'),
    metric('30日無料を開始', count(stock.seller_trials_started), '', `掲載 ${count(stock.seller_listing_trials_started)}・Light ${count(stock.seller_light_trials_started)}・Standard ${count(stock.seller_standard_trials_started)}`),
    metric('有料契約確認済み', count(stock.seller_paid_contracts), stock.seller_paid_contracts ? 'success' : '', 'Stripeの支払確認済みだけ'),
    metric('探し中の需要（OPEN）', count(stock.open_demands)),
    metric('見つかった需要（MATCHED）', count(stock.matched_demands), stock.matched_demands ? 'success' : ''),
    metric('Seller に見える需要', count(stock.demand_groups_5plus), '', '同じ条件を 5 人以上が探しているもの'),
    metric('ショップのホシる', count(stock.shop_follows))
  );
}
// 2026-10-02 指示書「今ほしい人が買うためのサービス」§12: 購入導線タブ。回数と計測できる率だけ。
function renderBuyFunnel() {
  if (!buyFunnelGrid || !priceRecordingGrid) return;
  const period = tabData.buy_funnel?.periods?.[kpiPeriod];
  if (!period) { buyFunnelGrid.replaceChildren(element('p', '購入導線データを取得できません。', 'empty-row')); priceRecordingGrid.replaceChildren(); return; }
  const count = value => value === null || value === undefined ? '未計測' : formatNumber(value);
  buyFunnelGrid.replaceChildren(
    metric('訪問（着地）', formatNumber(period.landing_view), '', `${period.days}日｜クローラ除外`),
    metric('検索開始', formatNumber(period.search_started), '', `成功 ${formatNumber(period.search_completed)}（${rate(period.search_completion_rate)}）`),
    metric('商品詳細を開いた', formatNumber(period.product_detail_view), period.product_detail_view ? 'success' : '', `検索から ${formatNumber(period.product_detail_from_search)}・BUZZから ${formatNumber(period.product_detail_from_buzz)}`),
    metric('検索→商品詳細 到達率', rate(period.search_to_detail_rate), '', '検索成功のうち、結果カードから商品詳細を開いた割合'),
    metric('商品詳細→購入先クリック', formatNumber(period.detail_marketplace_click), period.detail_marketplace_click ? 'success' : '', `到達率 ${rate(period.detail_to_click_rate)}`),
    metric('購入先クリック（全体）', formatNumber(period.marketplace_click), '', `訪問に対して ${rate(period.landing_to_click_rate)}`),
    // 2026-12-28（バックログ A2）: ブラウザで押した印のある通過を主に。印の無い通過は名乗らない機械が多い（12/28 から記録）
    metric('/go 実通過（商品詳細から・ブラウザの印あり）', count(period.detail_outbound_go_browser), '', `印なしも含む ${count(period.detail_outbound_go)}｜全体 ${count(period.outbound_go_total_browser)}（印なしも含む ${count(period.outbound_go_total)}）｜印は 12/28 から記録`),
    metric('価格比較を開いた', formatNumber(period.price_comparison_opened))
  );
  const stock = tabData.buy_funnel?.price_recording || {};
  priceRecordingGrid.replaceChildren(
    metric('記録した価格（行）', count(stock.rows), '', '1商品×1販売先×1日で1行'),
    metric('記録している商品', count(stock.products)),
    metric('記録開始日', stock.since || '未計測', '', stock.latest ? `最新 ${stock.latest}` : '')
  );
}
const TAB_KEY = 'hoshilu_admin_kpi_tab';
function activateTab(name) {
  document.querySelectorAll('[data-kpi-tab]').forEach(button => {
    const active = button.dataset.kpiTab === name;
    button.classList.toggle('active', active); button.setAttribute('aria-selected', active ? 'true' : 'false');
  });
  document.querySelectorAll('[data-kpi-panel]').forEach(panel => { panel.hidden = panel.dataset.kpiPanel !== name; });
  try { localStorage.setItem(TAB_KEY, name); } catch {}
}
document.querySelectorAll('[data-kpi-tab]').forEach(button => button.addEventListener('click', () => activateTab(button.dataset.kpiTab)));
try { const saved = localStorage.getItem(TAB_KEY); if (saved && document.querySelector(`[data-kpi-tab="${saved}"]`)) activateTab(saved); } catch {}

// 2026-12-18 トップの「Instagramで紹介中」の棚
function renderReelShelf() {
  if (!reelShelfGrid) return;
  const period = tabData.home_reel_shelf?.periods?.[kpiPeriod];
  if (!period) { reelShelfGrid.replaceChildren(element('p', '棚のデータを取得できません。', 'empty-row')); return; }
  reelShelfGrid.replaceChildren(
    metric('棚が見えた', formatNumber(period.views), '', `${period.days}日｜Instagramから ${formatNumber(period.view_instagram)}・それ以外 ${formatNumber(period.view_other)}`),
    metric('棚から商品を押した', formatNumber(period.clicks), period.clicks ? 'success' : '', `押した率 ${rate(period.click_rate)}（Instagramから ${rate(period.click_rate_instagram)}・それ以外 ${rate(period.click_rate_other)}）`),
    metric('棚から開いた商品ページ', formatNumber(period.product_detail_view), '', 'utm_medium=home_reel_shelf'),
    metric('棚経由の購入先クリック', formatNumber(period.marketplace_click), period.marketplace_click ? 'success' : '', 'utm_medium=home_reel_shelf')
  );
}

function renderBusinessKpis() {
  renderSearchQuality(); renderShopSeller(); renderBuyFunnel(); renderReelShelf();
  if (!businessKpis) return;
  if (businessKpis.status !== 'READY') {
    unavailable.hidden = false;
    unavailable.textContent = 'KPIデータを取得できません。計測DBの移行状態を確認してください。SNS運用データは下に表示します。';
    northStarGrid.replaceChildren(); insightGrid.replaceChildren(); valueFunnel.replaceChildren();
    trendChart.replaceChildren(); qualityGrid.replaceChildren(); sourceTable.replaceChildren(); marketplaceTable.replaceChildren(); businessGrid.replaceChildren();
    return;
  }
  unavailable.hidden = true;
  const data = businessKpis.periods[kpiPeriod];
  renderNorthStar(data); renderInsights(data); renderFunnel(data); renderTrend(data); renderQuality(data);
  renderSources(data); renderMarketplaces(data); renderDetailKpis(data);
}

function renderSocialFunnel(channel) {
  const section = element('section', '', 'promotion-funnel');
  section.append(element('h3', '直近7日 購買導線'), element('p', 'SNS流入のイベント件数（QA除外）', 'funnel-note'));
  const steps = element('div', '', 'funnel-steps');
  steps.append(metric('流入', channel.funnel_7d.landing_view), metric('検索開始', channel.funnel_7d.search_started),
    metric('検索成功', channel.funnel_7d.search_completed), metric('商品反応', channel.funnel_7d.ai_result_clicked + channel.funnel_7d.ranking_result_clicked),
    metric('価格比較', channel.funnel_7d.price_comparison_opened), metric('モール送客', channel.funnel_7d.marketplace_click, 'success'));
  const rates = element('div', '', 'funnel-rates');
  rates.append(metric('検索成功率', rate(channel.funnel_rates_7d.search_completion)),
    metric('比較到達率', rate(channel.funnel_rates_7d.comparison_reach)),
    metric('送客率', rate(channel.funnel_rates_7d.marketplace_outbound), 'success'));
  section.append(steps, rates);
  return section;
}

function renderChannel(channel) {
  const card = element('article', '', 'auth-card promotion-channel');
  const head = element('div', '', 'promotion-channel-head');
  const title = element('div');
  title.append(element('p', channel.schedule, 'eyebrow'), element('h2', labels[channel.platform] || channel.platform));
  head.append(title, element('span', channel.configured ? '接続済み' : '未接続', `channel-state ${channel.configured ? 'ready' : 'off'}`));
  const next = element('div', '', 'next-post');
  next.append(element('span', '次回予定'), element('strong', dateTime(channel.next?.scheduled_at)),
    element('p', channel.next?.caption || '予約された投稿はありません。'));
  const metrics = element('div', '', 'promotion-metrics');
  metrics.append(metric('予約', channel.counts.approved), metric('公開済み', channel.counts.published, 'success'),
    metric('失敗', channel.counts.failed, channel.counts.failed ? 'danger' : ''));
  const recent = element('div', '', 'recent-posts');
  recent.append(element('h3', '直近の結果'));
  if (!channel.recent.length) recent.append(element('p', '公開・失敗履歴はありません。', 'empty-row'));
  for (const post of channel.recent) {
    const row = element('div', '', 'recent-post');
    row.append(element('span', post.status === 'PUBLISHED' ? '公開' : '失敗', `post-state ${post.status === 'PUBLISHED' ? 'published' : 'failed'}`),
      element('time', dateTime(post.published_at || post.scheduled_at)), element('p', post.caption), element('small', post.last_error || ''));
    recent.append(row);
  }
  card.append(head, next, metrics, renderSocialFunnel(channel), recent);
  return card;
}

async function load() {
  refresh.disabled = true;
  status.textContent = '経営KPIを確認しています。';
  try {
    const response = await fetch('/api/admin/promotion-dashboard', { cache: 'no-store' });
    if (response.status === 401) return location.replace('/admin-login');
    if (!response.ok) throw new Error('PROMOTION_STATUS_FAILED');
    const payload = await response.json();
    businessKpis = payload.business_kpis;
    tabData = { search_quality: payload.search_quality || null, shop_seller: payload.shop_seller || null, buy_funnel: payload.buy_funnel || null, home_reel_shelf: payload.home_reel_shelf || null };
    renderBusinessKpis();
    grid.replaceChildren(...(payload.channels || []).map(renderChannel));
    const warning = payload.social_warnings?.length ? '・SNSデータの一部を取得できません' : '';
    status.textContent = `更新 ${dateTime(payload.generated_at)}${warning}`;
  } catch {
    status.textContent = '経営KPIを取得できません。再読み込みしてください。';
  } finally {
    refresh.disabled = false;
  }
}

refresh.addEventListener('click', load);
document.querySelectorAll('[data-kpi-period]').forEach(button => button.addEventListener('click', () => {
  kpiPeriod = button.dataset.kpiPeriod;
  document.querySelectorAll('[data-kpi-period]').forEach(item => item.classList.toggle('active', item === button));
  renderBusinessKpis();
}));
logout.addEventListener('click', async () => {
  logout.disabled = true;
  try {
    const response = await fetch('/api/admin/logout', { method: 'POST' });
    if (!response.ok) throw new Error('LOGOUT_FAILED');
    location.replace('/admin-login');
  } catch {
    status.textContent = 'ログアウトできません。';
    logout.disabled = false;
  }
});
load();

// 検索品質カナリア(docs/HOSHILU_SUCCESS_DIRECTIVE_2026-09-03.md §37/§54)を手動実行し、
// 固定クエリごとの PASS/FAIL・判定コード・本命候補名を表示する。
const canaryButton = document.querySelector('#runSearchQaCanary');
const canaryResult = document.querySelector('#searchQaCanaryResult');
canaryButton?.addEventListener('click', async () => {
  canaryButton.disabled = true;
  status.textContent = '検索品質カナリアを実行中です（9件・1〜2分）。';
  try {
    const response = await fetch('/api/internal/search/qa-canary', { method: 'POST' });
    const payload = await response.json();
    if (!response.ok || !payload.ok) throw new Error(payload.error || 'CANARY_FAILED');
    const lines = (payload.results || []).map((row) => `${row.status === 'PASS' ? '✅' : '❌'} ${row.id} ${row.code}${row.error ? ` ${row.error}` : ''}${row.missing_malls?.length ? ` 欠落:${row.missing_malls.join(',')}` : ''} | ${row.top_marketplace || '-'} | ${row.top_name || '(候補なし)'}`);
    canaryResult.textContent = `${payload.passed}/${payload.total} PASS\n${lines.join('\n')}`;
    canaryResult.hidden = false;
    status.textContent = `検索品質カナリア完了：${payload.passed}/${payload.total} PASS`;
  } catch (error) {
    status.textContent = `検索品質カナリアを実行できません：${error.message}`;
  } finally {
    canaryButton.disabled = false;
  }
});
