// 2026-12-18 受信箱 2026-12-18-cowork-home-reel-shelf.md（大隆さん承認）:
// トップの「今日の値下がり」の上に「Instagramで紹介中」の棚。Instagram はキャプションにリンクを貼れないので、
// リールを見た人はプロフィールのリンク → トップに着く。そこにリールの商品を並べて、1 タップで商品ページへ。
// 並べる物は、公開済み（PUBLISHED）の商品紹介リール（Instagram）の商品だけ。新しい順に最大 8 件。
// 価格は D1 の最新の実測（price_observations）。無ければリールの時点の価格と確認日。
import { readRankingCache } from './marketplace-ranking.mjs';
import { PRODUCT_REEL, productReelCacheId, productReelLabel } from './product-reels.mjs';

export const HOME_REEL_SHELF_PATH = '/api/media/reel-shelf';
export const HOME_REEL_SHELF_LIMIT = 8;
const MALL_LABEL = Object.freeze({ RAKUTEN_JP: '楽天市場', YAHOO_JP: 'Yahoo!ショッピング' });
const KEY_PATTERN = /^(?:RAKUTEN|YAHOO|JAN):[A-Za-z0-9_.:-]{1,150}$/u;

// ジャンルの小札。リールの商品は数が少ないので、商品名の言葉から大まかに決める（当たらない時は札を出さない）
const GENRES = [
  ['美容', /眉|アイブロウ|アイライナ|まつ毛|まつげ|リップ|口紅|ファンデ|コンシーラ|化粧|コスメ|美容液|化粧水|乳液|クレンジング|日焼け止め|ネイル|香水|生え際|白髪|ヘアカラー|シャンプー|トリートメント|ヘアオイル|ドライヤー/u],
  ['家電', /家電|掃除機|空気清浄|加湿器|除湿機|電子レンジ|炊飯器|冷蔵庫|洗濯機|テレビ|イヤホン|ヘッドホン|スピーカー|充電器|モバイルバッテリー|電気毛布|ヒーター|扇風機|ケトル/u],
  ['食品', /食品|お菓子|スイーツ|チョコ|コーヒー|紅茶|お茶|米|水 |ミネラルウォーター|サプリ|プロテイン|ラーメン|カレー/u],
  ['日用品', /洗剤|柔軟剤|ティッシュ|トイレットペーパー|歯ブラシ|歯磨き|マスク|ゴミ袋|ラップ|収納/u],
  ['ファッション', /バッグ|財布|靴|スニーカー|ブーツ|コート|ニット|パーカー|ワンピース|帽子|マフラー|手袋|腕時計/u]
];
export function reelShelfGenre(name) {
  const text = String(name || '').normalize('NFKC');
  return GENRES.find(([, pattern]) => pattern.test(text))?.[0] || '';
}

const md = (date) => { const m = /^\d{4}-(\d{2})-(\d{2})/u.exec(String(date || '')); return m ? `${Number(m[1])}/${Number(m[2])}` : ''; };
const dateFromRow = (row) => /^product-reel-pick:(\d{4}-\d{2}-\d{2})$/u.exec(String(row?.creative_asset_id || ''))?.[1] || '';
const httpsImage = (value) => {
  try {
    const url = new URL(String(value || ''));
    // Amazon の商品画像は使わない（統括の表示ルール）
    return url.protocol === 'https:' && !/(^|\.)(amazon|media-amazon|ssl-images-amazon)\./u.test(url.hostname) ? url.toString() : '';
  } catch { return ''; }
};

export async function loadProductReelPick(env, date) {
  if (!/^\d{4}-\d{2}-\d{2}$/u.test(String(date || '')) || !env?.PRODUCT_DB) return null;
  const cached = await readRankingCache(env, 'HOSHILU', productReelCacheId(date), 'PICK', Date.parse(`${date}T00:00:00Z`) || Date.now()).catch(() => null);
  if (cached?.[0]) return cached[0];
  const raw = await env.PRODUCT_DB.prepare(`SELECT payload_json FROM marketplace_ranking_cache WHERE marketplace_id='HOSHILU' AND category_id=?1 AND ranking_type='PICK'`)
    .bind(productReelCacheId(date)).first().catch(() => null);
  try { return raw?.payload_json ? JSON.parse(raw.payload_json)[0] || null : null; } catch { return null; }
}

async function latestObservation(env, recordKey) {
  return env.PRODUCT_DB.prepare(`SELECT marketplace,price,observed_date FROM price_observations WHERE record_key=?1 AND price>0
    ORDER BY observed_date DESC,observed_at DESC LIMIT 1`).bind(recordKey).first().catch(() => null);
}

