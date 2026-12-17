// 2026-12-11 大隆さん決定「SNSでたいせつなのは、リール投稿。リール投稿しかフォロワー以外にたくさん閲覧してもらえない。
// リール動画を生成したり、フィード投稿と織り交ぜながら…リール投稿が7割、フィード投稿が3割。＋ストーリーズ」。
// 選んだ形: 無料の自動動画（費用 0）・投稿数は今のまま置き換え（週 10 本前後）・ストーリーズは 1 日 1 本。
//
// 1. カルーセル → リール: Instagram のカルーセル行のうち、同じ画像の組から作った縦動画（reel）が R2 にあれば、
//    投稿の時にリール（REELS）で出す。動画は GitHub の画像づくり（build-social-carousels.yml → scripts/build-slide-reels.mjs）が
//    ffmpeg で作り、R2（hoshilu-social-media）の reels/ に置く。動画が無い日・失敗した日は今までどおりカルーセルで出す（止めない）。
//    Amazon 紹介（amazon_picks_instagram）は別の仕組みで日曜だけリールにしているので、ここでは変えない（フィード 3 本はここ）。
// 2. ストーリーズ: 毎日 19:00 JST に 1 本。その日の値下がりの撮影（screens/<日>/drops）の動画、無ければ 1 枚目の画像。
//    撮影が無い日は買い物ノートの値下がり画像（carousel/user-media-price-drops/1.jpg）。
// 動画・画像は公開済みの物（自社の画面・自社で描いた画像）だけ。D1 の投稿行は Worker 自身が足す（INSERT OR IGNORE）。

const ORIGIN = 'https://hoshilu.app';
const REEL_ROUTE = /^\/social\/reels\/((?:carousel|screens|product)\/[A-Za-z0-9][A-Za-z0-9_-]*(?:\/[A-Za-z0-9][A-Za-z0-9_-]*){0,3})\.mp4$/u;
// 2026-12-18 トップの「Instagramで紹介中」の棚: 商品紹介リールの 0 秒の画（正方形の jpg）も同じ R2 から返す
const REEL_COVER_ROUTE = /^\/social\/(reels\/product\/\d{8}-cover\.jpg)$/u;
const SLIDE_URL = /^https:\/\/hoshilu\.app\/social\/(carousel|screens)\/((?:[A-Za-z0-9][A-Za-z0-9_-]*\/){1,4})(\d{1,2})\.jpg$/u;
export const REEL_EXCLUDED_CAMPAIGNS = Object.freeze(['amazon_picks_instagram']);

export const DAILY_STORY = Object.freeze({
  campaign_id: 'hoshilu-daily-story',
  content_id: 'daily-story',
  publish_utc: '10:00', // 19:00 JST（20:00 の投稿の前に）
  start_jst: '2026-12-12',
  days_ahead: 2,
  fallback_image: `${ORIGIN}/social/carousel/user-media-price-drops/1.jpg`
});

// 画像の組（同じフォルダの 1.jpg, 2.jpg …）から R2 の動画のキーを決める。組が揃っていなければ ''。
export function slideReelKey(urls = []) {
  const list = Array.isArray(urls) ? urls : [];
  if (list.length < 2) return '';
  let root = '';
  let dir = '';
  for (const raw of list) {
    const match = SLIDE_URL.exec(String(raw || ''));
    if (!match) return '';
    if (dir && (match[1] !== root || match[2] !== dir)) return '';
    root = match[1];
    dir = match[2];
  }
  return `reels/${root}/${dir.replace(/\/$/u, '')}.mp4`;
}

export function reelPublicUrl(key) {
  return `${ORIGIN}/social/${key}`;
}

export function slideReelsEnabled(env = {}) {
  return env.INSTAGRAM_SLIDE_REELS_ENABLED !== 'false';
}

// 投稿の時に呼ぶ: リールで出せるなら動画の URL、出せなければ ''。
export async function findSlideReel(post, urls, env = {}) {
  if (!slideReelsEnabled(env) || !env.SOCIAL_MEDIA_BUCKET) return '';
  if (REEL_EXCLUDED_CAMPAIGNS.includes(String(post?.campaign_id || ''))) return '';
  const key = slideReelKey(urls);
  if (!key) return '';
  try {
    const head = await env.SOCIAL_MEDIA_BUCKET.head(key);
    return head ? reelPublicUrl(key) : '';
  } catch {
    return '';
  }
}

