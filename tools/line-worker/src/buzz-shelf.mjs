// HOSHILU BUZZ 棚 (Phase 1 の起点 / 2026-08-19)
//
// 目的: 「検索する場所」に加えて「開けば何か来ているのが分かる場所」への
// 第一歩として、クエリ入力なしで見られる小ジャンル別ランキング棚を返す。
// 指示書v3.0 (claude/hoshilu_buzz_discovery_directive_v3_2026-08-19.md) の
// §6/§9/§26/§29/§36 に従い、順位の根拠はモール公式APIのみに限定する。
//
// 絶対に守ること:
// - 架空のSNS指標・BUZZスコア・「Z世代No.1」等を作らない (§43)。
//   現時点で正規取得できる指標はモール公式ランキングだけなので、
//   棚のラベルもその事実だけを言う (「いま売れてる」=楽天リアルタイム)。
// - 取得できない指標は0点扱いせず、単に使わない (§9 欠損値ルール)。
// - 棚の対象小ジャンルは RAKUTEN_RANKING_CATEGORIES (公式ランキングページで
//   genre_id を照合済みの登録制) のみ。未検証ジャンルを勝手に増やさない。
// - 順位取得は marketplaceRankingResult 経由 (D1の5分キャッシュ内蔵) なので、
//   この棚が増えても楽天APIへの実呼び出しは 5分あたり棚数回に抑えられる。
//
// 派生棚 (追加API呼び出しゼロ):
// - 💰予算別 (§19): 取得済みジャンル棚の商品を価格上限で再集計するだけ。
//   ラベルに「掲載ジャンルの公式ランキング内」と明記し、全モール横断の
//   最安・網羅と誤解させない。
// - 🚀急上昇 (§6/§7): buzz_ranking_snapshots (migration 0057) に蓄積した
//   公式ランキングの過去順位と現在順位の差だけを根拠にする。テーブルが
//   未適用・履歴不足なら棚ごと出さない (架空の急上昇を作らない)。

import { recordPriceObservations } from './price-observations.mjs';
import { MARKETPLACE_RANKING_CAPABILITIES, RAKUTEN_RANKING_CATEGORIES, discoverTopRakutenGenre, fetchRakutenRanking, fetchRakutenReviewRanking, marketplaceRankingResult, readRankingCache, writeRankingCache } from './marketplace-ranking.mjs';

// 2026-09-20 大隆さん指示「ホシルバズ バージョンアップ」: ジャンルを増やし、同時に出すランキングも増やす。
// 主婦層（25〜40代）向けの公式ジャンル棚。順位は楽天公式ランキング API のまま（創作しない）。
// ID は marketplace-ranking.mjs の登録（公式ランキングページで照合済み）を引く。
export const BUZZ_HOME_GENRE_IDS = Object.freeze([
  'kids_baby', 'food', 'sweets', 'daily_goods', 'kitchen', 'interior', 'beauty_cosme', 'skincare',
  'womens_fashion', 'bags', 'pet', 'toys', 'beauty_health_appliance', 'supplement'
]);
// 2026-10-07 大隆さん指示「ホシルバズはオシャレ先取りな感じに。ランキングを増やして、上位は若者向けアパレル・靴・化粧品・洗顔・スマホ関連、
// その下に従来のバズ」: 先頭の「トレンド先取り」棚（楽天市場の公式ランキング。各 10 件）。表示名は短く。
export const BUZZ_TREND_GENRES = Object.freeze([
  Object.freeze({ id: 'womens_fashion', label: 'レディースファッション', emoji: '👗', search: 'レディースファッション' }),
  Object.freeze({ id: 'mens_fashion', label: 'メンズファッション', emoji: '👕', search: 'メンズファッション' }),
  Object.freeze({ id: 'shoes', label: '靴・スニーカー', emoji: '👟', search: 'スニーカー' }),
  Object.freeze({ id: 'beauty_cosme', label: 'コスメ', emoji: '💄', search: 'コスメ' }),
  Object.freeze({ id: 'face_wash', label: '洗顔', emoji: '🫧', search: '洗顔料' }),
  // スマホ関連は固定 ID を持たず、「スマホケース」の実商品から楽天の公式小分類を見つけて使う（24 時間キャッシュ）。
  Object.freeze({ id: 'smartphone', label: 'スマホケース', emoji: '📱', search: 'スマホケース', discover: 'スマホケース' })
]);
export const BUZZ_GENRE_EMOJI = Object.freeze({
  kids_baby: '🧸', food: '🍱', sweets: '🍰', daily_goods: '🧴', kitchen: '🍳', interior: '🛋️', beauty_cosme: '💄', skincare: '🧖',
  womens_fashion: '👗', bags: '👜', pet: '🐾', toys: '🎲', beauty_health_appliance: '💆', supplement: '💊'
});
// BUZZ 棚の D1 キャッシュは 20 分（cron が 15 分ごとに温めるので、訪問時に楽天へ行かない）。
export const BUZZ_SHELF_CACHE_TTL_MS = 20 * 60 * 1000;
import { fetchYahooHighRatingRanking, searchYahooShopping, yahooShoppingApiConfigured } from './yahoo-shopping-api.mjs';

export const BUZZ_SHELF_ITEM_LIMIT = 6;
// 2026-09-20 大隆さん指示: 主婦層ジャンル棚は 10 件ずつ。
export const BUZZ_HOME_GENRE_ITEM_LIMIT = 10;

// 棚の並び。若者向け(デュアルペルソナv2ライン)を先頭に置く。
export const BUZZ_SHELF_CATEGORY_IDS = Object.freeze([
  'wireless_earphones', 'face_lotion', 'handheld_fan', 'mobile_battery', 'womens_sneakers'
]);

export const BUZZ_THEME_ROTATIONS = Object.freeze([
  Object.freeze({ id: 'beauty_and_style', label: '韓国ビューティー＆今っぽコーデ', category_ids: Object.freeze(['face_lotion', 'womens_sneakers', 'wireless_earphones']) }),
  Object.freeze({ id: 'campus_and_oshikatsu', label: '通学・推し活の持ち歩きトレンド', category_ids: Object.freeze(['mobile_battery', 'wireless_earphones', 'handheld_fan']) }),
  Object.freeze({ id: 'korean_pouch_refresh', label: '韓国っぽポーチの中身アップデート', category_ids: Object.freeze(['face_lotion', 'mobile_battery', 'wireless_earphones']) }),
  Object.freeze({ id: 'weekend_style', label: '週末おでかけ＆今っぽ足元', category_ids: Object.freeze(['womens_sneakers', 'wireless_earphones', 'handheld_fan']) }),
  Object.freeze({ id: 'campus_beauty', label: '通学バッグの韓国ビューティー', category_ids: Object.freeze(['face_lotion', 'mobile_battery', 'handheld_fan']) }),
  Object.freeze({ id: 'oshikatsu_ready', label: '推し活・遠征の持ち物アップデート', category_ids: Object.freeze(['mobile_battery', 'wireless_earphones', 'womens_sneakers']) })
]);

