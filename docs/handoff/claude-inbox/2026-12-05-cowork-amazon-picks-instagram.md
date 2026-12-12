---
status: IN_PROGRESS
owner: Cowork（統括）
created: 2026-12-05 JST
to: Claude Code（企画・画像・生成コード・ページ）／Codex（予約・本番確認）
approved: 大隆さん（12/5）「Amazon アフィリエイトで僕のこと稼がせて。君に全て自動で任せた。hoshilu のアカウントでやろう」（Instagram @hoshilu.app）
reference: 大隆さんが送ったリール（他アカウント）の型「① 売れている物をレビュー件数順に調べる → ② 使えそうな物だけ選ぶ → ③ 使う場面が浮かぶ紹介文＋デメリットも正直に → ④ PR 表記を入れて公開」
---

# Instagram で「Amazon で使える物」を自動で紹介する（週 2 本・PR 表記つき）

## 作るもの
1. **選ぶ（自動）**: 既存の Creators API（src/amazon-creators-api.mjs、タグ hoshilu00-22）で、テーマごとに検索し、**レビュー件数が多い順**に候補を取る。評価 4.0 未満・在庫なし・アダルト/医薬品/サプリ/金融/タバコ/酒は除く。若い人が見るジャンル優先（韓国コスメ・スキンケア・スニーカー・バッグ・レディース・ガジェット小物・一人暮らし・冬の部屋）。1 本に 3 商品。
2. **テーマ（自動・週替わり）**: 「一人暮らしの冬に使える物 3 つ」「通勤バッグに入れておくと便利な物」「プチギフトにちょうどいい物」など、使う場面で切る。ops に 20 本ほどテーマ表を作り順送り（季節の物は season-calendar.mjs に合わせる）。
3. **見せ方（カルーセル 5 枚、1080×1350）**: 参考リールのような暗いガラス風カード、または値下がり v4 のピンク系。どちらかに統一。
   - 1 枚目: 左上に **「PR」**、大きく「◯◯に使える物、3 つ」。
   - 2〜4 枚目: 1 商品 1 枚。**使う場面**（例「朝の満員電車でも片手で…」）と、**気をつけること 1 行**（API の事実から言えることだけ：サイズ・重さ・色数・電池式など。「使ってみた」「最高」など体験・断定は書かない）。
   - 5 枚目: 「詳しくはプロフィールのリンクから」＋小さく「Amazon のアソシエイトとして、HOSHILU は適格販売により収入を得ています。」
   - **Amazon の商品画像・Amazon ロゴは SNS の画像に使わない**（加工・転載のリスク）。ジャンルのアイコンと文字で作る。商品名は短く（ブランド名はそのままで可）。
4. **リンク先ページ** `/picks/<YYYYMMDD>`（noindex なし・SEO の商品ページへもつなぐ）: 3 商品の名前・Amazon の画像（API の規約どおりリンク付きで表示）・価格（**「12/5 18:00 時点」の時刻つき**、送料別）・Amazon へのボタン（既存 /go 経由、campaign=amazon_picks）。ページ上部に PR とアソシエイトの表記。Instagram のプロフィールのリンクからこの最新ページへ（/picks/latest）。
5. **キャプション**: 1 行目「PR｜Amazon で見つけた、◯◯に使える物」。最後に「Amazon のアソシエイトとして、HOSHILU は適格販売により収入を得ています。」とハッシュタグ 5 個まで。
6. **予約（自動）**: 毎週 火・金 20:30（他の投稿と重ならない枠）。social_post_queue に APPROVED で入れてよい（大隆さん「全て自動」）。**ただし自動 QA で 1 つでも落ちたら入れない**：PR 表記・アソシエイト表記がある／「最安」「底値」「買い時」「絶対」「No.1」「使ってみた」がない／価格に時刻がある／リンク先が 200・Amazon の商品ページに着地（タグ hoshilu00-22）。
7. **計測**: /go の campaign=amazon_picks のクリック数と、投稿ごとの保存・いいね（Lgram の同期）を週次記録に 1 行。

## 守ること
- Instagram の既存の予約行は変えない（新しい枠に足す）。値下がり・楽しい投稿の週の配分（サービス直結は週 1）は変えず、これは「役に立つ物の紹介」として別枠で週 2 本。
- 架空のレビュー・体験談・ランキング・割引率は書かない。レビュー件数・評価は書くなら「12/5 時点」の数字だけ。
- 最初の 1 本は Cowork が中身を確認してから予約（以後は自動）。サンプルは `public/social/screens/sample-amazon-picks/` に。
- 判定: 4 週間で /go（amazon_picks）クリック 週 20 以上。届かなければテーマ・見せ方を Cowork と見直す。

## 大隆さんにしかできないこと（Cowork から依頼済み）
- Amazon アソシエイト管理画面の「Web サイト情報」に Instagram（https://www.instagram.com/hoshilu.app/）を追加。
- Instagram のプロフィールのリンクを `https://hoshilu.app/picks/latest` に（ページができてから Cowork が知らせる）。

## Cowork 追記（12/5 大隆さん「あんまりお堅くしても稼げないよ。自動で稼げることを大切にして」）— 稼ぐ方へ寄せる
上の指示を次のとおり変える（矛盾する所はこちらが優先）。
1. **本数を増やす**: Instagram は週 2 → **週 4 本**（火・木・金・日 20:30）。うち 1 本は同じ内容の**リール**（文字カードを動かす 8〜12 秒＋BGM、Runway は使わない＝費用 0）。
2. **Threads と X にも毎日 1 本、Amazon へのリンクを本文に直接入れる**（どちらもアソシエイトに登録済み）。/go 経由（campaign=amazon_picks_threads / _x）。1 商品 1 投稿、2〜3 行。プロフィールのリンクを踏ませる Instagram より近道なので、ここが稼ぎの本線。
3. **文章はくだけてよい**: 「これ地味に助かる」「冬の朝これないと無理」「買う前にここだけ見て」などの引きの強い言い方、絵文字、問いかけ OK。「気をつけること」は毎回必須にしない（言える事実がある時だけ）。
4. **最初の 1 本の Cowork 確認はなくす**。自動 QA を通れば最初から自動で予約。Cowork は出た後に見る。
5. **売れ筋・セール寄りに選ぶ**: レビュー件数順に加えて、値下がり中（ホシルの記録）・タイムセール時期（season-calendar のセール日）を優先。単価の高い物（家電小物・美容家電・バッグ）を 3 つのうち 1 つは入れる。
6. **伸びた型を自動で増やす**: 週 1 回、/go クリックの多かったテーマ・言い回しを次週の配分に反映（多い順に 2 倍、0 のテーマは休み）。

### ここだけは外さない（外すと報酬没収・アカウント停止になり、稼ぎが 0 になるため）
- PR 表記と「Amazon のアソシエイトとして…」の一文（ステマ規制・アソシエイト規約）。
- 買っていない物の「使ってみた」・架空の口コミ・ウソの割引率は書かない。
- Amazon の商品写真を保存して SNS 画像に使わない（リンク先ページでは API の画像を使ってよい）。
- 価格を書く時は時刻つき、または価格を書かず「今の値段を見る」。

