import { isInvalidJanProductKey } from './jan-validity.mjs';
// 2026-10-14 大隆さん指示「オウンドメディア作って」。
//
// ホシルの読みもの（/media）。既存の買い物ガイド 142 本の実測（8/12〜10/14）では、一般的な「○○の選び方」は
// ほぼ読まれず、読まれているのは「探し方」「セール時期」「モールの比べ方」「出店者向け」だった。
// そこで、ここでは次の 2 つだけを出す。
//   1. ホシル自身の価格記録から毎日自動で作る「値下がりした商品」（他のサイトが持っていないデータ）
//   2. 実際に読まれている記事と、目的別に選んだ既存記事
//
// 守ること:
// - 価格は HOSHILU が楽天市場・Yahoo!ショッピングの API で確認した記録（price_observations）だけ。推測で埋めない。
// - 値下がり記事に載せるのは、モール公式ランキング経由で記録した商品だけ（利用者の検索から記録した商品は載せない。
//   誰かの検索の中身が、公開ページから推し量れないように）。
// - 価格は「確認した時点」のもの。現在の価格と在庫は商品ページ（/product）で、いま API に取りに行って出す。
// - 将来の価格は予言しない。「最安」「今が買い時」とは書かない。
// - 広告（アフィリエイト）を含むことを明記する。掲載と並び順は価格の記録だけで決める。
import { isSeasonalProduct, isWarmProduct, seasonFor } from './season-calendar.mjs';
import { seoArticleCard } from './seo-pages.mjs';
import { jstDate } from './price-observations.mjs';
import { RAKUTEN_RANKING_CATEGORIES } from './marketplace-ranking.mjs';

const ORIGIN = 'https://hoshilu.app';
export const MEDIA_NAME = 'ホシルの買い物ノート';
export const MEDIA_PATHS = ['/media', '/media/price-drops'];
const CACHE_SECONDS = 1800;
// ページの作りを変えたら上げる。30 分の保存の鍵に入れ、反映と同時に新しい作りへ切り替える（古い保存を出し続けない）。
// 2026-10-19 v8: 値下がりの並びを服寄りに（服 2 → 服以外 1）。古いキャッシュの並びを使わない。
// （#682 は push 後の wrangler deploy だけが失敗したため、この行で反映し直す）
// 2026-11-10 v13: D1 の一時読取失敗を 200/noindex として保存した旧キャッシュを即時に切り離す。
export const MEDIA_TEMPLATE_VERSION = '14';
const PRICE_RECORD_STARTED = '2026-10-03';
const MALL_LABEL = { RAKUTEN_JP: '楽天市場', YAHOO_JP: 'Yahoo!ショッピング' };

// 値下がりの条件。数字を変えたらページの説明文（DROP_RULE_TEXT）も合わせる。
export const DROP_RULES = Object.freeze({
  windowDays: 14,     // 直近 14 日の記録で比べる
  minDays: 3,         // 3 日以上記録がある商品だけ
  freshDays: 2,       // 最後の記録が 2 日以内
  minDropRate: 0.10,  // 記録上の最高値から 10% 以上下がった
  maxDropRate: 0.70,  // 70% を超える下がり方は、別の型番・セット違いの取り違えを疑って載せない
  limit: 30
});
const DROP_RULE_TEXT = '直近14日のうち3日以上価格を記録した商品で、記録上の最高値から10%以上（70%以下）下がり、最後の確認が2日以内のもの';

// 目的別の入口。2026-10-14 の実測で読まれていた型を中心に選ぶ（slug が無くなったらテストで止まる）。
// 2026-10-15: Search Console で 7〜11 位にいる「同一商品」「Amazon セール 通知」の記事を足す。
export const MEDIA_SECTIONS = Object.freeze([
  { id: 'find', kicker: 'FIND', title: '名前が分からない物を探す', description: '見た目・用途・写真から、商品名にたどり着く方法。', slugs: [
    'find-product-without-name', 'how-to-search-by-description', 'identify-correct-product-name-from-vague-memory',
    'search-products-from-saved-images', 'find-fashion-items-seen-on-instagram'] },
  { id: 'timing', kicker: 'TIMING', title: 'セールと買い時', description: '大型セールの時期と、その値引きが本当に得かを確かめる方法。', slugs: [
    'qoo10-mega-sale-next-round-alert', 'sale-notification-only-for-malls-you-use', 'prime-day-vs-rakuten-super-sale-vs-mega-wari', 'check-if-sale-price-is-really-cheaper',
    'is-it-cheaper-to-wait-for-sale', 'track-price-history-before-buying', 'usual-hoshilu-never-run-out-of-daily-essentials'] },
  { id: 'compare', kicker: 'COMPARE', title: 'モールを比べる', description: 'Amazon・楽天市場・Yahoo!ショッピング・Qoo10 の違いと、まとめて比べる方法。', slugs: [
    'how-to-compare-the-same-product', 'compare-amazon-rakuten-yahoo-shopping', 'compare-amazon-and-rakuten', 'compare-qoo10-and-rakuten',
    'compare-online-shopping-sites', 'cross-search-ec-sites'] },
  { id: 'sellers', kicker: 'FOR SELLERS', title: '出店者・メーカーの方へ', description: 'モールの外で探されている需要と、見つけてもらう方法。', slugs: [
    'ec-repeat-customers', 'oudan-kensaku-de-mitsukete-morau', 'mall-seller-see-demand-outside-the-mall',
    'pr-post-rules-for-influencers', 'sell-more-on-ec-malls'] }
]);

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/gu, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}
const yen = (n) => `¥${Math.round(Number(n) || 0).toLocaleString('ja-JP')}`;
const daysAgo = (now, days) => jstDate(new Date(now.getTime() - days * 24 * 60 * 60 * 1000));

// 値下がりに載せてよい記録の元（どれも公開ランキング・固定の検索語。利用者の検索から記録した商品は載せない）。
// 2026-10-17 大隆さん「特に韓国系とかもね」: 韓国コスメ棚・韓国ファッション（buzz-shelf.mjs）を足した。
// 2026-10-19 大隆さん「服に寄せる」: 楽天の服（ジャンル固定・口コミ件数順の公式商品検索）を足した（buzz-shelf.mjs recordRakutenFashionPrices）。
// 2026-12-13 大隆さん「SNSでも家電を織り交ぜよう」: 家電の公式ランキング（buzz-shelf.mjs recordRakutenApplianceRankings）の記録も足した。
export const DROP_SOURCES = Object.freeze(['rakuten_ranking_api', 'yahoo_korean_beauty', 'yahoo_korean_fashion', 'rakuten_fashion_review', 'rakuten_appliance_ranking']);

// 2026-10-17 大隆さん「値下がり中のリアル画像を、デカデカとアピール。若い者向けや主婦向け、流行ってるアパレルや生活雑貨も。特に韓国系」:
// SNS の値下がり投稿に載せる順（data-focus）。韓国系 → アパレル → 生活雑貨 → 美容 の順に 1 つずつ回し、残りは下がり幅の大きい順。
// 一覧ページの並び（下がり幅の大きい順）は変えない。
// 2026-10-19 大隆さん「もっと売上増やそう」→「服に寄せる」（楽天で売れているのは服のお店）:
// 服（韓国ファッション・レディース・メンズ・靴・バッグ）を先頭に、1 巡ごとに服 2 つ → 服以外 1 つ（韓国コスメ・生活雑貨・美容を日替わりで回す）。
// 服が尽きたら残りのジャンルを 1 つずつ回し、最後は下がり幅の大きい順。一覧ページの並び（下がり幅の大きい順）は変えない。
const DROP_SEGMENTS = Object.freeze([
  { id: 'fashion', categories: ['korean_fashion', 'womens_fashion', 'mens_fashion', 'shoes', 'womens_sneakers', 'bags'] },
  { id: 'korean', categories: ['buzz_korean_beauty'] },
  { id: 'daily', categories: ['daily_goods', 'kitchen', 'interior', 'kids_baby', 'pet'] },
  { id: 'beauty', categories: ['beauty_cosme', 'skincare', 'face_wash', 'face_lotion', 'beauty_health_appliance'] },
  // 2026-12-13 大隆さん「家電は注文入ると単価高い」「SNSでも家電を織り交ぜよう」: 服以外の日替わりの 1 枠に家電を足す。
  { id: 'appliance', categories: ['living_appliance', 'robot_cleaner', 'air_purifier', 'humidifier', 'ceramic_heater', 'hair_dryer_iron', 'coffee_maker', 'electric_kettle'] }
]);
const APPLIANCE_DROP_CATEGORIES = new Set(DROP_SEGMENTS.find((segment) => segment.id === 'appliance').categories);
const EXTRA_CATEGORY_LABEL = { buzz_korean_beauty: '韓国コスメ', korean_fashion: '韓国ファッション' };
export const DROP_FOCUS_LIMIT = 8;
export const DROP_FASHION_PER_ROUND = 2;

export function dropSegment(row = {}) {
  const category = String(row.category_id || '');
  const segment = DROP_SEGMENTS.find((item) => item.categories.includes(category));
  const label = EXTRA_CATEGORY_LABEL[category] || SHELF_CATEGORY.get(category) || '';
  // 商品名に「韓国」とあってジャンルの分からない物（服でも美容でもない）は韓国系として回す
  if (!segment && /韓国/u.test(String(row.product_name || ''))) return { id: 'korean', label: label || '韓国系' };
  return { id: segment?.id || 'other', label };
}

