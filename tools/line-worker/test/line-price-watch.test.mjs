import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import {
  cleanProductName, WATCH_CODE_PATTERN, dropNoticeText, handleLiffWatchPage, handleLiffWatchStart, handleLineWatchMessage, handleLineWatchOpen,
  handleLineWatchStart, liffChannelId, liffWatchUrl, monthlyPushCap,
  runLinePriceWatchCycle, watchCode, watchMessageText
} from '../src/line-price-watch.mjs';

// 2026-11-08 大隆さん（office hours → B「通知で戻ってくる」、「とりあえず進めて」）

function d1(database) {
  return {
    prepare(sql) {
      const statement = database.prepare(sql);
      let params = [];
      const api = {
        bind(...values) { params = values; return api; },
        async all() { return { results: statement.all(...params) }; },
        async first() { return statement.get(...params) ?? null; },
        async run() { const info = statement.run(...params); return { meta: { changes: info.changes } }; }
      };
      return api;
    }
  };
}

function setup() {
  const database = new DatabaseSync(':memory:');
  database.exec(readFileSync(new URL('../migrations/0093_price_observations.sql', import.meta.url), 'utf8'));
  database.exec(readFileSync(new URL('../migrations/0096_line_price_watches.sql', import.meta.url), 'utf8'));
  database.exec(`CREATE TABLE growth_events (event_id TEXT PRIMARY KEY, event_type TEXT, locale TEXT, source TEXT, medium TEXT, campaign TEXT,
    content TEXT, marketplace TEXT, occurred_at TEXT, traffic_class TEXT, session_id TEXT NOT NULL DEFAULT '')`);
  const observe = (key, date, price, name = 'ボアフリース ジャケット レディース') => database.prepare(`INSERT INTO price_observations
      (observation_key, record_key, marketplace, external_product_id, product_name, price, source, observed_date, observed_at)
      VALUES (?,?,'RAKUTEN_JP','x',?,?,'search',?,?)`).run(`${key}:${date}`, key, name, price, date, `${date}T03:00:00Z`);
  return { database, observe, env: { PRODUCT_DB: d1(database), LINE_CHANNEL_ACCESS_TOKEN: 'token' } };
}

const KEY = 'RAKUTEN:shop:item-1';
const NOW = new Date('2026-11-08T03:00:00Z'); // 12:00 JST

