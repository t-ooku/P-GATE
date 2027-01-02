// 2026-12-17 受信箱 docs/handoff/claude-inbox/2026-12-17-cowork-auto-product-reels.md（大隆さん「売れそうな商品の紹介リールを
// AI が拾ってきて、ホシルでリール作って投稿すれば成功に近づく」「まずは結果だして」「できるだけ自動で」）。
//
// 商品紹介リール（毎日 12:15 JST）の「その日の商品」を選ぶ（Worker 側。楽天の公式 API の鍵は Worker にしか無いため）。
// - 1 番目: 指名（ops/social/product-picks.json。GitHub Actions が D1 marketplace_ranking_cache の
//   HOSHILU/product_picks/PICKS に写す）。検索語なら楽天の公式 API の商品検索の上位から、言葉が全部入った商品。
// - 2 番目: 値下がり（買い物ノートの値下がりと同じ記録・同じ並び）。
// - 直近 14 日に紹介した商品・指名は選ばない。選んだ商品はその日の価格を price_observations に 1 行残す
//   （商品ページの「今の価格・価格の記録」が初日から出るように）。数字は D1 の実測・公式 API の値だけ。
// - 結果は D1 marketplace_ranking_cache の HOSHILU/product_reel_<YYYYMMDD>/PICK に 3 日置く（同じ日は選び直さない）。
//   選べなかった時は 30 分だけ「選べなかった」を置き、そのあと選び直す。
// GET /api/social/product-reel-pick が当日の結果を返す（公開してよい商品情報だけ。利用者の情報・検索は含まない）。

import { readRankingCache, writeRankingCache } from './marketplace-ranking.mjs';
import { searchRakutenMarketplace, rakutenApiConfigured } from './rakuten-marketplace-api.mjs';
import { searchYahooShopping, yahooShoppingApiConfigured } from './yahoo-shopping-api.mjs';
import { hasC1ListingOptions } from './rakuten-jan-bridge.mjs';
import { variantAttributes, compareVariants, VARIANT_DIFFERENT } from './product-variant-identity.mjs';
import { recordPriceObservations, jstDate } from './price-observations.mjs';
import { loadSharedPriceDrops, notForYoung } from './owned-media.mjs';
import { fetchCurrentProduct } from './product-detail.mjs';

export const PRODUCT_REEL = Object.freeze({
  campaign: 'hoshilu-product-reel',
  recentDays: 14,
  pickTtlMs: 3 * 24 * 60 * 60 * 1000,
  missTtlMs: 30 * 60 * 1000,
  source: 'product_reel_pick',
  path: '/api/social/product-reel-pick'
});
const MALL_LABEL = Object.freeze({ RAKUTEN_JP: '楽天市場', YAHOO_JP: 'Yahoo!ショッピング' });
export const PICK_VERSION = 2;

export const productReelCacheId = (date) => `product_reel_${String(date).replaceAll('-', '')}`;

const tokensOf = (query) => String(query || '').normalize('NFKC').toLowerCase().split(/[\s　]+/u).filter(Boolean);
const nameOf = (candidate) => String(candidate?.display_name || candidate?.product_name || '').replace(/\s+/gu, ' ').trim();

// 楽天の商品ページの URL（item.rakuten.co.jp/<店>/<商品>/）から商品コードの候補を作る。
export function rakutenItemCodeFromUrl(url) {
  const match = /^https?:\/\/item\.rakuten\.co\.jp\/([A-Za-z0-9_-]{1,60})\/([A-Za-z0-9_.-]{1,80})\/?/u.exec(String(url || '').trim());
  return match ? `${match[1]}:${match[2]}` : '';
}

// 2026-12-18 20:13 巡回: 中古・訳あり・アウトレット・並行輸入は商品紹介リールに使わない
// （12/19 分で楽天の【中古】と Yahoo! の新品を「3,800円の差」と並べ、キャプションでも【中古】が消えていた）
export function productReelConditionOf(name = '') {
  return variantAttributes(String(name || '')).condition || '';
}

// 2026-12-19 統括メモ（12/19 分が CONDITION_USED で止まった）: 中古・再生品を出している店は、その店の他の出品も選ばない。
// 店の判定は同じ検索結果の中だけで行う（商品名に中古・再生品などと書いた出品がある楽天の店）。店名からの推測はしない。
export function usedShopsOf(candidates = []) {
  const shops = new Set();
  for (const candidate of Array.isArray(candidates) ? candidates : []) {
    const match = /^RAKUTEN:([^:]+):/u.exec(String(candidate?.record_key || ''));
    if (match && productReelConditionOf(nameOf(candidate)).split('+').includes('used')) shops.add(match[1]);
  }
  return shops;
}
const shopOf = (key) => /^RAKUTEN:([^:]+):/u.exec(String(key || ''))?.[1] || '';

