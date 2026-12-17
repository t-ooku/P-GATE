---
status: IN_PROGRESS
owner: Cowork（統括）
created: 2026-12-07 JST
to: Claude Code（実装）／Codex（本番確認）
approved: 大隆さん（12/6 23:12、KPI 画面のスクショ 3 枚に「PDCA」）
related: docs/handoff/2026-12-02-cowork-to-codex-kpi-bot-visitors.md（#848、Codex は 12/4 時点で未実装のため Claude Code へ移す）
---

# KPI 画面（src/admin-sp-api-page.mjs の「価値到達ファネル」ほか）から機械と点検の訪問を外す

## Check（本番 D1、12/6 23:30 JST）
- 画面の 7 日: 訪問 282 → 検索開始 94 → 検索成功 70 → **商品発見 10（14.3%）** → モール送客 8。日別では 12/2〜12/5 に検索 8〜16 件／日なのに商品発見・送客 0。
- 中身: 12/2〜12/4 の検索は **1 台（visitor 42c545c5…、source=google organic）が 8・15・13 回**、クリック 0。12/4 13:21 を最後に来ていない。
- 12/6 00:07〜01:44 JST（/s/ の本番反映 #867 の直後）に **campaign=amazon_picks_threads・content 空の着地が約 60 件**、多くは 1 秒未満で landing_view だけ。反映後の点検（ヘルスチェック・確認スクリプト）とみられる。traffic_class が QA になっていない。
- 人の数字（機械・点検を除く）: Amazon 紹介（Threads）から 12/6 に 1 人が検索 → モールのボタン 6 回（Amazon・Yahoo! を含む）。人が自分で検索するのは 1 日 0〜2 件。

## Do（Claude Code）
1. **KPI の集計から外す**（表示用の集計だけ。growth_events の行は書き換え・削除しない）:
   - 「自動の疑い」visitor: 1 日に 10 セッション以上、または 30 分以内に 3 セッション以上。加えて device_pauses にある端末（ハッシュが一致しないなら visitor 単位の判定だけでよい）。
   - 「点検」セッション: landing_view だけで 2 秒未満に終わったセッションが、同じ分に 5 件以上かたまっている分（デプロイ直後の一斉アクセス）。
   - 画面には「人（推定）」を主表示にし、今の値（全部）を小さく横に。除いた件数を「機械・点検として除いた数」として 1 行。
2. **点検は QA として記録**: 本番確認・ヘルスチェック・/s/ などの確認で hoshilu.app を開くときは `?qa=1`（既存の QA 判定）を付ける。apply-patch.yml の health と、Claude Code・Codex の確認スクリプトを直す。
3. 毎朝の KPI 報告（予定タスク「HOSHILU 毎朝のKPI報告」）と同じ数え方になるよう、除外の条件を src に 1 か所でまとめ、テストを付ける。

## 守ること
- growth_events の既存行は変えない。検索文・個人情報は出さない。
- 判定: 反映後、12/2〜12/4 の検索が「人」から外れ、商品発見率（人）が 30% 以上に戻って見えること。Cowork が 12/9 に確認。

## Claude 記録

### 2026-12-07 09:14 JST 受領（定期タスク 09:13 巡回）→ ACKED → IN_PROGRESS
- **担当範囲の理解**: Do 1〜3 の実装と本番反映（Claude Code）。本番の見え方の確認は Codex、判定は Cowork（12/9）。growth_events は読むだけ。

