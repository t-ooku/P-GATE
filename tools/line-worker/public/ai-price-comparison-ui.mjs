// v4.3 指示書 Priority 3: AI最安比較のUI。
//
// app.js の productCard() から window.HoshiluPriceComparison.attach(card,
// candidate) を呼んでもらう(ai-search-ui.mjsのHoshiluSearchブリッジと同じ
// パターン)。ここでDOMだけを見て後付けする方式(MutationObserver)にしない
// のは、実オファー(candidate.offers)というJSオブジェクトの生データが必要
// で、DOMからは復元できないため。

// AMAZON_JPは先頭に置く。サーバ側(validatePriceComparisonRequest)が先頭から
// 上限件数だけを採用するため、末尾に置くと将来モールが増えたときに黙って
// 落ちる。Amazonは適格販売3件の期限(2027-02-09)を抱えていて、最安比較は
// 購入意図が最も高い場面なので、ここから外れないことを優先する。
const DEFAULT_DIRECT_MARKETPLACES = ['AMAZON_JP', 'LOFT_JP', 'HANDS_JP', 'MATSUKIYO_JP', 'COSME_JP', 'QOO10_JP', 'ZOZOTOWN_JP'];
const autoOpenedComparisonKeys = new Set();
const hostedComparisonKeys = new Set();
document.addEventListener('hoshilu:search-execution-started', () => { autoOpenedComparisonKeys.clear(); hostedComparisonKeys.clear(); });

const copy = {
  JA: {
    button: '価格比較', title: '価格比較（AI最安比較）', loading: '比較しています…', error: '比較に失敗しました。もう一度お試しください。', retry: 'もう一度試す', close: '閉じる',
    autoTitle: '同じ商品の価格比較', autoNote: '確認から24時間以内・在庫ありの商品価格です。送料は購入先で確認してください。', collapse: '比較を閉じる', expand: '比較を開く',
    realLabel: '商品価格（送料別）', referenceLabel: '在庫は購入先で確認', estimateLabel: 'AI推定', unavailableLabel: '価格未取得', search: '価格の安い順で見る', searchDefault: 'この検索語で見る', empty: '比較できる情報がありませんでした。'
  },
  EN: {
    button: 'AI Price Compare', title: 'AI Price Compare', loading: 'Comparing…', error: 'Comparison failed. Please try again.', retry: 'Try again', close: 'Close',
    realLabel: 'Item price (shipping extra)', referenceLabel: 'Check stock at store', estimateLabel: 'AI estimate', unavailableLabel: 'Price not retrieved', search: 'View lowest price first', searchDefault: 'Search this phrase', empty: 'No comparison data available.'
  },
  ZH: {
    button: 'AI比价', title: 'AI比价', loading: '正在比较…', error: '比较失败，请重试。', retry: '重试', close: '关闭',
    realLabel: '商品价格（不含运费）', referenceLabel: '库存请在购买处确认', estimateLabel: 'AI推测', unavailableLabel: '无法推测价格', search: '按价格从低到高查看', searchDefault: '用这个关键词搜索', empty: '没有可比较的信息。'
  },
  KO: {
    button: 'AI 최저가 비교', title: 'AI 최저가 비교', loading: '비교하고 있습니다…', error: '비교에 실패했습니다. 다시 시도해 주세요.', retry: '다시 시도', close: '닫기',
    realLabel: '상품 가격(배송비 별도)', referenceLabel: '재고는 구매처에서 확인', estimateLabel: 'AI 추정', unavailableLabel: '가격 추정 불가', search: '낮은 가격순으로 보기', searchDefault: '이 검색어로 보기', empty: '비교할 정보가 없습니다.'
  }
};

function currentLanguage() {
  return document.querySelector('[data-language-select]')?.value || 'JA';
}

function textEl(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

function marketplaceLabel(marketplace) {
  return {LOFT_JP:'ロフト',HANDS_JP:'ハンズ',MATSUKIYO_JP:'マツキヨ',COSME_JP:'@cosme',QOO10_JP:'Qoo10',ZOZOTOWN_JP:'ZOZOTOWN',AMAZON_JP:'Amazon',RAKUTEN_JP:'楽天市場',YAHOO_JP:'Yahoo!ショッピング'}[marketplace] || String(marketplace || '').replace(/_JP$/, '');
}

async function fetchComparison(candidate, language) {
  const auth = window.HoshiluChatAuth;
  const token = await (auth?.requestToken?.() ?? '');
  if (!token) throw new Error('TURNSTILE_TOKEN_UNAVAILABLE');
  const title = String(candidate.display_name || candidate.product_name || candidate.asin || '').slice(0, 200);
  const response = await fetch('/api/price-comparison', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      product: { title, brand: candidate.manufacturer || '', category: candidate.search_category || candidate.related_category || '' },
      real_offers: Array.isArray(candidate.offers) ? candidate.offers : [],
      search_query: String(candidate.search_query || title).slice(0, 200),
      direct_marketplaces: DEFAULT_DIRECT_MARKETPLACES,
      language,
      session_id: auth?.sessionId || '',
      processing_notice_shown: true,
      turnstile_token: token
    })
  });
  const payload = await response.json();
  if (!response.ok || !payload.ok) throw new Error(payload.error || 'PRICE_COMPARISON_FAILED');
  return payload.result;
}