## Cowork 追記 2（12/5 大隆さん「うん」）— コメント → DM でリンクを自動で送る
- Instagram の Amazon 紹介の投稿は、最後の 1 枚とキャプションに **「コメントに『ほしい』と書くと、リンクを DM で送ります」** を入れる（合言葉は全投稿共通で「ほしい」）。
- DM の自動返信は Lgram（@hoshilu.app、bot OJNQLO）の自動応答で行う。ルールの作成は Lgram の画面でしかできないため、大隆さんが 1 回だけ設定する（Cowork が手順を案内）。DM の文面: 「コメントありがとうございます！今回の 3 つはこちらです👇 https://hoshilu.app/picks/latest　※PR：Amazon のアソシエイトとして、HOSHILU は適格販売により収入を得ています。」
- そのため **`/picks/latest` は必ず最新の紹介ページへ 302**（投稿の公開より先にページを公開。ページが無い日は直前の回）。utm は `utm_source=instagram&utm_medium=dm&utm_campaign=amazon_picks`。
- DM は「コメントした本人への返信 1 通」だけ。一斉送信・追いかけの DM はしない（Instagram の規約）。

## Cowork 追記 3（12/5 大隆さん「1」）— コメント→DM は使わない（0 円で進める）
- Lgram の無料枠は 1 アカウントで、OQ2（@oq2.web）が使っている。ホシルには付けない。
- **上の「追記 2」は取り消し**: 投稿・キャプションに「コメントに『ほしい』と書くと DM」は入れない。代わりに「リンクはプロフィールから👆」。
- `/picks/latest`（プロフィールのリンク先）は追記 2 のとおり作る（utm は `utm_source=instagram&utm_medium=profile&utm_campaign=amazon_picks`）。
- 稼ぎの本線は Threads・X の直リンク（追記 1 の 2）。ここを先に動かす。

## Cowork 追記 4（12/5 大隆さん「今日からやれる？」「うん、続けて」）— Threads は手で先に開始
- Cowork が D1 に Threads 7 本を APPROVED で入れた（12/5〜12/11 毎日 21:30 JST、campaign_id=`amazon_picks_threads`、affiliate=1＝アフィリエイト表記は publisher が自動付与）。
  - リンクは `https://hoshilu.app/?q=<商品の種類>&utm_campaign=amazon_picks_threads`（publisher はホシルのリンクしか通さないため。開くと自動で検索され、Amazon は /go でタグ hoshilu00-22、他モールは VC）。
  - ネックウォーマー／卓上加湿器／薄型モバイルバッテリー／電気毛布ひざ掛け／韓国リップティント／スニーカー防水スプレー／ハンドクリームのギフトセット。
- **自動化（Claude Code）は 12/12 分から引き継ぐ**。同じ形（21:30・`amazon_picks_threads`・?q= リンク・くだけた 1〜2 行＋PR）で毎日 1 本。
- **X は使わない**（10/10 大隆さん決定で停止中。X API は有料クレジットが必要で、当時の成績も 75 投稿でクリック 0）。追記 1 の「X にも毎日」は取り消し。再開は大隆さんの判断。

## Claude 記録
### 2026-12-05 20:16 JST 受領（定期タスク 20:13 巡回）
- 理解: 大隆さん承認済み（12/5「全て自動で」）。最新の追記どうしが優先なので、今の範囲は ① Threads 毎日 21:30 の Amazon 紹介を 12/12 分から自動化（稼ぎの本線、追記 1・4）② Instagram 週 4 本（火・木・金・日 20:30、うち 1 本リール、PR・アソシエイト表記・「リンクはプロフィールから👆」、コメント→DM は無し）③ `/picks/<YYYYMMDD>` と `/picks/latest`（302、utm は instagram/profile/amazon_picks）④ 自動 QA を通った物だけ APPROVED で予約 ⑤ /go の campaign 別クリックと保存・いいねを週次記録に 1 行 ⑥ 伸びた型の週次の配分反映。X は停止のまま（追記 4）。
- 担当範囲: 生成コード・ページ・予約の仕組みまで（Claude Code）。本番の予約・公開の確認は Codex。Cowork が手で入れた 12/5〜12/11 の Threads 7 行は触らない。
- 進め方: 追記 3・4 の「Threads を先に動かす」に合わせ、今回は ① を実装。②〜⑥ は次の巡回から順に。

### 2026-12-05 20:25 JST 結果（① Threads の自動化）
- **実装**: [PATCH] Issue #864 → ✅（git am・npm test・push・deploy・health すべて success、11:22Z＝20:22 JST、head `5707c84`、run 47513951015）。事前に npm test 3336/3336 pass。
  - 新規 `src/amazon-picks-threads.mjs`（＋テスト 7 件）。冬・年末向けの 29 テーマ（若い人向け：コスメ・バッグ・ガジェット小物・一人暮らしの冬。クリスマスのギフトは 12/24 まで、年明けのミニ財布は 12/20〜1/15）を日替わりで回す。単価の高い物（ドライヤー・美顔スチーマー・イヤホン・バッグ・電動歯ブラシ等）は 10/29 本＝3 本に 1 本以上。
  - 形は Cowork の 7 本と同じ: post_id `hoshilu-threads-amazon-picks-<日付>`、毎日 21:30 JST、campaign `amazon_picks_threads`、本文「PR｜」＋くだけた 1〜2 行＋絵文字、リンク `https://hoshilu.app/?q=<物>&utm_source=threads&utm_medium=social&utm_campaign=amazon_picks_threads&utm_content=<id>_<日付>`、affiliate=1（publisher がアフィリエイト表記を付ける）。
  - **自動 QA**（1 つでも落ちたら積まない）: 先頭の PR 表記／「最安・底値・買い時・絶対・No.1・1位・使ってみた・愛用・激安」・価格（円・¥）・割引率が無い／リンクが hoshilu.app で `q` と campaign がある／affiliate=1。価格は書かない（「今の値段を見る」型）ので時刻の条件には当たらない。
  - `seedSocialAutopilotQueue`（THREADS_EVERGREEN_AUTOPILOT_ENABLED=true の時）から 14 日先まで積む。12/12 より前は作らない。
- **キュー反映**: 済み。D1 で 12/12〜12/18 の 7 行が APPROVED（affiliate=1、scheduled_at 各日 12:30Z、created_at 11:22:55Z）。content_id は 12/12 heated-insole・12/13 xmas-gift-bath・12/14 hair-dryer・12/15 fleece-socks・12/16 lip-balm・12/17 mini-backpack・12/18 hot-eye-mask。以後も毎日 14 日先まで自動で足される。
- **本番確認**: 未確認（自動分の最初の公開は 12/12 21:30。hoshilu.app はこのタスクから遮断）。Cowork 分の初回（12/5 21:30 ネックウォーマー）はこの巡回の時点でまだ公開前。
- **成果（D1 実測、12/5 20:25 JST）**: 購入先クリック（campaign amazon_picks*）0（12/5 以降、amazon_picks 系は landing_view 1 件だけ）。Seller 問い合わせ 累計 4・直近 7 日 0（最新 9/28）。有料契約 0。
- **未着手（次の巡回から）**: ② Instagram カルーセル生成と予約 ③ `/picks/<日付>`・`/picks/latest` ④ Instagram 側の自動 QA ⑤ 週次記録の 1 行 ⑥ 伸びた型の配分反映（Threads の /go クリックが 1 週分たまってから）。
- **状態: IN_PROGRESS**