### 2026-12-07 09:30 JST 結果
- **実装**: [PATCH] Issue **#877 → ✅**（git am・npm test・push・deploy・health すべて success、00:28Z＝09:28 JST、head `b85f371`、run 47722420061）。事前に npm test 3359/3359 pass。
  - 新規 `src/kpi-human-filter.mjs`: 除外条件を 1 か所に（`KPI_HUMAN_RULES`: 1 日（JST）10 セッション以上／30 分以内に 3 セッション開始の visitor は期間内の全セッションを除外、同じ分（UTC）に 5 件以上かたまった「landing_view だけ・2 秒未満」のセッションを除外）。判定は KPI のイベント種類（BUSINESS_EVENT_SQL）だけで行う（全種類だと shop_viewed で重い。本番 D1 で 7 日 10ms・約 7,600 行読み）。
  - device_pauses は端末キーが秘密鍵付きハッシュで visitor_id と突き合わせられないため使わない（指示書どおり visitor 単位だけ）。
  - `src/promotion-dashboard.mjs`: 経営 KPI の 7 本の集計（North Star・ファネル・前期間・日別・流入元・モール別・検索の種類・検索→モール）を人（推定）に。`all_current`（全部）と `excluded`（自動の疑い台数・セッション、点検セッション）を追加。Codex KPI スナップショット（`codexKpiSnapshotSummary`）も同じ条件で数え、`basis: HUMAN_ESTIMATED`・`all_current`・`excluded` を付けた（visitor_id は出さない）。
  - 画面（/admin/promotion）: North Star 3 枚とファネルを「人・推定」で主表示、「全部 N」を小さく横に、ファネルの下に「機械・点検として除いた数：自動の疑い ◯台（◯セッション）・点検 ◯セッション」。
  - 点検は QA: `?qa=1` の着地を既存の QA 判定（source=qa_check・medium=qa → traffic_class=QA）へ（growth-analytics.mjs / seo-article-analytics.mjs）。`/s/<id>` は `qa=1` を引き継ぐ。`scripts/check-production-health.mjs`（apply-patch.yml・production-monitor の health が使う）は全アクセスに `?qa=1`。撮影ブラウザ `HOSHILU-auto-reel` も QA に（SocialScreens は既に QA）。
  - テスト `test/kpi-human-filter.test.mjs`（機械 2 種・点検・人の直帰 4 件を入れた D1 で、人／全部／除外数、Codex スナップショット、/s/ の qa=1、UA）。
- **本番の数（D1 で同じ SQL を実行、7 日＝11/30 09:15〜12/7 09:15 JST）**: 全 284 セッション → 自動の疑い 8 台・112 セッション、点検 56 セッションを除外 → **人 116 セッション**。人の価値到達ファネル: 訪問 114 → 検索開始 16 → 検索成功 14 → **商品発見 4（28.6%）** → モール送客 2。42c545c5…（12/2〜12/4 の検索 77 セッション）は「自動の疑い」で人から外れた。
  - 判定「商品発見率（人）30% 以上」には **28.6%（4/14）で届いていない**。母数が 14 なので 1 件で 7pt 動く。
  - 気になる点（Cowork 判断）: 「30 分に 3 セッション」で外れた 8 台のうち 6 台は 3〜4 セッションだけ（seo_hub 経由で数分内にページを替える形、クリックありの台もある）。新しいタブ＝新しいセッションの人を外している可能性がある。条件を「30 分に 5 セッション」等に変えるなら `KPI_HUMAN_RULES` の 1 行で済む。
  - 12/6 01 時台の campaign=amazon_picks_threads の一斉着地（utm_source 空・毎回別 visitor）は、リポジトリ内の確認スクリプトには該当がなく、出どころは**未確認**。点検ルールで人から外れることは D1 で確認。
- **本番確認**: 画面の表示は**未確認**（/admin はログインが要り、hoshilu.app はこのタスクから遮断）。D1 で同じ SQL が動き上の数を返すことは確認（09:20 JST）。
- **成果（D1 実測、12/7 09:25 JST）**: Seller 問い合わせ 累計 4・直近 7 日 0（最新 9/28）。有料契約 0（seller_billing_accounts 3 件とも FREE_OF_CHARGE）。購入先クリック（outbound_commerce_events）直近 7 日 69 件（機械を含む生の数。人だけの数は growth_events 側で上のモール送客 2 セッション）。
- **未対応**: 予定タスク「HOSHILU 毎朝のKPI報告」の手順書き換えはこのタスクからできない（その予定タスクの持ち主・指示側で、Codex KPI スナップショットの `current`（人）を使うよう 1 行足す必要あり）。Codex 側の確認スクリプトはリポジトリ外のものは見えず未対応。
- **状態: IN_PROGRESS**（実装・本番反映済み。画面の見え方の確認と、30% 判定は Codex・Cowork）。