const BUZZ_ROTATION_EPOCH_MONDAY_UTC = Date.UTC(2026, 7, 24);

function positiveModulo(value, length) { return ((value % length) + length) % length; }

export function buzzThemeStateFor(now = Date.now()) {
  const timestamp = now instanceof Date ? now.getTime() : Number(now);
  const jst = new Date(timestamp + 9 * 60 * 60 * 1000);
  const day = jst.getUTCDay();
  const localMidnight = Date.UTC(jst.getUTCFullYear(), jst.getUTCMonth(), jst.getUTCDate());
  const mondayOffset = day === 0 ? -6 : 1 - day;
  const monday = localMidnight + mondayOffset * 24 * 60 * 60 * 1000;
  const weekIndex = Math.floor((monday - BUZZ_ROTATION_EPOCH_MONDAY_UTC) / (7 * 24 * 60 * 60 * 1000));
  // 火〜木はその週の火曜枠、金〜日は金曜枠、月曜は前週金曜枠。
  const slotIndex = day === 1 ? weekIndex * 2 - 1 : weekIndex * 2 + (day >= 5 || day === 0 ? 1 : 0);
  const updatedLocalMidnight = day === 1
    ? monday - 3 * 24 * 60 * 60 * 1000
    : monday + (day >= 5 || day === 0 ? 4 : 1) * 24 * 60 * 60 * 1000;
  const updated = new Date(updatedLocalMidnight);
  const updatedKey = `${updated.getUTCFullYear()}-${String(updated.getUTCMonth() + 1).padStart(2, '0')}-${String(updated.getUTCDate()).padStart(2, '0')}`;
  return {
    theme: BUZZ_THEME_ROTATIONS[positiveModulo(slotIndex, BUZZ_THEME_ROTATIONS.length)],
    slot_index: slotIndex,
    updated_key: updatedKey
  };
}

export function buzzThemeFor(now = Date.now()) {
  return buzzThemeStateFor(now).theme;
}

// 予算別棚 (§19)。上限額は指示書の刻みから、現5ジャンルで商品が集まりやすい2つ。
export const BUZZ_BUDGET_SHELVES = Object.freeze([
  { shelf_id: 'budget_3000', label: '3,000円以下', max_price: 3000 },
  { shelf_id: 'budget_5000', label: '5,000円以下', max_price: 5000 }
]);

const RISING_WINDOW_MIN_MS = 20 * 60 * 60 * 1000;   // 20時間
const RISING_WINDOW_MAX_MS = 96 * 60 * 60 * 1000;   // 96時間
const SNAPSHOT_INTERVAL_MS = 6 * 60 * 60 * 1000;    // 6時間ごと
const SNAPSHOT_RETENTION_MS = 14 * 24 * 60 * 60 * 1000; // 14日

// 「韓国コスメ」明記または代表的なK-beautyブランドを商品名で確認できる物。
const KOREAN_BEAUTY_NAME = /韓国(?:コスメ|化粧品|スキンケア)?|k\s*[-‐‑]?\s*beauty|rom&nd|ロムアンド|clio|クリオ|tirtir|ティルティル|vt(?:\s+cosmetics)?|cosrx|コスアールエックス|anua|アヌア|mediheal|メディヒール|laneige|ラネージュ|etude|エチュード|missha|ミシャ|innisfree|イニスフリー|hince|ヒンス|dasique|デイジーク|jung\s*saem\s*mool|ジョンセンムル|numbuzin|ナンバーズイン/iu;
// 2026-11-16 韓国スキンケア棚: 上に加えてスキンケアの品目名がある物だけ（リップ・アイシャドウ等のメイクは除く）。
const KOREAN_SKINCARE_NAME = /スキンケア|化粧水|トナー|美容液|セラム|アンプル|エッセンス|乳液|クリーム|ジェル|パック|マスク|パッド|ミスト|洗顔|クレンジング|日焼け止め|サンクリーム|日焼け|cica|シカ|toner|serum|ampoule|essence|cream|mask|pad|cleans|sun\s*screen|skin\s*care/iu;

// 2026-08-19 大隆さん報告: レディーススニーカー棚にイヤホンが並んだ。
// ジャンルID(206906)自体は正しいことを外部確認済みのため、楽天リアルタイム
// ランキングAPIがジャンル階層によって期待通りに絞らないケースへの防御を置く。
const BUZZ_CATEGORY_SANITY = Object.freeze({
  wireless_earphones: /イヤホン|ヘッドホン|earbuds?|earphones?/iu,
  womens_sneakers: /スニーカー|シューズ|靴|sneakers?/iu,
  handheld_fan: /ファン|扇風機|fan/iu,
  mobile_battery: /バッテリー|充電|power\s*bank/iu,
  face_lotion: /化粧水|ローション|スキンケア|toner|lotion/iu,
  // 2026-10-07 トレンド先取り棚: ジャンル ID 違い・API の絞り込み漏れを商品名で弾く（過半一致しなければ棚を出さない）。
  mens_fashion: /メンズ|men'?s|男性|紳士/iu,
  shoes: /スニーカー|シューズ|靴|ブーツ|サンダル|パンプス|ローファー|ミュール|スリッポン|sneakers?|shoes?|boots?/iu,
  face_wash: /洗顔|クレンジング|フォーム|ソープ|石鹸|石けん|wash|cleans/iu,
  smartphone: /スマホ|スマートフォン|iPhone|アイフォン|Android|Galaxy|Pixel|AQUOS|Xperia|ケース|フィルム|ガラス|充電|ケーブル|タブレット|iPad|モバイル|ストラップ/iu,
  // Yahoo!高評価トレンドAPIは検索語と無関係な総合ランキングを返すことがある。
  // 「韓国コスメ」明記または代表的なK-beautyブランドを商品名で確認できる物だけ通す。
  korean_beauty: KOREAN_BEAUTY_NAME,
  // 2026-12-13 家電の棚（価格記録・ジャンルページ用）: API の絞り込み漏れを商品名で弾く。生活家電（総合）は品目が広いので置かない。
  robot_cleaner: /ロボット|ルンバ|roomba|robot/iu,
  air_purifier: /空気清浄|清浄機|purifier/iu,
  humidifier: /加湿/iu,
  ceramic_heater: /ヒーター|ストーブ|暖房|heater/iu,
  hair_dryer_iron: /ドライヤー|アイロン|コテ|カール|ストレート|dryer/iu,
  coffee_maker: /コーヒー|エスプレッソ|カフェ|coffee|espresso/iu,
  electric_kettle: /ケトル|ポット|kettle/iu,
  korean_skincare: { test: (name) => KOREAN_BEAUTY_NAME.test(name) && KOREAN_SKINCARE_NAME.test(name) }
});
export function shelfItemsMatchCategory(categoryId, items = []) {
  const pattern = BUZZ_CATEGORY_SANITY[categoryId];
  if (!pattern || !items.length) return true;
  const matched = items.filter((item) => pattern.test(String(item.name || item.product_name || item.display_name || ''))).length;
  return matched / items.length >= 0.5;
}

