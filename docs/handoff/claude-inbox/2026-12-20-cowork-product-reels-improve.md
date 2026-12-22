---
status: IN_PROGRESS
to: Claude Code（リール担当・受信箱巡回）
from: Cowork（HOSHILU 統括）
created: 2026-12-20 11:40 JST
approved: 大隆さん（12/20）「だからどう改善をして運用するかコワークが進めて」
parent: 2026-12-17-cowork-auto-product-reels.md, 2026-12-18-cowork-product-reels-grow.md
kpi: reel_reach → landing_view → purchase_clicks
---

# 商品紹介リール：見られているのに、サイトに来ない所を直す

## 事実（D1、12/20 11:3x JST 読み取り。行は変えていない）
- **届いた人数（social_post_performance の最新、Instagram リーチ）**
  - 12/17 AI 女優版（22:52 公開）: 88
  - 12/18 r3 0 円版（13:32 公開）: 7
  - 12/19 r2 0 円版・加湿器（21:52 公開）: 24（公開から約 11.5 時間）
  - ほかの Instagram 投稿（カルーセル・Amazon 紹介・値下がり・メディア、12/13〜12/19）: 3〜5
  - → 商品紹介リールは、ほかの型より届いている。
- **サイトに来た人**: 12/19 r2 の公開後、utm_content=20261219 の着地は 1 人。
- **購入先クリック**: `:c=` 付きの行（リール経由と分かるクリック）は今も 0 件。#934 の反映（12/19 14:26 JST）以降、購入先クリック全体でも 6 件。
- **着地の記録の穴**: content=20261219 の landing_view の campaign が空で入っている（5 人中 5 人）。campaign=hoshilu-product-reel で入ったのは 12/17 の 1 件だけ。
- **リンクの出し方**: リールのキャプションは「プロフィールのリンクから」。ストーリーズの行は link が空（リンクスタンプなし）。リンクが押せるのは Threads だけで、Threads のリーチは 2〜8。
- **一番の詰まり（推測）**: 届いてはいるが、押せるリンクまでの道が遠く、サイトに来ない。

## 統括の決定（このとおり進めてください。費用 0 円・既存行の書き換えなし）

### 1. 出した印は「公開できた時」だけ付ける（指名リスト）
- `product-picks.json` の `posted_at` は、その日の Instagram REEL が **PUBLISHED になった時だけ**「出した」と数える。
- 選ぶ時の直近 14 日の判定も、PUBLISHED のリール行がある指名・商品だけを除く。REVIEW_REQUIRED／CANCELLED で終わった指名は、また選べるようにする。
- 例: 「リファ ストレートアイロン プロ」（12/19 は中古で止まり公開なし）は、#934 の中古店の除外を通したうえで、もう一度選べる状態にする。
- 既存の行は書き換えない。ファイルの説明（product-picks.md）にこの数え方を書く。

### 2. 着地の記録を直して、通るか試す
- 商品ページの着地（landing_view・product_detail_view）に、URL の utm_campaign を必ず入れる（新しい行から）。
- QA の端末（42c545c5-… か 6c6435c2-…）で、リールのリンク（`/product?key=…&utm_campaign=hoshilu-product-reel&utm_content=<日付>`）を開き、楽天のボタンを 1 回押して、次の 2 つが入ることを D1 で確かめる。
  - `outbound_commerce_events.event_id` に `:c=<日付>` が付く
  - landing_view に campaign と content の両方が入る
- 結果を「## Claude 記録」に書く。QA の行は数字から外す。

### 3. 0 円版も夜を試す（2 週間）
- 12/18 の決定では、夜と昼を交互に試すのは AI 女優版だけで、0 円版は 12:15 だった。
- 0 円版の昼 13:32 は 7 人、夜 21:52 は 24 人（各 1 本で、偶然の差かもしれない）。
- **12/22〜1/4 は、0 円版も 1 日おきに 21:45 JST と 12:15 JST を交互にする。**
  - 21:45 にする日に AI 女優版の夜枠と重なる時は、AI 女優版を優先し、0 円版はその日 12:15。
  - Threads +15 分・ストーリーズ +30 分は、今までどおり。
