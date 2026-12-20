// 2026-12-18 受信箱 2026-12-18-cowork-home-reel-shelf.md（大隆さん承認）: トップの「今日の値下がり」の上に
// 「Instagramで紹介中」の棚。並べ方・カードの形は「今日の値下がり」とまったく同じ（同じ部品の class を使う）。
// 中身は /api/media/reel-shelf（公開済みの商品紹介リールの商品・新しい順に最大 8 件）。0 件の日は棚ごと出さない。
// Instagram から来た人（utm_source=instagram か referrer が instagram）は見出しだけ変え、最新の 1 件を左端に。
const root = document.getElementById('reelShelf');
const list = document.getElementById('reelShelfList');
const note = document.getElementById('reelShelfNote');
const title = document.getElementById('reelShelfTitle');
const lead = document.getElementById('reelShelfLead');
const yen = (value) => `¥${Math.round(Number(value) || 0).toLocaleString('ja-JP')}`;

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

// userAgent: Instagram のアプリ内ブラウザは参照元を送らないが、UA に「Instagram」が入る（12/20 仮想100人テスト: プロフィールのリンクから来た人にも同じ見出しを）
export function cameFromInstagram(search = '', referrer = '', stored = '', userAgent = '') {
  if (/\bInstagram\b/u.test(String(userAgent || ''))) return true;
  try {
    if (new URLSearchParams(search).get('utm_source')?.toLowerCase() === 'instagram') return true;
  } catch {}
  try {
    if (referrer && /(^|\.)instagram\.com$/u.test(new URL(referrer).hostname.toLowerCase())) return true;
  } catch {}
  return String(stored || '').toLowerCase() === 'instagram';
}

function image(src, className, size) {
  const img = el('img', className);
  img.src = src;
  img.alt = '';
  img.loading = 'lazy';
  img.decoding = 'async';
  img.referrerPolicy = 'no-referrer';
  img.width = size;
  img.height = size;
  return img;
}

