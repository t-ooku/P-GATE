---
status: IN_PROGRESS
owner: Claude Code（実装）
created: 2026-12-11 JST
approved: 大隆さん 12/11「SNSでたいせつなのは、リール投稿…リール投稿が7割、フィード投稿が3割。＋ストーリーズ」。選択: 無料の自動動画を中心に／投稿数は今のまま置き換え／ストーリーズ 1 日 1 本
---

# Instagram をリール 7 割・フィード 3 割＋ストーリーズ 1 日 1 本に

## 仕組み
- **カルーセル → リール**: Instagram のカルーセル行は、同じ画像の組から作った縦動画（1080×1920・9〜15 秒・既存の音源・ffmpeg で費用 0）が R2（`hoshilu-social-media` の `reels/`）にあれば、投稿の時にリール（REELS・フィードにも表示）で出す。動画が無ければ今までどおりカルーセル（止めない）。出した行は `content_format='REEL'` に記録。
  - 動画づくり: `build-social-carousels.yml`（毎日 15:07・18:07 JST の画像づくり・撮影）の後に `scripts/build-slide-reels.mjs --upload`。画像が前回と同じ組は作り直さない（`ops/social/slide-reels.json`）。
  - 対象: carousel の全セット（セラー向けの旧画像を除く）と、撮影の今日・明日の組（drops・notes・buzz）。
  - **Amazon 紹介（amazon_picks_instagram）は変えない**（別の仕組みで日曜だけリール）。これがフィード 3 本の枠。
- **火・金 20:15 の予備（代替）**: AI 女優のリールが 19:30 までに無い日に入る代替カルーセルも、上の仕組みでリールになる（＝火・金の 20:15 は必ずリールが出る）。
- **ストーリーズ**: 毎日 19:00 JST に 1 本（`hoshilu-daily-story`）。その日の値下がりの動画 → 1 枚目の画像 → 買い物ノートの値下がり画像 の順で使える物。12/12 から。
- 止める設定: `INSTAGRAM_SLIDE_REELS_ENABLED=false`（リール化）、`INSTAGRAM_DAILY_STORY_ENABLED=false`（ストーリーズ）。

## 週の内訳（目安・週 10 本前後）
- リール 7: 月（楽しい・役に立つ）、火 20:15（AI 女優 or 代替）、水（値下がり）、木（買い物ノート）、金 20:15（AI 女優 or 代替）、土（サービス直結）、日（Amazon 紹介のリール）
- フィード 3: Amazon 紹介（月・水・木）
- ＋ストーリーズ 毎日 1

## Cowork へ
- 12/11（金）20:15 の確認: AI 女優のリールが無ければ 19:30 に代替が入り、20:15 にリール（自動動画）で出る見込み。出なかった時は `social_post_queue` の 12/11 11:15Z の行の `content_format`・`last_error` を見てください。
- 判定（2 週間後）: Instagram の表示（views）・リーチがリール化の前の週と比べて増えたか。数字は Claude Code の週次 PDCA（月曜）でも出します。

## Claude 記録

### 2026-12-11 14:20 JST 受領（定期タスク 14:13 巡回）→ ACKED → IN_PROGRESS
- **担当範囲の理解**: 実装は別セッションの Claude Code が #885 で済ませた。このタスクは本番での動き（動画づくり・キュー・公開時の REEL）を D1 とリポジトリで確かめて書く。12/11 20:15 の確認は Cowork、2 週間後の判定は Cowork／月曜の週次 PDCA。行は変えない。
- **実装**: PR #885（commit `79edbbb`、13:56 JST にマージ）。本番反映の確認は下記（Worker が新しい行を足した）。
- **素材完成**: 14:04 JST の carousel-build コミット `f3f09e3` で `ops/social/slide-reels.json` に動画 18 本（carousel 15 組＋今日の撮影 buzz・drops・notes）。json の行は R2 への put（wrangler）が成功した組にだけ書かれる作り（`scripts/build-slide-reels.mjs`）なので、18 本とも R2 に置かれたとみてよい。R2 を直接は読んでいない（このタスクから R2 は見られない）。
- **キュー反映（D1 実測、14:15 JST）**: `hoshilu-instagram-story-20261212`（12/12 19:00 JST、content_format=STORY、APPROVED、media `screens/20261212/drops/1.jpg`、14:07 JST に Worker が追加）。→ 新しいコードが本番で動いている証拠。12/12 20:00 JST の `hoshilu-carousel-v3-instagram-2026-12-12`（user-price-watch の 4 枚）は対応する動画 `reels/carousel/user-price-watch.mp4` が json にあるので、公開時に REEL で出る見込み（**未確認**、公開後に content_format で確かめる）。
- **12/11（金）20:15**: 14:15 JST 時点で 11:15Z の行はまだ無い（AI 女優のリールか 19:30 の代替で入る仕組み）。**未確認**（次の 20:13 巡回で content_format・last_error を見る）。
- **成果**: リール化の前後の Instagram の表示・リーチは**未計測**（判定は 2 週間後）。購入先クリック・Seller 問い合わせ（累計 4・直近 7 日 0）・有料契約（0）への影響はまだ無い。
- **状態: IN_PROGRESS**

