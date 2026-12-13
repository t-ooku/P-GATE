// 2026-12-13 家電カテゴリ（Cowork 依頼 docs/handoff/claude-inbox/2026-12-13-cowork-home-appliance-categories.md、
// 大隆さん「家電は注文入ると単価高い。家電も力いれようか」）。
//
// 楽天市場の公式ランキング（リアルタイム）を家電の小ジャンルごとに取り、D1 marketplace_ranking_cache に置き、
// その日の価格を price_observations に残す。→ ジャンルのページ（/media/genre/<slug>）と商品ページ（価格の記録がある商品）に出る。
//
// ジャンル ID の照合: 楽天のランキングページは自動アクセスを拒否するため、ID を手で書かない。
// 楽天の公式 API で「商品検索の上位商品が属するジャンル」を見つけ、Genre API の公式階層の中に
// names と完全一致する名前の階層がある時だけ、その階層の ID を使う（一致しなければそのジャンルは出さない）。
// 照合した ID は 7 日保存し、毎回は取り直さない。
//
// 守ること: 順位は楽天の公式ランキングのまま（並べ替え・創作しない）。リアルタイムランキングが取れない時は
// 口コミ順などに置き換えず、そのジャンルを出さない（ページの「公式ランキング」の表記と合わせる）。
// 交換部品・消耗品と分かる商品は外す。利用者の検索は使わない。

import { fetchRakutenGenreNodes, fetchRakutenRanking, rakutenTopGenreIdForKeyword, readRankingCache, writeRankingCache } from './marketplace-ranking.mjs';
import { isRankingCategoryEligible, isReplacementPartTitle } from './ranking-category-eligibility.mjs';
import { recordPriceObservations } from './price-observations.mjs';

// names は優先順（先に書いた名前の階層を使う）。broad はジャンル全体（商品語で絞らない）。
export const APPLIANCE_CATEGORIES = Object.freeze([
  { id: 'robot_vacuum', label: 'ロボット掃除機', discover: 'ロボット掃除機', names: ['ロボット掃除機'] },
  { id: 'air_purifier', label: '空気清浄機', discover: '空気清浄機', names: ['空気清浄機'] },
  { id: 'humidifier', label: '加湿器', discover: '加湿器', names: ['加湿器'] },
  { id: 'electric_heater', label: '電気ヒーター', discover: 'セラミックヒーター', names: ['電気ヒーター', 'セラミックヒーター', 'セラミックファンヒーター', '電気ストーブ'] },
  { id: 'hair_dryer', label: 'ドライヤー', discover: 'ドライヤー', names: ['ドライヤー', 'ヘアドライヤー'] },
  { id: 'hair_iron', label: 'ヘアアイロン', discover: 'ヘアアイロン', names: ['ヘアアイロン'] },
  { id: 'coffee_maker', label: 'コーヒーメーカー', discover: 'コーヒーメーカー', names: ['コーヒーメーカー'] },
  { id: 'electric_kettle', label: '電気ケトル', discover: '電気ケトル', names: ['電気ケトル', '電気ポット・電気ケトル'] },
  { id: 'home_appliances', label: '生活家電', discover: 'ロボット掃除機', names: ['生活家電'], broad: true },
  { id: 'kitchen_appliances', label: 'キッチン家電', discover: 'コーヒーメーカー', names: ['キッチン家電'], broad: true }
].map((category) => Object.freeze({ ...category, names: Object.freeze(category.names) })));

export const APPLIANCE_RULES = Object.freeze({
  source: 'rakuten_appliance_ranking',
  rankingType: 'APPLIANCE_REALTIME',
  ttlMs: 6 * 60 * 60 * 1000,
  genreType: 'GENRE_VERIFIED',
  genreTtlMs: 7 * 24 * 60 * 60 * 1000,
  missTtlMs: 24 * 60 * 60 * 1000,
  // 1 回の予熱で新しく取りに行くジャンルの数（15 分ごとの予熱で順に埋まる）
  perRun: 4,
  minItems: 3,
  gapMs: 1100
});

const genreCacheKey = (category) => `appliance_genre_${category.id}`;

// 公式階層（祖先 → 自分）から、names と完全一致する階層を優先順で選ぶ。
export function pickVerifiedGenre(nodes = [], names = []) {
  for (const name of names) {
    const hit = (Array.isArray(nodes) ? nodes : []).find((node) => node?.name === name && /^\d{3,12}$/u.test(String(node?.genre_id || '')));
    if (hit) return { genre_id: String(hit.genre_id), name: hit.name };
  }
  return null;
}

