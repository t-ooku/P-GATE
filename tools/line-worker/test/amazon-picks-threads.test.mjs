import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AMAZON_PICKS_THREADS_THEMES,
  amazonPicksThreadsQa,
  amazonPicksThreadsThemesFor,
  buildAmazonPicksThreadsDrafts,
  amazonPicksSearchQuery,
  shortSearchRedirect
} from '../src/amazon-picks-threads.mjs';
import { normalizeSocialPost } from '../src/social-publisher.mjs';

test('Amazon 紹介の Threads は 12/12 分から（Cowork が入れた 12/5〜12/11 の行には触れない）', () => {
  const drafts = buildAmazonPicksThreadsDrafts(new Date('2026-12-05T11:00:00Z'), 14);
  assert.equal(drafts[0].post_id, 'hoshilu-threads-amazon-picks-2026-12-12');
  assert.ok(drafts.every((draft) => draft.post_id >= 'hoshilu-threads-amazon-picks-2026-12-12'));
  assert.equal(drafts.length, 7); // 12/12〜12/18
});

test('毎日 21:30 JST・1 日 1 本・APPROVED・affiliate・campaign amazon_picks_threads', () => {
  const drafts = buildAmazonPicksThreadsDrafts(new Date('2026-12-12T00:00:00Z'), 14);
  assert.equal(drafts.length, 14);
  assert.equal(drafts[0].scheduled_at, '2026-12-12T12:30:00.000Z');
  assert.equal(new Set(drafts.map((d) => d.post_id)).size, 14);
  for (const draft of drafts) {
    assert.equal(draft.platform, 'THREADS');
    assert.equal(draft.status, 'APPROVED');
    assert.equal(draft.affiliate, true);
    assert.equal(draft.campaign_id, 'amazon_picks_threads');
    assert.match(draft.scheduled_at, /T12:30:00\.000Z$/);
  }
  // 季節の物が増減しない 12/12〜12/19 の 8 日は全部違うテーマ
  assert.equal(new Set(drafts.slice(0, 8).map((d) => d.content_id)).size, 8);
  // 60 日の間、2 日続けて同じテーマは出ない
  const long = buildAmazonPicksThreadsDrafts(new Date('2026-12-12T00:00:00Z'), 60);
  for (let i = 1; i < long.length; i += 1) assert.notEqual(long[i].content_id, long[i - 1].content_id, long[i].post_id);
});

test('当日 21:30 を過ぎた分は積まない', () => {
  const drafts = buildAmazonPicksThreadsDrafts(new Date('2026-12-12T12:31:00Z'), 2);
  assert.deepEqual(drafts.map((d) => d.post_id), ['hoshilu-threads-amazon-picks-2026-12-13']);
});

test('全テーマが normalize 後も自動 QA を通る（PR・禁止語・リンク・affiliate）', () => {
  for (const theme of AMAZON_PICKS_THREADS_THEMES) {
    assert.doesNotMatch(theme.caption, /最安|底値|買い時|絶対|No\.?1|使ってみた|円|%/u, theme.id);
  }
  const drafts = buildAmazonPicksThreadsDrafts(new Date('2026-12-12T00:00:00Z'), 40);
  for (const draft of drafts) {
    const post = normalizeSocialPost(draft);
    assert.deepEqual(amazonPicksThreadsQa(post), [], draft.post_id);
    assert.match(post.caption, /^PR[｜|]/u);
    assert.ok(post.caption.includes('アフィリエイト'));
    const url = new URL(post.link);
    assert.equal(url.hostname, 'hoshilu.app');
    assert.ok(!url.searchParams.has('q'), 'Threads は日本語の ?q= を拒否する');
    assert.match(url.pathname, /^\/s\/[a-z0-9-]+$/u);
    assert.ok(amazonPicksSearchQuery(url.pathname.slice(3)));
    assert.equal(url.searchParams.get('utm_source'), 'threads');
    assert.equal(url.searchParams.get('utm_campaign'), 'amazon_picks_threads');
  }
});

