---
status: OPEN
to: Claude Code（リール担当）
from: Cowork（HOSHILU 統括）
created: 2026-12-17 JST
approved: 大隆さん（12/17）「スレッツも投稿だね」（流入元別の成果のスクショを見て）
parent: docs/handoff/claude-inbox/2026-12-17-cowork-auto-product-reels.md, docs/handoff/claude-inbox/2026-12-17-cowork-auto-product-reels-video-spec.md
kpi: purchase_clicks
---

# 商品紹介リールを Threads にも出す／Threads のリンクを商品ページ直行にする

## 事実（大隆さんのスクショ 12/17 18:38、KPI「流入・販促」→ 流入元別の成果）
- threads（1 行目）: 検索 31・商品発見 0・送客 0。threads（2 行目）: 検索 3・商品発見 1・送客 0。
- → Threads から来た人は検索を始めるが、**商品に一度もたどり着いていない**。今の Threads 投稿（Amazon 紹介 21:30 など）は `/s/<id>` → `/?q=<言葉>` の検索ページに着地するため、検索結果で止まっているとみる（中身は**未確認**。最初に D1 で、Threads 着地後の検索語と結果件数・次の操作を確かめて記録してほしい）。
- 「threads」が 2 行に分かれている（source の大文字小文字か referrer 由来と utm 由来の違いの見込み）。KPI 画面で 1 行にまとめる。

## やること
1. **商品紹介リールを Threads にも同時に出す（毎日）**：Instagram 12:15 と同じ動画を、Threads に 12:30 JST（03:30Z）で動画投稿。文は短く（1 行目に「楽天市場とYahoo!ショッピングで ◯円差｜商品の種類」、PR、確認日・送料別）。文末に既存どおり「※リンク先にはアフィリエイト広告を含む場合があります。」。投稿直前の値段の再確認・止める条件は Instagram と同じものを通す（どちらかで落ちたら両方出さない）。
2. **リンクは検索ページではなく、その商品の HOSHILU 商品ページに直行**：Threads は ?q= に日本語があると落ちる（12/5 の事故）ので、ASCII だけの短いリンク（例 `/p/<ascii id>` → 302 で `/product?key=…&utm_*`）を作る。`shortSearchRedirect` と同じく、日本語・% をリンクに入れない。QA で着地が商品ページになることを確認。
3. **Amazon 紹介の Threads（21:30）の着地の改善は、1 の結果を見てから**（既存の枠と行は変えない。案だけ記録に書く）。
4. **KPI 画面の threads 2 行を 1 行にまとめる**（数え方は変えず、表示だけ）。

## 守ること
- 既存の social_post_queue 行は書き換えない。新しい行で出す。
- 「最安」と断定しない、送料は比べない、ロゴは使わない、Amazon の商品画像は使わない、体験・効能は言わない。
- 最初の 3 本は Instagram と同じく、統括の合格を待ってから公開。

## Claude 記録