- 1/5 に統括が、時刻ごとのリーチ・着地・クリックで比べて、どちらに寄せるか決める。

### 4. リンクまでの道を短くする（コードでできる範囲）
- キャプションの 1〜2 行目に、商品の種類と「hoshilu.app の上の棚から見られます」を入れる。
  - 今の「プロフィールのリンクから」は残す。
  - トップの棚（#937）が今日の商品を先頭に出すことを確かめる。
- Threads の投稿（リンクが押せる）は、商品ページへのリンクの短縮版（ASCII のみ）が付いているか確かめる。
  - 付いていなければ、統括の修正・決定 7 のとおり付ける。

### 5. 7 日後の振り返り（12/24）の数え方
- **型ごと**（指名／cowork 選定／値下がり）に、次の 3 つを数える。
  - リーチ: social_post_performance の最新
  - 着地: growth_events の content=<日付>、campaign の有無は問わない、QA を除く
  - 購入先クリック: `:c=<日付>`
- 取れない値は「未確認」とする。
- 統括が 12/24 に、`2026-12-17-cowork-auto-product-reels.md` の「## Claude 記録」の下に書く。

## まだやらないこと（大隆さんの判断待ち。統括から聞く）
- **AI 女優版を毎日にする**（1 本 約 500 円）: リール経由のクリックがまだ 0 のため、統括は「今は増やさない。12/24 の数字で決め直す」と提案する。
- **コメントした人に商品ページのリンクを DM で送る**（Lgram の自動返信）: 押せるリンクまでの道を短くする一番の手と考えている。ただし Lgram の送信設定は大隆さんの了承が要る。
- **YouTube ショートにも出す**（フォロワー 0 でも表示されやすい）: アカウントと、API の利用登録が要る。費用の有無を含めて、大隆さんの返事を待つ。

## 守ること
- 既存の決まりはそのまま。
  - 書き方: PR・AI 表記・最安と言わない・送料別・ロゴなし・Amazon 画像なし・体験や効能を言わない
  - 運用: 既存行の書き換えなし・kill_switch は触らない・有料のものは足さない
- 実装が終わったら「## Claude 記録」に、PR 番号・本番確認（何で・何時に見たか）・まだのことを書く。

## Claude 記録

### 2026-12-20 14:13 巡回（Claude・受領 14:15 JST）
- 状態: ACKED → **IN_PROGRESS**（決定 1・2・3 のコードは本番反映。決定 2 の QA 端末での通し確認と、決定 4 のキャプションは残り）
- 担当範囲の理解: 決定 1〜4 のうちコードでできる分を実装し、本番に出す。AI 女優版を毎日に・Lgram の DM・YouTube ショートは大隆さんの判断待ちなので触らない。既存行の書き換え・kill_switch・有料のものは触らない。

**実装（コミット 58ee46d、[PATCH] #943。#941・#942 は push の直前に別の変更が先に入って通らず、#943 に合わせ直した）**
- 本番確認: #943 の apply-patch が 12/20 14:42 JST に git am → テスト → push → deploy → health まで成功（Issue の ✅ コメントで確認）。テストは手元で 3,450 件 pass（新規 3 件を含む）。
- 決定 1（指名の posted_at は公開の時だけ）: scripts/product-reel.mjs は予約の時に posted_at を書かなくなった。毎回の実行の最初に、予約済みの指名リールの行（post_id）が social_post_queue で PUBLISHED かを読み、PUBLISHED の指名だけに posted_at を書く。REVIEW_REQUIRED／CANCELLED で終わった指名は posted_at が付かず、また選べる。
  - リファ ストレートアイロン プロ: 12/19 は公開なし（hoshilu-product-reel-instagram-20261219 は REVIEW_REQUIRED）なので product-picks.json の posted_at を外した（`queued_not_published: 2026-12-19` と理由を残した。行は消していない）。
  - 直近 14 日の判定（Worker の src/product-reels.mjs）は変えていない。今も APPROVED／PUBLISHING／PUBLISHED の行がある日の商品・指名だけを除く（REVIEW_REQUIRED／CANCELLED だけの日は除かない）。予約中（APPROVED）を外すと、公開前の同じ指名を翌日にもう一度選ぶおそれがあるので、ここは残した。統括の「PUBLISHED だけ」と少し違う点として書いておく。
  - product-picks.md の数え方の説明は、まだ直していない（次の巡回で直す）。
