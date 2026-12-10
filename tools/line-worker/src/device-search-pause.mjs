// 2026-12-03 大隆さん承認「同じ端末で異常な検索をするとその端末からストップする機能を実装して。解除には問合せが必要にして」
// 指示書: docs/handoff/claude-inbox/2026-12-03-cowork-device-search-pause.md
//
// 事実（本番 D1、11/24〜12/1）: 7 日のセッションの半分・モールクリックの 7 割が、Turnstile を通る 2 台の
// ブラウザ（visitor_id を保ったまま 8〜15 分おき・3 時間に 15〜20 セッション）だった。
//
// ・端末: 画面が送る x-hoshilu-visitor（UUID）を秘密鍵で混ぜたハッシュ（日替わりにしない。止めた端末を後で探すため）。
//   無い・形式違いは tokenlessClientKey と同じ日替わり IP ハッシュで、しきい値は 3 倍（携帯回線・会社で IP を共有する）。
// ・数える: device_search_log に検索 1 回 1 行（サーバーで数える。クライアントの growth_events は使わない）。
// ・止める条件（どれか 1 つ）: 3 時間で別々のセッション 10 以上／1 時間で 60 回以上／24 時間で 200 回以上。
//   1 つのタブで続けて検索する人は止めない（セッションを替えて繰り返すのが機械の形）。
// ・止めたら device_pauses に 1 行。DEVICE_PAUSE_MODE=enforce の時だけ、次の検索から 429 DEVICE_PAUSED（受付番号付き）。
//   log の時は device_pauses に mode='log' で残すだけで止めない。off は何もしない。
// ・解除は管理者だけ（POST /admin/device-pause/release）。解除時刻より前の検索は数えない。
// ・人を止めないことを優先: 表が無い・D1 が失敗した時は止めない（検索はそのまま通す）。
// 検索文・IP・visitor_id は生で残さない。

import { tokenlessClientKey } from './tokenless-search.mjs';

export const DEVICE_PAUSE_ERROR = 'DEVICE_PAUSED';
export const DEVICE_PAUSE_EVENT_TYPE = 'device_paused';
export const DEVICE_VISITOR_HEADER = 'x-hoshilu-visitor';
export const DEVICE_SESSION_HEADER = 'x-hoshilu-session';
export const DEVICE_PAUSE_LIMITS = Object.freeze({ sessions3h: 10, searches1h: 60, searches24h: 200 });
export const DEVICE_PAUSE_IP_MULTIPLIER = 3;
export const DEVICE_SEARCH_LOG_RETENTION_MS = 2 * 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;
export const DEVICE_REF_PATTERN = /^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/u;
const REF_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const PRUNE_PROBABILITY = 0.02;

const toHex = (bytes) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');

export function devicePauseMode(env = {}) {
  const value = String(env.DEVICE_PAUSE_MODE ?? '').trim().toLowerCase();
  if (value === 'enforce' || value === 'off') return value;
  return 'log';
}

async function sha256Hex(text) {
  return toHex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))));
}

// 端末キー: visitor があれば v:<16桁>（日替わりにしない）、無ければ tokenlessClientKey と同じ ip:<16桁>（日替わり）。
export async function deviceSearchIdentity(request, env = {}, { now = new Date(), ipKey = tokenlessClientKey } = {}) {
  const headers = request?.headers;
  const visitor = String(headers?.get?.(DEVICE_VISITOR_HEADER) || '').trim();
  const session = String(headers?.get?.(DEVICE_SESSION_HEADER) || '').trim();
  const secret = String(env.TURNSTILE_SECRET_KEY || '');
  if (UUID_PATTERN.test(visitor)) {
    const deviceKey = `v:${(await sha256Hex(`device|${visitor.toLowerCase()}|${secret}`)).slice(0, 16)}`;
    const sessionKey = UUID_PATTERN.test(session)
      ? (await sha256Hex(`session|${session.toLowerCase()}|${secret}`)).slice(0, 12) : '';
    return { deviceKey, sessionKey, multiplier: 1 };
  }
  const ip = String(headers?.get?.('cf-connecting-ip') || '').trim();
  if (!ip || typeof ipKey !== 'function') return null;
  // IP の代わりの時はセッションが分からないので数えない（量の 2 条件だけで、しきい値は 3 倍）。
  return { deviceKey: await ipKey(ip, env, now), sessionKey: '', multiplier: DEVICE_PAUSE_IP_MULTIPLIER };
}

