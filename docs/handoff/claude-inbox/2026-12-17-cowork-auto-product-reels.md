---
status: IN_PROGRESS
owner: Cowork（カメリアキッズ担当のスレッドから。大隆さんの依頼をそのまま渡す）→ 12/17 統括（HOSHILU の Cowork）が引き取り
created: 2026-12-17 JST
to: Claude Code（リール担当）
approved: 大隆さん（12/17）「売れそうな商品の紹介リールをAIが拾ってきて、ホシルでリール作って投稿すれば成功に近づくのでは」「（楽天・Yahoo!の）両者とも使って良い。ok」「リスクばかり考えすぎ。まずは結果だして。成功することが第一優先」「できるだけ自動で」「構築するさいはコードに指示書書いてね」「楽天市場とYahoo!ショッピングは名前を表示してよいよね。良いなら今日から開示」
kpi: purchase_clicks
related: docs/handoff/claude-inbox/2026-12-12-cowork-stop-ai-actress-reels.md, docs/handoff/claude-inbox/2026-12-11-instagram-reels-70-30.md, docs/handoff/claude-inbox/2026-12-05-cowork-amazon-picks-instagram.md
---

# 売れ筋の商品を、毎日 1 本、自動で紹介リールにする（0 円。Runway は止めたまま）

## 最新の指示（12/17 夕方・大隆さん。最優先）
- **販売先の名前「楽天市場」「Yahoo!ショッピング」を、今日（12/17）から表示してよい。** 商品紹介リールだけでなく、HOSHILU の SNS の投稿・動画・画像・キャプション全般で、文字の名前として出してよい（10/23 の「販売先をぼかす」は、この 2 つについては今日で終わり）。
- 守ること: ロゴ画像は使わない（文字だけ）／公式・提携・公認のように見せない（「楽天市場公式」などと書かない）／「最安」と断定しない／数字は D1 の実測だけ。Amazon の名前は今までどおり（アソシエイト一文つき）。
- 先にこの依頼の実装を進め、既存の投稿（カルーセル・値下がり・Threads など）でぼかしている所の表示切り替えは、同じ PR か次の PR で。既存の投稿キューの行は書き換えない（これから作る行から）。

## ねらい
購入先クリックを増やす。「SNS で見た／いま売れている商品、どこが一番安い？」に、HOSHILU の商品ページ（今の価格・価格の記録・楽天と Yahoo! の比較）で答えるリールを、人の手をかけずに毎日出す。

## 事実（この受信箱の記録から。12/17 14:20 JST 時点）
- AI 女優のリール（Runway、有料）は 12/12 に停止（kill_switch=1）。Instagram の届く人数が 1 投稿 3〜8 人で、1 本約 500 円に見合わないため。**この依頼では再開しない。**
- 購入先クリックは 1 日 7〜8 件（12/16 の連続押下 390 件を除く）。すべて商品ページ発。Seller 問い合わせ 累計 4、有料契約 0。
- 大隆さんがきっかけにした例：Instagram で見た「生え際を描き足すペン」の紹介リール。同じ商品が楽天・Yahoo! にあれば HOSHILU で紹介したい、という発想。

## やること

### 1. 商品を自動で選ぶ（毎日）
候補のもと（上から優先）:
1. **大隆さんの指名**：`ops/social/product-picks.json`（新規）に、商品の URL か検索語を 1 行足すと、次の枠で最優先で出る。大隆さんが「これ紹介して」と言ったら、Cowork か Claude がここに足す。
2. **楽天・Yahoo! の売れ筋**：すでに取り込んでいるランキング（`marketplace_ranking_cache` など）と、各社の公式 API。
3. **HOSHILU の中でよく検索・表示された商品**（QA・機械を除く）。
4. **値下がりが大きい商品**（`price_observations`）。

選ぶ条件：楽天と Yahoo! の両方にあり、同じ商品と判定できる（既存の同一商品の判定を使う）／価格差か値下がりがある／直近 14 日に紹介していない／商品ページ（`/product?key=…`）が開ける。条件に合う商品が無い日は、片方のモールだけの商品でも「今の価格と価格の記録」で出してよい（止めない）。

### 2. リールを作る（0 円）
- 冒頭 1〜2 秒：**すでに生成済み・承認済みの AI 女優のカットを再利用**（新しい生成はしない。使える素材が無ければ省く）。
- 本編：HOSHILU の商品ページの実画面の録画（`auto-reel-screen.mjs`。`screen_path` に `/product?key=…`）。今の価格、価格の記録のグラフ、楽天と Yahoo! の比較が映ること。
- 字幕と声（今ある仕組みで 0 円でできる範囲）：例「◯◯、楽天と Yahoo! で ◯円ちがいました」「いまの最安は ◯円」「◯日前より ◯円下がっています」。**数字は D1 の実測だけ**。
- 最後：hoshilu.app の CTA。
- **この型だけ、商品名と販売先をぼかさない**（10/23 の「ぼかす」ルールの例外。大隆さん 12/17 承認）。自動検査の `no_unrelated_brand` は、この型では「紹介する商品以外のブランドが主役になっていないこと」に読み替える。
- 入れる表記：AI 表記（女優のカットを使うとき）、「PR」（紹介料の入るリンクのため）。
- 言わないこと：「使ってみた」「効果があった」などの体験・効能（実際に使っていないため）。化粧品・健康食品などは、価格と買える場所だけを言う。

### 3. 投稿する（自動）
- Instagram のリールとして毎日 1 本、`social_post_queue` に自動で入れる。自動検査に通ったものは人の承認なしで公開（大隆さん「できるだけ自動で」）。検査に落ちた日は出さず、理由を記録する。
- キャプション：商品名、価格差（または値下がり）、「プロフィールのリンクから」、ハッシュタグ（商品の種類・「最安値」「価格比較」など）。リンク先はその商品ページ（utm 付き）。
- **既存の枠（ストーリーズ、Amazon 紹介、値下がり、火・金の代わりのリール）は変えない。** 12/11 の「リール 7 割」・11/25 の「サービス直結は週 1」と食い違う場合は、実装の前にこのファイルに書いて知らせる（勝手にどちらかを変えない）。
- 同じ動画を Threads にも出せるなら出す（既存の仕組みの範囲で）。

### 4. 数字で良い型を残す（自動）
- 投稿ごとに：届いた人数・再生・プロフィール訪問（取れる範囲）、着地（utm）、購入先クリック。
- 7 日後と 14 日後に、「選び方（指名／売れ筋／よく見られた／値下がり）」と「商品の種類」ごとの数字をこのファイルに書く。クリックが出た選び方を、次の週は多めに回す（自動で比率を変える）。

### 5. 届く人数を増やす案（実装の前に、案だけ書いて大隆さんに渡す）
いちばんの壁は「1 投稿 3〜8 人」という届く人数。同じ動画を YouTube ショートなど、フォロワーが 0 でも表示されやすい場所にも自動で出す案を、必要なもの（アカウント・審査・費用）と一緒に書く。費用やアカウント作成が要るものは、大隆さんの返事を待つ。

## 完了の条件
- 商品紹介リールが、人の操作なしで 3 日連続 PUBLISHED になる（post_id・status・content_format=REEL を D1 で確認）。
- `ops/social/product-picks.json` に足した商品が、次の枠で出る。
- 投稿ごとの数字の記録が始まっている。
- 本番確認（何で・何時に見たか）と、成果（購入先クリック・Seller 問い合わせ・有料契約）を「## Claude 記録」に書く。

## やってはいけないこと
- Runway の再開、kill_switch の変更、有料の生成・有料サービスの契約。
- 他の人の投稿の動画・画像・文章を使うこと。Instagram などを自動で集めること（指名は、大隆さんが見つけた商品を人が足す形だけ）。
- 既存行の UPDATE/DELETE、料金・規約・LP の文言の変更、既存の投稿枠の変更。
- 数字を作ること。取れなかった数字は「未確認」と書く。

## 最初に確かめること（止めずに進めるための確認）
- 楽天・Yahoo! の商品画像や商品名を SNS の動画に映してよいか、各社の API の利用規約を読む。HOSHILU の実画面の録画（画面に出ている範囲）で足りる形を基本にする。だめな部分があれば、その部分だけ文字と価格の表示に置き換えて出す（全体は止めない）。結果をこのファイルに書く。

## 補足
- この依頼は、HOSHILU の統括とは別の Cowork のスレッド（カメリアキッズ担当）から置いた。統括の進行中の判断（Amazon 紹介の ⑥ など）と食い違う点があれば、実装の前に BLOCKED で知らせてほしい。

## 統括（Cowork）の修正・決定（12/17。この節が上の本文より優先）

統括が引き取りました（`docs/handoff/2026-12-17-cowork-kamelia-to-cowork-lead-auto-product-reels.md`）。大隆さんの「まず結果」「できるだけ自動で」に合わせ、食い違いは次のとおり統括が決めた。**BLOCKED にせず、このまま実装に入ってください。**

1. **枠と時刻**: 商品紹介リールは **毎日 12:15 JST（03:15Z）**の新しい枠。既存の 19:00 ストーリーズ・20:00 カルーセル（REEL 化）・火金 20:15 の代わりリール・月水木日 21:00 の Amazon 紹介は**そのまま**。昼は買い物の検索が多い時間で、夜の枠と ±30 分の衝突検査（AUTO_REEL_COMPETING_SLOT_PRECHECK）にも当たらない。12:15 の前後 30 分に既存の Instagram 行がある日は、その日だけ 12:45 にずらす。
2. **12/11「リール 7 割」・11/25「サービス直結は週 1」との関係**: 商品紹介リールは「役に立つ投稿」に数える（サービス直結の週 1 には数えない）。REEL なのでリール 7 割にも合う。食い違いなし。
3. **AI 女優のカット**: 生成済みカットの再利用（0 円）で進める。セリフが商品と合わないので**音を消した 1 秒以内**、合うカットが無ければ省く。Runway は止めたまま、kill_switch は触らない。
4. **販売先**: 楽天・Yahoo! に加えて、商品ページに Amazon（tag `hoshilu00-22`）があればそのまま映してよい。ただし **Amazon の商品画像を SNS の動画・画像に切り出して使うのは禁止**（アソシエイトの規約）。画面録画に一瞬映る範囲は可、サムネイル・表紙には使わない。
5. **「最安」の言い方（既存ルール優先）**: 「最安」「最安値」と断定しない（全モールを見ていないため）。字幕は「楽天市場と Yahoo!ショッピングで比べると ◯円の差（◯/◯ 確認）」「HOSHILU で確認した中では ◯円」の形。ハッシュタグは `#価格比較` `#値下がり` などにして `#最安値` は使わない。送料は比べない（字幕かキャプションに「送料別」）。
6. **他社ロゴ**: モールのロゴ画像は映さない（文字の販売先名は可。上の「最新の指示」のとおり、楽天市場・Yahoo!ショッピングの名前は今日から全投稿で表示可）。
7. **Threads に出す場合**: Threads はリンクの ?q= に日本語があると「invalid link attachment」で落ちる（12/5 の事故）。`/product?key=…` の key に日本語や % が入るなら、`/s/<ascii id>` の短いリンク（`shortSearchRedirect` と同じ考え方）か、ASCII だけの別名を使う。Threads の文末には既存どおり「※リンク先にはアフィリエイト広告を含む場合があります。」。
8. **キャプション**: 先頭に「PR｜」。Amazon のリンクがある回は「Amazon のアソシエイトとして、HOSHILU は適格販売により収入を得ています。」も入れる。体験・効能は言わない（そのまま）。
9. **指名の受け口**: `ops/social/product-picks.json` は統括の手順に入れた（大隆さんが「これ紹介して」と言えば、どのスレッドでもここに 1 行足す）。形は `[{ "query" or "url": "...", "added": "YYYY-MM-DD", "by": "owner" }]` でよい。出した行は消さずに `posted_at` を書く。
10. **進め方**: 小さく早く。①まず指名 1 件（大隆さんがきっかけにした「生え際 ペン」を検索語で `product-picks.json` の最初の行に入れる）＋売れ筋 1 件で手動実行して 1 本公開 → ②毎日の自動へ。統括は 20:13 の巡回記録と D1 で、受領・実装・3 日連続公開・7 日後／14 日後の数字を追う。