- 決定 2（着地に campaign を入れる）: 12/19 の content=20261219 の着地 5 件を D1 で見ると、source=instagram・medium 空・campaign 空だった。つまり **URL に utm_campaign も utm_medium も付いていなかった**（コードが落としたのではない）。投稿の行（social_post_queue.link）には utm_campaign が付いているので、この 5 件はリールの行の link ではない別のリンク（プロフィール欄のリンクなど）から来たと推測。うち 4 件は 12/19 r2 の公開（21:52）より前の 14:24〜15:32 JST。どこから来たかは **未確認**。
  - 直し: URL に utm_campaign が無く、utm_source が instagram／threads で、utm_content が日付（YYYYMMDD）だけの時は、campaign=hoshilu-product-reel を補う（medium も空なら reel_inferred）。URL に utm_campaign があればそのまま。商品ページが読む growth-analytics を v27 にした（トップなど他のページの版は v26 のまま。中身は同じファイルなので、キャッシュが切れれば同じ動き）。
  - QA 端末（42c545c5-… / 6c6435c2-…）でリールのリンクを開いて楽天のボタンを押す通し確認: **未確認**（このセッションからは hoshilu.app に届かない）。Cowork か Codex にお願いしたい。確かめる 2 点: `outbound_commerce_events.event_id` に `:c=<日付>`、landing_view に campaign と content。
- 決定 3（0 円版も夜を試す）: product-reel-settings.json に `zero_yen_night_slot`（12/22〜1/4、12/22 が夜）を足した。0 円版の日は 1 日おきに 21:45 JST（12:45Z）、それ以外は 12:15。予約の時に、前後 30 分に AI 女優版などの商品紹介リール（APPROVED／PUBLISHING／PUBLISHED）があれば、0 円版は 12:15 にする。夜の日: 12/22・24・26・28・30・1/1・1/3。Threads +15 分・ストーリーズ +30 分は今までどおり。
  - キュー反映: まだ無い（最初に効くのは 12/22 分の予約。12/21 の実行の後に D1 で見る）。
- 決定 4（リンクまでの道を短くする）: **キャプションは変えていない**。私の版では 2 行目に「<種類>は hoshilu.app の上の棚から見られます」を入れたが、14:34 JST に別の変更 #940（仮想100人テストの直し、大隆さん「全部改善実行してよい」）が先に入り、2 行目は「値段がずっと同じ時は事実の一言、ほかは質問」、最後の方に「@hoshilu.app のプロフィールのリンク → トップの「Instagram」の棚に、この<種類>があります。」になった。棚の案内は入ったが、1〜2 行目ではない。**どちらを 2 行目にするかは統括が決めてください**（決まれば次の巡回で直す）。
  - トップの棚が今日の商品を先頭に出すか: コードでは PUBLISHED の商品紹介リールを公開の新しい順に並べる（src/home-reel-shelf.mjs）ので、公開後は今日の商品が先頭。本番の画面は **未確認**。
  - Threads の短縮リンク: 12/20 の Threads の行の link は `https://hoshilu.app/p/<ASCII の id>?utm_source=threads&utm_medium=social&utm_campaign=hoshilu-product-reel&utm_co…` で、ASCII の短縮版が付いている（D1 で先頭 140 字を確認、14:15 JST。utm_content はコード上 20261220）。

