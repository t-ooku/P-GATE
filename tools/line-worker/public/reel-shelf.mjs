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

export function cameFromInstagram(search = '', referrer = '', stored = '') {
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
    const instagram = cameFromInstagram(location.search, document.referrer, window.HoshiluGrowthAttribution?.source);
    if (instagram) {
      // 並べ方は同じ横スクロールのまま、見出しだけ変える。最新の 1 件（API は新しい順）を左端に
      if (title) title.textContent = 'Instagramで見た商品、ここにあります';
      root.classList.add('from-instagram');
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