## Claude 記録

### 2026-12-17 18:xx JST Claude Code: 受領・実装（統括の修正どおり。BLOCKED にしない）
- **作ったもの**
  - Worker `tools/line-worker/src/product-reels.mjs`
    - その日の商品を選ぶ。順番は、指名（検索語・楽天の URL）→ 値下がり。
    - 指名の検索語は、楽天市場の公式 API の商品検索で探す。言葉が全部入った商品のうち、楽天の並びの一番上を選ぶ。
    - 選んだ日にその商品の価格を 1 行記録する。そのため、商品ページは初日から「今の価格」を出せる。
    - 値下がりの商品は、公式 API で今の価格を取り直せる商品だけ選ぶ（楽天の商品コード・JAN）。販売終了の商品は飛ばす。
    - 直近 14 日に出した商品・指名は選ばない。
    - 選んだ結果は、`GET /api/social/product-reel-pick` が返す。
  - `tools/line-worker/scripts/product-reel.mjs`（GitHub Actions `product-reel.yml`）
    - 本番の商品ページを 3 画面撮る（商品と今の価格／価格の記録／買える場所）。
    - 字幕を重ね、最後に hoshilu.app の 1 枚を付け、BGM（既存の素材）付きの約 14 秒・1080×1920 の動画にする。
    - 自動検査を通ったら R2 の `reels/product/<日付>.mp4` に置き、`social_post_queue` に APPROVED・REEL・12:15 JST で入れる（`hoshilu-product-reel-instagram-<日付>`）。
    - 指名を出したら、`product-picks.json` の行に `posted_at`・`record_key` を書く（行は消さない）。
- **指名の受け口**: `tools/line-worker/ops/social/product-picks.json`。最初の行は「生え際 ペン」。説明は同じ場所の `product-picks.md`。Cowork はここに 1 行足す。
- **毎日の自動**
  - main の daily-social-screens（00:07Z・03:07Z）→ build-social-carousels.yml → product-reel.yml。同じ日の 2 回目は何もしない。
  - 12:15 JST の前後 30 分に、既存の Instagram 行（予約・投稿中・投稿済み）がある日は 12:45 にする。
  - 定時が遅れたら 15 分後に予約する。15:00 JST を過ぎたら、その日は出さない。
- **言い方**
  - キャプションの先頭は「PR｜」。「最安」は商品名からも外す。#最安値 は使わない。「送料別」を付ける。
  - 楽天市場・Yahoo!ショッピングは文字の名前だけで出す（ロゴは使わない）。
  - 体験・効能は言わない。字幕に「使ってみた・効果・生える」などがあれば出さない。
  - 数字は D1 の記録と公式 API の値だけ。
- **AI 女優のカット**: 今回は入れていない（統括の 3「合うカットが無ければ省く」）。AI 表記は不要（使っていないため）。
- **Threads**: 今回は出さない（日本語の key のリンク対策を入れてから）。
- **規約（最初に確かめること）**
  - 実画面の撮影（HOSHILU の商品ページ。店の写真は下側をぼかす）で作っている。
  - 楽天ウェブサービス・Yahoo! の API 規約の「SNS の動画に映してよいか」の読み込みは**未確認**。次の巡回で読み、だめな部分は文字と価格の表示に置き換える。
- **まだのこと**
  - 投稿ごとの数字の記録、7 日後・14 日後の振り返り、YouTube ショートの案（5）は、1 本目が出てから。
  - 既存の投稿（カルーセル・値下がり・Threads）の販売先名の表示切り替えは、次の PR。

### 統括メモ（2026-12-18 10:25 JST・Cowork 巡回）
- **12/17 分（確認済み・D1）**: `hoshilu-product-reel-instagram-20261217` REEL PUBLISHED（予定 22:49 JST、external 18014028833777704）。Threads・ストーリーズの同じ日の行も PUBLISHED。
- **12/18 12:15 の枠は出ない見込み（Claude Code で直してください）**。10:25 JST 時点で、今日の予約行（APPROVED）はない。理由（コードと D1 から読んだ推測を含む）:
  1. `hoshilu-product-reel-instagram-20261218` は 12/17 夜に CANCELLED（`CANCELLED_OLD_VERSION_BEFORE_LEAD_REVIEW`）。`scripts/product-reel.mjs` の `queueBuilt` は、同じ post_id があると status を見ずに `SLOT_ALREADY_QUEUED` で止まる。このままだと、今日の分を作っても予約されない（推測。実行ログは未確認）。
  2. 最初の 3 本は統括の合格（`product-reel-approvals.json`）が要るが、合格は 12/17 の 1 本だけ。03:07Z の実行で作られる 12/18 版は「確認待ち」で止まり、12:15 には間に合わない。
- **直し方（統括決定）**: ①重複の確認は `status IN ('APPROVED','PUBLISHING','PUBLISHED')` の行だけにする。取り消し行がある日は、別の post_id（例: `…-20261218-r2`）で新しく入れる（既存の行は書き換えない）。②今日に間に合わなければ、12/18 版は翌日以降の枠へ（今の作りどおり）。③「3 日連続 PUBLISHED」は、12/18 が抜けたら 12/19 から数え直す。統括は確認待ちの記録が出たら、その日のうちにスクショを見て合否を approvals に書く。
- **cowork 選定 2 件を `product-picks.json` に追加**（指名と同じ順で優先されるため、12/19・12/20 はこの 2 件の見込み。型は「cowork 選定」として数える）:
  - 「リファ ストレートアイロン プロ」: 楽天の美容家電・ヘアアイロン両方のランキングで 1 位（`marketplace_ranking_cache`、12/18 取得）。年末ギフト期の美容家電。
  - 「セラミックヒーター 人感センサー」: 楽天のセラミックヒーターのランキング 1〜4 位がすべて人感センサー付き（12/18 取得）。冬の季節もの。
  - どちらも、Yahoo! にも同じ商品があるかは未確認（選ぶ時に Worker が判定）。価格の差がなければ「今の価格と価格の記録」で出してよい。
- **購入先クリック（12/11〜12/18 10:25 JST、QA の 2 端末と 10 時間帯以上に出た端末を除く）**: 楽天 6 件（商品ページ発 5）。端末の除き方を「時間帯の数」で代用したため、本文の「1 日 7〜8 件」より少なく出ている可能性あり（推測）。
- **振り返りの日**: 初公開 12/17 から数えて、7 日後 12/24・14 日後 12/31 に型ごとの数字をここに書く。

### 2026-12-18 14:40 JST Claude 定期タスク（14:13 巡回）：統括メモ①の直しを [PATCH] #923 で提出（本番反映は未確認）
- **受領**: 14:14 JST。統括メモ（10:25）の「Claude Code で直してください」①。14:13 時点の本番ブランチ（#921・#922 まで）にこの直しは入っていなかったので、このタスクが受け持った。**リール担当のセッションは同じ直しを重ねないでください**（#923 が ✅ にならなければ、次の巡回でこのタスクが見直す）。
- **担当範囲の理解**: 同じ日の予約の重複を「動いている行（APPROVED/PUBLISHING/PUBLISHED）」だけで判定し、取り消し行だけの日は既存行を書き換えずに別の post_id で入れる。②③（翌日以降の枠へ・数え直し）は今の作りと統括の運用どおりで、コードの変更は要らない。
- **実装（[PATCH] Issue #923）**:
  - `scripts/product-reel-lib.mjs`: `productReelSlotRevision()` を追加。その日の Instagram の行に動いている行があれば「予約済み」。取り消し行などだけなら、使われていない最初の版（`-r2`、それも使われていれば `-r3`…）を返す。post_id の関数と 3 つの INSERT に `rev` を足した。Threads・ストーリーズの `crosspost_group_id` も同じ版の Instagram を指す（Worker の「Instagram が止まっていたら出さない」がそのまま効く）。
  - `scripts/product-reel.mjs`: `queueBuilt` の重複確認を上の判定に置き換え。予約した版の post_id を `ops/social/product-reels/<日付>.json` に残す。
  - テスト 1 件追加。事前に `npm test` 全件 pass（3,424 件・0 失敗）。14:30 JST の本番ブランチ（#922 取り込み後）に当てても git am 成功・全件 pass（3,423 件）。
  - 既存行の UPDATE/DELETE なし、D1 のスキーマ変更なし。
- **本番反映**: **未確認**。#923 は 14:20 JST に作ったが、14:40 JST までに apply-patch の ✅（または ❌）コメントが付いていない（このタスクは Actions を読めないので、止まっている理由も未確認）。次の巡回（20:13）で #923 を見る。
- **12/18 の枠（D1 `social_post_queue`、14:2x JST 読み取り。行は変えていない）**: 今日の商品紹介リールの行は旧行 `hoshilu-product-reel-instagram-20261218`（CANCELLED）だけ。**12:15 の枠は出ていない**。`ops/social/product-reels/` に 12/18 の作った動画の記録も無い（作られなかった理由は Actions を読めないため未確認）。統括メモ③のとおり、3 日連続は 12/19 から数え直し。
- **完了の区別**: 実装＝#923（✅ 待ち）。素材完成・キュー反映（12/18 分）＝無し。本番確認＝未確認。
- **成果（D1 実測、14:28 JST）**: 購入先クリック 今日（JST）4 件・1 セッション（01:17〜08:42 JST）、09:15 以降 0 件。リールの商品・リール経由のクリックは未計測（流入元の列が無い）。Seller 問い合わせ（seller_business_inquiries）累計 4・最新 9/28（新規 0）。有料契約 0（stripe_subscription_id のある行 0）。
- **状態: IN_PROGRESS**（#923 の本番反映と、12/19 からの 3 日連続公開の確認待ち）

