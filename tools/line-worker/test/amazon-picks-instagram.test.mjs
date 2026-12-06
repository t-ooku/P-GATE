import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AMAZON_PICKS_ITEM_COPY,
  AMAZON_PICKS_IG_BANNED,
  amazonPicksIgDateKeys,
  amazonPicksInstagramQa,
  amazonPicksSlides,
  buildAmazonPicksInstagramPost,
  seedAmazonPicksInstagram
} from '../src/amazon-picks-instagram.mjs';
import { AMAZON_ASSOCIATE_NOTE, AMAZON_PICKS_THEMES } from '../src/amazon-picks-page.mjs';
import { amazonPicksSlideHtml } from '../scripts/social-amazon-picks.mjs';

const NOW = new Date('2026-12-06T05:00:00Z'); // 12/6（日）14:00 JST

test('投稿日は 火・木・金・日（JST）だけ、初回の日より前は作らない', () => {
  assert.deepEqual(amazonPicksIgDateKeys(NOW), ['20261206', '20261208', '20261210', '20261211', '20261213']);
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
    20261208: { theme_id: amazonPicksSlides('20261208').theme_id, files },
    20261210: { theme_id: 'other', files },
    20261211: { theme_id: amazonPicksSlides('20261211').theme_id, files: files.slice(0, 4) }
  });
  const late = new Date('2026-12-06T11:25:00Z'); // 12/6 20:25 JST
  const result = await seedAmazonPicksInstagram(env, late);
  const byDate = Object.fromEntries(result.results.map((r) => [r.date, r]));
  assert.equal(byDate['20261206'].reason, 'too_late');
  assert.equal(byDate['20261208'].inserted, 1);
  assert.equal(byDate['20261210'].reason, 'theme_mismatch');
  assert.equal(byDate['20261211'].reason, 'no_images');
  assert.equal(byDate['20261213'].reason, 'no_images');
  assert.equal(env.runs.length, 1);
  assert.match(env.runs[0].sql, /INSERT OR IGNORE INTO social_post_queue/u);
  assert.equal(env.runs[0].args[0], 'hoshilu-instagram-amazon-picks-20261208');
  assert.equal(await seedAmazonPicksInstagram({ ...env, AMAZON_PICKS_INSTAGRAM_ENABLED: 'false' }, late).then((r) => r.enabled), false);
});