test('入口: 記録のある商品だけ、LINE を「見張る：番号」入力済みで開く。クローラは数えない', async () => {
  const { database, observe, env } = setup();
  observe(KEY, '2026-11-07', 4980);
  const fetchImpl = async (url) => {
    assert.equal(url, 'https://api.line.me/v2/bot/info');
    return new Response(JSON.stringify({ basicId: '@hoshilu' }), { status: 200 });
  };
  const response = await handleLineWatchStart(new Request(`https://hoshilu.app/line/watch?key=${encodeURIComponent(KEY)}`), env, { fetchImpl, now: NOW });
  // 2026-11-22: すぐ LINE に飛ばさず、ホシルの小さなページで「送信」を押すことを伝える（1 秒後に JS で LINE へ）
  assert.equal(response.status, 200);
  assert.match(response.headers.get('x-robots-tag'), /noindex/u);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  const page = await response.text();
  assert.match(page, /LINE が開いたら『送信』を押すと見張りが始まります（友だち追加がまだなら追加も）/u);
  assert.match(page, /<a class="line-watch-open" id="lineWatchOpen" href="\/line\/watch\/open\?key=RAKUTEN%3Ashop%3Aitem-1" rel="nofollow">LINE を開く<\/a>/u);
  assert.match(page, /<script type="module" src="\/line-watch\.mjs\?v=3"><\/script>/u);
  assert.doesNotMatch(page, /買い時|底値/u);
  const code = await watchCode(KEY);
  assert.match(code, /^[0-9a-f]{10}$/u);
  const opened = await handleLineWatchOpen(new Request(`https://hoshilu.app/line/watch/open?key=${encodeURIComponent(KEY)}`), env, { fetchImpl, now: NOW });
  assert.equal(opened.status, 302);
  const location = opened.headers.get('location');
  assert.equal(location, `https://line.me/R/oaMessage/${encodeURIComponent('@hoshilu')}/?${encodeURIComponent(watchMessageText(code, 'ボアフリース ジャケット レディース'))}`);
  assert.equal(database.prepare('SELECT record_key FROM line_watch_codes WHERE code=?').get(code).record_key, KEY);
  assert.equal(database.prepare("SELECT COUNT(*) n FROM growth_events WHERE event_type='line_watch_clicked'").get().n, 1);
  assert.equal(database.prepare("SELECT COUNT(*) n FROM growth_events WHERE event_type='line_watch_line_opened'").get().n, 1);
  await handleLineWatchStart(new Request(`https://hoshilu.app/line/watch?key=${encodeURIComponent(KEY)}`, { headers: { 'user-agent': 'Googlebot' } }), env,
    { fetchImpl, now: NOW, isCrawler: (ua) => /bot/iu.test(String(ua)) });
  assert.equal(database.prepare("SELECT COUNT(*) n FROM growth_events WHERE event_type='line_watch_clicked'").get().n, 1, 'クローラは数えない');
  await handleLineWatchOpen(new Request(`https://hoshilu.app/line/watch/open?key=${encodeURIComponent(KEY)}`, { headers: { 'user-agent': 'Googlebot' } }), env,
    { fetchImpl, now: NOW, isCrawler: (ua) => /bot/iu.test(String(ua)) });
  assert.equal(database.prepare("SELECT COUNT(*) n FROM growth_events WHERE event_type='line_watch_line_opened'").get().n, 1, 'クローラは数えない');
  // 番号を作っていない商品は LINE を開かない（/line/watch/open では番号を作らない）
  const noCode = await handleLineWatchOpen(new Request('https://hoshilu.app/line/watch/open?key=RAKUTEN%3Ano%3Acode'), env, { fetchImpl, now: NOW });
  assert.match(noCode.headers.get('location'), /\/product\?key=RAKUTEN%3Ano%3Acode&from=line_watch&line=no_record$/u);
  // 記録が無い商品は商品ページへ戻す
  const none = await handleLineWatchStart(new Request('https://hoshilu.app/line/watch?key=RAKUTEN%3Ano%3Arecord'), env, { fetchImpl, now: NOW });
  assert.match(none.headers.get('location'), /\/product\?key=RAKUTEN%3Ano%3Arecord&from=line_watch&line=no_record$/u);
});

test('LINE: 「見張る：番号」で見張りを始め、「やめる」で全部止める。それ以外は検索に回す', async () => {
  const { database, observe, env } = setup();
  observe(KEY, '2026-11-07', 4980);
  const code = await watchCode(KEY);
  database.prepare('INSERT INTO line_watch_codes (code, record_key, product_name, created_at) VALUES (?,?,?,?)').run(code, KEY, 'ボアフリース', 't');
  const replies = [];
  const reply = async (text) => { replies.push(text); };
  const event = (text, source = { type: 'user', userId: 'U1' }) => ({ type: 'message', message: { type: 'text', text }, source, replyToken: 'r' });
  assert.equal(await handleLineWatchMessage(event('黒いリュック 軽い'), env, { reply, now: NOW }), false, '普通の検索はそのまま');
  assert.equal(await handleLineWatchMessage(event(watchMessageText(code, 'ボアフリース')), env, { reply, now: NOW }), true);
  const row = database.prepare('SELECT * FROM line_price_watches').get();
  assert.equal(row.line_user_id, 'U1');
  assert.equal(row.start_price, 4980);
  assert.equal(row.status, 'ACTIVE');
  assert.match(replies.at(-1), /4,980円 より下がったら/u);
  assert.doesNotMatch(replies.join('\n'), /買い時|底値/u);
  // グループでは使わない
  assert.equal(await handleLineWatchMessage(event(`見張る：${code}`, { type: 'group', groupId: 'G1' }), env, { reply, now: NOW }), true);
  assert.match(replies.at(-1), /1 対 1/u);
  // 分からない番号
  assert.equal(await handleLineWatchMessage(event('見張る：0000000000'), env, { reply, now: NOW }), true);
  assert.match(replies.at(-1), /見張れません/u);
  assert.equal(await handleLineWatchMessage(event('やめる'), env, { reply, now: NOW }), true);
  assert.equal(database.prepare('SELECT status FROM line_price_watches').get().status, 'STOPPED');
  assert.match('見張る:abcdef0123', WATCH_CODE_PATTERN);
});

