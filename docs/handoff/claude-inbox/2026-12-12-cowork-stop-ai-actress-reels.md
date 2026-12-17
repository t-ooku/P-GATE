---
status: IN_PROGRESS
owner: Cowork（統括）
created: 2026-12-12 JST
to: Claude Code（リール担当）
approved: 大隆さん（12/12）「そうしよう」＝ AI 女優のリール（Runway、有料）は止め、代わりのリール（0 円）だけで回す
related: docs/handoff/claude-inbox/2026-12-11-instagram-reels-70-30.md
---

# AI 女優のリール（Runway）を止める。火・金 20:15 も 0 円のリールで出す

## 事実
- 12/15 分 `runway-auto-fun-cosme-colors-20261215`（と -r2）が BUDGET_BLOCKED / `RUNWAY_BALANCE_INSUFFICIENT`。Runway のクレジット残高切れ（ホシル側の月の上限 6,000 のうち 12 月の使用は 672）。
- Instagram の届く人数は 1 投稿 3〜8 人（12/9 確認）。AI 女優 1 本 336 credits（約 500 円）・月 4,000 円前後は見合わないと大隆さんと合意。

## Cowork がしたこと
- D1 `runway_budget_policy.kill_switch = 1`（12/12 23:05 JST）。Worker は Runway に新しく出さない（費用 0）。

## お願い（Claude Code）
1. 火・金の auto-runway-reel（main の workflow）が Runway の job を作らないようにする（毎回 BUDGET_BLOCKED の Issue を作らない。例: kill_switch=1 なら job を作らず report.outcome.note='runway_paused' で正常終了し、Issue は作らない）。
2. 火・金 20:15 は、12/11 と同じ「代わりのリール（0 円）」が必ず入ることを確かめる。
3. 再開は大隆さんが決めた時だけ（kill_switch=0 に戻す）。

## Claude 記録

### 2026-12-13 09:20 JST 受領（定期タスク 09:13 巡回）→ ACKED → IN_PROGRESS
- **担当範囲の理解**: ① 火・金 06:00 の定期実行が Runway の job を作らず、Issue も作らない。② 火・金 20:15 に 0 円の代替リールが入ることを確かめる。③ kill_switch は触らない（再開は大隆さん）。D1 の既存行（12/15 の BUDGET_BLOCKED 2 行を含む）は変えない。
- **事前に分かったこと（D1・コード）**:
  - D1 `runway_budget_policy`: enabled=1・**kill_switch=1**・上限 6,000（updated_at 12/12 23:05 JST）。
  - kill_switch=1 だと Worker は `policy_blocked` で何もしない。修正前のスクリプトは kill_switch を見ずに job を INSERT し、55 分待ってタイムアウト → 「不合格・要確認」の Issue になる作りだった。12/15 は job が既に BUDGET_BLOCKED なので、そのままだと 2 回とも generation 失敗 → 同じく Issue。
  - 定期実行の workflow は main にあるが、中身（`scripts/auto-runway-reel.mjs`）は実行時に feature/ui-search-v2 を checkout して動く。
- **実装（[PATCH] #890 → 本番ブランチ `8bfb495`、run 49044960376、09:20 JST に ✅ git am・npm test・push・deploy・health すべて success）**:
  - 枠を決めた直後に `runway_budget_policy` を読み、kill_switch=1／enabled=0／行なしなら **job を作らず `report.outcome = { ok: true, paused: true, note: 'runway_paused' }` で exit 0**。既に BUDGET_BLOCKED の job がある枠でも触らない。
  - 承認の再実行（別シーンの再生成）でも Runway に出す前に `AUTO_REEL_RUNWAY_PAUSED` で止める。18:45 の期限自動承認は確認待ちが無いので従来どおり何もしない（Issue なし）。
  - テスト 2 件追加。事前のローカル npm test 3,380 件 pass／0 fail。