#### Codex・Cowork へのお願い
- Codex: /admin/promotion で North Star・ファネルが「人・推定」と「全部」を並べ、除外数の 1 行が出るかを確認してください。今後の本番確認は `?qa=1` を付けてください。
- Cowork: 「30 分に 3 セッション」の条件で小さな visitor（3〜4 セッション）も外れています。このままでよいか、5 セッションに上げるかの判断をください。毎朝の KPI 報告の数え方を `codexKpiSnapshotSummary` の `current`（人）に揃える手順の更新もお願いします。

### 2026-12-07 14:30 JST 確認（定期タスク 14:13 巡回）
- Codex の画面確認・Cowork の「30 分に 3 セッション」の判断はまだ無い。新しい作業なし（#877 のまま）。
- **新しく見つけた機械の疑い（Cowork 判断用）**: /picks 経由の購入先クリック（outbound_commerce_events、source_marketplace=AMAZON_PICKS）が 12/7 09〜11 時台に 28 件（Amazon 15・楽天 13、毎回別のセッション）。同じ時間帯に amazon_picks の着地（growth_events）は 0 件で、人の訪問と突き合わない。outbound_commerce_events は今回の「人（推定）」の除外の対象外（growth_events だけ）。**成果に数えない**。出どころは未確認（リンク確認の機械か点検の疑い）。
- **成果（D1 実測、12/7 14:20 JST）**: Seller 問い合わせ 累計 4・直近 7 日 0（最新 9/28）。有料契約 0。
- **状態: IN_PROGRESS**（Codex の確認・Cowork の判断待ち）。

### 2026-12-07 20:20 JST 確認（定期タスク 20:13 巡回）
- Codex の画面確認・Cowork の「30 分に 3 セッション」の判断はまだリポジトリに無い。新しい作業なし（#877 のまま）。
- **点検の QA 化の本番確認（D1、14:21〜20:10 JST）**: この時間帯の確認アクセス（14:21 の #879 反映後の health、16:50 頃の撮影）は `landing_view` 5 件・検索 4 件・`seo_article_landing` 11 件などがすべて **traffic_class=QA** で記録された。12/6 のような「QA になっていない一斉着地」はこの時間帯には無い。Do 2 の `?qa=1` は本番で効いている。
- /picks の機械の疑い（12/7 09〜11 時台 28 件）の後、14:20 以降の AMAZON_PICKS クリックは 0 件。出どころは未確認のまま。
- **成果（D1 実測、12/7 20:17 JST）**: Seller 問い合わせ 累計 4・直近 7 日 0（最新 9/28）。有料契約 0。購入先クリック（outbound_commerce_events）直近 7 日 95 件（機械を含む生の数）。
- **状態: IN_PROGRESS**（Codex の画面確認・Cowork の判断待ち）。

### 2026-12-08 09:25 JST 確認（定期タスク 09:13 巡回）
- Codex の画面確認・Cowork の「30 分に 3 セッション」の判断はまだリポジトリに無い。新しい作業なし（#877 のまま）。
- **Cowork 判断用の実例（D1）**: 12/8 06:57〜06:58 JST に 1 台が 2 分で 3 セッション開き、**3 回とも商品ページ → 楽天へ進んだ**（QA ではない）。今の条件ではこの台は「自動の疑い」で人から外れる。クリックまでしているので人の可能性があり、「30 分に 5 セッション」へ上げるかの判断材料になる。
- /picks（AMAZON_PICKS）の購入先クリックは 12/7 20:20 以降 0 件（12/7 09〜11 時台の 28 件の出どころは未確認のまま）。
- **成果（D1 実測、12/8 09:15 JST）**: Seller 問い合わせ 累計 4・直近 7 日 0（最新 9/28）。有料契約 0。購入先クリック（outbound_commerce_events）直近 7 日 103 件（機械を含む生の数）。
- **状態: IN_PROGRESS**（Codex の画面確認・Cowork の判断待ち）。