function sanitizeShelfItem(candidate = {}, index) {
  const offer = (candidate.offers || [])[0] || {};
  const price = Number(offer.total_cost || offer.price || 0);
  return {
    rank: Math.max(1, Number(candidate.rank) || index + 1),
    name: String(candidate.display_name || candidate.product_name || '').trim().slice(0, 160),
    image_url: /^https:\/\//i.test(String(candidate.image_url || '')) ? String(candidate.image_url) : '',
    price: price > 0 ? price : 0,
    price_confirmed: price > 0,
    currency: 'JPY',
    product_url: String(offer.product_url || '').trim(),
    marketplace: String(offer.marketplace || 'RAKUTEN_JP'),
    record_key: String(candidate.record_key || '').trim().slice(0, 160),
    review_average: Number(candidate.review_average) || 0,
    review_count: Math.max(0, Number(candidate.review_count) || 0)
  };
}

function byOfficialRank(left, right) {
  return Number(left?.rank || Number.MAX_SAFE_INTEGER) - Number(right?.rank || Number.MAX_SAFE_INTEGER);
}

async function buildShelf(env, category, fetcher) {
  const result = await marketplaceRankingResult(env, category.label, 'RAKUTEN_JP', fetcher, {
    id: category.id, genre_id: category.genre_id, verified_genre: category.verified_genre
  });
  if (result.mode === 'clarification') return null;
  // 楽天へ実際に行った時だけ、BUZZ 用に長めの TTL で書き直す（内容は同じ公式データ）。
  if (!result.cache_hit && Array.isArray(result.candidates) && result.candidates.length) {
    const rankingType = /口コミ件数順/u.test(String(result.ranking_type || '')) ? 'REVIEW_COUNT' : 'REALTIME';
    await writeRankingCache(env, 'RAKUTEN_JP', category.id, rankingType, result.candidates, Date.now(), BUZZ_SHELF_CACHE_TTL_MS);
    // 2026-10-02 価格推移: 棚を温めるたびに、その日の価格を1行ずつ残す（BUZZ→商品詳細の「過去価格」の元データ）。
    await recordPriceObservations(env, result.candidates, { source: 'rakuten_ranking_api' }).catch(() => {});
  }
  let allItems = (result.candidates || [])
    .map(sanitizeShelfItem)
    .filter((item) => item.name && item.product_url);
  if (!allItems.length) return null;
  let realtime = Boolean(result.ranking_type?.includes('リアルタイム'));
  // 商品名とジャンルが過半一致しない棚は信用せず、ジャンル厳密な
  // Item Search(口コミ件数順)で作り直す。それでも不一致なら棚を出さない。
  if (!shelfItemsMatchCategory(category.id, allItems)) {
    let reviewItems = [];
    try {
      reviewItems = (await fetchRakutenReviewRanking(env, category, fetcher))
        .map(sanitizeShelfItem)
        .filter((item) => item.name && item.product_url);
    } catch {
      reviewItems = [];
    }
    if (!reviewItems.length || !shelfItemsMatchCategory(category.id, reviewItems)) return null;
    allItems = reviewItems;
    realtime = false;
  }
  allItems.sort(byOfficialRank);
  return {
    shelf_id: category.id,
    label: category.label,
    emoji: realtime ? '👑' : '💬',
    // 楽天リアルタイムランキングが根拠のときだけ「いま売れてる」。
    // 404で口コミ件数順へ縮退した場合はラベルもそのまま言い換える (§43)。
    headline: realtime ? 'いま売れてる。' : '口コミが多い。',
    ranking_type: String(result.ranking_type || ''),
    ranking_mode: String(result.mode || ''),
    marketplace: 'RAKUTEN_JP',
    marketplace_label: '楽天市場',
    source: 'RAKUTEN_OFFICIAL_RANKING_API',
    // v3.1 §11-14: PRODUCTの発見(この棚)と購入先の解決は別問題。routeがこの
    // キーワードから「◯◯で探す」検索フォールバックを署名付きで付与する。
    // 長い商品タイトルではなく検証済み小ジャンル名を検索語にする(§13 安全な検索語)。
    search_keyword: category.label,
    items: allItems.slice(0, BUZZ_SHELF_ITEM_LIMIT),
    // 派生棚(予算別・スナップショット)用の全量。公開レスポンスへ出す前に削る。
    all_items: allItems
  };
}

// 楽天 API は 1 秒 1 リクエスト。D1 キャッシュに無い棚だけ、1 件ずつ間を空けて取りに行く
// （キャッシュにある棚は待たない）。間隔は BUZZ_FETCH_GAP_MS（既定 1000ms、テストは 0）。
async function buildShelvesThrottled(env, categories, fetcher) {
  const gapMs = Math.max(0, Number(env.BUZZ_FETCH_GAP_MS ?? 1000) || 0);
  const shelves = [];
  let lastLiveFetchAt = 0;
  for (const category of categories) {
    const cached = await readRankingCache(env, 'RAKUTEN_JP', category.id, 'REALTIME')
      || await readRankingCache(env, 'RAKUTEN_JP', category.id, 'REVIEW_COUNT');
    if (!cached && gapMs > 0 && lastLiveFetchAt) {
      const wait = lastLiveFetchAt + gapMs - Date.now();
      if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
    }
    if (!cached) lastLiveFetchAt = Date.now();
    try {
      const shelf = await buildShelf(env, category, fetcher);
      if (shelf) shelves.push(shelf);
    } catch {
      // 1 棚の失敗で他の棚を止めない（架空の棚も作らない）。
    }
  }
  return shelves;
}

