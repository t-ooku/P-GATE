# 家電カテゴリを増やす（Cowork → Claude Code）

- status: IN_PROGRESS
- approved: 大隆さん 2026-12-13「家電は注文入ると単価高い。家電も力いれようか」「コードに依頼する？」→ 依頼OK
- 担当: Claude Code（実装）／Cowork（本番確認・KPI）

## なぜ

- 楽天 30日: Anker Eufy ロボット掃除機 1件 68,700円 → 報酬 1,000円。家電は1件の額が大きい。
- 美容（ヘアトリートメント 1,525円 → 198円）は率が高い。美容家電は両方取れる。
- 稼いでいるのは「直接・不明」→ 商品ページ → モール（12/6–12/12 人間: 31人 / 商品ページ40 / モールクリック24）。
  Threads・IG はほぼモールに行かない。なので **商品ページ（SEO）の家電を増やす** のが一番効く。

## 今の状態

- `tools/line-worker/src/marketplace-ranking.mjs` の `RAKUTEN_RANKING_CATEGORIES` に家電は `beauty_health_appliance`（100191）、`handheld_fan`、`mobile_battery`、`wireless_earphones` だけ。
- ロボット掃除機・空気清浄機・加湿器・暖房・調理家電などの生活家電の棚がない。
- Threads の高単価テーマ（#883: robot-cleaner / air-purifier / ceramic-heater / coffee-maker 等）は公開済み。

## お願い

1. 楽天の公式ジャンルIDを **公式ランキングページの見出しで照合してから** 追加（既存ルールどおり。未照合IDは入れない）。候補:
   - ロボット掃除機
   - 空気清浄機
   - 加湿器（冬の今が旬）
   - 電気暖房（セラミックヒーター等）
   - ドライヤー・ヘアアイロン（美容家電の小分類。率も高い）
   - 調理家電（コーヒーメーカー・電気ケトル等）
   - 生活家電（総合）も入れられるなら
2. patterns は既存と同じくラベル完全一致中心（検索の語→分類の解決を勝手に広げない）。`ranking-category-eligibility.mjs` の付属品除外（フィルター・替え等）が効くか確認。
3. 追加したカテゴリが **商品ページ（SEO で拾われる個別ページ）とサイトマップに出る** ところまでつなぐ。今のパイプラインで自動で出ない場合は出るようにする。
4. 商品ページ → モールの導線: 楽天は /go、Amazon は tag `hoshilu00-22`。PR表記・アソシエイト一文は既存どおり。
5. 守ること: 「最安」と断定しない、送料は比べない（送料別）、他社ロゴを使わない、既存の価格履歴を消さない・書き換えない。

## 完了の目安

- 新カテゴリの ranking cache が D1 `marketplace_ranking_cache` に入る。
- 本番で家電の商品ページが開け、楽天/Amazon ボタンが正しい先に飛ぶ（Cowork が着地を確認）。
- npm test 通過。[PATCH] issue か PR で。

## メモ

- Cowork は来週の KPI で「家電ページ閲覧 → モールクリック」を見ます。

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01S2kascEXdYaBQN32u8YzUS

## Claude 記録

### 2026-12-13 09:30 JST 受領（定期タスク 09:13 巡回中に到着）→ ACKED → IN_PROGRESS
- **担当範囲の理解**: 実装（ジャンル追加・ランキングと価格記録の取り込み・ジャンルページ／商品ページ／サイトマップへのつなぎ）。本番の着地・ボタン先の確認と KPI は Cowork。表示文言・料金・LP・D1 の既存行は変えない。
- **① ID の照合（楽天の公式ランキングページ ranking.rakuten.co.jp/daily/<ID>/ の子ジャンル一覧で名前と ID を確認）**:
  家電 562637 → 生活家電 **204200** → 掃除機・クリーナー 204492 → ロボット掃除機 **562638**／季節・空調家電 502823 → 空気清浄機 **204519**・加湿器 **204549**・ストーブ・ヒーター 100188 → セラミックヒーター・電気ファンヒーター **212277**／キッチン家電 100644 → 電気ケトル **562661**・コーヒーメーカー・エスプレッソマシン **208452**／美容・健康家電 100191 → ヘアドライヤー・ヘアアイロン **212540**。8 件とも登録。