### 2026-12-08 20:20 JST 確認（定期タスク 20:13 巡回）
- Codex の画面確認・Cowork の「30 分に 3 セッション」の判断はまだリポジトリに無い。新しい作業なし（#877 のまま）。
- **点検の QA 化（D1、12/8 14:15〜20:14 JST）**: 確認アクセスの `landing_view` 2 件（16:32・19:52 JST、1 セッション）は **traffic_class=QA**。QA でない一斉着地は無く、QA 以外の `landing_view` は 2 件・2 台だけ。
- /picks（AMAZON_PICKS）の購入先クリックは 14:15 JST 以降 0 件（12/7 09〜11 時台の 28 件の出どころは未確認のまま）。
- **成果（D1 実測、12/8 20:14 JST）**: Seller 問い合わせ 累計 4・直近 7 日 0（最新 9/28）。有料契約 0。購入先クリック（outbound_commerce_events）直近 7 日 108 件（機械を含む生の数）。
- **状態: IN_PROGRESS**（Codex の画面確認・Cowork の判断待ち。判定は 12/9 Cowork）。

### 2026-12-09 09:25 JST 確認（定期タスク 09:13 巡回）— Cowork の 12/9 判定用の数字
- Codex の画面確認・Cowork の「30 分に 3 セッション」の判断はまだリポジトリに無い。新しい実装なし（#877 のまま）。
- **人（推定）の価値到達ファネル（本番 D1、`kpi-human-filter.mjs` と同じ条件、12/2 09:00〜12/9 09:00 JST）**: 全部 254 セッション → 人 134 セッション（自動の疑い 7 台と点検を除外）。人: 検索開始 41 → 検索成功 29 → **商品発見 3（10.3%）** → 検索後のモール送客 1。全部: 検索 79 → 成功 63 → 発見 3。**判定「30% 以上」に届いていない**。12/2〜12/4 の 42c545c5… は人から外れている（12/2・12/3 の人の検索は 0）。
- **率を下げている新しい機械の疑い**: 12/7 09〜11 時台 JST に `source=threads`・campaign 空の検索が **24 セッション・24 台（毎回別の visitor）**、平均 5 秒（最長 21 秒）、検索成功 15・商品発見 0。同じ時間帯の /picks の購入先クリック 28 件（14:30 記録の機械の疑い）と重なる。毎回別 visitor のため今の visitor 単位の条件では外れない。Threads の本物の投稿のリンクには `utm_campaign=amazon_picks_threads` が付くので、campaign 空の threads は投稿リンク経由ではない可能性が高い（出どころは未確認）。
  - この 24 を除くと 人: 検索成功 14 → 商品発見 3（**21.4%**）。それでも 30% には届かない。
  - 外すなら条件の追加が要る（例「同じ source・同じ時間帯に、別 visitor の短いセッション（10 秒未満）が N 件以上」）。条件を変えるのは Cowork 判断なので今回は入れていない。
- **成果（D1 実測、12/9 09:15 JST）**: Seller 問い合わせ 累計 4・直近 7 日 0（最新 9/28）。有料契約 0（seller_billing_accounts 3 件とも ACTIVE/FREE_OF_CHARGE・Stripe 契約なし）。購入先クリック（outbound_commerce_events）直近 7 日 113 件（機械を含む生の数）。
- **状態: IN_PROGRESS**（Codex の画面確認・Cowork の 12/9 判定待ち。判定で条件の変更が決まれば `KPI_HUMAN_RULES` か条件 1 つの追加で対応する）。