// rotate: 日替わりの番号。服以外のジャンルの順番と、各ジャンルの中の並び（2 つずつずらす）を日替わりにする。
// season: その時期の季節（season-calendar.mjs）。商品名が季節の目印に合う物を、各ジャンルの中で先に出す（2026-10-20 大隆さん「季節やトレンドを読む」）。
// 2026-11-22 大隆さん（Instagram 値下がり投稿の 1 枚目が電熱ベスト）「この商品が最初はだめ。若者が見るわけない」:
// SNS の値下がり投稿（data-focus）には、若い人が見ない作業・防寒・中高年向けの物を選ばない（一覧ページと防寒の投稿 data-warm には残す）。
// 1 枚目（表紙）は、若い人が見るジャンル（韓国ファッション・レディース・韓国コスメ・スニーカー・靴・バッグ・スキンケア・コスメ）から選ぶ。
export const NOT_FOR_YOUNG_PATTERN = /電熱|ヒーター|ヒートベスト|作業着|作業服|空調服|ワークマン|安全靴|腹巻|股引|ももひき|ステテコ|介護|シニア|老眼|紳士|親父|おじさん|中高年|ゴルフ/u;
const YOUTH_COVER_CATEGORIES = new Set(['korean_fashion', 'womens_fashion', 'buzz_korean_beauty', 'womens_sneakers', 'shoes', 'bags', 'skincare', 'beauty_cosme']);
// 家電（セラミックヒーターなど）は「ヒーター」「電熱」の語で外さない（11/22 の対象は着る電熱ベスト）。作業・介護向けなどは外す。
const NOT_FOR_YOUNG_APPLIANCE_PATTERN = /電熱ベスト|ヒートベスト|作業着|作業服|空調服|業務用|介護|シニア|老眼|紳士|親父|おじさん|中高年/u;
export function notForYoung(row = {}) {
  const name = String(row.product_name || '');
  return APPLIANCE_DROP_CATEGORIES.has(String(row.category_id || '')) ? NOT_FOR_YOUNG_APPLIANCE_PATTERN.test(name) : NOT_FOR_YOUNG_PATTERN.test(name);
}
// 値下がりページのカード（ジャンルは表示名）用。家電のジャンル名なら家電の決まりで見る（scripts/social-drops-v4.mjs）。
export function notForYoungCard(card = {}) {
  const genre = String(card.genre || '');
  const category = [...APPLIANCE_DROP_CATEGORIES].find((id) => SHELF_CATEGORY.get(id) === genre) || '';
  return notForYoung({ category_id: category, product_name: card.name });
}
export function isYouthCover(row = {}) {
  return YOUTH_COVER_CATEGORIES.has(String(row.category_id || '')) && !NOT_FOR_YOUNG_PATTERN.test(String(row.product_name || ''));
}

export function withDropFocus(drops, limit = DROP_FOCUS_LIMIT, rotate = 0, season = null) {
  if (!Array.isArray(drops)) return drops;
  const rows = drops.map((row) => ({ ...row, segment: dropSegment(row) }));
  const others = DROP_SEGMENTS.slice(1).map((segment) => segment.id);
  const shift = ((Number(rotate) || 0) % others.length + others.length) % others.length;
  // 2026-10-18 10/17 と 10/18 の投稿で 6 商品中 4 つが同じだった（大隆さん 10/17「昨日と同じ投稿」）:
  // ジャンルの中の並びも日替わりで 2 つずつずらす（下がり幅の大きい順を起点に、毎日ちがう商品から選ぶ）。
  const dayOffset = Math.max(0, Math.floor(Number(rotate) || 0)) * 2;
  const turn = (pool) => (pool.length > 1 ? [...pool.slice(dayOffset % pool.length), ...pool.slice(0, dayOffset % pool.length)] : pool);
  const poolOf = (id) => {
    const pool = rows.filter((row) => row.image_url && row.segment.id === id && !notForYoung(row));
    // 季節の物を先に（季節の物どうし・それ以外どうしの中では、従来どおり日替わりでずらす）
    const seasonal = pool.filter((row) => isSeasonalProduct(row.product_name, season));
    return [...turn(seasonal), ...turn(pool.filter((row) => !seasonal.includes(row)))];
  };
  const fashion = poolOf('fashion');
  const otherPools = [...others.slice(shift), ...others.slice(0, shift)].map(poolOf);
  const rest = poolOf('other');
  // 1 投稿に同じお店の商品は 1 つまで（10/18: 同じ店の同じファンデーションの本品と詰め替えが 2 枚並んだ）
  const shops = new Set();
  const take = (pool) => {
    while (pool.length) {
      const row = pool.shift();
      const shop = row.seller_id ? `${row.marketplace || ''}:${row.seller_id}` : '';
      if (shop && shops.has(shop)) continue;
      if (shop) shops.add(shop);
      return row;
    }
    return null;
  };
  const picked = [];
  const push = (pool) => { if (pool.length && picked.length < limit) { const row = take(pool); if (row) { picked.push(row); return true; } } return false; };
  let next = 0;
  while (picked.length < limit && (fashion.length || otherPools.some((pool) => pool.length))) {
    for (let i = 0; i < DROP_FASHION_PER_ROUND; i += 1) push(fashion);
    // 服以外は 1 巡に 1 つ（空のジャンルは飛ばす）。服が尽きたら服以外を 1 つずつ回す
    const rounds = fashion.length ? 1 : otherPools.length;
    for (let r = 0; r < rounds; r += 1) {
      for (let tries = 0; tries < otherPools.length; tries += 1) {
        const pool = otherPools[next % otherPools.length];
        next += 1;
        if (push(pool)) break;
      }
    }
  }
  while (rest.length && picked.length < limit) push(rest);
  // 表紙（1 枚目）は若い人が見るジャンルから。先頭が違えば、選んだ中で最初に当てはまる物を先頭へ（無ければそのまま）
  const coverAt = picked.findIndex((row) => isYouthCover(row));
  if (coverAt > 0) picked.unshift(...picked.splice(coverAt, 1));
  picked.forEach((row, index) => { row.focus = index + 1; });
  // 2026-11-02 防寒の季節投稿（1 本だけの検証）: 防寒・あったかグッズを下がり幅の大きい順に 1 店 1 つまで番号を付ける（data-warm）。
  const warmShops = new Set();
  let warm = 0;
  for (const row of [...rows].filter((item) => item.image_url && isWarmProduct(item.product_name))
    .sort((a, b) => (Number(b.drop_rate) || 0) - (Number(a.drop_rate) || 0))) {
    if (warm >= limit) break;
    const shop = row.seller_id ? `${row.marketplace || ''}:${row.seller_id}` : '';
    if (shop && warmShops.has(shop)) continue;
    if (shop) warmShops.add(shop);
    warm += 1;
    row.warm = warm;
  }
  return rows;
}

// 値下がりした商品（ホシルの価格記録だけで決める）。表が無い・読めない時は null（0 件とは区別する）。
export async function loadPriceDrops(env, { now = new Date(), rules = DROP_RULES } = {}) {
  const db = env?.PRODUCT_DB;
  if (!db) return null;
  const today = jstDate(now);
  const since = daysAgo(now, rules.windowDays);
  const freshSince = daysAgo(now, rules.freshDays);
  try {
    const { results: janKeys = [] } = await db.prepare(`SELECT DISTINCT record_key FROM price_observations
      WHERE observed_date >= ?1 AND observed_date <= ?2 AND record_key LIKE 'JAN:%'`).bind(since, today).all();
    const invalidKeys = JSON.stringify(janKeys.map(({ record_key }) => record_key).filter(isInvalidJanProductKey));
    const { results = [] } = await db.prepare(`WITH w AS (
        SELECT marketplace, external_product_id, seller_id, record_key, product_name, observed_date, price, stock_status,
          ROW_NUMBER() OVER (PARTITION BY marketplace, external_product_id, seller_id ORDER BY observed_date DESC) AS rn,
          MAX(price) OVER (PARTITION BY marketplace, external_product_id, seller_id) AS max_price,
          MIN(price) OVER (PARTITION BY marketplace, external_product_id, seller_id) AS min_price,
          COUNT(*) OVER (PARTITION BY marketplace, external_product_id, seller_id) AS days
        FROM price_observations WHERE observed_date >= ?1 AND observed_date <= ?2
          AND record_key NOT IN (SELECT value FROM json_each(?8)))
      SELECT w.marketplace, w.seller_id, w.record_key, w.product_name, w.observed_date AS latest_date, w.price AS latest_price,
        w.max_price, w.min_price, w.days,
        (SELECT MAX(m.observed_date) FROM price_observations m WHERE m.marketplace = w.marketplace
          AND m.external_product_id = w.external_product_id AND m.seller_id = w.seller_id
          AND m.price = w.max_price AND m.observed_date BETWEEN ?1 AND ?2
          AND m.record_key NOT IN (SELECT value FROM json_each(?8))) AS max_date
      FROM w
      WHERE w.rn = 1 AND w.days >= ?3 AND w.observed_date >= ?4 AND w.stock_status <> 'OUT_OF_STOCK'
        AND w.price <= w.max_price * (1 - ?5) AND w.price >= w.max_price * (1 - ?6)
        AND EXISTS (SELECT 1 FROM price_observations r WHERE r.marketplace = w.marketplace
          AND r.external_product_id = w.external_product_id
          AND (r.record_key NOT LIKE 'JAN:%' OR r.record_key = w.record_key) AND r.source IN (${DROP_SOURCES.map((source) => `'${source}'`).join(',')}))
      ORDER BY (w.max_price - w.price) * 1.0 / w.max_price DESC, w.observed_date DESC
      LIMIT ?7`).bind(since, today, rules.minDays, freshSince, rules.minDropRate, rules.maxDropRate, rules.limit, invalidKeys).all();
    return results.map((row) => ({
      record_key: String(row.record_key || ''),
      marketplace: String(row.marketplace || ''),
      // 1 投稿に同じお店は 1 つまで（withDropFocus）。画面には出さない（#673 で読むようにしたが、ここで落としていた）
      seller_id: String(row.seller_id || ''),
      product_name: String(row.product_name || '').replace(/\s+/gu, ' ').trim().slice(0, 90),
      latest_price: Number(row.latest_price) || 0,
      latest_date: String(row.latest_date || ''),
      max_price: Number(row.max_price) || 0,
      min_price: Number(row.min_price) || 0,
      max_date: String(row.max_date || ''),
      days: Number(row.days) || 0,
      drop_rate: row.max_price ? Math.round((1 - Number(row.latest_price) / Number(row.max_price)) * 100) : 0
    })).filter((row) => row.record_key && row.product_name && row.latest_price > 0 && row.max_price > row.latest_price);
  } catch (error) {
    logMediaReadFailure('price_drops', error);
    return null;
  }
}