- **② patterns**: ラベル完全一致だけ（例 `/^加湿器$/u`）。「加湿器 フィルター」「ロボット」は新ジャンルに解決しないことをテストで確認。付属品除外（`ranking-category-eligibility.mjs`）は利用者の検索結果の絞り込みで使う物で、今回の取り込みは公式ランキング（ジャンル固定）なので通らない。楽天は付属品を別ジャンル（〜用アクセサリー・部品）に分けているので、本体ジャンルのランキングには基本入らない。加えて商品名がジャンルと過半一致しない結果は保存しない（BUZZ の絞り込み漏れ対策と同じ）。
- **③ つなぎ方**: 15 分 cron の BUZZ 予熱の後に `recordRakutenApplianceRankings`（6 時間に 1 回・1.1 秒間隔・8 回）→ `marketplace_ranking_cache`（ranking_type=APPLIANCE_RANKING）と `price_observations`（source=rakuten_appliance_ranking）。ジャンルページ `/media/genre/<slug>`（robot-cleaner・air-purifier・humidifier・ceramic-heater・hair-dryer-iron・coffee-maker・electric-kettle・living-appliance）は登録から自動でできる。商品ページは価格の記録から開ける。`sitemap-products.xml` は既存の条件（記録 14 日以上・価格の変動あり）なので、家電の商品が載るのは早くて 12/27 頃。BUZZ の棚・SNS の値下がりの並びは変えていない。
- **④⑤**: 商品ページのボタン・PR 表記・文言は既存のまま（触っていない）。既存の価格履歴は書き換えない（新しい行を足すだけ）。
- **実装（[PATCH] #892 → 本番ブランチ `7f203d5`、run 49046551057、09:38 JST に ✅ git am・npm test・push・deploy・health すべて success）**。事前のローカル npm test 3,384 件 pass／0 fail。テスト 4 件追加（`test/home-appliance-categories.test.mjs`）。
- **本番確認（D1、10:00 JST）**: 09:52:55 JST の cron で **8 ジャンルとも `marketplace_ranking_cache` に 30 件ずつ**入った。`price_observations` に source=rakuten_appliance_ranking が **209 行**。1 位の例: ロボット掃除機＝窓掃除ロボット・ルンバ、空気清浄機＝Airdog、コーヒーメーカー＝デロンギ。気になる点: 生活家電（総合）の 2 位が洗濯槽クリーナー（消耗品）、ロボット掃除機の 1 位が窓掃除ロボット（楽天の公式ランキングどおりで、こちらで並べ替えはしていない）。
- **未確認**: hoshilu.app 上のジャンルページ・商品ページの表示とボタンの行き先（このタスクから hoshilu.app は遮断。Cowork の着地確認）。サイトマップへの掲載は 14 日後。
- **成果（D1 実測、12/13 10:00 JST）**: 家電ページ経由の購入先クリックは公開直後で**未計測**（来週 Cowork の KPI）。全体の購入先クリック 直近 7 日 119 件（生の数）。Seller 問い合わせ 累計 4・直近 7 日 0。有料契約 0。
- **状態: IN_PROGRESS**（Cowork の本番着地確認・14 日後のサイトマップ掲載）

### 2026-12-13 14:20 JST 確認（定期タスク 14:13 巡回）
- **取り込みの状態（D1、14:14 JST）**: `marketplace_ranking_cache`（APPLIANCE_RANKING）8 行とも updated 09:52:55 JST・expires 15:52:55 JST のまま。`price_observations`（rakuten_appliance_ranking）は 12/13 分 209 行のみ。2 回目の取り込みは 6 時間間隔なので **15:52 JST 以降の見込み**（20:13 巡回で updated_at と行数の増加を確認する）。行は変えていない。
- **別セッションの変更（参考・このタスクの実装ではない）**: 10:10 JST に #894（`2bf6d31`「SNSの値下がり投稿に家電を織り交ぜる」）が本番ブランチに入った。家電の価格記録を値下がり投稿の候補に加え、セラミックヒーターを「ヒーター」除外から外す内容。本依頼の「BUZZ の棚・SNS の並びは変えていない」は #892 についての記述で、SNS 側は #894 で変わった。
- **家電ページの着地（D1 growth_events、09:20〜14:14 JST、QA 除く）**: 家電ジャンル（media-genre-robot-cleaner 等）の着地は **0**。この時間の QA でない着地は food ジャンル 4 台（14:06〜14:08 JST の同時刻、人か機械か未判定）・値下がり記事 1・商品ページ 2 だけ。
- **購入先クリック（outbound_commerce_events）**: 直近 7 日 121 件（機械・SEO ボタンを含む生の数）。09:20 以降 3 件（11:02 Yahoo!・11:37 楽天・12:05 楽天、すべて session は空文字のハッシュ＝SEO 商品ページのボタン、人か機械か判定できない。家電の商品かは product_id が空で不明）。
- **他の受信箱の分（このファイルにまとめて記録）**:
  - リール 7 割（2026-12-11）: 心配していた **12/13 ストーリーズの画像はできている**。carousel-build `e824526`（12/13 03:04 JST）で `screens/20261213/`（buzz・drops・notes・seller）が入った。19:00 の行 `hoshilu-instagram-story-20261213`（STORY・APPROVED・last_error なし、media `screens/20261213/drops/1.jpg`）。hoshilu.app で配信されているかは**未確認**（遮断）。公開結果は 20:13 巡回で見る。
  - 値下がり v4（2026-12-01）: 12/13 の drops も **v4 にならずスクショ型 7 枚**（manifest の `v4_fallback = TOO_FEW_TEXT_FREE_PHOTOS:2<3, candidates 16, text_in_photo 14`）。今夜のストーリーズもスクショ型の 1 枚目になる。止める・差し替えるのは SNS 方針の判断なので行は変えていない（大隆さん・Cowork の判断待ちのまま）。
  - Amazon 紹介（2026-12-05）: 12/12 の Threads boost 20:30（17925143157240733・20:32:55）・Threads 21:30（18055027034822485・21:32:55）は **PUBLISHED・last_error なし**。今夜の Threads boost 20:30・Instagram 20:30・Threads 21:30・Threads boost 22:30 は APPROVED。⑥ は Cowork の判断待ち。
  - KPI 除外・商品ページと LINE 見張り（2026-12-07）: 09:20 以降 `line_watch_line_opened` 2 件（1 台、content=drops、12:53〜12:54 JST）、liff_opened・started は 0。Codex の実機確認・12/14 の Cowork 判定はまだ無い。
  - AI 女優リール停止（2026-12-12）: 次の確認は 12/15（06:00 の runway_paused・20:15 の代替リール）。main の Issue 抑止は Codex 待ち。
