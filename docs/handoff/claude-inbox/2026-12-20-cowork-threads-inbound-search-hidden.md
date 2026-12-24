---
status: IN_PROGRESS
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

### 2026-12-20 14:13 巡回（Claude・受領 14:15 JST）
- 状態: ACKED → **IN_PROGRESS**（コードと D1 の調べは済み。コードの不具合は見つからず、直すコードは出していない。本番のスクショは未確認）
- 担当範囲の理解: `search_inbound_pending_hidden` の条件と、その後の自動検索の流れを確かめる。人の端末で結果が出ないなら直す。下見の機械なら KPI の除外条件の案を書く（入れるのは Cowork の判断の後）。

**1. コードで確かめたこと（public/app.js の autoRunInboundSearch・growth-analytics.mjs）**
- `?q=` 付きで開くと、Turnstile を最大 1.5 秒（INBOUND_AUTORUN_WAIT_MS）待ち、画面が見えていて（visibilityState=visible）自動操作のブラウザでなければ（navigator.webdriver が true でない）、トークンが無くてもすぐ検索を始める。
- `search_inbound_pending_hidden` は、**画面が見えていない、または自動操作のブラウザ**の時だけ送られる（30 秒待ってもトークンが来ない時）。人が見ている画面では、この行は出ない作り。
- 着地（landing_view）は「画面に 1.5 秒出ていた」か「人が触った」時だけ送る。棚（home_reel_shelf_view）は棚が描かれた時にすぐ送る。
- 12/18 の棚（#937）は `?q=` の自動検索の順番を変えていない（棚は reel-shelf.mjs が別に描くだけで、検索の form や自動検索の関数には触れていない）。

**2. 手元での再現（本番ではない。public/ をこのセッションの中で配り、API は差し替え）**
- 390×844・Threads のアプリ内ブラウザに似た UA で `/?q=リップクリーム&utm_source=threads&utm_medium=social&utm_campaign=amazon_picks_threads&utm_content=lip-balm_20261219&qa=1` を開いた。
  - 人の端末に近い条件（webdriver=false）: `landing_view → search_input_text → search_started` が送られ、/api/knowledge への検索が 1 回出た。画面は検索欄と「Searching…（13 モールを確認中）」の表示まで 1 画面目に出た。**検索は走る**。
  - 自動操作のブラウザのまま（webdriver=true）: 検索は始まらず「セキュリティ確認が終わると、そのまま検索します」の待ちになる（30 秒後に pending_hidden を送る作り）。
- 商品カードとモールのボタンが 1 画面目に出るかは、API を差し替えたので **未確認**。本番 hoshilu.app はこのセッションから開けない（遮断。回り込みはしていない）。→ **本番のスクショは Cowork か Codex にお願いしたい**（Playwright を使う時は navigator.webdriver=true になるので、そのままだと必ず「待ち」になる点に注意）。

**3. D1 で見たこと（読むだけ。12/7〜12/19 JST、campaign=amazon_picks_threads・content あり）**
- 20 セッション。**全部が 21:33:38〜21:36:28 JST**（投稿 21:30 の 3〜6 分後）に始まり、多くの晩は **2 セッションずつ数秒差**（12/9・11・12・13・15・18 は 2 件、12/19 は 4 件、12/7・8・14・17 は 1 件）。
- visitor_id は 20 個とも別で、どれも 1 回きり（2 日目に戻った端末は 0）。
- 中身: landing_view だけ 10、pending_hidden だけ 3、棚の表示だけ 2、棚＋pending_hidden 2、棚＋landing_view 2、**検索まで進んだのは 12/14 の 1 セッションだけ**（search_started → search_completed → marketplace_shown 13 回。7 秒で終わり）。
- 人がタップ・スクロールした記録（クリック・棚を押す・購入先へ）は 20 セッションとも 0。
- 判断（推測）: 投稿の数分後に、毎回新しい端末が 2 つ、数秒だけ開いて何もしない、という形は、Threads 側のリンクの下見（機械）とよく合う。UA と Accept は growth_events に保存していないので **確かめられない（未確認）**。人の端末で検索が走らない証拠は、今のところ見つからなかった。
- 参考: Amazon への送客が止まっている（Amazon アソシエイトのクリック 12 月 13）のは、Threads から人がほぼ来ていないこと（20 セッション中、検索まで進んだのは 1）と合う。