// 2026-10-14 大隆さん指示「商品画像も表示して。人は視認性が大切よ。あと価格履歴ね」。
// 画像: 値下がり記事に載せるのはモール公式ランキング経由の商品だけなので、ランキングの保存データ
// （marketplace_ranking_cache の公式 API の結果）から record_key で引く。D1 の表は変えない。
// 見つからない商品は画像なしの枠にする（別の商品の画像で埋めない）。
export function largerImage(url) {
  const value = String(url || '');
  if (!/^https:\/\//iu.test(value)) return '';
  // 楽天のサムネイルは ?_ex=128x128 のようにサイズを指定できる。カードで粗く見えないよう 300px を求める。
  return /thumbnail\.image\.rakuten\.co\.jp/iu.test(value) ? value.replace(/([?&]_ex=)\d+x\d+/iu, '$1300x300') : value;
}

export async function loadRankingImages(env, recordKeys = []) {
  const db = env?.PRODUCT_DB;
  const wanted = new Set(recordKeys.filter(Boolean));
  const images = new Map();
  if (!db || !wanted.size) return images;
  try {
    const { results = [] } = await db.prepare(`SELECT category_id, payload_json FROM marketplace_ranking_cache
      WHERE marketplace_id IN ('RAKUTEN_JP','YAHOO_JP') ORDER BY updated_at DESC LIMIT 200`).all();
    // 商品のジャンル（保存した一覧の category_id）も一緒に返す（SNS の値下がり投稿の並びとラベルに使う）
    images.category = new Map();
    for (const row of results) {
      let items = [];
      try { items = JSON.parse(row.payload_json); } catch { items = []; }
      for (const item of Array.isArray(items) ? items : []) {
        const key = String(item?.record_key || '');
        if (wanted.has(key) && row.category_id && !images.category.has(key)) images.category.set(key, String(row.category_id).replace(/^buzz_(?!korean)/u, ''));
        if (!wanted.has(key) || images.has(key)) continue;
        const image = largerImage(item?.image_url || (Array.isArray(item?.image_urls) ? item.image_urls[0] : ''));
        if (image) images.set(key, image);
      }
    }
  } catch {}
  return images;
}

// 価格履歴: HOSHILU が記録した日の価格だけ（記録の無い日は線でつなぐだけで、値を作らない）。
export async function loadPriceHistories(env, recordKeys = [], { now = new Date(), days = DROP_RULES.windowDays, required = false } = {}) {
  const db = env?.PRODUCT_DB;
  const keys = [...new Set(recordKeys.filter(Boolean))].slice(0, 90);
  const histories = new Map();
  if (!keys.length) return histories;
  if (!db) return required ? null : histories;
  try {
    const placeholders = keys.map((_, index) => `?${index + 3}`).join(',');
    const { results = [] } = await db.prepare(`SELECT record_key, observed_date, MIN(price) AS price FROM price_observations
      WHERE observed_date >= ?1 AND observed_date <= ?2 AND record_key IN (${placeholders})
      GROUP BY record_key, observed_date ORDER BY record_key, observed_date`)
      .bind(daysAgo(now, days), jstDate(now), ...keys).all();
    for (const row of results) {
      const key = String(row.record_key || '');
      if (!histories.has(key)) histories.set(key, []);
      histories.get(key).push({ date: String(row.observed_date || ''), price: Number(row.price) || 0 });
    }
  } catch (error) {
    logMediaReadFailure('price_histories', error);
    return required ? null : histories;
  }
  return histories;
}

export async function withImagesAndHistory(env, drops, { now = new Date() } = {}) {
  if (!Array.isArray(drops) || !drops.length) return drops;
  const keys = drops.map((row) => row.record_key);
  const [images, histories] = await Promise.all([loadRankingImages(env, keys), loadPriceHistories(env, keys, { now })]);
  const dayNumber = Math.floor((now.getTime() + 9 * 60 * 60 * 1000) / 86_400_000);
  return withDropFocus(drops.map((row) => ({ ...row, image_url: images.get(row.record_key) || '',
    category_id: images.category?.get(row.record_key) || '', history: histories.get(row.record_key) || [] })), DROP_FOCUS_LIMIT, dayNumber, seasonFor(now));
}

// 小さな折れ線（価格履歴）。CSP（style-src 'self'）に合わせ、色や太さは CSS のクラスで付ける。
export function sparkline(history = []) {
  const points = (Array.isArray(history) ? history : []).filter((point) => point.price > 0);
  if (points.length < 2) return '';
  const width = 220;
  const height = 48;
  const pad = 5;
  const prices = points.map((point) => point.price);
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const first = Date.parse(`${points[0].date}T00:00:00Z`);
  const span = Math.max(1, Date.parse(`${points[points.length - 1].date}T00:00:00Z`) - first);
  const xy = points.map((point) => {
    const x = pad + ((Date.parse(`${point.date}T00:00:00Z`) - first) / span) * (width - pad * 2);
    const y = max === min ? height / 2 : pad + ((max - point.price) / (max - min)) * (height - pad * 2);
    return [Math.round(x * 10) / 10, Math.round(y * 10) / 10];
  });
  const line = xy.map(([x, y]) => `${x},${y}`).join(' ');
  const area = `${xy[0][0]},${height} ${line} ${xy[xy.length - 1][0]},${height}`;
  const [lastX, lastY] = xy[xy.length - 1];
  const label = `価格の推移（${points.length}日分の記録）: ${points.map((point) => `${point.date.slice(5).replace('-', '/')} ${yen(point.price)}`).join('、')}`;
  return `<svg class="media-spark" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" role="img" aria-label="${esc(label)}"><polygon class="media-spark-area" points="${area}"/><polyline class="media-spark-line" points="${line}"/><circle class="media-spark-dot" cx="${lastX}" cy="${lastY}" r="3.5"/></svg>`;
}

// 2026-10-14 大隆さん指示「ページの後半は文章だけになってるじゃん。もっと商品画像や価格履歴をたくさん表示して」。
// ジャンル別の「いま売れている商品と価格の動き」。楽天市場の公式ランキング（BUZZ が保存した公式 API の結果）の
// 上位商品に、ホシルの価格記録の折れ線を付ける。公開ランキングの商品だけなので、利用者の検索の中身は出ない。
// 3 日より古い保存は使わない（古い順位を「いま売れている」と言わない）。
const SHELF_CATEGORY = new Map(RAKUTEN_RANKING_CATEGORIES.map((category) => [category.id, category.label]));
export const SHELF_RULES = Object.freeze({ categories: 6, perCategory: 4, freshDays: 3 });

// 2026-10-24 大隆さん「閲覧数と購入サイト送客を100倍に増やして」→「検索記事を大量に作る」:
// ジャンルごとのページ（/media/genre/<slug>、楽天の公式ランキングのジャンル 22）。「〇〇 値下がり」「〇〇 ランキング 価格」で探す人に向けて、
// そのジャンルの公式ランキング上位（最大 20）と値下がりした商品に、ホシルの価格記録の折れ線を付ける。毎日中身が変わる。
// 載せるのは公開ランキングと価格記録だけ（利用者の検索は使わない）。記録の付いた商品が少ない日は索引させない（薄いページを出さない）。
export const MEDIA_GENRES = Object.freeze(RAKUTEN_RANKING_CATEGORIES.map((category) => Object.freeze({
  id: category.id, label: category.label, slug: category.id.replaceAll('_', '-')
})));
export const MEDIA_GENRE_PATHS = Object.freeze(MEDIA_GENRES.map((genre) => `/media/genre/${genre.slug}`));
// freshDays: 化粧水・ハンディファンなど、BUZZ のテーマ（週 2 回入れ替え）に入る時だけ更新されるジャンルは 3〜4 日空くことがある。
// 3 日で切ると索引させる・させないが行き来するので 7 日まで使い、ページにランキングの日付を出す（2026-10-26）。
export const GENRE_RULES = Object.freeze({ items: 20, freshDays: 7, minIndexed: 4 });
const genrePath = (genre) => `/media/genre/${genre.slug}`;

export async function loadGenreRanking(env, genre, { now = new Date(), rules = GENRE_RULES, required = false } = {}) {
  const db = env?.PRODUCT_DB;
  if (!genre) return [];
  if (!db) return required ? null : [];
  const since = new Date(now.getTime() - rules.freshDays * 24 * 60 * 60 * 1000).toISOString();
  try {
    const { results = [] } = await db.prepare(`SELECT payload_json, updated_at FROM marketplace_ranking_cache
      WHERE marketplace_id = 'RAKUTEN_JP' AND category_id IN (?1, 'buzz_' || ?1) AND updated_at >= ?2
      ORDER BY updated_at DESC LIMIT 1`).bind(genre.id, since).all();
    if (!results.length) return [];
    // ランキングを保存した日（JST）を各商品に付けて、ページに「M/D 時点のランキング」と出す
    const rankedOn = jstDate(new Date(results[0].updated_at));
    return rankingItems(results[0].payload_json, { limit: rules.items }).map((item) => ({ ...item, ranked_on: rankedOn }));
  } catch (error) {
    logMediaReadFailure('genre_ranking', error);
    return required ? null : [];
  }
}

// 公式ランキングの保存（payload_json）から、画像と商品 ID のある上位商品を取り出す。used に入っている商品は飛ばし、取った物を足す。
function rankingItems(payloadJson, { used = new Set(), limit = 4 } = {}) {
  let items = [];
  try { items = JSON.parse(payloadJson); } catch { items = []; }
  const picked = [];
  for (const [index, item] of (Array.isArray(items) ? items : []).entries()) {
    const recordKey = String(item?.record_key || '');
    const image = largerImage(item?.image_url || (Array.isArray(item?.image_urls) ? item.image_urls[0] : ''));
    const name = String(item?.display_name || item?.product_name || '').replace(/\s+/gu, ' ').trim().slice(0, 90);
    if (!/^(?:RAKUTEN|YAHOO|JAN):/u.test(recordKey) || /^(?:RAKUTEN|YAHOO):https?:/iu.test(recordKey) || !image || !name || used.has(recordKey)) continue;
    const offer = Array.isArray(item?.offers) ? item.offers[0] || {} : {};
    used.add(recordKey);
    picked.push({ record_key: recordKey, product_name: name, image_url: image, rank: Math.max(1, Number(item?.rank) || index + 1),
      listed_price: Math.round(Number(offer.price) || 0), marketplace: String(offer.marketplace || 'RAKUTEN_JP') });
    if (picked.length >= limit) break;
  }
  return picked;
}

export async function loadRankingShelves(env, { now = new Date(), rules = SHELF_RULES, exclude = [] } = {}) {
  const db = env?.PRODUCT_DB;
  if (!db) return [];
  const since = new Date(now.getTime() - rules.freshDays * 24 * 60 * 60 * 1000).toISOString();
  const used = new Set(exclude);
  const shelves = [];
  try {
    const { results = [] } = await db.prepare(`SELECT category_id, payload_json, updated_at FROM marketplace_ranking_cache
      WHERE marketplace_id = 'RAKUTEN_JP' AND updated_at >= ?1 ORDER BY updated_at DESC LIMIT 80`).bind(since).all();
    const seenCategories = new Set();
    for (const row of results) {
      const id = String(row.category_id || '');
      const label = SHELF_CATEGORY.get(id);
      if (!label || seenCategories.has(id)) continue;
      seenCategories.add(id);
      const picked = rankingItems(row.payload_json, { used, limit: rules.perCategory });
      if (picked.length >= 2) shelves.push({ id, label, items: picked });
      if (shelves.length >= rules.categories) break;
    }
  } catch {
    return [];
  }
  return shelves;
}

export async function withShelfHistories(env, shelves, { now = new Date(), required = false } = {}) {
  if (!Array.isArray(shelves) || !shelves.length) return shelves || [];
  const histories = await loadPriceHistories(env, shelves.flatMap((shelf) => shelf.items.map((item) => item.record_key)), { now, required });
  if (histories === null) return null;
  return shelves.map((shelf) => ({ ...shelf, items: shelf.items.map((item) => ({ ...item, history: histories.get(item.record_key) || [] })) }));
}

// 記録の最初と最後の差（記録が 2 日以上ある時だけ）。
export function priceChange(history = []) {
  const points = (Array.isArray(history) ? history : []).filter((point) => point.price > 0);
  if (points.length < 2) return null;
  const diff = points[points.length - 1].price - points[0].price;
  return { diff, days: points.length, from: points[0].date, to: points[points.length - 1].date };
}

// 実際に読まれている記事（直近30日の人の閲覧。テスト訪問と名乗るクローラは除く）。読めなければ空。
export async function loadPopularArticles(env, { limit = 6 } = {}) {
  const db = env?.PRODUCT_DB;
  if (!db) return [];
  try {
    const { results = [] } = await db.prepare(`SELECT content AS slug, COUNT(*) AS views FROM growth_events
      WHERE event_type = 'seo_article_view' AND traffic_class <> 'QA' AND occurred_at >= datetime('now', '-30 days')
      GROUP BY content ORDER BY views DESC LIMIT 20`).all();
    return results.map((row) => seoArticleCard(String(row.slug || ''))).filter(Boolean).slice(0, limit);
  } catch {
    return [];
  }
}

function productLink(row) {
  return `/product?key=${encodeURIComponent(row.record_key)}&from=media`;
}

const shortDate = (date) => String(date || '').slice(5).replace('-', '/');

// 2026-11-08 大隆さん（office hours → B「通知で戻ってくる」）: 登録なしで、LINE の送信だけで見張りを始める（/line/watch）。
// 記録の無い商品（record_key 無し）には出さない。クローラにたどらせない（nofollow・robots.txt）。
// 2026-11-09 大隆さん「進めて」（競合ウォッチ 3「ブラックフライデー前に価格根拠を強化」）:
// 下がり幅（最高値から）が大きくても、記録の中で一番安いとは限らない。同じ 14 日間の記録の最安と比べた事実を 1 行で出す。
// 「買い時」「底値」とは書かない。記録が無い（min_price 0）ときは出さない。
export function dropLowNote(row) {
  const min = Number(row?.min_price) || 0;
  const now = Number(row?.latest_price) || 0;
  if (!(min > 0) || !(now > 0)) return '';
  if (now <= min) return 'この14日間の記録で一番安い価格';
  return `この14日間の記録の最安は ${yen(min)}（今より ${yen(now - min)} 安い日がありました）`;
}

function lineWatchButton(row) {
  if (!row?.record_key) return '';
  return `<a class="media-drop-line" href="/line/watch?key=${encodeURIComponent(row.record_key)}&amp;from=drops" rel="nofollow">もっと下がったらLINEで知らせる</a>`;
}

function dropCard(row, index) {
  const rank = String(index + 1).padStart(2, '0');
  const image = row.image_url
    ? `<img src="${esc(row.image_url)}" alt="" loading="${index < 2 ? 'eager' : 'lazy'}" decoding="async" referrerpolicy="no-referrer" width="300" height="300">`
    : `<span class="media-drop-noimage" aria-hidden="true">${esc(String(row.product_name || '').slice(0, 1))}</span>`;
  const history = sparkline(row.history);
  const genre = row.segment?.label ? `<span class="media-drop-genre">${esc(row.segment.label)}</span>` : '';
  return `<li class="media-drop"${row.focus ? ` data-focus="${row.focus}"` : ''}${row.warm ? ` data-warm="${row.warm}"` : ''}><a href="${productLink(row)}">
<span class="media-drop-figure">${image}<span class="media-drop-rate"><b>-${row.drop_rate}</b>%</span><span class="media-drop-rank" aria-hidden="true">${rank}</span></span>
<span class="media-drop-body">${genre}<strong>${esc(row.product_name)}</strong>
<span class="media-drop-prices"><s>${yen(row.max_price)}</s><span aria-hidden="true">→</span><b>${yen(row.latest_price)}</b></span>
${dropLowNote(row) ? `<span class="media-drop-low">${esc(dropLowNote(row))}</span>` : ''}
${history ? `<span class="media-drop-history"><span class="media-drop-history-label">価格の推移</span>${history}<span class="media-spark-axis"><span>${esc(shortDate(row.history[0].date))}</span><span>${esc(shortDate(row.history[row.history.length - 1].date))}</span></span></span>` : ''}
<span class="media-drop-meta">${esc(MALL_LABEL[row.marketplace] || row.marketplace)}・${row.days}日分の記録</span>
<span class="media-drop-cta">今の価格と履歴を見る</span></span>
</a>${lineWatchButton(row)}</li>`;
}

function shelfTile(item, index) {
  const change = priceChange(item.history);
  const latest = item.history?.length ? item.history[item.history.length - 1].price : item.listed_price;
  const badge = !change ? '<span class="media-tile-badge media-tile-badge-new">記録1日目</span>'
    : change.diff < 0 ? `<span class="media-tile-badge media-tile-badge-down">${yen(-change.diff).replace('¥', '-¥')}</span>`
      : change.diff > 0 ? `<span class="media-tile-badge media-tile-badge-up">${yen(change.diff).replace('¥', '+¥')}</span>`
        : '<span class="media-tile-badge">変わらず</span>';
  const history = sparkline(item.history);
  return `<li class="media-tile"><a href="${productLink(item)}">
<span class="media-tile-figure"><img src="${esc(item.image_url)}" alt="" loading="${index < 2 ? 'eager' : 'lazy'}" decoding="async" referrerpolicy="no-referrer" width="300" height="300"><span class="media-tile-rank">${item.rank}位</span>${badge}</span>
<strong>${esc(item.product_name)}</strong>
${latest > 0 ? `<span class="media-tile-price">${yen(latest)}</span>` : ''}
${history ? `<span class="media-tile-history">${history}<span class="media-spark-axis"><span>${esc(shortDate(item.history[0].date))}</span><span>${esc(shortDate(item.history[item.history.length - 1].date))}</span></span></span>` : '<span class="media-tile-history media-tile-history-empty">価格の記録はこれから</span>'}
</a></li>`;
}

function shelvesSection(shelves) {
  if (!Array.isArray(shelves) || !shelves.length) return '';
  return `<section class="media-section" id="ranking">${sectionHead('RANKING × PRICE', 'ジャンル別・いま売れている商品と価格の動き', '楽天市場の公式ランキング上位の商品に、ホシルが記録した価格の推移を付けています。バッジは記録の最初の日と比べた値動きです。')}
<nav class="media-shelf-nav" aria-label="ジャンル">${shelves.map((shelf) => `<a href="#shelf-${esc(shelf.id)}">${esc(shelf.label)}</a>`).join('')}</nav>
${shelves.map((shelf) => `<section class="media-shelf" id="shelf-${esc(shelf.id)}"><h3>${esc(shelf.label)}</h3><ol class="media-tiles">${shelf.items.map(shelfTile).join('')}</ol></section>`).join('')}
</section>`;
}

function articleList(cards) {
  return `<ol class="media-articles">${cards.map((card, index) => `<li><a href="${esc(card.path)}"><span class="media-article-no" aria-hidden="true">${String(index + 1).padStart(2, '0')}</span><span class="media-article-text"><strong>${esc(card.title)}</strong><span>${esc(card.description)}</span></span><span class="media-article-arrow" aria-hidden="true">→</span></a></li>`).join('')}</ol>`;
}

function sectionHead(kicker, title, description) {
  return `<header class="media-section-head"><p class="media-kicker">${esc(kicker)}</p><h2>${esc(title)}</h2>${description ? `<p>${esc(description)}</p>` : ''}</header>`;
}

function issueLabel(now) {
  return jstDate(now).replaceAll('-', '.');
}

function recordDays(now) {
  return Math.max(1, Math.round((Date.parse(`${jstDate(now)}T00:00:00Z`) - Date.parse(`${PRICE_RECORD_STARTED}T00:00:00Z`)) / 86400000) + 1);
}

function shell({ title, description, canonical, robots, articleId, intent, body, structured }) {
  return `<!doctype html>
<html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} | HOSHILU</title><meta name="description" content="${esc(description)}"><meta name="robots" content="${robots}">
<link rel="canonical" href="${canonical}"><meta property="og:type" content="website"><meta property="og:site_name" content="HOSHILU"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}"><meta property="og:url" content="${canonical}"><meta property="og:image" content="${ORIGIN}/og-hoshilu.png">
<link rel="stylesheet" href="/seo-article.css"><link rel="stylesheet" href="/owned-media.css?v=${MEDIA_TEMPLATE_VERSION}"><script type="application/ld+json">${JSON.stringify(structured).replace(/</g, '\\u003c')}</script></head>
<body class="media-page" data-seo-article-id="${articleId}" data-seo-intent="${intent}" data-seo-cluster="owned-media" data-seo-article-type="hub" data-seo-content-kind="hub"><header class="seo-header"><a href="/" aria-label="HOSHILUホーム">HOSHILU <small>ホシル</small></a><a class="media-header-link" href="/media">${MEDIA_NAME}</a></header>
<main class="seo-shell">${body}</main>
<footer><a href="/media">${MEDIA_NAME}</a><a href="/ja/guides">買い物ガイド一覧</a><a href="/privacy">プライバシー</a><a href="/terms">利用上の注意</a></footer>
<script type="module" src="/seo-article-analytics.mjs"></script></body></html>`;
}

const SEARCH_CTA = `<aside class="mid-cta" id="media-search"><h2>名前が分からなくても、ホシルでまとめて探せます</h2><p>用途・見た目・使う人・予算を文章で入れると、楽天市場・Yahoo!ショッピングなどからまとめて探します。</p><form action="/" method="get" data-seo-search-form><label for="media-search-input">探したい商品の条件</label><textarea id="media-search-input" name="q" required maxlength="200" placeholder="例：洗いやすい、500mlくらいの保冷できる水筒"></textarea><button type="submit">この条件でまとめて探す</button></form></aside>`;
const AD_NOTE = '<p class="media-note">商品ページ・購入先へのリンクには広告（アフィリエイト）を含みます。掲載する商品と並び順は、ホシルの価格記録だけで決めています。</p>';

export function renderMediaTop({ drops = null, popular = [], shelves = [], now = new Date() } = {}) {
  const canonical = `${ORIGIN}/media`;
  const today = jstDate(now);
  const dropCount = Array.isArray(drops) ? drops.length : 0;
  const dropsPreview = Array.isArray(drops) && drops.length
    ? `<ol class="media-drops">${drops.slice(0, 12).map(dropCard).join('')}</ol><p class="media-more"><a href="/media/price-drops">値下がりした商品をすべて見る（${drops.length}件）<span aria-hidden="true">→</span></a></p>`
    : `<p class="media-empty">${drops === null ? '価格の記録を読み込めませんでした。時間をおいて開き直してください。' : '今週は、条件に合う大きな値下がりはありませんでした。'}</p>`;
  const sections = MEDIA_SECTIONS.map((section) => {
    const cards = section.slugs.map(seoArticleCard).filter(Boolean);
    return `<section class="media-section" id="${section.id}">${sectionHead(section.kicker, section.title, section.description)}${articleList(cards)}</section>`;
  }).join('');
  const body = `<nav class="breadcrumbs" aria-label="Breadcrumb"><a href="/">HOSHILU</a><span aria-hidden="true">›</span><span>${MEDIA_NAME}</span></nav>
<article><header class="media-hero"><p class="media-issue"><span>HOSHILU NOTES</span><time datetime="${today}">${issueLabel(now)} 号</time></p><h1>ホシルの<br>買い物ノート</h1><p class="media-lead">ホシルが毎日記録している楽天市場・Yahoo!ショッピングの価格から、値下がりした商品をお知らせします。名前が分からない物の探し方、セールの見分け方も。</p>
<dl class="media-stats"><div><dt>値下がり</dt><dd>${dropCount}<small>件</small></dd></div><div><dt>価格の記録</dt><dd>${recordDays(now)}<small>日分</small></dd></div><div><dt>更新</dt><dd>毎日</dd></div></dl></header>
<nav class="media-toc" aria-label="この号の内容"><a href="#drops">今週の値下がり</a>${shelves.length ? '<a href="#ranking">売れている商品と価格</a>' : ''}${popular.length ? '<a href="#popular">よく読まれている記事</a>' : ''}${MEDIA_SECTIONS.map((s) => `<a href="#${s.id}">${esc(s.title)}</a>`).join('')}</nav>
<section class="media-section" id="drops">${sectionHead('PRICE DROPS', '今週の値下がり', 'ホシルの価格記録で、記録上の最高値から10%以上下がった商品です（モール公式ランキングに出た商品から選んでいます）。')}${dropsPreview}</section>
${shelvesSection(shelves)}
${SEARCH_CTA}
${popular.length ? `<section class="media-section" id="popular">${sectionHead('MOST READ', 'よく読まれている記事', '直近30日によく読まれた記事です。')}${articleList(popular)}</section>` : ''}
${genreNav()}
${sceneNav()}
${sections}
<p class="bottom-cta"><a href="/ja/guides">買い物ガイドをすべて見る</a></p>
${AD_NOTE}</article>`;
  return shell({
    title: `${MEDIA_NAME}｜値下がりした商品と、買う前の探し方`,
    description: 'ホシルが毎日記録している楽天市場・Yahoo!ショッピングの価格から、値下がりした商品をお知らせ。名前が分からない物の探し方、セールの見分け方、モールの比べ方もまとめています。',
    canonical, robots: 'index,follow,max-image-preview:large,max-snippet:-1',
    articleId: 'media-top', intent: 'owned_media_top', body,
    structured: { '@context': 'https://schema.org', '@graph': [
      { '@type': 'CollectionPage', name: MEDIA_NAME, url: canonical, dateModified: today, inLanguage: 'ja',
        publisher: { '@type': 'Organization', name: 'HOSHILU', url: ORIGIN } },
      { '@type': 'BreadcrumbList', itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'HOSHILU', item: `${ORIGIN}/` },
        { '@type': 'ListItem', position: 2, name: MEDIA_NAME, item: canonical }] }
    ] }
  });
}

