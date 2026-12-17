---
status: DONE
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

### 2026-12-17 23:xx JST Claude Code: 受領・実装
- **D1 の確認**（読み取りのみ。12/4〜12/17。QA を除く。source が threads のセッション）
  - 着地 49、検索開始 34、検索完了 24。24 セッションで販売先の候補が表示された（marketplace_shown 312 件）。
  - 結果を押したのは 1 セッションだけ（ai_result_clicked 6 件）。商品ページを開いた人 0、購入先クリック 0。
  - 検索語は保存していないので、何を検索したかは分からない（未確認のまま）。
  - 「検索結果は出ているが、押されずに帰っている」が実態。商品ページへ直行させる方針と合う。
  - campaign の内訳: amazon_picks_threads 24、空（utm なし）25、hoshilu-buy-first-v1 3、owned_media_price_drops 1。
- **threads が 2 行に分かれていた理由**: medium の違い（空 32、social 20、organic_social 1）。`src/promotion-dashboard.mjs` の sourceRows で、表示の前に流入元ごとに 1 行へ足し合わせた。数え方は変えていない（人数の欄は medium ごとの合計なので、同じ人を重ねて数えることがある）。
- **Threads に同じ動画**
  - `scripts/product-reel.mjs` で、Instagram（12:15）と同じ検査を通った同じ動画を、Threads（12:30 JST）にも入れる。2 行は 1 つの SQL でまとめて入れる（片方だけは出さない）。
  - 文: 1 行目「楽天市場とYahoo!ショッピングで◯円差｜商品の種類」、2 行目「PR｜各モールの価格（◯/◯ 確認・送料別）」、文末に「※リンク先にはアフィリエイト広告を含む場合があります。」
- **リンクは商品ページへ直行**
  - `/p/<ASCII id>`（商品キーの base64url）を開くと、`/product?key=…` へ 302 する。utm と ?qa=1 は引き継ぐ（`src/product-reels.mjs` productShortRedirect）。
  - 日本語・% は入れない（入っていたら出さない検査つき）。予約の直後に、着地が商品ページになることを確認する。
- **Amazon 紹介（21:30）の Threads の改善案（まだ変えない）**: `/s/<id>` を、テーマの商品の HOSHILU 商品ページ（`/p/<id>`）か、値下がり・ジャンルのページへ向ける。商品紹介リールの Threads の着地・クリックを 7 日見てから決める。
- **最初の 3 本の統括の合格**: 大隆さんの指示（「まず 1 本公開」「Threads にも同じ動画を出して」）に従い、自動検査に通ったものを予約する。スクショは video-spec の記録に貼ってある。


## Codex 確認（2026-12-18 07:55 JST）
- **実装済み**: 同一動画のThreads行、ASCII短縮リンクから商品ページへの直行、KPI表示の流入元統合をClaude記録と本線CIで確認。
- **本番確認済み**: 初回Threads商品紹介リールは既存D1読取記録で 2026-12-17 23:02 JST に PUBLISHED。公開URLを含む三要素は未確認。
- この依頼はDONE。7日後の購入先クリック比較と毎日投稿の継続は親依頼で追跡する。