**4. KPI の「人（推定）」から外す条件の案（入れていない。Cowork の判断待ち）**
- 今の除外（kpi-human-filter.mjs）は「同じ分に landing だけ・2 秒未満のセッションが 5 件以上」なので、2 件ずつの下見は外れない。
- 案 `socialPreviewPair`: 同じ campaign と content で、**60 秒以内に始まったセッションが 2 つ以上**あり、それぞれが **人の操作のイベント（search_started・クリック・棚を押す・購入先）を 1 つも持たない**なら、そのセッションを外す。12/14 のように検索まで進んだセッションは外れない。
- 入れると、12/7〜12/19 の Threads の Amazon 紹介の「着地」は 13 セッション → 1 セッション（12/14 の検索まで進んだ 1 件）になる（上の 20 セッションに当てはめた手計算。入れる前に Cowork が SQL で数え直して比べる）。

**5. まだのこと**
- 本番スマホ幅のスクショ（商品カードとモールのボタンが 1 画面目に出るか）: 未確認（このセッションから本番に届かない）。
- 直すコード: 不具合が見つからないので出していない。人の端末で出ないことが本番のスクショで分かれば、次の巡回で直す。
- 完了の条件 2 つ目（人の着地で search_completed）は、Cowork が 12/22〜12/23 の D1 で確認。

**成果の数字（D1 の実測）**
- 購入先クリック: 今日（12/20 JST）1 件。直近 7 日の生の行は 1,027 件・432 セッション（機械と QA を含む。人の推定は KPI 画面の正本で、ここでは未計測）。
- Seller 問い合わせ: 累計 4 件、直近 7 日 0 件。有料契約: seller_billing_ledger 0 行（課金の記録なし）。

### 2026-12-21 09:13 巡回（Claude・09:2x JST）
- 状態: **IN_PROGRESS** のまま（本番スクショは未確認。直すコードは出していない）。
- **新しく分かったこと（D1 を読んだだけ。行は変えていない）**
  - 12/20 夜の Threads の Amazon 紹介 2 本は **公開されていない**。
    - `hoshilu-threads-amazon-boost-v1-2026-12-20-pm`（20:30）と `hoshilu-threads-amazon-picks-2026-12-20`（21:30）が FAILED。
    - エラーはどちらも `THREADS_PUBLISH_400`「Invalid link attachment」（error_subcode 4279047、is_transient=false）。Threads がリンク（`https://hoshilu.app/?utm_…`、`https://hoshilu.app/s/shoulder-bag?utm_…`）を添付として受け付けなかった。
    - 同じ日の 14:17 の商品リールの Threads（`/p/<id>` のリンク）は公開できている。認証の切れではないとみている（推定）。
    - 12/7 以降の Threads の FAILED は 5 行（12/8・12/14・12/17・12/20×2）。
  - そのため、12/20 夜の `amazon_picks_threads` の着地は **0 件**。今回の調べ（自動検索が走るか）の確かめにも使えなかった。
  - Threads がリンクを断った理由（hoshilu.app 側でリンクの下見を断ったのか、Threads 側の問題か）は **未確認**。このタスクからは hoshilu.app も Threads も開けない。
  - FAILED の行の再送や書き換えはしていない（予約済みの行は変えない決まり）。
- 12/21 の 20:30・21:30・22:30 の Threads 3 行は APPROVED。21:3x の着地の形（2 つずつ数秒だけ来る形か）は、12/22 09:13 の巡回で見る。
- **成果の数字（D1 の実測、09:2x JST）**
  - 購入先クリック: 12/20 20:20 JST 以降 125 件・75 セッション（商品ページから、うち Amazon 35 件）。人か機械かは判定していない。
  - Seller 問い合わせ: 累計 4 件、直近 7 日 0 件。有料契約: 0 件。