// カルーセル用の本文には「スワイプ」の案内がある。リールでは自動で切り替わるので言い換える。
export function reelCaption(caption) {
  return String(caption || '')
    .replace(/(?:左に)?スワイプして(?:見てね|ね|みてね|チェック)?\s*[→👉➡️]*/gu, '最後まで見てね ')
    .replace(/\s+\n/gu, '\n')
    .trim();
}

function jstDateKey(date) {
  const shifted = new Date(date.getTime() + 9 * 60 * 60 * 1000);
  return `${shifted.getUTCFullYear()}${String(shifted.getUTCMonth() + 1).padStart(2, '0')}${String(shifted.getUTCDate()).padStart(2, '0')}`;
}

export function dailyStoryPost(dateKey) {
  const iso = `${dateKey.slice(0, 4)}-${dateKey.slice(4, 6)}-${dateKey.slice(6, 8)}`;
  return {
    post_id: `hoshilu-instagram-story-${dateKey}`,
    platform: 'INSTAGRAM',
    campaign_id: DAILY_STORY.campaign_id,
    content_id: DAILY_STORY.content_id,
    // ストーリーズは本文を送らない（API が受け付けない）。行の検査用の短い説明だけ。
    caption: '今日の値下がり（ストーリーズ）',
    link: '',
    media_url: `${ORIGIN}/social/screens/${dateKey}/drops/1.jpg`,
    scheduled_at: `${iso}T${DAILY_STORY.publish_utc}:00.000Z`,
    jst_publish_date: iso
  };
}

// 今日と明日（JST）のストーリーズの行を足す。予約の 10 分前を過ぎた日は足さない。
export async function seedDailyInstagramStory(env, now = new Date()) {
  if (!env?.PRODUCT_DB || env.INSTAGRAM_DAILY_STORY_ENABLED === 'false') return { enabled: false, inserted: 0 };
  let inserted = 0;
  const results = [];
  for (let offset = 0; offset < DAILY_STORY.days_ahead; offset += 1) {
    const dateKey = jstDateKey(new Date(now.getTime() + offset * 24 * 60 * 60 * 1000));
    const post = dailyStoryPost(dateKey);
    if (post.jst_publish_date < DAILY_STORY.start_jst) { results.push({ date: dateKey, reason: 'before_start' }); continue; }
    if (now.getTime() > Date.parse(post.scheduled_at) - 10 * 60 * 1000) { results.push({ date: dateKey, reason: 'too_late' }); continue; }
    const at = now.toISOString();
    const result = await env.PRODUCT_DB.prepare(`INSERT OR IGNORE INTO social_post_queue
        (post_id,platform,campaign_id,content_id,caption,link,media_url,scheduled_at,status,affiliate,external_post_id,last_error,approved_at,published_at,
         created_at,updated_at,platform_job_id,creative_asset_id,content_format,creative_policy,jst_publish_date,ai_generated,crosspost_group_id,media_urls)
        VALUES (?1,'INSTAGRAM',?2,?3,?4,'',?5,?6,'APPROVED',0,'','',?7,'',?7,?7,'','','STORY','',?8,0,'','')`)
      .bind(post.post_id, post.campaign_id, post.content_id, post.caption, post.media_url, post.scheduled_at, at, post.jst_publish_date).run();
    const changes = Number(result?.meta?.changes || 0);
    inserted += changes;
    results.push({ date: dateKey, post_id: post.post_id, inserted: changes });
  }
  return { enabled: true, inserted, results };
}

async function assetExists(env, url) {
  if (!env?.ASSETS) return true;
  try {
    const response = await env.ASSETS.fetch(new Request(url, { method: 'HEAD' }));
    return response.ok;
  } catch {
    return false;
  }
}