// 検索語の言葉が全部、商品名に入っている物（上から順。楽天の検索の並びのまま）。画像と価格の無い物は使わない。
export function pickMatchingCandidate(candidates = [], query = '', exclude = new Set()) {
  const tokens = tokensOf(query);
  const usedShops = usedShopsOf(candidates);
  return (Array.isArray(candidates) ? candidates : []).find((candidate) => {
    const key = String(candidate?.record_key || '');
    if (usedShops.has(shopOf(key))) return false;
    const offer = Array.isArray(candidate?.offers) ? candidate.offers[0] : null;
    const name = nameOf(candidate).normalize('NFKC').toLowerCase();
    return /^RAKUTEN:/u.test(key) && !exclude.has(key) && Number(offer?.price) > 0 && !productReelConditionOf(nameOf(candidate))
      && /^https:\/\//iu.test(String(candidate?.image_url || '')) && tokens.length > 0 && tokens.every((token) => name.includes(token));
  }) || null;
}

const pickRef = (pick) => String(pick?.url || pick?.query || '').trim().slice(0, 200);

// 「使った」は、実際に予約・投稿した商品紹介リールの選びだけ（作っただけ・取り消した・確認待ちの選びは数えない。
// 12/17: 統括レビュー前の版が予約されて取り消された「生え際 ペン」を、使った扱いにして選ばなくなっていた）
// 2026-12-31 統括メモ（受信箱 2026-12-17-cowork-auto-product-reels.md・14 日後の振り返り 判断 1）:
// 値下がり／価格差が大きい商品を週 2 本以上。指名が並んでいても、その日より前の 7 日に値下がりの枠が 2 本未満なら値下がりを先に見る。
export const PRODUCT_REEL_DROPS_PER_WEEK = 2;
// 値下がりの型の「前の値段」は、直近 14 日の記録でその値段（以上）が 7 日以上あったものだけ（2027-01-02 受信箱 2027-01-01-cowork-product-reel-failed-silent.md）
export const PRODUCT_REEL_DROP_MIN_HELD_DAYS = 7;
export function productReelHeldDays(item) {
  const max = Number(item?.max_price) || 0;
  if (!(max > 0) || !Array.isArray(item?.history)) return 0;
  return new Set(item.history.filter((point) => Number(point?.price) >= max && point?.date).map((point) => String(point.date))).size;
}
const daysBefore = (date, days) => new Date(Date.parse(`${date}T00:00:00Z`) - days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

async function recentlyUsed(env, now, date = '') {
  const keys = new Set();
  const refs = new Set();
  const dropDates = new Set();
  try {
    const since = new Date(now.getTime() - PRODUCT_REEL.recentDays * 24 * 60 * 60 * 1000).toISOString();
    const { results: queued = [] } = await env.PRODUCT_DB.prepare(`SELECT creative_asset_id, jst_publish_date FROM social_post_queue
      WHERE campaign_id=?1 AND status IN ('APPROVED','PUBLISHING','PUBLISHED') AND scheduled_at>=?2`).bind(PRODUCT_REEL.campaign, since).all();
    const ids = new Set(queued.map((row) => productReelCacheId(/^product-reel-pick:(\d{4}-\d{2}-\d{2})$/u.exec(String(row.creative_asset_id || ''))?.[1] || String(row.jst_publish_date || ''))));
    const { results = [] } = await env.PRODUCT_DB.prepare(`SELECT category_id, payload_json FROM marketplace_ranking_cache
      WHERE marketplace_id='HOSHILU' AND ranking_type='PICK' AND category_id LIKE 'product_reel_%' AND updated_at>=?1`).bind(since).all();
    for (const row of results.filter((item) => ids.has(String(item.category_id || '')))) {
      try {
        const [value] = JSON.parse(row.payload_json) || [];
        if (value?.record_key) keys.add(String(value.record_key));
        if (value?.pick_ref) refs.add(String(value.pick_ref));
        const day = String(value?.date || '');
        if (value?.source === 'price_drop' && date && day >= daysBefore(date, 7) && day < date) dropDates.add(day);
      } catch {}
    }
  } catch {}
  return { keys, refs, drops: dropDates.size };
}

function productPath(recordKey) {
  return `/product?key=${encodeURIComponent(recordKey)}`;
}

// 2026-12-17 動画の中身（受信箱 2026-12-17-cowork-auto-product-reels-video-spec.md 型 1「価格差」）:
// 楽天とYahoo!で同じ商品かは、既存の C-1 の判定（同じ JAN がはっきり書かれ、選べる色・サイズの無い出品だけ）で決める。
// 検索語で Yahoo! を探し、JAN のある上位 3 件まで、楽天をその JAN で引く（searchRakutenMarketplace の exactJan）。
async function pairByJan(env, query, used, fetcher) {
  if (!yahooShoppingApiConfigured(env) || !rakutenApiConfigured(env)) return null;
  const yahoo = await searchYahooShopping(env, String(query), fetcher).catch(() => []);
  const tokens = tokensOf(query);
  const listed = (Array.isArray(yahoo) ? yahoo : []).filter((candidate) => /^JAN:\d{8,14}$/u.test(String(candidate?.record_key || ''))
    && Number(candidate?.offers?.[0]?.price) > 0 && /^https:\/\//iu.test(String(candidate?.image_url || ''))
    && tokens.every((token) => nameOf(candidate).normalize('NFKC').toLowerCase().includes(token))
    && !hasC1ListingOptions(nameOf(candidate), candidate?.description || '', '') && !productReelConditionOf(nameOf(candidate)));
  for (const candidate of listed.slice(0, 3)) {
    const jan = String(candidate.record_key).slice(4);
    const rakuten = await searchRakutenMarketplace(env, jan, fetcher, '', { exactJan: jan }).catch(() => []);
    const usedShops = usedShopsOf(rakuten);
    // 統括レビュー 12/17: 楽天側の商品名にも検索語の言葉が全部入っている物だけ（「生え際ペン」で白髪かくしのスティックを出さない）
    const matches = (rakuten || []).filter((item) => /^RAKUTEN:/u.test(String(item?.record_key || '')) && Number(item?.offers?.[0]?.price) > 0 && !used.keys.has(String(item.record_key))
      && !usedShops.has(shopOf(item.record_key))
      && tokens.every((token) => nameOf(item).normalize('NFKC').toLowerCase().includes(token))
      && !productReelConditionOf(nameOf(item)) && compareVariants(nameOf(item), nameOf(candidate)) !== VARIANT_DIFFERENT);
    // 2026-12-31 統括メモ（受信箱 2026-12-17-cowork-auto-product-reels.md・14 日後の振り返り「Claude Code へ 1」）:
    // 12/30 デロンギは検索の一番上の楽天の店（152,297 円）で比べ、同じ型番の別の店（84,800 円）より差が大きく見えていた。
    // 同じ JAN の楽天の新品の出品のうち、いちばん安い店で比べる（並びが同じ値段なら検索の順のまま）。
    const match = matches.reduce((best, item) => (!best || Number(item.offers[0].price) < Number(best.offers[0].price) ? item : best), null);
    if (match) return { rakuten: match, yahoo: candidate };
  }
  return null;
}

async function resolveOwnerPick(env, pick, used, fetcher) {
  if (!rakutenApiConfigured(env)) return null;
  const itemCode = rakutenItemCodeFromUrl(pick.url);
  if (!itemCode && pick.query) {
    const pair = await pairByJan(env, pick.query, used, fetcher).catch(() => null);
    if (pair) return pair;
  }
  let candidates = [];
  if (itemCode) candidates = await searchRakutenMarketplace(env, '', fetcher, '', { itemCode }).catch(() => []);
  else if (pick.query) candidates = await searchRakutenMarketplace(env, String(pick.query), fetcher).catch(() => []);
  const chosen = itemCode
    ? (candidates || []).find((candidate) => String(candidate?.record_key || '') === `RAKUTEN:${itemCode}` && Number(candidate?.offers?.[0]?.price) > 0) || null
    : pickMatchingCandidate(candidates, pick.query, used.keys);
  return chosen ? { rakuten: chosen, yahoo: null } : null;
}

// 販売ページ（商品名・キャッチコピー）に書いてある事実だけを短い言葉にする。効能・体験の言葉は作らない。
const FEATURE_RULES = Object.freeze([
  [/ウォーター\s?プルーフ|汗[・、]?水に強い|汗や水に強い|耐水/u, () => '汗・水に強いタイプ'],
  [/全\s?(\d{1,2})\s?色/u, (m) => `全${m[1]}色`],
  [/(\d{1,2})\s?色(?:から|展開)/u, (m) => `${m[1]}色から選べる`],
  [/(\d{1,2})\s?本\s?(?:セット|入り?)/u, (m) => `${m[1]}本セット`],
  [/(ペン|筆|スティック|ポンポン|パウダー|スプレー|マスカラ)\s?タイプ/u, (m) => `${m[1]}タイプ`],
  [/日本製/u, () => '日本製'],
  [/男女兼用|ユニセックス/u, () => '男女兼用'],
  [/大容量/u, () => '大容量'],
  [/(\d+(?:\.\d+)?)\s?(ml|mL|ML|g|L)(?![a-zA-Z])/u, (m) => `${m[1]}${m[2] === 'ML' ? 'mL' : m[2]}`],
  [/コードレス/u, () => 'コードレス'],
  [/(\d)\s?段階/u, (m) => `${m[1]}段階で調整`]
]);
export function productFeatures(...texts) {
  const text = texts.map((value) => String(value || '').normalize('NFKC')).join(' ');
  const found = [];
  for (const [pattern, label] of FEATURE_RULES) {
    const match = pattern.exec(text);
    if (match && !found.includes(label(match))) found.push(label(match));
    if (found.length >= 2) break;
  }
  return found;
}

// 統括レビュー 12/17: 写真は大きいサイズ（楽天の画像 URL の _ex=600x600）。
export function largePhotoUrl(url) {
  const value = String(url || '');
  if (!/^https:\/\//iu.test(value)) return '';
  if (/thumbnail\.image\.rakuten\.co\.jp/iu.test(value)) return /[?&]_ex=\d+x\d+/iu.test(value) ? value.replace(/([?&]_ex=)\d+x\d+/iu, '$1600x600') : `${value}${value.includes('?') ? '&' : '?'}_ex=600x600`;
  return value;
}

// shipping_included: 送料 0 円と公式 API で確かめた時だけ true（12/20 仮想100人テスト: リールの送料の表記を商品ページとそろえる）
const offerOf = (candidate) => {
  const offer = candidate?.offers?.[0] || {};
  const shippingIncluded = (offer.shipping_fee_confirmed === true || Number(offer.shipping_fee_confirmed) === 1) && Number(offer.shipping_fee) === 0;
  return { marketplace: String(offer.marketplace || ''), label: MALL_LABEL[offer.marketplace] || String(offer.marketplace || ''), price: Math.round(Number(offer.price) || 0), shipping_included: shippingIncluded };
};

// 12/20 仮想100人テスト: 販売店の写真に値段の札がある時に次の写真を使えるよう、候補を渡す（最大 6 枚・大きいサイズ）
export function photoCandidates(...candidates) {
  const urls = candidates.flatMap((candidate) => [candidate?.image_url, ...(Array.isArray(candidate?.image_urls) ? candidate.image_urls : [])]);
  return [...new Set(urls.map(largePhotoUrl).filter(Boolean))].slice(0, 6);
}

// 2026-12-31 統括メモ: 価格差の型にしない差の大きさ（安い方の 30% 超）
export const PRODUCT_REEL_MAX_GAP_RATE = 0.3;
export function productReelGapTooLarge(offers = []) {
  const prices = (Array.isArray(offers) ? offers : []).map((item) => Number(item?.price) || 0).filter((price) => price > 0);
  if (prices.length < 2) return false;
  const low = Math.min(...prices);
  return (Math.max(...prices) - low) / low > PRODUCT_REEL_MAX_GAP_RATE;
}

// その日の商品を選ぶ（同じ日は D1 の結果を返すだけ）。
// forDate: その日（JST）の分として選ぶ。今日か明日だけ（前の晩に翌日の分を作れるように）。それ以外は今日。
export function productReelDate(now = new Date(), forDate = '') {
  const today = jstDate(now);
  const tomorrow = jstDate(new Date(now.getTime() + 24 * 60 * 60 * 1000));
  return [today, tomorrow].includes(String(forDate)) ? String(forDate) : today;
}

// 動画に出す商品の種類（指名の検索語）。途中で切らない（12/18 統括:「人感センサ」で切れていた）。
// つなげて 12 字以内ならそのまま、長ければ最初の言葉（「セラミックヒーター」）
export function productReelLabel(query = '') {
  // 大文字・小文字はそのまま（12/19:「5L」が「5l」になっていた）
  const tokens = String(query || '').normalize('NFKC').split(/[\s　]+/u).filter(Boolean);
  const joined = tokens.join('');
  return joined.length <= 12 ? joined : String(tokens[0] || joined).slice(0, 12);
}

// 指名の商品から、その日の選びを作る
async function ownerPickResult(env, { date, pick, ref, found, now, record }) {
  const chosen = found.rakuten;
  const offer = chosen.offers[0];
  await record(env, [chosen, found.yahoo].filter(Boolean), { source: PRODUCT_REEL.source, now }).catch(() => {});
  const paired = [offerOf(chosen), ...(found.yahoo ? [offerOf(found.yahoo)] : [])].filter((item) => item.price > 0).sort((a, b) => a.price - b.price);
  // 2026-12-31 統括メモ（同上）: 差が安い方の 30% を超える日は、店の選び違い・別の物の恐れがあるので「価格差」の型にしない。
  // 楽天の 1 件（record_key の販売ページ。価格の記録もこの商品）だけの「今の価格と価格の記録」の型に切り替える。
  const gapTooLarge = productReelGapTooLarge(paired);
  const offers = gapTooLarge ? paired.filter((item) => item.marketplace === String(offer.marketplace || 'RAKUTEN_JP')).slice(0, 1) : paired;
  return {
    ...(gapTooLarge ? { gap_suppressed: { reason: 'GAP_OVER_30PCT', offers: paired.map(({ marketplace, price }) => ({ marketplace, price })) } } : {}),
    date, source: 'owner_pick', type: offers.length > 1 ? 'price_gap' : 'where_to_buy', pick_ref: ref, query: String(pick.query || ''), record_key: String(chosen.record_key),
    yahoo_record_key: found.yahoo ? String(found.yahoo.record_key) : '',
    product_name: nameOf(chosen).slice(0, 120), price: Math.round(Number(offer.price)), marketplace: String(offer.marketplace || 'RAKUTEN_JP'),
    image_url: String(chosen.image_url || ''), product_path: productPath(chosen.record_key),
    label: productReelLabel(pick.query),
    features: productFeatures(nameOf(chosen), chosen.description, found.yahoo ? nameOf(found.yahoo) : '', found.yahoo?.description),
    offers, gap: offers.length > 1 ? offers[offers.length - 1].price - offers[0].price : 0,
    // 「SNSで話題の」と言える根拠（大隆さんが SNS で見た、など）。指名の行の seen_on をそのまま持つ
    seen_on: String(pick.seen_on || '').slice(0, 40),
    photo_url: largePhotoUrl(chosen.image_url) || largePhotoUrl(found.yahoo?.image_url),
    photo_urls: photoCandidates(chosen, found.yahoo),
    // 投稿直前の価格の再確認に使う（同じ販売ページか）
    rakuten_url: String(chosen.offers?.[0]?.product_url || ''), yahoo_url: String(found.yahoo?.offers?.[0]?.product_url || '')
  };
}

// 値下がり（買い物ノートと同じ記録・同じ並び）の商品を 1 つ。無ければ null
async function pickPriceDrop(env, { date, now, used, tried, fetcher, drops, current }) {
  // 値下がり（買い物ノートと同じ記録・同じ並び）。若い人が見ない物（作業着など）は選ばない
  // 商品ページで「今の価格」を公式 API から取り直せる商品だけ（楽天の商品コード・JAN）。Yahoo! の店舗内コードは取り直せないので使わない。
  // 今の価格は公式 API の値（取れなかった商品は飛ばす）。最大 5 商品まで確かめる。
  const rows = ((await drops(env, now).catch(() => null)) || [])
    .filter((item) => item.image_url && /^(?:RAKUTEN|JAN):/u.test(String(item.record_key || '')) && !used.keys.has(String(item.record_key)) && !notForYoung(item))
    // 2027-01-02 受信箱 2027-01-01-cowork-product-reel-failed-silent.md（ロボロック Saros 20: 3 日だけ 249,800 円→元の 179,800 円を「値下がり」）:
    // 「前の値段」（max_price）が価格の記録で 7 日以上ついていた商品だけ（短い期間だけ上がった値段と比べない）。記録が読めない時は選ばない。
    .filter((item) => productReelHeldDays(item) >= PRODUCT_REEL_DROP_MIN_HELD_DAYS)
    .sort((a, b) => (Number(a.focus) || 99) - (Number(b.focus) || 99) || (Number(b.drop_rate) || 0) - (Number(a.drop_rate) || 0))
    .slice(0, 5);
  for (const row of rows) {
    const live = await current(env, String(row.record_key), fetcher).catch(() => null);
    const offer = live?.status === 'OK' ? (live.candidates?.[0]?.offers || []).find((item) => Number(item?.price) > 0) : null;
    if (!offer) { tried.push(String(row.record_key)); continue; }
    const liveOffer = offerOf({ offers: [offer] });
    return {
      date, source: 'price_drop', type: 'price_drop', pick_ref: '', query: '', record_key: String(row.record_key),
      label: String(row.product_name || '').normalize('NFKC').replace(/【[^】]*】|\[[^\]]*\]/gu, ' ').replace(/\d+(?:\.\d+)?\s*%\s*(?:OFF|オフ|引き?)!?|半額|(?:タイム)?セール|SALE!?|割引|期間限定/giu, ' ').trim().split(/\s+/u).slice(0, 2).join(' ').slice(0, 14),
      features: productFeatures(row.product_name, live.candidates?.[0]?.description),
      offers: [liveOffer], gap: 0, seen_on: '', photo_url: largePhotoUrl(row.image_url), photo_urls: photoCandidates({ image_url: row.image_url }, live.candidates?.[0]), rakuten_url: String(offer.product_url || ''), yahoo_url: '',
      product_name: String(row.product_name || '').replace(/\s+/gu, ' ').trim().slice(0, 120), price: Math.round(Number(offer.price)),
      marketplace: String(offer.marketplace || row.marketplace || 'RAKUTEN_JP'),
      image_url: String(row.image_url || ''), product_path: productPath(row.record_key),
      max_price: Math.round(Number(row.max_price) || 0), drop_rate: Number(row.drop_rate) || 0, days: Number(row.days) || 0
    };
  }
  return null;
}

export async function resolveProductReelPick(env, { now = new Date(), forDate = '', fetcher = fetch, record = recordPriceObservations, drops = loadSharedPriceDrops, current = fetchCurrentProduct } = {}) {
  if (!env?.PRODUCT_DB) return { source: 'none', reason: 'NO_DB' };
  const date = productReelDate(now, forDate);
  const cacheId = productReelCacheId(date);
  const cached = await readRankingCache(env, 'HOSHILU', cacheId, 'PICK', now.getTime());
  const picks = (await readRankingCache(env, 'HOSHILU', 'product_picks', 'PICKS', now.getTime())) || [];
  // 指名が優先。値下がり・選べなかった結果を置いた後に指名が足された（まだ試していない指名がある）時だけ選び直す。
  const openRefs = (Array.isArray(picks) ? picks : []).filter((pick) => !pick?.posted_at).map(pickRef).filter(Boolean);
  // 選び方の決まりを変えた時（PICK_VERSION）は、置いた結果を使わずに選び直す（12/17 統括レビュー: 商品名に検索語の言葉が両方入る物だけ）
  // 2026-12-19: 中古・訳あり などの決まり（#930）より前に置いた商品（12/19 のリファ【中古】）は使わずに選び直す
  let kept = cached?.[0] && Number(cached[0].v) === PICK_VERSION && !productReelConditionOf(cached[0].product_name) ? cached[0] : null;
  // 2027-01-02 統括メモ（受信箱 2027-01-02-cowork-lead-memo-product-reels.md 決定 2）: 置いてある値下がりの選び（drop_turn を含む）も、
  // 作る時に「前の値段」が 7 日以上ついていたか（PRODUCT_REEL_DROP_MIN_HELD_DAYS）を価格の記録で確かめ直す。外れたら（記録が読めない時も）その日は指名で作る。
  // 置いた選びを前提にしない（1/2 のアディダス: 13,200 円の記録 1 日で置かれ、#973 の後もそのまま使われた）。
  let droppedKey = '';
  if (kept && kept.source === 'price_drop') {
    const rows = (await drops(env, now).catch(() => null)) || [];
    const row = rows.find((item) => String(item?.record_key || '') === String(kept.record_key || ''));
    if (!row || productReelHeldDays(row) < PRODUCT_REEL_DROP_MIN_HELD_DAYS) { droppedKey = String(kept.record_key || ''); kept = null; }
  }
  if (kept && (kept.source === 'owner_pick' || kept.drop_turn || !openRefs.some((ref) => !(kept.tried || []).includes(ref)))) return kept;
  const used = await recentlyUsed(env, now, date);
  // 選び直す時は、この日の分として置いた商品・指名を「使った」に数えない（確かめ直しで外した値下がりの商品は、その日は選ばない）
  if (cached?.[0]?.record_key) used.keys.delete(String(cached[0].record_key));
  if (cached?.[0]?.pick_ref) used.refs.delete(String(cached[0].pick_ref));
  if (droppedKey) used.keys.add(droppedKey);
  let result = null;
  const tried = droppedKey ? [droppedKey] : [];
  let fallback = null;
  let looked = 0;
  // again_on がその日の指名を最初に見る（大隆さんが日を決めて出し直す商品。両方に値段がある指名より先）
  const againToday = (pick) => /^\d{4}-\d{2}-\d{2}$/u.test(String(pick?.again_on || '')) && String(pick.again_on) === date;
  const ordered = Array.isArray(picks) ? [...picks.filter(againToday), ...picks.filter((pick) => !againToday(pick))] : [];
  // 値下がりの番（again_on の指名がある日は指名が先）。値下がりが見つからなければ、いつもどおり指名へ。
  // その日に置いた値下がり（指名が無かった日の分）の後に指名が足されて選び直す時は、今までどおり指名が先（kept がある時）。
  // 指名を後回しにして選んだ値下がりだけ drop_turn を付け、後から指名が足されても選び直さない。
  const dropTurn = !kept && !droppedKey && used.drops < PRODUCT_REEL_DROPS_PER_WEEK && !ordered.some(againToday);
  if (dropTurn) {
    result = await pickPriceDrop(env, { date, now, used, tried, fetcher, drops, current });
    if (result && openRefs.length) result.drop_turn = true;
  }
  for (const pick of result ? [] : ordered) {
    const ref = pickRef(pick);
    // 2026-12-19 大隆さん「今回女優なしなら、次の女優ありのときも、まずは加湿器を出したら？」:
    // 指名の again_on の日だけは、出した後・2 週間以内でも同じ指名をもう一度選ぶ（0 円版で出した商品を AI 女優版で出し直す）
    const again = againToday(pick);
    if (!ref || ((pick.posted_at || used.refs.has(ref)) && !again)) continue;
    const usedFor = again ? { ...used, keys: new Set([...used.keys].filter((key) => key !== String(pick.record_key || ''))) } : used;
    const found = await resolveOwnerPick(env, pick, usedFor, fetcher);
    if (!found) { tried.push(ref); continue; }
    // 12/20 仮想100人テスト・大隆さん ok:「楽天しか出ない」がいちばん多い引っかかり。again_on の日の指名はそのまま選ぶ。
    // それ以外は先頭から 3 件まで確かめて、楽天と Yahoo! の両方で値段がある指名を先に選ぶ（無ければ最初に見つかった物）
    looked += 1;
    if (!again && !found.yahoo) {
      if (!fallback) fallback = { pick, ref, found };
      if (looked < 3) continue;
      result = await ownerPickResult(env, { date, ...fallback, now, record });
      break;
    }
    result = await ownerPickResult(env, { date, pick, ref, found, now, record });
    break;
  }
  if (!result && fallback) result = await ownerPickResult(env, { date, ...fallback, now, record });
  if (!result && !dropTurn) result = await pickPriceDrop(env, { date, now, used, tried, fetcher, drops, current });
  if (!result || !(result.price > 0)) {
    const miss = { date, source: 'none', reason: 'NO_PRODUCT', tried };
    await writeRankingCache(env, 'HOSHILU', cacheId, 'PICK', [miss], now.getTime(), PRODUCT_REEL.missTtlMs);
    return miss;
  }
  result.marketplace_label = MALL_LABEL[result.marketplace] || result.marketplace;
  result.v = PICK_VERSION;
  // 価格を確かめた日（JST）。前の晩に翌日の分を作った時は、投稿の日ではなくこの日を字幕に出す
  result.checked_on = jstDate(now);
  result.tried = tried;
  result.resolved_at = now.toISOString();
  await writeRankingCache(env, 'HOSHILU', cacheId, 'PICK', [result], now.getTime(), PRODUCT_REEL.pickTtlMs);
  return result;
}

export async function handleProductReelPickRoute(request, env, deps = {}) {
  const url = new URL(request.url);
  if (url.pathname !== PRODUCT_REEL.path) return null;
  if (request.method !== 'GET') return new Response('method not allowed', { status: 405, headers: { allow: 'GET' } });
  const pick = await resolveProductReelPick(env, { ...deps, forDate: url.searchParams.get('for') || '' }).catch(() => ({ source: 'none', reason: 'RESOLVE_FAILED' }));
  return Response.json({ ok: pick?.source !== 'none', pick }, { headers: { 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });
}

// 2026-12-17 受信箱 2026-12-17-cowork-product-reels-threads.md: Threads のリンクは検索ページではなく商品ページへ直行。
// Threads はリンクに日本語・% があると「invalid link attachment」で落ちる（12/5 の事故）ので、ASCII だけの /p/<id> にする。
// id は商品キー（RAKUTEN:店:商品 など）の base64url。開くと /product?key=… へ 302（utm と ?qa=1 は引き継ぐ）。
const PRODUCT_KEY_PATTERN = /^(?:RAKUTEN|YAHOO|JAN):[A-Za-z0-9_.:-]{1,150}$/u;
export function productShortId(recordKey) {
  const key = String(recordKey || '');
  if (!PRODUCT_KEY_PATTERN.test(key)) return '';
  return btoa(key).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/u, '');
}
export function productKeyFromShortId(id) {
  const value = String(id || '');
  if (!/^[A-Za-z0-9_-]{4,220}$/u.test(value)) return '';
  try {
    const key = atob(value.replaceAll('-', '+').replaceAll('_', '/') + '='.repeat((4 - (value.length % 4)) % 4));
    return PRODUCT_KEY_PATTERN.test(key) ? key : '';
  } catch { return ''; }
}
export function productShortRedirect(requestUrl) {
  const url = new URL(requestUrl);
  const key = productKeyFromShortId(url.pathname.slice('/p/'.length).replace(/\/+$/u, ''));
  const target = new URL(key ? '/product' : '/', url.origin);
  if (key) target.searchParams.set('key', key);
  for (const [name, value] of url.searchParams) {
    if (/^utm_(?:source|medium|campaign|content)$/u.test(name)) target.searchParams.set(name, value.slice(0, 120));
  }
  if (url.searchParams.get('qa') === '1') target.searchParams.set('qa', '1');
  return Response.redirect(target.toString(), 302);
}

// 2026-12-17 video-spec「投稿直前の値段の再確認（必須）」: 公開の直前に、動画に出した各販売先の価格を公式 API で取り直す。
// 1 円でも違う・在庫切れ・取れない・販売ページが別物 → その日は出さない（理由を返す。呼び出し側が REVIEW_REQUIRED にする）。
// 2026-12-17 夜: 22:00 の公開直前の確認が RAKUTEN_API_FAILURE で止まり、50 分後の同じ確認は通った（一時的な失敗）。
// 楽天の応答の HTTP 状態だけを理由に残し（本文は残さない）、数秒あけて 2 回まで取り直す
const RECHECK_RAKUTEN_ATTEMPTS = 3;
async function currentRakutenWithRetry(env, key, fetcher, current, wait) {
  let lastStatus = 0;
  const observed = async (...args) => {
    const response = await fetcher(...args);
    if (!response.ok) lastStatus = Number(response.status) || 0;
    return response;
  };
  let live = null;
  for (let attempt = 1; attempt <= RECHECK_RAKUTEN_ATTEMPTS; attempt += 1) {
    lastStatus = 0;
    live = await current(env, key, observed).catch(() => null);
    if (live?.status === 'OK' || live?.status === 'NOT_FOUND') return { live, lastStatus };
    if (attempt < RECHECK_RAKUTEN_ATTEMPTS) await wait(attempt * 2000);
  }
  return { live, lastStatus };
}

export async function recheckProductReelPrices(env, pick, { fetcher = fetch, current = fetchCurrentProduct, yahooSearch = searchYahooShopping, wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms)) } = {}) {
  if (!pick || !Array.isArray(pick.offers) || !pick.offers.length) return { ok: false, reason: 'PICK_MISSING' };
  const condition = productReelConditionOf(pick.product_name);
  if (condition) return { ok: false, reason: `CONDITION_${condition.toUpperCase().replace(/[^A-Z_]/gu, '_')}` };
  for (const shown of pick.offers) {
    if (shown.marketplace === 'RAKUTEN_JP') {
      const { live, lastStatus } = await currentRakutenWithRetry(env, String(pick.record_key), fetcher, current, wait);
      const offer = live?.status === 'OK' ? (live.candidates?.[0]?.offers || [])[0] : null;
      if (!offer) return { ok: false, reason: `RAKUTEN_${live?.status || 'UNAVAILABLE'}${lastStatus && live?.status !== 'NOT_FOUND' ? `_${lastStatus}` : ''}` };
      if (String(offer.stock_status || '') === 'OUT_OF_STOCK') return { ok: false, reason: 'RAKUTEN_OUT_OF_STOCK' };
      if (Math.round(Number(offer.price)) !== Math.round(Number(shown.price))) return { ok: false, reason: `RAKUTEN_PRICE_${shown.price}_TO_${Math.round(Number(offer.price))}` };
    } else if (shown.marketplace === 'YAHOO_JP') {
      const jan = String(pick.yahoo_record_key || '').replace(/^JAN:/u, '');
      if (!/^\d{8,14}$/u.test(jan) || !pick.yahoo_url) return { ok: false, reason: 'YAHOO_REFERENCE_MISSING' };
      const list = await yahooSearch(env, jan, fetcher).catch(() => null);
      const same = (list || []).find((item) => String(item?.offers?.[0]?.product_url || '') === pick.yahoo_url);
      if (!same) return { ok: false, reason: 'YAHOO_LISTING_NOT_FOUND' };
      const offer = same.offers[0];
      if (String(offer.stock_status || '') === 'OUT_OF_STOCK') return { ok: false, reason: 'YAHOO_OUT_OF_STOCK' };
      if (Math.round(Number(offer.price)) !== Math.round(Number(shown.price))) return { ok: false, reason: `YAHOO_PRICE_${shown.price}_TO_${Math.round(Number(offer.price))}` };
    }
  }
  return { ok: true };
}