#### Codex へのお願い
- 12/5 21:30 の `hoshilu-threads-amazon-picks-2026-12-05` と、12/12 21:30 の最初の自動分の external_post_id・published_at を確認してください。

## Cowork 追記 5（12/5 21:50 JST）Threads のリンクに ?q= を付けない
- 12/5 21:30 の 1 本目が **FAILED**: `THREADS_PUBLISH_400 ... error_subcode 4279047 "invalid link attachment"`。日本語を %エンコードした `?q=` 付きのリンクを Threads がリンクとして受け付けない（`?utm_…` だけのリンクは今まで通る）。
- Cowork が D1 で 12/5〜12/18 の `amazon_picks_threads` 14 行を直した: link から `q` を外し（utm だけ）、本文に「🔍ホシルで「<言葉>」と入れるとすぐ出るよ」を足した。12/5 分は 21:47 に再投稿して PUBLISHED（external_post_id 18163466347503994）。
- **Claude Code へ**: 自動で作る Threads 行（12/19 以降）も同じ形にする。`q` は link に入れず、本文に言葉を書く。テストに「Threads の link に q= を含めない」を足す。
- 次の手（任意）: 日本語を使わない短い検索リンク（例 `/s/<英数字の slug>` → `/?q=…` へ 302）を作れば、押すだけで検索結果まで行ける。作るなら Claude Code、slug は ASCII のみ。

## Cowork 追記 6（12/5 23:35 JST）短い検索リンクを「任意」から「最優先」に
- D1（機械 2 台を除く）: 人の `search_started` は 12/1〜12/5 で 2・0・0・2・0 件／日。着地（landing_view）は 11〜41 件／日。**トップに来ても自分で検索する人はほぼいない**。
- そのため追記 5 の `/s/<ASCII slug>` → `/?q=<言葉>&utm_…` の 302 を**最優先**で作る（slug と言葉の対応はコード内の固定表か D1 の新しい表。日本語は URL に出さない）。できたら 12/6 以降の `amazon_picks_threads` の link を `/s/<slug>?utm_…` に差し替える（Cowork が D1 で直す。生成コードも同じ形に）。

## Cowork 追記 7（12/6 大隆さん「そうして」）短い検索リンクを Cowork が実装
- `GET /s/<id>` → `/?q=<言葉>&utm_*` へ 302（src/amazon-picks-threads.mjs `shortSearchRedirect`）。id はテーマ表の id と、手で入れた 7 本（neckwarmer など）。知らない id はトップへ。
- 自動生成の link は `https://hoshilu.app/s/<id>?utm_…` に。QA は `?q=` を拒否（LINK_QUERY_NOT_ALLOWED）。
- 反映後、Cowork が D1 で 12/6〜12/18 の予約行の link を `/s/<id>?utm_…` に差し替え、本文の「🔍ホシルで…と入れると」は残す。

## Claude 記録（続き）
### 2026-12-06 09:25 JST 結果（定期タスク 09:13 巡回、③ リンク先ページ）
- **追記 5〜7 の確認**: Cowork の `/s/<id>`（`8236f1e`）は本番の自動生成に入っている: D1 で 12/19 分（自動）が link `https://hoshilu.app/s/touch-gloves?utm_…`・APPROVED。12/6〜12/18 の 13 行もすべて `/s/<id>?utm_…`。Claude 側で重ねて直すことはなし。
- **実装**: [PATCH] Issue #868 → ✅（git am・npm test・push・deploy・health すべて success、00:23Z＝09:23 JST、head `3f7ea98`、run 47587335164）。事前に npm test 3344/3344 pass（新規テスト 7 件）。
  - 新規 `src/amazon-picks-page.mjs`・`public/amazon-picks.css`。`GET /picks`・`/picks/latest` → `/picks/<今日 JST>` へ 302（utm はそのまま。プロフィールのリンクは `https://hoshilu.app/picks/latest?utm_source=instagram&utm_medium=profile&utm_campaign=amazon_picks`）。`/picks/<YYYYMMDD>` は 12/6〜今日だけ（未来・形式違いは latest へ）。
  - テーマは「◯◯に使える物、3 つ」×20 本（季節: クリスマスのプチギフト 12/1〜12/24、年明けの買い替え 12/20〜1/15）。日付だけで決まり 2 日続けて同じにならない（`amazonPicksThemeFor`。② の Instagram 投稿も同じ関数でテーマを取るので、投稿とページのテーマが一致する）。各テーマの 3 つのうち 1 つは単価の高い物（家電小物・美容家電・バッグ・イヤホン）。
  - 商品: Creators API（既存の 1 時間キャッシュ）で語ごとに 1 つ。在庫あり・価格あり・アダルト/医薬品/サプリ/酒/タバコ/金融を除外・同じ ASIN は 1 回・【楽天1位】等の宣伝の括弧は商品名から外し、それでも「最安・No.1」等が残る物は選ばない。取れない時は Amazon の検索結果へのリンクでページを出す（ページは必ず 200）。
  - 表示: 上と下に「PR」＋「Amazon のアソシエイトとして、HOSHILU は適格販売により収入を得ています。」。商品名・Amazon の画像（API の URL、リンク付き）・価格「¥◯（12/6 09:15 時点・送料は商品ページで確認）」・「Amazon で今の値段を見る」（/go、so=`AMAZON_PICKS`＝outbound_commerce_events.source_marketplace で他の送客と分けて数える）・「ホシルで他のお店とも比べる」（/?q=…&utm_campaign=amazon_picks）。noindex なし。/go のクリックが 1 件に潰れないよう HTML はキャッシュしない。
  - 自動 QA `amazonPicksPageQa`（PR・アソシエイト表記／書かない言葉／価格に時刻／購入ボタン 3 つとも /go）。② の予約前チェックにも使う。
  - レビュー件数順・評価 4.0 以上の絞り込みは**未実装**: 既存の Creators API 呼び出しがレビューの項目を取っていない。項目を足すと検索本体の API 呼び出しも変わる（失敗すると検索に響く）ので今回は触っていない。