function renderRow(row, label, className) {
  const item = document.createElement('div');
  item.className = `price-compare-row ${className}`;
  item.append(textEl('span', 'price-compare-marketplace', marketplaceLabel(row.marketplace)));
  item.append(textEl('span', 'price-compare-badge', label));
  return item;
}

function outboundRel(marketplace) {
  return String(marketplace || '').toUpperCase() === 'AMAZON_JP'
    ? 'sponsored nofollow noopener noreferrer'
    : 'noopener noreferrer';
}

function appendSearchLink(item, row, t) {
  if (!row.search_url) return;
  const link = document.createElement('a');
  link.href = row.search_url; link.target = '_blank'; link.rel = outboundRel(row.marketplace);
  link.className = 'price-compare-search-link'; link.textContent = row.search_sort === 'PRICE_ASC' ? t.search : t.searchDefault;
  link.dataset.marketplace = String(row.marketplace || '');
  if (row.search_query) link.title = `${marketplaceLabel(row.marketplace)}: ${row.search_query}`;
  item.append(link);
}

function renderComparison(container, result, t) {
  container.replaceChildren();
  if (!result.real.length && !result.reference?.length && !result.ai_estimated.length && !result.unavailable.length) {
    container.append(textEl('p', 'price-compare-empty', t.empty));
    return;
  }
  for (const row of result.real) {
    const item = renderRow(row, t.realLabel, 'price-compare-row-real');
    item.append(textEl('strong', 'price-compare-amount', `¥${Number(row.price ?? row.total_cost).toLocaleString('ja-JP')}`));
    if (row.tracking_url) {
      const link = document.createElement('a');
      link.href = row.tracking_url; link.target = '_blank'; link.rel = outboundRel(row.marketplace);
      link.className = 'price-compare-link'; link.textContent = marketplaceLabel(row.marketplace);
      link.dataset.marketplace = String(row.marketplace || '');
      item.append(link);
    }
    appendSearchLink(item, row, t);
    container.append(item);
  }
  // 送料込みまでは確かめられていない実価格（参考）。商品ページへ直接進める。最安の判定には入っていない。
  for (const row of Array.isArray(result.reference) ? result.reference : []) {
    const item = renderRow(row, t.referenceLabel || '在庫は購入先で確認', 'price-compare-row-reference');
    item.append(textEl('strong', 'price-compare-amount', `¥${Number(row.price).toLocaleString('ja-JP')}`));
    if (row.tracking_url) {
      const link = document.createElement('a');
      link.href = row.tracking_url; link.target = '_blank'; link.rel = outboundRel(row.marketplace);
      link.className = 'price-compare-link'; link.textContent = marketplaceLabel(row.marketplace);
      link.dataset.marketplace = String(row.marketplace || '');
      item.append(link);
    }
    container.append(item);
  }
  for (const row of result.ai_estimated) {
    const item = renderRow(row, t.estimateLabel, 'price-compare-row-estimate');
    appendSearchLink(item, row, t);
    item.append(textEl('strong', 'price-compare-amount', `約¥${row.range_min.toLocaleString('ja-JP')}〜¥${row.range_max.toLocaleString('ja-JP')}`));
    if (row.confidence_label) item.append(textEl('span', 'price-compare-confidence', row.confidence_label));
    container.append(item);
  }
  for (const row of result.unavailable) {
    const item = renderRow(row, t.unavailableLabel, 'price-compare-row-unavailable');
    appendSearchLink(item, row, t);
    container.append(item);
  }
  if (result.cheapest_claim?.text) container.append(textEl('p', 'price-compare-claim price-compare-claim-real', result.cheapest_claim.text));
  if (result.confirmed_price_note) container.append(textEl('p', 'price-compare-claim price-compare-confirmed-note', result.confirmed_price_note));
  if (result.reference_note) container.append(textEl('p', 'price-compare-claim price-compare-reference-note', result.reference_note));
  if (result.hedged_claim?.text) container.append(textEl('p', 'price-compare-claim price-compare-claim-hedged', result.hedged_claim.text));
  if (result.disclaimer_required) container.append(textEl('p', 'price-compare-disclaimer', result.disclaimer_text));
}

