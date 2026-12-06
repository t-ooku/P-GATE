// 2026-12-05 大隆さん「Amazon アフィリエイトで僕のこと稼がせて。君に全て自動で任せた」
// （docs/handoff/claude-inbox/2026-12-05-cowork-amazon-picks-instagram.md の 4・追記 2〜3）。
// Instagram のプロフィールのリンク先 /picks/latest と、回ごとのページ /picks/<YYYYMMDD>。
// - その日のテーマ（使う場面で切った 3 つ）を Creators API（タグ hoshilu00-22）で引き、3 商品を出す。
// - 商品名・Amazon の画像（API の URL をそのまま、リンク付き）・価格（「M/D HH:MM 時点」の時刻つき）・Amazon へのボタン（/go、so=AMAZON_PICKS）。
// - ページ上部に PR とアソシエイトの表記。書かないこと: 最安・底値・買い時・絶対・No.1・使ってみた。
// - 商品が取れない時（API 未設定・失敗・在庫なし）は Amazon の検索結果へのリンクに替える（ページは必ず出す）。
// - /go の event_id は描画ごとに変わる（同じ HTML を共有するとクリックが 1 件に潰れる）ので HTML はキャッシュしない。
//   商品の取得は amazon-creators-api.mjs の 1 時間キャッシュを使う。
// - テーマは日付から決まる（Instagram の投稿を作る時も amazonPicksThemeFor で同じテーマを使う）。

import { searchAmazonCreators } from './amazon-creators-api.mjs';

export const AMAZON_PICKS_FIRST_DATE = '20261206';
const JST_OFFSET_MS = 9 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const ORIGIN = 'https://hoshilu.app';
export const AMAZON_ASSOCIATE_NOTE = 'Amazon のアソシエイトとして、HOSHILU は適格販売により収入を得ています。';
export const AMAZON_PICKS_PAGE_BANNED = /最安|底値|買い時|絶対|No\.?\s*1|ナンバーワン|１位|1位|使ってみた|使ってみて|愛用|激安/iu;
// 出さない商品（指示書: アダルト/医薬品/サプリ/金融/タバコ/酒）。迷ったら出さない。
const NOT_FOR_PICKS = /アダルト|R-?18|18禁|成人向け|医薬品|サプリ|酒|ワイン|ビール|ウイスキー|焼酎|タバコ|たばこ|煙草|電子タバコ|加熱式|VAPE|ベイプ|ニコチン|ローン|融資/iu;