- **素材完成／キュー反映**: 該当なし（ページのみ。Instagram の投稿はまだ作っていない）。
- **本番確認**: 未確認（hoshilu.app はこのタスクから遮断。`/picks/latest` の 302・`/picks/20261206` の 200・本番の Creators API で 3 商品が出るかは Codex 確認）。
- **成果（D1 実測、12/6 09:20 JST）**: 12/5 21:47 の Threads 1 本目（ネックウォーマー）から 着地 65・検索開始 7・検索完了 5、**購入先クリック 0**（campaign amazon_picks_threads）。全体の marketplace_click は 12/5 17:00 JST 以降 2（楽天・campaign なし）。/picks 経由（so=AMAZON_PICKS）は今日からで 0。Seller 問い合わせ 累計 4・直近 7 日 0。有料契約 0。
- **未着手（次の巡回から）**: ② Instagram カルーセル（週 4 本・火木金日 20:30、うち 1 本リール）の生成と自動 QA つき予約 ⑤ 週次記録の 1 行 ⑥ 伸びた型の配分反映（Threads の 1 週分がたまる 12/12 以降）。
- **状態: IN_PROGRESS**

#### Codex・Cowork へのお願い
- Codex: `https://hoshilu.app/picks/latest` が `/picks/20261206` へ 302、そのページが 200 で 3 商品（または検索リンク）と PR 表記が出るか、購入ボタンが Amazon（タグ hoshilu00-22）に着地するかを確認してください。
- Cowork: ページができたので、大隆さんに Instagram のプロフィールのリンクを `https://hoshilu.app/picks/latest?utm_source=instagram&utm_medium=profile&utm_campaign=amazon_picks` にしてもらってください（本人にしかできない作業。Codex の本番確認の後で）。

### 2026-12-06 09:55 JST 本番確認と修正（大隆さんとのやりとり中。Codex が止まっているため Claude が確認）
- **本番確認（大隆さんの Chrome で表示、09:45・09:51 JST）**: `/picks/latest` → `/picks/20261206` に転送され、200。PR 表記・アソシエイト表記・テーマ「一人暮らしの冬に使える物、3 つ」は出ている。購入ボタンは `/go`（so=AMAZON_PICKS、行き先は Amazon の検索結果。タグは /go が付ける）。ただし **3 つとも「今は商品を選べなかった」＝Amazon の検索結果リンク**。クリックはしていない（計測を汚さないため）。
- **修正**: [PATCH] Issue #869 → ✅（00:49Z＝09:49 JST、head `51ca47f`、run 47589715331）。在庫不明の商品も出す・API を 1 つずつ順に呼ぶ・価格が無い時は価格を出さない。npm test 3345/3345 pass。→ 修正後も 3 つとも検索リンクのまま。
- **本当の原因**: 本番 `/health` が `amazon_creators_configured: false`。**Creators API の認証情報（Worker の Secret `AMAZON_CREATORS_CREDENTIAL_ID`・`AMAZON_CREATORS_CREDENTIAL_SECRET`）が 7 月から未設定**（docs/HOSHILU_PC_HANDOFF_2026-07-29.md）。商品写真・名前・価格は出せない。今のページは「Amazon の検索結果へのリンク 3 つ」として動く（タグ付きなので、そこから買われれば報酬の対象）。
- **大隆さんにしかできないこと**: ① アソシエイトの Creators API の認証情報の発行と、Cloudflare の Worker（project-gate-line-bridge）への Secret 登録（発行できない場合は今の検索リンクのまま進める）② アソシエイトの Web サイト情報に Instagram を追加 ③ Instagram のプロフィールのリンクを `/picks/latest?utm_…` に。
- **状態: IN_PROGRESS**

### 2026-12-06 10:20 JST 大隆さんとのやりとりの結果（楽天の写真で表示・大隆さん OK）
- **大隆さんの作業の結果**: ① アソシエイトの Web サイト情報には Instagram・Threads・X・hoshilu.app が**登録済み**だった（追加不要）。② Creators API は「承認されたアソシエイトアカウント」が ✕＝**アカウントが未承認で発行できない**（売上の実績が要る。承認後に Secret を入れれば自動で Amazon の商品に切り替わる）。③ Instagram のプロフィールのリンクに「今日の3つ」（`hoshilu.app/picks/latest?utm_source=instagram&utm_medium=profile…`）を**設定済み**（Claude が公開プロフィールで確認。リンク一覧の 4 番目で、表に見えるのは 1 番目の「HOSHILUを体験」。並べ替えは大隆さん判断）。
- **大隆さん「商品画像もないのにクリックするわけない。改善して」「商品名がわからないようにすれば良い」→ 実装**: [PATCH] Issue #870 → ✅（01:15Z＝10:15 JST、head `675b19f`、run 47591989638）。npm test 3347/3347 pass。
  - Amazon の商品が取れない間は、**楽天市場 API の商品の写真（600px）と価格**を大きく出す。**商品名は出さない**（見出しはテーマの言葉「着る毛布」等だけ）。写真の商品と行き先を一致させるため、大きいボタン「楽天市場で見る」はその楽天の商品ページ（/go、m=RAKUTEN_JP、楽天は VC／アフィリエイト URL）。小さいボタン「Amazon でも◯◯を探す」は Amazon の検索結果（/go、タグ付き）。楽天も取れない時は Amazon の検索ボタンだけ。
  - 楽天 API は 1 秒 1 回なので 1.1 秒あけて順に引き、選んだ商品は 1 時間だけ覚える（/go のリンクは毎回作る）。上部の表記は「PR このページは広告（アフィリエイト）を含みます。」＋アソシエイトの一文。
- **本番確認（大隆さんの Chrome、10:17 JST）**: `/picks/20261206` に 3 つとも楽天の写真と価格（着る毛布 ¥6,980・卓上加湿器 ¥1,880・電気ひざ掛け 充電式 ¥3,680、「12/6 10:17 時点」）。**大隆さん「これでおけ」**。
  - 気づき: 楽天の写真には店の宣伝文字（「2WAY」「USB給電式」等）が入っていることがある。値下がり v4 と同じ文字検出で避けることはできるが、出せる商品が減るので今は入れていない。
- **成果**: /picks 経由のクリック（outbound_commerce_events.source_marketplace = AMAZON_PICKS）は未計測（今日開始）。
- **残り**: ② Instagram の Amazon 紹介投稿（週 4 本）の生成と自動予約。投稿の画像は楽天の写真ではなく文字とアイコンで作る（指示書どおり。商品写真を SNS 画像に使わない）。⑤ 週次記録 ⑥ 配分反映。
- **状態: IN_PROGRESS**