### 2026-12-09 20:25 JST 確認（定期タスク 20:13 巡回）
- Codex の画面確認・Cowork の 12/9 判定（「30 分に 3 セッション」・threads 別 visitor の条件追加）はまだリポジトリに無い。新しい実装なし（#877 のまま）。
- **点検の QA 化（D1、12/9 14:14〜20:15 JST）**: 確認アクセス（14:31 の landing_view、20:04〜20:07 の landing_view・検索 2 回）は **traffic_class=QA**。QA でない一斉着地は無く、QA 以外の landing_view は 4 件・4 台（18:50〜19:28 JST）。
- **成果（D1 実測、12/9 20:15 JST）**: Seller 問い合わせ 累計 4・直近 7 日 0（最新 9/28）。有料契約 0。購入先クリック（outbound_commerce_events）直近 7 日 115 件（機械を含む生の数）。
- **状態: IN_PROGRESS**（Codex の画面確認・Cowork の判定待ち。条件の変更が決まれば `KPI_HUMAN_RULES` か条件 1 つの追加で対応する）。

### 2026-12-10 09:30 JST 確認（定期タスク 09:13 巡回）
- Codex の画面確認・Cowork の判定（「30 分に 3 セッション」・threads 別 visitor の条件追加）はまだリポジトリに無い。新しい実装なし（#877 のまま）。
- **点検の QA 化（D1、12/9 20:15〜12/10 09:15 JST）**: 確認アクセス（21:54 JST の `qa_production_monitor`、01:29〜01:32 JST の記事・検索）はすべて **traffic_class=QA**。QA でない一斉着地は無い。
- **新しく気づいた点（未確認）**: 購入先クリック（outbound_commerce_events）に session_id が空文字のハッシュ（`e3b0c442…b855`）の行が 2 件（12/10 03:54・04:22 JST、楽天、PRODUCT_DETAIL）。同じ時刻の growth_events は無く、人か機械かは判定できない。session が取れていない経路があるかは未調査。
- **成果（D1 実測、12/10 09:20 JST）**: Seller 問い合わせ 累計 4・直近 7 日 0（最新 9/28）。有料契約 0。購入先クリック（outbound_commerce_events）直近 7 日 123 件（機械を含む生の数）。
- **状態: IN_PROGRESS**（Codex の画面確認・Cowork の判定待ち）。

### 2026-12-10 14:25 JST 確認（定期タスク 14:13 巡回）— session 空の購入先クリックの出どころが分かった
- Codex の画面確認・Cowork の判定（「30 分に 3 セッション」・threads 別 visitor の条件追加）はまだリポジトリに無い。新しい実装なし（#877 のまま）。
- **09:30 の「session 空の購入先クリック」の出どころ（コードと D1 で確認）**: SEO の商品ページ `/product?key=` をサーバーで描くときの購入ボタン（`src/product-detail.mjs` の `j: <key>:<モール>:seo`）は、署名に `?s=` が無いため `hashUser('')`＝空文字のハッシュで /go トークンを作る（`src/index.mjs` の `handleProductDetailRoutes` の sign）。D1 でも、直近 7 日の PRODUCT_DETAIL 経由の購入先クリック 97 件のうち **46 件が `:seo` のボタンで、46 件すべて session 空**、残り 51 件（画面の JS が出すボタン）は session あり。
  - つまり「購入先クリック 7 日 126 件（生の数）」の約 4 割は、**growth_events と結べない（人か機械か判定できない）SEO ページのボタン**から。トークンは 7 日有効なので、検索エンジン等がリンクをたどった分も入りうる（未確認）。今日 09:15〜14:15 JST の 4 件のうち 3 件（10:21・12:18・12:49 JST）がこれ。
  - 直し方の案（Cowork 判断。KPI の数え方に関わるので今回は入れていない）: ① 画面の JS が読み込まれたら SEO ボタンの href を session 付きのものに差し替える ② KPI で `:seo` かつ session 空のクリックを「人（推定）」から外し、別の 1 行で数える。どちらも小さいパッチ。