export async function buildGenreShelves(env, fetcher = fetch, now = Date.now()) {
  const categories = buzzThemeFor(now).category_ids
    .map((id) => RAKUTEN_RANKING_CATEGORIES.find((entry) => entry.id === id))
    .filter(Boolean);
  return buildShelvesThrottled(env, categories, fetcher);
}

// 2026-09-20: 主婦層向けの公式ジャンル棚（テーマ棚の後ろに全部並べる）。
export async function buildHomeGenreShelves(env, fetcher = fetch) {
  const categories = BUZZ_HOME_GENRE_IDS
    .map((id) => RAKUTEN_RANKING_CATEGORIES.find((entry) => entry.id === id))
    .filter(Boolean);
  const shelves = await buildShelvesThrottled(env, categories, fetcher);
  return shelves.map((shelf) => ({ ...shelf, emoji: BUZZ_GENRE_EMOJI[shelf.shelf_id] || shelf.emoji, shelf_group: 'home_genre', items: (shelf.all_items || shelf.items).slice(0, BUZZ_HOME_GENRE_ITEM_LIMIT) }));
}

// 2026-10-07: トレンド先取り棚（先頭）。中身は公式ランキングのまま、ラベルと絵文字だけ短くする。
export async function buildTrendShelves(env, fetcher = fetch) {
  const categories = [];
  for (const trend of BUZZ_TREND_GENRES) {
    const registered = RAKUTEN_RANKING_CATEGORIES.find((entry) => entry.id === trend.id);
    if (registered) { categories.push(registered); continue; }
    if (!trend.discover) continue;
    try {
      // 楽天の実商品上位 30 件の genreId を集計し、Genre API で公式名を確かめた小分類（作らない）。
      const gapMs = Math.max(0, Number(env.BUZZ_FETCH_GAP_MS ?? 1000) || 0);
      const found = await discoverTopRakutenGenre(env, trend.discover, fetcher, { gapMs });
      if (found?.genre_id) {
        categories.push({ id: trend.id, label: trend.label, genre_id: String(found.genre_id), verified_genre: { genre_id: String(found.genre_id), label: String(found.label || trend.label) } });
        // 名称確認の直後にランキングを呼ぶので 1 回分空ける。
        if (gapMs > 0) await new Promise((resolve) => setTimeout(resolve, gapMs));
      }
    } catch {
      // 見つからない時は棚を出さない。
    }
  }
  const shelves = await buildShelvesThrottled(env, categories, fetcher);
  return shelves.map((shelf) => {
    const trend = BUZZ_TREND_GENRES.find((entry) => entry.id === shelf.shelf_id) || {};
    return {
      ...shelf,
      label: trend.label || shelf.label,
      emoji: trend.emoji || shelf.emoji,
      // 「◯◯で探す」の検索語は、表示名ではなく実際に探しやすい語（例: スマホまわり → スマホケース）。
      search_keyword: trend.search || shelf.search_keyword,
      shelf_group: 'trend',
      items: (shelf.all_items || shelf.items).slice(0, BUZZ_HOME_GENRE_ITEM_LIMIT)
    };
  });
}

// 💰予算別棚 (§19): 追加API呼び出しなし。取得済み公式ランキングの商品を
// 実価格で絞るだけ。価格未確認の商品は入れない(架空の「以下」判定をしない)。
export function buildBudgetShelves(genreShelves) {
  return BUZZ_BUDGET_SHELVES.map((budget) => {
    const seen = new Set();
    const items = genreShelves.flatMap((shelf) => (shelf.all_items || [])
      .filter((item) => item.price_confirmed && item.price <= budget.max_price)
      .map((item) => ({ ...item, context_label: `${shelf.label} ${item.rank}位` })))
      .sort((a, b) => a.rank - b.rank)
      .filter((item) => { // 同一商品URLの重複掲載を防ぐ(§28 canonical productの簡易版)
        if (seen.has(item.product_url)) return false;
        seen.add(item.product_url); return true;
      })
      .slice(0, BUZZ_SHELF_ITEM_LIMIT);
    if (items.length < 3) return null;
    return {
      shelf_id: budget.shelf_id,
      label: budget.label,
      emoji: '💰',
      headline: `${budget.label}で、いま売れてる。`,
      ranking_type: '楽天市場公式ランキング(掲載ジャンル内・価格確認済みのみ)',
      ranking_mode: 'derived_from_official',
      marketplace: 'RAKUTEN_JP',
      marketplace_label: '楽天市場',
      source: 'RAKUTEN_OFFICIAL_RANKING_API',
      items
    };
  }).filter(Boolean);
}

// ---- 🚀急上昇 (順位スナップショット比較) --------------------------------

function snapshotPayload(shelf) {
  return (shelf.all_items || shelf.items || []).map((item) => ({
    rank: item.rank, name: item.name, product_url: item.product_url, price: item.price
  }));
}

// cronから呼ぶ。テーブル未適用(migration 0057前)なら静かに何もしない。
export async function recordBuzzSnapshots(env, fetcher = fetch, now = Date.now()) {
  if (!env.PRODUCT_DB) return { recorded: 0, skipped: 'NO_DB' };
  try {
    const latest = await env.PRODUCT_DB.prepare(
      'SELECT MAX(captured_at) AS captured_at FROM buzz_ranking_snapshots'
    ).first();
    if (latest?.captured_at && now - Date.parse(latest.captured_at) < SNAPSHOT_INTERVAL_MS) {
      return { recorded: 0, skipped: 'FRESH' };
    }
    const shelves = await buildGenreShelves(env, fetcher, now);
    if (!shelves.length) return { recorded: 0, skipped: 'NO_SHELVES' };
    const capturedAt = new Date(now).toISOString();
    for (const shelf of shelves) {
      await env.PRODUCT_DB.prepare(
        'INSERT OR IGNORE INTO buzz_ranking_snapshots(marketplace_id,shelf_id,captured_at,ranking_type,payload_json) VALUES(?1,?2,?3,?4,?5)'
      ).bind('RAKUTEN_JP', shelf.shelf_id, capturedAt, shelf.ranking_type, JSON.stringify(snapshotPayload(shelf))).run();
    }
    await env.PRODUCT_DB.prepare('DELETE FROM buzz_ranking_snapshots WHERE captured_at < ?1')
      .bind(new Date(now - SNAPSHOT_RETENTION_MS).toISOString()).run();
    return { recorded: shelves.length };
  } catch {
    // テーブル未適用・一時障害。BUZZ表示や他cronを止めない。
    return { recorded: 0, skipped: 'TABLE_UNAVAILABLE' };
  }
}