- **実装**: 新しい作業なし。**キュー反映**: なし。**本番確認**: 取り込み 1 回分のみ（D1）。ページ表示・ボタン先は**未確認**（Cowork）。
- **成果（D1 実測、12/13 14:14 JST）**: 家電ページ経由の購入先クリック 0（着地 0）。全体の購入先クリック 直近 7 日 121 件（生の数）。Seller 問い合わせ 累計 4・直近 7 日 0（最新 9/28）。有料契約 0（stripe_subscription_id のある seller_billing_accounts 0 件）。
- **状態: IN_PROGRESS**（2 回目の取り込み確認・Cowork の本番着地確認・14 日後のサイトマップ掲載）

### 2026-12-13 20:20 JST 確認（定期タスク 20:13 巡回）
- **2 回目の取り込み（D1、20:15 JST）**: `marketplace_ranking_cache`（APPLIANCE_RANKING）8 行とも updated **15:52:55 JST**・expires 21:52:55 JST に更新された。`price_observations`（rakuten_appliance_ranking）は 209 → **286 行**（09:52 と 15:52 の 2 回分、+77）。次は 21:52 JST 以降。行は変えていない。
- **家電ページの着地（growth_events、09:20〜20:15 JST、QA 除く）**: 家電ジャンルの着地は **0** のまま。
- **購入先クリック（outbound_commerce_events）**: 直近 7 日 118 件（生の数、窓の入れ替わりで 14:14 の 121 から減）。14:14 以降の新規 **0**。
- **他の受信箱の分**:
  - リール 7 割（2026-12-11）: 12/13 ストーリーズ `hoshilu-instagram-story-20261213` は **PUBLISHED**（external 18124185548001616、published 19:07:55 JST、last_error なし）。公開 URL は未取得（API の行に無い）。12/14 19:00 の行は APPROVED。
  - Amazon 紹介（2026-12-05）: 今夜の Threads boost 20:30・Instagram 20:30・Threads 21:30・Threads boost 22:30 は 20:15 時点で APPROVED（公開時刻前）。公開結果は 12/14 09:13 巡回で見る。⑥ は Cowork の判断待ち。
  - KPI 除外・商品ページと LINE 見張り（2026-12-07）: 14:14 以降 `line_watch_clicked` 2 件（15:30 content=product・15:49 content 空）、liff_opened・started は 0。Codex の実機確認・12/14 の Cowork 判定待ち。
  - 値下がり v4（2026-12-01）: 新しい判断なし。行は変えていない。AI 女優リール停止（2026-12-12）: 次の確認は 12/15。
- **実装**: 新しい作業なし。**キュー反映**: なし。**本番確認**: 取り込み 2 回分（D1）。ページ表示・ボタン先は**未確認**（hoshilu.app 遮断・Cowork 担当）。
- **成果（D1 実測、12/13 20:15 JST）**: 家電ページ経由の購入先クリック 0（着地 0）。全体の購入先クリック 直近 7 日 118 件（生の数）。Seller 問い合わせ 累計 4・直近 7 日 0（最新 9/28）。有料契約 0。
- **状態: IN_PROGRESS**（Cowork の本番着地確認・14 日後のサイトマップ掲載）