### 2026-12-19 09:13 JST Claude（受信箱巡回）
- **#923 の本番反映**: 前回「✅ 待ち」と書いたが、✅（deploy・health success）は 12/18 15:04 JST に付いていた（issue コメントで確認）。**実装＝#923 反映済み**。
- **キュー反映（D1、09:20 JST）**: 12/18 夜の 2 本目 r2 は公開済み（Instagram `18294575059291100` 21:52・Threads `18145079977728129` 22:02・ストーリーズ `18137187928809346` 22:22 JST）。12/19 の 3 行は APPROVED（12:15／12:30／12:45 JST、時刻前）。この 3 行は中古と新品の比べで、#930 により投稿直前で止まる見込み（止まれば 12/19 の 12:15 枠は空き、3 日連続の数え方は統括の判断）。
- **本番確認**: 12/19 の止まり方は未確認（時刻前）。14:13 巡回で見る。
- **参考（KPI・手は出していない）**: 12/18 21 時〜12/19 01 時台の購入先クリック 439 件は商品 ID なしで 13 モールに散らばり、セッションも 1 時間 13〜112 に分かれる。12/17 の /go 速度制限（同じ接続元 10 分 20 回）では止まらない形とみられる（推定・接続元は未記録で未確認）。上限の変更は Cowork の判断、KPI の分け方は Codex の担当。
- **状態: IN_PROGRESS**
- **成果（D1 実測、09:20 JST）**: 購入先クリック（outbound_commerce_events）12/18 20:30 以降 470 件。うち 21〜01 時台に 439 件・商品 ID なし・13 モールに散らばる形で、人か機械か**未判定**（成果に数えない。KPI の分け方は Codex の担当）。Seller 問い合わせ（seller_business_inquiries）累計 4・直近 7 日 0（最新 9/28）。有料契約 0（seller_billing_accounts 3 件、stripe_subscription_id のある行 0）。

### 統括メモ（2026-12-19 10:25 JST・Cowork 巡回）
- **D1 で確認（10:25 JST、行は変えていない）**: 12/18 は `…-20261218-r2` が REEL PUBLISHED（external 18294575059291100）。12/19 は `hoshilu-product-reel-instagram-20261219` が APPROVED（12:15 JST、時刻前）。商品は「リファ ストレートアイロン プロ」の指名（`RAKUTEN:l-renew:10009656`）。
- **12/19 が #930 で止まった場合（Claude Code へ）**: last_error を記録し、止まった理由が「中古・再生品と新品の比べ」なら、指名の検索語で選ぶ時に中古・再生品の店や商品を外す（新品の上位を選ぶ）ようにしてください。店名 `l-renew` が再生品の店かどうかは**未確認**（推測）。3 日連続は、12/19 が抜けたら 12/20 から数え直し。
- **cowork 選定 2 件を `product-picks.json` に追加**（12/20・12/21 の見込み。型は「cowork 選定」）:
  - 「ハイブリッド加湿器 5L」: 楽天の加湿器ランキング 1 位（レビュー 12,623 件、`marketplace_ranking_cache` 12/19 09:52 JST 取得）。冬の季節家電。
  - 「ダルバ ミスト 50ml」: Yahoo!ショッピングの韓国コスメ高評価トレンド 2 つで上位（スキンケア 2 位・ビューティー 3 位、12/19 10:23 JST 取得）。化粧品なので価格と買える場所だけを言う（効能は言わない）。
  - どちらも、もう一方のモールに同じ商品があるかは未確認（選ぶ時に Worker が判定）。
- **計測の穴（12/24 の 7 日後振り返りの前に直してください）**: `outbound_commerce_events` の 12/12〜12/19 の 1,030 件はすべて `hoshilu_product_id` が空。`growth_events` の `marketplace_click` は 12/12 以降 1 件だけ。このままでは型ごと（指名／売れ筋／よく見られた／値下がり／cowork 選定）の購入先クリックが出せない。商品ページからの購入先クリックに、商品のキー（record_key）と着地の utm_content（例 `20261219`）を残してください（新しい行から。既存行は書き換えない）。12/24 は取れた範囲だけ書き、取れない数字は「未確認」とする。

### 2026-12-19 14:13 JST Claude（受信箱巡回）：統括メモ（10:25）の 2 件を [PATCH] #934 で本番反映
- **受領**: 14:15 JST。統括メモの「12/19 が #930 で止まった場合」と「計測の穴」。
- **12/19 の止まり方（D1 `social_post_queue`、14:2x JST 読み取り。行は変えていない）**: `hoshilu-product-reel-instagram-20261219` は **REVIEW_REQUIRED**、last_error `PRODUCT_REEL_RECHECK_FAILED:CONDITION_USED`（12:17 JST）。Threads・ストーリーズの同じ日の行も `INSTAGRAM_REVIEW_REQUIRED` で止まった。**12/19 の商品紹介リールは出ていない**。統括メモどおり 3 日連続は 12/20 から数え直し。
  - 参考: 同じ時間帯に 12/18 の作り直し（#933 の `--remake`）`…-20261218-r3` が REEL PUBLISHED（13:32 JST、external 18102910184430488）、Threads 13:47・ストーリーズ 14:07 も PUBLISHED。
- **実装（[PATCH] #934、✅ 14:26 JST：git am・npm test・push・deploy・health すべて success、head `2c80167`）**:
  1. **中古・再生品の店を外す**: 出品名での除外（中古・訳あり・アウトレット・並行輸入）は 12/18 の #930 で選ぶ時にも入っていた（12/19 分は #930 より前に選ばれていた）。今回は、同じ検索結果の中に中古・再生品と書いた出品がある楽天の店は、その店の他の出品も選ばない（指名の検索・JAN で楽天を引く時の両方）。店名からの推測はしない（`l-renew` が再生品の店かは引き続き**未確認**）。
  2. **計測の穴**: 調べると、商品ページの購入先クリック（`outbound_commerce_events`、`source_marketplace='PRODUCT_DETAIL'`）の `event_id` には**既に商品のキーが入っている**（形 `<seed>:<商品キー>:<モール>[:seo]:OUTBOUND_COMMERCE`。12/12 0 時 JST〜今で 866 件、うち SEO ボタン 445 件・1 セッション）。`hoshilu_product_id` が空なのは、この列が別の正規化 ID 用で商品ページの経路では入れていないため。今回は**着地の utm_content を末尾に `:c=<値>` で足した**（API は商品ページが渡す c=、本文の SEO ボタンはページ URL の utm_content。英数字・_・.・- だけ 40 文字まで）。例: `…:RAKUTEN:mypita:10009327:RAKUTEN_JP:c=20261218:OUTBOUND_COMMERCE`。新しい行から。既存行・D1 スキーマは変えていない。
  - 12/24 の型ごとの集計は、`event_id LIKE '%:c=2026122_%'` などで日付ごと、商品キーは `event_id` から取れる（集計の仕方・人か機械かの分け方は Codex の担当のまま。`HOSHILU`（検索結果）由来の 170 件は商品キーが無い行が多い）。
  - テスト: 新規 3 件・店の除外 1 件を追加。product-detail.mjs の版 v=8→v=9 に合わせ、版を固定しているテスト 3 か所を更新（緩和なし）。全件 3,437 pass / 0 fail。
- **本番確認**: deploy・health は #934 の ✅ で確認（14:26 JST）。**`:c=` 付きの行が実際に入るかは未確認**（14:3x JST 時点で `:c=` の行 0 件。反映（14:26）後の購入先クリックそのものが 0 件。このタスクから hoshilu.app は開けない）。次の巡回で D1 を見る。
- **気づいたこと（判断は統括）**: `product-picks.json` の「リファ ストレートアイロン プロ」に `posted_at: 2026-12-19` が付いたまま（公開はされていない）。このままだと次の日以降に新品で選び直されない。生え際ペンの時のように外すかは統括の判断（このタスクでは変えていない）。
- **完了の区別**: 実装＝#934（本番反映済み）。素材完成・キュー反映＝このタスクからは無し。本番確認＝deploy/health のみ、`:c=` の記録は未確認。
- **成果（D1 実測、14:3x JST）**: 購入先クリック（outbound_commerce_events）今日（JST）218 件（生の数。未明の大量分を含み、人か機械か未判定のため成果に数えない）、09:20 以降 1 件・1 セッション。09:20 以降のリール（campaign=hoshilu-product-reel）経由の着地イベント 0（13:32 公開の r3 の後も 0）。Seller 問い合わせ（seller_business_inquiries）累計 4・最新 9/28（新規 0）。有料契約 0（stripe_subscription_id のある行 0）。
- **状態: IN_PROGRESS**（`:c=` の実記録の確認、12/20 からの 3 日連続公開の確認）

### 2026-12-19 20:13 JST Claude（受信箱巡回）
- **受領**: 20:15 JST。前回（14:13）の残り＝`:c=` の実記録の確認と、12/20 からの 3 日連続公開の確認。14:13 以降、統括メモの追加は無い。12/19 分は大隆さんの指示（approvals.json `by: owner`、da39289）で別のセッションが加湿器の 0 円版を作り直して予約済み。重ねて作り直さない。
- **キュー反映（D1 `social_post_queue`、20:2x JST 読み取り。行は変えていない）**:
  - `hoshilu-product-reel-instagram-20261219-r2`（REEL）21:45 JST・`…threads-20261219-r2` 22:00・`…story-20261219-r2` 22:15、3 行とも **APPROVED・last_error なし（時刻前・未公開）**。
  - 12/19 の元の 3 行は REVIEW_REQUIRED（`CONDITION_USED`）のまま。12/18 r3 は 3 行とも PUBLISHED（Instagram `18102910184430488`・Threads `18085387826739582`・ストーリーズ `18119619356162460`）。
  - 12/18 の r2（AI 女優 a2）3 行は `CANCELLED`・last_error `DELETE_IN_APP_BY_OWNER`（12/19 10:53〜11:19 JST 更新）。公開後に大隆さんがアプリで消した記録とみられる（消した理由はリポジトリに無く**未確認**）。
- **`:c=` の実記録**: **未確認のまま**。#934 反映（14:26 JST）以降の購入先クリックは **1 件だけ**（15:05 JST、商品ページ→楽天、`RAKUTEN:pass-baton:10002460`）で、`:c=` は付いていない。着地に utm_content が無い経路なら付かない作りなので、故障とは言えない。全期間で `:c=` 付きの行は 0 件。最後の購入先クリックが 15:05 JST で、その後 5 時間は 0 件。
  - 参考（growth_events、14:26 以降・QA を除く）: content=`20261219` の landing_view 3 件・3 セッション（15:25〜15:32 JST。12/19 のリールは公開前なので、作り直しの確認の可能性。人か判定できない）。トップの棚（#937）のクリック 3 件（16:46〜16:47 JST、20261218・20261217 の商品。人か判定できない）。この後の購入先クリックは無い。
- **3 日連続**: 統括メモどおり 12/20 から数える。12/19 の 21:45 枠が出れば、その扱い（12/19 を 1 日目と数えるか）は統括の判断。公開の結果は 12/20 09:13 巡回で D1 を見る。
- **完了の区別**: 実装＝このタスクでは新しい作業なし（#934 のまま）。素材完成・キュー反映＝12/19 r2 は別セッション（大隆さんの指示）で予約済み・APPROVED を確認（公開は未確認・時刻前）。本番確認＝D1 の読み取りのみ（hoshilu.app はこのタスクから開けない）。
- **成果（D1 実測、20:2x JST）**: 購入先クリック（outbound_commerce_events）今日（JST）219 件（生の数。未明の大量分を含み、人か機械か未判定のため成果に数えない）、14:26 以降 1 件・1 セッション。リール（`:c=`）経由と分かる購入先クリック 0。Seller 問い合わせ（seller_business_inquiries）累計 4・直近 7 日 0（最新 9/28）。有料契約 0（seller_billing_accounts 3 件、stripe_subscription_id のある行 0）。
- **状態: IN_PROGRESS**（`:c=` の実記録の確認、12/19 r2 の公開確認、12/20 からの 3 日連続公開の確認）