export function renderPriceDrops({ drops = null, shelves = [], now = new Date() } = {}) {
  const canonical = `${ORIGIN}/media/price-drops`;
  const today = jstDate(now);
  const list = Array.isArray(drops) ? drops : [];
  // 載せる商品が少ない日は検索結果に出さない（中身の薄いページを索引させない）。
  const robots = list.length >= 3 ? 'index,follow,max-image-preview:large,max-snippet:-1' : 'noindex,follow';
  const content = list.length
    ? `<ol class="media-drops media-drops-full">${list.map(dropCard).join('')}</ol>`
    : `<p class="media-empty">${drops === null ? '価格の記録を読み込めませんでした。時間をおいて開き直してください。' : '今週は、条件に合う大きな値下がりはありませんでした。'}</p>`;
  const body = `<nav class="breadcrumbs" aria-label="Breadcrumb"><a href="/">HOSHILU</a><span aria-hidden="true">›</span><a href="/media">${MEDIA_NAME}</a><span aria-hidden="true">›</span><span>値下がりした商品</span></nav>
<article><header class="media-hero media-hero-compact"><p class="media-issue"><span>PRICE DROPS</span><time datetime="${today}">${issueLabel(now)} 号</time></p><h1>今週値下がりした商品</h1><p class="media-lead">ホシルが楽天市場・Yahoo!ショッピングで毎日確認している価格の記録から、記録上の最高値より下がった商品を、下がった割合の大きい順に並べています。</p><p class="media-updated">毎日自動で更新しています。</p></header>
<section class="media-rules"><h2>このページの決まり</h2><p>${DROP_RULE_TEXT}です。価格はホシルが確認した時点の商品価格（送料は含みません）で、ホシルでの価格記録は${PRICE_RECORD_STARTED}から始まっています。今の価格と在庫は、各商品を開くとその場でモールに確認して表示します。これから上がるか下がるかの予想はしていません。</p></section>
<section class="media-section">${sectionHead('THIS WEEK', list.length ? `${list.length}件` : '今週の値下がり', '')}${content}</section>
${shelvesSection(shelves)}
${SEARCH_CTA}
${genreNav()}
${sceneNav()}
${AD_NOTE}</article>`;
  return shell({
    title: '今週値下がりした商品（ホシルの価格記録より）',
    description: 'ホシルが毎日記録している楽天市場・Yahoo!ショッピングの価格から、記録上の最高値より10%以上下がった商品を毎日自動でまとめています。',
    canonical, robots, articleId: 'media-price-drops', intent: 'owned_media_price_drops', body,
    structured: { '@context': 'https://schema.org', '@graph': [
      { '@type': 'ItemList', name: '今週値下がりした商品', url: canonical, numberOfItems: list.length,
        itemListElement: list.map((row, index) => ({ '@type': 'ListItem', position: index + 1, name: row.product_name, url: `${ORIGIN}${productLink(row)}` })) },
      { '@type': 'BreadcrumbList', itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'HOSHILU', item: `${ORIGIN}/` },
        { '@type': 'ListItem', position: 2, name: MEDIA_NAME, item: `${ORIGIN}/media` },
        { '@type': 'ListItem', position: 3, name: '値下がりした商品', item: canonical }] }
    ] }
  });
}