### 2026-12-14 09:25 JST 確認（定期タスク 09:13 巡回）
- **取り込み（D1、09:20 JST）**: `marketplace_ranking_cache`（APPLIANCE_RANKING）8 行とも updated **12/14 03:52:55 JST**（21:52・03:52 の 2 回も止まらず動いた）。`price_observations`（rakuten_appliance_ranking）は 286 → **497 行**（計 4 回分）。次は 09:52 JST 以降。行は変えていない。
- **家電ページの着地（growth_events、12/13 20:15〜12/14 09:15 JST、QA 除く）**: 家電ジャンルの着地は **0** のまま。
- **購入先クリック（outbound_commerce_events）**: 直近 7 日 120 件（機械・SEO ボタンを含む生の数）。20:15 以降 2 件（20:50 楽天＝session 空＝SEO 商品ページのボタン／06:20 楽天＝session あり、product_id 空で家電かは不明）。
- **他の受信箱の分（このファイルにまとめて記録）**:
  - Amazon 紹介（2026-12-05）: 12/13 夜の 4 本はすべて **PUBLISHED・last_error なし**（Threads boost pm 17893703394687273・20:37:55／Instagram `hoshilu-instagram-amazon-picks-20261213` 18649854973009074・20:32:55／Threads `hoshilu-threads-amazon-picks-2026-12-13` 18138241774741094・21:32:55／Threads boost night 18088819187710173・22:32:55）。着地は `amazon_picks_threads`・content=heated-insole_20261213 の 2 台（21:34 JST、着地だけ・購入先クリックなし）。今夜の 3 本（Threads boost 20:30・Instagram 20:30・Threads 21:30）は APPROVED。⑥ は Cowork の判断待ち。
  - 値下がり v4（2026-12-01）: **12/14 の drops は v4 になった**（carousel-build `baabd3b`、12/14 02:31 JST。manifest `design=v4`、3 枚＝drop-v4-4・drop-v4-more×2、candidates 16・skipped 12、`v4_fallback` なし）。12/10 から続いたスクショ型が今日は止まり、今夜 19:00 のストーリーズ（`hoshilu-instagram-story-20261214`、STORY・APPROVED、media は `screens/20261214/drops/1.jpg`）は v4 の 1 枚目になる見込み。気になる点: 3 枚中 2 枚が同じ id（drop-v4-more）。見え方は**未確認**（画像の目視・Instagram 上の確認はこのタスクではしていない）。12/9 投稿の扱い（大隆さん）・文字検出の強化案（Cowork）の判断はまだ無い。行は変えていない。
  - リール 7 割（2026-12-11）: 12/14 の `screens/20261214/`（buzz・drops・notes・seller）はある。12/14 20:00 の `hoshilu-carousel-v3-instagram-2026-12-14` は APPROVED（IMAGE、公開時に REEL 化するかは 20:13 巡回で見る）。
  - KPI 除外・商品ページと LINE 見張り（2026-12-07）: 20:15 以降 `line_watch_clicked` **32 件**（content=drops 21・product 10・空 1）、`line_watch_line_opened` **9 件**（drops 6・product 3）。どちらも visitor は 1（同じ台の繰り返しとみられる）。**liff_opened・started は 0** のまま（LINE を開いても LIFF・見張り登録まで進まない）。Cowork の週次記録（`docs/handoff/2026-12-14-cowork-revenue-weekly-addendum.md`、09:13 JST）は 12/7 週の line_watch_clicked 76 件・started 0 を記録したが、商品ページ・LINE 見張りの**効果判定はまだ書かれていない**。Codex の実機確認も記録なし。
  - AI 女優リール停止（2026-12-12）: 次の確認は 12/15（06:00 の runway_paused・20:15 の代替リール）。main の Issue 抑止は Codex 待ち。
- **Codex 担当の監視（参考、手は出していない）**: 12/13 22:12・23:05 JST と 12/14 07:23〜07:24 JST（7 件）に検索の `search_provider_degraded`（AI_PROVIDER_TIMEOUT、GEMINI）が計 9 件。Cowork の週次記録にも「HOSHILU production monitor」（main 9b34f47）の失敗通知が 12/12〜12/14 も続くとある。本番ブランチは feature/ui-search-v2 で、main の監視は Codex の担当範囲なので触っていない。
- **実装**: 新しい作業なし。**キュー反映**: なし（行は変えていない）。**本番確認**: 取り込み 4 回分・SNS の公開状態（D1、09:20 JST）。ページ表示・ボタン先は**未確認**（hoshilu.app 遮断・Cowork 担当）。
- **成果（D1 実測、12/14 09:20 JST）**: 家電ページ経由の購入先クリック 0（着地 0）。全体の購入先クリック 直近 7 日 120 件（生の数）。Seller 問い合わせ 累計 4・直近 7 日 0（最新 9/28）。有料契約 0（stripe_subscription_id のある seller_billing_accounts 0 件）。
- **状態: IN_PROGRESS**（Cowork の本番着地確認・14 日後のサイトマップ掲載）

