import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AMAZON_PICKS_ITEM_COPY,
  AMAZON_PICKS_IG_BANNED,
  amazonPicksIgDateKeys,
  amazonPicksInstagramQa,
  amazonPicksSlides,
  buildAmazonPicksInstagramPost,
  isAmazonPicksReelDay,
  seedAmazonPicksInstagram
} from '../src/amazon-picks-instagram.mjs';
import { AMAZON_ASSOCIATE_NOTE, AMAZON_PICKS_THEMES } from '../src/amazon-picks-page.mjs';
import { amazonPicksReelFfmpegArgs, amazonPicksSlideHtml } from '../scripts/social-amazon-picks.mjs';

const NOW = new Date('2026-12-06T05:00:00Z'); // 12/6（日）14:00 JST

test('投稿日は 月・水・木・日（JST）だけ（火・金はリールの枠）、初回の日より前は作らない', () => {
  assert.deepEqual(amazonPicksIgDateKeys(NOW), ['20261206', '20261207', '20261209', '20261210', '20261213']);
  for (const key of amazonPicksIgDateKeys(NOW, 28)) {
    const day = new Date(Date.UTC(Number(key.slice(0, 4)), Number(key.slice(4, 6)) - 1, Number(key.slice(6, 8)))).getUTCDay();
    assert.ok(day !== 2 && day !== 5, `${key} は自動リールの枠（火・金）と重なる`);
  }
  assert.deepEqual(amazonPicksIgDateKeys(new Date('2026-12-01T00:00:00Z'), 3), []);
});

test('全テーマの全検索語に画像用の名前と一言があり、書かない言葉・価格・割引率を含まない', () => {
  for (const theme of AMAZON_PICKS_THEMES) {
    for (const query of theme.queries) {
      const copy = AMAZON_PICKS_ITEM_COPY[query];
      assert.ok(copy, `copy missing: ${query}`);
      assert.ok(copy.label.length <= 11, copy.label);
      assert.doesNotMatch(`${copy.label} ${copy.line}`, AMAZON_PICKS_IG_BANNED);
      assert.doesNotMatch(`${copy.label} ${copy.line}`, /\d+\s?[%％]|円|¥/u);
    }
  }
});

