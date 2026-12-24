// 2026-12-18 受信箱 2026-12-18-cowork-home-reel-shelf.md: トップの「Instagramで紹介中」の棚
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { loadHomeReelShelf, reelShelfItem, reelShelfGenre, reelShelfNote, handleHomeReelShelfRoute, HOME_REEL_SHELF_PATH } from '../src/home-reel-shelf.mjs';
import { handleSlideReelRoute } from '../src/instagram-reels.mjs';
import { classifyGrowthTraffic, normalizeGrowthEvent } from '../src/growth-events.mjs';
import { reelShelfPeriod } from '../src/promotion-dashboard.mjs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const pick = {
  date: '2026-12-17', source: 'owner_pick', record_key: 'RAKUTEN:d-start:10008843', query: '生え際 ペン', label: '生え際ペン',
  product_name: 'アイブロウペンシル 生え際 2本セット', price: 1020, marketplace: 'RAKUTEN_JP', marketplace_label: '楽天市場',
  photo_url: 'https://thumbnail.image.rakuten.co.jp/@0_mall/d-start/cabinet/x.jpg?_ex=600x600', checked_on: '2026-12-17',
  offers: [{ marketplace: 'RAKUTEN_JP', label: '楽天市場', price: 1020 }]
};

function d1() {
  const db = new DatabaseSync(':memory:');
  db.exec(`CREATE TABLE social_post_queue(post_id TEXT PRIMARY KEY,platform TEXT,campaign_id TEXT,content_format TEXT,status TEXT,
    external_post_id TEXT,creative_asset_id TEXT,published_at TEXT,ai_generated INTEGER,media_url TEXT DEFAULT '');
    CREATE TABLE marketplace_ranking_cache(marketplace_id TEXT,category_id TEXT,ranking_type TEXT,payload_json TEXT,expires_at TEXT,updated_at TEXT);
    CREATE TABLE price_observations(record_key TEXT,marketplace TEXT,price INTEGER,observed_date TEXT,observed_at TEXT);`);
  const row = (id, platform, format, status, date, published, ai = 1) => db.prepare(`INSERT INTO social_post_queue (post_id,platform,campaign_id,content_format,status,external_post_id,creative_asset_id,published_at,ai_generated) VALUES (?,?,?,?,?,?,?,?,?)`)
    .run(id, platform, 'hoshilu-product-reel', format, status, status === 'PUBLISHED' ? 'ig1' : '', `product-reel-pick:${date}`, published, ai);
  row('hoshilu-product-reel-instagram-20261217', 'INSTAGRAM', 'REEL', 'PUBLISHED', '2026-12-17', '2026-12-17T13:52:55Z');
  row('hoshilu-product-reel-threads-20261217', 'THREADS', 'REEL', 'PUBLISHED', '2026-12-17', '2026-12-17T14:02:55Z');
  row('hoshilu-product-reel-story-20261217', 'INSTAGRAM', 'STORY', 'PUBLISHED', '2026-12-17', '2026-12-17T14:07:55Z');
  row('hoshilu-product-reel-instagram-20261218', 'INSTAGRAM', 'REEL', 'CANCELLED', '2026-12-18', '');
  db.prepare(`INSERT INTO marketplace_ranking_cache VALUES ('HOSHILU','product_reel_20261217','PICK',?,'2026-12-18T00:00:00Z','2026-12-17T00:00:00Z')`).run(JSON.stringify([pick]));
  db.prepare(`INSERT INTO price_observations VALUES ('RAKUTEN:d-start:10008843','RAKUTEN_JP',990,'2026-12-18','2026-12-18T01:00:00Z')`).run();
  const wrap = (sql) => {
    const statement = db.prepare(sql);
    let args = [];
    const api = {
      bind: (...values) => { args = values; return api; },
      first: async () => statement.get(...args) || null,
      all: async () => ({ results: statement.all(...args) }),
      run: async () => statement.run(...args)
    };
    return api;
  };
  return { prepare: wrap };
}