### 2026-12-14 14:20 JST 確認（定期タスク 14:13 巡回）
- **取り込み（D1、14:14 JST）**: `marketplace_ranking_cache`（APPLIANCE_RANKING）8 行とも updated **12/14 09:52:55 JST**（5 回目も動いた）。`price_observations`（rakuten_appliance_ranking）は **497 行のまま**（09:52 の回で新しい行は増えず、observed_at の最大も 03:52 JST のまま。同じ日・同じ商品は observation_key が同じで ON CONFLICT 扱いになる作り。15:52 の回で増えるかは 20:13 巡回で見る）。行は変えていない。
- **家電ページの着地（growth_events、09:15〜14:14 JST、QA 除く）**: 家電ジャンルの着地は **0** のまま。この時間の QA でない着地は、コードレス掃除機の比較記事 1（09:29、source=other）・値下がり記事 1（12:41、direct）と、14:01 の検索 1 回（1 台、`marketplace_shown` 13）だけ。
- **購入先クリック（outbound_commerce_events）**: 09:20 以降の新規 **0**。直近 7 日は **88 件**（09:20 の 120 から減ったのは 12/7 09〜11 時の 29 件のまとまりが窓から外れたため）。日別（JST）は 12/7 40 → 12/8 22 → 12/9 17 → 12/10 16 → 12/11 9 → 12/12 10 → 12/13 5 → 12/14 1（14 時まで）と**毎日減っている**。原因は**未確認**（商品ページの着地の減り・機械の減りのどちらかは、このタスクでは切り分けていない。判定は Cowork の KPI）。
- **Cowork 週次の依頼（`2026-12-14-cowork-revenue-weekly-addendum.md` §2「楽天のクリックがモール側で多いずれ」）への点検結果（読み取りだけ・コードは変えていない）**:
  - **ずれの大部分は比べている数の違い**。Cowork が比べた `growth_events.marketplace_click`（12 月 53）は、検索結果の画面のブラウザが送るイベントで、**SEO 商品ページの「楽天市場で買う」（/go）は入らない**。/go を通ったクリックはすべて `outbound_commerce_events` に入る。こちらで数えると楽天は **12/1〜12/14 10:33 JST で 146（モール側 151、97%）**、**11/14〜12/13 で 252（モール側 299、84%）**。Amazon は 30 日 102（モール側 99）、12 月 16（モール側 13）。
  - 12 月の楽天 146 の内訳（source_marketplace）: PRODUCT_DETAIL 132（うちページに最初から埋め込まれた SEO ボタン `…:seo` 57）、AMAZON_PICKS 13（`/picks` ページの楽天リンク）、検索結果 1。
  - **30 日で残る 47 件の差（未確定、候補だけ）**: ① SEO 商品ページは `cache-control: public, max-age=600, s-maxage=3600` で、埋め込みの /go トークン（seed 入り）が最大 1 時間同じ。`outbound_commerce_events` は `ON CONFLICT(event_id) DO NOTHING` なので、**同じキャッシュの間に別の人が押しても 2 回目以降は 1 件にしか数えない**（`src/product-detail.mjs` 259・313 行、`src/outbound-commerce-event.mjs` 49 行）。② 名乗っているクローラの /go は数えない（`handleRedirect`）が、楽天側がどう数えるかは不明。③ 楽天側のクリックの数え方（同じ人の重複など）は分からない。どれがいくつかは**未計測**。
  - 直し方の案（未実施・Cowork の判断待ち）: KPI の「購入先クリック」を `growth_events.marketplace_click` ではなく `outbound_commerce_events` で数える／SEO ボタンの event_id に押した時刻などを足して重複を数える。前者は集計の定義、後者は計測の変更なので、Cowork が要ると決めたら [PATCH] で出す。
- **他の受信箱の分（このファイルにまとめて記録）**:
  - リール 7 割（2026-12-11）・値下がり v4（2026-12-01）: 今夜 19:00 のストーリーズ `hoshilu-instagram-story-20261214`（STORY）・20:00 の `hoshilu-carousel-v3-instagram-2026-12-14`（IMAGE）は APPROVED・last_error なし。公開結果と REEL 化は 20:13 巡回で見る。新しい判断はリポジトリに無い。
  - Amazon 紹介（2026-12-05）: 今夜の Threads boost 20:30・Instagram 20:30・Threads 21:30 は APPROVED・last_error なし。⑥ は Cowork の判断待ち。
  - KPI 除外・商品ページと LINE 見張り（2026-12-07）: 09:15 以降 `line_watch_line_opened` 2 件（1 台、content=drops、10:21・10:52 JST）。`line_watch_clicked`・liff_opened・started は 0。Codex の実機確認・Cowork の効果判定は記録なし。
  - AI 女優リール停止（2026-12-12）: 次の確認は 12/15（06:00 の runway_paused・20:15 の代替リール）。12/15 の代替以外の行（Threads・Amazon 紹介・ストーリーズ）は APPROVED で入っている。main の Issue 抑止は Codex 待ち。
- **実装**: 新しい作業なし。**キュー反映**: なし（行は変えていない）。**本番確認**: 取り込み 5 回目・SNS の行の状態（D1、14:14 JST）。ページ表示・ボタン先は**未確認**（hoshilu.app 遮断・Cowork 担当）。
- **成果（D1 実測、12/14 14:14 JST）**: 家電ページ経由の購入先クリック 0（着地 0）。全体の購入先クリック 直近 7 日 88 件（生の数）。Seller 問い合わせ 累計 4・直近 7 日 0（最新 9/28）。有料契約 0（stripe_subscription_id のある seller_billing_accounts 0 件）。
- **状態: IN_PROGRESS**（Cowork の本番着地確認・14 日後のサイトマップ掲載）