export function devicePauseReason(counts, multiplier = 1) {
  const m = Math.max(1, Number(multiplier) || 1);
  if (Number(counts?.sessions3h || 0) >= DEVICE_PAUSE_LIMITS.sessions3h * m) return 'SESSIONS_3H';
  if (Number(counts?.searches1h || 0) >= DEVICE_PAUSE_LIMITS.searches1h * m) return 'SEARCHES_1H';
  if (Number(counts?.searches24h || 0) >= DEVICE_PAUSE_LIMITS.searches24h * m) return 'SEARCHES_24H';
  return '';
}

export function newDeviceRefCode(randomBytes = (n) => crypto.getRandomValues(new Uint8Array(n))) {
  const bytes = randomBytes(8);
  const chars = Array.from(bytes, (byte) => REF_ALPHABET[byte % REF_ALPHABET.length]).join('');
  return `${chars.slice(0, 4)}-${chars.slice(4, 8)}`;
}

export function devicePausedError(refCode) {
  const error = new Error(DEVICE_PAUSE_ERROR);
  error.refCode = DEVICE_REF_PATTERN.test(String(refCode || '')) ? String(refCode) : '';
  return error;
}

// 検索 1 回を記録し、しきい値を超えたら device_pauses に 1 行入れる。失敗しても投げない。
export async function recordDeviceSearch(env, identity, { mode, now = new Date(), existing = null, random = Math.random } = {}) {
  const db = env?.PRODUCT_DB;
  if (!db || !identity?.deviceKey || mode === 'off') return { recorded: false };
  const nowIso = now.toISOString();
  try {
    await db.prepare('INSERT INTO device_search_log (device_key, session_key, occurred_at) VALUES (?1, ?2, ?3)')
      .bind(identity.deviceKey, identity.sessionKey || '', nowIso).run();
    if (random() < PRUNE_PROBABILITY) {
      await db.prepare('DELETE FROM device_search_log WHERE occurred_at < ?1')
        .bind(new Date(now.getTime() - DEVICE_SEARCH_LOG_RETENTION_MS).toISOString()).run();
    }
    // 止めている（mode が今と同じで解除されていない）端末は数え直さない。
    if (existing && !existing.released_at && (existing.mode === mode || existing.mode === 'enforce')) return { recorded: true, paused: false };
    // 解除後は、解除時刻より前の検索を数えない（すぐ再停止しない）。
    const floor = existing?.released_at ? String(existing.released_at) : '';
    const counts = await db.prepare(
      `SELECT COUNT(DISTINCT CASE WHEN occurred_at >= ?2 AND session_key <> '' THEN session_key END) AS sessions3h,
              SUM(CASE WHEN occurred_at >= ?3 THEN 1 ELSE 0 END) AS searches1h,
              COUNT(*) AS searches24h
         FROM device_search_log
        WHERE device_key = ?1 AND occurred_at >= ?4 AND occurred_at >= ?5`
    ).bind(
      identity.deviceKey,
      new Date(now.getTime() - 3 * HOUR_MS).toISOString(),
      new Date(now.getTime() - HOUR_MS).toISOString(),
      new Date(now.getTime() - 24 * HOUR_MS).toISOString(),
      floor
    ).first();
    const reason = devicePauseReason(counts, identity.multiplier);
    if (!reason) return { recorded: true, paused: false };
    const refCode = newDeviceRefCode();
    // 同じ端末は 1 行。解除済み、または log で残した行を enforce で止め直す時だけ上書きする。
    const result = await db.prepare(
      `INSERT INTO device_pauses (device_key, ref_code, reason, mode, paused_at, released_at, released_note)
       VALUES (?1, ?2, ?3, ?4, ?5, NULL, NULL)
       ON CONFLICT(device_key) DO UPDATE SET ref_code = excluded.ref_code, reason = excluded.reason, mode = excluded.mode,
         paused_at = excluded.paused_at, released_at = NULL, released_note = NULL
       WHERE device_pauses.released_at IS NOT NULL OR (device_pauses.mode = 'log' AND excluded.mode = 'enforce')`
    ).bind(identity.deviceKey, refCode, reason, mode, nowIso).run();
    const paused = Number(result?.meta?.changes ?? 0) === 1;
    if (paused && mode === 'enforce') {
      await db.prepare(
        `INSERT INTO growth_events (event_id,event_type,locale,source,medium,campaign,content,marketplace,occurred_at,traffic_class)
         VALUES (?1,?2,'JA','server','device_pause','',?3,'',?4,'UNATTRIBUTED')`
      ).bind(crypto.randomUUID(), DEVICE_PAUSE_EVENT_TYPE, refCode, nowIso).run().catch(() => {});
    }
    if (paused) console.warn('DEVICE_SEARCH_PAUSED', { mode, reason, ref_code: refCode, ip_fallback: identity.multiplier > 1 });
    return { recorded: true, paused, reason, refCode: paused ? refCode : '' };
  } catch (error) {
    console.warn('DEVICE_SEARCH_PAUSE_UNAVAILABLE', { code: String(error?.message || error).slice(0, 80) });
    return { recorded: false };
  }
}