test('毎日 19:00 JST: 記録で下がった物だけ、1 日 1 回、月の上限まで LINE で知らせる', async () => {
  const { database, observe, env } = setup();
  observe(KEY, '2026-11-06', 4980);
  database.prepare(`INSERT INTO line_price_watches (line_user_id, record_key, product_name, start_price, notified_price, status, created_at, updated_at, notified_at)
    VALUES ('U1', ?, 'ボアフリース', 4980, 0, 'ACTIVE', 't', 't', '')`).run(KEY);
  const pushes = [];
  const fetchImpl = async (url, init) => { pushes.push(JSON.parse(init.body)); return new Response('{}', { status: 200 }); };
  const at19 = new Date('2026-11-08T10:05:00Z'); // 19:05 JST
  assert.equal((await runLinePriceWatchCycle(env, new Date('2026-11-08T09:05:00Z'), { fetchImpl })).reason, 'not_time');
  // 下がっていなければ知らせない
  assert.equal((await runLinePriceWatchCycle(env, at19, { fetchImpl })).notified, 0);
  observe(KEY, '2026-11-08', 4080);
  const first = await runLinePriceWatchCycle(env, at19, { fetchImpl });
  assert.equal(first.notified, 1);
  assert.equal(pushes[0].to, 'U1');
  assert.match(pushes[0].messages[0].text, /4,980円 → 4,080円（11\/08 の記録）/u);
  assert.match(pushes[0].messages[0].text, /https:\/\/hoshilu\.app\/product\?key=RAKUTEN%3Ashop%3Aitem-1&from=line_watch/u);
  assert.doesNotMatch(pushes[0].messages[0].text, /買い時|底値/u);
  // 同じ日にもう一度は送らない。次は 4,080 円より下がった時だけ
  assert.equal((await runLinePriceWatchCycle(env, new Date('2026-11-08T10:10:00Z'), { fetchImpl })).notified, 0);
  assert.equal(database.prepare('SELECT notified_price FROM line_price_watches').get().notified_price, 4080);
  // 月の上限（0 にすると送らない）
  database.prepare("UPDATE line_price_watches SET notified_price=5000, notified_at=''").run();
  const capped = await runLinePriceWatchCycle({ ...env, LINE_WATCH_MONTHLY_PUSH_CAP: '1' }, at19, { fetchImpl });
  assert.equal(capped.notified, 0);
  assert.equal(capped.skipped_cap, 1);
  assert.equal(monthlyPushCap({}), 150);
  // 止めるスイッチ・鍵なし
  assert.equal((await runLinePriceWatchCycle({ ...env, LINE_WATCH_ENABLED: 'false' }, at19, { fetchImpl })).ran, false);
  assert.equal((await runLinePriceWatchCycle({ PRODUCT_DB: env.PRODUCT_DB }, at19, { fetchImpl })).ran, false);
});

test('通知の文面: 記録の事実だけ。止め方を書く', () => {
  const message = dropNoticeText({ productName: '電気毛布 洗える', fromPrice: 3980, toPrice: 3480, observedDate: '2026-11-08', recordKey: 'YAHOO:abc' });
  assert.match(message, /ホシルの記録で下がりました/u);
  assert.match(message, /「やめる」/u);
  assert.doesNotMatch(message, /買い時|底値|今が安い|お得/u);
});