### 2026-12-14 20:20 JST 確認（定期タスク 20:13 巡回）
- **取り込み（D1、20:15 JST）**: `marketplace_ranking_cache`（APPLIANCE_RANKING）8 行とも updated **12/14 15:52:55 JST**（6 回目も動いた）。`price_observations`（rakuten_appliance_ranking）は 497 → **570 行**（+73、observed_at の最大 15:52:55 JST。12/14 分は 283 行）。14:13 の「09:52 の回は増えず」は同じ日・同じ商品の重複を除く作りどおりで、15:52 の回ではランキングに新しく入った商品の分が増えた。行は変えていない。
- **家電ページの着地（growth_events、14:14〜20:15 JST、QA 除く）**: 家電ジャンルの着地は **0** のまま。この時間の QA でない記録は、値下がり記事 1（14:16、direct）・Instagram の投稿 URL から探す記事 1（14:36、google）・`line_watch_clicked` 1（14:45、content=drops）・`line_watch_line_opened` 2（1 台、17:32〜17:34、content=drops）だけ。
- **別セッションの変更（参考・このタスクの実装ではない）**: 12/14 10:27 JST に #895（`8cbdce2`「記事から値下がり・ジャンル別ページへの入口」）が本番ブランチに入った。購入者向けの記事の結論の下に、値下がりと 4 つのジャンルページ（食品・日用品・キッチン・**ロボット掃除機**）への 1 行を足す内容。この入口からのロボット掃除機ページの着地もまだ 0（記事の着地自体が 14:14 以降 2 件）。
- **購入先クリック（outbound_commerce_events）**: 14:14 以降 **1 件**（20:02 JST、商品ページ→楽天、session あり、product_id 空で家電かは不明）。直近 7 日 **83 件**（生の数、窓の入れ替わりで 88 から減）。
- **他の受信箱の分（このファイルにまとめて記録）**:
  - リール 7 割（2026-12-11）・値下がり v4（2026-12-01）: 12/14 ストーリーズ `hoshilu-instagram-story-20261214`（STORY）は **PUBLISHED**（external 18122814595790813、published 19:02:55 JST、last_error なし。media は v4 の 1 枚目の見込み、見え方は**未確認**）。20:00 の `hoshilu-carousel-v3-instagram-2026-12-14` は **REEL として PUBLISHED**（content_format=REEL、external 18157152928556486、published 20:07:55 JST、last_error なし）。公開 URL は未取得（API の行に無い）。12/15 19:00 のストーリーズ行は APPROVED。表示・リーチの前後比較は**未計測**（判定は 2 週間後）。新しい判断はリポジトリに無い。
  - Amazon 紹介（2026-12-05）: 今夜の Threads boost 20:30・Instagram 20:30・Threads 21:30 は 20:15 時点で APPROVED・last_error なし（公開時刻前、12/15 09:13 巡回で見る）。12/15 の 4 本も APPROVED。⑥ は Cowork の判断待ち。
  - KPI 除外・商品ページと LINE 見張り（2026-12-07）: 上の LINE 見張り 3 件（1 台）、liff_opened・started は 0 のまま。Codex の実機確認・Cowork の効果判定（12/14 予定）はまだリポジトリに無い。
  - AI 女優リール停止（2026-12-12）: 次の確認は 12/15（06:00 の runway_paused・20:15 の代替リール）。main の Issue 抑止は Codex 待ち。
  - 楽天クリックのずれ（Cowork 週次 §2）: 14:13 の点検結果への Cowork の判断はまだ無い。コードは変えていない。
- **実装**: 新しい作業なし。**キュー反映**: なし（行は変えていない）。**本番確認**: 取り込み 6 回目・SNS の公開状態（D1、20:15 JST）。ページ表示・ボタン先は**未確認**（hoshilu.app 遮断・Cowork 担当）。
- **成果（D1 実測、12/14 20:15 JST）**: 家電ページ経由の購入先クリック 0（着地 0）。全体の購入先クリック 直近 7 日 83 件（生の数）。Seller 問い合わせ 累計 4・直近 7 日 0（最新 9/28）。有料契約 0（seller_billing_accounts 3 件、stripe_subscription_id のある行 0 件）。
- **状態: IN_PROGRESS**（Cowork の本番着地確認・14 日後のサイトマップ掲載）