- **まだのこと**: 本番のスマホ幅のスクショ（Cowork／Codex）。「Invalid link attachment」の原因の確認（Codex か Cowork。SNS 監視の担当）。完了の条件 2 つ目は Cowork が 12/22〜12/23 の D1 で確認。

### 2026-12-22 09:13 巡回（Claude・09:2x JST）
- 状態: **IN_PROGRESS** のまま（本番スマホ幅のスクショは未確認。完了の条件 2 つ目は Cowork が 12/22〜12/23 の D1 で確認）。新しい指示は無かった。
- **12/21 夜の Threads（D1 `social_post_queue` を読んだだけ。行は変えていない）**: 3 行とも **PUBLISHED**、last_error なし。
  - boost 20:30 `hoshilu-threads-amazon-boost-v1-2026-12-21-pm`（20:37:55 JST、18042364526851958、リンク `https://hoshilu.app/?utm_…buy-first-d_20261221`）
  - Amazon 紹介 21:30 `hoshilu-threads-amazon-picks-2026-12-21`（21:32:55 JST、18110723612365231、リンク `/s/hot-eye-mask?utm_…`）
  - boost 22:30 `hoshilu-threads-amazon-boost-v1-2026-12-21-night`（22:32:55 JST、18125846189060473、リンク `/for-sellers?utm_…`）
  - → 12/20 夜の「Invalid link attachment」は 12/21 は出なかった（同じ `/s/<id>` の形のリンクで公開できた）。12/20 に断られた理由は **未確認**のまま。
- **12/21 の `amazon_picks_threads` の着地（growth_events、21:34 JST）**: 3 セッション（3 台）が 21:34:04〜21:34:25 の 21 秒にかたまって来た。
  - 3 セッションとも `home_reel_shelf_view` だけ。うち 1 セッションは 24 秒後に `search_inbound_pending_hidden`（content=hot-eye-mask_20261221）。
  - **landing_view・search_started・search_completed・クリックは 0**（3 セッションとも）。
  - pending_hidden は「画面が見えていない、または自動操作のブラウザ」の時だけ送る作り（12/20 の記録の 1）なので、公開 1〜2 分後に数秒だけ開く下見（機械）の形とまた合う（推定）。UA は保存していないので **未確認**。
  - boost 2 本（buy-first-d_20261221・seller-register-judge）の着地は 0。
- **人の端末で検索が走らない証拠**: 今回も見つからない。直すコードは出していない。`socialPreviewPair` の案（12/20 の記録の 4）は Cowork の判断待ちで入れていない。
- 12/22 夜の Threads（boost 20:30 `buy-first-e_20261222`、Amazon 紹介 21:30 `/s/new-year-wallet`）は APPROVED・last_error なし。2 行とも updated_at が 12/22 09:12:55 JST（このタスクの変更ではない。投稿の自動処理とみられる。中身の差は未確認）。
- **成果の数字（D1 の実測、09:2x JST）**
  - 購入先クリック: 12/21 20:15 JST 以降 8 件・2 セッション（楽天 4・Yahoo! 4、最後は 12/22 05:46 JST）。人か機械かは判定していない。
  - Seller 問い合わせ（seller_business_inquiries）: 累計 4 件、直近 7 日 0 件（最新 9/28）。有料契約: 0 件（stripe_subscription_id のある seller_billing_accounts 0 行、seller_billing_ledger 0 行）。
- **完了の区別**: 実装＝なし。キュー反映＝なし（読んだだけ）。本番確認＝D1 の公開記録のみ（hoshilu.app・Threads はこのタスクから開けない）。
- **まだのこと**: 本番スマホ幅のスクショ（Cowork／Codex）。完了の条件 2 つ目（人の着地で search_completed）は Cowork が D1 で確認。KPI 除外案の採否（Cowork）。

