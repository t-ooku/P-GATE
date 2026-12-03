// 2026-12-03 大隆さん承認: 同じ端末から異常な検索が続いたら止める（解除はお問い合わせ）。
// 指示書: docs/handoff/claude-inbox/2026-12-03-cowork-device-search-pause.md
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import {
  DEVICE_PAUSE_LIMITS, DEVICE_REF_PATTERN, deviceSearchIdentity, devicePauseMode, devicePauseReason,
  gateDeviceSearch, handleDevicePauseAdminRoute, newDeviceRefCode
} from '../src/device-search-pause.mjs';
import { tokenlessClientKey } from '../src/tokenless-search.mjs';

const migration = readFileSync(new URL('../migrations/0099_device_search_pause.sql', import.meta.url), 'utf8');

function envWithDb(extra = {}, { withTables = true } = {}) {
  const db = new DatabaseSync(':memory:');
  db.exec(`CREATE TABLE growth_events (event_id TEXT PRIMARY KEY, event_type TEXT NOT NULL, locale TEXT NOT NULL,
    source TEXT NOT NULL DEFAULT '', medium TEXT NOT NULL DEFAULT '', campaign TEXT NOT NULL DEFAULT '',
    content TEXT NOT NULL DEFAULT '', marketplace TEXT NOT NULL DEFAULT '', occurred_at TEXT NOT NULL,
    traffic_class TEXT NOT NULL DEFAULT 'UNATTRIBUTED')`);
  if (withTables) db.exec(migration);
  const env = {
    TURNSTILE_SECRET_KEY: 'secret-for-test', DEVICE_PAUSE_MODE: 'enforce', ...extra,
    PRODUCT_DB: { prepare(sql) { const statement = db.prepare(sql); let values = [];
      return {
        bind(...next) { values = next; return this; },
        async run() { const info = statement.run(...values); return { success: true, meta: { changes: Number(info.changes) } }; },
        async first() { return statement.get(...values) ?? null; }
      }; } }
  };
  return { db, env };
}

const VISITOR = '6c6435c2-1111-4222-8333-444455556666';
const sessionId = (i) => `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`;
const req = ({ visitor = VISITOR, session = sessionId(1), ip = '203.0.113.7' } = {}) => ({
  headers: { get: (name) => ({ 'x-hoshilu-visitor': visitor, 'x-hoshilu-session': session, 'cf-connecting-ip': ip }[name] ?? null) }
});
const T0 = new Date('2026-12-03T00:00:00.000Z');
const at = (minutes) => new Date(T0.getTime() + minutes * 60 * 1000);
const search = (env, request, now) => gateDeviceSearch(env, request, null, { now, ipKey: tokenlessClientKey });

test('DEVICE_PAUSE_MODE は enforce / off 以外（未設定を含む）は log', () => {
  assert.equal(devicePauseMode({}), 'log');
  assert.equal(devicePauseMode({ DEVICE_PAUSE_MODE: 'ENFORCE' }), 'enforce');
  assert.equal(devicePauseMode({ DEVICE_PAUSE_MODE: 'off' }), 'off');
  assert.equal(devicePauseMode({ DEVICE_PAUSE_MODE: 'yes' }), 'log');
});

test('しきい値ちょうどで止まり、1 つ手前では止まらない（IP の代わりは 3 倍）', () => {
  assert.equal(devicePauseReason({ sessions3h: 9, searches1h: 59, searches24h: 199 }), '');
  assert.equal(devicePauseReason({ sessions3h: 10 }), 'SESSIONS_3H');
  assert.equal(devicePauseReason({ searches1h: 60 }), 'SEARCHES_1H');
  assert.equal(devicePauseReason({ searches24h: 200 }), 'SEARCHES_24H');
  assert.equal(devicePauseReason({ sessions3h: 29, searches1h: 179, searches24h: 599 }, 3), '');
  assert.equal(devicePauseReason({ searches1h: 180 }, 3), 'SEARCHES_1H');
  assert.deepEqual(DEVICE_PAUSE_LIMITS, { sessions3h: 10, searches1h: 60, searches24h: 200 });
});

test('受付番号は XXXX-XXXX（紛らわしい文字なし）', () => {
  for (let i = 0; i < 50; i += 1) assert.match(newDeviceRefCode(), DEVICE_REF_PATTERN);
  assert.doesNotMatch('ABCD-EF0I', DEVICE_REF_PATTERN);
});