test('値下がりカードにボタン、撮影（SNS の画像）には出さない、クローラには辿らせない', async () => {
  const media = readFileSync(new URL('../src/owned-media.mjs', import.meta.url), 'utf8');
  assert.match(media, /<a class="media-drop-line" href="\/line\/watch\?key=\$\{encodeURIComponent\(row\.record_key\)\}&amp;from=drops" rel="nofollow">もっと下がったらLINEで知らせる<\/a>/u);
  const shots = readFileSync(new URL('../scripts/build-social-screens.mjs', import.meta.url), 'utf8');
  assert.match(shots, /\.media-drop-line\{display:none!important\}/u);
  assert.match(readFileSync(new URL('../public/robots.txt', import.meta.url), 'utf8'), /^Disallow: \/line\/$/mu);
  const index = readFileSync(new URL('../src/index.mjs', import.meta.url), 'utf8');
  assert.match(index, /url\.pathname === '\/line\/watch'\) return handleLineWatchStart/u);
  assert.match(index, /url\.pathname === '\/line\/watch\/open'\) return handleLineWatchOpen/u);
  assert.match(index, /runLinePriceWatchCycle\(env, scheduledAt\)/u);
  assert.match(index, /\.map\(\(event\) => processLineEventWithWatch\(event, origin, env, ctx\)\)/u);
});

// 2026-11-08 実機で、店の宣伝（クーポン・割引）が付いた商品名がそのまま LINE に出た
test('LINE に出す商品名は、店のセール・クーポンの宣伝を外す', () => {
  assert.equal(cleanProductName('★4日20時〜20％オフクーポン配布！【ロムアンド公式】ロムアンド ザジューシー'), 'ロムアンド ザジューシー');
  assert.equal(cleanProductName('【送料無料】電気毛布 洗える ポイント10倍'), '電気毛布 洗える');
  assert.equal(cleanProductName('ボアフリース ジャケット'), 'ボアフリース ジャケット');
  assert.equal(cleanProductName('【公式】'), '【公式】', '外して空なら元のまま');
  assert.doesNotMatch(watchMessageText('abcdef0123', '★20%OFFクーポン！【公式】リップ ティント'), /クーポン|OFF|【/u);
  assert.match(dropNoticeText({ productName: '【SALE】★最大50%OFF！ダウンコート', fromPrice: 9000, toPrice: 8000, observedDate: '2026-11-09', recordKey: 'k' }), /^「ダウンコート」が/u);
});

// 2026-11-22 大隆さん「ok」: 入口（product／drops）とセッションを分けて数える。知らない入口・形の違う session は入れない。
test('計測: from を content に、session_id は形が合う時だけ入れる。LINE へ進んだ回数も同じ入口で数える', async () => {
  const { database, observe, env } = setup();
  observe(KEY, '2026-11-07', 4980);
  const fetchImpl = async () => new Response(JSON.stringify({ basicId: '@hoshilu' }), { status: 200 });
  const sid = '0123456789abcdef0123456789abcdef';
  const page = await (await handleLineWatchStart(new Request(`https://hoshilu.app/line/watch?key=${encodeURIComponent(KEY)}&from=product&s=${sid}`), env, { fetchImpl, now: NOW })).text();
  assert.match(page, new RegExp(`href="/line/watch/open\\?key=RAKUTEN%3Ashop%3Aitem-1&amp;from=product&amp;s=${sid}"`, 'u'));
  await handleLineWatchOpen(new Request(`https://hoshilu.app/line/watch/open?key=${encodeURIComponent(KEY)}&from=product&s=${sid}`), env, { fetchImpl, now: NOW });
  await handleLineWatchStart(new Request(`https://hoshilu.app/line/watch?key=${encodeURIComponent(KEY)}&from=drops`), env, { fetchImpl, now: NOW });
  await handleLineWatchStart(new Request(`https://hoshilu.app/line/watch?key=${encodeURIComponent(KEY)}&from=<x>&s=not-a-session`), env, { fetchImpl, now: NOW });
  const rows = database.prepare("SELECT event_type, content, session_id FROM growth_events ORDER BY rowid").all().map((r) => ({ ...r }));
  assert.deepEqual(rows, [
    { event_type: 'line_watch_clicked', content: 'product', session_id: sid },
    { event_type: 'line_watch_line_opened', content: 'product', session_id: sid },
    { event_type: 'line_watch_clicked', content: 'drops', session_id: '' },
    { event_type: 'line_watch_clicked', content: '', session_id: '' }
  ]);
  const script = readFileSync(new URL('../public/line-watch.mjs', import.meta.url), 'utf8');
  assert.match(script, /if \(open\?\.href\) location\.replace\(open\.href\);/u);
});