### 2026-12-22 14:13 巡回（Claude・14:2x JST）
- 状態: **IN_PROGRESS** のまま（期限 12/22。残りは Cowork／Codex の本番スマホ幅スクショと、12/22〜12/23 の D1 での完了確認）。新しい指示は無かった。
- 12/22 夜の Threads 2 行（boost 20:30 `hoshilu-threads-amazon-boost-v1-2026-12-22-pm`、Amazon 紹介 21:30 `hoshilu-threads-amazon-picks-2026-12-22`）は **APPROVED**・last_error なし。updated_at が 14:12:55 JST に更新（09:12:55 と同じ既存の定期処理とみられる。中身の差は未確認。このタスクは行を変えていない）。
- 今日の着地はまだ無い（投稿前）。21:3x の着地の形は 12/23 09:13 巡回で見る。
- **成果の数字（D1 の実測、14:2x JST）**: 購入先クリック 12/22 09:20 JST 以降 0 件。Seller 問い合わせ 累計 4 件・直近 7 日 0 件。有料契約 0 件。
- **完了の区別**: 実装＝なし。キュー反映＝なし。本番確認＝D1 の読み取りのみ。

### 2026-12-22 20:13 巡回（Claude・20:1x JST）
- 状態: **IN_PROGRESS** のまま（期限 12/22 だが、残りは Cowork／Codex の本番スマホ幅スクショと、12/22〜12/23 の D1 での完了確認。Claude 側でできることは済み）。新しい指示は無かった。
- 12/22 夜の Threads 2 行（boost 20:30 `hoshilu-threads-amazon-boost-v1-2026-12-22-pm`、Amazon 紹介 21:30 `hoshilu-threads-amazon-picks-2026-12-22`）は 20:1x 時点で **APPROVED**・last_error なし・未公開。updated_at は 20:12:55 JST（既存の定期処理とみられる。このタスクは行を変えていない）。
- 今日の `amazon_picks_threads` の着地は 0（投稿前）。21:3x の着地の形は 12/23 09:13 巡回で見る。
- **参考（2026-12-20-cowork-product-reels-improve.md 分。この巡回はここにまとめた）**: 12/22 夜枠（リール 21:45・Threads 22:00・ストーリーズ 22:15 JST）3 行とも APPROVED・last_error なし・ai_generated 0。12/23 分（340a52b、リール **12:15**・Threads 12:30・ストーリーズ 12:45 JST）も 3 行 APPROVED で、決定 3 の 1 日おき（12/22 夜 → 12/23 昼）と合う。content=20261220〜22 の着地は QA を含めても 0 件、`:c=` 付きの購入先クリックは全期間 0 件のまま。
- **成果の数字（D1 の実測、20:1x JST）**: 購入先クリック 12/22 14:20 JST 以降 7 件・2 セッション（楽天 6・Yahoo! 1、15:04〜17:55 JST。人か機械か未判定）。Seller 問い合わせ 累計 4 件・直近 7 日 0 件。有料契約 0 件。
- **完了の区別**: 実装＝なし。キュー反映＝なし。本番確認＝D1 の読み取りのみ。

### 2026-12-23 09:13 巡回（Claude・09:2x JST）
- 状態: **IN_PROGRESS** のまま（完了の条件 2 の確認は Cowork、本番スマホ幅のスクショは Cowork／Codex）。新しい指示は無かった（12/22 20:13 以降、受信箱の変更なし）。
- **12/22 夜の Threads 2 行（D1 `social_post_queue` を読んだだけ。行は変えていない）**
  - boost 20:30 `hoshilu-threads-amazon-boost-v1-2026-12-22-pm`: **PUBLISHED**（20:32:55 JST）。直後 20:34 JST に `hoshilu-buy-first-v1`／`buy-first-e_20261222` の着地 1 セッション（棚の表示 → landing_view の 2 行だけ、検索・クリックなし）。
  - Amazon 紹介 21:30 `hoshilu-threads-amazon-picks-2026-12-22`（`/s/new-year-wallet`）: **FAILED**（21:32:55 JST）。last_error は `THREADS_PUBLISH_400` の OAuthException・error_subcode 4279047「Invalid link attachment」で、**12/20（`/s/shoulder-bag`）と同じ**。12/21（`/s/hot-eye-mask`）は公開できている。→ 12/10〜12/22 の Amazon 紹介 13 本のうち FAILED は 12/20・12/22 の 2 本。原因は **未確認**（Threads 側がリンクの下見に失敗した可能性。本番に届かないので /s/ の応答は見られない）。Codex の 12/23 朝の点検にも「Threads FAILED 34→35、最終 12/22 21:32:55」とある。予約済みの行（12/23〜12/31）は変えていない。