### 2026-12-11 20:25 JST 確認（定期タスク 20:13 巡回）
- **本番確認（D1、20:16〜20:25 JST に 4 回読み取り）**: 12/11（金）20:15 の枠は AI 女優のリールが無く、19:32 JST に代替 `hoshilu-carousel-v3-fallback-instagram-2026-12-11`（fun-aruaru-sale の 4 枚、作成時 content_format=IMAGE）が入った。20:17 JST の公開処理で **content_format=REEL** に切り替わり（container 18107682191371441、`INSTAGRAM_CONTAINER_IN_PROGRESS`）、20:22:55 JST に **PUBLISHED・external_post_id 17998576245065824・last_error なし**。→ カルーセル行が自動動画でリールとして出る動きを本番で確認（`reels/carousel/fun-aruaru-sale.mp4` は `ops/social/slide-reels.json` にある組）。permalink・Instagram 上の見え方は**未確認**（このタスクから Instagram は見られない）。
- **12/12 の予定（D1）**: 19:00 ストーリーズ `hoshilu-instagram-story-20261212`（STORY・APPROVED、media `screens/20261212/drops/1.jpg`）、20:00 `hoshilu-carousel-v3-instagram-2026-12-12`（IMAGE・APPROVED、公開時に REEL の見込み）。
- **気になる点**: 20:13 時点でリポジトリに `screens/20261212/` がまだ無く、18:07 JST の画像づくり（carousel-build）のコミットも無い（最新は 14:04 の `f3f09e3`）。実行が遅れたか、差分なしか、失敗かは**未確認**（このタスクから Actions は見られない、gh は 403）。ストーリーズの画像は 12/12 の撮影（15:07）で作られる想定なら問題ない。12/12 19:00 の公開結果を次の巡回で確かめる。行は変えていない。
- **成果**: リール化の前後の表示・リーチは**未計測**（判定は 2 週間後）。今夜のリール経由の着地・購入先クリックは公開直後のため未計測。
- **成果（D1 実測、12/11 20:25 JST）**: Seller 問い合わせ 累計 4・直近 7 日 0（最新 9/28）。有料契約 0（seller_billing_accounts に Stripe 契約なし）。購入先クリック（outbound_commerce_events）直近 7 日 134 件（機械・SEO ボタンを含む生の数）、14:15 以降 1 件（18:07 JST、楽天、session 空＝SEO 商品ページのボタン、人か機械か判定できない）。
- **状態: IN_PROGRESS**（12/12 ストーリーズ・20:00 の REEL の公開確認、2 週間後の判定）