// 2026-11-30 Cowork 指示（大隆さん「うん、そうして」）: 11/22〜11/29 に LINE へ進んだ 59 → 開始 0。送信のいらない LIFF で始める。
test('商品名: 先頭の「«～ !」「＼…／」のような記号のかたまりを外す', () => {
  assert.equal(cleanProductName('«～ !ボアフリース ジャケット'), 'ボアフリース ジャケット');
  assert.equal(cleanProductName('≪〜87%OFF★特別セール≫ スキニーパンツ ロングパンツ'), 'スキニーパンツ ロングパンツ');
  assert.equal(cleanProductName('＼新成分3種／KISO CARE 高濃度美容原液配合フェイスマスク'), 'KISO CARE 高濃度美容原液配合フェイスマスク');
  assert.equal(cleanProductName('＼1枚15.9円～！☆彡／＼ランキング1位獲得／おむつ オムツ パンツ'), 'おむつ オムツ パンツ');
  assert.equal(cleanProductName('(ケラッタ) ふわもこイブル スリーパー'), '(ケラッタ) ふわもこイブル スリーパー', '括弧の始まりは残す');
  assert.equal(cleanProductName('«～ !'), '«～ !', '外して空なら元のまま');
});

const LIFF_ID = '2001234567-AbCdEfGh';
const USER = `U${'a'.repeat(32)}`;
function lineApi({ aud = '2001234567', sub = USER, verifyOk = true, friendStatus = 200 } = {}) {
  const calls = [];
  const fetchImpl = async (url, init = {}) => {
    calls.push({ url, init });
    if (url === 'https://api.line.me/oauth2/v2.1/verify') {
      const body = new URLSearchParams(init.body);
      assert.equal(body.get('client_id'), '2001234567', 'aud は LIFF ID の前半（LINE ログインのチャネル ID）');
      if (!verifyOk || body.get('id_token') !== 'h.p.s') return new Response('{"error":"invalid_request"}', { status: 400 });
      return new Response(JSON.stringify({ iss: 'https://access.line.me', aud, sub, exp: Math.floor(NOW.getTime() / 1000) + 600 }), { status: 200 });
    }
    if (url.startsWith('https://api.line.me/v2/bot/profile/')) return new Response('{}', { status: friendStatus });
    if (url === 'https://api.line.me/v2/bot/info') return new Response(JSON.stringify({ basicId: '@hoshilu' }), { status: 200 });
    throw new Error(`unexpected ${url}`);
  };
  return { calls, fetchImpl };
}
const startRequest = (body, headers = {}) => new Request('https://hoshilu.app/line/liff-watch/start', {
  method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://hoshilu.app', ...headers }, body: JSON.stringify(body)
});