test('投稿は PR 表記・アソシエイトの一文・プロフィールの案内つきで、自動 QA に通る（今後 60 日分）', () => {
  for (let d = 0; d < 60; d += 1) {
    const now = new Date(NOW.getTime() + d * 86400000);
    for (const key of amazonPicksIgDateKeys(now, 1)) {
      const post = buildAmazonPicksInstagramPost(key);
      assert.deepEqual(amazonPicksInstagramQa(post, key), [], key);
      assert.match(post.caption, /^PR\s*[|｜]/u);
      assert.ok(post.caption.includes(AMAZON_ASSOCIATE_NOTE));
      assert.doesNotMatch(post.caption, /#Qoo10|#SHEIN|#購入品紹介|ほしい.{0,10}コメント/u);
      assert.ok((post.caption.match(/#[\p{L}\p{N}_ー]+/gu) || []).length <= 5);
      assert.equal(post.scheduled_at, `${key.slice(0, 4)}-${key.slice(4, 6)}-${key.slice(6, 8)}T11:30:00.000Z`);
      assert.equal(post.affiliate, true);
    }
  }
});

test('自動 QA は書かない言葉・価格・コメント→DM・PR 抜け・画像の枚数違いで落とす', () => {
  const key = '20261208';
  const post = buildAmazonPicksInstagramPost(key);
  assert.ok(amazonPicksInstagramQa({ ...post, caption: post.caption.replace(/^PR\s*[|｜]/u, '') }, key).includes('PR_LABEL_MISSING'));
  assert.ok(amazonPicksInstagramQa({ ...post, caption: `${post.caption} 使ってみた` }, key).includes('BANNED_WORD'));
  assert.ok(amazonPicksInstagramQa({ ...post, caption: `${post.caption} 1,980円` }, key).includes('PRICE_OR_RATE_IN_CAPTION'));
  assert.ok(amazonPicksInstagramQa({ ...post, caption: `${post.caption} 「ほしい」とコメントしてね` }, key).includes('COMMENT_DM_NOT_ALLOWED'));
  assert.ok(amazonPicksInstagramQa({ ...post, media_urls: '[]' }, key).includes('MEDIA_INVALID'));
  assert.ok(amazonPicksInstagramQa({ ...post, caption: post.caption.replace(AMAZON_ASSOCIATE_NOTE, '') }, key).includes('ASSOCIATE_NOTE_MISSING'));
});

test('画像は文字だけ（img・商品写真を使わない）で、1 枚目に PR、最後にアソシエイトの一文', () => {
  const slides = amazonPicksSlides('20261208');
  const html = [0, 1, 2, 3, 4].map((index) => amazonPicksSlideHtml(slides, index));
  for (const page of html) {
    assert.doesNotMatch(page, /<img|url\(/u);
    assert.match(page, /class="pr">PR</u);
  }
  assert.ok(html[0].includes(slides.scene));
  assert.ok(html[4].includes(AMAZON_ASSOCIATE_NOTE));
});

function fakeEnv(manifests) {
  const runs = [];
  return {
    runs,
    PRODUCT_DB: {
      prepare(sql) {
        return { bind(...args) { return { async run() { runs.push({ sql, args }); return { meta: { changes: 1 } }; } }; } };
      }
    },
    ASSETS: {
      async fetch(request) {
        const m = /amazon-picks\/(\d{8})\/manifest\.json$/u.exec(new URL(request.url).pathname);
        const body = m && manifests[m[1]];
        return body ? new Response(JSON.stringify(body)) : new Response('', { status: 404 });
      }
    }
  };
}

test('画像（5 枚・同じテーマ）がある日だけ APPROVED で積む。無い日・テーマ違い・予約 10 分前を過ぎた日は積まない', async () => {
  const files = ['1.jpg', '2.jpg', '3.jpg', '4.jpg', '5.jpg'];
  const env = fakeEnv({
    20261206: { theme_id: amazonPicksSlides('20261206').theme_id, files },
    20261207: { theme_id: amazonPicksSlides('20261207').theme_id, files },
    20261210: { theme_id: 'other', files },
    20261209: { theme_id: amazonPicksSlides('20261209').theme_id, files: files.slice(0, 4) }
  });
  const late = new Date('2026-12-06T11:25:00Z'); // 12/6 20:25 JST
  const result = await seedAmazonPicksInstagram(env, late);
  const byDate = Object.fromEntries(result.results.map((r) => [r.date, r]));
  assert.equal(byDate['20261206'].reason, 'too_late');
  assert.equal(byDate['20261207'].inserted, 1);
  assert.equal(byDate['20261210'].reason, 'theme_mismatch');
  assert.equal(byDate['20261209'].reason, 'no_images');
  assert.equal(byDate['20261213'].reason, 'no_images');
  assert.equal(env.runs.length, 1);
  assert.match(env.runs[0].sql, /INSERT OR IGNORE INTO social_post_queue/u);
  assert.equal(env.runs[0].args[0], 'hoshilu-instagram-amazon-picks-20261207');
  assert.equal(await seedAmazonPicksInstagram({ ...env, AMAZON_PICKS_INSTAGRAM_ENABLED: 'false' }, late).then((r) => r.enabled), false);
});

test('リール: 日曜（12/20 から）で reel.mp4 ができた日だけ REEL で積み、できなかった日・リールの日でない日はカルーセル', async () => {
  assert.equal(isAmazonPicksReelDay('20261213'), false); // 既にカルーセルで予約済みの回は変えない
  assert.equal(isAmazonPicksReelDay('20261220'), true);
  assert.equal(isAmazonPicksReelDay('20261217'), false);
  const files = ['1.jpg', '2.jpg', '3.jpg', '4.jpg', '5.jpg'];
  const env = fakeEnv({
    20261217: { theme_id: amazonPicksSlides('20261217').theme_id, files, reel: 'reel.mp4' },
    20261220: { theme_id: amazonPicksSlides('20261220').theme_id, files, reel: 'reel.mp4' },
    20261221: { theme_id: amazonPicksSlides('20261221').theme_id, files }
  });
  const now = new Date('2026-12-17T00:00:00Z');
  const result = await seedAmazonPicksInstagram(env, now);
  const byDate = Object.fromEntries(result.results.map((r) => [r.date, r]));
  assert.equal(byDate['20261217'].format, 'IMAGE');
  assert.equal(byDate['20261220'].format, 'REEL');
  const reelRun = env.runs.find((r) => r.args[0] === 'hoshilu-instagram-amazon-picks-20261220');
  assert.equal(reelRun.args[8], '');
  assert.equal(reelRun.args[9], 'https://hoshilu.app/social/screens/amazon-picks/20261220/reel.mp4');
  assert.equal(reelRun.args[10], 'REEL');
  const imageRun = env.runs.find((r) => r.args[0] === 'hoshilu-instagram-amazon-picks-20261217');
  assert.equal(JSON.parse(imageRun.args[8]).length, 5);
  assert.equal(imageRun.args[9], '');
  assert.equal(imageRun.args[10], 'IMAGE');
  // 動画が無い日曜はカルーセル
  const env2 = fakeEnv({ 20261220: { theme_id: amazonPicksSlides('20261220').theme_id, files, reel_skipped: 'FFMPEG_UNAVAILABLE' } });
  const r2 = await seedAmazonPicksInstagram(env2, now);
  assert.equal(r2.results.find((r) => r.date === '20261220').format, 'IMAGE');
});

test('リールの投稿も同じ QA（PR・アソシエイト・プロフィール）に通り、動画の URL 違い・画像との混在は落とす', () => {
  const post = buildAmazonPicksInstagramPost('20261220', { reel: true });
  assert.equal(post.content_format, 'REEL');
  assert.deepEqual(amazonPicksInstagramQa(post, '20261220'), []);
  assert.deepEqual(amazonPicksInstagramQa({ ...post, media_url: 'https://hoshilu.app/x.mp4' }, '20261220'), ['MEDIA_INVALID']);
  assert.deepEqual(amazonPicksInstagramQa({ ...post, media_urls: JSON.stringify(['a.jpg']) }, '20261220'), ['MEDIA_INVALID']);
  // リールの日でない日に reel を頼んでもカルーセル
  assert.equal(buildAmazonPicksInstagramPost('20261218', { reel: true }).content_format, 'IMAGE');
});

test('リールの画像 1 枚目は「スワイプ」ではなく続けて見せる言い方、ffmpeg は 9 秒・1080×1920・音つき', () => {
  const slides = amazonPicksSlides('20261220');
  assert.match(amazonPicksSlideHtml(slides, 0), /スワイプ/u);
  assert.doesNotMatch(amazonPicksSlideHtml(slides, 0, { reel: true }), /スワイプ/u);
  const args = amazonPicksReelFfmpegArgs(['1.jpg', '2.jpg', '3.jpg', '4.jpg', '5.jpg'], 'm.mp4', 'out.mp4');
  const filter = args[args.indexOf('-filter_complex') + 1];
  assert.match(filter, /pad=1080:1920/u);
  assert.equal((filter.match(/xfade/gu) || []).length, 4);
  assert.match(filter, /\[5:a\]atrim=0:9/u);
  assert.equal(args[args.indexOf('-t', args.indexOf('-filter_complex')) + 1], '9');
  assert.equal(args.at(-1), 'out.mp4');
});