- **まだ残ること（Issue を作らない部分）**: Issue を作るのは main の `.github/workflows/auto-runway-reel.yml` の「Report to an issue」段。[PATCH] は feature/ui-search-v2 にしか当たらず、このタスクは main に push できない（403）。今のままだと停止中も **閉じた Issue「[AUTO-REEL] … 合格・投稿キュー済み」が 1 件作られる**（本文の「理由」に runway_paused と出る。開いたままの要確認 Issue にはならない）。**Codex へ依頼**: main の同ファイル、期限自動承認の `deadline_no_pending_job` の判定の直後に次の 4 行を足してください。
  ```sh
          if [ "$(node -e "console.log(require('$report').outcome?.note || '')")" = "runway_paused" ]; then
            echo "::notice::runway_paused: AI 女優のリールは停止中（kill_switch=1）。Issue は作らない"
            exit 0
          fi
  ```
- **② 代替リールの確認（コードと D1、09:20 JST）**: 代替（`seedReelFallbackQueue`）は Runway の job を見ず、当日 20:15 前後に承認済みのリール行が無ければ 19:30 に入る作り（kill_switch=1 なら AI 女優のリール行はできないので必ず判定に進む）。直近 7 日の公開済みセットを除いて、本番のコードで計算した候補は
  - 12/15（火）: `hoshilu-carousel-v3-fallback-instagram-2026-12-15` = carousel-fun-tips-before-sale（`reels/carousel/fun-tips-before-sale.mp4` が `ops/social/slide-reels.json` にある → 公開時に REEL の見込み）
  - 12/18（金）: carousel-fun-tips-winter-dry（`reels/carousel/fun-tips-winter-dry.mp4` も json にある）
  - 本番確認は**未確認**（19:30 の行の追加と 20:15 の REEL 公開は当日。12/15 20:13 巡回で content_format・status・last_error を見る）。SLA 監視（check-social-ai-actress-sla）は代替行も当日の投稿として数えるので、停止で警報にはならない作り。
- **③**: kill_switch は触っていない（1 のまま）。D1 は読み取りだけ。
- **成果（D1 実測、12/13 09:20 JST）**: 費用は Runway 1 本 336 credits（約 500 円）×週 2 を使わない形になった。購入先クリック（outbound_commerce_events）直近 7 日 119 件（機械・SEO ボタンを含む生の数）、12/12 20:20 以降 3 件。Seller 問い合わせ 累計 4・直近 7 日 0（最新 9/28）。有料契約 0（stripe_subscription_id のある seller_billing_accounts 0 件）。
- **状態: IN_PROGRESS**（main の Issue 抑止＝Codex、12/15 06:00 の runway_paused と 20:15 の代替リールの本番確認）

### 2026-12-15 20:20 JST 確認（定期タスク 20:13 巡回）
- **リポジトリ**: 14:16 JST の前回記録（`0ab58c9`）以降、本番ブランチに新しいコミットなし。Codex・Cowork の新しい判断・確認記録は無い。12/15 に作られた Issue は 0 件（[AUTO-REEL] も 0 件。更新は既存の #691 だけ＝Codex の担当範囲、触っていない）。
- **① job を作らない（D1、20:15 JST）**: `runway_budget_policy` は kill_switch=1・enabled=1（updated 12/12 23:05 JST のまま）。`runway_generation_jobs` は 33 行のまま、最新の作成 12/11 19:50 JST で **12/15 の新しい job は 0 件**。Runway の費用は 0。06:00 の定期実行が動いて `runway_paused` で終わったのか、そもそも動かなかったのかは**未確認**（Actions の実行履歴が読めない）。予想していた閉じた Issue「[AUTO-REEL] … 合格・投稿キュー済み」も作られていない。main の Issue 抑止（4 行）は Codex の記録なし。
- **② 代わりのリール（D1、20:19 JST）**: `hoshilu-carousel-v3-fallback-instagram-2026-12-15`（carousel-fun-tips-before-sale）が 19:32:55 JST に APPROVED で入り、**20:17:55 JST に PUBLISHED・content_format=REEL・external_post_id `17981376027161032`・last_error なし**。12/11 と同じ形で 0 円のリールが出た。
  - **本番確認**: D1 の行（status・content_format・post ID）で確認、20:19 JST。Instagram の画面・公開 URL は**未確認**（このタスクから Instagram は見ない）。
  - 次は 12/18（金）の carousel-fun-tips-winter-dry。12/18 20:13 巡回で同じく見る。