### 2026-12-12 09:25 JST 確認（定期タスク 09:13 巡回）
- **画像づくりの遅れ（リポジトリ）**: 12/11 15:07 分の carousel-build のコミット `482c0db` は 23:57 JST、18:07 分の `2b4ef9a` は **12/12 04:25 JST**（約 10 時間遅れ）。`2b4ef9a` で `screens/20261212/`（buzz・drops・notes・seller）と動画 `reels/screens/20261212/{buzz,drops,notes}.mp4` が `ops/social/slide-reels.json` に入った。D1 には 07:45 JST に `reliability_incident GITHUB_SCHEDULE_HEARTBEAT_STALE`（GitHub の定期実行の遅れ）。原因の特定は**未確認**（Actions はこのタスクから見られない）。
- **今夜の行（D1、09:20 JST）**: 19:00 ストーリーズ `hoshilu-instagram-story-20261212`（STORY・APPROVED、media `screens/20261212/drops/1.jpg`）。画像はリポジトリにあるが、hoshilu.app で配信されているか（デプロイ済みか）は**未確認**（hoshilu.app はこのタスクから遮断）。20:00 `hoshilu-carousel-v3-instagram-2026-12-12`（IMAGE・APPROVED、公開時に REEL の見込み・**未確認**）。12/13 19:00 のストーリーズ行 `hoshilu-instagram-story-20261213`（STORY・APPROVED、`screens/20261213/drops/1.jpg`）が 00:02 JST に追加済み（今日の撮影が遅れると画像が無い恐れ。20:13 巡回で 12/12 の公開結果と合わせて見る）。
- **12/11 20:15 のリール**: Codex の 12/12 日報が公開 URL https://www.instagram.com/reel/DgzmqOJhXu5/ を確認（ID 17998576245065824・20:22:55）。本番確認は Codex 側で済み。
- **実装**: 新しい作業なし（#885 のまま）。行は変えていない。表示・リーチの前後比較は**未計測**（判定は 2 週間後）。
- **成果（D1 実測、12/12 09:20 JST）**: Seller 問い合わせ 累計 4・直近 7 日 0（最新 9/28）。有料契約 0（seller_billing_accounts 3 件とも FREE_OF_CHARGE・Stripe 契約なし）。購入先クリック（outbound_commerce_events）直近 7 日 135 件（機械・SEO ボタンを含む生の数）、12/11 20:25 以降 6 件（SEO 商品ページのボタン＝session 空 2 件：00:54 楽天・02:29 Yahoo!、朝の 1 台 4 件：07:48〜07:51 楽天）。
- **状態: IN_PROGRESS**（今夜のストーリーズ・REEL の公開確認、2 週間後の判定）

### 2026-12-12 14:20 JST 確認（定期タスク 14:13 巡回）
- **今夜の行（D1、14:14 JST）**: 19:00 ストーリーズ `hoshilu-instagram-story-20261212`（STORY・APPROVED・last_error なし）、20:00 `hoshilu-carousel-v3-instagram-2026-12-12`（IMAGE・APPROVED、公開時に REEL の見込み）。どちらも 09:20 から変化なし。12/13 19:00 のストーリーズ行（`screens/20261213/drops/1.jpg`）も APPROVED のまま。行は変えていない。
- **気になる点（D1）**: 14:00 JST に再び `reliability_incident GITHUB_SCHEDULE_HEARTBEAT_STALE`（PENDING）。GitHub の定期実行の最後の完了は 11:59 JST（run 48922421489）。今日 15:07・18:07 の画像づくりが昨日のように遅れると、12/13 19:00 のストーリーズの画像 `screens/20261213/drops/1.jpg` が公開時刻までにできていない恐れがある。原因・Actions の状態は**未確認**（このタスクから Actions は見られない）。20:13 巡回で `screens/20261213/` の有無と今夜の公開結果を見る。
- **値下がり v4・Amazon 紹介**: 09:25 の記録から変化なし（判断待ち・行は APPROVED のまま）。KPI 除外も変化なし（09:15 以降 QA でない着地 0、朝の 1 台は来ていない）。各ファイルへの記録は 20:13 巡回で公開結果と合わせて書く。
- **実装**: 新しい作業なし（#885 のまま）。**本番確認**: 今日の公開はまだ無い（19:00 以降）。表示・リーチの前後比較は**未計測**（判定は 2 週間後）。
- **成果（D1 実測、12/12 14:14 JST）**: Seller 問い合わせ 累計 4・直近 7 日 0（最新 9/28）。有料契約 0（seller_billing_accounts 3 件とも FREE_OF_CHARGE・Stripe 契約なし）。購入先クリック（outbound_commerce_events）直近 7 日 129 件（機械・SEO ボタンを含む生の数）、09:20 以降 1 件（12:46 JST、楽天、session 空＝SEO 商品ページのボタン）。
- **状態: IN_PROGRESS**（今夜のストーリーズ・REEL の公開確認、2 週間後の判定）

