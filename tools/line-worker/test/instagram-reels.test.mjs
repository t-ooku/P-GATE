// 2026-12-11 大隆さん決定「リール 7 割・フィード 3 割＋ストーリーズ」（無料の自動動画・投稿数は今のまま・ストーリーズ 1 日 1 本）。
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  DAILY_STORY, REEL_EXCLUDED_CAMPAIGNS, dailyStoryPost, findSlideReel, handleSlideReelRoute, reelCaption, reelPublicUrl,
  resolveStoryMedia, seedDailyInstagramStory, slideReelKey
} from '../src/instagram-reels.mjs';
import { publishSocialPost } from '../src/social-publisher.mjs';
import { collectSlideSets, pruneState, reelSeconds, slideReelFfmpegArgs } from '../scripts/build-slide-reels.mjs';

const carousel = (dir, n = 4) => Array.from({ length: n }, (_, i) => `https://hoshilu.app/social/carousel/${dir}/${i + 1}.jpg`);
const bucketWith = (keys) => ({
  async head(key) { return keys.includes(key) ? { key, size: 100 } : null; },
  async get(key) { return keys.includes(key) ? { key, size: 10, body: 'video', httpEtag: '"e"' } : null; }
});

test('画像の組から動画のキーを決める（同じフォルダの組だけ。自サイトの画像だけ）', () => {
  assert.equal(slideReelKey(carousel('fun-aruaru-sale')), 'reels/carousel/fun-aruaru-sale.mp4');
  assert.equal(slideReelKey(['https://hoshilu.app/social/screens/20261211/drops/1.jpg', 'https://hoshilu.app/social/screens/20261211/drops/2.jpg']),
    'reels/screens/20261211/drops.mp4');
  assert.equal(slideReelKey(carousel('seller1980-30d-autorenew-20260927/seller-demand-visible')), 'reels/carousel/seller1980-30d-autorenew-20260927/seller-demand-visible.mp4');
  assert.equal(slideReelKey([...carousel('a', 2), 'https://hoshilu.app/social/carousel/b/3.jpg']), '');
  assert.equal(slideReelKey(['https://evil.example/social/carousel/a/1.jpg', 'https://evil.example/social/carousel/a/2.jpg']), '');
  assert.equal(slideReelKey(carousel('a', 1)), '');
  assert.equal(reelPublicUrl('reels/carousel/a.mp4'), 'https://hoshilu.app/social/reels/carousel/a.mp4');
});

test('リールで出すのは動画がある時だけ。Amazon 紹介は変えない・止める設定で止まる', async () => {
  const urls = carousel('fun-aruaru-sale');
  const env = { SOCIAL_MEDIA_BUCKET: bucketWith(['reels/carousel/fun-aruaru-sale.mp4']) };
  assert.equal(await findSlideReel({ campaign_id: 'hoshilu-carousel-v3' }, urls, env), 'https://hoshilu.app/social/reels/carousel/fun-aruaru-sale.mp4');
  assert.equal(await findSlideReel({ campaign_id: 'hoshilu-carousel-v3' }, carousel('other'), env), '');
  assert.ok(REEL_EXCLUDED_CAMPAIGNS.includes('amazon_picks_instagram'));
  assert.equal(await findSlideReel({ campaign_id: 'amazon_picks_instagram' }, urls, env), '');
  assert.equal(await findSlideReel({ campaign_id: 'hoshilu-carousel-v3' }, urls, { ...env, INSTAGRAM_SLIDE_REELS_ENABLED: 'false' }), '');
  assert.equal(await findSlideReel({ campaign_id: 'hoshilu-carousel-v3' }, urls, {}), '');
});

test('リールの本文は「スワイプ」の案内を言い換える', () => {
  assert.equal(reelCaption('3 つ集めました。スワイプして見てね →\n保存してね'), '3 つ集めました。最後まで見てね\n保存してね');
  assert.equal(reelCaption('そのまま'), 'そのまま');
});

function instagramFetch(calls) {
  return async (url, options = {}) => {
    if (url.endsWith('/123/media')) {
      const payload = JSON.parse(options.body);
      calls.push(payload);
      if (payload.is_carousel_item) return Response.json({ id: `child-${calls.length}` });
      return Response.json({ id: payload.media_type === 'REELS' ? 'reel-1' : 'parent-1' });
    }
    if (/\/(reel-1|parent-1|story-1)\?fields=status_code/u.test(url)) return Response.json({ status_code: 'FINISHED' });
    if (url.endsWith('/123/media_publish')) return Response.json({ id: 'ig-1' });
    return Response.json({}, { status: 404 });
  };
}

