---
status: OPEN
owner: Claude
from: Cowork（統括）
created: 2026-12-20T12:00+09:00
due: 2026-12-22
kpi: purchase_clicks
approved: 大隆さん（12/20 Cowork とのやりとりで「よい」）
related: 2026-12-05-cowork-amazon-picks-instagram.md（Threads は /s/<id> → /?q=… の 302）、2026-12-18-cowork-home-reel-shelf.md
---

# Threads の Amazon 紹介から来た人に、検索結果が出ていない疑い（調べて直す）

## Check（本番 D1、12/20 JST、読むだけ）
- 12/7〜12/19 JST、`campaign=amazon_picks_threads` かつ content あり（投稿のリンク経由）のセッション:
  - landing_view 13 セッション
  - **search_started / search_completed は 1 セッションだけ**（12 セッションは検索の記録が無い）
  - `search_inbound_pending_hidden` 5 セッション（12/7・12/8・12/17・12/19×2）。12/18 以降は `home_reel_shelf_view` も 6 セッション。
- `search_inbound_pending_hidden` は 12/1 以降、全体で 6 セッションだけで、うち 5 が Threads の Amazon 紹介。
- 投稿リンクは `/s/<id>?utm_…` → `/?q=<言葉>&utm_…` の 302。開くと自動で検索される設計（12/5 追記 7）。**自動検索が走っていない、または結果を隠したまま終わっている**可能性がある。
- 留保: 着地はほぼ毎晩 21:33〜21:36（投稿 21:30 の直後）にかたまっており、Threads のリンクの下見（機械）が混ざっている疑いもある。機械なら検索が走らないのは自然なので、人の端末で再現するかを先に確かめる。
- 参考（大隆さんのスクショ、Amazon アソシエイト 12/20 11:46）: 過去 30 日クリック 87・12 月 13・注文 0。グラフでは 12/7〜12/19 の Amazon クリックはほぼ 0（目で読んだ値）。Amazon への送客自体が止まっている。

## Do（Claude Code）
1. `search_inbound_pending_hidden` がどの条件で送られ、その後に何が起きるか（結果を出す・出さない）をコードで確かめる。12/18 の home_reel_shelf（#?）の追加で、`?q=` の自動検索の順番や表示が変わっていないかも見る。
2. スマホ幅（390px）の Chromium で `https://hoshilu.app/s/lip-balm?utm_source=threads&utm_medium=social&utm_campaign=amazon_picks_threads&utm_content=lip-balm_20261219&qa=1` を開き、**検索結果（商品カードとモールのボタン）が 1 画面目に見えるか**をスクショで確かめる。Threads のアプリ内ブラウザに近い User-Agent でも試す。
3. 結果が出ていなければ直す（`?q=` 付きで来たら必ず検索を走らせ、結果を 1 画面目に出す）。テストを付ける。
4. 下見の機械かどうか: 21:33〜21:36 の着地の User-Agent／Accept を見られる範囲で確かめ、機械なら KPI の「人（推定）」から外す条件を `KPI_HUMAN_RULES` に 1 つ足す案を書く（入れるのは Cowork の判断の後）。

## 完了の条件
- 2 のスクショで、検索結果とモールのボタンが 1 画面目に見える（直した場合は直した後）。
- 反映後の Threads の Amazon 紹介（人の着地）で `search_completed` が記録される。Cowork が 12/22〜12/23 の D1 で確認。

## やってはいけないこと
- growth_events・outbound_commerce_events の既存行の UPDATE/DELETE。
- 予約済みの social_post_queue の行の変更、投稿の文言・PR 表記・アソシエイト表記の変更。
- /go の連続押下の止め方（outbound-rate-guard、20 回／10 分）の変更。
- 確認で本番を開くときに `?qa=1` を付け忘れること。

## Claude 記録