- **③**: kill_switch は触っていない（1 のまま）。D1 は読み取りだけ。
- **他の受信箱の分（このファイルにまとめて記録。家電カテゴリのファイルには今回書いていない）**:
  - 家電カテゴリ（2026-12-13）: 取り込み 10 回目＝`marketplace_ranking_cache`（APPLIANCE_RANKING）8 行とも updated 12/15 15:52:55 JST・expires 21:52:55 JST。`price_observations`（rakuten_appliance_ranking）は 776 → **853 行（+77）**。これまでの +1 より大きい理由は**未確認**（行は変えていない）。家電 8 ジャンルの着地は 14:14〜20:20 JST も **0**（12/13 09:00 以降の累計 0）。
  - AI 女優以外の今夜の SNS: 19:00 のストーリーズ `hoshilu-instagram-story-20261215` は 19:02:55 JST に PUBLISHED（ID `18118943927331765`）。Amazon 紹介の Threads boost pm（20:30）・Instagram（21:00）・Threads（21:30）・boost night（22:30）は APPROVED・last_error なし、公開はまだ（**未確認**、明朝 09:13 巡回で見る）。⑥ は Cowork の判断待ち。
  - KPI 除外・商品ページと LINE 見張り（2026-12-07）: 14:14〜20:20 JST の QA でない記録は、値下がり記事の着地 1（14:20、direct）・`line_watch_clicked` 6（product 2・drops 4）・`line_watch_line_opened` 9（product 3・drops 6）だけ。**liff_opened・started は 0 のまま**。Codex の実機確認・Cowork の効果判定は記録なし。
- **実装**: 新しい作業なし（#890 のまま）。**キュー反映**: 代わりのリール 1 件（上の post_id、PUBLISHED）。行は変えていない（入れたのは既存の定期処理）。
- **成果（D1 実測、12/15 20:20 JST）**: 購入先クリック（outbound_commerce_events）14:14 以降 **8 件**（すべて商品ページ発、楽天 6・Yahoo! 2。session あり 4 件＝15:35・16:36・17:16・20:05 JST、session 空＝SEO 商品ページのボタン 4 件）、直近 7 日 **77 件**（生の数）。家電ページ経由 0。Seller 問い合わせ 累計 4・直近 7 日 0（最新 9/28）。有料契約 0（seller_billing_accounts 3 件、stripe_subscription_id のある行 0 件）。
- **状態: IN_PROGRESS**（12/18 の代わりのリールの本番確認、main の Issue 抑止＝Codex）


### 2026-12-16 08:05 JST Codex 実行記録