// ストーリーズを出す直前: その日の値下がりの動画 → 1 枚目の画像 → 買い物ノートの画像 の順に使える物を選ぶ。
export async function resolveStoryMedia(post, env = {}) {
  const mediaUrl = String(post?.media_url || '');
  if (String(post?.campaign_id || '') !== DAILY_STORY.campaign_id) return mediaUrl;
  const key = slideReelKey([mediaUrl, mediaUrl.replace(/\/1\.jpg$/u, '/2.jpg')]);
  if (key && slideReelsEnabled(env) && env.SOCIAL_MEDIA_BUCKET) {
    try {
      if (await env.SOCIAL_MEDIA_BUCKET.head(key)) return reelPublicUrl(key);
    } catch {}
  }
  if (mediaUrl && await assetExists(env, mediaUrl)) return mediaUrl;
  return DAILY_STORY.fallback_image;
}

async function reelCoverResponse(request, env, key) {
  if (!['GET', 'HEAD'].includes(request.method)) return new Response('method not allowed', { status: 405, headers: { allow: 'GET, HEAD' } });
  if (!env.SOCIAL_MEDIA_BUCKET) return new Response('unavailable', { status: 503, headers: { 'cache-control': 'no-store' } });
  const object = await (request.method === 'HEAD' ? env.SOCIAL_MEDIA_BUCKET.head(key) : env.SOCIAL_MEDIA_BUCKET.get(key)).catch(() => null);
  if (!object) return new Response('not found', { status: 404, headers: { 'cache-control': 'no-store' } });
  const headers = new Headers({ 'content-type': 'image/jpeg', 'cache-control': 'public, max-age=86400', 'x-content-type-options': 'nosniff' });
  if (object.httpEtag) headers.set('etag', object.httpEtag);
  if (Number.isSafeInteger(Number(object.size))) headers.set('content-length', String(object.size));
  return new Response(request.method === 'HEAD' ? null : object.body, { headers });
}

// GET/HEAD /social/reels/<carousel|screens>/<…>.mp4: 自動で作った縦動画を R2 から返す（Instagram が取りに来る）。
export async function handleSlideReelRoute(request, env = {}) {
  let url;
  try { url = new URL(request.url); } catch { return null; }
  const cover = REEL_COVER_ROUTE.exec(url.pathname);
  if (cover) return reelCoverResponse(request, env, cover[1]);
  const match = REEL_ROUTE.exec(url.pathname);
  if (!match) return null;
  if (!['GET', 'HEAD'].includes(request.method)) {
    return new Response('method not allowed', { status: 405, headers: { allow: 'GET, HEAD' } });
  }
  if (!env.SOCIAL_MEDIA_BUCKET) return new Response('unavailable', { status: 503, headers: { 'cache-control': 'no-store' } });
  const key = `reels/${match[1]}.mp4`;
  let object;
  try {
    object = request.method === 'HEAD'
      ? await env.SOCIAL_MEDIA_BUCKET.head(key)
      : await env.SOCIAL_MEDIA_BUCKET.get(key, { range: request.headers });
  } catch {
    return new Response('range not satisfiable', { status: 416, headers: { 'content-range': 'bytes */*' } });
  }
  if (!object) return new Response('not found', { status: 404, headers: { 'cache-control': 'no-store' } });
  const headers = new Headers({
    'content-type': 'video/mp4',
    'accept-ranges': 'bytes',
    'cache-control': 'public, max-age=600',
    'x-content-type-options': 'nosniff'
  });
  if (object.httpEtag) headers.set('etag', object.httpEtag);
  const size = Number(object.size);
  const range = object.range;
  if (request.method === 'GET' && request.headers.has('range') && range && Number.isSafeInteger(range.offset) && Number.isSafeInteger(range.length) && Number.isSafeInteger(size)) {
    headers.set('content-range', `bytes ${range.offset}-${range.offset + range.length - 1}/${size}`);
    headers.set('content-length', String(range.length));
    return new Response(object.body, { status: 206, headers });
  }
  if (Number.isSafeInteger(size)) headers.set('content-length', String(size));
  return new Response(request.method === 'HEAD' ? null : object.body, { status: 200, headers });
}
