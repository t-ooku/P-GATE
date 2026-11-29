// 2026-09-22 大隆さん指示書「HOSHILU 検索結果UI統合改修」の画面側。
//
// 「ホシルからの提案」と「web検索から発見」を上下に分けず、**「見つかった商品」1本**で出す。
// 並び順・重複排除・60件の上限はサーバー（src/unified-results.mjs）が決めている。
// ここは決まった順番をそのまま描くだけで、並べ替えない（§28 位置が動くのを防ぐ）。
// 2026-09-24 大隆さん決定「順もユーザーが変えられる」: 「おすすめ順／安い順」を切り替えられる。
// 安い順の並びもサーバーが作って渡す（price_order）。ここは渡された2つの並びのどちらを描くか選ぶだけ。
// 勝手には切り替わらない。押した人の画面だけが、押したときにだけ変わる。
//
// カードは小さく（§10）。出すのは:
//   ・商品画像 ・商品名（2行で切る）・ショップ名 ・ソースのバッジ
//   ・HOSHILU商品だけ 価格 ・♡ ホシっとく
// Web商品に価格は出さない。ページに書いてあった数字を読んだだけで、
// HOSHILU が API で確認したものではないから（§7）。
//
// 12件ずつ出す（§11）。60枚の画像を最初から読み込ませない。
const COPY = {
  found: (n) => `${n}件見つかりました`,
  capped: (n) => `${n}件表示中`,
  more: 'さらに見る',
  narrow: '条件を絞ると、さらに近い商品を探せます。',
  none: '検索語の条件に合う商品は見つかりませんでした。言葉を変えるか減らすと見つかることがあります。',
  priceUnknown: '価格は商品ページで確認',
  priceListedNote: '参考価格・検索時点',
  open: '商品を見る',
  reviews: '💬 口コミ',
  keep: '♡ ホシっとく',
  kept: '♥ ホシっとく済み',
  listing: '一覧ページ',
  // 2026-10-08 大隆さん指示: 文言は「過去の価格と比べる」、見た目はボタン（unified-results-ui.css）。
  detail: '過去の価格と比べる',
  openListing: 'このモールの一覧を見る',
  badge: { HOSHILU: 'HOSHILU', HOSHILU_SHOP: 'HOSHILU SHOP', WEB: 'Web' },
  sortLabel: '並び順',
  sort: { recommended: 'おすすめ順', cheap: '安い順' },
  // 2026-10-03 大隆さん指示「間に合わなかったモールも『さらに見る』で」
  followup: (malls) => `間に合わなかった ${malls} の結果も見る`,
  followupBusy: '取りに行っています…',
  followupAdded: (n) => `${n}件を追加表示しました`,
  followupNone: '追加の商品はありませんでした',
  followupFailed: '取得できませんでした'
};
// 2026-10-03: 続きで取り直すレーン名 → 画面に出すモール名（文字だけ。ロゴは使わない）。
const LANE_MALL = {
  rakuten_catalog_connected: '楽天市場', rakuten_catalog_refined: '楽天市場',
  yahoo_catalog_connected: 'Yahoo!ショッピング', yahoo_catalog_refined: 'Yahoo!ショッピング',
  zozotown_official_store: 'ZOZOTOWN', hands_official_store: 'ハンズ', matsukiyo_official_store: 'マツキヨ',
  cosme_official_store: '@cosme', abcmart_official_store: 'ABC-MART'
};
export function followupMallLabel(lanes = []) {
  return [...new Set((Array.isArray(lanes) ? lanes : []).map((key) => LANE_MALL[key] || '').filter(Boolean))].join('・');
}
const PAGE = 12;
// 2026-10-01 大隆さん指示「ホシルの商品提示も、楽天市場やYahoo!ショッピングと表記して」。
// HOSHILU が API で確認した商品は、バッジを「HOSHILU」ではなく販売先のモール名にする。モール名は文字だけ（ロゴは使わない）。
const MALL_LABEL = { RAKUTEN_JP: '楽天市場', YAHOO_JP: 'Yahoo!ショッピング', AMAZON_JP: 'Amazon' };
export function priceEvidenceText(item) {
  if (item?.source === 'WEB' || !(Number(item?.price_jpy) > 0)) return '';
  const parts = ['商品価格（送料別）'];
  if (item.price_marketplace && item.price_marketplace !== item.marketplace) {
    parts.push(`価格元：${MALL_LABEL[item.price_marketplace] || '別の販売先'}`);
  }
  const observed = item.price_observed_at;
  if (typeof observed === 'string' && /^\d{4}-\d{2}-\d{2}T/u.test(observed) && Number.isFinite(Date.parse(observed))) {
    parts.push(`${new Intl.DateTimeFormat('ja-JP', { timeZone: 'Asia/Tokyo', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(observed))}確認`);
  } else parts.push('確認時刻不明');
  return parts.join('・');
}
function badgeText(item) {
  if (item.source === 'HOSHILU' && MALL_LABEL[item.marketplace]) return MALL_LABEL[item.marketplace];
  return COPY.badge[item.source] || COPY.badge.WEB;
}