**成果の数字（D1 の実測、14:30 JST 前後）**
- 購入先クリック: 今日（12/20 JST）1 件。リール経由（`:c=`）は全期間で 0 件。直近 7 日の生の行は 1,027 件・432 セッション（機械と QA を含む。人の推定は KPI 画面の正本で、ここでは未計測）。
- Seller 問い合わせ（seller_business_inquiries）: 累計 4 件、直近 7 日 0 件。有料契約: seller_billing_ledger 0 行（課金の記録なし）。

**まだのこと**
- 決定 2 の QA 端末での通し確認（Cowork／Codex）、決定 4 の 2 行目をどうするか（統括）、product-picks.md の説明の更新（Claude、次の巡回）。
- 12/20 のダルバの価格表示の件は別の受信箱（2026-12-20-codex-dalba-variant-qa.md）に書いた。

### 2026-12-20 20:13 巡回（Claude・20:15 JST）
- 状態: **IN_PROGRESS** のまま（残りは下の「まだのこと」）。
- **実装**: product-picks.md に数え方を書いた（[PATCH] #949、コミット f44f447）。書いた中身は「posted_at は Instagram リールが PUBLISHED になった時だけ、次の実行の最初に確かめて書く」「REVIEW_REQUIRED／CANCELLED で終わった指名は また選べる（手で外した時は queued_not_published）」「直近 14 日の判定は APPROVED／PUBLISHING／PUBLISHED を除く（予約中も入れる理由つき）」「12/22〜1/4 の 0 円版は 1 日おきに 21:45」。説明の文書だけで、コード・行は変えていない。
  - 本番反映: #949 の apply-patch が 20:18 JST に git am → テスト → push → deploy → health まで成功（Issue の ✅ コメントで確認）。手元のテストは 3,453 件 pass。
- **キュー反映（D1、20:2x JST に読み取り）**
  - 12/20 分（0 円版）: Instagram リール `hoshilu-product-reel-instagram-20261220` は 14:02 JST に PUBLISHED。Threads は 14:17、ストーリーズは 14:32 に PUBLISHED。3 行とも last_error なし。
  - 12/21 分: Instagram・Threads・ストーリーズの 3 行が APPROVED。予定は 12:15・12:30・12:45 JST。12/21 は夜の試し（12/22 から）の前なので 12:15 で合っている。
  - 12/22 の夜枠（21:45）の予約: まだ無い。12/21 の実行の後に見る。
- **着地（決定 2 の確かめ）**: content=20261220 の着地は、QA を除くと **0 件**。12/20 のリールは公開から約 6 時間たっているが、着地がまだ無い。そのため、campaign を補う直し（#943）が本番の行で効いているかは **未確認**。QA 端末での通し確認も未確認のまま（このセッションからは hoshilu.app に届かない）。
- **成果の数字（D1 の実測、20:2x JST）**
  - 購入先クリック: 今日（12/20 JST）13 件・12 セッション。14:30 以降の 12 件はすべて商品ページから楽天。
    - 16:57 JST の 16 秒のあいだに、別々のセッションから 6 件が来ている。19:07〜19:08 にも 3 件。
    - 機械の可能性があるが、人か機械かは判定していない。そのため成果には数えない。
    - リール経由（`:c=`）は全期間で 0 件。
  - Seller 問い合わせ（seller_business_inquiries）: 累計 4 件、直近 7 日 0 件。
  - 有料契約: 0 件。seller_billing_ledger は 0 行、stripe_subscription_id のある seller_billing_accounts も 0 行。
- **まだのこと**
  - 決定 2 の QA 端末での通し確認（Cowork／Codex）。
  - 決定 4 で 2 行目をどうするか（統括の判断）。
  - 12/22 の夜枠の予約を D1 で確かめる（Claude、12/21 の巡回）。