// 2026-09-20: 15 分ごとの cron から呼び、BUZZ 棚の D1 キャッシュ（20 分）を温める。
// 訪問者が来た時に楽天へ 17 回行かないための予熱。失敗しても他の cron を止めない。
export async function warmBuzzShelves(env, fetcher = fetch, now = Date.now(), options = {}) {
  try {
    const result = await buzzShelfResult(env, fetcher, now);
    const stored = await storeBuzzShelfResult(env, result, now);
    // 2026-10-19 楽天の服（レディース・バッグ・スニーカー・メンズ）の価格記録（棚には出さない。値下がりの元データ）。
    // 定時の予熱のときだけ（訪問では呼ばない）。棚の後に順に呼ぶ（楽天 API の間隔を守る）。失敗しても予熱は止めない。
    const fashion = await recordRakutenFashionPrices(env, fetcher, now, options).catch(() => ({ recorded: 0 }));
    // 2026-12-13 家電（公式ランキング・6 時間に 1 回）。商品ページ（価格の記録）とジャンルページ・サイトマップの元データ。
    const appliance = await recordRakutenApplianceRankings(env, fetcher, now, options).catch(() => ({ recorded: 0 }));
    return { warmed: result.shelf_count, stored, fashion_recorded: Number(fashion?.recorded || 0), appliance_recorded: Number(appliance?.recorded || 0) };
  } catch (error) {
    return { warmed: 0, error: String(error?.message || 'BUZZ_WARM_FAILED').slice(0, 80) };
  }
}

async function readComparisonSnapshot(env, shelfId, now) {
  const row = await env.PRODUCT_DB.prepare(
    'SELECT captured_at, payload_json FROM buzz_ranking_snapshots WHERE marketplace_id=?1 AND shelf_id=?2 AND captured_at<=?3 AND captured_at>=?4 ORDER BY captured_at DESC LIMIT 1'
  ).bind('RAKUTEN_JP', shelfId,
    new Date(now - RISING_WINDOW_MIN_MS).toISOString(),
    new Date(now - RISING_WINDOW_MAX_MS).toISOString()).first();
  if (!row) return null;
  try {
    const items = JSON.parse(row.payload_json);
    return Array.isArray(items) ? { captured_at: row.captured_at, items } : null;
  } catch { return null; }
}

function hoursBetween(now, iso) {
  return Math.max(1, Math.round((now - Date.parse(iso)) / (60 * 60 * 1000)));
}

// 実測の順位変化だけで「急上昇」を作る。履歴が無ければnull(棚を出さない)。
export async function buildRisingShelf(env, genreShelves, now = Date.now()) {
  if (!env.PRODUCT_DB) return null;
  try {
    const risers = [];
    for (const shelf of genreShelves) {
      const snapshot = await readComparisonSnapshot(env, shelf.shelf_id, now);
      if (!snapshot) continue;
      const previousRankByUrl = new Map(snapshot.items.map((item) => [item.product_url, Number(item.rank)]));
      const hours = hoursBetween(now, snapshot.captured_at);
      for (const item of shelf.all_items || []) {
        const previousRank = previousRankByUrl.get(item.product_url);
        if (previousRank !== undefined && previousRank - item.rank >= 3) {
          risers.push({ ...item, context_label: shelf.label, improvement: previousRank - item.rank,
            movement: `${previousRank}位→${item.rank}位(${hours}時間)` });
        } else if (previousRank === undefined && item.rank <= 10) {
          risers.push({ ...item, context_label: shelf.label, improvement: 30 - item.rank,
            movement: `圏外→${item.rank}位(${hours}時間)` });
        }
      }
    }
    if (!risers.length) return null;
    // 「急上昇」もカード左上の公式現在順位で昇順表示する。上昇幅はmovementへ残す。
    const items = risers.sort((a, b) => byOfficialRank(a, b) || b.improvement - a.improvement)
      .slice(0, BUZZ_SHELF_ITEM_LIMIT)
      .map(({ improvement, ...item }) => item);
    return {
      shelf_id: 'rising',
      label: '急上昇',
      emoji: '🚀',
      headline: '順位が上がってる。',
      ranking_type: '楽天市場公式ランキングの順位変化(実測)',
      ranking_mode: 'derived_from_official',
      marketplace: 'RAKUTEN_JP',
      marketplace_label: '楽天市場',
      source: 'RAKUTEN_OFFICIAL_RANKING_API',
      items
    };
  } catch { return null; }
}

// ---- 韓国コスメ棚 (2026-08-19 大隆さん指示: 韓流に繋がる棚を必ず1つ置く) ----
// 順位根拠はYahoo!ショッピング公式の高評価トレンドランキングAPI(検索語「韓国コスメ」)。
// 一時障害時は同公式の商品検索(口コミ件数順)へ縮退し、ラベルも言い換える。
// どちらも取得できない時だけ棚を出さない(架空データ禁止)。
const KOREAN_SHELF = Object.freeze({ shelf_id: 'korean_beauty', label: '韓国コスメ', query: '韓国コスメ', emoji: '❤️' });
// 2026-11-16 大隆さん指示「韓国スキンケアを一番上」: 同じ Yahoo!ショッピング公式ランキング（検索語「韓国スキンケア」）の棚を足し、先頭に置く。
// 商品名で韓国コスメ（ブランド・「韓国」明記）かつスキンケアと確かめられる物だけ通す。順位は公式のまま。
export const KOREAN_SKINCARE_SHELF = Object.freeze({ shelf_id: 'korean_skincare', label: '韓国スキンケア', query: '韓国スキンケア', emoji: '🧖‍♀️' });

function categorySafeKoreanCandidates(candidates = [], config = KOREAN_SHELF) {
  const normalized = candidates
    .map((candidate, index) => ({ candidate, item: sanitizeShelfItem(candidate, index) }))
    .filter(({ item }) => item.name && item.product_url);
  if (!normalized.length || !shelfItemsMatchCategory(config.shelf_id, normalized.map(({ item }) => item))) return [];
  return normalized
    .filter(({ item }) => shelfItemsMatchCategory(config.shelf_id, [item]))
    .map(({ candidate }) => candidate);
}