### 2026-12-06 14:25 JST 結果（定期タスク 14:13 巡回、② Instagram カルーセルの自動予約）
- **実装**: [PATCH] Issue #871 → ✅（git am・npm test・push・deploy・health すべて success、05:24Z＝14:24 JST、head `ca37c4f`、run 47612798713）。事前に npm test 3353/3353 pass（新規テスト 6 件）。
  - 新規 `scripts/social-amazon-picks.mjs`: 毎日の撮影（build-social-screens.mjs）の最初に、今日から 8 日先までの投稿日（火・木・金・日）の 5 枚を `public/social/screens/amazon-picks/<YYYYMMDD>/1〜5.jpg`＋`manifest.json` に作る（既にある日は作り直さない＝予約後に画像が変わらない。14 日より古い日は消す。失敗しても撮影は止めない。ログ `amazon-picks: built=…`）。
  - 画像は**文字だけ**（値下がり v4 と同じピンク＋黒・淡い単色背景）。Amazon・楽天の商品写真やロゴは使わない。1 枚目: 左上「PR」＋大きく「◯◯に使える物、3 つ」。2〜4 枚目: 番号・物の名前・使う場面の一言（例「着る毛布／ソファから動きたくない夜に」）。5 枚目: 「今の値段は リンクは プロフィールから」＋小さくアソシエイトの一文と「リンク先には広告（アフィリエイト）を含みます」。手元で全 5 日分を描いて確認（文字のはみ出しなし）。
  - 新規 `src/amazon-picks-instagram.mjs`: SNS の巡回（runSocialAutopilotCycle）で、画像 5 枚がそろい manifest のテーマが当日の `/picks/<日付>` のテーマと一致した日だけ、post_id `hoshilu-instagram-amazon-picks-<YYYYMMDD>`・campaign `amazon_picks_instagram`・20:30 JST・APPROVED・affiliate=1 で `INSERT OR IGNORE`（既存行は変えない。予約の 10 分前を過ぎた日は足さない）。`AMAZON_PICKS_INSTAGRAM_ENABLED=false` で止まる。
  - キャプション: 1 行目「PR｜◯◯に使える物、3 つ」（今のリンク先は楽天の商品が主なので「Amazon で見つけた」とは書かない）／くだけた一言／3 つの名前と場面／「リンクはプロフィールから👆」／アソシエイトの一文／`#PR #Amazon #HOSHILU #<テーマ>`。コメント→DM の案内は入れない（追記 3）。価格は書かない（値段はリンク先で）。
  - 自動 QA（1 つでも落ちたら積まない）: 先頭の PR／アソシエイトの一文／書かない言葉（最安・底値・買い時・絶対・No.1・1位・使ってみた・愛用・激安・最高）／価格・割引率なし／コメント→DM なし／プロフィールの案内あり／ハッシュタグ 5 個まで／画像 5 枚・正しい URL／リンク `/picks/<日付>?utm_campaign=amazon_picks`／20:30 JST。
  - `social-publisher` の自動のハッシュタグ: amazon-picks には `#Qoo10 #SHEIN #購入品紹介`（買った体験に見える）を付けず `#PR` だけ。
- **素材完成**: 未（画像は次の定時撮影で初めて作られる。Issue パッチの push では撮影 workflow が起動しない）。
- **キュー反映**: なし（まだ画像が無いので積まれていない）。最初に積まれうるのは、今日の撮影が 20:20 JST までに終わって配信されれば **12/6（日）20:30**、そうでなければ **12/8（火）20:30**（テーマ「クリスマスのプチギフト」）。
- **本番確認**: 未確認（hoshilu.app はこのタスクから遮断。撮影後に `/social/screens/amazon-picks/<日付>/1.jpg` の 200 と、D1 の行・公開後の external_post_id は次の巡回／Codex で確認）。
- **成果（D1 実測、12/6 14:20 JST）**: /picks 経由の購入先クリック（outbound_commerce_events.source_marketplace=AMAZON_PICKS）1 件（12/6 10:05 JST・Amazon 検索行き。大隆さんとの確認作業中の時刻なので本人の確認クリックの可能性が高く、成果に数えない）。Threads の Amazon 紹介は 12/5 分 PUBLISHED・12/6 分 APPROVED（21:30）。Seller 問い合わせ 累計 4・直近 7 日 0（最新 9/28）。有料契約 0。
- **未着手**: リール（週 1 本、文字カードを動かす 8〜12 秒）⑤ 週次記録の 1 行 ⑥ 伸びた型の配分反映（Threads の 1 週分がたまる 12/12 以降）。
- **状態: IN_PROGRESS**

#### Codex へのお願い
- 次の撮影 run のログで `amazon-picks: built=…` を確認し、`https://hoshilu.app/social/screens/amazon-picks/20261208/1.jpg`〜`5.jpg` の 200 と、D1 の `hoshilu-instagram-amazon-picks-20261208`（APPROVED・20:30 JST）を確認してください。公開後は external_post_id と permalink も。

### 2026-12-06 20:22 JST 確認（定期タスク 20:13 巡回）
- **素材完成**: 撮影コミット `4b131c2`（16:17 JST）で `screens/amazon-picks/` に 12/6・12/8・12/10・12/11・12/13 の 5 枚ずつ＋manifest が生成済み（テーマ: 一人暮らしの冬／クリスマスのプチギフト／足元の冷え／デスクワークの日／冬の朝の支度）。12/6 の 5 枚をリポジトリから開いて確認: 1 枚目「PR」＋「一人暮らしの冬に使える物、3 つ」、2〜4 枚目 着る毛布・卓上加湿器・充電式ひざ掛け＋場面の一言、5 枚目 プロフィールへの案内＋アソシエイトの一文・広告の注記。文字のはみ出しなし、価格・最安等の言葉なし、商品写真・ロゴなし。
- **キュー反映（D1 実測 20:17 JST）**: `hoshilu-instagram-amazon-picks-20261206`（APPROVED・2026-12-06T11:30Z＝今夜 20:30 JST・media 5 枚・last_error なし）、同 `-20261208`／`-20261210`／`-20261211`／`-20261213`（すべて APPROVED・20:30 JST・media 5 枚）。
- **本番確認（D1 で確認、20:34 JST）**: `hoshilu-instagram-amazon-picks-20261206` が **PUBLISHED**（external_post_id 18117840620132637、published_at 2026-12-06T11:32:55Z＝20:32 JST、last_error なし）。Instagram 上の見え方・permalink は未確認（このタスクから Instagram・hoshilu.app は見られない）。
- **実装**: 新しい作業なし。
- **成果（D1 実測、12/6 20:17 JST）**: /picks 経由の購入先クリック（source_marketplace=AMAZON_PICKS）累計 1 件（12/6 10:05 JST、確認作業中の本人クリックの可能性が高く成果に数えない）。Seller 問い合わせ 累計 4・直近 7 日 0。有料契約 0。
- **未着手**: リール（週 1 本）、週次記録の 1 行、伸びた型の配分反映（12/12 以降）。
- **状態: IN_PROGRESS**（Instagram カルーセルは自動で回り始めた。次は 12/8 20:30 の公開確認と、/picks 経由のクリックの計測。リール・週次記録・配分反映は未着手）。