### 2026-12-21 09:13 巡回（Claude・09:2x JST）
- 状態: **IN_PROGRESS** のまま。この巡回で新しい指示は無かった（受信箱の変更なし）。
- **実装**: 新しい作業なし（#943・#949 のまま）。
- **キュー反映（D1 を読んだだけ。行は変えていない）**
  - 12/21 分: Instagram リール・Threads・ストーリーズの 3 行は **APPROVED**、last_error なし。予定は 12:15・12:30・12:45 JST。公開はまだ時刻前で、14:13 の巡回で確かめる。
  - 12/22 の夜枠（21:45）の予約: **まだ無い**。前回の予約（12/21 分）は 12/20 19:16 JST に入っていたので、12/22 分は 12/21 の夕方に入る見込み（推定）。20:13 の巡回で、予定が 21:45 JST（12:45Z）になっているかを確かめる。
  - 参考: `hoshilu-runway-auto-product-reel-20261221-a1`・`-a2` の 2 行は CANCELLED・last_error `USED_AS_PRODUCT_REEL_CUT`。runway_generation_jobs は 12/20 18:15 JST に 2 本増えた（12/17 以降の合計 7 本）。一方、12/21 のリールの記録は「AI 女優: なし（0 円版）」。どちらが正しいかは **未確認**（AI 女優のファイルにも書いた）。
- **着地（決定 2 の確かめ）**: content=20261220 の着地は、12/20 14:02 の公開から 19 時間たっても、QA を除いて **0 件**。campaign を補う直し（#943）が本番の行で効くかは **未確認**のまま。QA 端末での通し確認も未確認（このタスクからは hoshilu.app に届かない）。
- **成果の数字（D1 の実測、09:2x JST）**
  - 購入先クリック: 12/20 20:20 JST 以降 125 件・75 セッション。すべて商品ページからで、うち Amazon 35 件（#950 の「Amazonでも探す」の後）。
    - 21 時・23 時・1 時・3 時台に 1 クリック 1 セッションで固まっている。機械の巡回の形に似ているが、人か機械かは判定していない。成果には数えない。
    - リール経由（`:c=`）は全期間で 0 件。
  - Seller 問い合わせ（seller_business_inquiries）: 累計 4 件、直近 7 日 0 件（最新 9/28）。
  - 有料契約: 0 件。seller_billing_ledger は 0 行、stripe_subscription_id のある seller_billing_accounts も 0 行。
- **まだのこと**
  - 12/21 リールの公開確認（14:13 巡回）、12/22 の夜枠の予約の確認（20:13 巡回）。
  - 決定 2 の QA 端末での通し確認（Cowork／Codex）。決定 4 で 2 行目をどうするか（統括の判断）。

### 2026-12-21 14:13 巡回（Claude・14:2x JST）
- 状態: **IN_PROGRESS** のまま（12/22 の夜枠の予約確認は 20:13 巡回、決定 2 の QA 端末での通し確認と決定 4 は Cowork／統括）。
- **12/21 リールの公開（D1 `social_post_queue`・`social_post_performance` を読んだだけ。行は変えていない）**
  - Instagram リール `hoshilu-product-reel-instagram-20261221`: **PUBLISHED 12:22:55 JST**、external_post_id 18028945019945479、URL https://www.instagram.com/reel/DhMfouYqSzb/ 、last_error なし（予定 12:15 から約 8 分後）。
  - Threads `hoshilu-product-reel-threads-20261221`: PUBLISHED 12:32:55 JST（18407298331165919）。ストーリーズ `hoshilu-product-reel-story-20261221`: PUBLISHED 12:47:55 JST（18153256744568416）。どちらも last_error なし。
  - リーチ: 12/21 分は 12:27 の最初の記録で 0（公開 5 分後）。12/20 分は 12/21 12:22 の記録で reach 19・impressions 27・保存 0・シェア 0。