function individuallyVerifiedKoreanCandidates(candidates = [], config = KOREAN_SHELF) {
  return candidates.filter((candidate, index) => {
    const item = sanitizeShelfItem(candidate, index);
    return item.name && item.product_url && shelfItemsMatchCategory(config.shelf_id, [item]);
  });
}

// 2026-10-17 大隆さん「若い人・主婦向け、流行ってるアパレルや生活雑貨も。特に韓国系とかもね」:
// 韓国ファッションは棚を持たないので、Yahoo!ショッピング公式の商品検索（口コミ件数順・固定の検索語）で
// 商品名に「韓国」とある物だけ、価格を記録する（値下がりの元データ。利用者の検索は使わない）。
// 6 時間に 1 回まで（保存した一覧が新しい間は API を呼ばない）。画像とジャンルは保存した一覧から引く。
export const KOREAN_FASHION_SOURCE = Object.freeze({ category: 'korean_fashion', query: '韓国ファッション レディース', ttlMs: 6 * 60 * 60 * 1000 });
const KOREAN_NAME = /韓国|korea/iu;

export async function recordKoreanFashionPrices(env, fetcher = fetch, now = Date.now()) {
  if (!yahooShoppingApiConfigured(env)) return { recorded: 0, skipped: 'NOT_CONFIGURED' };
  if (await readRankingCache(env, 'YAHOO_JP', KOREAN_FASHION_SOURCE.category, 'REVIEW_COUNT', now)) return { recorded: 0, skipped: 'FRESH' };
  let candidates = [];
  try {
    candidates = await searchYahooShopping(env, KOREAN_FASHION_SOURCE.query, fetcher, { sort: '-review_count' });
  } catch {
    return { recorded: 0, skipped: 'FETCH_FAILED' };
  }
  const korean = (candidates || []).filter((candidate) => KOREAN_NAME.test(String(candidate?.display_name || candidate?.product_name || '')));
  if (!korean.length) return { recorded: 0, skipped: 'NO_MATCH' };
  await writeRankingCache(env, 'YAHOO_JP', KOREAN_FASHION_SOURCE.category, 'REVIEW_COUNT', korean, now, KOREAN_FASHION_SOURCE.ttlMs);
  return recordPriceObservations(env, korean, { source: 'yahoo_korean_fashion', now: new Date(now) })
    .catch(() => ({ recorded: 0, skipped: 'WRITE_FAILED' }));
}

// 2026-10-19 大隆さん「もっと売上増やそう」→「服に寄せる」: 楽天で売れているのは服のお店（10 月 売上 1 件・クリック 40）。
// 値下がりの元データに服を増やす。楽天市場の公式商品検索（ジャンル固定・口コミ件数順＝毎日ほぼ同じ商品）で価格を記録し、
// 3 日以上記録が並んだ物から値下がりを見つける。利用者の検索は使わない。各ジャンル 6 時間に 1 回まで・API は 1 秒以上あけて順に呼ぶ。
export const RAKUTEN_FASHION_SOURCE = Object.freeze({
  source: 'rakuten_fashion_review', rankingType: 'FASHION_REVIEW', ttlMs: 6 * 60 * 60 * 1000,
  categories: Object.freeze(['womens_fashion', 'bags', 'womens_sneakers', 'mens_fashion'])
});

// 2026-12-13 大隆さん「家電も力いれようか」: 家電は 1 件の額が大きく、売上は「検索・直接 → 商品ページ → モール」から来ている。
// 家電の公式ランキング（楽天市場ランキング API・ジャンル固定）を 6 時間に 1 回取り、D1 の marketplace_ranking_cache と価格の記録に残す。
// → /media/genre/<slug> のジャンルページ（MEDIA_GENRES は登録から自動）と、価格の記録が 14 日そろった商品ページ（sitemap-products.xml）。
// BUZZ の棚には出さない。商品名がジャンルと過半一致しない時は保存しない（2026-08-19 の絞り込み漏れ対策と同じ）。
export const RAKUTEN_APPLIANCE_SOURCE = Object.freeze({
  source: 'rakuten_appliance_ranking', rankingType: 'APPLIANCE_RANKING', ttlMs: 6 * 60 * 60 * 1000,
  categories: Object.freeze(['robot_cleaner', 'air_purifier', 'humidifier', 'ceramic_heater', 'hair_dryer_iron', 'coffee_maker', 'electric_kettle', 'living_appliance'])
});

export async function recordRakutenApplianceRankings(env, fetcher = fetch, now = Date.now(), { wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms)) } = {}) {
  if (!String(env?.RAKUTEN_APPLICATION_ID || '').trim() || !String(env?.RAKUTEN_ACCESS_KEY || '').trim()) return { recorded: 0, called: 0, skipped: 'NOT_CONFIGURED' };
  let recorded = 0;
  let called = 0;
  let stored = 0;
  for (const id of RAKUTEN_APPLIANCE_SOURCE.categories) {
    const category = RAKUTEN_RANKING_CATEGORIES.find((entry) => entry.id === id);
    if (!category?.genre_id) continue;
    if (await readRankingCache(env, 'RAKUTEN_JP', id, RAKUTEN_APPLIANCE_SOURCE.rankingType, now)) continue;
    await wait(1100);
    called += 1;
    let candidates = [];
    try {
      candidates = await fetchRakutenRanking(env, category, fetcher);
    } catch (error) {
      if (/NOT_CONFIGURED/u.test(String(error?.message || ''))) return { recorded, called, stored, skipped: 'NOT_CONFIGURED' };
      continue;
    }
    if (!candidates.length || !shelfItemsMatchCategory(id, candidates)) continue;
    await writeRankingCache(env, 'RAKUTEN_JP', id, RAKUTEN_APPLIANCE_SOURCE.rankingType, candidates, now, RAKUTEN_APPLIANCE_SOURCE.ttlMs);
    stored += 1;
    const result = await recordPriceObservations(env, candidates, { source: RAKUTEN_APPLIANCE_SOURCE.source, now: new Date(now) }).catch(() => ({ recorded: 0 }));
    recorded += Number(result?.recorded || 0);
  }
  return { recorded, called, stored };
}