// ジャンル別ページへの入口（ページどうしをつなぐ）。current は今いるジャンル。
function genreNav(current = '') {
  return `<section class="media-section" id="genres">${sectionHead('BY GENRE', 'ジャンル別の値下がりと価格の動き', '楽天市場の公式ランキングのジャンルごとに、上位商品の価格の記録をまとめています。')}
<nav class="media-shelf-nav" aria-label="ジャンル別のページ">${MEDIA_GENRES.map((genre) => (genre.id === current
    ? `<span aria-current="page">${esc(genre.label)}</span>`
    : `<a href="${genrePath(genre)}">${esc(genre.label)}</a>`)).join('')}</nav></section>`;
}

// ジャンルページを索引させるか（価格を記録できた商品が minIndexed 以上）。ページの robots とジャンルのサイトマップは
// この 1 つの判定だけを使う（noindex のページをサイトマップに載せない。2026-10-26 Codex の SEO 監査）。
export function genreRecordedCount({ genre, items = [], drops = null } = {}) {
  const genreDrops = Array.isArray(drops) ? drops.filter((row) => row.category_id === genre?.id) : [];
  const changes = items.map((item) => priceChange(item.history)).filter(Boolean);
  return changes.length + genreDrops.filter((row) => !items.some((item) => item.record_key === row.record_key)).length;
}
export const genreIndexable = (input) => genreRecordedCount(input) >= GENRE_RULES.minIndexed;

