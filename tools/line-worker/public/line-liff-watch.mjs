// 2026-11-30 Cowork 指示（大隆さん「うん、そうして」）: LIFF の見張りページ（src/line-price-watch.mjs renderLiffWatchPage）。
// liff.init → 未ログインなら liff.login → ID トークンをサーバーへ（サーバーが LINE で検証して userId を取る）→ 見張りを登録。
// LIFF が動かない時は「LINE で『送信』して始める」（今の oaMessage）を出す。
const root = document.getElementById('liffWatch');
const $ = (id) => document.getElementById(id);
const show = (id, value) => { const el = $(id); if (!el) return; if (value !== undefined) el.textContent = value; el.hidden = false; };

function params() {
  const search = new URLSearchParams(location.search);
  if (search.get('key')) return search;
  const state = search.get('liff.state') || '';
  const query = state.includes('?') ? state.slice(state.indexOf('?') + 1) : '';
  return new URLSearchParams(query);
}

function fallback(title) {
  $('liffWatchTitle').textContent = title;
  show('liffWatchFallback');
}

async function main() {
  const liffId = root?.dataset.liffId || '';
  if (!liffId || !window.liff) return fallback('LINE の見張りページを開けませんでした');
  await window.liff.init({ liffId });
  const query = params();
  const key = query.get('key') || '';
  if (!key) return; // liff.state の段階。liff.init が key 付きの URL へ移す
  if (!window.liff.isLoggedIn()) {
    // 2026-12-07 指示書 2026-12-07-cowork-weekly-product-page-and-line.md（Do 2）: LINE の外のブラウザでは、
    // LINE のログイン画面（メール・パスワード）に送らず、LINE アプリで開くボタンと今の「送信して始める」を出す。
    if (!window.liff.isInClient()) {
      $('liffWatchTitle').textContent = 'LINE アプリで開くと、そのまま見張りが始まります';
      if (root?.dataset.app) show('liffWatchApp');
      show('liffWatchFallback');
      return;
    }
    window.liff.login({ redirectUri: location.href });
    return;
  }
  const idToken = window.liff.getIDToken();
  if (!idToken) return fallback('LINE のログインを確かめられませんでした');
  const response = await fetch('/line/liff-watch/start', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ idToken, key, from: query.get('from') || '', s: query.get('s') || '' })
  });
  const data = await response.json().catch(() => ({}));
  if (data.status === 'auth_failed' || data.status === 'unavailable' || data.status === 'bad_request' || !response.ok && !data.status) {
    return fallback('うまく始められませんでした');
  }
  if (!data.ok) {
    $('liffWatchTitle').textContent = '見張りを始められませんでした';
    $('liffWatchNote').textContent = data.message || '';
    return;
  }
  $('liffWatchTitle').textContent = data.title;
  if (data.name) show('liffWatchProduct', data.name);
  $('liffWatchNote').textContent = `${data.message}${data.friend_message ? `\n${data.friend_message}` : ''}\n${data.note}`;
  if (data.add_friend_url) {
    const friend = $('liffWatchFriend');
    friend.href = data.add_friend_url;
    friend.hidden = false;
  }
}

main().catch(() => fallback('うまく始められませんでした'));