test('reel shelf: only published Instagram reels, newest first, latest measured price, links tagged home_reel_shelf', async () => {
  const env = { PRODUCT_DB: d1(), SOCIAL_MEDIA_BUCKET: { head: async (key) => (key === 'reels/product/20261217-cover.jpg' ? { size: 1 } : null) } };
  const items = await loadHomeReelShelf(env);
  assert.equal(items.length, 1, 'Threads・ストーリーズ・取り消した行は並べない');
  const [item] = items;
  assert.equal(item.record_key, 'RAKUTEN:d-start:10008843');
  assert.equal(item.name, '生え際ペン');
  assert.equal(item.genre, '美容');
  assert.equal(item.price, 990, 'D1 の最新の実測');
  assert.equal(item.checked, '12/18 確認');
  assert.equal(item.mall, '楽天市場');
  assert.equal(item.cover_url, 'https://hoshilu.app/social/reels/product/20261217-cover.jpg');
  assert.equal(item.href, '/product?key=RAKUTEN%3Ad-start%3A10008843&utm_source=hoshilu&utm_medium=home_reel_shelf&utm_content=20261217');
  assert.equal(item.ai_generated, true);
});

test('reel shelf item: falls back to the reel-time price, never uses Amazon images, drops unknown keys', () => {
  const item = reelShelfItem({ pick, date: '2026-12-17' });
  assert.equal(item.price, 1020);
  assert.equal(item.checked, '12/17 確認');
  assert.equal(item.cover_url, '');
  assert.equal(reelShelfItem({ pick: { ...pick, photo_url: 'https://m.media-amazon.com/images/I/x.jpg' }, date: '2026-12-17' }), null);
  assert.equal(reelShelfItem({ pick: { ...pick, record_key: 'AMAZON:x' }, date: '2026-12-17' }), null);
  assert.equal(reelShelfGenre('ワイヤレスイヤホン'), '家電');
  assert.equal(reelShelfGenre('なにか'), '');
});

test('reel shelf note: AI disclosure only when an AI reel is on the shelf, no 最安', () => {
  assert.match(reelShelfNote([{ ai_generated: true }]), /紹介動画はAI生成・AI加工映像です/u);
  assert.doesNotMatch(reelShelfNote([{ ai_generated: false }]), /AI/u);
  assert.doesNotMatch(reelShelfNote([{ ai_generated: true }]), /最安/u);
});

test('reel shelf route and cover image route', async () => {
  const empty = await handleHomeReelShelfRoute(new Request(`https://hoshilu.app${HOME_REEL_SHELF_PATH}`), {});
  assert.deepEqual((await empty.json()).items, [], '0 件の日は ok=false（棚ごと出さない）');
  assert.equal(await handleHomeReelShelfRoute(new Request('https://hoshilu.app/api/other'), {}), null);
  const bucket = { get: async (key) => (key === 'reels/product/20261217-cover.jpg' ? { body: 'jpg', size: 3 } : null), head: async () => null };
  const cover = await handleSlideReelRoute(new Request('https://hoshilu.app/social/reels/product/20261217-cover.jpg'), { SOCIAL_MEDIA_BUCKET: bucket });
  assert.equal(cover.status, 200);
  assert.equal(cover.headers.get('content-type'), 'image/jpeg');
  assert.equal((await handleSlideReelRoute(new Request('https://hoshilu.app/social/reels/product/20261216-cover.jpg'), { SOCIAL_MEDIA_BUCKET: bucket })).status, 404);
  assert.equal(await handleSlideReelRoute(new Request('https://hoshilu.app/social/reels/product/x-cover.png'), { SOCIAL_MEDIA_BUCKET: bucket }), null);
});

test('reel shelf events: allowed, the placement content does not count as an inflow source, dashboard split by arrival', () => {
  assert.equal(normalizeGrowthEvent({ event_type: 'home_reel_shelf_view' }).event_type, 'home_reel_shelf_view');
  assert.equal(normalizeGrowthEvent({ event_type: 'home_reel_shelf_click', content: 'home_reel_shelf.20261217.RAKUTEN.d-start.10008843' }).content, 'home_reel_shelf.20261217.RAKUTEN.d-start.10008843');
  assert.equal(classifyGrowthTraffic({ content: 'home_reel_shelf.view' }), 'UNATTRIBUTED');
  assert.equal(classifyGrowthTraffic({ source: 'instagram', content: 'home_reel_shelf.view' }), 'ATTRIBUTED');
  const period = reelShelfPeriod([
    { event_type: 'home_reel_shelf_view', arrival: 'instagram', total: 10 }, { event_type: 'home_reel_shelf_view', arrival: 'other', total: 30 },
    { event_type: 'home_reel_shelf_click', arrival: 'instagram', total: 3 }, { event_type: 'home_reel_shelf_click', arrival: 'other', total: 3 },
    { event_type: 'product_detail_view', arrival: 'other', total: 5 }, { event_type: 'marketplace_click', arrival: 'other', total: 2 }
  ]);
  assert.equal(period.views, 40);
  assert.equal(period.clicks, 6);
  assert.equal(period.click_instagram, 3);
  assert.equal(period.product_detail_view, 5);
  assert.equal(period.marketplace_click, 2);
});