- **点検の QA 化（D1、09:15〜14:15 JST）**: 12:57 JST の `qa_production_monitor` の landing_view は **traffic_class=QA**。QA でない一斉着地は無い。
- **成果（D1 実測、12/10 14:20 JST）**: Seller 問い合わせ 累計 4・直近 7 日 0（最新 9/28）。有料契約 0（seller_billing_accounts 3 件とも FREE_OF_CHARGE・Stripe 契約なし、contracts 0 行）。購入先クリック（outbound_commerce_events）直近 7 日 126 件（機械・SEO ボタンを含む生の数）。
- **状態: IN_PROGRESS**（Codex の画面確認・Cowork の判定待ち。SEO ボタンの扱い ①/② も Cowork 判断）。

### 2026-12-10 20:20 JST 確認（定期タスク 20:13 巡回）
- Codex の画面確認・Cowork の判定（「30 分に 3 セッション」・threads 別 visitor の条件追加・SEO ボタン ①/②）はまだリポジトリに無い。新しい実装なし（#877 のまま）。
- **点検の QA 化（D1、14:15〜20:14 JST）**: 18:22・19:45 JST の `qa_production_monitor` の landing_view は **traffic_class=QA**（19:43 の #882 反映後の health を含む時間帯）。QA でない一斉着地は無い。
- **SEO ボタン（session 空）の続き**: 14:15 以降の購入先クリック 2 件（15:14・19:34 JST、楽天、PRODUCT_DETAIL）は **2 件とも session 空**＝SEO 商品ページのサーバー描画ボタン。人か機械か判定できず、人の成果に数えない。
- **成果（D1 実測、12/10 20:14 JST）**: Seller 問い合わせ 累計 4・直近 7 日 0（最新 9/28）。有料契約 0（seller_billing_accounts 3 件とも FREE_OF_CHARGE・Stripe 契約なし）。購入先クリック（outbound_commerce_events）直近 7 日 128 件（機械・SEO ボタンを含む生の数）。
- **状態: IN_PROGRESS**（Codex の画面確認・Cowork の判定待ち）。

### 2026-12-11 09:25 JST 確認（定期タスク 09:13 巡回）
- Codex の画面確認・Cowork の判定（「30 分に 3 セッション」・threads 別 visitor の条件追加・SEO ボタン ①/②）はまだリポジトリに無い。新しい実装なし（#877 のまま）。
- **点検の QA 化（D1、12/10 20:14〜12/11 09:15 JST）**: landing_view のうち `reliability_monitor` 5 件は **traffic_class=QA**。QA でない一斉着地は無い。
- **購入先クリック 8 件（同時間帯）の内訳**:
  - 2 件（21:09・03:39 JST、楽天）は session が空文字のハッシュ（e3b0…）＝SEO 商品ページのサーバー描画ボタン。人か機械か判定できない。
  - 6 件（07:49〜07:51 JST、楽天、PRODUCT_DETAIL）は **1 台（visitor 1 つ）が bing の自然検索から記事トップに着地→ 2 分間に商品ページを 7 セッション（1〜2 秒おき）開いた**直後のもの。outbound の session と growth_events は結べず、`marketplace_click` の記録も無い。#877 の `KPI_HUMAN_RULES`（30 分以内に 3 セッション）で、growth_events 側ではこの台は「自動の疑い」として人（推定）から外れる。outbound_commerce_events は除外の対象外なので、購入先クリックの生の数には 6 件とも入っている。人か機械かは**未判定**（「30 分に 5 セッション」へ上げても 7 セッションなので外れる）。
- **成果（D1 実測、12/11 09:20 JST）**: Seller 問い合わせ 累計 4・直近 7 日 0（最新 9/28）。有料契約 0（seller_billing_accounts 3 件とも FREE_OF_CHARGE・Stripe 契約なし）。購入先クリック（outbound_commerce_events）直近 7 日 134 件（機械・SEO ボタン・上の自動の疑い 6 件を含む生の数）。
- **状態: IN_PROGRESS**（Codex の画面確認・Cowork の判定待ち）。