test('LIFF: LIFF ID があれば /line/watch/open から LIFF へ。無ければ今の oaMessage のまま', async () => {
  const { observe, env } = setup();
  observe(KEY, '2026-11-07', 4980);
  const fetchImpl = async () => new Response(JSON.stringify({ basicId: '@hoshilu' }), { status: 200 });
  const liffEnv = { ...env, LINE_LIFF_WATCH_ID: LIFF_ID };
  const page = await (await handleLineWatchStart(new Request(`https://hoshilu.app/line/watch?key=${encodeURIComponent(KEY)}&from=drops`), liffEnv, { fetchImpl, now: NOW })).text();
  assert.match(page, /LINE が開くと、そのまま見張りが始まります（送信はいりません）/u);
  const opened = await handleLineWatchOpen(new Request(`https://hoshilu.app/line/watch/open?key=${encodeURIComponent(KEY)}&from=drops`), liffEnv, { fetchImpl, now: NOW });
  assert.equal(opened.headers.get('location'), `https://line.me/R/app/${LIFF_ID}?key=RAKUTEN%3Ashop%3Aitem-1&from=drops`);
  assert.equal(liffWatchUrl(LIFF_ID, { recordKey: KEY, from: 'x', sessionId: 'bad' }), `https://line.me/R/app/${LIFF_ID}?key=RAKUTEN%3Ashop%3Aitem-1`);
  // LIFF で失敗した時の戻り道（via=message）は oaMessage
  const back = await handleLineWatchOpen(new Request(`https://hoshilu.app/line/watch/open?key=${encodeURIComponent(KEY)}&via=message`), liffEnv, { fetchImpl, now: NOW });
  assert.match(back.headers.get('location'), /^https:\/\/line\.me\/R\/oaMessage\//u);
  // LIFF ID が変な形・無い時は今まで通り
  assert.equal(liffChannelId({ LINE_LIFF_WATCH_ID: 'abc' }), '');
  const plain = await handleLineWatchOpen(new Request(`https://hoshilu.app/line/watch/open?key=${encodeURIComponent(KEY)}`), env, { fetchImpl, now: NOW });
  assert.match(plain.headers.get('location'), /^https:\/\/line\.me\/R\/oaMessage\//u);
  const noLiff = await handleLiffWatchPage(new Request(`https://hoshilu.app/line/liff-watch?key=${encodeURIComponent(KEY)}&from=drops`), env, { now: NOW });
  assert.equal(noLiff.status, 302);
  assert.equal(noLiff.headers.get('location'), 'https://hoshilu.app/line/watch/open?key=RAKUTEN%3Ashop%3Aitem-1&from=drops&via=message');
});

test('LIFF のページ: key のある表示だけ line_watch_liff_opened に数える（liff.state・ログイン戻り・クローラは数えない）', async () => {
  const { database, env } = setup();
  const liffEnv = { ...env, LINE_LIFF_WATCH_ID: LIFF_ID };
  const sid = '0123456789abcdef0123456789abcdef';
  const response = await handleLiffWatchPage(new Request(`https://hoshilu.app/line/liff-watch?key=${encodeURIComponent(KEY)}&from=product&s=${sid}`), liffEnv, { now: NOW });
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-security-policy'), /script-src 'self' https:\/\/static\.line-scdn\.net/u);
  assert.match(response.headers.get('x-robots-tag'), /noindex/u);
  const page = await response.text();
  assert.match(page, new RegExp(`data-liff-id="${LIFF_ID}"`, 'u'));
  assert.match(page, /<script charset="utf-8" src="https:\/\/static\.line-scdn\.net\/liff\/edge\/2\/sdk\.js"><\/script>/u);
  assert.match(page, /<script type="module" src="\/line-liff-watch\.mjs\?v=2"><\/script>/u);
  assert.match(page, /href="\/line\/watch\/open\?key=RAKUTEN%3Ashop%3Aitem-1&amp;from=product&amp;s=[0-9a-f]+&amp;via=message"/u);
  assert.doesNotMatch(page, /買い時|底値/u);
  await handleLiffWatchPage(new Request(`https://hoshilu.app/line/liff-watch?liff.state=${encodeURIComponent(`?key=${KEY}`)}`), liffEnv, { now: NOW });
  await handleLiffWatchPage(new Request(`https://hoshilu.app/line/liff-watch?key=${encodeURIComponent(KEY)}&code=abc&state=x`), liffEnv, { now: NOW });
  await handleLiffWatchPage(new Request(`https://hoshilu.app/line/liff-watch?key=${encodeURIComponent(KEY)}`, { headers: { 'user-agent': 'Googlebot' } }), liffEnv,
    { now: NOW, isCrawler: (ua) => /bot/iu.test(String(ua)) });
  const rows = database.prepare("SELECT event_type, content, session_id FROM growth_events").all().map((r) => ({ ...r }));
  assert.deepEqual(rows, [{ event_type: 'line_watch_liff_opened', content: 'product', session_id: sid }]);
  const client = readFileSync(new URL('../public/line-liff-watch.mjs', import.meta.url), 'utf8');
  assert.match(client, /window\.liff\.init\(\{ liffId \}\)/u);
  assert.match(client, /window\.liff\.login\(/u);
  assert.match(client, /window\.liff\.getIDToken\(\)/u);
  assert.doesNotMatch(client, /getProfile\(|userId:/u, 'クライアントの userId は送らない');
  const index = readFileSync(new URL('../src/index.mjs', import.meta.url), 'utf8');
  assert.match(index, /url\.pathname === '\/line\/liff-watch'\) return handleLiffWatchPage/u);
  assert.match(index, /request\.method === 'POST' && url\.pathname === '\/line\/liff-watch\/start'\) return handleLiffWatchStart/u);
});

test('LIFF の開始: ID トークンをサーバーで検証した userId で登録。入口を content に。友だちでなければ追加を案内', async () => {
  const { database, observe, env } = setup();
  observe(KEY, '2026-11-07', 4980, '«～ !ボアフリース ジャケット');
  const liffEnv = { ...env, LINE_LIFF_WATCH_ID: LIFF_ID };
  const api = lineApi({ friendStatus: 404 });
  const response = await handleLiffWatchStart(startRequest({ idToken: 'h.p.s', key: KEY, from: 'drops', userId: 'Ufake' }), liffEnv, { fetchImpl: api.fetchImpl, now: NOW });
  const data = await response.json();
  assert.equal(data.status, 'started');
  assert.equal(data.title, '見張りを始めました');
  assert.equal(data.message, 'ホシルの記録で今の 4,980円 より下がったら LINE で知らせます。');
  assert.equal(data.name, 'ボアフリース ジャケット');
  assert.equal(data.friend, false);
  assert.match(data.friend_message, /友だち追加すると通知が届きます/u);
  assert.equal(data.add_friend_url, 'https://line.me/R/ti/p/%40hoshilu');
  assert.doesNotMatch(JSON.stringify(data), /買い時|底値/u);
  const row = database.prepare('SELECT * FROM line_price_watches').get();
  assert.equal(row.line_user_id, USER, 'クライアントの userId ではなく、検証した sub');
  assert.equal(row.start_price, 4980);
  assert.equal(row.status, 'ACTIVE');
  assert.doesNotMatch(JSON.stringify(database.prepare('SELECT * FROM line_price_watches').all()), /h\.p\.s/u, 'ID トークンは保存しない');
  assert.deepEqual(database.prepare("SELECT event_type, content FROM growth_events").all().map((r) => ({ ...r })), [{ event_type: 'line_watch_started', content: 'drops' }]);
  // 友だちなら案内しない
  const friend = await (await handleLiffWatchStart(startRequest({ idToken: 'h.p.s', key: KEY, from: 'product' }), liffEnv, { fetchImpl: lineApi().fetchImpl, now: NOW })).json();
  assert.equal(friend.friend, true);
  assert.equal(friend.add_friend_url, '');
  assert.equal(database.prepare('SELECT COUNT(*) n FROM line_price_watches').get().n, 1);
});

test('LIFF の開始: 検証できないトークン・別のチャネル・別のサイトからは登録しない。記録なし・20 個の上限は「見張る：番号」と同じ', async () => {
  const { database, observe, env } = setup();
  observe(KEY, '2026-11-07', 4980);
  const liffEnv = { ...env, LINE_LIFF_WATCH_ID: LIFF_ID };
  const bad = await handleLiffWatchStart(startRequest({ idToken: 'x.y.z', key: KEY }), liffEnv, { fetchImpl: lineApi().fetchImpl, now: NOW });
  assert.equal(bad.status, 401);
  const otherAud = await handleLiffWatchStart(startRequest({ idToken: 'h.p.s', key: KEY }), liffEnv, { fetchImpl: lineApi({ aud: '9999999999' }).fetchImpl, now: NOW });
  assert.equal(otherAud.status, 401);
  const cross = await handleLiffWatchStart(startRequest({ idToken: 'h.p.s', key: KEY }, { origin: 'https://evil.example' }), liffEnv, { fetchImpl: lineApi().fetchImpl, now: NOW });
  assert.equal(cross.status, 403);
  const noLiff = await handleLiffWatchStart(startRequest({ idToken: 'h.p.s', key: KEY }), env, { fetchImpl: lineApi().fetchImpl, now: NOW });
  assert.equal(noLiff.status, 503);
  assert.equal(database.prepare('SELECT COUNT(*) n FROM line_price_watches').get().n, 0);
  const none = await (await handleLiffWatchStart(startRequest({ idToken: 'h.p.s', key: 'RAKUTEN:no:record' }), liffEnv, { fetchImpl: lineApi().fetchImpl, now: NOW })).json();
  assert.equal(none.status, 'no_record');
  for (let i = 0; i < 20; i += 1) {
    database.prepare(`INSERT INTO line_price_watches (line_user_id, record_key, product_name, start_price, notified_price, status, created_at, updated_at, notified_at)
      VALUES (?, ?, 'x', 100, 0, 'ACTIVE', 't', 't', '')`).run(USER, `K${i}`);
  }
  const limit = await (await handleLiffWatchStart(startRequest({ idToken: 'h.p.s', key: KEY }), liffEnv, { fetchImpl: lineApi().fetchImpl, now: NOW })).json();
  assert.equal(limit.status, 'limit');
  assert.equal(database.prepare("SELECT COUNT(*) n FROM growth_events WHERE event_type='line_watch_started'").get().n, 0);
});

test('LIFF: LINE の外のブラウザ用に、LIFF のページへ「LINE アプリで開く」と「送信して始める」を持たせる（2026-12-07）', async () => {
  const { observe, env } = setup();
  observe(KEY, '2026-11-07', 4980);
  const liffEnv = { ...env, LINE_LIFF_WATCH_ID: LIFF_ID };
  const page = await (await handleLiffWatchPage(new Request(`https://hoshilu.app/line/liff-watch?key=${encodeURIComponent(KEY)}&from=drops`), liffEnv, { now: NOW })).text();
  assert.match(page, new RegExp(`data-app="https://line\\.me/R/app/${LIFF_ID}\\?key=RAKUTEN%3Ashop%3Aitem-1&amp;from=drops"`, 'u'));
  assert.match(page, /id="liffWatchApp"[^>]*hidden>LINE アプリで開く</u);
  assert.match(page, /id="liffWatchFallback"[^>]*hidden>LINE で『送信』して始める</u);
  const fetchImpl = async () => new Response(JSON.stringify({ basicId: '@hoshilu' }), { status: 200 });
  const step = await (await handleLineWatchStart(new Request(`https://hoshilu.app/line/watch?key=${encodeURIComponent(KEY)}&from=drops`), liffEnv, { fetchImpl, now: NOW })).text();
  assert.match(step, /id="lineWatchFallback" href="\/line\/watch\/open\?[^"]*&amp;via=message"[^>]*hidden>LINE で『送信』して始める</u);
});