test('自動 QA は 1 つでも欠けたら落とす', () => {
  const ok = normalizeSocialPost(buildAmazonPicksThreadsDrafts(new Date('2026-12-12T00:00:00Z'), 1)[0]);
  assert.deepEqual(amazonPicksThreadsQa(ok), []);
  assert.ok(amazonPicksThreadsQa({ ...ok, caption: ok.caption.replace(/^PR[｜|]/u, '') }).includes('PR_LABEL_MISSING'));
  assert.ok(amazonPicksThreadsQa({ ...ok, caption: `${ok.caption} 今が買い時` }).includes('BANNED_WORDING'));
  assert.ok(amazonPicksThreadsQa({ ...ok, caption: `${ok.caption} 1,980円` }).includes('BANNED_WORDING'));
  assert.ok(amazonPicksThreadsQa({ ...ok, caption: `${ok.caption} 使ってみたら` }).includes('BANNED_WORDING'));
  assert.ok(amazonPicksThreadsQa({ ...ok, affiliate: false }).includes('AFFILIATE_FLAG_MISSING'));
  assert.ok(amazonPicksThreadsQa({ ...ok, link: 'https://www.amazon.co.jp/dp/B000' }).includes('LINK_HOST_INVALID'));
  assert.ok(amazonPicksThreadsQa({ ...ok, link: 'https://hoshilu.app/?utm_campaign=amazon_picks_threads' }).includes('LINK_QUERY_MISSING'));
  assert.ok(amazonPicksThreadsQa({ ...ok, link: 'https://hoshilu.app/s/unknown-id?utm_campaign=amazon_picks_threads' }).includes('LINK_QUERY_MISSING'));
  assert.ok(amazonPicksThreadsQa({ ...ok, link: 'https://hoshilu.app/?q=%E3%81%82&utm_campaign=amazon_picks_threads' }).includes('LINK_QUERY_NOT_ALLOWED'));
});

test('クリスマスのギフトは 12/24 まで、年明けの財布は 12/20〜1/15 だけ', () => {
  const ids = (key) => amazonPicksThreadsThemesFor(key).map((t) => t.id);
  assert.ok(ids('2026-12-24').includes('xmas-gift-cosme'));
  assert.ok(!ids('2026-12-25').includes('xmas-gift-cosme'));
  assert.ok(!ids('2026-12-19').includes('new-year-wallet'));
  assert.ok(ids('2027-01-10').includes('new-year-wallet'));
  assert.ok(!ids('2027-01-16').includes('new-year-wallet'));
});

test('単価の高い物（家電小物・美容家電・バッグ）を 3 本に 1 本以上の割合で含む', () => {
  const high = AMAZON_PICKS_THREADS_THEMES.filter((t) => t.high).length;
  assert.ok(high * 3 >= AMAZON_PICKS_THREADS_THEMES.length);
});

test('短い検索リンク /s/<id>: 知っている id は /?q=<言葉> へ 302、utm だけ引き継ぐ。知らない id はトップへ', () => {
  const ok = shortSearchRedirect('https://hoshilu.app/s/neckwarmer?utm_source=threads&utm_campaign=amazon_picks_threads&x=1');
  assert.equal(ok.status, 302);
  const target = new URL(ok.headers.get('location'));
  assert.equal(target.pathname, '/');
  assert.equal(target.searchParams.get('q'), 'ネックウォーマー');
  assert.equal(target.searchParams.get('utm_campaign'), 'amazon_picks_threads');
  assert.ok(!target.searchParams.has('x'));
  assert.equal(new URL(shortSearchRedirect('https://hoshilu.app/s/hair-dryer').headers.get('location')).searchParams.get('q'), 'ドライヤー 速乾');
  const unknown = new URL(shortSearchRedirect('https://hoshilu.app/s/%E3%81%82').headers.get('location'));
  assert.equal(unknown.pathname, '/');
  assert.ok(!unknown.searchParams.has('q'));
});

test('高い物と普段の物を交互に出す（2 本に 1 本は高い物）', () => {
  const drafts = buildAmazonPicksThreadsDrafts(new Date('2026-12-19T00:00:00Z'), 14);
  const highIds = new Set(AMAZON_PICKS_THREADS_THEMES.filter((t) => t.high).map((t) => t.id));
  const highCount = drafts.filter((d) => highIds.has(d.content_id)).length;
  assert.ok(highCount * 2 >= drafts.length - 1, `${highCount}/${drafts.length}`);
});