// scene: 「◯◯に使える物、3 つ」の ◯◯。queries の 1 つは単価の高い物（家電小物・美容家電・バッグ）。
// from/to は MM-DD（年をまたぐ期間は from > to）。
export const AMAZON_PICKS_THEMES = Object.freeze([
  { id: 'solo-winter', scene: '一人暮らしの冬', queries: ['着る毛布', '卓上加湿器', '電気 ひざ掛け 充電式'] },
  { id: 'commute-bag', scene: '通勤バッグの中', queries: ['ハンドクリーム ミニ', 'モバイルバッテリー 薄型', 'ワイヤレスイヤホン ノイズキャンセリング'] },
  { id: 'xmas-petit-gift', scene: 'クリスマスのプチギフト', queries: ['入浴剤 ギフト', 'ハンドクリーム ギフトセット', 'ホットアイマスク 充電式'], from: '12-01', to: '12-24' },
  { id: 'dry-skin', scene: '冬の乾燥', queries: ['リップバーム 保湿', 'ボディクリーム 保湿', 'スチーマー 美顔器'] },
  { id: 'cold-feet', scene: '足元の冷え', queries: ['ルームソックス もこもこ', 'ルームシューズ あったか', '電熱インソール'] },
  { id: 'desk-work', scene: 'デスクワークの日', queries: ['タンブラー 保温 蓋付き', 'ホットアイマスク', 'ネックマッサージャー'] },
  { id: 'korean-cosme', scene: '韓国コスメ好き', queries: ['韓国 リップティント', '韓国 クッションファンデ', 'ヘアオイル 韓国'] },
  { id: 'morning-routine', scene: '冬の朝の支度', queries: ['ヘアオイル', 'リップバーム', 'ドライヤー 速乾'] },
  { id: 'outing-cold', scene: '寒い日のおでかけ', queries: ['スマホ対応 手袋', 'ニット帽 韓国', '充電式 カイロ'] },
  { id: 'small-bag', scene: '荷物が少ない日', queries: ['スマホ ショルダーストラップ', 'ミニ財布 レディース', 'ショルダーバッグ 小さめ'] },
  { id: 'night-relax', scene: '寝る前のリラックス', queries: ['ホットアイマスク', 'アロマ 加湿器 小型', '着る毛布'] },
  { id: 'sneaker-care', scene: 'スニーカーを長くはく', queries: ['スニーカー 防水スプレー', 'スニーカー クリーナー', 'スニーカー レディース'] },
  { id: 'new-year-change', scene: '年明けの買い替え', queries: ['ハンドクリーム ミニ', 'スマホ ショルダーストラップ', 'ミニ財布 レディース'], from: '12-20', to: '01-15' },
  { id: 'study-room', scene: '部屋で勉強する日', queries: ['タンブラー 保温 蓋付き', '卓上加湿器', '電気 ひざ掛け 充電式'] },
  { id: 'hair-care', scene: '静電気の季節の髪', queries: ['ヘアオイル 韓国', 'ヘアブラシ 静電気', 'ドライヤー 速乾'] },
  { id: 'teeth-care', scene: '年末の歯みがき', queries: ['歯ブラシ やわらかめ', 'デンタルフロス', '電動歯ブラシ 音波'] },
  { id: 'commute-train', scene: '満員電車の通勤', queries: ['スマホ ショルダーストラップ', 'ハンドクリーム ミニ', 'ワイヤレスイヤホン ノイズキャンセリング'] },
  { id: 'skirt-day', scene: 'スカートの日の寒さ', queries: ['裏起毛 レギンス', 'ルームソックス もこもこ', 'ショルダーバッグ 小さめ'] },
  { id: 'gift-her', scene: 'ちょっとしたお礼', queries: ['入浴剤 ギフト', 'リップバーム', 'ハンドクリーム ギフトセット'] },
  { id: 'phone-life', scene: 'スマホをよく使う人', queries: ['スマホ対応 手袋', 'モバイルバッテリー 薄型', 'ワイヤレスイヤホン'] }
]);

const pad = (value) => String(value).padStart(2, '0');

function jstShift(date) {
  return new Date(date.getTime() + JST_OFFSET_MS);
}

export function jstDateKey(date = new Date()) {
  const s = jstShift(date);
  return `${s.getUTCFullYear()}${pad(s.getUTCMonth() + 1)}${pad(s.getUTCDate())}`;
}

function dateKeyToUtc(key) {
  const m = /^(\d{4})(\d{2})(\d{2})$/.exec(String(key || ''));
  if (!m) return null;
  const ms = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const check = new Date(ms);
  if (check.getUTCFullYear() !== Number(m[1]) || check.getUTCMonth() + 1 !== Number(m[2]) || check.getUTCDate() !== Number(m[3])) return null;
  return ms;
}

function inSeason(theme, mmdd) {
  if (!theme.from && !theme.to) return true;
  const from = theme.from || '01-01';
  const to = theme.to || '12-31';
  return from <= to ? mmdd >= from && mmdd <= to : mmdd >= from || mmdd <= to;
}