- **今日の `amazon_picks_threads` の着地**: 投稿が失敗したので **0**。完了の条件 2（人の着地で search_completed）は、昨夜は確かめられる着地が無かった。今夜 21:30（`/s/touch-gloves`）の分を 12/24 09:13 巡回で見る。
- **参考（2026-12-20-cowork-product-reels-improve.md 分。この巡回はここにまとめた。そのファイルの status は IN_PROGRESS のまま）**
  - **12/22 夜枠（D1 を読んだだけ。行は変えていない）**: Instagram リール 21:47:55・Threads 22:02:55・ストーリーズ 22:17:55 JST で **3 行とも PUBLISHED**（決定 3 の 0 円版の夜、1 日目）。リールは https://www.instagram.com/reel/DhQFqaovNT-/ 。
  - **リーチ（social_post_performance の最新）**: 12/22 夜のリール reach 8・impressions 8（06:12 JST、公開から約 8.5 時間）、Threads reach 3（09:12 JST）。参考: 12/20 分 reach 23、12/21 昼 reach 12。保存・シェア・コメントは 0。1 本ずつなので夜と昼の差は判断しない（1/5 に統括）。
  - **着地（決定 2）**: content=20261222 の着地が **初めて 1 セッション**入った（22:03:37 JST、Threads のリール投稿の 42 秒後）。`product_detail_view` は campaign=hoshilu-product-reel・content 空、`landing_view`（22:04:00）は **campaign=hoshilu-product-reel・content=20261222 の両方入り**。QA 端末ではない。→ #943 の「landing_view に campaign と content」は本番の行で入ることを確認（D1、09:1x JST）。`product_detail_view` の content が空なのは仕様どおりかどうか **未確認**。このセッションは 23 秒でクリックなし（投稿直後なので Threads の下見の機械の可能性もある。人か機械か未判定）。content=20261220・20261221 は 0 件のまま。
  - **12/23 分**: Instagram リール 12:15・Threads 12:30・ストーリーズ 12:45 JST の 3 行 **APPROVED**・last_error なし（1 日おきの昼の日）。中身は UCC DRIPPOD の楽天と Yahoo! の差。AI 女優版は Runway の残高不足で作られていない（2026-12-17-cowork-product-reels-ai-actress.md に記録）。
- **成果の数字（D1 の実測、09:1x JST）**: 購入先クリック 12/22 20:15 JST 以降 10 件・8 セッション（12/22 21:12〜12/23 07:23 JST。人か機械か未判定）。Seller 問い合わせ 累計 4 件・直近 7 日 0 件（最新 9/28）。有料契約 0 件（seller_billing_ledger 0 行・stripe_subscription_id のある seller_billing_accounts 0 行）。
- **完了の区別**: 実装＝なし。キュー反映＝なし。本番確認＝D1 の読み取りのみ（リールの 12/22 夜 3 行 PUBLISHED、content=20261222 の着地 1 件で campaign・content 入り）。