export async function recordRakutenFashionPrices(env, fetcher = fetch, now = Date.now(), { wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms)) } = {}) {
  if (!String(env?.RAKUTEN_APPLICATION_ID || '').trim() || !String(env?.RAKUTEN_ACCESS_KEY || '').trim()) return { recorded: 0, called: 0, skipped: 'NOT_CONFIGURED' };
  let recorded = 0;
  let called = 0;
  for (const id of RAKUTEN_FASHION_SOURCE.categories) {
    const category = RAKUTEN_RANKING_CATEGORIES.find((entry) => entry.id === id);
    if (!category?.genre_id) continue;
    if (await readRankingCache(env, 'RAKUTEN_JP', id, RAKUTEN_FASHION_SOURCE.rankingType, now)) continue;
    // 直前の棚づくりも同じ楽天 API を使うので、1 回目の前もあける
    await wait(1100);
    called += 1;
    let candidates = [];
    try {
      candidates = await fetchRakutenReviewRanking(env, category, fetcher);
    } catch (error) {
      if (/NOT_CONFIGURED/u.test(String(error?.message || ''))) return { recorded, skipped: 'NOT_CONFIGURED' };
      continue;
    }
    if (!candidates.length) continue;
    await writeRankingCache(env, 'RAKUTEN_JP', id, RAKUTEN_FASHION_SOURCE.rankingType, candidates, now, RAKUTEN_FASHION_SOURCE.ttlMs);
    const result = await recordPriceObservations(env, candidates, { source: RAKUTEN_FASHION_SOURCE.source, now: new Date(now) }).catch(() => ({ recorded: 0 }));
    recorded += Number(result?.recorded || 0);
  }
  return { recorded, called };
}

export async function buildKoreanShelf(env, fetcher = fetch, config = KOREAN_SHELF) {
  if (!yahooShoppingApiConfigured(env)) return null;
  let rankingType = 'HIGH_RATING_TREND';
  let headline = '高評価トレンド。';
  let rankingLabel = `Yahoo!ショッピング 高評価トレンドランキング(「${config.query}」)`;
  let candidates = await readRankingCache(env, 'YAHOO_JP', `buzz_${config.shelf_id}`, rankingType);
  let shouldWriteCache = false;
  let fetchedHighRating = false;
  if (!candidates) {
    try {
      candidates = await fetchYahooHighRatingRanking(env, config.query, fetcher);
      shouldWriteCache = true;
      fetchedHighRating = true;
    } catch {
      candidates = null;
    }
  }
  const verifiedHighRatingCandidates = individuallyVerifiedKoreanCandidates(candidates || [], config);
  // 検索語を無視した総合ランキング(今回の「米」など)は採用しない。
  // 過半が韓国コスメと確認できない場合は、検索語が効く商品検索へ縮退する。
  candidates = categorySafeKoreanCandidates(candidates || [], config);
  if (!candidates.length) {
    rankingType = 'REVIEW_COUNT';
    headline = '口コミが多い。';
    rankingLabel = `Yahoo!ショッピング 口コミ件数順(「${config.query}」)`;
    candidates = await readRankingCache(env, 'YAHOO_JP', `buzz_${config.shelf_id}`, rankingType);
    shouldWriteCache = false;
    if (!candidates) {
      try {
        candidates = await searchYahooShopping(env, config.query, fetcher, { sort: '-review_count' });
        shouldWriteCache = true;
      } catch {
        candidates = [];
      }
    }
    candidates = categorySafeKoreanCandidates(candidates || [], config);
    // 検索APIもカテゴリ不一致なら、元の公式高評価ランキングに含まれていた
    // 個別確認済み韓国コスメだけを、元順位を変えずに表示する。米などは含めない。
    if (!candidates.length && verifiedHighRatingCandidates.length) {
      rankingType = 'HIGH_RATING_TREND';
      headline = '高評価トレンド。';
      rankingLabel = `Yahoo!ショッピング 高評価トレンドランキング(「${config.query}」)`;
      candidates = verifiedHighRatingCandidates;
      shouldWriteCache = fetchedHighRating;
    }
  }
  if (!candidates.length) return null;
  if (shouldWriteCache) {
    // 2026-10-05: 既定 5 分だと訪問のたびに Yahoo! の直列キュー（2.1 秒間隔）を待っていた。他の棚と同じ 20 分にして、15 分ごとの予熱で切らさない。
    await writeRankingCache(env, 'YAHOO_JP', `buzz_${config.shelf_id}`, rankingType, candidates, Date.now(), BUZZ_SHELF_CACHE_TTL_MS);
    // 2026-10-17 大隆さん「値下がり中のリアル画像で販促。特に韓国系も」: 韓国コスメ棚の商品も価格を毎日記録する（値下がりの元データ）。
    await recordPriceObservations(env, candidates, { source: 'yahoo_korean_beauty' }).catch(() => {});
  }
  const items = (candidates || [])
    .map(sanitizeShelfItem)
    .filter((item) => item.name && item.product_url)
    .sort(byOfficialRank)
    .slice(0, BUZZ_SHELF_ITEM_LIMIT)
    .map((item) => ({ ...item, marketplace: 'YAHOO_JP' }));
  if (!items.length) return null;
  return {
    shelf_id: config.shelf_id,
    label: config.label,
    emoji: config.emoji,
    headline,
    ranking_type: rankingLabel,
    ranking_mode: 'native_api',
    marketplace: 'YAHOO_JP',
    marketplace_label: 'Yahoo!ショッピング',
    source: 'YAHOO_OFFICIAL_RANKING_API',
    search_keyword: config.query,
    items
  };
}

function koreanShelfAvailabilityPlaceholder() {
  return {
    shelf_id: KOREAN_SHELF.shelf_id,
    label: KOREAN_SHELF.label,
    emoji: '❤️',
    headline: '公式ランキングを確認中。',
    ranking_type: 'Yahoo!ショッピング公式ランキング確認中',
    ranking_mode: 'official_data_unavailable',
    marketplace: 'YAHOO_JP',
    marketplace_label: 'Yahoo!ショッピング',
    source: 'YAHOO_OFFICIAL_RANKING_API',
    search_keyword: KOREAN_SHELF.query,
    items: []
  };
}

function publicShelf({ all_items, ...shelf }) { return shelf; }

// カテゴリ不一致商品を除いた後の棚内表示は、若者が直感的に追える
// HOSHILU BUZZ順位として1位から連番にする。根拠のモール公式順位は
// source_rankへ残し、急上昇のmovementも元順位の実測値を維持する。
function withBuzzRanks(shelf) {
  return {
    ...shelf,
    items: (shelf.items || []).map((item, index) => ({
      ...item,
      source_rank: item.rank,
      rank: index + 1
    }))
  };
}