test('top page: the shelf sits above 今日の値下がり and reuses the same horizontal-scroll card parts', () => {
  const html = read('public/index.html');
  assert.ok(html.indexOf('id="reelShelf"') > 0 && html.indexOf('id="reelShelf"') < html.indexOf('id="topDrops"'));
  assert.match(html, /<section id="reelShelf" class="top-drops reel-shelf hidden"/u);
  assert.match(html, /<ol id="reelShelfList" class="top-drops-list"><\/ol>/u);
  assert.match(html, /reel-shelf-pr">PR</u);
  const client = read('public/reel-shelf.mjs');
  assert.match(client, /el\('li', 'top-drop reel-shelf-item'\)/u);
  assert.match(client, /el\('a', 'top-drop-card reel-shelf-card'\)/u);
  assert.match(client, /Instagramで見た商品、ここにあります/u);
  assert.doesNotMatch(read('public/reel-shelf.css'), /instagram\.(png|svg)|logo/iu, 'Instagram のロゴ画像は使わない');
  const analytics = read('public/growth-analytics.mjs');
  assert.match(analytics, /send\('home_reel_shelf_click'/u);
  assert.match(analytics, /send\('home_reel_shelf_view'/u);
});

test('Turnstile stays on but only shows itself when it needs the visitor (interaction-only)', () => {
  assert.match(read('public/app.js'), /size:'flexible',appearance:'interaction-only',/u);
});

test('product page events carry the visit source so shelf visits can be followed to the mall click (utm_medium=home_reel_shelf)', () => {
  const client = read('public/product-detail.mjs');
  assert.match(client, /const attribution = window\.HoshiluGrowthAttribution \|\| \{\};/u);
  assert.match(client, /\.\.\.origin, \.\.\.extra/u, '置き場所（content）は今までどおり');
  assert.match(read('src/product-detail.mjs'), /growth-analytics\.mjs\?v=\d+"><\/script><script type="module" src="\/product-detail\.mjs\?v=12"/u, 'growth-analytics が先に読まれて流入元が決まる');
});

// 2026-12-19 大隆さん「ホシル内のここでもリール再生ボタン押したら再生できるようにして」
test('reel shelf: the reel video plays in place when the image is tapped; the text still goes to the product page', async () => {
  const { reelShelfItem } = await import('../src/home-reel-shelf.mjs');
  const pick = { date: '2026-12-18', record_key: 'RAKUTEN:mypita:10009327', query: 'セラミックヒーター 人感センサー', label: 'セラミックヒーター人感センサ', price: 7980, marketplace: 'RAKUTEN_JP',
    photo_url: 'https://thumbnail.image.rakuten.co.jp/@0_mall/mypita/cabinet/x.jpg?_ex=600x600', checked_on: '2026-12-18' };
  const item = reelShelfItem({ pick, date: '2026-12-18', hasCover: true, videoUrl: 'https://hoshilu.app/social/reels/product/20261218.mp4' });
  assert.equal(item.video_url, 'https://hoshilu.app/social/reels/product/20261218.mp4');
  assert.equal(item.name, 'セラミックヒーター', '途中で切れた名前を出さない');
  assert.equal(reelShelfItem({ pick, date: '2026-12-18', hasCover: true, videoUrl: 'https://evil.example/x.mp4' }).video_url, '');
  const client = read('public/reel-shelf.mjs');
  assert.match(client, /figure\.dataset\.video = video;/u);
  assert.match(client, /export function openReelPlayer\(/u);
  assert.match(client, /media\.playsInline = true;/u);
  assert.match(client, /announce\('hoshilu:reel-shelf-play'/u);
  const analytics = read('public/growth-analytics.mjs');
  assert.match(analytics, /send\('home_reel_shelf_play'/u);
  assert.match(analytics, /!event\.target\?\.closest\?\.\('\.reel-shelf-figure\[data-video\]'\)/u, '画像を押した時は click に数えない');
  const { normalizeGrowthEvent } = await import('../src/growth-events.mjs');
  assert.equal(normalizeGrowthEvent({ event_type: 'home_reel_shelf_play' }).event_type, 'home_reel_shelf_play');
});

// 2026-12-20 仮想100人テスト（シミュレーション）の直し: 送料は商品ページの表記とそろえる・プロフィールのリンクから来た人にも Instagram の見出し
test('仮想100人テストの直し: 棚の一言に「送料別」と書かない・Instagram のアプリ内ブラウザ（UA）も Instagram から来た人として見る', () => {
  assert.doesNotMatch(reelShelfNote([{ ai_generated: false }]), /送料別/u);
  assert.match(reelShelfNote([{ ai_generated: false }]), /送料は商品ページで確認できます/u);
  // public/reel-shelf.mjs は document を読むので、判定の関数だけ取り出して確かめる
  const source = readFileSync(new URL('../public/reel-shelf.mjs', import.meta.url), 'utf8');
  const body = source.slice(source.indexOf('export function cameFromInstagram'), source.indexOf('function image('));
  const cameFromInstagram = new Function(`${body.replace('export ', '')}; return cameFromInstagram;`)();
  assert.equal(cameFromInstagram('', '', '', 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 312.0.0.32.112'), true);
  assert.equal(cameFromInstagram('', '', '', 'Mozilla/5.0 (iPhone) Safari/604.1'), false);
  assert.equal(cameFromInstagram('?utm_source=instagram', '', '', ''), true);
  assert.match(source, /cameFromInstagram\(location\.search, document\.referrer, window\.HoshiluGrowthAttribution\?\.source, navigator\.userAgent\)/u);
});

test('12/20 再テストの直し: Instagram から来た人には棚を検索欄の上に出す', () => {
  const source = readFileSync(new URL('../public/reel-shelf.mjs', import.meta.url), 'utf8');
  assert.match(source, /if \(instagram\) \{[\s\S]*?root\.parentNode\.insertBefore\(root, form\);[\s\S]*?root\.classList\.add\('reel-shelf-first'\);/u);
  assert.match(readFileSync(new URL('../public/reel-shelf.css', import.meta.url), 'utf8'), /\.top-drops\.reel-shelf\.reel-shelf-first\{margin:0 0 14px\}/u);
  // 検索フォームと棚は同じ親（#hoshiluSearch）の中にある（移す先がある）
  const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  const panel = html.slice(html.indexOf('<section id="hoshiluSearch"'), html.indexOf('<section id="resultsSection"'));
  assert.ok(panel.includes('<form id="knowledgeForm">') && panel.includes('<section id="reelShelf"'));
});

// 2026-12-22 大隆さん「小さすぎるから、1画面に映るのは2個にして」: スマホでは棚のカードを 1 画面に 2 枚（今日の値下がりは 3 枚のまま）
test('Instagram の棚: スマホでは 1 画面に 2 枚・字を大きく（今日の値下がりの棚は変えない）', () => {
  const css = readFileSync(new URL('../public/reel-shelf.css', import.meta.url), 'utf8');
  const mobile = css.slice(css.indexOf('@media(max-width:760px)'));
  assert.match(mobile, /\.reel-shelf \.top-drop\{flex:0 0 calc\(50% - 22px\)\}/u);
  assert.match(mobile, /\.reel-shelf \.top-drop-prices b\{font-size:19px\}/u);
  assert.match(mobile, /\.reel-shelf \.top-drop-name\{font-size:14px/u);
  assert.doesNotMatch(css, /(^|\})\s*\.top-drop\{/u, '今日の値下がりのカード（.top-drop）そのものには当てない');
  assert.match(readFileSync(new URL('../public/index.html', import.meta.url), 'utf8'), /reel-shelf\.css\?v=4/u);
});

