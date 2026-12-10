// 2026-11-22: LINE の手前の小さなページ（src/line-price-watch.mjs renderLineWatchPage）。
// 1 秒見せてから LINE へ進む。JS が動く時だけ進むので、JS を動かさない機械は「LINE へ進んだ」に数えない。
const open = document.getElementById('lineWatchOpen');
// 2026-12-03 大隆さん「うん」（ボタン 24 回 → LINE へ 3 回。手前のページで止まっている）: 待たずにすぐ LINE へ進む。
// JS が動く時だけ進むのは同じ（機械を「LINE へ進んだ」に数えない）。
if (open?.href) location.replace(open.href);
// 2026-12-07 指示書 2026-12-07-cowork-weekly-product-page-and-line.md（Do 2）: LINE アプリが開かずにこのページに残った時は、
// 3 秒後に今までの「LINE で『送信』して始める」（oaMessage）を出す。LIFF ID が無い時は同じ先なので出さない。
const fallbackLink = document.getElementById('lineWatchFallback');
if (fallbackLink && /LINE が開くと/u.test(document.querySelector('.line-watch-title')?.textContent || '')) {
  setTimeout(() => { if (document.visibilityState === 'visible') fallbackLink.hidden = false; }, 3000);
}