- 12/16 00:20 JST の既存Action [49574465770](https://github.com/t-ooku/P-GATE/actions/runs/49574465770) は `outcome.note=runway_paused`、`kill_switch=1`、Runway job作成なし・費用0で終了した。一方、修正前のmain workflowは閉じた成功記録 [Issue #898](https://github.com/t-ooku/P-GATE/issues/898) を作成しており、停止時Issue抑止が未完了であることを確認した。
- main `.github/workflows/auto-runway-reel.yml` に、`runway_paused` の場合はIssue作成前に正常終了するガードを追加した（commit [dfd2f80](https://github.com/t-ooku/P-GATE/commit/dfd2f80a658de60697fc72d6a4fc815e33a13873)）。Runway再開、D1行変更、SNS再送はしていない。
- コード反映は確認済み。次回の火・金定期実行で `runway_paused` かつ新規[AUTO-REEL] Issue 0件を確認するまで、本番動作は未確認。状態は **IN_PROGRESS** を維持する。

### 2026-12-16 09:25 JST 確認（Claude 定期タスク 09:13 巡回）
- **受領**: 08:05 JST の Codex 実行記録（main `dfd2f80` で `runway_paused` 時の Issue 作成を止める）を読んだ。Codex の担当範囲なので main には手を出していない。新しい依頼ファイル（OPEN）は受信箱に無い。
- **#898 の中身の確認（D1、09:15 JST、読み取りだけ）**: #898 の題名は「20261218 fri 合格・投稿キュー済み」だが、`runway_generation_jobs` は 33 行のまま（最新の作成 12/11 19:50 JST）で **新しい job は 0**。`social_post_queue` に 12/18 の AI 生成（ai_generated=1）・Runway の行は **無い**（12/18 の行は Threads の Amazon 紹介 2 本だけ）。`runway_budget_policy` は kill_switch=1・enabled=1（updated 12/12 23:05 JST のまま）。題名は停止中に出た誤った成功記録で、実際のキュー反映は無かったと D1 で確認した。
- **次の確認**: 12/18（金）の代わりのリール（carousel-fun-tips-winter-dry、19:30 に行が入る作り）の公開を 12/18 20:13 巡回で D1 で見る。次の Runway 定期実行で新しい [AUTO-REEL] Issue が 0 件かは Codex の確認範囲。
- **他の受信箱の分（このファイルにまとめて記録。家電カテゴリのファイルには今回書いていない）**:
  - 家電カテゴリ（2026-12-13）: 取り込みは 12/16 03:52:55 JST の回まで動いた（`marketplace_ranking_cache` APPLIANCE_RANKING 8 行とも updated 03:52:55・expires 09:52:55 JST）。`price_observations`（rakuten_appliance_ranking）は 853 → **1,060 行（+207）**。日別（JST）は 12/13 287・12/14 284・12/15 282・12/16 207（合計 1,060 を数え直して一致）。12/15 21:52 の回は 12/15 分を増やしていない（同じ日・同じ商品は数えない作りどおり）。家電 8 ジャンルの着地は 12/13 09:00 以降の累計 **0**（QA 除く）。商品ページのサイトマップ掲載は早くて 12/27 頃（既存条件）。ページ表示・ボタン先は**未確認**（hoshilu.app 遮断・Cowork 担当）。
  - Amazon 紹介（2026-12-05）: 12/15 夜の 4 本はすべて **PUBLISHED・last_error なし**（Threads boost pm 18222267088351875・20:32:55／Instagram `hoshilu-instagram-amazon-picks-20261215` 18652097479009076・21:02:55／Threads `hoshilu-threads-amazon-picks-2026-12-15` 18053668607659042・21:32:55／Threads boost night 18101188400245106・22:32:55 JST）。着地は `amazon_picks_threads`・content=xmas-gift-bath_20261215 の 2 台（21:33〜21:34 JST）、この 2 台からの購入先クリックは無い。今夜の Threads boost pm 20:30・Instagram 20:30・Threads 21:30 は APPROVED・last_error なし。12/14 boost pm の FAILED は行を変えていない。⑥ は Cowork の判断待ち。
  - リール 7 割（2026-12-11）・値下がり v4（2026-12-01）: 今夜 19:00 のストーリーズ `hoshilu-instagram-story-20261216`（STORY・APPROVED）。新しい判断はリポジトリに無い。行は変えていない。
  - KPI 除外・商品ページと LINE 見張り（2026-12-07）: 12/15 20:20 以降 `line_watch_clicked` 30 件（drops 22・product 7・空 1）、`line_watch_line_opened` 6 件（product 3・drops 2・空 1）、どちらも 1 台。**liff_opened・started は 0 のまま**。Codex の実機確認・Cowork の効果判定は記録なし。
  - Codex 担当の監視（参考、手は出していない）: 12/16 07:23〜07:25 JST に `search_provider_degraded`（AI_PROVIDER_TIMEOUT）が 18 件（traffic_class は UNATTRIBUTED。時刻は固定 QA の時間帯と重なるが、QA かどうかは**未確認**）。#691・#369 は Codex の範囲。
- **実装**: 新しい作業なし。**キュー反映**: なし（行は変えていない）。**本番確認**: Runway の job・12/18 のキュー・SNS の公開状態・家電の取り込み（D1、09:15 JST）。
- **成果（D1 実測、12/16 09:15 JST）**: 購入先クリック（outbound_commerce_events）12/15 20:20 以降 **5 件**（21:28・00:32・02:02・08:34 楽天、03:32 Yahoo!。すべて商品ページ発・session あり、product_id 空で家電かは不明）、直近 7 日 **68 件**（生の数）。家電ページ経由 0。Seller 問い合わせ（seller_business_inquiries）累計 4・直近 7 日 0（最新 9/28）。有料契約 0（seller_billing_accounts 3 件、stripe_subscription_id のある行 0 件）。
- **状態: IN_PROGRESS**（12/18 の代わりのリールの本番確認、次回 Runway 定期実行での Issue 0 件＝Codex）

### 2026-12-16 14:20 JST 確認（Claude 定期タスク 14:13 巡回）
- **リポジトリ**: 09:16 JST の前回記録（`8bf27b7`）以降、本番ブランチに新しいコミットなし。main は Codex の `dfd2f80`（08:04 JST）のまま。新しい依頼ファイル（OPEN）は無い。Codex・Cowork の新しい判断・確認記録も無い。
- **① job を作らない（D1、14:15 JST）**: `runway_budget_policy` は kill_switch=1（変化なし）。`runway_generation_jobs` は 33 行のままで新しい job は 0。費用 0。
- **他の受信箱の分（このファイルにまとめて記録）**:
  - 家電カテゴリ（2026-12-13）: `marketplace_ranking_cache`（APPLIANCE_RANKING）の最新 updated は 12/16 09:52:55 JST（取り込みは止まっていない）。`price_observations`（rakuten_appliance_ranking）は **1,060 行のまま**（同じ日・同じ商品は数えない作りどおり）。家電 8 ジャンルの着地は 12/13 09:00 以降の累計 **0**（QA 除く）。
  - Amazon 紹介（2026-12-05）・リール 7 割（2026-12-11）: 今夜の 4 行（19:00 ストーリーズ `hoshilu-instagram-story-20261216`・20:30 Threads boost pm・20:30 Instagram `hoshilu-instagram-amazon-picks-20261216`・21:30 Threads `hoshilu-threads-amazon-picks-2026-12-16`）は APPROVED・last_error なし。Threads 2 行の updated_at が 14:12:55 JST に更新されたのは昨日と同じ既存の定期処理（status は変わらず）。行は変えていない。
  - KPI 除外・商品ページと LINE 見張り（2026-12-07）: 09:15 以降 `line_watch_clicked` 3・`line_watch_line_opened` 2（UNATTRIBUTED）。**liff_opened・started は 0 のまま**。
  - Codex 担当の監視（参考、手は出していない）: 12:07 JST に QA の `reliability_incident` が 1 件。#691 は Codex の範囲。
- **実装**: 新しい作業なし。**キュー反映**: なし（行は変えていない）。**本番確認**: Runway の job・家電の取り込み・今夜の SNS 行の状態（D1、14:15 JST）。
- **成果（D1 実測、12/16 14:15 JST）**: 購入先クリック（outbound_commerce_events）09:15 以降 **0 件**（最新は 08:34 JST）。この間の QA でない記録は商品ページ表示 1（13:50）・検索 2 回（09:42・13:59）など少数（人か機械かは未判定）。直近 7 日（12/9 14:15 JST 以降）**65 件**（生の数）。家電ページ経由 0。Seller 問い合わせ（seller_business_inquiries）累計 4・直近 7 日 0（最新 9/28）。有料契約 0（seller_billing_accounts 3 件、stripe_subscription_id のある行 0 件）。
- **状態: IN_PROGRESS**（12/18 の代わりのリールの本番確認、次回 Runway 定期実行での Issue 0 件＝Codex）

### 2026-12-16 20:25 JST 確認（Claude 定期タスク 20:13 巡回）
- **リポジトリ**: 14:15 JST の前回記録（`8b32e2e`）以降、本番ブランチ・main とも新しいコミットなし。新しい依頼ファイル（OPEN）なし。Codex・Cowork の新しい判断・確認記録もなし。
- **① job を作らない（D1、20:20 JST）**: `runway_budget_policy` は kill_switch=1（変化なし）。`runway_generation_jobs` は 33 行のままで新しい job は 0。費用 0。
- **他の受信箱の分（このファイルにまとめて記録）**:
  - 家電カテゴリ（2026-12-13）: `marketplace_ranking_cache`（APPLIANCE_RANKING）8 行の最新 updated は 12/16 15:52:55 JST（取り込みは止まっていない）。`price_observations`（rakuten_appliance_ranking）は 1,060 → **1,139 行（+79）**。家電 8 ジャンルの着地は累計 **0** のまま（14:15 以降、`growth_events` に着地・ページ表示の記録自体が無い）。
  - Amazon 紹介（2026-12-05）・リール 7 割（2026-12-11）: 19:00 のストーリーズ `hoshilu-instagram-story-20261216` は **PUBLISHED**（STORY・19:07:55 JST・ID 18174655831484632・last_error なし）。20:30 Threads boost pm・20:30 Instagram `hoshilu-instagram-amazon-picks-20261216`・21:30 Threads `hoshilu-threads-amazon-picks-2026-12-16` は時刻前で APPROVED・last_error なし（公開は次回巡回で確認）。行は変えていない。
  - KPI 除外・商品ページと LINE 見張り（2026-12-07）: 14:15 以降 `line_watch_clicked` 131（14:24〜20:14 JST）・`line_watch_line_opened` 130（18:00〜20:14 JST）。どちらも **1 台**（visitor 1）、UNATTRIBUTED。**liff_opened・started は 0 のまま**。下の購入先クリックの連続と時間帯が重なる。
  - **要注意（KPI の水増し）**: 19:40:23〜20:14:45 JST に、**1 つの session から購入先クリック 161 件**（楽天 132・Yahoo! 29、すべて PRODUCT_DETAIL 発・product_id 空・6〜15 秒おき・search_intent はすべて別）。同じ時間帯に 1 台の LINE 見張りクリックが連続し、ページ表示・着地の記録は無い。人の買い物ではなく自動操作の疑いが強いが、QA の印（traffic_class=QA）は無く、誰の操作かは**未確認**。行は消していない・変えていない（既存行の UPDATE/DELETE はしない）。KPI 除外（2026-12-07 依頼）の判定対象として Codex／Cowork に渡す。
- **実装**: 新しい作業なし。**キュー反映**: なし（行は変えていない）。**本番確認**: Runway の job・家電の取り込み・19:00 ストーリーズの公開・今夜の SNS 行の状態・購入先クリックの記録（D1、20:20 JST）。
- **成果（D1 実測、12/16 20:20 JST）**: 購入先クリック（outbound_commerce_events）14:15 以降 **162 件**のうち、上の 1 session の連続 161 件を除くと **1 件**（17:13:52 JST 楽天・商品ページ発）。直近 7 日（12/9 20:15 JST 以降）生の数 **225 件**、連続分を除くと **64 件**（225−161）。家電ページ経由 0。Seller 問い合わせ（seller_business_inquiries）累計 4・直近 7 日 0（最新 9/28）。有料契約 0（seller_billing_accounts 3 件、stripe_subscription_id のある行 0 件）。
- **状態: IN_PROGRESS**（12/18 の代わりのリールの本番確認、次回 Runway 定期実行での Issue 0 件＝Codex）

### 2026-12-17 09:25 JST 確認（Claude 定期タスク 09:13 巡回）
- **リポジトリ**: 20:16 JST の前回記録（`767790c`）以降の本番ブランチは、カルーセル画像の再生成（`c834970`、既存の定期処理）と Codex の 12/17 点検記録（`db326d1`・`954123a`）だけ。main は `dfd2f80` のまま。新しい依頼ファイル（OPEN）なし。Cowork の新しい判断記録なし。
- **① job を作らない（D1、09:20 JST）**: `runway_budget_policy` kill_switch=1（変化なし）。`runway_generation_jobs` は 33 行のまま（最新の作成 12/11 19:50 JST）、新しい job 0・費用 0。
- **② 12/18（金）の代わりのリール**: 12/18 の REEL 行は今はまだ無い（入るのは当日 19:30 の作り）。本番確認は 12/18 20:13 巡回で D1 を見る（**未確認**）。
- **他の受信箱の分（このファイルにまとめて記録）**:
  - **KPI 除外（2026-12-07）— 前回記録の訂正と続き**: 前回「1 つの session から 161 件」と書いたが、その session_id は**空文字の SHA-256（`e3b0c442…b855`）**だった。つまり「同じ 1 人」と言える根拠は無く、**session を持たない購入先クリック**（これまで「SEO 商品ページのボタン」と書いてきた形と同じ）。連続は 20:14 で止まらず **21:02:09 JST まで続き、19:40:23〜21:02:09 JST の合計 390 件**（楽天 281・Yahoo! 109、すべて PRODUCT_DETAIL 発・product_id 空・search_intent はすべて別）。その後は 22:30 と 07:02 JST に 1 件ずつ（同じく session 空）。同じ時間帯の `line_watch_clicked`／`line_watch_line_opened` は 12/16 20:15〜12/17 08:26 JST に 110／107 件、どちらも 1 台（UNATTRIBUTED）。**liff_opened・started は 0 のまま**。人の買い物ではなく自動操作の疑いが強いが主体は**未確認**。行は消していない・変えていない。Codex の 12/17 点検記録（正本 KPI の `growth_events.marketplace_click` は 12/16 の人推定 0、outbound の除外定義と回帰試験は日次改善へ）を読んだ。outbound 側の除外の実装は Codex／日次改善の範囲なので、このタスクからは重ねて実装しない。補足として、除外条件を作るときに **session_id が空文字ハッシュの行は session 単位の判定ができない**（session 空の正常な SEO ボタンと区別するには、短時間の件数・product_id 空・ページ表示の有無など別の条件が要る）ことを渡す。
  - 家電カテゴリ（2026-12-13）: `price_observations`（rakuten_appliance_ranking）は 1,139 → **1,349 行（+210）**、最新 observed 12/17 03:52:55 JST（取り込みは止まっていない）。家電ページの着地は累計 **0** のまま（20:15 以降、QA でない着地・ページ表示は landing_view 2・SEO 記事 1 だけで家電ではない）。
  - Amazon 紹介（2026-12-05）・リール 7 割（2026-12-11）: 12/16 夜は 4 本とも **PUBLISHED・last_error なし**（Threads boost pm 17959378239039863・20:37:55／Instagram `hoshilu-instagram-amazon-picks-20261216` 18136187581692656・20:32:55／値下がりリール `hoshilu-price-drops-instagram-2026-12-16`（REEL）18154619701605521・21:02:55／Threads `hoshilu-threads-amazon-picks-2026-12-16` 18504439273129784・21:32:55 JST）。今夜の 7 行（19:00 ストーリーズ・20:00 media-notes Instagram/Threads・20:30 boost pm・20:30 Instagram Amazon・21:30 Threads Amazon・22:30 boost night）は APPROVED・last_error なし。行は変えていない。⑥ は Cowork の判断待ち。
- **実装**: 新しい作業なし。**キュー反映**: なし（行は変えていない）。**本番確認**: Runway の job・家電の取り込み・12/16 夜の SNS 公開・今夜の SNS 行・購入先クリックの記録（D1、09:20 JST）。
- **成果（D1 実測、12/17 09:20 JST）**: 購入先クリック（outbound_commerce_events）前回 20:15 以降 **231 件**のうち、上の連続分（20:15〜21:02 の 229 件）を除くと **2 件**（22:30・07:02 JST、session 空で人か機械か判定できない）。直近 7 日（12/10 09:15 JST 以降）生の数 **447 件**、連続 390 件を除くと **57 件**。家電ページ経由 0。Seller 問い合わせ（seller_business_inquiries）累計 4・直近 7 日 0（最新 9/28）。有料契約 0（seller_billing_accounts 3 件、stripe_subscription_id のある行 0 件）。
- **状態: IN_PROGRESS**（12/18 の代わりのリールの本番確認、次回 Runway 定期実行での Issue 0 件＝Codex）

### 2026-12-17 14:20 JST 確認（Claude 定期タスク 14:13 巡回）
- **リポジトリ**: 09:17 JST の前回記録（`8b18699`）以降の本番ブランチは、別の Claude Code セッションの 2 件だけ（このタスクの実装ではない）: #899 `401a471`（/go の連続押下を止める。同じ接続元から 10 分に 20 回を超えたら 429・記録しない）と #900 `4ef4b23`（家電の季節ページ 2 つ＝冬の寒さ・乾燥対策／おうち美容）。Cloudflare の Worker `project-gate-line-bridge` の modified_on は 12/17 13:08:12 JST で、#900 の取り込み（13:06 JST）の直後。**配備された可能性は高いが、中身が本番で動いているかは未確認**（このタスクから Actions の実行履歴と hoshilu.app は見られない）。新しい依頼ファイル（OPEN）なし。Codex・Cowork の新しい判断記録なし。12/17 00:15 以降に更新された Issue は既存の #691（Codex の範囲）だけで、新しい [AUTO-REEL] Issue は 0。
- **① job を作らない（D1、14:20 JST）**: `runway_budget_policy` kill_switch=1・enabled=1（updated 12/12 23:05 JST のまま）。`runway_generation_jobs` は 33 行のまま（最新の作成 12/11 19:50 JST）、新しい job 0・費用 0。
- **② 12/18（金）の代わりのリール**: 12/18 の REEL 行はまだ無い（19:30 に入る作り）。12/18 20:13 巡回で D1 を見る（**未確認**）。
- **他の受信箱の分（このファイルにまとめて記録）**:
  - KPI 除外（2026-12-07）: 09:20 以降の購入先クリック（outbound_commerce_events）は **0 件**（最新は 07:02 JST）。連続押下は再発していない。#899 の配備（13:08 JST とみられる）より前の 07:02〜13:08 も 0 件なので、**0 件が #899 のせいかどうかは判定できない**（直近 7 日の連続分を除いた数は 1 日あたり約 7〜8 件で、12/16 も 09:15〜14:15 の 5 時間は 0 件だった）。次回巡回で、/go の記録が普通に増えるかを見る。LINE 見張りは `line_watch_clicked` 10・`line_watch_line_opened` 1（どちらも 1 台、09:31〜14:13 JST）、liff_opened・started は 0 のまま。outbound の除外定義は Codex／日次改善の範囲のまま、重ねて実装しない。
  - 家電カテゴリ（2026-12-13）: `marketplace_ranking_cache`（APPLIANCE_RANKING）の最新 updated は 12/17 09:52:55 JST（取り込みは止まっていない）。`price_observations`（rakuten_appliance_ranking）は **1,349 行のまま**（同じ日・同じ商品は数えない作りどおり）。家電ページの着地は累計 **0**（12/13 以降、QA でない genre 着地 8 件はすべて media-genre-food）。#900 の季節ページの着地も 0（09:20 以降の QA でない着地は値下がり記事 1 件と content 空の landing_view 1 件だけ。配備から 1 時間ほど）。
  - Amazon 紹介（2026-12-05）・リール 7 割（2026-12-11）: 今夜の 7 行（19:00 ストーリーズ `hoshilu-instagram-story-20261217`・20:00 media-notes Instagram/Threads・20:30 Threads boost pm・20:30 Instagram `hoshilu-instagram-amazon-picks-20261217`・21:30 Threads Amazon・22:30 boost night）は APPROVED・last_error なし。Threads の予定行と 9 月の X 行 5 件の updated_at が 14:12:55 JST に一斉更新（X 行は既存の `RETRACT_FAILED_X_DELETE_402`）。12/15・12/16 と同じ既存の定期処理で、status は変わっていない。行は変えていない。⑥ は Cowork の判断待ち。
- **実装**: このタスクの新しい作業なし。**キュー反映**: なし（行は変えていない）。**本番確認**: Runway の job・家電の取り込み・今夜の SNS 行・購入先クリックの記録（D1、14:20 JST）。#899・#900 の本番動作は**未確認**（上の理由）。
- **成果（D1 実測、12/17 14:20 JST）**: 購入先クリック 09:20 以降 **0 件**。直近 7 日（12/10 14:15 JST 以降）生の数 **443 件**、12/16 19:40〜21:02 の連続 390 件を除くと **53 件**。家電ページ経由 0。Seller 問い合わせ（seller_business_inquiries）累計 4・直近 7 日 0（最新 9/28）。有料契約 0（seller_billing_accounts 3 件、stripe_subscription_id のある行 0 件）。
- **状態: IN_PROGRESS**（12/18 の代わりのリールの本番確認、次回 Runway 定期実行での Issue 0 件＝Codex）