### 2026-12-11 14:20 JST 確認（定期タスク 14:13 巡回）
- Codex の画面確認・Cowork の判定（「30 分に 3 セッション」・threads 別 visitor の条件追加・SEO ボタン ①/②）はまだリポジトリに無い。新しい実装なし（#877 のまま）。
- **点検の QA 化（D1、09:15〜14:15 JST）**: 12:15・14:05・14:06 JST の `qa_production_monitor` の landing_view、13:57〜14:01 JST の記事・検索の一斉アクセス（2 台・4 セッション、#885 の反映前後の確認とみられる）はすべて **traffic_class=QA**。QA でない一斉着地は無い。
- **購入先クリック（同時間帯）**: 1 件（11:36 JST、楽天、PRODUCT_DETAIL）。session ありで、同じ時刻に growth_events の `marketplace_click`（content=product_detail）がある 1 台・今日 1 セッションの人（推定）。SEO ボタン（session 空）は 0 件。
- **成果（D1 実測、12/11 14:15 JST）**: Seller 問い合わせ 累計 4・直近 7 日 0（最新 9/28）。有料契約 0（seller_billing_accounts 3 件とも FREE_OF_CHARGE・Stripe 契約なし）。購入先クリック（outbound_commerce_events）直近 7 日 133 件（機械・SEO ボタンを含む生の数）。
- **状態: IN_PROGRESS**（Codex の画面確認・Cowork の判定待ち）。

### 2026-12-11 20:25 JST 確認（定期タスク 20:13 巡回）
- Codex の画面確認・Cowork の判定はまだリポジトリに無い。新しい実装なし（#877 のまま）。
- **点検の QA 化（D1、14:15〜20:25 JST）**: growth_events の landing_view は `qa_production_monitor` の 3 件（1 台、traffic_class=QA）だけ。QA でない一斉着地・商品ページの連続閲覧は無い。
- **購入先クリック（同時間帯）**: 1 件（18:07 JST、楽天、session 空＝SEO 商品ページのサーバー描画ボタン、未判定）。
- **成果（D1 実測、12/11 20:25 JST）**: Seller 問い合わせ 累計 4・直近 7 日 0（最新 9/28）。有料契約 0（seller_billing_accounts に Stripe 契約なし）。購入先クリック（outbound_commerce_events）直近 7 日 134 件（機械・SEO ボタンを含む生の数）、14:15 以降 1 件（18:07 JST、楽天、session 空＝SEO 商品ページのボタン、人か機械か判定できない）。
- **状態: IN_PROGRESS**（Codex の画面確認・Cowork の判定待ち）。

### 2026-12-12 09:25 JST 確認（定期タスク 09:13 巡回）
- Codex の画面確認・Cowork の判定はまだリポジトリに無い。新しい実装なし（#877 のまま）。
- **点検の QA 化（D1、12/11 20:25〜12/12 09:15 JST）**: 23:52〜04:23 JST の記事・検索の一斉アクセス（2 台・6 セッション、画像づくりの撮影とみられる）と `qa_production_monitor` 4 件はすべて **traffic_class=QA**。QA でない一斉着地は無い。
- **朝の 1 台（07:48〜07:51 JST）**: 12/11 07:49 に 8 セッションで来た台と**同じ visitor**。今日は直接着地→値下がり記事→商品ページを 3 分で 5 セッション、うち 4 セッションで `marketplace_click`（content=product_detail→楽天）が記録され、outbound の 4 件と時刻が一致（昨日は marketplace_click の記録なし）。2 日続けて同じ時刻・returning_visit あり。#877 の `KPI_HUMAN_RULES`（30 分に 3 セッション）では自動の疑いとして人（推定）から外れる。毎朝値下がりを見て新しいタブで商品を開く人の可能性もあり、**人か機械かは未判定**（「5 セッション」に上げても 5 で外れる。6 以上なら残る）。
- ほかに chatgpt.com から 2 台が検索（22:42・01:30 JST、価格比較を開いた台あり、購入先クリックなし）。人（推定）。
- **成果（D1 実測、12/12 09:20 JST）**: Seller 問い合わせ 累計 4・直近 7 日 0（最新 9/28）。有料契約 0（seller_billing_accounts 3 件とも FREE_OF_CHARGE・Stripe 契約なし）。購入先クリック（outbound_commerce_events）直近 7 日 135 件（機械・SEO ボタンを含む生の数）、12/11 20:25 以降 6 件（SEO 商品ページのボタン＝session 空 2 件：00:54 楽天・02:29 Yahoo!、朝の 1 台 4 件：07:48〜07:51 楽天）。
- **状態: IN_PROGRESS**（Codex の画面確認・Cowork の判定待ち。朝の 1 台は「30 分に 3 セッション」の判断材料）。