test('カルーセルの行は、動画があればリールで出して形式を REEL に記録する（無ければカルーセルのまま）', async () => {
  const base = {
    platform: 'INSTAGRAM', campaign_id: 'hoshilu-carousel-v3', content_id: 'carousel-fun-aruaru-sale',
    caption: 'セールあるある。スワイプして見てね →', link: 'https://hoshilu.app/', media_url: '', media_urls: carousel('fun-aruaru-sale'), status: 'APPROVED'
  };
  const env = { INSTAGRAM_ACCESS_TOKEN: 'token', INSTAGRAM_ACCOUNT_ID: '123', INSTAGRAM_POLL_DELAY_MS: 0,
    SOCIAL_MEDIA_BUCKET: bucketWith(['reels/carousel/fun-aruaru-sale.mp4']) };
  const calls = [];
  const formats = [];
  const jobs = [];
  const id = await publishSocialPost(base, env, instagramFetch(calls), { onJobCreated: (v) => jobs.push(v), onFormat: (f) => formats.push(f) });
  assert.equal(id, 'ig-1');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].media_type, 'REELS');
  assert.equal(calls[0].video_url, 'https://hoshilu.app/social/reels/carousel/fun-aruaru-sale.mp4');
  assert.equal(calls[0].share_to_feed, true);
  assert.doesNotMatch(calls[0].caption, /スワイプ/u);
  assert.deepEqual(formats, ['REEL']);
  assert.deepEqual(jobs, ['reel-1']);

  const carouselCalls = [];
  await publishSocialPost(base, { ...env, SOCIAL_MEDIA_BUCKET: bucketWith([]) }, instagramFetch(carouselCalls));
  assert.equal(carouselCalls.at(-1).media_type, 'CAROUSEL');
  assert.equal(carouselCalls.length, 5);

  // 途中まで作った容器がある時は作り直さない（リールにも切り替えない）
  const resumeCalls = [];
  await publishSocialPost({ ...base, platform_job_id: 'parent-1' }, env, instagramFetch(resumeCalls));
  assert.equal(resumeCalls.length, 0);

  // Amazon 紹介のカルーセルはリールにしない（フィード 3 本の枠）
  const picksCalls = [];
  await publishSocialPost({ ...base, campaign_id: 'amazon_picks_instagram', media_urls: carousel('x', 5).map((u) => u.replace('/carousel/x/', '/screens/amazon-picks/20261212/')) },
    { ...env, SOCIAL_MEDIA_BUCKET: bucketWith(['reels/screens/amazon-picks/20261212.mp4']) }, instagramFetch(picksCalls));
  assert.equal(picksCalls.at(-1).media_type, 'CAROUSEL');
});

test('ストーリーズ: 毎日 19:00 JST の行（今日・明日、開始日から、予約 10 分前を過ぎた日は足さない）', async () => {
  const post = dailyStoryPost('20261212');
  assert.equal(post.post_id, 'hoshilu-instagram-story-20261212');
  assert.equal(post.scheduled_at, '2026-12-12T10:00:00.000Z');
  assert.equal(post.media_url, 'https://hoshilu.app/social/screens/20261212/drops/1.jpg');
  assert.match(post.content_id, /(?:^|[-_])story(?:$|[-_])/iu);
  const rows = [];
  const env = { PRODUCT_DB: { prepare(sql) { assert.match(sql, /INSERT OR IGNORE INTO social_post_queue/u); assert.match(sql, /'STORY'/u); return { bind(...v) { return { async run() { rows.push(v); return { meta: { changes: 1 } }; } }; } }; } } };
  const before = await seedDailyInstagramStory(env, new Date('2026-12-11T05:00:00Z'));
  assert.deepEqual(before.results.map((r) => r.reason || r.inserted), ['before_start', 1]);
  rows.length = 0;
  const late = await seedDailyInstagramStory(env, new Date('2026-12-12T09:55:00Z'));
  assert.deepEqual(late.results.map((r) => r.reason || r.inserted), ['too_late', 1]);
  assert.equal(rows[0][0], 'hoshilu-instagram-story-20261213');
  assert.deepEqual(await seedDailyInstagramStory({ ...env, INSTAGRAM_DAILY_STORY_ENABLED: 'false' }), { enabled: false, inserted: 0 });
});

test('ストーリーズの中身は 値下がりの動画 → 1 枚目の画像 → 買い物ノートの画像 の順', async () => {
  const post = { ...dailyStoryPost('20261212') };
  const assetsOk = { async fetch() { return new Response(null, { status: 200 }); } };
  const assetsMissing = { async fetch() { return new Response(null, { status: 404 }); } };
  assert.equal(await resolveStoryMedia(post, { SOCIAL_MEDIA_BUCKET: bucketWith(['reels/screens/20261212/drops.mp4']), ASSETS: assetsOk }),
    'https://hoshilu.app/social/reels/screens/20261212/drops.mp4');
  assert.equal(await resolveStoryMedia(post, { SOCIAL_MEDIA_BUCKET: bucketWith([]), ASSETS: assetsOk }), post.media_url);
  assert.equal(await resolveStoryMedia(post, { SOCIAL_MEDIA_BUCKET: bucketWith([]), ASSETS: assetsMissing }), DAILY_STORY.fallback_image);
});