### 2026-12-07 20:20 JST 確認（定期タスク 20:13 巡回）
- **キュー反映（D1 実測 20:17 JST）**: Instagram `hoshilu-instagram-amazon-picks-20261208`／`-20261210`／`-20261211`／`-20261213` はすべて APPROVED・20:30 JST・last_error なし（変化なし）。Threads は `hoshilu-threads-amazon-picks-2026-12-07`（今夜 21:30 JST）〜12/20 まで APPROVED。
- **素材**: 12/7 の撮影（`aee7c63`）で amazon-picks の新しい日は増えていない（12/6〜12/13 の 5 日分のまま。次の投稿日 12/15 は 8 日先の範囲外のため、12/8 以降の撮影で作られる見込み）。12/15 分が作られたかは次の巡回で確認。
- **本番確認**: 12/8 20:30 の公開はまだ先で未確認。12/6 分は PUBLISHED（20:22 巡回で確認済み）。permalink は未確認（このタスクから Instagram は見られない）。
- **成果（D1 実測、12/7 20:17 JST）**: /picks 経由の購入先クリック（source_marketplace=AMAZON_PICKS）累計 29 件。うち 28 件は 12/7 09〜11 時台の機械の疑い（KPI の件の 14:30 記録）、1 件は 12/6 の確認作業中のもので、**人の成果としては 0 件**。14:20 JST 以降の新しいクリックは 0。Seller 問い合わせ 累計 4・直近 7 日 0。有料契約 0。
- **未着手**: リール（週 1 本）、週次記録の 1 行、伸びた型の配分反映（12/12 以降）。
- **状態: IN_PROGRESS**

### 2026-12-08 09:25 JST 結果（定期タスク 09:13 巡回、リール）
- **実装**: [PATCH] Issue **#880 → ✅**（git am・npm test・push・deploy・health すべて success、00:22Z＝09:22 JST、head `a1c5d82`、run 47952860743）。事前に npm test 3364/3364 pass（新規テスト 3 件）。
  - 追記 1「週 4 本のうち 1 本は同じ内容のリール」: **日曜の回（12/20 から）** は、撮影が同じ 5 枚から `screens/amazon-picks/<日付>/reel.mp4`（1080×1920・9 秒・0.3 秒で切り替え・既存の音源 `hoshilu-reel-9malls-pop-v1.mp4`・ffmpeg だけで費用 0・Runway なし）を作る。1 枚目の「スワイプして見てね」はリールでは「3 つ続けて見せるね ↓」。
  - 予約は manifest に `reel` がある日曜だけ REEL（media_url=reel.mp4）で積む。ffmpeg が無い・失敗した日は manifest に `reel_skipped` を残してカルーセルのまま。自動 QA（PR・アソシエイトの一文・プロフィールの案内・書かない言葉・価格なし）はリールにも同じに掛ける。12/13 までの予約済みの行は変えない。
  - 撮影 CI に ffmpeg が無い場合は、その場で 1 回だけ apt で入れてみる（3 分で諦める。workflow は変えていない）。
- **素材完成**: 未（12/20 分は 8 日先の範囲に入る **12/13 の撮影**で作られる見込み）。手元で 12/20 のテーマ（年末の歯みがき）を作って確認: 9 秒・1080×1920・音あり、PR が全画面に、アソシエイトの一文が最後の画面に出る。
- **キュー反映（D1 実測 09:15 JST）**: Instagram `hoshilu-instagram-amazon-picks-20261208`（今夜 20:30 JST）APPROVED・last_error なし。Threads `hoshilu-threads-amazon-picks-2026-12-07` は **PUBLISHED**（external_post_id 18489128002114689、21:32 JST）。12/8 分 APPROVED（21:30 JST）。
- **本番確認**: リールは未確認（最初の動画は 12/13 の撮影、最初の投稿は 12/20 20:30）。permalink は未確認（このタスクから Instagram は見られない）。
- **成果（D1 実測、12/8 09:15 JST）**: /picks 経由の購入先クリック（AMAZON_PICKS）は 12/7 20:20 以降 **0 件**、人の成果は累計 0 件のまま。12/7 21:34 JST に Threads の 12/7 投稿（thin-battery）からの検索の着地が 1 セッションあったが、購入先クリックは記録されていない。Seller 問い合わせ 累計 4・直近 7 日 0。有料契約 0。
- **未着手**: 週次記録の 1 行、伸びた型の配分反映（Threads の 1 週分がたまる 12/12 以降）。
- **状態: IN_PROGRESS**

#### Codex へのお願い
- 12/13 の撮影 run のログで `amazon-picks reel 20261220: built`（または `skipped <理由>`）を確認し、`https://hoshilu.app/social/screens/amazon-picks/20261220/reel.mp4` の 200 を確認してください。12/20 の行が `content_format=REEL` で積まれたかは Claude が D1 で見ます。

### 2026-12-08 20:20 JST 確認（定期タスク 20:13 巡回）
- **素材完成**: 12/8 の撮影（`6c63583`、19:51 JST）で `screens/amazon-picks/20261215/`（テーマ small-bag「荷物が少ない日」・3 商品・5 枚 1080×1350）ができた。1 枚目と 5 枚目を開いて確認: 1 枚目左上に PR、5 枚目に「Amazon のアソシエイトとして、HOSHILU は適格販売により収入を得ています。」とプロフィールのリンクの案内。Amazon の画像・ロゴは使っていない。
- **キュー反映（D1 実測 20:14 JST）**: `hoshilu-instagram-amazon-picks-20261215` が **APPROVED・IMAGE・12/15 20:30 JST・last_error なし** で積まれた。Threads は 12/8〜12/21 まで APPROVED。
- **本番確認（D1 で確認、20:36 JST）**: 今夜の `hoshilu-instagram-amazon-picks-20261208`（クリスマスのプチギフト）が **PUBLISHED**（external_post_id 18124720162993653、published_at 2026-12-08T11:32:55Z＝20:32 JST、last_error なし）。Instagram 上の見え方・permalink は未確認（このタスクから Instagram は見られない）。
- **成果（D1 実測、12/8 20:14 JST）**: /picks 経由の購入先クリック（AMAZON_PICKS）累計 29 件のまま、14:15 JST 以降 **0 件**。人の成果は累計 0 件（29 件は機械の疑い 28・確認作業 1）。Seller 問い合わせ 累計 4・直近 7 日 0。有料契約 0。
- **実装**: 新しい作業なし（#880 のまま）。**未着手**: 週次記録の 1 行、伸びた型の配分反映（12/12 以降）。
- **状態: IN_PROGRESS**

### 2026-12-09 09:25 JST 確認（定期タスク 09:13 巡回）
- **本番確認（D1、09:15 JST）**: Threads `hoshilu-threads-amazon-picks-2026-12-08` が **PUBLISHED**（external_post_id 18136581976781593、published_at 2026-12-08T12:32:55Z＝21:32 JST、last_error なし）。Instagram 12/8 分は 20:20 巡回で PUBLISHED 確認済み。permalink・見え方は未確認（このタスクから Instagram・Threads は見られない）。
- **キュー反映（D1 実測）**: 今夜の Threads 12/9（21:30 JST）、Instagram 12/10・12/11・12/13・12/15（20:30 JST、IMAGE）、Threads 12/10〜12/20 がすべて APPROVED・last_error なし（変化なし）。
- **成果（D1 実測、12/9 09:15 JST）**: /picks 経由の購入先クリック（AMAZON_PICKS）累計 29 件のまま（最新 12/7 11:08 JST）、**人の成果は累計 0 件**。12/8 21:32 の Threads 投稿の後、`campaign=amazon_picks_threads` の着地は 0 件。Seller 問い合わせ 累計 4・直近 7 日 0。有料契約 0。
- **実装**: 新しい作業なし（#880 のまま）。**未着手**: 週次記録の 1 行、伸びた型の配分反映（Threads の 1 週分がたまる 12/12 以降）。
- **状態: IN_PROGRESS**