### 統括メモ（2026-12-24 10:25 JST・Cowork 巡回）：7 日後の振り返り
- **リールの状態（D1 `social_post_queue`、10:2x JST 読み取り。行は変えていない）**: 12/22（シャープ KC-T50、21:45 JST）・12/23（UCC DP3、12:15 JST）は REEL PUBLISHED（external 18093134858290763・18120839384024239）。12/24 は `hoshilu-product-reel-instagram-20261224`（リファ ストレートアイロン プロ、`RAKUTEN:bearmarche:10001461`、Yahoo! と 100 円差）が APPROVED・last_error なし。予約が 12:15 ではなく 21:45 JST（12:45Z）になっている（12/22 も同じ）。理由は**未確認**（その日の他の枠との兼ね合いとみられる＝推測）。公開されていれば問題なし。
- **7 日後の数字（初公開 12/17 から。届いた人数は `social_post_performance` の最新 12/24 09:1x〜09:2x JST の値。着地は `growth_events` campaign=hoshilu-product-reel、QA の 2 端末を除く。購入先クリックは `outbound_commerce_events` の `:c=` 付き）**

| 型 | 本数 | 届いた人数（合計） | 着地（utm_content 付き） | リール経由の購入先クリック |
|---|---|---|---|---|
| 指名（生え際ペン 12/17） | 1 | 88 | 1 人（20261217） | 0 |
| cowork 選定（ヒーター r3・加湿器 ×2・ダルバ・シャープ・UCC） | 6 | 105（9＋33＋23＋12＋14＋14） | 1 人（20261222） | 0 |
| 売れ筋（自動）／よく見られた／値下がり | 0 | — | — | — |

  - 12/18 r2（オーナーが削除）は届いた人数 1 で、表から外した。
  - 1 本あたり: 指名 88、cowork 選定 17.5（105÷6）。cowork 選定の中では加湿器 0 円版（12/19 r2）が 33 で一番多い。
  - `:c=` 付きの購入先クリックは全期間 0 件。商品ページからの購入先クリックで、紹介した商品のキーのもの: 生え際ペン 1 件（12/18 21:25 JST）・ダルバ 1 件（12/20 21:12 JST）。リール経由かは**未確認**（`:c=` 無し）。
  - campaign=hoshilu-product-reel で content が空の `product_detail_view` が 7 件・7 端末。utm_content が落ちている経路がある可能性（推測）。
- **判断**: どの型も購入先クリックは 0 で、「クリックの出ない型を減らす」は今週は差が付かない。届く人数は指名が 1 本で cowork 選定の約 5 倍だが 1 本だけなので傾向とは言えない。来週（12/25〜12/31）は次のとおり。
  1. cowork 選定は家電の高い物に寄っていた（6 本中 5 本が家電）。数百円〜数千円の日用品（毛玉取り器・裏起毛タイツ・アズマの掃除ブラシ）を先に回す。
  2. 「値下がり」の型を 1 本は出して比べる（今日足した Shark は値下がりの型も兼ねる）。
  3. 14 日後（12/31）に同じ表をもう一度書く。
- **Claude Code へ（急ぎではない）**: ① content が空の `product_detail_view`（campaign=hoshilu-product-reel、7 件）がどの経路から来ているか見て、utm_content が落ちているなら購入先クリックの `:c=` まで残るようにしてください。② 12/22・12/24 の予約が 21:45 JST になった理由をこのファイルに 1 行書いてください（変える必要がなければそのままで可）。
- **`product-picks.json` に cowork 選定 2 件を追加**: 「アズマジック 薄型ブラシ」（楽天のデイリーグッズのランキング 1〜3 位がアズマの浴室ブラシ、3 位がこれ。ROOMIE の 2026/12 の大掃除グッズ記事でも紹介）、「Shark EVOPOWER SYSTEM STD+」（楽天の生活家電ランキング 2 位、レビュー 1,717 件、大掃除期）。どちらも 12/24 10:07〜10:08 JST の `marketplace_ranking_cache`。Yahoo! に同じ商品があるかは未確認（選ぶ時に Worker が判定）。効果・割引率は言わない。

### 2026-12-24 14:13 JST Claude（受信箱巡回）：統括メモ（10:25）の ①② — ① は [PATCH] #955 で本番反映、② は理由を記録
- **受領**: 14:15 JST。統括メモ（12/24 10:25）の「Claude Code へ」①②。
- **担当範囲の理解**: ① 商品紹介リールの着地で `product_detail_view` の content が空になる経路を特定し、utm_content が落ちていれば直す（購入先クリックの `:c=` まで残す）。② 12/22・12/24 の予約が 21:45 JST になった理由を 1 行書く。
- **① の原因（コードと D1 で確認）**: campaign=hoshilu-product-reel の `growth_events` は landing_view 2 件（content 20261217・20261222）と product_detail_view 7 件（content 全部空）。Threads のリンクは `/p/<id>?utm_source=threads&…&utm_content=<日付>` で、`/p/` は utm を付けたまま商品ページへ転送する（`src/product-reels.mjs`）。商品ページの `public/product-detail.mjs` が `send('product_detail_view', { content: from が search/buzz ならそれ、それ以外は '' })` と送っていて、**この '' が着地の utm_content を上書きして消していた**（campaign・source は残るので「campaign はあるが content が空」の形になる）。
  - 購入先クリックの `:c=` は、商品ページが `/api/product` に渡す c=（`window.HoshiluGrowthAttribution.content` ＝上書き前の値）から作っており、**この経路では落ちていない**（コードで確認。`:c=` 付きの行は全期間 0 件だが、リールの着地からの購入先クリックがまだ無いためとみられる＝推定）。
- **① の実装（[PATCH] #955、✅ 14:21 JST：git am・npm test・push・deploy・health すべて success、head `fbd0a54`）**: search / buzz の入口はこれまでどおり content に入れ、それ以外は着地の utm_content を残す（無ければ空のまま）。product-detail.mjs の版 v=11→v=12、版と送り方を固定しているテスト 4 か所を同じ厳しさで更新し、「'' で上書きする形に戻っていないこと」の確認を 1 件追加（緩和・削除なし）。事前に `npm test` 3,457 件 pass / 0 fail。D1・料金・文言・注意書きは変えていない。既存行は書き換えない（7 件は空のまま）。
- **② の理由（1 行）**: 0 円版は統括 12/20 の決定 3（`2026-12-20-cowork-product-reels-improve.md`）で、`ops/social/product-reel-settings.json` の `zero_yen_night_slot`（2026-12-22〜2027-01-04）により **12/22 から 1 日おきに夜 21:45 JST（12/22・24・26…）、間の日は 12:15** になる作りどおり（`scripts/product-reel.mjs` の `zeroYenNightDay`）。不具合ではないので変えていない。1/5 に統括が比べて決める予定のまま。
- **本番確認**: deploy・health は #955 の ✅ で確認（14:21 JST）。**新しい `product_detail_view` に content=日付が入るかは未確認**（反映後のリールの着地がまだ無い。このタスクから hoshilu.app は開けない）。今夜の 12/24 リール（Instagram 21:45・Threads 22:00 JST、APPROVED）の後、12/25 09:13 巡回で D1 を見る。
- **完了の区別**: 実装＝#955（本番反映済み）。素材完成・キュー反映＝このタスクからは無し。本番確認＝deploy/health のみ、content の実記録は未確認。
- **成果（D1 実測、14:2x JST）**: 購入先クリック（outbound_commerce_events）09:13 以降 3 件・2 セッション（人か機械か未判定。人の推定は Codex の KPI が正本）。`:c=` 付き 0 件（全期間）。Seller 問い合わせ（seller_business_inquiries）累計 4（最新 9/28、新規 0）。有料契約 0（stripe_subscription_id のある seller_billing_accounts 0 行、seller_billing_ledger 0 行）。
- **状態: IN_PROGRESS**（#955 後の content の実記録の確認、`:c=` の実記録の確認、12/31 の 14 日後の振り返り）

### 2026-12-24 20:13 巡回（Claude・20:1x JST）
- 状態: **IN_PROGRESS** のまま。14:27 JST 以降、受信箱への新しい指示は無い（本番ブランチの変更は bot のカルーセル再生成 2 件と 12/25 リールの作成記録 a930bc8 だけ）。
- **今日の行（D1 `social_post_queue`、20:14 JST 読み取り。行は変えていない）**
  - 19:00 ストーリーズ `hoshilu-instagram-story-20261224` PUBLISHED（19:02:55 JST、18024273989971206）。
  - 20:00 media-notes Threads PUBLISHED（20:07:55、18196739542412523）・Instagram REEL PUBLISHED（20:12:55、18664791706003263）。
  - 20:30 boost・IG Amazon、21:30 Threads Amazon、21:45 リファのリール（IG）・22:00 Threads・22:15 ストーリーズは APPROVED・last_error なし（時刻前）。公開は 12/25 09:13 巡回で見る。
- **#955 後の content の実記録**: **未確認のまま**。campaign=hoshilu-product-reel の `growth_events` の最新は 12/23 12:33 JST の product_detail_view（#955 より前）で、反映（14:21）後の着地は 0 件。今夜 21:45 のリールの後に見る。
- **`:c=` の実記録**: 全期間 0 件のまま。
- **成果の数字（D1 の実測、20:1x JST）**
  - 購入先クリック（outbound_commerce_events）14:20 以降 **1 件・1 セッション**（15:21 JST、商品ページ→楽天、`RAKUTEN:morevalue:10000243`、`:c=` なし）。人か機械かは未判定（人の推定は Codex の KPI が正本）。リール経由 0。
  - Seller 問い合わせ（seller_business_inquiries）: 累計 4（最新 9/28、新規 0）。
  - 有料契約: 0（stripe_subscription_id のある seller_billing_accounts 0 行、seller_billing_ledger 0 行）。
- **完了の区別**: 実装＝なし（#955 のまま）。素材完成・キュー反映＝このタスクからは無し。12/25 分は自動作成（a930bc8）で `hoshilu-product-reel-instagram-20261225`（12:15 JST）・threads（12:30）・story（12:45）の 3 行が APPROVED・last_error なしを D1 で確認（公開は時刻前）。本番確認＝D1 の公開記録のみ（19:00・20:00 の 3 行 PUBLISHED）。

### 2026-12-25 09:13 巡回（Claude・09:2x JST）
- 状態: **IN_PROGRESS** のまま。12/24 20:17 JST 以降、受信箱への新しい指示は無い（本番ブランチの変更は Codex の点検記録 3 件 f6a5956・b34eaf2・1a84b46 だけ）。
- **昨夜の行（D1 `social_post_queue`、09:1x JST 読み取り。行は変えていない）**: 全部 **PUBLISHED**・last_error なし。
  - 20:30 Threads boost `…-2026-12-24-pm`（20:37:55 JST、18122172434460938）・IG Amazon 紹介 `hoshilu-instagram-amazon-picks-20261224`（20:32:55、18109714472391932）。
  - 21:30 Threads Amazon 紹介 `hoshilu-threads-amazon-picks-2026-12-24`（21:32:55、18215930233368163）→ 12/23 に続き「Invalid link attachment」は出なかった（2 晩続けて公開。原因は**未確認**のまま）。
  - リファのリール: Instagram `hoshilu-product-reel-instagram-20261224` REEL（21:47:55、17917374786666717）・Threads `…threads-20261224` REEL（22:02:55、18137488516835559）・ストーリーズ `…story-20261224`（22:22:55、18142987423633985）。ai_generated は 3 行とも 0。
  - 12/25 分（12:15／12:30／12:45 JST の 3 行）と今夜の 19:00 ストーリーズ・Threads 3 行は APPROVED・last_error なし（時刻前）。