// 2026-10-05 大隆さん指摘「ホシルバズが商品出てないよ」: 本番の /api/buzz/shelf は棚キャッシュが温まっていても
// 7〜15 秒かかり（19 棚ぶんの D1 読み＋韓国コスメ棚の Yahoo! 直列キュー）、遅い回は画面に「取得できませんでした」が出た。
// 15 分ごとの予熱で組み上げた結果全体を D1 に 1 行で置き、訪問時はそれを 1 回読むだけにする。
// 中身は同じ公式ランキングのデータで、作り足さない。商品が 1 件も無い結果は置かない（空の棚を 20 分見せない）。
export const BUZZ_RESULT_CACHE_TTL_MS = 20 * 60 * 1000;
const BUZZ_RESULT_CACHE = Object.freeze({ marketplace: 'HOSHILU', category: 'buzz_shelf_result', type: 'RESULT' });

function hasAnyItems(result) {
  return Array.isArray(result?.shelves) && result.shelves.some((shelf) => (shelf.items || []).length > 0);
}

async function storeBuzzShelfResult(env, result, now = Date.now()) {
  if (!hasAnyItems(result)) return false;
  await writeRankingCache(env, BUZZ_RESULT_CACHE.marketplace, BUZZ_RESULT_CACHE.category, BUZZ_RESULT_CACHE.type, [result], now, BUZZ_RESULT_CACHE_TTL_MS);
  return true;
}

export async function cachedBuzzShelfResult(env, fetcher = fetch, now = Date.now()) {
  const cached = await readRankingCache(env, BUZZ_RESULT_CACHE.marketplace, BUZZ_RESULT_CACHE.category, BUZZ_RESULT_CACHE.type, now);
  if (hasAnyItems(cached?.[0])) return { ...cached[0], served_from: 'result_cache' };
  const result = await buzzShelfResult(env, fetcher, now);
  await storeBuzzShelfResult(env, result, now);
  return result;
}

export async function buzzShelfResult(env, fetcher = fetch, now = Date.now()) {
  const themeState = buzzThemeStateFor(now);
  const theme = themeState.theme;
  const genreShelves = await buildGenreShelves(env, fetcher, now);
  const [risingShelf, [koreanSkincareShelf, koreanShelf], homeGenreShelves] = await Promise.all([
    buildRisingShelf(env, genreShelves, now),
    // Yahoo! は直列キューなので、韓国スキンケア → 韓国コスメの順に 1 つずつ取る。1 棚の失敗で他を止めない。
    (async () => [
      await buildKoreanShelf(env, fetcher, KOREAN_SKINCARE_SHELF).catch(() => null),
      await buildKoreanShelf(env, fetcher)
    ])(),
    buildHomeGenreShelves(env, fetcher)
  ]);
  // トレンド先取り棚は主婦層ジャンル棚の後に取る（同じ楽天 API を 1 秒間隔で使うため、並列にしない）。
  const trendShelves = await buildTrendShelves(env, fetcher);
  // 韓国ファッションの価格記録（棚には出さない。値下がりの元データ）。失敗しても棚は止めない。
  await recordKoreanFashionPrices(env, fetcher, now).catch(() => {});
  // 予算別棚はテーマ棚＋主婦層ジャンル棚の全商品から（追加 API 呼び出しなし）。
  const budgetShelves = buildBudgetShelves([...genreShelves, ...homeGenreShelves]);
  // 同一商品が半数以上重複する棚を2つ並べない(誤ラベルの「同じ中身の棚」防止)。
  // 6件中3件の重複でも、横スクロール上は同じランキングに見えるため除外する。
  const seenUrlSets = [];
  const distinctShelf = (shelf) => {
    const urls = new Set((shelf.items || []).map((item) => item.product_url));
    const duplicated = seenUrlSets.some((prev) => {
      const overlap = [...urls].filter((url) => prev.has(url)).length;
      return urls.size > 0 && overlap / urls.size >= 0.5;
    });
    if (duplicated) return false;
    seenUrlSets.push(urls);
    return true;
  };
  const shelves = [
    // 2026-11-16 大隆さん指示「韓国スキンケアを一番上」: 韓国スキンケア棚 → 韓国コスメ棚の順で一番上（トレンド先取りの先頭）に置く。
    // 棚の中の商品順は Yahoo!ショッピング公式の順位のまま（並べ替えない）。商品が取れない時は棚を出さない（作らない）。
    ...(koreanSkincareShelf ? [{ ...koreanSkincareShelf, shelf_group: 'trend' }] : []),
    // 2026-11-16 大隆さん指示「韓国美容、韓国コスメが上にきて」: 韓国コスメ棚もトレンド先取りの先頭側。
    ...(koreanShelf ? [{ ...koreanShelf, shelf_group: 'trend' }] : []),
    // 2026-10-07 大隆さん指示: 上位はトレンド先取り（若者向けアパレル・靴・コスメ・洗顔・スマホ）、その下に従来のバズ。
    ...trendShelves.map(publicShelf),
    ...(risingShelf ? [risingShelf] : []),
    // 2026-08-19 大隆さん指示: 韓流に繋がる棚を必ず上位に1つ置く。
    // API一時障害でも韓国関連の入口自体は消さない。商品・順位は作らず、
    // 公式データ確認中の空棚と安全な横断検索リンクだけを表示する（空の棚は先頭に出さず、従来の位置に置く）。
    ...(koreanShelf ? [] : [koreanShelfAvailabilityPlaceholder()]),
    ...genreShelves.map(publicShelf),
    ...homeGenreShelves.map(publicShelf)
  ].filter(distinctShelf).concat(budgetShelves).map(withBuzzRanks);
  return {
    generated_for: 'HOSHILU BUZZ',
    theme: { id: theme.id, label: theme.label, rotation: '火曜・金曜更新（JST）', updated_key: themeState.updated_key },
    methodology: 'HOSHILU BUZZ順位は、モール公式ランキングAPI(楽天市場・Yahoo!ショッピング)と順位の実測変化を根拠に商品を選び、各棚の掲載順を1位から表示しています。SNS指標や推定値では並べ替えません。',
    disclaimer: '価格・送料・在庫は変動します。購入前に各販売ページで最新の条件を確認してください。',
    marketplace_scope: MARKETPLACE_RANKING_CAPABILITIES.map(({ marketplace_id, label }) => ({ marketplace_id, label })),
    shelf_count: shelves.length,
    shelves
  };
}