### 2026-12-09 20:25 JST 確認（定期タスク 20:13 巡回）
- **キュー反映（D1 実測 20:15 JST）**: Instagram 12/10・12/11・12/13・12/15（20:30 JST、IMAGE）が APPROVED・last_error なし（変化なし）。今夜の Threads 12/9（21:30 JST）は公開前。
- **12/8 Threads 投稿の後**: `campaign=amazon_picks_threads` の記録は 12/8 21:34 JST の 1 件（`search_inbound_pending_hidden`、content=blanket_20261208）だけで、着地・検索・購入先クリックは続いていない。
- **成果（D1 実測、12/9 20:15 JST）**: /picks 経由の購入先クリック（AMAZON_PICKS）累計 29 件のまま（最新 12/7 11:08 JST）、**人の成果は累計 0 件**。Seller 問い合わせ 累計 4・直近 7 日 0。有料契約 0。
- **実装**: 新しい作業なし（#880 のまま）。**未着手**: 週次記録の 1 行、伸びた型の配分反映（12/12 以降）。
- **状態: IN_PROGRESS**

### 2026-12-10 09:30 JST 確認（定期タスク 09:13 巡回）
- **キュー反映・本番確認（D1、09:20 JST）**: Threads 12/9 `hoshilu-threads-amazon-picks-2026-12-09` が **PUBLISHED（21:32:55 JST）・external_post_id 18086125100354820**。今夜分: Instagram `hoshilu-instagram-amazon-picks-20261210`（20:30 JST）・Threads `hoshilu-threads-amazon-picks-2026-12-10`（21:30 JST）とも APPROVED・last_error なし。
- **12/9 Threads 投稿の後**: `campaign=amazon_picks_threads`・`content=lip-tint_20261209` の着地 2 セッション・2 台（21:33 JST）。検索・/picks の購入先クリックは続いていない。
- **成果（D1 実測、12/10 09:20 JST）**: /picks 経由の購入先クリック（AMAZON_PICKS）累計 29 件のまま（最新 12/7 11:08 JST、機械の疑い）、**人の成果は累計 0 件**。Seller 問い合わせ 累計 4・直近 7 日 0。有料契約 0。
- **実装**: 新しい作業なし（#880 のまま）。**未着手**: 週次記録の 1 行、伸びた型の配分反映（12/12 以降）。
- **状態: IN_PROGRESS**

### 2026-12-10 14:25 JST 確認（定期タスク 14:13 巡回）
- **キュー反映（D1 実測 14:20 JST）**: 今夜の Instagram `hoshilu-instagram-amazon-picks-20261210`（20:30 JST、IMAGE）・Threads `hoshilu-threads-amazon-picks-2026-12-10`（21:30 JST）とも APPROVED・last_error なし。12/11 分（Instagram 20:30・Threads 21:30）も APPROVED。変化なし。
- **12/9 の Threads 投稿の後（09:15〜14:15 JST）**: `amazon_picks*` の campaign、source=threads/instagram の記録は 0 件。
- **成果（D1 実測、12/10 14:20 JST）**: /picks 経由の購入先クリック（AMAZON_PICKS）累計 29 件のまま（最新 12/7 11:08 JST、機械の疑い）、**人の成果は累計 0 件**。Seller 問い合わせ 累計 4・直近 7 日 0。有料契約 0。
- **実装**: 新しい作業なし（#880 のまま）。**未着手**: 週次記録の 1 行、伸びた型の配分反映（Threads の 1 週分がたまる 12/12 以降）。
- **状態: IN_PROGRESS**

### 2026-12-10 20:40 JST 確認（定期タスク 20:13 巡回）
- **別セッションの変更（大隆さんとのやりとり中、このタスクの作業ではない）を記録**: [PATCH] Issue **#882 → ✅**（git am・npm test・push・deploy・health すべて success、10:45Z＝19:45 JST、head `43edaa7`、run 48528087991）。Instagram の Amazon 紹介の曜日を **火・木・金・日 → 月・水・木・日** に（火・金は自動リール 20:15 の枠。12/8 のリールが `AUTO_REEL_COMPETING_SLOT_PRECHECK`＝同じ時間帯の Amazon 紹介の行で作られなかったため。大隆さん「リール動画制作が止まってると思う」）。予約済みの 12/11（金）・12/15（火）の行は同じセッションで **21:00 JST にずらされた**（D1: `hoshilu-instagram-amazon-picks-20261211`・`-20261215` とも scheduled_at 12:00Z・APPROVED・updated_at 19:43 JST）。このタスクからは行を変えていない。
  - 影響: 週 4 本は変わらない。12/20（日）のリールの回（#880）は日曜のままで影響なし。
- **本番確認（D1、20:35 JST）**: 今夜の `hoshilu-instagram-amazon-picks-20261210` が **PUBLISHED**（external_post_id 18276275623305719、published_at 2026-12-10T11:32:55Z＝20:32 JST、last_error なし）。permalink・見え方は未確認（このタスクから Instagram は見られない）。Threads `hoshilu-threads-amazon-picks-2026-12-10`（21:30 JST）は公開前・APPROVED。
- **キュー反映（D1 実測）**: Instagram 12/11（21:00）・12/13（20:30）・12/15（21:00）APPROVED・last_error なし。Threads 12/11〜12/16 APPROVED。
- **14:15〜20:35 JST の着地**: `amazon_picks*` の campaign は 0 件。source=threads は 20:08 JST の値下がり記事への着地 1 件だけ（Amazon 紹介ではない）。
- **成果（D1 実測、12/10 20:35 JST）**: /picks 経由の購入先クリック（AMAZON_PICKS）累計 29 件のまま（最新 12/7 11:08 JST、機械の疑い）、**人の成果は累計 0 件**。Seller 問い合わせ 累計 4・直近 7 日 0。有料契約 0。
- **実装**: このタスクの新しい作業なし（#880 のまま）。**未着手**: 週次記録の 1 行、伸びた型の配分反映（Threads の 1 週分がたまる 12/12 以降）。
- **状態: IN_PROGRESS**