// 照合済みの ID（7 日保存）。照合できなかった時も 1 日は取り直さない（API を毎回呼ばない）。
export async function resolveApplianceGenre(env, category, fetcher = fetch, { now = Date.now(), wait = async () => {}, keywordGenres = new Map() } = {}) {
  const cached = await readRankingCache(env, 'RAKUTEN_JP', genreCacheKey(category), APPLIANCE_RULES.genreType, now);
  if (cached) return cached[0]?.genre_id ? cached[0] : null;
  let found = null;
  try {
    let topGenreId = keywordGenres.get(category.discover);
    if (topGenreId === undefined) {
      await wait();
      topGenreId = await rakutenTopGenreIdForKeyword(env, category.discover, fetcher);
      keywordGenres.set(category.discover, topGenreId);
    }
    if (topGenreId) {
      await wait();
      found = pickVerifiedGenre(await fetchRakutenGenreNodes(env, topGenreId, fetcher), category.names);
    }
  } catch (error) {
    if (/NOT_CONFIGURED/u.test(String(error?.message || ''))) throw error;
    return null;
  }
  const value = found ? { ...found, source: 'RAKUTEN_GENRE_API' } : { genre_id: '', name: '' };
  await writeRankingCache(env, 'RAKUTEN_JP', genreCacheKey(category), APPLIANCE_RULES.genreType, [value], now,
    found ? APPLIANCE_RULES.genreTtlMs : APPLIANCE_RULES.missTtlMs);
  return found ? value : null;
}

// 家電の本体だけ（交換部品・消耗品を外す）。小ジャンルは商品名に商品語がある物だけ。
export function applianceItemEligible(candidate = {}, category = {}) {
  if (isReplacementPartTitle(candidate)) return false;
  if (category.broad) return true;
  return isRankingCategoryEligible({ ...candidate, ranking_category_verified: false }, { id: category.id, label: category.label });
}

export async function recordApplianceRankings(env, fetcher = fetch, now = Date.now(), { wait: sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)) } = {}) {
  if (!String(env?.RAKUTEN_APPLICATION_ID || '').trim() || !String(env?.RAKUTEN_ACCESS_KEY || '').trim()) return { recorded: 0, called: 0, skipped: 'NOT_CONFIGURED' };
  if (String(env?.APPLIANCE_RANKING_ENABLED || '').trim().toLowerCase() === 'false') return { recorded: 0, called: 0, skipped: 'DISABLED' };
  const wait = () => sleep(APPLIANCE_RULES.gapMs);
  const keywordGenres = new Map();
  let recorded = 0;
  let called = 0;
  const stored = [];
  for (const category of APPLIANCE_CATEGORIES) {
    if (called >= APPLIANCE_RULES.perRun) break;
    if (await readRankingCache(env, 'RAKUTEN_JP', category.id, APPLIANCE_RULES.rankingType, now)) continue;
    // 照合できなかったジャンル（1 日保存）は API を呼ばないので、1 回の上限に数えない
    const knownGenre = await readRankingCache(env, 'RAKUTEN_JP', genreCacheKey(category), APPLIANCE_RULES.genreType, now);
    if (knownGenre && !knownGenre[0]?.genre_id) continue;
    called += 1;
    let genre = null;
    try {
      genre = await resolveApplianceGenre(env, category, fetcher, { now, wait, keywordGenres });
    } catch (error) {
      if (/NOT_CONFIGURED/u.test(String(error?.message || ''))) return { recorded, called, skipped: 'NOT_CONFIGURED' };
    }
    if (!genre) continue;
    await wait();
    let candidates = [];
    try {
      candidates = await fetchRakutenRanking(env, { id: category.id, label: category.label, genre_id: genre.genre_id }, fetcher);
    } catch {
      continue;
    }
    const items = (Array.isArray(candidates) ? candidates : []).filter((candidate) => applianceItemEligible(candidate, category));
    if (items.length < APPLIANCE_RULES.minItems) continue;
    await writeRankingCache(env, 'RAKUTEN_JP', category.id, APPLIANCE_RULES.rankingType, items, now, APPLIANCE_RULES.ttlMs);
    const result = await recordPriceObservations(env, items, { source: APPLIANCE_RULES.source, now: new Date(now) }).catch(() => ({ recorded: 0 }));
    recorded += Number(result?.recorded || 0);
    stored.push(category.id);
  }
  return { recorded, called, stored };
}