test('visitor・session・IP は生で表に残さない', async () => {
  const { db, env } = envWithDb();
  await search(env, req(), T0);
  const row = db.prepare('SELECT device_key, session_key FROM device_search_log').get();
  assert.match(row.device_key, /^v:[0-9a-f]{16}$/u);
  assert.match(row.session_key, /^[0-9a-f]{12}$/u);
  const dump = JSON.stringify(db.prepare('SELECT * FROM device_search_log').all());
  assert.equal(dump.includes(VISITOR), false);
  assert.equal(dump.includes(sessionId(1)), false);
  assert.equal(dump.includes('203.0.113.7'), false);
  // 端末キーは日をまたいでも同じ（止めた端末を後で探せる）
  const a = await deviceSearchIdentity(req(), env, { now: T0, ipKey: tokenlessClientKey });
  const b = await deviceSearchIdentity(req(), env, { now: at(60 * 48), ipKey: tokenlessClientKey });
  assert.equal(a.deviceKey, b.deviceKey);
});

test('3 時間に別々のセッション 10 で止まり、次の検索から 429 DEVICE_PAUSED（受付番号付き）', async () => {
  const { db, env } = envWithDb();
  for (let i = 1; i <= 10; i += 1) await search(env, req({ session: sessionId(i) }), at(i * 10));
  const pause = db.prepare('SELECT * FROM device_pauses').get();
  assert.equal(pause.reason, 'SESSIONS_3H');
  assert.equal(pause.mode, 'enforce');
  assert.match(pause.ref_code, DEVICE_REF_PATTERN);
  const event = db.prepare("SELECT content, source FROM growth_events WHERE event_type='device_paused'").get();
  assert.equal(event.content, pause.ref_code);
  await assert.rejects(() => search(env, req({ session: sessionId(11) }), at(120)), (error) => {
    assert.equal(error.message, 'DEVICE_PAUSED');
    assert.equal(error.refCode, pause.ref_code);
    return true;
  });
  // 止めた後の検索は数えない（Gemini・モール API の前で止まる）
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM device_search_log').get().n, 10);
});

test('1 つのタブ（同じセッション）で続けて検索する人は 59 回まで止めない', async () => {
  const { db, env } = envWithDb();
  for (let i = 0; i < 59; i += 1) await search(env, req(), new Date(T0.getTime() + i * 60 * 1000));
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM device_pauses').get().n, 0);
  await search(env, req(), at(59.5));
  assert.equal(db.prepare('SELECT reason FROM device_pauses').get().reason, 'SEARCHES_1H');
});

test('DEVICE_PAUSE_MODE=log は記録するが止めない', async () => {
  const { db, env } = envWithDb({ DEVICE_PAUSE_MODE: 'log' });
  for (let i = 1; i <= 15; i += 1) await search(env, req({ session: sessionId(i) }), at(i * 5));
  const pauses = db.prepare('SELECT mode, reason FROM device_pauses').all();
  assert.deepEqual(pauses.map((row) => ({ ...row })), [{ mode: 'log', reason: 'SESSIONS_3H' }]);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM growth_events WHERE event_type='device_paused'").get().n, 0);
  // enforce に切り替えても、log の行だけでは止めない（もう一度しきい値を超えた時に止める）
  env.DEVICE_PAUSE_MODE = 'enforce';
  await search(env, req({ session: sessionId(16) }), at(80));
  const pause = db.prepare('SELECT mode, ref_code FROM device_pauses').get();
  assert.equal(pause.mode, 'enforce');
  await assert.rejects(() => search(env, req({ session: sessionId(17) }), at(81)), /DEVICE_PAUSED/u);
});

test('DEVICE_PAUSE_MODE=off は数えない', async () => {
  const { db, env } = envWithDb({ DEVICE_PAUSE_MODE: 'off' });
  for (let i = 1; i <= 12; i += 1) await search(env, req({ session: sessionId(i) }), at(i));
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM device_search_log').get().n, 0);
});