export function reelShelfCard(item) {
  const li = el('li', 'top-drop reel-shelf-item');
  const link = el('a', 'top-drop-card reel-shelf-card');
  link.href = String(item.href || '').startsWith('/product?') ? item.href : '/';
  link.dataset.reelDate = String(item.date || '');
  link.dataset.reelKey = String(item.record_key || '');
  const figure = el('span', 'top-drop-figure reel-shelf-figure');
  const cover = String(item.cover_url || '');
  const photo = String(item.photo_url || '');
  figure.append(image(/^https:\/\//u.test(cover) ? cover : photo, /^https:\/\//u.test(cover) ? 'reel-shelf-cover' : '', 160));
  figure.append(el('span', 'top-drop-rate reel-shelf-badge', '▶ リール'));
  // 2026-12-19 大隆さん「ホシル内のここでもリール再生ボタン押したら再生できるようにして」:
  // 画像（▶ リール）を押すと、その場で動画を再生する。下の文字の部分を押すと商品ページへ（今までどおり）
  const video = String(item.video_url || '');
  if (/^https:\/\/hoshilu\.app\/social\/reels\/product\/\d{8}\.mp4$/u.test(video)) {
    figure.dataset.video = video;
    figure.setAttribute('role', 'button');
    figure.setAttribute('aria-label', `${item.name || '商品'}のリールを再生`);
    figure.append(el('span', 'reel-shelf-play', '▶'));
    figure.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      openReelPlayer({ video, name: String(item.name || ''), href: link.href, date: String(item.date || ''), key: String(item.record_key || '') });
    });
  }
  // 右下に商品の本物の写真を小さな丸角で（0 秒の画が無い時は写真が主役なので重ねない）
  if (/^https:\/\//u.test(cover) && /^https:\/\//u.test(photo)) figure.append(image(photo, 'reel-shelf-photo', 56));
  const body = el('span', 'top-drop-body');
  if (item.genre) body.append(el('span', 'top-drop-genre', item.genre));
  body.append(el('strong', 'top-drop-name', item.name));
  const prices = el('span', 'top-drop-prices');
  prices.append(el('b', '', yen(item.price)));
  body.append(prices);
  if (item.mall) body.append(el('span', 'top-drop-mall', item.mall));
  if (item.checked) body.append(el('span', 'top-drop-mall reel-shelf-checked', item.checked));
  link.append(figure, body);
  li.append(link);
  return li;
}

// その場で再生する画面（縦長の動画・閉じる・商品を見る）。音は押した操作のあとなので出せる
let player = null;
export function openReelPlayer({ video, name, href, date = '', key = '' }) {
  if (typeof document === 'undefined') return;
  player?.close?.();
  const dialog = el('dialog', 'reel-player');
  dialog.setAttribute('aria-label', `${name}のリール`);
  const box = el('div', 'reel-player-box');
  const close = el('button', 'reel-player-close', '×');
  close.type = 'button';
  close.setAttribute('aria-label', '閉じる');
  const media = el('video', 'reel-player-video');
  media.src = video;
  media.controls = true;
  media.playsInline = true;
  media.setAttribute('playsinline', '');
  media.preload = 'auto';
  const actions = el('div', 'reel-player-actions');
  const go = el('a', 'reel-player-go', '商品を見る →');
  go.href = href;
  go.dataset.reelDate = date;
  go.dataset.reelKey = key;
  actions.append(el('span', 'reel-player-name', name), go);
  box.append(close, media, actions);
  dialog.append(box);
  const shut = () => { try { media.pause(); } catch {} dialog.remove(); if (player === dialog) player = null; };
  close.addEventListener('click', shut);
  dialog.addEventListener('close', shut);
  dialog.addEventListener('click', (event) => { if (event.target === dialog) dialog.close(); });
  document.body.append(dialog);
  player = dialog;
  if (typeof dialog.showModal === 'function') dialog.showModal(); else dialog.setAttribute('open', '');
  media.play?.()?.catch?.(() => {});
  announce('hoshilu:reel-shelf-play', { date, key });
}

function announce(name, detail = {}) {
  try { window.dispatchEvent(new CustomEvent(name, { detail })); } catch {}
}

async function main() {
  if (!root || !list) return;
  try {
    const response = await fetch('/api/media/reel-shelf', { headers: { accept: 'application/json' } });
    const data = await response.json();
    const items = Array.isArray(data?.items) ? data.items.filter((item) => /^https:\/\//u.test(String(item?.cover_url || item?.photo_url || ''))) : [];
    if (!data?.ok || !items.length) return;
    const instagram = cameFromInstagram(location.search, document.referrer, window.HoshiluGrowthAttribution?.source, navigator.userAgent);
    if (instagram) {
      // 並べ方は同じ横スクロールのまま、見出しだけ変える。最新の 1 件（API は新しい順）を左端に
      if (title) title.textContent = 'Instagramで見た商品、ここにあります';
      root.classList.add('from-instagram');
      // 12/20 再テスト・大隆さん「改善案を進めて」: Instagram から来た人は加湿器などの商品を探しに来ているので、
      // 棚を検索欄より上に出す（「ボタンや文字が多くて、どこにあるか分からない」26 人）
      const form = document.getElementById('knowledgeForm');
      if (form && form.parentNode === root.parentNode) {
        root.parentNode.insertBefore(root, form);
        root.classList.add('reel-shelf-first');
      }
    }
    list.replaceChildren(...items.slice(0, 8).map(reelShelfCard));
    if (note) note.textContent = String(data.note || '');
    if (lead && instagram) lead.textContent = 'リールで紹介した商品はこちら';
    root.classList.remove('hidden');
    // 棚が見えたら 1 回だけ数える（growth-analytics.mjs が受けて送る。商品は送らない）
    if ('IntersectionObserver' in window) {
      const observer = new IntersectionObserver((entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer.disconnect();
        announce('hoshilu:reel-shelf-view', { instagram });
      }, { threshold: 0.4 });
      observer.observe(root);
    } else {
      announce('hoshilu:reel-shelf-view', { instagram });
    }
  } catch {}
}

if (typeof document !== 'undefined' && root) main();