// 2026-10-26 大隆さん「全部やって」（参考: 一覧の時点で数字が見える説明文）: 検索結果に出る説明文に、その日の数字を入れる。
// 最大の下がり幅は、値下がり欄の下がり幅と、ランキング商品の記録の最初の日からの下がり幅のうち大きい方（記録だけで決める）。
export function maxDropPercent({ items = [], drops = [] } = {}) {
  const rates = [...drops.map((row) => Number(row.drop_rate) || 0), ...items.map((item) => {
    const points = (item.history || []).filter((point) => point.price > 0);
    if (points.length < 2) return 0;
    const first = points[0].price;
    const last = points[points.length - 1].price;
    return first > last ? Math.round((1 - last / first) * 100) : 0;
  })];
  return Math.max(0, ...rates);
}
function genreDescription({ genre, items, genreDrops, droppedCount, now }) {
  const head = `楽天市場の${genre.label}ランキング上位${items.length ? `${items.length}商品` : ''}の価格を、ホシルが毎日記録。`;
  const max = maxDropPercent({ items, drops: genreDrops });
  const numbers = droppedCount ? `${shortDate(jstDate(now))}時点で${droppedCount}商品が値下がり（最大-${max}%）。` : `${shortDate(jstDate(now))}時点で大きな値下がりはありません。`;
  return `${head}${numbers}ここ2週間の価格の推移を毎日更新しています。`;
}

export function renderGenrePage({ genre, items = [], drops = null, now = new Date() } = {}) {
  const canonical = `${ORIGIN}${genrePath(genre)}`;
  const today = jstDate(now);
  const genreDrops = Array.isArray(drops) ? drops.filter((row) => row.category_id === genre.id) : [];
  const changes = items.map((item) => priceChange(item.history)).filter(Boolean);
  const down = changes.filter((change) => change.diff < 0).length;
  const up = changes.filter((change) => change.diff > 0).length;
  // 値下がり欄とランキングの両方に出る商品は 1 つと数える
  const droppedKeys = new Set([...genreDrops.map((row) => row.record_key),
    ...items.filter((item) => (priceChange(item.history)?.diff || 0) < 0).map((item) => item.record_key)]);
  const robots = genreIndexable({ genre, items, drops }) ? 'index,follow,max-image-preview:large,max-snippet:-1' : 'noindex,follow';
  const summary = changes.length
    ? `ランキング上位${items.length}商品のうち、価格を2日以上記録できた${changes.length}商品では、記録の最初の日と比べて${down}商品が値下がり、${up}商品が値上がり、${changes.length - down - up}商品が変わらずでした（${shortDate(today)}時点）。`
    : `ランキング上位の商品の価格は、記録を始めたところです。`;
  const ranking = items.length
    ? `<ol class="media-tiles">${items.map(shelfTile).join('')}</ol>`
    : `<p class="media-empty">${esc(genre.label)}の公式ランキングの保存が古いため、今日は表示していません。</p>`;
  const body = `<nav class="breadcrumbs" aria-label="Breadcrumb"><a href="/">HOSHILU</a><span aria-hidden="true">›</span><a href="/media">${MEDIA_NAME}</a><span aria-hidden="true">›</span><span>${esc(genre.label)}</span></nav>
<article><header class="media-hero media-hero-compact"><p class="media-issue"><span>GENRE × PRICE</span><time datetime="${today}">${issueLabel(now)} 号</time></p><h1>${esc(genre.label)}の値下がりと価格の動き</h1><p class="media-lead">楽天市場の${esc(genre.label)}ランキング上位の商品について、ホシルが毎日確認している価格の記録をまとめています。${esc(summary)}</p>
<dl class="media-stats"><div><dt>値下がり</dt><dd>${droppedKeys.size}<small>件</small></dd></div><div><dt>掲載</dt><dd>${items.length}<small>商品</small></dd></div><div><dt>更新</dt><dd>毎日</dd></div></dl></header>
${genreDrops.length ? `<section class="media-section" id="drops">${sectionHead('PRICE DROPS', `${genre.label}で値下がりした商品`, 'ホシルの価格記録で、記録上の最高値から10%以上下がった商品です。')}<ol class="media-drops">${genreDrops.map(dropCard).join('')}</ol></section>` : ''}
<section class="media-section" id="ranking">${sectionHead('RANKING × PRICE', `${genre.label}・ランキング上位の価格の推移`, `${items[0]?.ranked_on ? `${shortDate(items[0].ranked_on)}時点の楽天市場の公式ランキングです。` : ''}バッジは、ホシルが記録した最初の日と比べた値動きです。商品を開くと、今の価格と在庫をその場でモールに確認して表示します。`)}${ranking}</section>
<section class="media-rules"><h2>このページの決まり</h2><p>載せている商品は楽天市場の公式ランキング（${GENRE_RULES.freshDays}日以内の保存）の上位だけで、並びはランキングの順位のままです。価格はホシルが確認した時点の商品価格（送料は含みません）で、ホシルでの価格記録は${PRICE_RECORD_STARTED}から始まっています。値下がりの条件は「${DROP_RULE_TEXT}」です。これから上がるか下がるかの予想はしていません。</p></section>
${SEARCH_CTA}
${genreNav(genre.id)}
${sceneNav()}
<p class="media-more"><a href="/media/price-drops">すべてのジャンルの値下がりを見る<span aria-hidden="true">→</span></a></p>
${AD_NOTE}</article>`;
  return shell({
    title: `${genre.label}の値下がり・価格の動き｜楽天ランキング上位を毎日記録`,
    description: genreDescription({ genre, items, genreDrops, droppedCount: droppedKeys.size, now }),
    canonical, robots, articleId: `media-genre-${genre.slug}`.slice(0, 64), intent: 'owned_media_genre', body,
    structured: { '@context': 'https://schema.org', '@graph': [
      { '@type': 'ItemList', name: `${genre.label}の値下がりと価格の動き`, url: canonical, numberOfItems: items.length,
        itemListElement: items.map((item, index) => ({ '@type': 'ListItem', position: index + 1, name: item.product_name, url: `${ORIGIN}${productLink(item)}` })) },
      { '@type': 'BreadcrumbList', itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'HOSHILU', item: `${ORIGIN}/` },
        { '@type': 'ListItem', position: 2, name: MEDIA_NAME, item: `${ORIGIN}/media` },
        { '@type': 'ListItem', position: 3, name: genre.label, item: canonical }] }
    ] }
  });
}

// 2026-10-26 大隆さん「全部やって」（参考: 補助金サイトの「業種から探す」入口）: 使う人・場面から探す入口（/media/scene/<slug>）。
// 22 ジャンルの公式ランキング上位（7 日以内）から、商品名にその場面の言葉がある商品だけを集め、価格の記録の折れ線を付ける。
// 選び方は商品名の言葉だけ（ページに明記）。利用者の検索は使わない。記録の付いた商品が少ない日は索引させない。
export const MEDIA_SCENES = Object.freeze([
  { slug: 'hitorigurashi', label: '一人暮らし', words: '一人暮らし・コンパクト・省スペース', pattern: /一人暮らし|ひとり暮らし|1人暮らし|一人用|1人用|コンパクト|省スペース|ミニサイズ/u },
  { slug: 'kids', label: '子ども・ベビー', words: 'キッズ・子供・ベビー・小学生', pattern: /キッズ|子供|子ども|こども|ベビー|赤ちゃん|小学生|幼児|ジュニア/u },
  { slug: 'gift', label: 'プレゼント・ギフト', words: 'ギフト・プレゼント・お祝い・ラッピング', pattern: /ギフト|プレゼント|贈り物|贈答|お祝い|ラッピング|誕生日|母の日|父の日|クリスマス/u },
  { slug: 'commute', label: '通勤・通学・仕事', words: '通勤・通学・オフィス・ビジネス', pattern: /通勤|通学|オフィス|ビジネス|仕事用|スクール/u },
  { slug: 'travel', label: '旅行・持ち運び', words: '旅行・トラベル・機内・持ち運び・ポータブル', pattern: /旅行|トラベル|機内|持ち運び|携帯用|ポータブル|アウトドア/u },
  { slug: 'korean', label: '韓国系', words: '韓国・オルチャン', pattern: /韓国|オルチャン/u },
  { slug: 'big-size', label: '大きいサイズ・ゆったり', words: '大きいサイズ・ゆったり・オーバーサイズ', pattern: /大きいサイズ|ゆったり|オーバーサイズ|ビッグシルエット/u },
  // 2026-12-17 大隆さん「売上上げて」: 単価の高い家電を、今の季節の言葉で探す人へ（家電の公式ランキング #892）。
  // genres: そのジャンルの商品だけから選ぶ（服の「電熱ベスト ヒーター」などを混ぜない）。
  { slug: 'winter-warm', label: '冬の寒さ・乾燥対策', words: '加湿器・ヒーター・空気清浄機・電気毛布', pattern: /加湿器|加湿機|ヒーター|ストーブ|空気清浄機|空気清浄器|電気毛布|ホットカーペット|こたつ|ホットマット/u,
    genres: Object.freeze(['living_appliance', 'humidifier', 'air_purifier', 'ceramic_heater', 'interior', 'daily_goods']) },
  { slug: 'home-beauty', label: 'おうち美容', words: 'ドライヤー・ヘアアイロン・美顔器', pattern: /ドライヤー|ヘアアイロン|カールアイロン|ストレートアイロン|美顔器|脱毛器|フェイスケア|頭皮|スカルプ|ヘアブラシ/u,
    genres: Object.freeze(['hair_dryer_iron', 'beauty_health_appliance']) }
].map((scene) => Object.freeze(scene)));
export const MEDIA_SCENE_PATHS = Object.freeze(MEDIA_SCENES.map((scene) => `/media/scene/${scene.slug}`));
export const SCENE_RULES = Object.freeze({ items: 40, minIndexed: 6 });
const scenePath = (scene) => `/media/scene/${scene.slug}`;