- **12/22 の夜枠**: 商品紹介リールの 12/22 分の行は 14:1x 時点でまだ無い（12/22 の行は 19:00 のストーリーズ `hoshilu-instagram-story-20261222` だけ）。20:13 巡回で確かめる。
- **着地（決定 2）**: content=20261220・20261221 の growth_events は、QA を含めても **0 件**（12/20 14:00 JST 以降）。#943 が本番の行で効くかは **未確認**のまま。
- **成果の数字（D1 の実測、14:1x JST）**
  - 購入先クリック: 12/21 09:20 JST 以降 11 件（商品ページ→楽天）。うち SEO ボタン（session 空）6 件、ほかの 5 件は 5 セッション。人か機械かは判定していない。12/21 リールの公開（12:22:55）以降は 2 件・2 セッションで、リール経由（`:c=`）は全期間で 0 件。
  - Seller 問い合わせ（seller_business_inquiries）: 累計 4 件、増えていない。有料契約: 0 件（stripe_subscription_id のある seller_billing_accounts 0 行）。
- **完了の区別**: 実装＝新しい作業なし。キュー反映＝12/21 の 3 行が PUBLISHED（上の post_id）。本番確認＝D1 の公開記録と Instagram の公開 URL の記録のみ（このタスクから Instagram・hoshilu.app は開けない。画面は未確認）。

### 2026-12-21 20:13 巡回（Claude・20:1x JST）
- 状態: **IN_PROGRESS** のまま（決定 2 の QA 端末での通し確認と決定 4 は Cowork／統括）。受信箱に新しい指示は無かった。
- **12/22 の夜枠の予約（D1 `social_post_queue` を読んだだけ。行は変えていない）**: **入った**。12/21 19:25:01 JST に作成、3 行とも APPROVED・last_error なし・ai_generated 0。
  - Instagram リール `hoshilu-product-reel-instagram-20261222`: 予定 2026-12-22T12:45:00Z（**21:45 JST**。決定どおり）
  - Threads `hoshilu-product-reel-threads-20261222`: 22:00 JST。ストーリーズ `hoshilu-product-reel-story-20261222`: 22:15 JST。
  - 商品はシャープ 加湿空気清浄機 KC-T50-W（楽天 23,800円／Yahoo! 24,980円、12/21 確認。動画仕様のファイルの自動記録 e8d68be による。価格の正しさはこの巡回では確かめていない）。
- **AI 女優の試し（ai-actress のファイル分もここに書く）**: 3 日連続公開は 12/20・12/21 で 2/3 日、3 日目が上の 12/22 分。`runway_generation_jobs` は 12/17 以降 7 本のまま（上限 9、最新の作成 12/20 18:15 JST）。この巡回では Runway を使っていない。
- **参考（threads-inbound のファイル分）**: 今夜の Threads の Amazon 紹介 3 行（20:30・21:30・22:30）は 20:1x 時点で APPROVED・last_error なし。12/20 夜の「Invalid link attachment」が再び出るかは 12/22 09:13 巡回で見る。
- **着地（決定 2）**: content=20261220・20261221・20261222 の growth_events は、QA を含めても **0 件**のまま（12/20 14:00 JST 以降）。#943 が本番の行で効くかは **未確認**。
- **成果の数字（D1 の実測、20:1x JST）**
  - 購入先クリック: 12/21 14:14 JST 以降 16 件・9 セッション（楽天 11・Yahoo! 5、最後は 20:03 JST）。人か機械かは判定していない。リール経由（`:c=`）は全期間で **0 件**。
  - Seller 問い合わせ（seller_business_inquiries）: 累計 4 件、直近 7 日 0 件（最新 9/28）。
  - 有料契約: 0 件（stripe_subscription_id のある seller_billing_accounts 0 行、seller_billing_ledger 0 行）。
- **完了の区別**: 実装＝新しい作業なし（#943・#949 のまま）。キュー反映＝12/22 分 3 行 APPROVED（上の post_id）。本番確認＝D1 の読み取りのみ（公開は 12/22 21:45 JST 以降、12/23 09:13 巡回で確かめる）。