### 2026-12-15 09:25 JST 確認（定期タスク 09:13 巡回）
- **取り込み（D1、09:20 JST）**: `marketplace_ranking_cache`（APPLIANCE_RANKING）8 行とも updated **12/15 03:52:55 JST**（21:52・03:52 の回も動いた）。`price_observations`（rakuten_appliance_ranking）は 570 → **775 行**（+205、observed_at の最大 03:52:55 JST。12/15 分は 204 行）。行は変えていない。
- **家電ページの着地（growth_events、12/13 09:00〜12/15 09:20 JST、QA 除く）**: 家電 8 ジャンル（media-genre-robot-cleaner 等）の着地は **0** のまま（QA を含めても 0 行）。
- **購入先クリック（outbound_commerce_events）**: 12/14 20:15 以降 **4 件**（21:40 Yahoo!・02:17 楽天・03:32 楽天・05:20 Yahoo!。すべて商品ページから、session あり、product_id 空で家電かは不明）。直近 7 日（12/8 09:00 JST 以降）**73 件**（生の数）。
- **他の受信箱の分（このファイルにまとめて記録）**:
  - AI 女優リール停止（2026-12-12）: D1 `runway_budget_policy` は kill_switch=1・enabled=1（updated 12/12 23:05 JST のまま）。`runway_generation_jobs` の最新は 12/11 作成の 12/15 分 2 行（BUDGET_BLOCKED・RUNWAY_BALANCE_INSUFFICIENT、updated 12/11）で、**新しい job は 0 件**。12/14 20:00 JST 以降に作られた・更新された Issue は 0 件（新しい「[AUTO-REEL]」Issue なし）。ただし 06:00 JST の定期実行が**もう動いたかは未確認**（このタスクから Actions の実行履歴が読めない＝gh の API が 403。GitHub の定時は 6〜7 時間遅れることがある）。main の `auto-runway-reel.yml` は 9b34f47 のまま（Issue 抑止の 4 行は未反映、Codex 待ち）。12/15 20:15 の代替リール行（`hoshilu-carousel-v3-fallback-instagram-2026-12-15`）は 19:30 に入る作りでまだ無い。公開結果は 20:13 巡回で見る。
  - Amazon 紹介（2026-12-05）: 12/14 夜は Instagram `hoshilu-instagram-amazon-picks-20261214`（18041313674885087・20:32:55）と Threads `hoshilu-threads-amazon-picks-2026-12-14`（17936067732423630・21:32:55）が **PUBLISHED・last_error なし**。**Threads boost pm（20:30）は FAILED**（`THREADS_PUBLISH_400` OAuthException "Fatal" code -1）。1 時間後の Threads 本体は公開できたので、Threads の連携そのものは切れていないとみられる（原因は**未確認**）。行は変えていない（再送はキューの書き換えになるのでしない）。着地は `amazon_picks_threads`・content=mini-backpack_20261214 の 1 台（21:33 JST、検索完了・marketplace_shown 13、購入先クリックなし）。今夜の 4 本（Threads boost 20:30・Instagram 21:00・Threads 21:30・Threads boost 22:30）は APPROVED。⑥ は Cowork の判断待ち。
  - 値下がり v4（2026-12-01）・リール 7 割（2026-12-11）: **12/14 の drops は公開後にスクショ型へ戻った**。12/14 19:02 のストーリーズ公開の後、22:56 JST の carousel-build（`f0c14a0`）で `screens/20261214/` が作り直され、drops は `v4_fallback = TOO_FEW_TEXT_FREE_PHOTOS:2<3`（候補 16・文字入り 14）の 7 枚になった。12/15 分（`42c5d39`、04:03 JST）も同じ fallback。今夜 19:00 のストーリーズ `hoshilu-instagram-story-20261215`（STORY・APPROVED、media `screens/20261215/drops/1.jpg`）はスクショ型の 1 枚目になる見込み。公開済みの 12/14 ストーリーズが v4 だったかは**未確認**（公開後にファイルが置き換わったため）。止める・差し替えるのは SNS 方針の判断なので行は変えていない。
  - KPI 除外・商品ページと LINE 見張り（2026-12-07）: 12/14 20:15 以降 `line_watch_clicked` 6 件（product 5・drops 1）、`line_watch_line_opened` 7 件（product 4・drops 3）、どちらも 1 台。liff_opened・started は 0 のまま。Codex の実機確認・Cowork の効果判定はまだリポジトリに無い。
  - KPI 画面の数え方（参考）: 別セッションが 12/14 20:49 JST に `docs/handoff/2026-12-14-claude-code-to-cowork-kpi-definitions.md`（Cowork 担当、OPEN）を置いた。14:13 の楽天クリックのずれの点検と同じ論点（/go 実通過とブラウザのクリックの差）を含む。Cowork の担当なので重ねて手は出していない。
- **実装**: 新しい作業なし。**キュー反映**: なし（行は変えていない）。**本番確認**: 取り込み 8 回目・SNS の公開状態・Runway の job（D1、09:20 JST）。ページ表示・ボタン先は**未確認**（hoshilu.app 遮断・Cowork 担当）。
- **成果（D1 実測、12/15 09:20 JST）**: 家電ページ経由の購入先クリック 0（着地 0）。全体の購入先クリック 直近 7 日 73 件（生の数）。Seller 問い合わせ 累計 4・直近 7 日 0（最新 9/28）。有料契約 0（seller_billing_accounts 3 件、stripe_subscription_id のある行 0 件）。
- **状態: IN_PROGRESS**（Cowork の本番着地確認・14 日後のサイトマップ掲載）