export async function assertProductReelCurrent(env, row, deps = {}) {
  if (String(row?.campaign_id || '') !== PRODUCT_REEL.campaign) return;
  // 商品を選んだ日（作った日）。統括の確認待ちで後の日に出す時もこの日の選びで確かめる
  const date = /^product-reel-pick:(\d{4}-\d{2}-\d{2})$/u.exec(String(row.creative_asset_id || ''))?.[1] || String(row.jst_publish_date || '');
  // Threads は、同じ動画の Instagram が直前の確認で止まっていたら出さない（どちらかで落ちたら両方出さない）
  if ((String(row.platform || '') === 'THREADS' || String(row.content_format || '') === 'STORY') && row.crosspost_group_id) {
    const sibling = await env.PRODUCT_DB.prepare('SELECT status,last_error FROM social_post_queue WHERE post_id=?1').bind(String(row.crosspost_group_id)).first().catch(() => null);
    if (sibling && ['REVIEW_REQUIRED', 'FAILED'].includes(String(sibling.status))) throw new Error(`PRODUCT_REEL_RECHECK_FAILED:INSTAGRAM_${sibling.status}`);
  }
  const cached = await readRankingCache(env, 'HOSHILU', productReelCacheId(date), 'PICK', Date.parse(`${date}T00:00:00Z`) || Date.now());
  const raw = cached?.[0] ? null : await env.PRODUCT_DB.prepare(`SELECT payload_json FROM marketplace_ranking_cache WHERE marketplace_id='HOSHILU' AND category_id=?1 AND ranking_type='PICK'`).bind(productReelCacheId(date)).first().catch(() => null);
  let pick = cached?.[0] || null;
  if (!pick && raw?.payload_json) { try { pick = JSON.parse(raw.payload_json)[0]; } catch {} }
  const result = await recheckProductReelPrices(env, pick, deps);
  if (!result.ok) throw new Error(`PRODUCT_REEL_RECHECK_FAILED:${result.reason}`);
}