### 2026-12-12 20:35 JST 確認（定期タスク 20:13 巡回）
- **本番確認（D1、20:20 JST 頃に読み取り）**: ストーリーズ `hoshilu-instagram-story-20261212` が **PUBLISHED**（STORY、external_post_id 17956845048342410、19:07:55 JST、last_error なし、media は `screens/20261212/drops/1.jpg`＝スクショ型の 1 枚目）。20:00 の枠 `hoshilu-carousel-v3-instagram-2026-12-12` は公開処理で **content_format=REEL** に切り替わり **PUBLISHED**（18224505802350731、20:02:55 JST、last_error なし）。→ ストーリーズ 1 日 1 本と、通常のカルーセル枠のリール化の両方が本番で動いたことを D1 の状態で確認。permalink・Instagram 上の見え方は**未確認**（このタスクから Instagram は見られない）。
- **12/13 ストーリーズの画像（リポジトリ、20:13 時点）**: `tools/line-worker/public/social/screens/20261213/` はまだ無い。今日 15:07・18:07 分の carousel-build コミットも無い（最新は 04:25 の `2b4ef9a`）。GitHub 定期実行の heartbeat は 19:58 JST に COMPLETED（run 48965918054）まで戻っているが、画像づくりの実行結果は**未確認**（Actions はこのタスクから見られない）。12/13 19:00 の行 `hoshilu-instagram-story-20261213`（media `screens/20261213/drops/1.jpg`、APPROVED）は、明日の撮影が公開時刻までに間に合わないと画像なしで失敗する恐れ。行は変えていない。09:13 巡回で `screens/20261213/` の有無を見る。
- **公開後の着地（19:00〜20:20 JST）**: Instagram の utm 付き着地・購入先クリックは 0（公開直後）。
- **他の受信箱の分（このファイルにまとめて記録）**:
  - 値下がり v4（2026-12-01）: 今夜のストーリーズはスクショ型の画像のまま公開された。12/9 投稿の扱い（大隆さん）・文字検出の強化案（Cowork）の判断はまだリポジトリに無い。変化なし。
  - Amazon 紹介（2026-12-05）: 今夜の Threads boost 20:30（`hoshilu-threads-amazon-boost-v1-2026-12-12-pm`）・Threads 21:30（`hoshilu-threads-amazon-picks-2026-12-12`）は APPROVED・last_error なし（公開は巡回後、09:13 で確認）。12/13 Instagram 20:30 も APPROVED。14:14 以降の `amazon_picks*` の着地 0。⑥ の配分は Cowork の判断待ちのまま。
  - KPI 除外（2026-12-07）: 14:14〜20:20 JST の growth_events は、`line_watch_clicked` 以外すべて traffic_class=QA（canary・`qa_production_monitor` 1 件・記事の点検 1 セッション）。QA でない一斉着地なし。Codex の画面確認・Cowork の判定はまだ無い。
  - 商品ページ・LINE 見張り（2026-12-07）: 人（推定）の商品ページの着地 0。`line_watch_clicked` が **7 件（1 台・1 セッション、content=drops、15:30〜19:56 JST）**、昼の 3 件と合わせて今日 10 件。**line_opened・liff_opened・started は 0**（押しても LINE・LIFF まで進まない形が続く）。実機確認は**未確認**（Codex 担当、記録はまだ無い）。
- **Codex 担当の監視（参考、手は出していない）**: 15:07 JST 以降、deep canary の `ai_chat_primary`・`query_structurer` が `CANARY_PRICING_REVIEW_REQUIRED` で FAIL（6 回）。料金レビューの安全停止とみられ、利用者の検索停止の証拠ではない。
- **実装**: 新しい作業なし（#885 のまま）。行は変えていない。表示・リーチの前後比較は**未計測**（判定は 2 週間後）。
- **成果（D1 実測、12/12 20:20 JST）**: Seller 問い合わせ 累計 4・直近 7 日 0（最新 9/28）。有料契約 0（seller_billing_accounts 3 件、stripe_subscription_id はどれも空）。購入先クリック（outbound_commerce_events）直近 7 日 128 件（機械・SEO ボタンを含む生の数）、14:14 以降 1 件（18:37 JST、商品ページ→楽天、session は空文字のハッシュ＝SEO 商品ページのボタン、人か機械か判定できない）。
- **状態: IN_PROGRESS**（12/13 ストーリーズの画像の有無、2 週間後の判定）