const el = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

// 2026-10-09 大隆さん決定「一番上にPR枠を最大2件」（HOSHILU Seller 月額1,980円の優先出品）。
// サーバー（src/search-pr.mjs）が、検索語の条件をすべて満たす月額契約店の商品だけを unified.sponsored で渡す。
// お金をもらって上に出す枠なので、必ず「PR」と書き、通常の列（unified-list）とは別の箱に入れる（混ぜない）。
// 押されたら掲載店の計測（source=seller_pilot・campaign=掲載ID）に販売先への移動として1件残す。
const PR_COPY = {
  head: 'HOSHILU Seller の掲載商品',
  aria: 'PR：HOSHILU Seller の掲載商品',
  priceUnknown: '価格はリンク先で確認',
  open: (mall) => `${mall}で見る`
};
function prPriceText(item) {
  const price = Number(item?.price_jpy);
  if (!Number.isFinite(price) || price <= 0) return '';
  const match = /^\d{4}-(\d{2})-(\d{2})$/u.exec(String(item?.price_verified_at || ''));
  if (!match) return '';
  return `¥${price.toLocaleString('ja-JP')}（${Number(match[1])}/${Number(match[2])}確認）`;
}
function recordPrClick(item) {
  import('./growth-identity.mjs').then(({ growthVisitorId, growthSessionId }) => fetch('/api/events', {
    method: 'POST', headers: { 'content-type': 'application/json' }, keepalive: true,
    body: JSON.stringify({ event_type: 'marketplace_click', visitor_id: growthVisitorId(), session_id: growthSessionId(),
      source: 'seller_pilot', medium: 'search_pr', campaign: String(item.pilot_id || ''), content: String(item.product_id || '') })
  })).catch(() => {});
}
export function prBlock(sponsored) {
  const items = (Array.isArray(sponsored) ? sponsored : [])
    .filter((item) => /^https:\/\//u.test(String(item?.url || '')) && item?.product_name && item?.label === 'PR')
    .slice(0, 2);
  if (!items.length) return null;
  const box = el('section', 'unified-pr');
  box.setAttribute('aria-label', PR_COPY.aria);
  const head = el('p', 'unified-pr-head');
  head.append(el('span', 'unified-pr-badge', 'PR'), document.createTextNode(PR_COPY.head));
  box.append(head);
  const list = el('div', 'unified-pr-list');
  for (const item of items) {
    const link = el('a', 'unified-pr-card');
    link.href = item.url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer sponsored';
    const figure = el('div', 'unified-pr-image');
    if (/^https:\/\//u.test(String(item.image_url || ''))) {
      const img = document.createElement('img');
      img.src = item.image_url; img.alt = ''; img.loading = 'lazy'; img.decoding = 'async'; img.referrerPolicy = 'no-referrer';
      img.addEventListener('error', () => img.remove(), { once: true });
      figure.append(img);
    }
    figure.append(el('span', 'unified-pr-badge unified-pr-badge-on-image', 'PR'));
    const body = el('div', 'unified-pr-body');
    body.append(el('strong', 'unified-pr-name', item.product_name));
    body.append(el('span', 'unified-pr-shop', [item.shop_name, item.marketplace_label].filter(Boolean).join('・')));
    const price = prPriceText(item);
    body.append(el('span', price ? 'unified-pr-price' : 'unified-pr-price unified-pr-price-unknown', price || PR_COPY.priceUnknown));
    body.append(el('span', 'unified-pr-open', PR_COPY.open(item.marketplace_label || '販売先')));
    link.append(figure, body);
    link.addEventListener('click', () => recordPrClick(item));
    list.append(link);
  }
  box.append(list);
  return box;
}

let state = { items: [], shown: 0, candidates: [], orders: null };
// 選んだ並び順は、このページを開いている間だけ覚えておく（次の検索でも同じ順で出す）。端末には保存しない。
let sortMode = 'recommended';
let cardsAbort = new AbortController();

// 統合した行から、元の候補（/api/search の candidates）へ戻る。
// 突き合わせはサーバーが付けた candidate_index だけで行う。名前で推測しない。
function candidateFor(item) {
  // 2026-09-22 大隆さん報告「お気に入り保存して、ホシル中ページのお気に入り欄を見たら
  // 違う商品が保存されてた」。原因はここ。Web の行は candidate_index が null で、
  // Number(null) は 0 になる。0 は整数なので通ってしまい、**どの Web 商品も
  // 1件目の HOSHILU 候補**として扱われていた。ボタンも♡の保存先もその候補のもの。
  // null / undefined は、そもそも番号ではない。先に弾く。
  if (item?.candidate_index === null || item?.candidate_index === undefined) return null;
  const at = Number(item.candidate_index);
  if (!Number.isInteger(at) || at < 0) return null;
  const candidate = state.candidates[at];
  return candidate && typeof candidate === 'object' ? candidate : null;
}

function keepButton(item) {
  const button = el('button', 'unified-keep', COPY.keep);
  button.type = 'button';
  // ♡ の保存先は app.js が持っている（端末→会員）。ここでは呼ぶだけで、別の保存を作らない。
  const keep = window.HoshiluKeep;
  const candidate = {
    asin: '', display_name: item.product_name, product_name: item.product_name,
    image_url: item.image_url, product_url: item.url, marketplace: item.marketplace
  };
  const sync = () => {
    const kept = Boolean(keep?.isKept?.(candidate));
    button.classList.toggle('kept', kept);
    button.textContent = kept ? COPY.kept : COPY.keep;
  };
  if (!keep?.toggle) return null;
  sync();
  button.addEventListener('click', () => { keep.toggle(candidate); sync(); });
  // 描き直すたびに古いカードの見張りは外す（並び順の切り替えで溜まっていかないように）。
  document.addEventListener('hoshilu:kept-changed', sync, { signal: cardsAbort.signal });
  return button;
}

// 2026-10-15: 統合カードのクリックはモール送客（marketplace_click）に数えられていなかった
// （growth-analytics.mjs の対象クラスに unified-card-link が無かった）。販売先のモールをカードに持たせる。
// 判定は item.marketplace（HOSHILU が API で確認した商品）か、リンク先のホスト名だけ。商品名からは推測しない。
const CARD_MALL_HOSTS = [
  ['amazon.co.jp', 'AMAZON_JP'], ['rakuten.co.jp', 'RAKUTEN_JP'], ['shopping.yahoo.co.jp', 'YAHOO_JP'], ['paypaymall.yahoo.co.jp', 'YAHOO_JP'],
  ['qoo10.jp', 'QOO10_JP'], ['shein.com', 'SHEIN_JP'], ['zozo.jp', 'ZOZOTOWN_JP'], ['shop-list.com', 'SHOPLIST_JP'],
  ['musinsa.com', 'MUSINSA_JP'], ['buyma.com', 'BUYMA_JP'], ['snkrdunk.com', 'SNKRDUNK_JP'], ['loft.co.jp', 'LOFT_JP'],
  ['hands.net', 'HANDS_JP'], ['matsukiyococokara-online.com', 'MATSUKIYO_JP'], ['cosme.com', 'COSME_JP'], ['cosme.net', 'COSME_JP'], ['abc-mart.net', 'ABCMART_JP']
];
export function cardMarketplace(item) {
  const explicit = String(item?.marketplace || '').toUpperCase();
  if (CARD_MALL_HOSTS.some(([, code]) => code === explicit)) return explicit;
  let host = '';
  try { host = new URL(String(item?.url || '')).hostname.toLowerCase(); } catch { return ''; }
  return CARD_MALL_HOSTS.find(([domain]) => host === domain || host.endsWith(`.${domain}`))?.[1] || '';
}

function card(item) {
  const article = el('article', `unified-card unified-card-${String(item.source || '').toLowerCase()}`);
  if (item.listing) article.classList.add('unified-card-listing');
  article.setAttribute('role', 'listitem');
  const link = el('a', 'unified-card-link');
  link.href = item.url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.dataset.position = String(item.position || 0);
  link.dataset.source = String(item.source || '');
  const mall = cardMarketplace(item);
  if (mall) link.dataset.marketplace = mall;

  const figure = el('div', 'unified-card-image');
  if (item.image_url) {
    const img = document.createElement('img');
    // 2026-09-22 大隆さん報告「画質も荒い」。スマホは画素密度が2〜3倍あるので、
    // カード幅ぶんの画像では拡大されてぼやける。同じ画像サーバーが大きいサイズを
    // 返せるモールは、URL のサイズ指定だけを書き換えて 600px を要求する
    // （画像の差し替えや再取得はしない）。
    img.src = window.HoshiluImage?.upgrade?.(item.image_url, 600) || item.image_url;
    img.alt = '';
    // 60件ぶんの画像を一度に取りに行かせない（§13）。
    img.loading = 'lazy';
    img.decoding = 'async';
    img.referrerPolicy = 'no-referrer';
    // 画像が落ちても列全体を壊さない。枠だけ残して静かに畳む。
    img.addEventListener('error', () => { img.remove(); figure.classList.add('is-empty'); }, { once: true });
    figure.append(img);
  } else {
    figure.classList.add('is-empty');
  }
  link.append(figure);

  const body = el('div', 'unified-card-body');
  // h3 にしておく。口コミ（experience-layer.mjs）は商品名を h3 から読む。
  body.append(el('h3', 'unified-card-name', item.product_name || ''));
  const meta = el('div', 'unified-card-meta');
  const badge = badgeText(item);
  meta.append(el('span', `unified-badge unified-badge-${String(item.source || '').toLowerCase()}`, badge));
  if (item.shop_name && item.shop_name !== badge) meta.append(el('span', 'unified-card-shop', item.shop_name));
  // 2026-09-22 大隆さん報告「web検索提示がない。どうにか出して」。
  // 一覧・カテゴリページも出すが、商品のふりはさせない。ここでそう断る。
  if (item.listing) meta.append(el('span', 'unified-badge unified-badge-listing', COPY.listing));
  body.append(meta);
  // 2026-10-02 指示書「今ほしい人が買うためのサービス」: HOSHILU 商品から商品詳細（今いくら？・過去価格・購入先）へ。
  if (item.source === 'HOSHILU' && /^(?:RAKUTEN:|YAHOO:|JAN:)/u.test(String(item.record_key || '')) && !/^(?:RAKUTEN|YAHOO):https?:/iu.test(String(item.record_key))) {
    const detail = el('a', 'unified-card-detail', COPY.detail);
    detail.href = `/product?key=${encodeURIComponent(item.record_key)}&from=search`;
    body.append(detail);
  }
  // 価格と「価格比較」を同じ行に置く（2026-09-22 大隆さん指示）。
  const priceRow = el('div', 'unified-card-price-row');
  body.append(priceRow);
  // HOSHILU が API で確認できた価格は、そのまま出す。
  if (Number(item.price_jpy) > 0) {
    priceRow.append(el('strong', 'unified-card-price', `¥${Number(item.price_jpy).toLocaleString('ja-JP')}`));
    body.append(el('small', 'unified-card-price-note', priceEvidenceText(item)));
  } else if (Number(item.listed_price_jpy) > 0) {
    // 2026-09-22 大隆さん報告「価格もでてない」。Web の数字はページに書いてあっただけの
    // ものなので、確認済みの価格とは別の見た目にして「参考価格・検索時点」と断る。
    // 隠すのでもなく、同じ顔で並べるのでもない。
    priceRow.append(el('strong', 'unified-card-price unified-card-price-listed',
      `¥${Number(item.listed_price_jpy).toLocaleString('ja-JP')}`));
    body.append(el('small', 'unified-card-price-note', COPY.priceListedNote));
  } else if (item.listing) {
    priceRow.append(el('span', 'unified-card-price-unknown', COPY.openListing));
  } else if (item.source === 'WEB') {
    priceRow.append(el('span', 'unified-card-price-unknown', COPY.priceUnknown));
  }
  // 2026-09-22 大隆さん指示「2条件一致という文字削除して上に詰めて。つまりできるだけ
  // 正方形に近づけてたい」。一致の度合いは並び順にもう出ているので、文字では書かない。
  link.append(body);
  article.append(link);

  // 2026-09-22 大隆さん指示「ホシル提示は、5個ボタン設置」。
  // HOSHILU 商品は、元の候補が手元にあるので商品カードと同じ5個を出す。
  // （これ、今買う？／この価格になったら教えて／いつものにする／気になる／口コミ）
  // Web 商品は候補そのものが無い（価格も在庫も HOSHILU は確認していない）ので、
  // 出せるのは ♡ ホシっとく だけ。無いものを有るふりで並べない。
  const candidate = candidateFor(item);
  if (candidate && window.HoshiluCardActions?.attach) {
    // 口コミ（experience-layer.mjs）は .product-card を見て後から足すので、同じ札を付ける。
    article.classList.add('unified-card-full');
    const slots = window.HoshiluCardActions.attach(article, candidate);
    // 2026-09-22 大隆さん指示「口コミは、『口コミ』というボタンだけあれば良い」
    // 「口コミはタップしたら、入力欄が開く」。中身（まだ口コミがありません／投稿する）は
    // カードの上で場所を取りすぎるので、押したときだけ開く。口コミそのものは消していない。
    // 開け閉めの作りは app.js に1つだけ置いてある（レコメンドの棚と同じものを使う）。
    const reviews = window.HoshiluCardActions?.reviewsToggle?.(article);
    // 並びは 価格通知 / いつもの / 気になる / 口コミ の4つ。2列2行に収まる。
    if (reviews) slots?.actions?.append?.(reviews);
    // 2026-09-22 大隆さん指示「『これ、今買う？』→『価格比較』に直して、価格の隣に設置」。
    // 4つのボタンの外に出して、価格と同じ行に置く。
    const priceRow = article.querySelector('.unified-card-price-row');
    if (priceRow && slots?.buySlot) priceRow.append(slots.buySlot);
  } else if (!item.listing) {
    const keep = keepButton(item);
    if (keep) article.append(keep);
  }
  return article;
}

// 2026-09-22 大隆さん指示「MATCHESのタイトル残した状態で、ホシルの提案とweb検索を
// 合体して、1列にして」「つまりホシル提示とweb検索提示を合体した列がMATCHESとする」。
// だからこのモジュールは見出しを持たない。ページにもとからある
// 「MATCHES / ホシルからの提案」の中身として入る。
//
// 置き場所は #resultCards の先頭。#resultsSection の中に入れても、この節は
// CSS で並び順を持っているため、見出しより上に出てしまっていた（大隆さん報告
// 「下記文字の位置が修正できてない」）。棚が並ぶ場所そのものに入れれば、
// 畳んだ古い棚とまったく同じ位置に出る。
// app.js は結果を並べ終えてからイベントを出すので、ここで入れても消されない。
function safeCard(item) {
  try { return card(item); } catch { return null; }
}

let host = null;
function section() {
  if (host && host.isConnected) return host;
  const cards = document.querySelector('#resultCards');
  if (!cards) return null;
  host = document.createElement('section');
  host.id = 'unifiedResults';
  host.hidden = true;
  cards.prepend(host);
  return host;
}

// 1セクションにまとめるので、元の「ホシルからの提案」（価格まで確認できた棚と
// AI選定レコメンドの棚）と「web検索から発見」は畳む（§1）。
// レコメンド（関連商品）は別の話なので残す。
function foldLegacySections(folded) {
  const rows = document.querySelectorAll('#resultCards .result-row-confirmed,#resultCards .result-row-unconfirmed');
  for (const row of rows) row.hidden = folded;
  // 2026-09-22 大隆さん報告（スクリーンショット: 頭皮ケアの検索に韓国ワンピース）。
  // 以前は「web検索の商品が1件も残らなかったときだけ元の枠を残す」という逃げ道を
  // 入れていたが、あの枠は検索語の条件で絞っていない。残すと、条件に合わない商品が
  // 並んだ枠がもう1列出ることになる。逃げ道は消す。
  // **元の2つの棚は、統合した列を出すときは常に畳む。列は1本だけ。**
  const google = document.querySelector('#googleMallResults');
  if (google) google.classList.toggle('hidden', folded);
}

// 2026-10-04 大隆さん報告「さらに見るボタンが反応してない」。当時スマホは横スライドで、足したカードが列の右端
// （画面の外）に入っていた。2026-10-27 からスマホも縦 2 列（大隆さん決定「検索結果は縦」）なので、
// 足した最初のカードが画面の外なら縦に少し送って見せる。横に送るのは、列が横に溢れている時だけ（念のため残す）。
export function revealAppended(list, node) {
  if (!list || !node) return;
  if (list.scrollWidth > list.clientWidth + 1) {
    const left = list.scrollLeft + node.getBoundingClientRect().left - list.getBoundingClientRect().left;
    list.scrollTo({ left: Math.max(0, left), behavior: 'smooth' });
    return;
  }
  const rect = node.getBoundingClientRect();
  const viewport = window.innerHeight || document.documentElement.clientHeight;
  if (rect.top > viewport - 80) node.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
}

function renderMore(host, list) {
  const remaining = state.items.length - state.shown;
  host.querySelector('.unified-more:not(.unified-followup)')?.remove();
  if (remaining <= 0) return;
  const button = el('button', 'unified-more', COPY.more);
  button.type = 'button';
  button.addEventListener('click', () => {
    const next = state.items.slice(state.shown, state.shown + PAGE);
    const cards = next.map(safeCard).filter(Boolean);
    list.append(...cards);
    state.shown += next.length;
    renderMore(host, list);
    revealAppended(list, cards[0]);
  });
  // 列のすぐ後ろに置く（並び順を変えて描き直しても、下の注意書きより前に来るように）。
  list.after(button);
}

// サーバーの price_order（position の並び）を商品の並びに戻す。数が合わない・知らない番号が
// 混じるなど、少しでもおかしければ安い順は出さない（おすすめ順だけにする）。
export function cheapOrder(items, priceOrderList) {
  if (!Array.isArray(priceOrderList) || priceOrderList.length !== items.length) return null;
  const byPosition = new Map(items.map((item) => [item.position, item]));
  const ordered = priceOrderList.map((position) => byPosition.get(position));
  if (ordered.some((item) => !item) || new Set(ordered).size !== items.length) return null;
  return ordered;
}

function paint(host, list) {
  cardsAbort.abort();
  cardsAbort = new AbortController();
  const first = state.items.slice(0, PAGE);
  list.replaceChildren(...first.map(safeCard).filter(Boolean));
  state.shown = first.length;
  renderMore(host, list);
}

function sortSwitch(host, list) {
  const group = el('div', 'unified-sort');
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', COPY.sortLabel);
  const buttons = ['recommended', 'cheap'].map((mode) => {
    const button = el('button', 'unified-sort-button', COPY.sort[mode]);
    button.type = 'button';
    button.dataset.sort = mode;
    button.addEventListener('click', () => {
      if (sortMode === mode) return;
      sortMode = mode;
      state.items = state.orders[mode];
      for (const other of buttons) other.setAttribute('aria-pressed', String(other.dataset.sort === mode));
      paint(host, list);
    });
    button.setAttribute('aria-pressed', String(sortMode === mode));
    return button;
  });
  group.append(...buttons);
  return group;
}

export function render(unified, candidates = []) {
  const host = section();
  if (!host) return;
  if (unified?.comparison_diagnostics) console.info('P1_COMPARISON_QA', JSON.stringify(unified.comparison_diagnostics));
  const items = Array.isArray(unified?.items) ? unified.items : [];
  const cheap = cheapOrder(items, unified?.price_order);
  const orders = cheap ? { recommended: items, cheap } : null;
  state = {
    items: orders ? orders[sortMode] : items,
    shown: 0, candidates: Array.isArray(candidates) ? candidates : [], orders
  };
  host.replaceChildren();
  // 2026-09-22 大隆さん報告「なぜホシル提示とweb提示がいまだに2列に別れてるの…」
  // 「スカルプに何故この商品が提示されたの？」。
  // 0 件でも元の2つの棚は開かない。開くと1本にまとめた列が2つに割れて見えるうえ、
  // あちらは条件で絞っていないので関係のない商品が並ぶ。
  // 見つからなかったことは、この列の中で正直に1行書く。
  host.hidden = false;
  const pr = prBlock(unified?.sponsored);
  if (!items.length) {
    foldLegacySections(true);
    host.replaceChildren(el('p', 'unified-note', COPY.none));
    if (pr) host.append(pr);
    return;
  }
  foldLegacySections(true);

  // 見出しは作らない。ページの「MATCHES / ホシルからの提案」がこの列の見出し。
  // 「全部で60件しかない」と誤解させない（§9）。上限で切ったときは「60件表示中」。
  const head = el('div', 'unified-head');
  const count = unified.truncated ? COPY.capped(items.length) : COPY.found(items.length);
  head.append(el('span', 'unified-count', count));
  host.append(head);
  // PR枠は件数の下・通常の列の上。件数（◯件見つかりました）には数えない。
  if (pr) host.append(pr);

  const list = el('div', 'unified-list');
  list.setAttribute('role', 'list');
  // 価格の分かる商品が2件以上あって、安い順の並びがちゃんと届いたときだけ切り替えを出す
  //（1件以下だと、押しても並びが変わらない）。
  const priced = items.filter((item) => !item.listing && ([item.price_jpy, item.listed_price_jpy].some((value) => Number.isFinite(Number(value)) && Number(value) > 0))).length;
  if (state.orders && priced >= 2) head.append(sortSwitch(host, list));
  window.HoshiluPriceComparison?.attachAutomatic?.(host, state.candidates);
  host.append(list);
  // 2026-09-22: 1枚のカードでつまずいても、列ごと消えないようにする（safeCard）。
  // （消えると元の2つの棚へ戻り、「1本にまとめた」約束が崩れる）
  // 最初は選ばれている並び順の先頭12件だけ描く。
  paint(host, list);

  const guide = el('details', 'unified-note');
  guide.append(el('summary', '', '価格を比べるときの確認点'));
  guide.append(el('p', '', '型番・サイズ・色・数量が同じか確認してください。送料未確認は送料無料ではありません。価格・在庫・送料は販売先で購入前にご確認ください。希望価格の通知は購入や在庫の確保を保証するものではありません。'));
  host.append(guide);

  if (unified.truncated) host.append(el('p', 'unified-note', COPY.narrow));
}

// 2026-10-03 大隆さん指示「Yahoo!・ZOZO など間に合わなかった検索も『さらに見る』で」:
// 本検索の締め切りに間に合わなかった・呼べなかった・落ちたモールがある時だけ、列の後ろにボタンを出す。
// 押すと app.js が続きトークンで取り直し（hoshilu:search-followup → hoshilu:results-followup）、
// 届いた商品を列の **末尾に足す**（既存のカードは動かさない。§28）。ボタンは 1 回だけ押せる。
let followupButton = null;
function renderFollowup(host, followup) {
  followupButton?.remove();
  followupButton = null;
  const lanes = Array.isArray(followup?.lanes) ? followup.lanes : [];
  const label = followupMallLabel(lanes);
  if (!host || !followup?.token || !label) return;
  const button = el('button', 'unified-more unified-followup', COPY.followup(label));
  button.type = 'button';
  button.addEventListener('click', () => {
    button.disabled = true;
    button.textContent = COPY.followupBusy;
    document.dispatchEvent(new CustomEvent('hoshilu:search-followup', { detail: { token: followup.token, lanes } }));
  }, { once: true });
  host.append(button);
  followupButton = button;
}

// 続きで届いた商品を末尾に足す。同じ URL は足さない。candidate_index は手元の候補配列の後ろへずらす。
export function appendFollowup(unified, candidates = []) {
  const host = section();
  const list = host?.querySelector('.unified-list');
  const incoming = Array.isArray(unified?.items) ? unified.items : [];
  const known = new Set(state.items.map((item) => item.url));
  const offset = state.candidates.length;
  const added = [];
  for (const item of incoming) {
    if (!item?.url || known.has(item.url)) continue;
    known.add(item.url);
    const next = { ...item, position: state.items.length + added.length + 1 };
    if (Number.isInteger(item.candidate_index)) next.candidate_index = item.candidate_index + offset;
    added.push(next);
  }
  state.candidates = [...state.candidates, ...(Array.isArray(candidates) ? candidates : [])];
  if (!added.length) return 0;
  // 本検索が 0 件だった時は列そのものが無い。続きの商品で列を作り直す。
  if (!list) {
    const merged = [...state.items, ...added];
    render({ items: merged, truncated: false }, state.candidates);
    return added.length;
  }
  // 2026-10-04 大隆さん報告「反応してない」: 「さらに見る」が残っている時に列の最後尾へ入れると、
  // 何回も押さないと見えなかった。今見えているカードのすぐ後ろに入れて、すぐ出す（既存のカードは動かさない）。
  const insertAt = state.shown;
  state.items = [...state.items.slice(0, insertAt), ...added, ...state.items.slice(insertAt)];
  if (state.orders) {
    const insertInto = (order) => [...order.slice(0, insertAt), ...added, ...order.slice(insertAt)];
    state.orders = { recommended: insertInto(state.orders.recommended), cheap: insertInto(state.orders.cheap) };
  }
  const cards = added.map(safeCard).filter(Boolean);
  list.append(...cards);
  state.shown += added.length;
  renderMore(host, list);
  const count = host.querySelector('.unified-count');
  if (count) count.textContent = COPY.found(state.items.length);
  revealAppended(list, cards[0]);
  return added.length;
}

document.addEventListener('hoshilu:results-rendered', (event) => {
  const unified = event.detail?.unified_results;
  if (!unified) {
    const node = section();
    if (node) { node.hidden = true; node.replaceChildren(); }
    foldLegacySections(false);
    followupButton?.remove();
    followupButton = null;
    return;
  }
  render(unified, event.detail?.candidates || []);
  renderFollowup(section(), event.detail?.marketplace_followup || null);
});

document.addEventListener('hoshilu:results-followup', (event) => {
  const button = followupButton;
  if (!button) return;
  if (!event.detail?.ok) { button.textContent = COPY.followupFailed; return; }
  const added = appendFollowup(event.detail.unified_results, event.detail.candidates || []);
  button.textContent = added ? COPY.followupAdded(added) : COPY.followupNone;
  button.classList.add('unified-followup-done');
  // 0 件から列を作り直した時はボタンが外れているので、列の後ろに戻す。
  if (!button.isConnected) section()?.append(button);
});