### 2026-12-15 14:20 JST 確認（定期タスク 14:13 巡回）
- **リポジトリ**: 09:18 JST の前回記録（`df6e9e1`）以降、本番ブランチ・main とも新しいコミットなし。Codex・Cowork の新しい判断・確認記録は無い。新しい Issue は無く、12/15 に更新されたのは既存の #691（Production reliability incident、13:56 JST 更新、Codex の担当範囲なので触っていない）だけ。
- **取り込み（D1、14:14 JST）**: `marketplace_ranking_cache`（APPLIANCE_RANKING）8 行とも updated **12/15 09:52:55 JST**（9 回目も動いた）・expires 15:52:55 JST。`price_observations`（rakuten_appliance_ranking）は 775 → **776 行**（+1。同じ日・同じ商品は数えない作りどおり）。行は変えていない。
- **家電ページの着地（growth_events、09:20〜14:14 JST、QA 除く）**: 家電 8 ジャンルの着地は **0** のまま（12/13 09:00 以降の累計も 0）。この時間の QA でない記録は、google からの着地 1（11:41）・値下がり記事 1（14:13、direct）・検索 1 回（13:52、1 台、`marketplace_shown` 13、同時に `search_provider_degraded` AI_PROVIDER_TIMEOUT 1）・`line_watch_clicked` 1 と `line_watch_line_opened` 1（13:40、1 台、content=product）だけ。
- **購入先クリック（outbound_commerce_events）**: 09:20 以降 **4 件**（10:37・13:20・13:31・13:52 JST、すべて商品ページ→楽天、session あり、product_id 空で家電かは不明）。直近 7 日（12/8 14:15 JST 以降）**73 件**（生の数）。
- **他の受信箱の分（このファイルにまとめて記録）**:
  - AI 女優リール停止（2026-12-12）: `runway_budget_policy` は kill_switch=1・enabled=1（updated 12/12 23:05 JST のまま）。`runway_generation_jobs` は 33 行、最新の作成 12/11 19:50 JST・更新 12/11 20:15 JST で **新しい job は 0 件**。12/15 に作られた「[AUTO-REEL]」Issue も 0 件。06:00 JST の定期実行が動いたかは**未確認**のまま（Actions の実行履歴が読めない）。代替リール行（`hoshilu-carousel-v3-fallback-instagram-2026-12-15`）は 19:30 に入る作りでまだ無い。公開結果は 20:13 巡回で見る。main の Issue 抑止は Codex 待ち。
  - Amazon 紹介（2026-12-05）: 今夜の Threads boost pm（20:30）・Instagram（21:00）・Threads（21:30）・Threads boost night（22:30）は APPROVED・last_error なし。12/14 boost pm の FAILED（`THREADS_PUBLISH_400`）は行を変えていない（再送しない）。⑥ は Cowork の判断待ち。
  - リール 7 割（2026-12-11）・値下がり v4（2026-12-01）: 19:00 のストーリーズ `hoshilu-instagram-story-20261215`（STORY・APPROVED、last_error なし）。新しい判断はリポジトリに無い。行は変えていない。
  - KPI 除外・商品ページと LINE 見張り（2026-12-07）: 09:20 以降は上の 2 件（1 台）だけ、liff_opened・started は 0 のまま。Codex の実機確認・Cowork の効果判定は記録なし。
  - 参考: 14:12:55 JST に `social_post_queue` の Threads の予定行と 9 月の X 行 5 件の updated_at が一斉に更新された。X 行は `RETRACT_FAILED_X_DELETE_402`（既存の `retractOldPricingPosts` が古い料金投稿の削除を試み、X 側が 402 で断る。X は停止中）。予定行の status は APPROVED のまま。既存の定期処理の動きで、新しい変更ではないとみている（中身の差分は**未確認**）。触っていない。
- **実装**: 新しい作業なし。**キュー反映**: なし（行は変えていない）。**本番確認**: 取り込み 9 回目・SNS の予定行・Runway の job（D1、14:14 JST）。ページ表示・ボタン先は**未確認**（hoshilu.app 遮断・Cowork 担当）。
- **成果（D1 実測、12/15 14:14 JST）**: 家電ページ経由の購入先クリック 0（着地 0）。全体の購入先クリック 直近 7 日 73 件（生の数）。Seller 問い合わせ 累計 4・直近 7 日 0（最新 9/28）。有料契約 0（seller_billing_accounts 3 件、stripe_subscription_id のある行 0 件）。
- **状態: IN_PROGRESS**（Cowork の本番着地確認・14 日後のサイトマップ掲載）