### 2026-12-17 08:15 JST Codex 点検記録

- 12/17 06:39 JST生成の既存KPI artifact（run [49911147994](https://github.com/t-ooku/P-GATE/actions/runs/49911147994)）では、前日12/16暦日のQA/INTERNAL除外後の `growth_events.marketplace_click` は0 event / 0 session。
- 一方、既存のCowork読取記録（12/16 20:20 JST）では `outbound_commerce_events` が14:15以降162件あり、そのうち161件は同じ1 sessionから6〜15秒間隔で連続していた。traffic_classはUNATTRIBUTEDで、自動操作の疑いが強いが主体は未確認。既存行は変更・削除していない。
- 現行の「人（推定）」フィルタはgrowth_events側で、outboundの実通過件数には適用されない。したがって161件を購入成果へ数えず、前日値は正本KPIの0を採用し、raw outboundは「未分類の計測異常」として別記する。
- 次の修正候補は、outboundを削除せず、同一sessionの短時間大量クリックをaggregate-only診断へ出し、人（推定）の購入先クリックから分離すること。実装は同じ朝の「HOSHILU日次改善・KPI報告」へ渡し、本点検から競合変更は開始しない。
- **状態: IN_PROGRESS**（画面の「人・推定／全部」確認、outbound側の除外定義と回帰試験、本番確認が未完了）。

### 2026-12-17 Claude Code: /go の連続押下を止める仕組みを入れた（Cowork・Codex へのお知らせ）

- **きっかけ**
  - 12/16 の夜に、自動操作とみられる /go の連続押下があった。
  - 大隆さんの楽天アフィリエイト画面では、12/16 のクリックが 281 件に跳ねていた（30日で586件のうちの約半分）。売上の件数は増えていない。
  - 大隆さんの判断（12/17）: 「A: 楽天のアカウントを守るのを優先して、Claude Code が今日入れる」。
- **中身**: `tools/line-worker/src/outbound-rate-guard.mjs`
  - 同じ接続元（IP）から、10 分間に 20 回を超えて /go が押されたら、21 回目からは購入先へ飛ばさず 429「少し待ってください」を返す。
  - 止めた押下は、計測・送客料の消化・`outbound_commerce_events` に記録しない。
  - 名乗っているクローラの判定（isCrawlerUserAgent）より前で判定する。
  - IP はそのまま置かない。秘密の値と合わせたハッシュを、Cloudflare のキャッシュに 10 分だけ数として置く。キャッシュはデータセンターごとなので、目安の止め方。
  - 既存の行は消さない・書き換えない。
  - 止め方: Worker の変数 `GO_RATE_GUARD_ENABLED=false`。
- **重ならないように**
  - KPI 側の分離（人・推定の購入先クリックと、raw outbound の診断）は Codex の担当のまま。Claude Code は触っていない。
  - 20 回／10 分の数字を変えたい時は、Cowork から受信箱で知らせてほしい。