function openComparisonDialog(candidate) {
  const language = currentLanguage();
  const t = copy[language] || copy.JA;
  const dialog = document.createElement('dialog');
  dialog.className = 'price-compare-dialog';
  const panel = document.createElement('div');
  panel.className = 'price-compare-dialog-card';
  const close = document.createElement('button');
  close.type = 'button'; close.className = 'price-compare-dialog-close'; close.setAttribute('aria-label', t.close); close.textContent = '✕';
  close.addEventListener('click', () => dialog.close());
  const title = textEl('strong', '', t.title);
  const body = document.createElement('div');
  body.className = 'price-compare-body';
  panel.append(close, title, body);
  dialog.append(panel);
  document.body.append(dialog);
  dialog.addEventListener('close', () => dialog.remove());

  function showError() {
    body.replaceChildren();
    body.append(textEl('p', 'price-compare-error', t.error));
    const retry = document.createElement('button');
    retry.type = 'button'; retry.className = 'price-compare-retry'; retry.textContent = t.retry;
    retry.addEventListener('click', load);
    body.append(retry);
  }

  async function load() {
    body.replaceChildren(textEl('p', 'price-compare-loading', t.loading));
    try {
      const result = await fetchComparison(candidate, language);
      renderComparison(body, result, t);
    } catch (error) {
      console.error('HOSHILU_PRICE_COMPARISON_FAILED', String(error?.message || error));
      showError();
    }
  }

  dialog.showModal();
  load();
}

function attach(card, candidate, { prominent = false } = {}) {
  if (!card || card.querySelector('.ai-price-compare-button')) return;
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'ai-price-compare-button';
  button.dataset.comparisonMode = 'manual';
  button.textContent = (copy[currentLanguage()] || copy.JA).button;
  button.addEventListener('click', (event) => {
    // This button can be mounted inside the card's purchase link.
    event.preventDefault();
    // Keep bubbling: delegated growth analytics records the comparison open.
    openComparisonDialog(candidate);
  });
  const auto = candidate?.auto_price_comparison;
  const autoKey = (auto?.real || []).map((row) => row.tracking_url || row.marketplace).sort().join('|');
  if (auto?.mode === 'AUTO_VERIFIED_REAL' && Array.isArray(auto.real) && auto.real.length >= 2 && (prominent || !hostedComparisonKeys.has(autoKey))) {
    if (prominent) hostedComparisonKeys.add(autoKey);
    const language = currentLanguage();
    const t = copy[language] || copy.JA;
    const panel = document.createElement('section');
    panel.className = 'price-compare-inline';
    panel.append(textEl('strong', 'price-compare-inline-title', t.autoTitle || t.title));
    const body = document.createElement('div');
    body.className = 'price-compare-body';
    renderComparison(body, {
      real: auto.real, reference: [], ai_estimated: [], unavailable: [],
      confirmed_price_note: t.autoNote || copy.JA.autoNote
    }, t);
    const toggle = document.createElement('button');
    toggle.type = 'button'; toggle.className = 'price-compare-inline-toggle';
    toggle.textContent = t.collapse || copy.JA.collapse;
    toggle.setAttribute('aria-expanded', 'true');
    toggle.addEventListener('click', (event) => {
      event.preventDefault();
      const expanded = toggle.getAttribute('aria-expanded') === 'true';
      body.hidden = expanded;
      toggle.setAttribute('aria-expanded', String(!expanded));
      toggle.textContent = expanded ? (t.expand || copy.JA.expand) : (t.collapse || copy.JA.collapse);
      if (!expanded) document.dispatchEvent(new CustomEvent('hoshilu:price-comparison-manual-opened'));
    });
    panel.append(body, toggle);
    card.append(panel);
    if (!autoOpenedComparisonKeys.has(autoKey)) {
      autoOpenedComparisonKeys.add(autoKey);
      document.dispatchEvent(new CustomEvent('hoshilu:price-comparison-auto-opened'));
    }
    return;
  }
  card.append(button);
}

function attachAutomatic(host, candidates = []) {
  const candidate = candidates.find((item) => item?.auto_price_comparison?.mode === 'AUTO_VERIFIED_REAL'
    && new Set(item.auto_price_comparison.real?.map((row) => row.marketplace)).size >= 2);
  if (candidate) attach(host, candidate, { prominent: true });
}
window.HoshiluPriceComparison = { attach, attachAutomatic };