// リールの 0 秒の画（正方形に切り出したもの）。作る時に R2 の reels/product/<YYYYMMDD>-cover.jpg に置く（scripts/product-reel.mjs）
export const reelCoverKey = (date) => `reels/product/${String(date).replaceAll('-', '')}-cover.jpg`;
export const reelCoverUrl = (date) => `https://hoshilu.app/social/${reelCoverKey(date)}`;

// 2026-12-19 大隆さん「ホシル内のここでもリール再生ボタン押したら再生できるようにして」: 棚でそのまま見られるよう、公開した動画の URL を渡す
const REEL_VIDEO_URL = /^https:\/\/hoshilu\.app\/social\/reels\/product\/\d{8}\.mp4$/u;
export function reelShelfItem({ pick, date, observation = null, hasCover = false, videoUrl = '' }) {
  const key = String(pick?.record_key || '');
  if (!pick || !KEY_PATTERN.test(key)) return null;
  const photo = httpsImage(pick.photo_url || pick.image_url);
  if (!photo && !hasCover) return null;
  const observed = Number(observation?.price) > 0;
  const price = Math.round(Number(observed ? observation.price : pick.price) || 0);
  if (!(price > 0)) return null;
  const marketplace = observed ? String(observation.marketplace || '') : String(pick.marketplace || pick.offers?.[0]?.marketplace || '');
  const stamp = date.replaceAll('-', '');
  const params = new URLSearchParams({ key, utm_source: 'hoshilu', utm_medium: 'home_reel_shelf', utm_content: stamp });
  return {
    date,
    record_key: key,
    // 商品の種類は指名の検索語から（12/19: 前に置いた「セラミックヒーター人感センサ」のように途中で切れた名前を出さない）
    name: String((pick.query ? productReelLabel(pick.query) : '') || pick.label || pick.product_name || '').slice(0, 40),
    genre: reelShelfGenre(`${pick.product_name || ''} ${pick.query || ''}`),
    price,
    mall: MALL_LABEL[marketplace] || String(pick.marketplace_label || ''),
    checked: `${md(observed ? observation.observed_date : (pick.checked_on || date))} 確認`,
    cover_url: hasCover ? reelCoverUrl(date) : '',
    photo_url: photo,
    video_url: REEL_VIDEO_URL.test(String(videoUrl || '')) ? String(videoUrl) : '',
    href: `/product?${params}`
  };
}

export async function loadHomeReelShelf(env, { limit = HOME_REEL_SHELF_LIMIT } = {}) {
  if (!env?.PRODUCT_DB) return [];
  const rows = await env.PRODUCT_DB.prepare(`SELECT post_id,creative_asset_id,published_at,ai_generated,media_url FROM social_post_queue
    WHERE campaign_id=?1 AND platform='INSTAGRAM' AND content_format='REEL' AND status='PUBLISHED' AND external_post_id<>''
    ORDER BY published_at DESC LIMIT 20`).bind(PRODUCT_REEL.campaign).all().catch(() => ({ results: [] }));
  const items = [];
  const seen = new Set();
  for (const row of rows.results || []) {
    if (items.length >= limit) break;
    const date = dateFromRow(row);
    if (!date) continue;
    const pick = await loadProductReelPick(env, date);
    const key = String(pick?.record_key || '');
    if (!key || seen.has(key)) continue;
    const [observation, cover] = await Promise.all([
      latestObservation(env, key),
      env.SOCIAL_MEDIA_BUCKET?.head(reelCoverKey(date)).catch(() => null) ?? null
    ]);
    const item = reelShelfItem({ pick, date, observation, hasCover: Boolean(cover), videoUrl: row.media_url });
    if (!item) continue;
    seen.add(key);
    items.push({ ...item, ai_generated: Number(row.ai_generated) === 1 });
  }
  return items;
}

// 棚の下の一言。AI 女優の画を使った紹介がある時だけ AI の表記を入れる（0 円版だけの日に AI と書かない）
export function reelShelfNote(items = []) {
  return ['InstagramのリールでHOSHILUが紹介した商品です。',
    items.some((item) => item.ai_generated) ? '紹介動画はAI生成・AI加工映像です。' : '',
    // 12/20 仮想100人テスト: 送料は商品ページの表記（送料込み／未確認）とそろえる
    '価格は変わります。送料は商品ページで確認できます。'].join('');
}

export async function handleHomeReelShelfRoute(request, env) {
  const url = new URL(request.url);
  if (url.pathname !== HOME_REEL_SHELF_PATH) return null;
  if (request.method !== 'GET') return new Response('method not allowed', { status: 405, headers: { allow: 'GET' } });
  const items = await loadHomeReelShelf(env).catch(() => []);
  return Response.json({ ok: items.length > 0, items, note: reelShelfNote(items) }, { headers: { 'cache-control': 'public, max-age=300', 'x-robots-tag': 'noindex' } });
}