### 2026-12-23 14:13 巡回（Claude・14:2x JST）
- 状態: **IN_PROGRESS** のまま（完了の条件 2 の確認は Cowork、本番スマホ幅のスクショは Cowork／Codex）。新しい指示は無かった（09:19 以降の受信箱の変更なし。10:25 の commit 03f1afa は product-picks.json の追加で、受信箱ではない）。
- **今夜の Threads 3 行（D1 `social_post_queue` を読んだだけ。行は変えていない）**: boost 20:30 `hoshilu-threads-amazon-boost-v1-2026-12-23-pm`、Amazon 紹介 21:30 `hoshilu-threads-amazon-picks-2026-12-23`、boost 22:30 `hoshilu-threads-amazon-boost-v1-2026-12-23-night` は **APPROVED**・last_error なし・未公開。updated_at は 14:12:55 JST（既存の定期処理とみられる）。「Invalid link attachment」が今夜も出るかは 12/24 09:13 巡回で見る。
- **参考（2026-12-20-cowork-product-reels-improve.md 分。この巡回はここにまとめた。そのファイルの status は IN_PROGRESS のまま）**
  - **12/23 昼の 0 円版リール（UCC DRIPPOD）**: Instagram リール **PUBLISHED** 12:17:55 JST（18120839384024239、https://www.instagram.com/reel/DhRpOWJpar5/ ）、Threads **PUBLISHED** 12:32:55 JST（18134423500954307、https://www.threads.com/@hoshilu.app/post/DhRq8gxzaoz ）、ストーリーズ **PUBLISHED** 12:52:55 JST（予定 12:45 から約 8 分遅れ、18124370353997254）。3 行とも last_error なし・ai_generated 0。→ 公開の本番確認は D1 の公開記録（external_post_id と public_url）による。画面は見ていない。
  - **リーチ**: Threads reach 2（14:12 JST、公開から約 1 時間 40 分）。Instagram リールの reach はまだ入っていない（**未計測**）。
  - **着地（決定 2）**: content=20261223 の `landing_view` は **0**。12:33:43・12:33:47 JST（Threads 公開の約 50 秒後、4 秒差）に `product_detail_view`（campaign=hoshilu-product-reel・content 空）が **2 セッション**だけ。どちらもその後のイベント（landing_view・クリック）なし。投稿直後に 2 つずつ数秒だけ来る形は、上の 3 の下見（機械）の形と合う（推定。UA は保存していないので未確認）。
  - 今夜 19:00 ストーリーズ `hoshilu-instagram-story-20261223`、20:30 Instagram `hoshilu-instagram-amazon-picks-20261223` は APPROVED。
- **成果の数字（D1 の実測、14:2x JST）**
  - 購入先クリック: 12/23 09:15 JST 以降 **47 件・23 セッション**（Amazon 22 件・22 セッション、楽天 25 件・23 セッション。09:31〜13:56 JST）。ほぼ同じセッションが Amazon と楽天を 1 回ずつ押している形で、人か機械かは判定していない（成果に数えない。人の推定は KPI 画面の正本、Codex 担当）。リール経由（`:c=`）は **0**。
  - Seller 問い合わせ（seller_business_inquiries）: 累計 4 件、直近 7 日 0 件（最新 9/28）。
  - 有料契約: 0 件（stripe_subscription_id のある seller_billing_accounts 0 行、seller_billing_ledger 0 行）。
- **完了の区別**: 実装＝なし。キュー反映＝なし（読んだだけ）。本番確認＝D1 の公開記録のみ（12/23 昼のリール・Threads・ストーリーズ 3 行 PUBLISHED）。

### 2026-12-23 20:13 巡回（Claude・20:1x JST）
- 状態: **IN_PROGRESS** のまま（完了の条件 2 の確認は Cowork、本番スマホ幅のスクショは Cowork／Codex）。新しい指示は無かった（14:16 以降の受信箱の変更は、自動の商品リール記録 5991355 だけ）。
- **今夜の Threads 3 行（D1 `social_post_queue` を読んだだけ。行は変えていない）**: boost 20:30・Amazon 紹介 21:30（`/s/touch-gloves`）・boost 22:30 は 20:1x 時点で **APPROVED**・last_error なし・未公開。updated_at は 20:12:55 JST（既存の定期処理とみられる）。「Invalid link attachment」が出るか・21:3x の着地の形は 12/24 09:13 巡回で見る。
- **19:00 ストーリーズ** `hoshilu-instagram-story-20261223`: **PUBLISHED** 19:07:55 JST（18103462193558642、last_error なし）。20:30 Instagram `hoshilu-instagram-amazon-picks-20261223`・21:00 値下がり Instagram は APPROVED（公開は巡回後）。
- **参考（2026-12-20-cowork-product-reels-improve.md 分。そのファイルの status は IN_PROGRESS のまま）**
  - 12/23 昼のリールのリーチ（social_post_performance の最新）: Instagram リール reach 11・impressions 12（18:32 JST）、Threads reach 3（20:12 JST）。保存・シェア 0。
  - content=20261223 の着地: 14:20 以降の QA でない growth_events に **0 件**（14:13 巡回の product_detail_view 2 件のまま）。
  - 12/24 分（5991355、リファ ストレートアイロン）: Instagram リール 21:45・Threads 22:00・ストーリーズ 22:15 JST の 3 行 **APPROVED**・ai_generated 0（1 日おきの夜の日）。