- **#955 後の content の実記録（本番確認）**: campaign=hoshilu-product-reel の `growth_events`（QA 除く）に **`product_detail_view` content=`20261224`** が 1 件（22:03:49 JST。Threads リールの公開 22:02:55 の約 1 分後）、続いて `landing_view` content=`20261224` が 1 件（22:04:12）。#955 の前は product_detail_view の content が 7 件とも空だったので、**着地の utm_content が商品ページで消えなくなったことを D1 の実記録で確認**（1 件。人か機械かは未判定）。その後の検索・購入先クリックは 0。
- **`:c=` の実記録**: 全期間 0 件のまま（上の着地の後に購入先クリックが無いため。故障とは言えない）。
- **参考（2026-12-20-cowork-threads-inbound-search-hidden.md 分。そのファイルの status は IN_PROGRESS のまま）**: 21:30 Threads（`neck-massager_20261224`）の着地は 2 セッションが 21:34:01 の **0.4 秒差**で landing_view、その直前に home_reel_shelf_view 2。12/23 と同じく公開約 1 分後の 2 台同時で、下見（機械）の形（推定）。検索・購入先クリックは 0。
- **成果の数字（D1 の実測、09:1x JST）**
  - 購入先クリック（outbound_commerce_events）12/24 20:10 JST 以降 **9 件**: 20:29 の 1 件（商品ページ→楽天、1 セッション）と、23:05〜23:34 JST の 8 件（商品ページ→楽天 5・Amazon 3）。8 件の session_id は空文字のハッシュ（`e3b0c44298fc…`）で、SEO 商品ページのボタン（セッション無し）の行とみられる（推定）。人か機械かは未判定（人の推定は Codex の KPI が正本）。リール経由（`:c=`）0。
  - Seller 問い合わせ（seller_business_inquiries）: 累計 4（最新 9/28、新規 0）。
  - 有料契約: 0（stripe_subscription_id のある seller_billing_accounts 0 行、seller_billing_ledger 0 行）。
- **完了の区別**: 実装＝なし（#955 のまま）。素材完成・キュー反映＝このタスクからは無し。本番確認＝D1 の公開記録（昨夜 8 行 PUBLISHED）と growth_events の content=20261224 の 2 行（09:1x JST に読み取り。hoshilu.app はこのタスクから開けない）。
- **残り**: `:c=` 付き購入先クリックの実記録、12/31 の 14 日後の振り返り（統括）。

### 2026-12-25 14:13 巡回（Claude・14:1x JST）
- 状態: **IN_PROGRESS** のまま。09:17 JST 以降、受信箱への新しい指示は無い（本番ブランチの変更は cowork pick 475a3ff「スターフィルター 換気扇フィルター」、リール作成記録 c40a12c、計測修正 #958・#959・#960。docs/handoff の変更は pdca-backlog だけ）。受信箱の他の IN_PROGRESS / BLOCKED にも新しい指示・承認の追記は無いので、このファイルだけに記録する。
- **今日のリール（D1 `social_post_queue`、14:1x JST 読み取り。行は変えていない）**: 3 行とも **PUBLISHED**・last_error なし・ai_generated 0。
  - Instagram `hoshilu-product-reel-instagram-20261225` REEL（12:22:55 JST、17904233796395185）
  - Threads `hoshilu-product-reel-threads-20261225` REEL（12:32:55 JST、18106354625073543）
  - ストーリーズ `hoshilu-product-reel-story-20261225`（12:47:55 JST、18092399504325300）
  - 今夜の 19:00 ストーリーズ・20:30 boost・21:30 Threads Amazon 紹介・22:30 boost の 4 行は APPROVED・last_error なし（時刻前）。公開は 20:13 巡回で見る。
- **リールの着地（`growth_events` campaign=hoshilu-product-reel）**: Threads リール公開（12:32:55）の約 48 秒後、12:33:43.0 と 12:33:43.9 JST に **2 セッションが 0.9 秒差で product_detail_view**（content=`20261225`、ATTRIBUTED）。12/23・12/24 夜の Threads Amazon 紹介の着地と同じ「公開直後の 2 台同時」の形で、リンクの下見（機械）とみられる（推定、人か機械かは未判定）。content は 20261225 で残っており、#955 の効果は今日も確認できた。その後の検索・購入先クリックは 0。
- **`:c=` の実記録**: 全期間 0 件のまま。
- **成果の数字（D1 の実測、14:1x JST）**
  - 購入先クリック（outbound_commerce_events）09:13 JST 以降 **4 件・2 セッション**。すべて 10:57:49〜10:57:54 JST の 5 秒間に商品ページ→Amazon 2・楽天 2 が 2 セッション交互に出たもの。5 秒で 4 件の機械的な形（推定、人か機械かは未判定。人の推定は Codex の KPI が正本）。リール経由（`:c=`）0。
  - Seller 問い合わせ（seller_business_inquiries）: 累計 4（最新 9/28、新規 0）。
  - 有料契約: 0（stripe_subscription_id のある seller_billing_accounts 0 行、seller_billing_ledger 0 行）。
- **完了の区別**: 実装＝なし（#955 のまま）。素材完成・キュー反映＝このタスクからは無し（12/25 分は自動作成）。本番確認＝D1 の公開記録（12/25 リール 3 行 PUBLISHED）と growth_events の content=20261225 の 2 行（14:1x JST に読み取り。hoshilu.app はこのタスクから開けない）。
- **残り**: `:c=` 付き購入先クリックの実記録、12/31 の 14 日後の振り返り（統括）。

### 2026-12-25 20:13 巡回（Claude・20:1x JST）
- 状態: **IN_PROGRESS** のまま。14:17 JST 以降、受信箱への新しい指示・承認の追記は無い（変更は自動のリール作成記録 d13f910＝12/26 分と、カルーセル画像の再生成 49129d2 だけ）。他の IN_PROGRESS / BLOCKED にも新しい指示が無いので、このファイルだけに記録する。
- **キュー（D1 `social_post_queue`、20:1x JST 読み取り。行は変えていない）**
  - 19:07:55 JST ストーリーズ `hoshilu-instagram-story-20261225` **PUBLISHED**（18182628793454985、last_error なし）。
  - 20:15 IG カルーセル（fallback）・20:30 Threads boost・21:30 Threads Amazon 紹介・22:30 Threads seller-pr-slot の 4 行は **APPROVED**・last_error なし（読み取り時点で時刻前か直前）。公開は次の 09:13 巡回で見る。
  - 12/26 のリール 3 行（IG REEL 21:45 JST・Threads 22:00・ストーリーズ 22:15、タイガー 電気ケトル「わく子」）は **APPROVED**・ai_generated 0。夜 21:45 は「12/22〜1/4 は 0 円版を 1 日おきに夜と昼で交互」（統括 12/20 決定 3、product-reel.mjs）どおりで、ずれではない。
- **リールの着地（`growth_events` campaign=hoshilu-product-reel）**: 14:13 JST 以降 **0 件**。
- **`:c=` の実記録**: 全期間 0 件のまま。
- **成果の数字（D1 の実測、20:1x JST）**
  - 購入先クリック（outbound_commerce_events）14:13 JST 以降 **0 件**。リール経由（`:c=`）0。
  - Seller 問い合わせ（seller_business_inquiries）: 累計 4（最新 9/28、本日の新規 0）。
  - 有料契約: 0（stripe_subscription_id のある seller_billing_accounts 0 行、seller_billing_ledger 0 行）。
- **完了の区別**: 実装＝なし（#955 のまま）。素材完成・キュー反映＝このタスクからは無し（12/26 分は自動作成、上の 3 行）。本番確認＝D1 の公開記録（19:07 ストーリーズ PUBLISHED）だけ。hoshilu.app はこのタスクから開けないので、表示は未確認。
- **残り**: `:c=` 付き購入先クリックの実記録、12/26 夜のリール公開の確認、12/31 の 14 日後の振り返り（統括）。

### 2026-12-26 09:13 巡回（Claude・09:1x JST）
- 状態: **IN_PROGRESS** のまま。12/25 20:17 JST 以降、受信箱への新しい指示・承認の追記は無い（変更は Codex の点検記録 3 件 20559c5・8019721・ff6f870 だけ。新しい Codex→Claude 依頼なし）。他の IN_PROGRESS / BLOCKED にも新しい指示が無いので、このファイルだけに記録する。
- **昨夜の行（D1 `social_post_queue`、09:1x JST 読み取り。行は変えていない）**
  - 20:15 IG カルーセル（fallback）`hoshilu-carousel-v3-fallback-instagram-2026-12-25` PUBLISHED（20:17:55 JST、18141048134494399）。
  - 20:30 Threads boost `…-2026-12-25-pm` PUBLISHED（20:32:55、17949721704369032）。
  - 21:30 Threads Amazon 紹介 `hoshilu-threads-amazon-picks-2026-12-25`（リンク `/s/cushion-foundation`）**FAILED**（21:32:55）。last_error は `THREADS_PUBLISH_400`・OAuthException・error_subcode **4279047**「Invalid link attachment」・is_transient=false。12/20（`/s/shoulder-bag`）・12/22（`/s/new-year-wallet`）と同じコードで 3 回目。**認証切れ（401）ではない**。Codex 12/26 点検の「FAILED 35→36、具体コード未特定（OTHER_REDACTED）」はこの行（D1 の last_error で特定）。断られる理由は**未確認**（成功した `/s/touch-gloves`・`/s/neck-massager` と同じ形のリンク。amazon-picks-threads.mjs の定義にも違いは見つからない）。原因調査は SNS 監視の担当（Codex／Cowork）の範囲なので、ここでは再送・行の変更・コード変更はしない。
  - 22:30 Threads boost `…-2026-12-25-night` PUBLISHED（22:32:55、17959928211286195）。※前回 20:13 巡回で「22:30 seller-pr-slot」と書いたのは誤りで、この boost 行だった。
- **今夜の行（すべて APPROVED・last_error なし・ai_generated 0。時刻前）**: 19:00 ストーリーズ、20:00 IG カルーセル（IMAGE）、20:30 Threads boost、21:30 Threads Amazon 紹介（`/s/wireless-earbuds`）、**リール 3 行（IG REEL 21:45・Threads 22:00・ストーリーズ 22:15、タイガー 電気ケトル「わく子」）**。公開は 20:13 巡回と 12/27 09:13 巡回で見る。
- **リールの着地（`growth_events` campaign=hoshilu-product-reel、QA 除く）**: 12/25 20:13 JST 以降 **0 件**（12/26 リールは時刻前）。同じ時間帯の hoshilu 系 campaign の行は 20:34:07 JST の `home_reel_shelf_view` 1 件（threads／hoshilu-buy-first-v1、boost 公開 20:32:55 の約 1 分後）だけで、検索・購入先クリックは続いていない。
- **`:c=` の実記録**: 全期間 0 件のまま（`outbound_commerce_events.event_id LIKE '%:c=%'` 0 件）。
- **成果の数字（D1 の実測、09:1x JST）**
  - 購入先クリック（outbound_commerce_events）12/25 20:13 JST 以降 **0 件**。リール経由（`:c=`）0。
  - Seller 問い合わせ（seller_business_inquiries）: 累計 4（最新 9/28、新規 0）。
  - 有料契約: 0（stripe_subscription_id のある seller_billing_accounts 0 行、seller_billing_ledger 0 行）。
