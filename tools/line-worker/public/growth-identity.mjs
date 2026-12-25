export const GROWTH_VISITOR_ID_KEY = 'hoshilu_anonymous_visitor_id';
export const GROWTH_SESSION_ID_KEY = 'hoshilu_anonymous_session';
export const GROWTH_SESSION_TTL_MS = 30 * 60 * 1000;

const VALID_ID = /^[a-f0-9-]{20,64}$/i;
const createId = () => globalThis.crypto.randomUUID();

export function growthVisitorId({
  storage = globalThis.localStorage,
  randomId = createId
} = {}) {
  try {
    const current = storage?.getItem(GROWTH_VISITOR_ID_KEY);
    if (VALID_ID.test(current || '')) return current;
    const created = randomId();
    storage?.setItem(GROWTH_VISITOR_ID_KEY, created);
    return created;
  } catch {
    return randomId();
  }
}

// 2026-12-25 大隆さん「今すぐ直して」（PDCA バックログ A5）: 訪問の印を sessionStorage（タブごとに別）に置いていたため、
// 商品ページを新しいタブで開く（LINE・Instagram のアプリ内・target=_blank）たびに別の訪問になっていた。
// 同じ端末で最後に動いてから 30 分以内なら、タブが違っても同じ訪問にする（localStorage。使えない時だけ sessionStorage）。
function sharedSessionStorage() {
  try {
    const storage = globalThis.localStorage;
    if (storage && typeof storage.getItem === 'function') { storage.getItem(GROWTH_SESSION_ID_KEY); return storage; }
  } catch {}
  return globalThis.sessionStorage;
}

export function growthSessionId({
  storage = sharedSessionStorage(),
  randomId = createId,
  now = () => Date.now()
} = {}) {
  const nowMs = Number(now());
  try {
    const current = JSON.parse(storage?.getItem(GROWTH_SESSION_ID_KEY) || 'null');
    const touchedAt = Number(current?.touched_at);
    const elapsed = nowMs - touchedAt;
    if (VALID_ID.test(current?.id || '') && Number.isFinite(touchedAt) && elapsed >= 0 && elapsed < GROWTH_SESSION_TTL_MS) {
      storage?.setItem(GROWTH_SESSION_ID_KEY, JSON.stringify({ id: current.id, touched_at: nowMs }));
      return current.id;
    }
    const next = { id: randomId(), touched_at: nowMs };
    storage?.setItem(GROWTH_SESSION_ID_KEY, JSON.stringify(next));
    return next.id;
  } catch {
    return randomId();
  }
}