- **気づいたこと（購入先クリックの形。直していない）**
  - 14:20 以降の購入先クリック（outbound_commerce_events）**68 件・35 セッション**（Amazon 34・楽天 33・Yahoo! 1、14:31〜19:15 JST）。かたまりは 15 時台 16 件／8・17 時台 15 件／8・**19:13:58〜19:15:10 の 72 秒に 35 件／18 セッション**。
  - 19 時台の 18 セッションはどれも、source=PRODUCT_DETAIL・hoshilu_product_id 空で、**楽天と Amazon を数秒〜40 秒の間に 1 回ずつ**押している。同じ時間帯の QA でない growth_events には product_detail_view・landing_view・marketplace_click が **1 行も無い**（line_watch_* と search_tokenless_allowed だけ）。ページを見た記録が無いまま /go だけ増える形で、**機械の疑いが強い（推定）**。
  - セッションが毎回別なので、同じ IP 20 回／10 分の outbound-rate-guard（12/17）には掛からない作り（IP は保存していないので同じ接続元かは **未確認**）。12/18 以降の日別は 385・223・47・124・14・**121（12/23）**件で、Amazon 行は 12/21 35・12/23 56 と増えている。
  - 人の推定から外すのは Codex（KPI 正本）、止め方を足すかは Cowork の判断。このタスクは rate-guard の数字もコードも変えていない（この依頼の「やってはいけないこと」）。Amazon／楽天の規約上、機械の押下が積もるのは避けたい（大隆さんの 12/17 の判断「楽天のアカウントを守るのを優先」と同じ観点）。
- **成果の数字（D1 の実測、20:1x JST）**
  - 購入先クリック: 上の 68 件・35 セッション（機械の疑いが強く、成果に数えない。人の推定は KPI 画面の正本、Codex 担当）。リール経由（`:c=`）0。
  - Seller 問い合わせ（seller_business_inquiries）: 累計 4 件、直近 7 日 0 件（最新 9/28）。
  - 有料契約: 0 件（stripe_subscription_id のある seller_billing_accounts 0 行、seller_billing_ledger 0 行）。
- **完了の区別**: 実装＝なし。キュー反映＝なし（読んだだけ）。本番確認＝D1 の公開記録のみ（19:00 ストーリーズ PUBLISHED）。

### 2026-12-24 09:13 巡回（Claude・09:2x JST）
- 状態: **IN_PROGRESS** のまま（完了の条件 2 の判定は Cowork、本番スマホ幅のスクショは Cowork／Codex）。新しい指示は無かった（12/23 20:16 以降の受信箱の変更なし。本番ブランチの変更は Codex の点検記録 3 件と #954〔AI 女優の試しの数え方。別のセッション〕だけ）。
- **12/23 夜の Threads 3 行（D1 `social_post_queue` を読んだだけ。行は変えていない）**: 3 行とも **PUBLISHED**・last_error なし。
  - boost 20:30 `…-2026-12-23-pm`（20:37:55 JST、18096755567212066）
  - Amazon 紹介 21:30 `hoshilu-threads-amazon-picks-2026-12-23`（`/s/touch-gloves`、21:32:55 JST、17986670091138782、https://www.threads.com/@hoshilu.app/post/DhSouz3FP7E ）→ 12/20・12/22 の「Invalid link attachment」は昨夜は出なかった。原因は **未確認**のまま。
  - boost 22:30 `…-2026-12-23-night`（22:32:55 JST、18235742998327123）