// その日のテーマ。初回の日から 1 日ずつ、表の次の「その日に季節が合う」テーマへ進める
// （季節の物が出入りしても 2 日続けて同じにならない。日付だけで決まるので投稿とページで同じテーマになる）。
export function amazonPicksThemeFor(dateKey) {
  const ms = dateKeyToUtc(dateKey);
  const first = dateKeyToUtc(AMAZON_PICKS_FIRST_DATE);
  if (ms === null || ms < first) return null;
  const n = AMAZON_PICKS_THEMES.length;
  let index = -1;
  for (let t = first; t <= ms; t += DAY_MS) {
    const d = new Date(t);
    const mmdd = `${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
    for (let step = 1; step <= n; step += 1) {
      const next = (index + step) % n;
      if (inSeason(AMAZON_PICKS_THEMES[next], mmdd)) { index = next; break; }
    }
  }
  return AMAZON_PICKS_THEMES[index];
}

export function amazonPicksPriceStamp(now = new Date()) {
  const s = jstShift(now);
  return `${s.getUTCMonth() + 1}/${s.getUTCDate()} ${pad(s.getUTCHours())}:${pad(s.getUTCMinutes())} 時点`;
}

export function shortProductName(name, max = 48) {
  // 【楽天1位】【送料無料】などの宣伝の括弧は外す（商品そのものの名前だけ出す）。
  const text = String(name || '').normalize('NFKC').replace(/【[^】]*】|\[[^\]]*\]/gu, ' ').replace(/\s+/gu, ' ').trim();
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

// API の結果から 1 つ選ぶ: 在庫なしでない・出さない商品でない・同じ ASIN を使っていない（価格が無ければ価格を出さず「今の値段を見る」だけ）。
export function pickAmazonItem(items = [], usedAsins = new Set()) {
  for (const item of Array.isArray(items) ? items : []) {
    const offer = item?.offers?.[0];
    if (!item?.asin || usedAsins.has(item.asin)) continue;
    // 在庫は「在庫なし」と分かる物だけ外す（API が在庫を返さない＝UNKNOWN の商品が多く、全部外すと 1 つも出なかった。12/6 本番）。
    if (!offer?.product_url || offer.stock_status === 'OUT_OF_STOCK') continue;
    if (NOT_FOR_PICKS.test(`${item.product_name} ${item.description || ''}`)) continue;
    if (AMAZON_PICKS_PAGE_BANNED.test(shortProductName(item.product_name))) continue;
    return item;
  }
  return null;
}

export async function loadAmazonPicks(env, theme, { search = searchAmazonCreators } = {}) {
  const used = new Set();
  // 1 つずつ順に引く（Creators API は同時に投げると 429 になりやすい。3 つ同時だと全部落ちることがあった）。
  const results = [];
  for (const query of theme.queries) results.push(await search(env, query).catch(() => []));
  return theme.queries.map((query, index) => {
    const item = pickAmazonItem(results[index], used);
    if (item) used.add(item.asin);
    return { query, item };
  });
}

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/gu, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function amazonSearchUrl(query) {
  return `https://www.amazon.co.jp/s?k=${encodeURIComponent(query)}`;
}

function compareLink(query) {
  const params = new URLSearchParams({ q: query, utm_source: 'picks', utm_medium: 'internal', utm_campaign: 'amazon_picks' });
  return `/?${params.toString()}`;
}

// picks: [{ query, item, href }]（href は /go の署名済みリンク）
export function renderAmazonPicksPage({ dateKey, theme, picks, now = new Date() }) {
  const stamp = amazonPicksPriceStamp(now);
  const canonical = `${ORIGIN}/picks/${dateKey}`;
  const title = `${theme.scene}に使える物、3 つ`;
  const description = `PR｜Amazon で見つけた、${theme.scene}に使える物を 3 つ。価格は${stamp}。`;
  const cards = picks.map(({ query, item, href }, index) => {
    if (!item) {
      return `<li class="picks-card picks-card--search"><p class="picks-num">${index + 1}</p><h2>${esc(query)}</h2><p class="picks-note">今は商品を選べなかったので、Amazon の検索結果を開きます。</p><a class="picks-buy" href="${esc(href)}" rel="sponsored nofollow noopener" target="_blank">Amazon で「${esc(query)}」を見る</a><a class="picks-compare" href="${esc(compareLink(query))}">ホシルで他のお店とも比べる</a></li>`;
    }
    const price = Number(item.offers[0].price) || 0;
    const image = item.image_url
      ? `<a class="picks-image" href="${esc(href)}" rel="sponsored nofollow noopener" target="_blank"><img src="${esc(item.image_url)}" alt="${esc(shortProductName(item.product_name, 60))}" loading="lazy" referrerpolicy="no-referrer"></a>`
      : '';
    return `<li class="picks-card"><p class="picks-num">${index + 1}</p>${image}<h2>${esc(shortProductName(item.product_name))}</h2>${price > 0 ? `<p class="picks-price">¥${price.toLocaleString('ja-JP')} <small>（${esc(stamp)}・送料は商品ページで確認）</small></p>` : ''}<a class="picks-buy" href="${esc(href)}" rel="sponsored nofollow noopener" target="_blank">Amazon で今の値段を見る</a><a class="picks-compare" href="${esc(compareLink(query))}">ホシルで他のお店とも比べる</a></li>`;
  }).join('');
  return `<!doctype html>
<html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} | HOSHILU</title><meta name="description" content="${esc(description)}"><meta name="robots" content="index,follow">
<link rel="canonical" href="${canonical}"><meta property="og:type" content="website"><meta property="og:site_name" content="HOSHILU"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}"><meta property="og:url" content="${canonical}"><meta property="og:image" content="${ORIGIN}/og-hoshilu.png">
<link rel="stylesheet" href="/seo-article.css"><link rel="stylesheet" href="/amazon-picks.css"></head>
<body class="picks-page"><header class="seo-header"><a href="/" aria-label="HOSHILUホーム">HOSHILU <small>ホシル</small></a></header>
<main class="seo-shell"><p class="picks-pr"><span class="picks-pr-label">PR</span>${AMAZON_ASSOCIATE_NOTE}</p>
<h1>${esc(theme.scene)}に使える物、3 つ</h1><p class="picks-lead">Amazon で見つけた物です。価格は${esc(stamp)}の Amazon の表示で、変わることがあります。</p>
<ol class="picks-list">${cards}</ol>
<p class="picks-pr picks-pr--bottom">${AMAZON_ASSOCIATE_NOTE}</p>
<p class="picks-more"><a href="/media">ホシルの買い物ノート</a>・<a href="/">ホシルでまとめて探す</a></p></main>
<footer><a href="/privacy">プライバシー</a><a href="/terms">利用上の注意</a></footer></body></html>`;
}

// 自動 QA（Instagram の投稿を作る時にも使う）: 表記があるか・書かない言葉が無いか・価格に時刻があるか・リンクが /go か。
export function amazonPicksPageQa(html) {
  const reasons = [];
  const text = String(html || '');
  if (!text.includes('>PR<')) reasons.push('PR_LABEL_MISSING');
  if (!text.includes(AMAZON_ASSOCIATE_NOTE)) reasons.push('ASSOCIATE_NOTE_MISSING');
  if (AMAZON_PICKS_PAGE_BANNED.test(text.replace(/<[^>]+>/gu, ' '))) reasons.push('BANNED_WORD');
  if (/¥[\d,]+/u.test(text) && !/\d{1,2}\/\d{1,2} \d{2}:\d{2} 時点/u.test(text)) reasons.push('PRICE_WITHOUT_TIME');
  const buyLinks = [...text.matchAll(/class="picks-buy" href="([^"]+)"/gu)].map((m) => m[1]);
  if (buyLinks.length !== 3 || buyLinks.some((href) => !href.includes('/go?token='))) reasons.push('BUY_LINK_INVALID');
  return { ok: reasons.length === 0, reasons };
}

// GET /picks・/picks/latest → /picks/<今日（JST）>（クエリ＝utm はそのまま）。
// GET /picks/<YYYYMMDD>（初回〜今日）→ ページ。範囲外・形式違いは /picks/latest へ。
export async function handleAmazonPicksRoutes(request, env, { sign, now = new Date(), search, headers = {} } = {}) {
  if (!['GET', 'HEAD'].includes(request.method)) return null;
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/u, '');
  if (path !== '/picks' && !path.startsWith('/picks/')) return null;
  const today = jstDateKey(now);
  const rest = path.slice('/picks/'.length);
  const toLatestDate = () => new Response(null, {
    status: 302,
    headers: { location: `/picks/${today < AMAZON_PICKS_FIRST_DATE ? AMAZON_PICKS_FIRST_DATE : today}${url.search}`, 'cache-control': 'no-store' }
  });
  if (path === '/picks' || rest === 'latest') return toLatestDate();
  if (!/^\d{8}$/u.test(rest) || dateKeyToUtc(rest) === null || rest < AMAZON_PICKS_FIRST_DATE || rest > (today < AMAZON_PICKS_FIRST_DATE ? AMAZON_PICKS_FIRST_DATE : today)) {
    return new Response(null, { status: 302, headers: { location: `/picks/latest${url.search}`, 'cache-control': 'no-store' } });
  }
  const theme = amazonPicksThemeFor(rest);
  const loaded = await loadAmazonPicks(env, theme, search ? { search } : {});
  const picks = await Promise.all(loaded.map(async ({ query, item }) => ({
    query,
    item,
    href: await sign({
      d: item ? item.offers[0].product_url : amazonSearchUrl(query),
      a: item ? item.asin : '',
      m: 'AMAZON_JP'
    })
  })));
  const html = renderAmazonPicksPage({ dateKey: rest, theme, picks, now });
  return new Response(request.method === 'HEAD' ? null : html, {
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'private, no-store', ...headers }
  });
}