// 22 ジャンルの公式ランキング（7 日以内）に価格履歴を付けて返す。ジャンルのサイトマップと場面のページで使う。
export async function loadAllGenreRankings(env, { now = new Date() } = {}) {
  const rankings = await Promise.all(MEDIA_GENRES.map(async (genre) => ({
    id: genre.id, label: genre.label, items: await loadGenreRanking(env, genre, { now, required: true }) })));
  if (rankings.some((shelf) => shelf.items === null)) return null;
  // 価格履歴は 1 回 90 商品まで（loadPriceHistories）。1 ジャンル最大 20 商品なので 4 ジャンルずつ読む（D1 の読取回数を抑える）。
  const shelves = [];
  for (let start = 0; start < rankings.length; start += 4) {
    const batch = await withShelfHistories(env, rankings.slice(start, start + 4), { now, required: true });
    if (batch === null) return null;
    shelves.push(...batch);
  }
  return shelves;
}

// 場面に合う商品（商品名の言葉で選ぶ）。同じ商品は 1 回。下がり幅の大きい順、記録の無い物は後ろ。
export function sceneItems(scene, shelves = [], { limit = SCENE_RULES.items } = {}) {
  const seen = new Set();
  const picked = [];
  for (const shelf of shelves) {
    if (scene.genres && !scene.genres.includes(shelf.id)) continue;
    for (const item of shelf.items || []) {
      if (seen.has(item.record_key) || !scene.pattern.test(item.product_name)) continue;
      seen.add(item.record_key);
      picked.push({ ...item, genre_label: shelf.label });
    }
  }
  const ratio = (item) => {
    const change = priceChange(item.history);
    const first = (item.history || []).find((point) => point.price > 0)?.price;
    return change && first ? change.diff / first : 1;
  };
  return picked.sort((a, b) => ratio(a) - ratio(b) || a.rank - b.rank).slice(0, limit);
}
export const sceneIndexable = (items = []) => items.filter((item) => priceChange(item.history)).length >= SCENE_RULES.minIndexed;

function sceneNav(current = '') {
  return `<section class="media-section" id="scenes">${sectionHead('BY SCENE', '使う人・場面から探す', '一人暮らし、子ども、プレゼントなど、使う人や場面の言葉から、売れている商品と価格の動きを探せます。')}
<nav class="media-shelf-nav" aria-label="使う人・場面のページ">${MEDIA_SCENES.map((scene) => (scene.slug === current
    ? `<span aria-current="page">${esc(scene.label)}</span>`
    : `<a href="${scenePath(scene)}">${esc(scene.label)}</a>`)).join('')}</nav></section>`;
}

export function renderScenePage({ scene, items = [], now = new Date() } = {}) {
  const canonical = `${ORIGIN}${scenePath(scene)}`;
  const today = jstDate(now);
  const changes = items.map((item) => priceChange(item.history)).filter(Boolean);
  const down = changes.filter((change) => change.diff < 0).length;
  const max = maxDropPercent({ items });
  const robots = sceneIndexable(items) ? 'index,follow,max-image-preview:large,max-snippet:-1' : 'noindex,follow';
  const genres = [...new Set(items.map((item) => item.genre_label))];
  const summary = items.length
    ? `楽天市場の公式ランキング上位から、商品名に「${scene.words}」などの言葉がある${items.length}商品を集めました（${genres.slice(0, 4).join('・')}${genres.length > 4 ? 'など' : ''}）。${changes.length ? `価格を2日以上記録できた${changes.length}商品のうち、${down}商品が記録の最初の日より値下がりしています（${shortDate(today)}時点）。` : ''}`
    : `今日は、公式ランキング上位に「${scene.words}」の言葉がある商品がありませんでした。`;
  const list = items.length ? `<ol class="media-tiles">${items.map(shelfTile).join('')}</ol>` : '';
  const body = `<nav class="breadcrumbs" aria-label="Breadcrumb"><a href="/">HOSHILU</a><span aria-hidden="true">›</span><a href="/media">${MEDIA_NAME}</a><span aria-hidden="true">›</span><span>${esc(scene.label)}</span></nav>
<article><header class="media-hero media-hero-compact"><p class="media-issue"><span>SCENE × PRICE</span><time datetime="${today}">${issueLabel(now)} 号</time></p><h1>${esc(scene.label)}向けの売れ筋と価格の動き</h1><p class="media-lead">${esc(summary)}</p>
<dl class="media-stats"><div><dt>値下がり</dt><dd>${down}<small>件</small></dd></div><div><dt>掲載</dt><dd>${items.length}<small>商品</small></dd></div><div><dt>更新</dt><dd>毎日</dd></div></dl></header>
${list ? `<section class="media-section" id="ranking">${sectionHead('RANKING × PRICE', `${scene.label}向けの商品と価格の推移`, '下がり幅の大きい順に並べています。バッジは、ホシルが記録した最初の日と比べた値動きです。商品を開くと、今の価格と在庫をその場でモールに確認して表示します。')}${list}</section>` : `<p class="media-empty">${esc(summary)}</p>`}
<section class="media-rules"><h2>このページの決まり</h2><p>載せている商品は、楽天市場の公式ランキング（${GENRE_RULES.freshDays}日以内の保存、${MEDIA_GENRES.length}ジャンル）の上位のうち、商品名に「${esc(scene.words)}」などの言葉がある物だけです。商品名の言葉だけで選んでいるので、場面に合うかは商品ページで確かめてください。価格はホシルが確認した時点の商品価格（送料は含みません）で、価格記録は${PRICE_RECORD_STARTED}から始まっています。これから上がるか下がるかの予想はしていません。</p></section>
${SEARCH_CTA}
${sceneNav(scene.slug)}
${genreNav()}
${AD_NOTE}</article>`;
  return shell({
    title: `${scene.label}向けの売れ筋と値下がり｜楽天ランキングの価格を毎日記録`,
    description: `楽天市場の公式ランキング上位から、${scene.label}向けの商品${items.length}点を毎日まとめています。${down ? `${shortDate(today)}時点で${down}商品が値下がり（最大-${max}%）。` : ''}価格の推移はホシルの記録です。`,
    canonical, robots, articleId: `media-scene-${scene.slug}`.slice(0, 64), intent: 'owned_media_scene', body,
    structured: { '@context': 'https://schema.org', '@graph': [
      { '@type': 'ItemList', name: `${scene.label}向けの売れ筋と価格の動き`, url: canonical, numberOfItems: items.length,
        itemListElement: items.map((item, index) => ({ '@type': 'ListItem', position: index + 1, name: item.product_name, url: `${ORIGIN}${productLink(item)}` })) },
      { '@type': 'BreadcrumbList', itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'HOSHILU', item: `${ORIGIN}/` },
        { '@type': 'ListItem', position: 2, name: MEDIA_NAME, item: `${ORIGIN}/media` },
        { '@type': 'ListItem', position: 3, name: scene.label, item: canonical }] }
    ] }
  });
}