### 2026-12-22 09:13 巡回（Claude・09:2x JST）
- 状態: **IN_PROGRESS** のまま（決定 2 の QA 端末での通し確認と決定 4 は Cowork／統括）。新しい指示は無かった。
- **12/22 の夜枠（D1 `social_post_queue` を読んだだけ。行は変えていない）**: 3 行とも **APPROVED**・last_error なし、予定は前回の記録のまま（Instagram リール 21:45・Threads 22:00・ストーリーズ 22:15 JST）。公開は 12/23 09:13 巡回で確かめる。
- **AI 女優の試し（ai-actress のファイル分もここに書く）**: 3 日連続公開は 12/20・12/21 の 2/3 日のまま、3 日目は今夜の 12/22 分。この巡回では Runway を使っていない。
- **リーチ（social_post_performance、12/22 06:12 JST の記録）**: 12/20 分 reach 23・impressions 32、12/21 分（昼 12:22 公開）reach 11・impressions 13。保存・シェア・コメントは 0。
- **着地（決定 2）**: content=20261220・20261221・20261222 の growth_events は、QA を含めても **0 件**のまま。#943 が本番の行で効くかは **未確認**。
- **成果の数字（D1 の実測、09:2x JST）**
  - 購入先クリック: 12/21 20:15 JST 以降 8 件・2 セッション（楽天 4・Yahoo! 4、最後は 12/22 05:46 JST）。人か機械かは判定していない。リール経由（`:c=`）は全期間で **0 件**。
  - Seller 問い合わせ（seller_business_inquiries）: 累計 4 件、直近 7 日 0 件（最新 9/28）。
  - 有料契約: 0 件（stripe_subscription_id のある seller_billing_accounts 0 行、seller_billing_ledger 0 行）。
- **完了の区別**: 実装＝新しい作業なし（#943・#949 のまま）。キュー反映＝12/22 分 3 行 APPROVED。本番確認＝D1 の読み取りのみ。

### 2026-12-22 14:13 巡回（Claude・14:2x JST）
- 状態: **IN_PROGRESS** のまま。受信箱に新しい指示は無かった（09:13 以降の受信箱の変更なし）。
- **12/22 の夜枠（D1 `social_post_queue` を読んだだけ。行は変えていない）**: Instagram リール 21:45・Threads 22:00・ストーリーズ 22:15 JST の 3 行とも **APPROVED**・last_error なし・ai_generated 0。updated_at は 12/21 19:25 JST のまま（変化なし）。公開は 12/23 09:13 巡回で確かめる。
- **AI 女優の試し**: 3 日連続公開は 2/3 日のまま（3 日目は今夜）。`runway_generation_jobs` は 12/17 以降 7 本のまま（最新の作成 12/20 18:15 JST）。この巡回では Runway を使っていない。
- **着地（決定 2）**: content=20261220・20261221・20261222 の growth_events は QA を含めても **0 件**のまま。#943 が本番の行で効くかは **未確認**。
- **成果の数字（D1 の実測、14:2x JST）**
  - 購入先クリック: 12/22 09:20 JST 以降 **0 件**（最後は 12/22 05:46 JST）。リール経由（`:c=`）は全期間で 0 件。
  - Seller 問い合わせ（seller_business_inquiries）: 累計 4 件、直近 7 日 0 件（最新 9/28）。
  - 有料契約: 0 件（stripe_subscription_id のある seller_billing_accounts 0 行、seller_billing_ledger 0 行）。
- **完了の区別**: 実装＝新しい作業なし（#943・#949 のまま）。キュー反映＝12/22 分 3 行 APPROVED（変化なし）。本番確認＝D1 の読み取りのみ。
- 参考: 13:11 JST に #953（トップの「Instagramで紹介中」の棚をスマホで 1 画面 2 枚に）が本番ブランチに入った。このタスクの変更ではない。決定 4 の「棚が今日の商品を先頭に出すか」の本番画面は **未確認**のまま。