test('ストーリーズは STORIES で出す（動画なら video_url）', async () => {
  const calls = [];
  const fetchImpl = async (url, options = {}) => {
    if (url.endsWith('/123/media')) { calls.push(JSON.parse(options.body)); return Response.json({ id: 'story-1' }); }
    if (url.includes('/story-1?fields=status_code')) return Response.json({ status_code: 'FINISHED' });
    if (url.endsWith('/123/media_publish')) return Response.json({ id: 'ig-story' });
    return Response.json({}, { status: 404 });
  };
  const id = await publishSocialPost({ ...dailyStoryPost('20261212'), status: 'APPROVED' }, {
    INSTAGRAM_ACCESS_TOKEN: 'token', INSTAGRAM_ACCOUNT_ID: '123', INSTAGRAM_POLL_DELAY_MS: 0,
    SOCIAL_MEDIA_BUCKET: bucketWith(['reels/screens/20261212/drops.mp4'])
  }, fetchImpl);
  assert.equal(id, 'ig-story');
  assert.equal(calls[0].media_type, 'STORIES');
  assert.equal(calls[0].video_url, 'https://hoshilu.app/social/reels/screens/20261212/drops.mp4');
});

test('/social/reels/…mp4 は R2 から動画を返す（無ければ 404、関係ないパスは null）', async () => {
  const env = { SOCIAL_MEDIA_BUCKET: bucketWith(['reels/carousel/fun-aruaru-sale.mp4']) };
  const ok = await handleSlideReelRoute(new Request('https://hoshilu.app/social/reels/carousel/fun-aruaru-sale.mp4'), env);
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get('content-type'), 'video/mp4');
  assert.equal(await ok.text(), 'video');
  const head = await handleSlideReelRoute(new Request('https://hoshilu.app/social/reels/carousel/fun-aruaru-sale.mp4', { method: 'HEAD' }), env);
  assert.equal(head.status, 200);
  assert.equal((await handleSlideReelRoute(new Request('https://hoshilu.app/social/reels/carousel/missing.mp4'), env)).status, 404);
  assert.equal(await handleSlideReelRoute(new Request('https://hoshilu.app/social/reels/../secret.mp4'), env), null);
  assert.equal(await handleSlideReelRoute(new Request('https://hoshilu.app/media'), env), null);
  assert.equal((await handleSlideReelRoute(new Request('https://hoshilu.app/social/reels/carousel/a.mp4', { method: 'POST' }), env)).status, 405);
});

test('動画づくり: 組を集める（セラー向け・見本・Amazon 紹介は除く、撮影は今日・明日）・ffmpeg の引数・記録の整理', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'slide-reels-test-'));
  try {
    const put = async (dir, n) => { await mkdir(path.join(root, dir), { recursive: true }); for (let i = 1; i <= n; i += 1) await writeFile(path.join(root, dir, `${i}.jpg`), 'x'); };
    await put('carousel/fun-a', 4);
    await put('carousel/seller-old', 4);
    await put('carousel/user-one', 1);
    await put('screens/20261211/drops', 7);
    await put('screens/20261211/amazon-picks/20261211', 5);
    await put('screens/20261211/sample-drops-v4', 3);
    await put('screens/20261201/drops', 4);
    const sets = await collectSlideSets(root, new Date('2026-12-11T09:00:00Z'));
    assert.deepEqual(sets.map((s) => [s.key, s.frames.length]).sort(), [
      ['reels/carousel/fun-a.mp4', 4], ['reels/screens/20261211/drops.mp4', 7]
    ]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
  assert.equal(reelSeconds(4), 9.2);
  assert.equal(reelSeconds(2), 9);
  assert.equal(reelSeconds(10), 15);
  const args = slideReelFfmpegArgs(['1.jpg', '2.jpg', '3.jpg'], 'music.mp4', 'out.mp4');
  assert.ok(args.includes('-stream_loop'));
  const filter = args[args.indexOf('-filter_complex') + 1];
  assert.match(filter, /pad|overlay/u);
  assert.match(filter, /xfade/u);
  assert.equal(args.at(-1), 'out.mp4');
  assert.deepEqual(Object.keys(pruneState({ 'reels/screens/20261101/drops.mp4': 'a', 'reels/screens/20261210/drops.mp4': 'b', 'reels/carousel/fun-a.mp4': 'c' }, new Date('2026-12-11T00:00:00Z'))).sort(),
    ['reels/carousel/fun-a.mp4', 'reels/screens/20261210/drops.mp4']);
});