// 2026-10-19 大隆さん OK（入口の改善案 2）: トップの検索窓のすぐ下に「今日の値下がり」を 3 つ出す。
// 値下がりページ（/media/price-drops）と同じ記録・同じ並び（data-focus の 1〜3）。商品名・記録した価格・下がり幅・画像だけを返す。
// 検索文や利用者の情報は使わない。30 分キャッシュ（値下がりページと同じ）。
export const TOP_DROPS_PATH = '/api/media/top-drops';
// 2026-10-31 大隆さん OK（改善 1）: 来た人の 9 割が検索せずに帰っていた（7 日で着地 55・検索 7・値下がりの押下 0）。
// トップの値下がりを 3 → 6 に増やし、スマホでは横に流す棚にした。
export const TOP_DROPS_LIMIT = 6;
export function topDropItems(drops, limit = TOP_DROPS_LIMIT) {
  if (!Array.isArray(drops)) return [];
  return drops.filter((row) => row.focus && row.image_url && /^https:\/\//u.test(String(row.image_url)))
    .sort((a, b) => a.focus - b.focus).slice(0, limit)
    .map((row) => ({
      name: String(row.product_name || '').slice(0, 60),
      genre: String(row.segment?.label || ''),
      image_url: String(row.image_url),
      drop_rate: Number(row.drop_rate) || 0,
      max_price: Number(row.max_price) || 0,
      latest_price: Number(row.latest_price) || 0,
      mall: MALL_LABEL[row.marketplace] || '',
      href: `/product?key=${encodeURIComponent(row.record_key)}&from=top`
    }));
}
export async function handleTopDropsApi(request, env, { now = new Date(), cache = globalThis.caches?.default ?? null } = {}) {
  if (request.method !== 'GET') return null;
  const url = new URL(request.url);
  if (url.pathname !== TOP_DROPS_PATH) return null;
  const cacheKey = new Request(`${ORIGIN}${TOP_DROPS_PATH}?media-cache=${jstDate(now)}&v=${MEDIA_TEMPLATE_VERSION}`);
  if (cache) {
    try { const hit = await cache.match(cacheKey); if (hit) return hit; } catch {}
  }
  const drops = await withImagesAndHistory(env, await loadPriceDrops(env, { now }), { now });
  // 2026-10-20 季節の一言（season-calendar.mjs。期間外は空）
  const body = { ok: drops !== null, date: jstDate(now), season: seasonFor(now)?.top_line || '', items: topDropItems(drops), note: 'ホシルの記録で、14日間の最高値から下がった幅です。価格は変わります。' };
  const response = new Response(JSON.stringify(body), {
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': `public, max-age=${CACHE_SECONDS}`, 'x-content-type-options': 'nosniff' }
  });
  if (cache && drops !== null) {
    try { await cache.put(cacheKey, response.clone()); } catch {}
  }
  return response;
}

// 2026-11-11 キャッシュが切れた直後にジャンル・場面のページを続けて取ると 29 本中 15 本が 503（D1 の読取失敗）。
// ページごとに同じ重い読み込み（14 日分の値下がり集計・22 ジャンルのランキング）を繰り返していたので、
// 読み込んだ結果を 30 分だけ共有し（ページの保存と同じ長さ）、失敗したら 1 回だけ読み直す。
// それでも読めない時は、前に作れたページ（最大 2 日）を出す（検索エンジンにエラーを見せない）。無ければ従来どおり 503。
const DATA_CACHE_PREFIX = `${ORIGIN}/__media-data/`;
const LAST_GOOD_SECONDS = 2 * 24 * 60 * 60;
const MEDIA_RETRY_MS = 250;
function logMediaReadFailure(what, error) {
  // 原因の切り分け用。D1 のエラー文だけを残す（利用者の検索や商品の中身は出さない）。
  try { console.warn(JSON.stringify({ event: 'owned_media_read_failed', what, message: String(error?.message || error).slice(0, 200) })); } catch {}
}
export async function sharedMediaData(cache, name, now, loader, { retryMs = MEDIA_RETRY_MS } = {}) {
  const key = new Request(`${DATA_CACHE_PREFIX}${name}?d=${jstDate(now)}&v=${MEDIA_TEMPLATE_VERSION}`);
  if (cache) {
    try { const hit = await cache.match(key); if (hit) return await hit.json(); } catch {}
  }
  let value = await loader();
  if (value === null) {
    if (retryMs > 0) await new Promise((resolve) => setTimeout(resolve, retryMs));
    value = await loader();
  }
  if (cache && value !== null && value !== undefined) {
    try {
      await cache.put(key, new Response(JSON.stringify(value), {
        headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': `public, max-age=${CACHE_SECONDS}` } }));
    } catch {}
  }
  return value;
}
const loadSharedDrops = (env, now, cache) => sharedMediaData(cache, 'drops', now,
  async () => withImagesAndHistory(env, await loadPriceDrops(env, { now }), { now }));
// 2026-12-11: 商品ページの「ほかに値下がりしている商品」も、買い物ノートと同じ共有の結果を使う
export const loadSharedPriceDrops = (env, now = new Date(), cache = globalThis.caches?.default ?? null) => loadSharedDrops(env, now, cache);
const loadSharedGenreRankings = (env, now, cache) => sharedMediaData(cache, 'genre-rankings', now,
  () => loadAllGenreRankings(env, { now }));
const lastGoodKey = (path) => new Request(`${ORIGIN}${path}?media-last-good&v=${MEDIA_TEMPLATE_VERSION}`);
async function unavailableResponse(cache, path) {
  if (cache) {
    try {
      const hit = await cache.match(lastGoodKey(path));
      if (hit) {
        const headers = new Headers(hit.headers);
        headers.set('cache-control', 'no-store');
        headers.set('x-media-stale', '1');
        return new Response(hit.body, { status: 200, headers });
      }
    } catch {}
  }
  return new Response('unavailable', { status: 503, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', 'retry-after': '600' } });
}
async function storeMediaResponse(cache, cacheKey, path, response) {
  if (!cache) return;
  try { await cache.put(cacheKey, response.clone()); } catch {}
  try {
    const headers = new Headers(response.headers);
    headers.set('cache-control', `public, max-age=${LAST_GOOD_SECONDS}`);
    await cache.put(lastGoodKey(path), new Response(await response.clone().text(), { status: 200, headers }));
  } catch {}
}

// GET /sitemap-genres.xml: 今日 index になるジャンルページだけ（判定はページと同じ genreIndexable）。D1 は読むだけ。30 分キャッシュ。
// 静的な /sitemap.xml にはジャンルページを載せない（掲載0件・4件未満の日に noindex と矛盾するため）。
export const GENRE_SITEMAP_PATH = '/sitemap-genres.xml';
export async function loadIndexableGenres(env, { now = new Date(), cache = null } = {}) {
  const drops = await loadSharedDrops(env, now, cache);
  if (drops === null) return null;
  const shelves = await loadSharedGenreRankings(env, now, cache);
  if (shelves === null) return null;
  const genres = MEDIA_GENRES.filter((genre, index) => genreIndexable({ genre, items: shelves[index]?.items || [], drops }));
  // 2026-10-26: 使う人・場面のページも、今日 index になる物だけ同じサイトマップに載せる
  genres.scenes = MEDIA_SCENES.filter((scene) => sceneIndexable(sceneItems(scene, shelves)));
  return genres;
}

export async function renderGenreSitemap(env, { now = new Date(), cache = globalThis.caches?.default ?? null } = {}) {
  const cacheKey = new Request(`${ORIGIN}${GENRE_SITEMAP_PATH}?media-cache=${jstDate(now)}&v=${MEDIA_TEMPLATE_VERSION}`);
  if (cache) {
    try {
      const hit = await cache.match(cacheKey);
      if (hit) return hit;
    } catch {}
  }
  const genres = await loadIndexableGenres(env, { now, cache });
  // 価格の記録を読めなかった時は空のサイトマップを返さない（全ページを外したと受け取られないように）。前に作れた物があればそれを出す。
  if (genres === null) return unavailableResponse(cache, GENRE_SITEMAP_PATH);
  const lastmod = jstDate(now);
  const urls = [...genres.map(genrePath), ...(genres.scenes || []).map(scenePath)]
    .map((path) => `<url><loc>${ORIGIN}${path}</loc><lastmod>${lastmod}</lastmod><changefreq>daily</changefreq></url>`).join('\n');
  const response = new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`, {
    headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': `public, max-age=${CACHE_SECONDS}`, 'x-genre-count': String(genres.length), 'x-scene-count': String((genres.scenes || []).length) }
  });
  await storeMediaResponse(cache, cacheKey, GENRE_SITEMAP_PATH, response);
  return response;
}

// GET /media・/media/price-drops・/media/genre/<slug>・/media/scene/<slug>。D1 を毎回読まないよう 30 分キャッシュする（中身は毎日変わる程度）。
export async function handleOwnedMediaRoutes(request, env, { headers = {}, now = new Date(), cache = globalThis.caches?.default ?? null } = {}) {
  if (!['GET', 'HEAD'].includes(request.method)) return null;
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/u, '') || '/';
  if (path === GENRE_SITEMAP_PATH) {
    const sitemap = await renderGenreSitemap(env, { now, cache });
    return request.method === 'HEAD' ? new Response(null, sitemap) : sitemap;
  }
  const genre = MEDIA_GENRES.find((item) => genrePath(item) === path);
  const scene = MEDIA_SCENES.find((item) => scenePath(item) === path);
  if (!MEDIA_PATHS.includes(path) && !genre && !scene) return null;
  const cacheKey = new Request(`${ORIGIN}${path}?media-cache=${jstDate(now)}&v=${MEDIA_TEMPLATE_VERSION}`);
  if (cache) {
    try {
      const hit = await cache.match(cacheKey);
      if (hit) return request.method === 'HEAD' ? new Response(null, hit) : hit;
    } catch {}
  }
  const unavailable = async () => {
    const fallback = await unavailableResponse(cache, path);
    return request.method === 'HEAD' ? new Response(null, fallback) : fallback;
  };
  if (scene) {
    const shelves = await loadSharedGenreRankings(env, now, cache);
    if (shelves === null) return unavailable();
    const html = renderScenePage({ scene, now, items: sceneItems(scene, shelves) });
    const response = new Response(html, {
      headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': `public, max-age=${CACHE_SECONDS}`, ...headers }
    });
    await storeMediaResponse(cache, cacheKey, path, response);
    return request.method === 'HEAD' ? new Response(null, response) : response;
  }
  const drops = await loadSharedDrops(env, now, cache);
  let html;
  if (genre) {
    const loadShelves = async () => {
      const ranking = await loadGenreRanking(env, genre, { now, required: true });
      return ranking === null ? null : withShelfHistories(env, [{ id: genre.id, label: genre.label, items: ranking }], { now, required: true });
    };
    let shelves = drops === null ? null : await loadShelves();
    if (drops !== null && shelves === null) {
      await new Promise((resolve) => setTimeout(resolve, MEDIA_RETRY_MS));
      shelves = await loadShelves();
    }
    if (drops === null || shelves === null) return unavailable();
    html = renderGenrePage({ genre, drops, now, items: shelves[0]?.items || [] });
  } else html = path === '/media'
    ? renderMediaTop({ drops, popular: await loadPopularArticles(env), now,
      shelves: await withShelfHistories(env, await loadRankingShelves(env, { now, exclude: (drops || []).slice(0, 12).map((row) => row.record_key) }), { now }) })
    : renderPriceDrops({ drops, now,
      shelves: await withShelfHistories(env, await loadRankingShelves(env, { now, exclude: (drops || []).map((row) => row.record_key) }), { now }) });
  const response = new Response(html, {
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': `public, max-age=${CACHE_SECONDS}`, ...headers }
  });
  // 読み込めなかった時（drops === null）はキャッシュしない。
  if (drops !== null) await storeMediaResponse(cache, cacheKey, path, response);
  return request.method === 'HEAD' ? new Response(null, response) : response;
}
