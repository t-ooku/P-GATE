// 2026-12-11 大隆さん「記事からの流入も期待できるね。ブラウザ（google）での認知や流入も積極的にね」→ 提案 1〜3「全部やって」。
// Search Console（12/7）: 登録済み 313・未登録 2,868（ほとんどが商品ページ）。商品ページは本文が約 640 字・全ページ同じ型で、
// Google が「載せる価値が低い」と見ている可能性が高い。商品ページの main の下（public/product-detail.mjs が描き直さない所）に、
//   1. その商品だけの価格の動きの文章（記録の事実だけ。予想・「買い時」は書かない）
//   2. 似た商品の値下がり（買い物ノートと同じ値下がりの記録から、商品名の近い物を最大 6 件。商品ページ同士のリンクにもなる）
//   3. ジャンルのページ・買い物ノート・関連する記事へのリンク
// を足す。値下がりの記録は買い物ノートと同じ 30 分の共有の結果を使う（ページごとに重い集計をしない）。
import { MEDIA_GENRES } from './owned-media.mjs';

const yen = (value) => `¥${Number(value).toLocaleString('ja-JP')}`;
const slashDate = (value) => String(value || '').replace(/-/gu, '/');
const esc = (value) => String(value ?? '').replace(/[&<>"']/gu, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const productHref = (key) => `/product?key=${encodeURIComponent(key)}`;

export const PRODUCT_GUIDES = Object.freeze([
  Object.freeze({ path: '/ja/track-price-history-before-buying', label: '買う前に価格の記録を見る方法' }),
  Object.freeze({ path: '/ja/is-it-cheaper-to-wait-for-sale', label: 'セールまで待つと本当に安くなる？' }),
  Object.freeze({ path: '/ja/get-notified-when-price-drops', label: '値下がりしたら知らせてもらう方法' })
]);

// その商品の記録から、価格の動きを文章にする（記録した日の値だけ。無い日は数えない）。
export function productPriceStory(snapshot) {
  const series = (snapshot?.history?.series || []).filter((point) => Number(point.price) > 0);
  if (series.length < 2) return [];
  const prices = series.map((point) => Number(point.price));
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  let changes = 0;
  for (let i = 1; i < prices.length; i += 1) if (prices[i] !== prices[i - 1]) changes += 1;
  const first = series[0];
  const last = series[series.length - 1];
  const mall = snapshot.marketplace_label || 'ショップ';
  const lines = [];
  if (min === max) {
    lines.push(`${mall}のこの商品は、HOSHILU が記録した ${series.length} 日間（${slashDate(first.date)}〜${slashDate(last.date)}）、価格が ${yen(min)} のまま変わっていません。`);
    lines.push('値下がりを待つより、在庫や届く日で選ぶ方が早いかもしれません（価格は変わることがあります）。');
    return lines;
  }
  const minDate = series.filter((point) => Number(point.price) === min).at(-1).date;
  const maxDate = series.filter((point) => Number(point.price) === max).at(-1).date;
  const spread = Math.round((1 - min / max) * 100);
  lines.push(`${mall}のこの商品は、HOSHILU が記録した ${series.length} 日間（${slashDate(first.date)}〜${slashDate(last.date)}）に価格が ${changes} 回変わりました。`);
  lines.push(`いちばん安かったのは ${slashDate(minDate)} の ${yen(min)}、いちばん高かったのは ${slashDate(maxDate)} の ${yen(max)} で、差は約 ${spread}% です。`);
  const latest = Number(last.price);
  if (latest === min) lines.push(`${slashDate(last.date)} の ${yen(latest)} は、記録した中でいちばん安い価格です。`);
  else if (latest === max) lines.push(`${slashDate(last.date)} の ${yen(latest)} は、記録した中でいちばん高い価格です。`);
  else lines.push(`${slashDate(last.date)} の ${yen(latest)} は、記録した最安値より ${yen(latest - min)} 高い価格です。`);
  return lines;
}

function bigrams(text) {
  const clean = String(text || '').toLowerCase().replace(/[\s【】［］[\]()（）「」『』・,，.。、!！?？★☆♪♡/|｜:+＋-]+/gu, ' ');
  const set = new Set();
  for (const word of clean.split(' ')) {
    if (word.length === 1) continue;
    for (let i = 0; i + 1 < word.length; i += 1) set.add(word.slice(i, i + 2));
  }
  return set;
}

// 値下がりの記録から、商品名の近い物を選ぶ（同じ商品は除く）。近い物が少なければ下がり幅の大きい物で埋める。
export function relatedDrops(snapshot, drops = [], { limit = 6 } = {}) {
  const list = (Array.isArray(drops) ? drops : []).filter((row) => row?.record_key && row.record_key !== snapshot?.key && row.product_name);
  if (!list.length) return [];
  const own = bigrams(snapshot?.name);
  const scored = list.map((row, index) => {
    const theirs = bigrams(row.product_name);
    let common = 0;
    for (const gram of theirs) if (own.has(gram)) common += 1;
    return { row, score: own.size && theirs.size ? common / Math.sqrt(own.size * theirs.size) : 0, index };
  });
  const near = scored.filter((item) => item.score >= 0.08).sort((a, b) => b.score - a.score || a.index - b.index);
  const rest = scored.filter((item) => item.score < 0.08).sort((a, b) => (b.row.drop_rate || 0) - (a.row.drop_rate || 0) || a.index - b.index);
  return [...near, ...rest].slice(0, limit).map((item) => item.row);
}

export function genreForDrops(rows = []) {
  for (const row of rows) {
    const genre = MEDIA_GENRES.find((item) => item.id === String(row?.category_id || ''));
    if (genre) return genre;
  }
  return null;
}

// main の外に置く「もっと見る」部分。
export function renderProductMore(snapshot, drops = []) {
  if (!snapshot) return '';
  const story = productPriceStory(snapshot);
  const related = relatedDrops(snapshot, drops);
  const genre = genreForDrops(related.slice(0, 3));
  const storyHtml = story.length
    ? `<section class="product-story"><h2>この商品の価格の動き</h2>${story.map((line) => `<p>${esc(line)}</p>`).join('')}<p class="product-story-note">HOSHILU が 1 日 1 回記録した価格です。セールの割引率ではありません。買う前に販売先で今の価格を確かめてください。</p></section>`
    : '';
  const relatedHtml = related.length
    ? `<section class="product-related"><h2>ほかに値下がりしている商品</h2><ul class="product-related-list">${related.map((row) => `<li><a href="${esc(productHref(row.record_key))}">${esc(row.product_name)}</a><span class="product-related-drop">記録の最高値から −${esc(row.drop_rate)}%（${esc(yen(row.latest_price))}）</span></li>`).join('')}</ul></section>`
    : '';
  const links = [
    genre ? `<li><a href="/media/genre/${esc(genre.slug)}">${esc(genre.label)}の値下がりと価格の動き</a></li>` : '',
    '<li><a href="/media/price-drops">今週値下がりした商品（買い物ノート）</a></li>',
    ...PRODUCT_GUIDES.map((guide) => `<li><a href="${esc(guide.path)}">${esc(guide.label)}</a></li>`)
  ].filter(Boolean).join('');
  return `<aside class="product-more" aria-label="関連">${storyHtml}${relatedHtml}<section class="product-links"><h2>あわせて見る</h2><ul>${links}</ul></section></aside>`;
}