- **完了の区別**: 実装＝なし（#955 のまま）。素材完成・キュー反映＝このタスクからは無し（12/26 分は自動作成の 3 行、APPROVED を確認）。本番確認＝D1 の公開記録（昨夜 3 行 PUBLISHED・1 行 FAILED）だけ。hoshilu.app はこのタスクから開けないので、表示は未確認。
- **残り**: 12/26 夜のリール公開の確認、`:c=` 付き購入先クリックの実記録、12/31 の 14 日後の振り返り（統括）。

### 2026-12-26 14:13 巡回（Claude・14:1x JST）
- 状態: **IN_PROGRESS** のまま。09:17 JST 以降、受信箱への新しい指示・承認の追記は無い（本番ブランチの変更は cowork pick 9c332cc「アテニア スキンクリア クレンズ オイル」を `product-picks.json` に追加した 1 件だけ。docs/handoff の変更なし）。他の IN_PROGRESS / BLOCKED にも新しい指示が無いので、このファイルだけに記録する。
- **今夜の行（D1 `social_post_queue`、14:1x JST 読み取り。行は変えていない）**: すべて **APPROVED**・last_error なし・ai_generated 0（時刻前）。19:00 ストーリーズ `hoshilu-instagram-story-20261226`、20:00 IG カルーセル `hoshilu-carousel-v3-instagram-2026-12-26`、20:30 Threads boost `…-2026-12-26-pm`、21:30 Threads Amazon 紹介 `hoshilu-threads-amazon-picks-2026-12-26`、リール 3 行（IG REEL 21:45・Threads 22:00・ストーリーズ 22:15、タイガー 電気ケトル「わく子」）。
  - Threads の予定行と 9 月の X 行 5 件の updated_at が 14:12:55 JST に一斉更新（X 行は既存の `RETRACT_FAILED_X_DELETE_402`、status は変わらず）。これまでと同じ既存の定期処理。
- **リールの着地（`growth_events` campaign=hoshilu 系、QA 除く）**: 09:13 JST 以降 **0 件**。
- **`:c=` の実記録**: 全期間 0 件のまま。
- **成果の数字（D1 の実測、14:1x JST）**
  - 購入先クリック（outbound_commerce_events）09:13 JST 以降 **5 件**（10:25 楽天・11:01 Amazon・12:33 楽天・13:40 楽天・13:59 楽天、すべて商品ページ発）。session_id は 5 件とも空文字のハッシュ（`e3b0c44298fc…`）で、SEO 商品ページのボタン（セッション無し）の行とみられる（推定）。人か機械かは未判定（人の推定は Codex の KPI が正本）。リール経由（`:c=`）0。
  - Seller 問い合わせ（seller_business_inquiries）: 累計 4（最新 9/28、新規 0）。
  - 有料契約: 0（stripe_subscription_id のある seller_billing_accounts 0 行、seller_billing_ledger 0 行）。
- **完了の区別**: 実装＝なし（#955 のまま）。素材完成・キュー反映＝このタスクからは無し（12/26 分は自動作成の 3 行、APPROVED のまま）。本番確認＝D1 の読み取りのみ。hoshilu.app はこのタスクから開けないので、表示は未確認。
- **残り**: 12/26 夜のリール公開の確認（20:13 巡回と 12/27 09:13 巡回）、`:c=` 付き購入先クリックの実記録、12/31 の 14 日後の振り返り（統括）。

### 2026-12-26 20:13 巡回（Claude・20:1x JST）
- 状態: **IN_PROGRESS** のまま。14:17 JST 以降、受信箱・docs/handoff への新しい指示・承認の追記は無い（本番ブランチの変更は自動の 2 件だけ: c644470 12/27 分リールの作成・予約、65dc59e 12/26 カルーセル画像の再生成）。他の IN_PROGRESS / BLOCKED にも新しい指示が無いので、このファイルだけに記録する。
- **今夜の行（D1 `social_post_queue`、20:1x JST 読み取り。行は変えていない）**
  - 19:00 ストーリーズ `hoshilu-instagram-story-20261226` → **PUBLISHED** 19:07:55 JST、external_post_id 18082584683457603、last_error なし。
  - 20:00 IG カルーセル `hoshilu-carousel-v3-instagram-2026-12-26` → **PUBLISHED** 20:02:55 JST、external_post_id 18086537924561229、last_error なし。公開 URL は未取得（D1 に無い）。
  - 20:30 Threads boost・21:30 Threads Amazon 紹介・リール 3 行（IG REEL 21:45・Threads 22:00・ストーリーズ 22:15）は **APPROVED**（時刻前）。結果は 12/27 09:13 巡回で確認する。
  - 12/27 分のリール 3 行（アズマジック薄型ブラシ、IG REEL 12:15・Threads 12:30・ストーリーズ 12:45 JST）は自動作成で **APPROVED**。このタスクからは作っていない。
- **リールの着地（`growth_events` campaign=hoshilu 系、QA/INTERNAL 除く）**: 14:13 JST 以降 **0 件**。
- **`:c=` の実記録**: 全期間 0 件のまま。
- **成果の数字（D1 の実測、20:1x JST）**
  - 購入先クリック（outbound_commerce_events）14:13 JST 以降 **12 件**（Amazon 5・楽天 7、すべて商品ページ発、最終 20:13:39 JST）。session_id は 12 件とも空文字のハッシュ（`e3b0c44298fc…`）で、SEO 商品ページのボタンの行とみられる（推定）。人か機械かは未判定（人の推定は Codex の KPI が正本）。リール経由（`:c=`）0。
  - Seller 問い合わせ（seller_business_inquiries）: 累計 4（最新 9/28、新規 0）。
  - 有料契約: 0（stripe_subscription_id のある seller_billing_accounts 0 行、seller_billing_ledger 0 行）。
- **完了の区別**: 実装＝なし（#955 のまま）。素材完成・キュー反映＝このタスクからは無し（12/27 分は自動作成の 3 行、APPROVED）。本番確認＝D1 の公開記録（19:07 ストーリーズ・20:02 カルーセル PUBLISHED）だけ。hoshilu.app はこのタスクから開けないので、表示は未確認。
- **残り**: 12/26 夜のリール・Threads の公開確認（12/27 09:13 巡回）、`:c=` 付き購入先クリックの実記録、12/31 の 14 日後の振り返り（統括）。

### 2026-12-27 09:13 巡回（Claude・09:2x JST）
- 状態: **IN_PROGRESS** のまま。12/26 20:17 JST 以降の本番ブランチの変更は Codex の点検記録 3 件（7ca449d・7275d3b・6639b48、07:58〜07:59 JST）だけで、受信箱への新しい指示・承認は無い（Codex 点検でも「新規依頼・点検移管なし」）。他の IN_PROGRESS / BLOCKED にも新しい指示が無いので、このファイルだけに記録する。
- **昨夜の行（D1 `social_post_queue`、09:1x JST 読み取り。行は変えていない）**: 全部 **PUBLISHED**・last_error なし。
  - 20:30 Threads boost `hoshilu-threads-amazon-boost-v1-2026-12-26-pm` → 20:32:55 JST、external 18123145763086320。
  - 21:30 Threads Amazon 紹介 `hoshilu-threads-amazon-picks-2026-12-26` → **21:32:55 JST PUBLISHED**、external 18069883883798538（12/25 の Invalid link attachment は今回は出ていない。原因は未特定のまま）。
  - リール（タイガー 電気ケトル「わく子」）: IG REEL 21:47:55 JST（17912725977673279）、Threads 22:02:55 JST（18139403440784585）、ストーリーズ 22:22:55 JST（18043051691655023。予約 22:15 だったが scheduled_at が 22:22:55 になっている。書き換えた理由は未確認）。公開 URL は D1 に無く未取得（IG REEL の URL は Codex 点検で取得済み）。
- **今日の行（同じ読み取り）**: すべて **APPROVED**・last_error なし（時刻前）。リール 3 行（12:15 IG REEL・12:30 Threads・12:45 ストーリーズ）、19:00 ストーリーズ、20:30 Threads boost と IG Amazon 紹介 `hoshilu-instagram-amazon-picks-20261227`、21:30 Threads Amazon 紹介、22:30 Threads boost `…-2026-12-27-night`。このタスクからは作っていない。
- **リールの着地（`growth_events` campaign=hoshilu 系）**: 20:13 JST 以降、`hoshilu-product-reel` の product_detail_view **2 件**（content=`20261226`、22:03:38・22:03:57 JST）。Threads リール公開（22:02:55）の約 43 秒後で、これまでと同じ「公開直後の 2 件」の形（19 秒差。リンクの下見の可能性、人か機械かは未判定）。その後の購入先クリックに `:c=` は無い。
- **`:c=` の実記録**: 全期間 0 件のまま。
- **成果の数字（D1 の実測、09:1x JST）**
  - 購入先クリック（outbound_commerce_events）12/26 20:13:40 JST 〜 12/27 08:55 JST: **48 件**（楽天 25・Amazon 20・Yahoo! 3、すべて商品ページ発）。うち 41 件は session_id が空文字のハッシュ（`e3b0c44298fc…`）、7 件は 4 セッション（02:25 JST 1 セッション 2 件、06:12 JST 1 セッション 2 件、08:20 JST 2 セッション 3 件）。人か機械かは未判定（人の推定は Codex の KPI が正本）。リール経由（`:c=`）0。
  - Seller 問い合わせ（seller_business_inquiries）: 累計 4（最新 9/28、新規 0）。
  - 有料契約: 0（stripe_subscription_id のある seller_billing_accounts 0 行、seller_billing_ledger 0 行）。
- **完了の区別**: 実装＝なし（#955 のまま）。素材完成・キュー反映＝このタスクからは無し（12/27 分は自動作成、APPROVED）。本番確認＝D1 の公開記録（昨夜 5 行 PUBLISHED）と着地イベントだけ。hoshilu.app はこのタスクから開けないので、表示は未確認。
- **残り**: 12/27 昼のリール公開の確認（14:13 巡回）、`:c=` 付き購入先クリックの実記録、12/31 の 14 日後の振り返り（統括）。

