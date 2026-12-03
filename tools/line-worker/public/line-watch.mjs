// 2026-11-22: LINE の手前の小さなページ（src/line-price-watch.mjs renderLineWatchPage）。
// 1 秒見せてから LINE へ進む。JS が動く時だけ進むので、JS を動かさない機械は「LINE へ進んだ」に数えない。
const open = document.getElementById('lineWatchOpen');
// 2026-12-03 大隆さん「うん」（ボタン 24 回 → LINE へ 3 回。手前のページで止まっている）: 待たずにすぐ LINE へ進む。
// JS が動く時だけ進むのは同じ（機械を「LINE へ進んだ」に数えない）。
if (open?.href) location.replace(open.href);