test('ヘッダー無しは日替わり IP ハッシュで数え、しきい値は 3 倍（179 回までは止めない）', async () => {
  const { db, env } = envWithDb();
  const noHeader = req({ visitor: null, session: null });
  for (let i = 0; i < 179; i += 1) await search(env, noHeader, new Date(T0.getTime() + i * 10 * 1000));
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM device_pauses').get().n, 0);
  assert.match(db.prepare('SELECT device_key FROM device_search_log').get().device_key, /^ip:[0-9a-f]{16}$/u);
  await search(env, noHeader, at(40));
  assert.equal(db.prepare('SELECT reason FROM device_pauses').get().reason, 'SEARCHES_1H');
  await assert.rejects(() => search(env, noHeader, at(41)), /DEVICE_PAUSED/u);
  // 形式違いの visitor も IP 扱い
  const bad = await deviceSearchIdentity(req({ visitor: 'not-a-uuid' }), env, { now: T0, ipKey: tokenlessClientKey });
  assert.equal(bad.multiplier, 3);
});

test('表が無い（migration 未適用）・D1 の失敗では止めない', async () => {
  const { env } = envWithDb({}, { withTables: false });
  for (let i = 1; i <= 12; i += 1) await search(env, req({ session: sessionId(i) }), at(i));
});

test('解除: 管理者だけ。解除後はすぐ再停止せず、解除時刻より前の検索は数えない', async () => {
  const { db, env } = envWithDb();
  for (let i = 1; i <= 10; i += 1) await search(env, req({ session: sessionId(i) }), at(i));
  const { ref_code: refCode } = db.prepare('SELECT ref_code FROM device_pauses').get();
  const post = (body, origin = 'https://hoshilu.app') => new Request('https://hoshilu.app/admin/device-pause/release', {
    method: 'POST', headers: { 'content-type': 'application/json', origin }, body: JSON.stringify(body)
  });
  const deny = await handleDevicePauseAdminRoute(post({ ref_code: refCode }), env, async () => null);
  assert.equal(deny.status, 401);
  assert.equal(db.prepare('SELECT released_at FROM device_pauses').get().released_at, null);
  const invalid = await handleDevicePauseAdminRoute(post({ ref_code: 'x' }), env, async () => ({ mode: 'bearer' }));
  assert.equal(invalid.status, 400);
  const ok = await handleDevicePauseAdminRoute(post({ ref_code: refCode.toLowerCase(), note: 'お問い合わせで確認' }), env, async () => ({ mode: 'bearer' }));
  assert.equal(ok.status, 200);
  const row = db.prepare('SELECT released_at, released_note FROM device_pauses').get();
  assert.ok(row.released_at);
  assert.equal(row.released_note, 'お問い合わせで確認');
  const again = await handleDevicePauseAdminRoute(post({ ref_code: refCode }), env, async () => ({ mode: 'bearer' }));
  assert.equal(again.status, 404);
  assert.equal(await handleDevicePauseAdminRoute(new Request('https://hoshilu.app/admin/other'), env, async () => ({})), null);
  // 解除後: 解除時刻より前の 10 セッションは数えない
  const releasedAt = new Date(row.released_at);
  const after = (m) => new Date(releasedAt.getTime() + m * 60 * 1000);
  for (let i = 20; i < 29; i += 1) await search(env, req({ session: sessionId(i) }), after(i - 19));
  assert.equal(db.prepare('SELECT released_at IS NOT NULL AS released FROM device_pauses').get().released, 1);
  // 解除後に新しく 10 セッション目で、別の受付番号で止め直す
  await search(env, req({ session: sessionId(29) }), after(11));
  const repaused = db.prepare('SELECT ref_code, released_at FROM device_pauses').get();
  assert.equal(repaused.released_at, null);
  assert.notEqual(repaused.ref_code, refCode);
});

test('画面: 止めた時の文言・受付番号入りのお問い合わせ・ヘッダー送信', () => {
  const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  assert.ok(app.includes('この端末からの検索を一時停止しています。短い時間に多くの検索があったためです。解除をご希望の方は、お問い合わせから受付番号をお知らせください。'));
  assert.ok(app.includes("'/for-sellers?device_ref='"));
  assert.ok(app.includes("'x-hoshilu-visitor':growthVisitorId()"));
  assert.ok(app.includes("'x-hoshilu-session':growthSessionId()"));
  const sellers = readFileSync(new URL('../public/for-sellers.js', import.meta.url), 'utf8');
  assert.ok(sellers.includes('検索の停止の解除（受付番号 '));
});