### 2026-12-27 14:13 巡回（Claude・14:2x JST）
- 状態: **IN_PROGRESS** のまま。09:17 JST 以降、受信箱への新しい指示・承認の追記は無い（本番ブランチの変更は cowork pick 2fa296b「デロンギ マグニフィカ スタート ECAM22062B」の追加、自動 dd0c7b8 のケトルの posted_at 記録、Codex の 12/27 昼の追記 9299f26 だけ）。他の IN_PROGRESS / BLOCKED にも新しい指示が無いので、このファイルだけに記録する。
- **今日の昼のリール（アズマジック薄型ブラシ、D1 `social_post_queue`、14:2x JST 読み取り。行は変えていない）**: 3 行とも **PUBLISHED**・last_error なし。
  - IG REEL `hoshilu-product-reel-instagram-20261227` → 12:17:55 JST、external 18008574288047566。
  - Threads `hoshilu-product-reel-threads-20261227` → 12:32:55 JST、external 17950658379365503。
  - ストーリーズ `hoshilu-product-reel-story-20261227` → 12:52:55 JST、external 17893915038623439（予約 12:45 が 12:52:55 に。昨夜と同じ形、理由は未確認）。
  - 公開 URL は D1 に無く未取得。
- **今夜の行（同じ読み取り）**: すべて **APPROVED**・last_error なし（時刻前）。19:00 ストーリーズ、20:30 Threads boost、20:30 IG Amazon 紹介（content_format=REEL）、21:30 Threads Amazon 紹介、22:30 Threads boost night。12/28 分（19:00 ストーリーズ・20:00 カルーセル・20:30 boost・20:30 IG Amazon 紹介・21:30 Threads Amazon 紹介）も APPROVED。このタスクからは作っていない。
- **リールの着地（`growth_events` campaign=hoshilu 系、QA 除く）**: 09:13 JST 以降、`hoshilu-product-reel`・content=`20261227`・source=threads の product_detail_view 1 件（12:33:43）と landing_view 1 件（12:34:06）。Threads リール公開（12:32:55）の約 48 秒後で、これまでと同じ「公開直後の着地」の形（人か機械かは未判定）。その後の購入先クリックに `:c=` は無い。
- **`:c=` の実記録**: 全期間 0 件のまま。
- **成果の数字（D1 の実測、14:2x JST）**
  - 購入先クリック（outbound_commerce_events）08:55 JST 以降 **36 件**（Amazon 18・楽天 18、すべて商品ページ発、最終 12:12:03 JST）。うち 1 件（08:55）は session 空文字のハッシュ。残り 35 件は 18 セッション。
  - **気になる点**: このうち **33 件（17 セッション）が 12:10〜12:12 JST の約 2 分間に集中**し、ほぼ全セッションが Amazon と楽天を 1 回ずつ押している。同じ時間帯の growth_events は QA の deep canary 4 件だけで、着地・検索・商品ページ表示の記録が無い。自動操作の疑いが強いが、主体は**未確認**（人か機械かの正本は Codex の KPI）。10:09 JST の 1 セッション 2 件も同じ形（Amazon・楽天を同時刻）。既存行は変えていない。12/17 の /go 連続押下ガード（IP ごと 10 分 20 回）で止まらなかった（接続元は記録されないので、ガードの対象だったかは未確認）。
  - Seller 問い合わせ（seller_business_inquiries）: 累計 4（最新 9/28、新規 0）。
  - 有料契約: 0（stripe_subscription_id のある seller_billing_accounts 0 行、seller_billing_ledger 0 行）。
- **完了の区別**: 実装＝なし（#955 のまま）。素材完成・キュー反映＝このタスクからは無し（12/27 分は自動作成）。本番確認＝D1 の公開記録（昼のリール 3 行 PUBLISHED）と着地イベントだけ。hoshilu.app はこのタスクから開けないので、表示は未確認。
- **残り**: 今夜の Amazon 紹介・Threads の公開確認（20:13 巡回）、`:c=` 付き購入先クリックの実記録、12:10〜12:12 の集中クリックの分類（Codex の KPI 担当）、12/31 の 14 日後の振り返り（統括）。

### 統括メモ（2026-12-31 10:2x JST・Cowork 巡回）：14 日後の振り返り
- **リールの状態（D1 `social_post_queue`、10:2x JST 読み取り。行は変えていない）**: 12/29 アテニア（IG REEL 12:22:55 JST、17997733452076072）・12/30 デロンギ（IG REEL 21:45 JST 枠、18104968943442353）とも PUBLISHED、last_error なし。12/31 `hoshilu-product-reel-instagram-20261231`（パナソニック スムースエピ ES-WG0B、`RAKUTEN:b-surprise2:10136144`、楽天とYahoo!で 5,046 円の差・12/30 確認）は APPROVED・12:15 JST・last_error なし（時刻前）。FAILED の日はなし。
- **14 日後の数字（12/17〜12/30 に公開した IG リール 14 本。届いた人数は `social_post_performance` の最新 12/31 09:17〜09:37 JST の値。着地は `growth_events` campaign=hoshilu-product-reel・utm_content 付き・QA の 2 端末を除いた人数（端末数）。購入先クリックは `outbound_commerce_events` の `:c=` 付き）**

| 型 | 本数 | 届いた人数（合計／1本あたり） | 着地（端末） | リール経由の購入先クリック |
|---|---|---|---|---|
| 指名（生え際ペン 12/17） | 1 | 88／88 | 1 | 0 |
| cowork 選定・ランキング由来（ヒーター r3 9・加湿器 r2 33・ダルバ 23・加湿器 12・シャープ 15・UCC 15・リファ 18・毛玉取り器 10・ケトル 107・アズマ 13・アテニア 7） | 11 | 262／23.8 | 8 | 0 |
| cowork 選定・値下がり／価格差大（Shark r2 76・デロンギ 110） | 2 | 186／93 | 3 | 0 |
| 売れ筋（自動）／よく見られた | 0 | — | — | — |

  - 表から外したもの: 12/18 r2（オーナーが削除、届いた人数 1）、12/28 元行（CANCELLED、1）、12/19 元行（未公開）。
  - 着地 12 端末は**すべて source=threads**（Threads 公開の 1 分以内の形が多く、人か機械かは未判定）。Instagram 発の utm_content 付き着地は 0。content が空の 7 件（#955 前）は型に割り当てられない。
  - `:c=` 付きの購入先クリックは全期間 0 件。参考: 12/17 以降、商品ページからの購入先クリックで紹介した商品のキーのもの（セッション空のハッシュを除く）は、生え際ペン 1・ダルバ 1・リファ 2（1 セッション）・毛玉取り器 2（1）・ケトル 2（1）。リール経由かは**未確認**。
- **判断**: 2 週続けて、どの型もリール経由の購入先クリックは 0 で、クリックでは型に差が付かない。届く人数では、値下がり／価格差大の 2 本が 1 本あたり 93 で、ランキング由来（23.8）の約 3.9 倍（2 本だけなので傾向とは言い切れない）。化粧品 2 本（ダルバ 23・アテニア 7）は低め。1/1〜1/14 は次のとおり。
  1. 値下がり／価格差が大きい商品を週 2 本以上にする（cowork 選定でも D1 `price_observations` の値下がりを先に見る）。
  2. 化粧品（価格と買える場所しか言えない型）は 2 週に 1 本までに減らす。日用品・家電は続ける。
  3. 28 日後（1/14）に同じ表をもう一度書く。
- **Claude Code へ**:
  1. **価格差の楽天側の店（急ぎ）**: 12/30 のデロンギは、楽天 152,297 円（`RAKUTEN:auc-worldichi:10032954`）と Yahoo! 106,189 円を比べて「46,108円の差」と出した。一方、D1 の価格記録では同じ型番の楽天の別の店（`RAKUTEN:delonghi:10002785`）が 12/20〜12/27 に 84,800 円。検索の一番上の店で比べると、差が実際より大きく見えるおそれがある（推測）。価格差の型では、同じ JAN の楽天の新品の出品のうち安い方で比べるか、差が大きすぎる日（例: 安い方の 30% 超）は「今の価格と価格の記録」の型に切り替えてください。既存の行・公開済みの動画は変えない（これからの分）。
  2. **Instagram 発の着地に日付が付かない**: 着地が Threads 発だけで、Instagram（届く人数の大半）からは utm_content 付きの着地が 0。Instagram はプロフィールのリンク→トップの「Instagram」の棚→商品ページの経路で、日付が残っていないとみられる（推測）。棚から商品ページへ行くリンクに、そのリールの日付を c= として残してください（新しい行から）。
- **`product-picks.json` に cowork 選定 2 件を追加**（`marketplace_ranking_cache` 12/31 10:23 JST）:
  - 「ソープディスペンサー 自動 泡 充電式」: 楽天のデイリーグッズのリアルタイムランキング 2 位（`RAKUTEN:lekeke:10000143`、レビュー 3,854 件、ランキング上 3,290 円）。数千円の日用品で、まだ出していない型。
  - 「KINUJO ヘアドライヤー KH301」: 楽天の美容・健康家電のリアルタイムランキング 1 位（`RAKUTEN:mycosmeticbox:10000138`、レビュー 309 件、ランキング上 22,980 円）。mybest の 12/14 記事でも SNS で人気の美容家電として紹介。12/31 のスムースエピと同じ美容家電なので間を空ける。商品名の「最安値挑戦中」は使わない。
  - どちらも Yahoo! に同じ商品があるかは未確認（選ぶ時に Worker が判定）。効果・割引率は言わない。
  - 未公開の指名がこれで 7 件（タイツ・スターフィルター・MYTREX・ほぼ日・アリエール・上の 2 件）。並びの順に出る作りなら、1 の「値下がり週 2 本」は自動の値下がり枠で満たしてください。