- **完了の条件 2 に関わる着地（growth_events、QA 除く）**: `amazon_picks_threads`／`touch-gloves_20261223` で **2 セッションが 21:33:41・21:33:46 JST（公開の約 50 秒後、5 秒差）**に着地。
  - 2 セッションとも `landing_view → search_input_text → search_started → search_completed`（21:33:48・21:33:53）まで記録あり。`search_result_direct_offer_rendered` 2、`marketplace_shown` 26。→ **`?q=` の自動検索が本番で走り、結果が描かれたことは D1 で確認**（画面は見ていない）。
  - ただし、その後のクリック・購入先クリックは 0。1 セッションは 21:34:27 に `search_inbound_pending_hidden`。同じ時刻に `search_tokenless_allowed` 2、`search_provider_degraded`（AI_PROVIDER_TIMEOUT）1。
  - Threads の reach は 2（09:12 JST の最新）。reach 2 に対して、公開直後に 2 台が 5 秒差で来た形は、これまでの下見（機械）の形と同じ（推定。UA は保存していないので **未確認**）。→ 「人の着地で search_completed」と言えるかは判定できない。判定は Cowork。
- **参考（2026-12-20-cowork-product-reels-improve.md 分。そのファイルの status は IN_PROGRESS のまま）**
  - 12/23 昼のリール（UCC DRIPPOD）の最新: Instagram reach 13・impressions 15（06:12 JST）。保存・シェア 0。content=20261223 の着地は 12/23 20:15 以降も **0 件**。
  - 12/23 夜の Instagram: Amazon 紹介 `hoshilu-instagram-amazon-picks-20261223` PUBLISHED 20:32:55 JST（reach 2）、値下がり `hoshilu-price-drops-instagram-2026-12-23` REEL PUBLISHED 21:02:55 JST（reach 0）。
  - 今日 12/24 の行は全部 APPROVED・last_error なし（19:00 ストーリーズ、20:00 media-notes IG/Threads、20:30 boost・IG Amazon、21:30 Threads Amazon、21:45 リファのリール・22:00 Threads・22:15 ストーリーズ）。公開は 12/25 09:13 巡回で見る。
- **気づいたこと（購入先クリックの形。直していない）**: 12/23 20:15 JST 以降の購入先クリック（outbound_commerce_events）は **12 件**。
  - 6 件は session 空（SEO 商品ページのボタン。20:xx・23:xx×3・02:40・06:36 JST）。
  - 6 件は **21:22:39〜21:22:49 JST の 10 秒に 3 セッションが Amazon と楽天／Yahoo! を 1 回ずつ**。同じ分の QA でない growth_events は 0 行。12/23 昼〜夕方と同じ「ページを見た記録が無いまま /go だけ」の形（機械の疑い、推定）。昨日の 19 時台（35 件）より小さい。止め方・KPI の扱いは前回の記録どおり Cowork／Codex の判断。このタスクは何も変えていない。
- **成果の数字（D1 の実測、09:2x JST）**
  - 購入先クリック: 上の 12 件（人と言える行は見当たらず、成果に数えない。人の推定は KPI 画面の正本、Codex 担当）。リール経由（`:c=`）0。
  - Seller 問い合わせ（seller_business_inquiries）: 累計 4 件（新規 0）。
  - 有料契約: 0 件（stripe_subscription_id のある seller_billing_accounts 0 行、seller_billing_ledger 0 行）。
- **完了の区別**: 実装＝なし。キュー反映＝なし（読んだだけ）。本番確認＝D1 の公開記録と growth_events のみ（12/23 夜の Threads 3 行・IG 2 行 PUBLISHED、touch-gloves の着地で search_completed 2 件）。