// /api/knowledge の入口（Turnstile 等の確認の後、Gemini・モール API の前）で呼ぶ。
// enforce で止めている端末なら DEVICE_PAUSED を投げる。数えるのは waitUntil で（検索を待たせない）。
export async function gateDeviceSearch(env, request, ctx, { now = new Date(), ipKey = tokenlessClientKey } = {}) {
  const mode = devicePauseMode(env);
  if (mode === 'off' || !env?.PRODUCT_DB) return;
  let identity = null;
  try { identity = await deviceSearchIdentity(request, env, { now, ipKey }); } catch { identity = null; }
  if (!identity) return;
  const lookup = async () => {
    try {
      return { ok: true, row: await env.PRODUCT_DB.prepare(
        'SELECT ref_code, mode, released_at FROM device_pauses WHERE device_key = ?1'
      ).bind(identity.deviceKey).first() };
    } catch (error) {
      // 表が無い（migration 未適用）・D1 の失敗は止めない側に倒す。
      console.warn('DEVICE_SEARCH_PAUSE_UNAVAILABLE', { code: String(error?.message || error).slice(0, 80) });
      return { ok: false, row: null };
    }
  };
  // log の間は検索を 1 ミリ秒も待たせない（照会も記録も後ろで行う）。
  if (mode === 'log') {
    const work = lookup().then((found) => (found.ok ? recordDeviceSearch(env, identity, { mode, now, existing: found.row }) : null));
    if (ctx?.waitUntil) ctx.waitUntil(work); else await work;
    return;
  }
  const found = await lookup();
  if (!found.ok) return;
  const existing = found.row;
  if (existing && existing.mode === 'enforce' && !existing.released_at) {
    throw devicePausedError(existing.ref_code);
  }
  const work = recordDeviceSearch(env, identity, { mode, now, existing });
  if (ctx?.waitUntil) ctx.waitUntil(work); else await work;
}

// 管理者だけ: POST /admin/device-pause/release {ref_code, note}
export async function handleDevicePauseAdminRoute(request, env, authorize) {
  const url = new URL(request.url);
  if (url.pathname !== '/admin/device-pause/release') return null;
  const headers = { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' };
  if (request.method !== 'POST') return Response.json({ ok: false, error: 'METHOD_NOT_ALLOWED' }, { status: 405, headers });
  if (!await authorize(request, env)) return Response.json({ ok: false, error: 'UNAUTHORIZED' }, { status: 401, headers });
  let body = null;
  try { body = await request.json(); } catch { body = null; }
  const refCode = String(body?.ref_code || '').trim().toUpperCase();
  if (!DEVICE_REF_PATTERN.test(refCode)) return Response.json({ ok: false, error: 'REF_CODE_INVALID' }, { status: 400, headers });
  const note = String(body?.note || '').replace(/[\u0000-\u001f]/gu, ' ').trim().slice(0, 200);
  if (!env?.PRODUCT_DB) return Response.json({ ok: false, error: 'DB_UNAVAILABLE' }, { status: 503, headers });
  const releasedAt = new Date().toISOString();
  const result = await env.PRODUCT_DB.prepare(
    'UPDATE device_pauses SET released_at = ?2, released_note = ?3 WHERE ref_code = ?1 AND released_at IS NULL'
  ).bind(refCode, releasedAt, note).run();
  const released = Number(result?.meta?.changes ?? 0);
  if (!released) return Response.json({ ok: false, error: 'REF_CODE_NOT_PAUSED' }, { status: 404, headers });
  return Response.json({ ok: true, ref_code: refCode, released_at: releasedAt }, { headers });
}