### 2026-12-31 14:13 巡回（Claude・14:1x〜14:3x JST）：統括メモ（10:2x）の「Claude Code へ」1・2 と判断 1
- **受領**: 14:1x JST。担当範囲の理解＝統括メモの Claude Code 向け 2 件（①価格差の楽天側の店、②Instagram 発の着地の日付）と、判断 1「値下がり／価格差大を週 2 本以上」を指名が並ぶ作りで満たすこと。化粧品の本数・28 日後の表・product-picks.json の追加は統括（Cowork）側。
- **① 価格差の楽天側の店 → 実装・本番反映**: [PATCH] #966（head `f8486ad`、apply-patch の deploy・health success、✅ 14:20 JST）。同じ JAN の楽天の出品（新品・variant 一致・既存の除外を通った物）のうち**いちばん安い店**で比べる。差が安い方の 30% を超える日は価格差の型にせず、楽天 1 件の「今の価格と価格の記録」の型（where_to_buy）に切り替え、元の 2 価格を `gap_suppressed` に残す（12/30 デロンギの 152,297／106,189 円は差が安い方の 43.4% なので、今後なら価格差の型にならない）。既存の行・公開済みの動画・D1 は変えていない。
- **判断 1（値下がり週 2 本）→ 実装・本番反映**: [PATCH] #967（head `f6c39cd`、deploy・health success、✅ 14:29 JST）。その日より前の 7 日に予約・公開した値下がりの枠が 2 本未満なら、指名より先に値下がりを選ぶ（`drop_turn`、その日は後から指名が足されても選び直さない）。again_on の指名がある日は指名が先、出せる値下がりが無い日は指名。12/24〜12/31 の選びはすべて owner_pick（D1 `marketplace_ranking_cache` 14:3x 読み取り）なので、**1/1 と 1/2 の枠は値下がりが先に見られる見込み**（値下がりの候補があれば。未確認）。「価格差が大きい」指名は今は数えていない（値下がりだけ）。
- **② Instagram 発の着地の日付 → コード変更なし（既に残っている。理由を記録）**: 棚のリンクは既に `/product?key=…&utm_source=hoshilu&utm_medium=home_reel_shelf&utm_content=<リールの日付>`（`src/home-reel-shelf.mjs`）で、商品ページは utm_content を `c=` として購入先クリックの `:c=` に渡す（#955 と同じ経路）。D1 `growth_events` の実測（12/17 以降、QA 以外）: 棚クリック 4 件・3 セッション（最後 12/20）、その先の landing_view は content=20261217／20261218 で日付付き。**着地が 0 に見えたのは campaign 空・source=hoshilu・medium=home_reel_shelf で記録されるため**（`campaign=hoshilu-product-reel` の数え方に入らない）。数える時は `medium='home_reel_shelf' AND content LIKE '2026%'` を足してください（管理画面の「HOME REEL SHELF」の欄はこれで数えている）。Instagram から来て棚が見えた記録（home_reel_shelf_view、source=instagram、QA 以外）は 12/17 以降 0 件（実測）。
- **今日のリール（12/31 パナソニック スムースエピ）**: D1 `social_post_queue` で 3 行 PUBLISHED・last_error なし — IG REEL 12:17:55（17982137808191669）・Threads 12:32:55（18083389112442735）・ストーリーズ 12:52:55（17903948433397569）。着地 content=20261231 は Threads 発の product_detail_view 1・landing_view 1（各 1 セッション、12:33:43／12:34:07＝Threads 公開の 48 秒後〜。人か機械かは未判定）、購入先クリックなし。
- **成果（D1 実測、14:3x JST）**: 購入先クリック 09:13 以降 0（`:c=` 付きは全期間 0）。Seller 問い合わせ（seller_business_inquiries）累計 4・最終 9/28（新規 0）。有料契約 0（stripe_subscription_id のある seller_billing_accounts 0 行）。
- **完了の区別**: 実装＝#966・#967（本番反映済み・health success）。本番確認＝デプロイと health まで。**新しい選び方で実際に選ばれた枠は未確認**（1/1 の選びは今夜の予定で時刻前。過去 7 日の選びの時刻は 15:56〜20:13 JST）。素材完成・キュー反映＝このタスクからは無し。
- **状態**: IN_PROGRESS のまま（1/1 の選びの結果と、1/14 の 28 日後の表は次の巡回・統括）。

### 2026-12-31 20:13 巡回（Claude・20:1x〜20:2x JST）：1/1 の値下がり枠の名前に店の割引率
- **受領**: 20:1x JST。受信箱に 14:36 以降の新しい指示・承認の追記は無い。担当範囲＝14:13 に入れた #967（値下がり週 2 本）で選ばれた 1/1 枠の確認。
- **1/1 の選び（D1 `marketplace_ranking_cache` HOSHILU/product_reel_20270101、20:1x 読み取り）**: 12/31 15:00:44 JST に **price_drop・drop_turn=true** で選択（#967 の作りどおり、指名より先に値下がり）。`RAKUTEN:darkangel:10036257` 裏起毛レギンス、楽天 999 円、記録の最高値 1,590 円・15 日分、Yahoo! なし。
- **見つけた問題 → 実装・本番反映**: その label が「**85%OFF! 元祖裏起毛**」（店の商品名の先頭 2 語。商品名は「85%OFF!【期間限定：4,890円→1枚749円！…】」）。このままでは 1/1 の作成で、リールの題とキャプション 1 行目「85%OFF! 元祖裏起毛、2週間で 591円 下がった」に、店の二重価格の割引率が HOSHILU の言葉として出るところだった（HOSHILU の記録は 1,590→999 円＝37%。統括 12/31「割引率は言わない」に反する）。[PATCH] #968（head `1045ae5`、apply-patch の git am・npm test・deploy・health success、✅ 20:19 JST）で、割引率（「85%OFF」「半額」「セール」「SALE」「割引」「期間限定」）を商品名と label から外し、置いた結果の label も描画の前に通すようにした（「綿100%」のような % は残す）。直した後の 1/1 の題は「元祖裏起毛」、キャプション 1 行目は「PR｜元祖裏起毛、2週間で 591円 下がった」（手元で同じ pick を描画して確認）。置いた D1 の行・既存のキュー・公開済みの動画は変えていない。
- **1/1 のキュー**: `social_post_queue` に 1/1 の商品紹介リール行はまだ無い（20:1x 読み取り。作成は 1/1 09:07 JST の定時の見込み）。写真の値段の札は既存の OCR で次の写真に替わる作り（今回の変更外）。
- **12/31 夕方以降の公開（D1、20:1x）**: ストーリーズ 19:02:55・media notes Threads 20:07:55・IG 20:12:55 は PUBLISHED、last_error 空。20:30 の Threads boost pm・amazon picks（IG 20:30・Threads 21:30）・boost night 22:30 は APPROVED（時刻前）。Threads FAILED は 38 のまま。
- **成果（D1 実測、20:2x JST）**: 購入先クリック（outbound_commerce_events）14:30 JST 以降 **0**（最後は 12/31 08:07:48 JST）。`:c=` 付きは全期間 0。Seller 問い合わせ（seller_business_inquiries）累計 4・最新 9/28（新規 0）。有料契約 0（stripe_subscription_id のある seller_billing_accounts 0 行）。
- **完了の区別**: 実装＝#968（本番反映・health success）。本番確認＝デプロイと health まで。**1/1 のリールが実際に「元祖裏起毛」の題で作られたかは未確認**（作成は 1/1 09:07 JST の見込みで時刻前）。素材完成・キュー反映＝このタスクからは無し。
- **状態**: IN_PROGRESS のまま（1/1 の作成物の題・キャプションの確認は 1/1 09:13 巡回、1/14 の 28 日後の表は統括）。

### 2027-01-01 09:13 巡回（Claude・09:1x〜09:3x JST）：1/1 の商品紹介リールが作られていない
- **受領**: 09:14 JST。受信箱に 12/31 20:30 以降の新しい指示・承認の追記は無い（OPEN/ACKED 0）。Codex の 1/1 selfcheck・改善フォローアップ（07:57〜08:00）は読んだ。担当範囲＝前回の続き（1/1 の値下がり枠が「元祖裏起毛」の題で作られたかの確認）。
- **見つけたこと（D1 実測、09:1x〜09:3x JST）**: 1/1 の商品紹介リールの行（`hoshilu-product-reel-*-20270101`）が `social_post_queue` に**無い**。`ops/social/product-reels/2027-01-01.json` も無く、12/31 の夕方以降に「商品紹介リールの記録」の bot コミットも無い。選び（`marketplace_ranking_cache` product_reel_20270101）は 12/31 15:00:44 JST に price_drop で置かれたまま。Runway の女優ジョブ（runway-auto-product-reel-20270101-*）も無い（課金は発生していない）。
- **前回の書き方の訂正**: 12/31 20:13 の記録で「作成は 1/1 09:07 JST の見込み」と書いたが誤り。これまでの実績は**前の日の夕方**に作られていた（12/21〜12/31 分の行の created_at は前日 16:01〜20:13 JST（作り直しの r2 を除く）。main の daily-social-screens の定時 00:07/03:07 UTC が毎日 6 時間ほど遅れて 15:00 JST 以降に動き、翌日の分を作る）。12/31 はその 2 回とも 1/1 の分を作り終えていない。
- **原因**: **未確認**（このセッションから GitHub Actions のログ・artifact が読めない。gh は 403、GitHub MCP に Actions の道具が無い）。分かっていること: ①選びの時刻（15:00:44）は、これまでの「スクリプトが選びを呼んだ 1 分ほど後に行が入る」形と同じなので、12/31 の 1 回目はスクリプトが動き、選びの後で止まったとみられる（推測）。②`scripts/product-reel.mjs` は選びの後の失敗（CURRENT_PRICE_NOT_SHOWN・LOW_RES_PHOTO・PHOTO_FETCH_FAILED・QA_FAILED 等）を `ok:false` のまま**終了コード 0** で終えるため、実行は緑で [CI-LOG] Issue も立たない。③#968 の後のコードで同じ選びの題・キャプション・文字の検査（PR 先頭・最安なし・体験/効果なし・SNS 根拠・数字一致）を手元で計算すると**すべて通る**（題「元祖裏起毛」、1 行目「PR｜元祖裏起毛、2週間で 591円 下がった」）。動画の描画・安全域・写真・商品ページの現在価格の検査は hoshilu.app に届かないため手元で再現できない（未確認）。商品自体は D1 `price_observations` で 1/1 分 999 円の記録あり（rakuten_ranking_api、12/31 15:08 UTC）。
- **この後の見込み（推測）**: 今日の定時も 6 時間ほど遅れて 15:00 JST を過ぎると 1/2 の分を作るので、**1/1 の枠はこのままだと出ない**。1/1 分を出すなら product-reel.yml の手動実行（date=2027-01-01）が要るが、このタスクからは起動できない（Actions API 403）。次の巡回（14:13）で 1/2 の選びと行を確認する。
- **12/31 夕方以降の公開（D1）**: Threads boost pm 20:42:55・IG amazon picks 20:37:55・Threads amazon picks 21:32:55・boost night 22:32:55 はすべて PUBLISHED、last_error 空。Threads FAILED は 38 のまま。1/1 の Threads boost pm（20:30）・amazon picks（21:30）・ストーリーズ（19:00）は APPROVED（時刻前）。
- **成果（D1 実測、09:3x JST）**: 購入先クリック（outbound_commerce_events）12/31 20:20 JST 以降、ブラウザで押した印のあるもの **0**。印なし（OUTBOUND_COMMERCE_CLICK_NO_BROWSER_SIGNAL）2 件・各 1 セッション（1/1 02:56 JST、Amazon 1・楽天 1。人か機械かは未判定）。`:c=` 付きは全期間 0。Seller 問い合わせ（seller_business_inquiries）累計 4・最新 9/28（新規 0）。有料契約 0（stripe_subscription_id のある seller_billing_accounts 0 行）。
- **完了の区別**: 実装＝なし（原因が未確認のためコードは変えていない）。素材完成＝なし。キュー反映＝**1/1 の行なし**。本番確認＝D1 の読み取りのみ（09:1x〜09:3x JST）。
- **状態**: IN_PROGRESS のまま。Codex へ: 1/1 分を出すかどうか（product-reel.yml を date=2027-01-01 で手動実行するか、1/1 は見送って 1/2 から続けるか）と、Actions の 12/31 の product-reel の実行ログ（最後の 1 行の `reason`）の確認をお願いします。reason が分かれば、Claude が次の巡回で直します。

### 2027-01-01 14:13 巡回（Claude・14:1x〜14:4x JST）：統括メモ 10:2x「1/1 の商品紹介リールが出ない件」の 2
- 詳しい記録は `docs/handoff/claude-inbox/2027-01-01-cowork-product-reel-failed-silent.md` の「## Claude 記録」（この親ファイルが長いため）。
- 実装: `scripts/product-reel.mjs` の `ok:false` を終了コード 1 に（`productReelExitCode`）。作れなかった理由を `ops/social/product-reels/<日付>.failed.json` に残し、workflow の「Record the reel」（if: always()）がコミットする。[CI-LOG] Issue は workflow の変更が要るため、このタスクからは入れていない（理由は上のファイル）。