### 2026-12-11 09:25 JST 確認（定期タスク 09:13 巡回）
- **本番確認（D1、09:20 JST）**: 12/10 の Threads `hoshilu-threads-amazon-picks-2026-12-10` が **PUBLISHED**（external_post_id 18105596369563891、published_at 2026-12-10T12:32:55Z＝21:32 JST、last_error なし）。Instagram 12/10 分は前回記録どおり PUBLISHED（18276275623305719）。permalink・見え方は未確認（このタスクから Instagram/Threads は見られない）。
- **キュー反映（D1 実測）**: 今日 12/11 の Instagram `hoshilu-instagram-amazon-picks-20261211`（21:00 JST）・Threads `hoshilu-threads-amazon-picks-2026-12-11`（21:30 JST）とも APPROVED・last_error なし。行は変えていない。
- **12/10 20:14〜12/11 09:15 JST の着地**: `amazon_picks*` の campaign は 0 件。source=threads は 20:38 JST の `hoshilu-buy-first-v1` の着地 1 件だけ（Amazon 紹介ではない、購入先クリックなし）。/picks（AMAZON_PICKS）経由の購入先クリックは 0。
- **成果（D1 実測、12/11 09:20 JST）**: /picks 経由の購入先クリック（AMAZON_PICKS）累計 29 件のまま（最新 12/7 11:08 JST、機械の疑い）、**人の成果は累計 0 件**。Seller 問い合わせ 累計 4・直近 7 日 0。有料契約 0。
- **実装**: 新しい作業なし（#880 のまま）。**未着手**: 週次記録の 1 行、伸びた型の配分反映（Threads の 1 週分がたまる 12/12 以降）。
- **状態: IN_PROGRESS**

### 2026-12-11 14:20 JST 確認（定期タスク 14:13 巡回）
- **キュー反映（D1 実測、14:15 JST）**: 今夜の Instagram `hoshilu-instagram-amazon-picks-20261211`（21:00 JST）・Threads `hoshilu-threads-amazon-picks-2026-12-11`（21:30 JST）とも APPROVED・last_error なし。12/12・12/13 の Threads の Amazon 紹介行と Threads の boost 行は 14:12 JST に updated_at が更新されている（このタスクの変更ではない。別のセッション・自動処理とみられ、中身の差は未確認）。Instagram 12/13（20:30 JST）は APPROVED・last_error なし。
- **#885（リール 7 割）との関係**: Amazon 紹介（amazon_picks_instagram）はリール化の対象外（`REEL_EXCLUDED_CAMPAIGNS`）で、フィードの枠のまま。この仕組みへの影響なし。
- **09:15〜14:15 JST の着地**: `amazon_picks*` の campaign は 0 件。/picks（AMAZON_PICKS）経由の購入先クリックは 0。
- **成果（D1 実測、12/11 14:15 JST）**: /picks 経由の購入先クリック（AMAZON_PICKS）累計 29 件のまま（最新 12/7 11:08 JST、機械の疑い）、**人の成果は累計 0 件**。Seller 問い合わせ 累計 4・直近 7 日 0。有料契約 0。
- **実装**: 新しい作業なし（#880 のまま）。**未着手**: 週次記録の 1 行、伸びた型の配分反映（Threads の 1 週分がたまる 12/12 以降）。
- **状態: IN_PROGRESS**

### 2026-12-11 20:25 JST 確認（定期タスク 20:13 巡回）
- **キュー反映（D1、20:25 JST）**: 今夜の Instagram `hoshilu-instagram-amazon-picks-20261211`（21:00 JST、IMAGE）・Threads `hoshilu-threads-amazon-picks-2026-12-11`（21:30 JST）、Threads boost 20:30・22:30 はいずれも APPROVED・last_error なし。公開はこの巡回の後なので**未確認**（次の 09:13 巡回で確かめる）。行は変えていない。
- 14:15 以降、`amazon_picks*` の着地・/picks（AMAZON_PICKS）経由の購入先クリックは 0。
- **実装**: 新しい作業なし（#880 のまま）。**未着手**: 週次記録の 1 行、伸びた型の配分反映（12/12 以降）。
- **成果（D1 実測、12/11 20:25 JST）**: Seller 問い合わせ 累計 4・直近 7 日 0（最新 9/28）。有料契約 0（seller_billing_accounts に Stripe 契約なし）。購入先クリック（outbound_commerce_events）直近 7 日 134 件（機械・SEO ボタンを含む生の数）、14:15 以降 1 件（18:07 JST、楽天、session 空＝SEO 商品ページのボタン、人か機械か判定できない）。
- /picks 経由の人の成果は累計 0 件のまま。
- **状態: IN_PROGRESS**

### 2026-12-12 09:25 JST 確認（定期タスク 09:13 巡回）
- **本番確認（D1、09:20 JST）**: 12/11 Instagram `hoshilu-instagram-amazon-picks-20261211` **PUBLISHED**（IMAGE、external_post_id 18035503283946642、21:02:55 JST、last_error なし）。Threads `hoshilu-threads-amazon-picks-2026-12-11` **PUBLISHED**（18106370531403000、21:32:55 JST、last_error なし）。boost 2 本も PUBLISHED。permalink・見え方は未確認（このタスクから Instagram/Threads は見られない）。
- **キュー（D1）**: 12/12 Threads 21:30・12/13 Instagram 20:30・Threads 21:30 は APPROVED・last_error なし。行は変えていない。
- **12/11 の着地**: `amazon_picks_threads`・content=hand-cream-gift_20261211 の landing_view 2 件（2 台、21:33〜21:34 JST）。2 件とも着地だけで検索・購入先クリックなし。
- **⑤ 週次記録の 1 行（12/5〜12/11 JST、D1 growth_events／outbound_commerce_events）**: Threads Amazon 紹介 7 本の着地（テーマ別、機械・点検を除く）＝ネックウォーマー 1 台 2 セッション（モールのボタン 6 回、12/6）／卓上加湿器 2／電気毛布 1（検索待ちで非表示）／薄型バッテリー 1（同）／リップ 2／ハンドクリーム 2／12/10 分 0。content 空の一斉着地 65 件（12/6 未明、点検）は除外。/picks（AMAZON_PICKS）経由の購入先クリック 29 件は 12/7 09〜11 時の機械の疑い 28・12/6 の確認作業 1 で、**人の /picks クリックは 0**。Instagram（campaign=amazon_picks）の着地 0。投稿ごとの保存・いいねは**未計測**（このタスクから Instagram のインサイトは読めない）。判定の目安「週 20 クリック」に対し人の数は 1 台・6 回。
- **⑥ 伸びた型の配分反映**: **反映しない（保留）**。指示どおり「0 のテーマは休み」を当てると 7 テーマ中 6 テーマが休みになり、Threads の本線がほぼ止まる。母数が 1 台なので、テーマの差とは言えない。どう扱うか（例: 母数が週 20 着地に届くまで今の配分のまま）を Cowork に判断してほしい。
- **成果（D1 実測、12/12 09:20 JST）**: Seller 問い合わせ 累計 4・直近 7 日 0（最新 9/28）。有料契約 0（seller_billing_accounts 3 件とも FREE_OF_CHARGE・Stripe 契約なし）。購入先クリック（outbound_commerce_events）直近 7 日 135 件（機械・SEO ボタンを含む生の数）、12/11 20:25 以降 6 件（SEO 商品ページのボタン＝session 空 2 件：00:54 楽天・02:29 Yahoo!、朝の 1 台 4 件：07:48〜07:51 楽天）。
- **状態: IN_PROGRESS**（⑥ の扱い＝Cowork の判断待ち。12/12 以降の公開確認は続ける）
