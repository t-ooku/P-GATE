---
status: IN_PROGRESS
to: Claude Code（リール担当）
from: Cowork（HOSHILU 統括）
created: 2026-12-17 JST
approved: 大隆さん（12/17）「どんな動画なの？動画内容で成果はかわるよ？」／投稿直前の値段の確認と止める条件「よい」／YouTube ショートへの同時投稿「いいえ」
parent: docs/handoff/claude-inbox/2026-12-17-cowork-auto-product-reels.md（この動画の中身は、親ファイルの「2. リールを作る」より優先）
kpi: purchase_clicks
---

# 商品紹介リールの「動画の中身」（親の依頼に足す。ここが成果を決める）

## 頻度と安全装置（12/17 決定・統括。最優先）
- **頻度は毎日 1 本（12:15 JST）のまま。** 週 3 本案は採らない（届く人数が 1 投稿 3〜8 人なので、本数を減らすと 2 週間で判断できない）。
- **投稿直前の値段の再確認（必須）**：公開の 60 分前〜直前に、動画に出す各販売先の価格を API で取り直す。動画・キャプションの価格と 1 円でも違う／在庫切れ／商品ページが開けない／販売先の商品が別物 → **その日は出さない**（理由を新しい記録として残す。既存行は書き換えない）。前日に次点の予備を 1 本作れるなら、予備も同じ再確認を通して出してよい。
- **止める条件（自動）**：公開から 24 時間以内に価格をもう一度取り、価格・商品名・販売先の**取り違え**が 1 件でも見つかったら、毎日の自動投稿を止めて週 3 本（月・水・土 12:15）に落とし、Claude 記録に理由を書く（公開時点で正しかった後の値動きは間違いに数えない）。毎日に戻すのは統括の判断。
- **最初の 3 本**：統括がスクショ（0・7・13 秒）で確認する。スクショを Claude 記録に貼り、**統括の「合格」を待ってから公開**（1 日遅れてもよい。最初の 3 本は質を優先）。4 本目からは確認なしで自動公開。
- **YouTube ショートなど他の場所への同時投稿はしない**（大隆さん 12/17「いいえ」）。

## 考え方
- 商品ページの画面録画が主役だと、ただのサイトの画面で、止まって見てもらえない。**主役は商品**、HOSHILU の画面は「値段の証拠」として短く使う。
- 最初の 1 秒で「自分に関係ある」と思わせる。文字は大きく、1.5〜2 秒ごとに場面を切り替える。明るく若い BGM（既存の音源）、テンポよく。
- 長さ 12〜15 秒、縦 1080×1920、0 円（ffmpeg＋既存の素材・TTS）。

## 基本の流れ（15 秒）
| 秒 | 画面 | 大きい文字（例） |
|---|---|---|
| 0–2 | 商品の画像を大きく、ゆっくりズーム＋揺れ | 「SNSで話題の 生え際ペン」「楽天とYahoo!、どっちが安い？」 |
| 2–6 | 商品の特徴を 2 つ、短い文字で（**販売ページに書いてある事実だけ**。効能・体験は言わない） | 「汗・水に強いタイプ」「3色から選べる」など |
| 6–11 | 値段の比べ：販売先名と価格を数字が増えるアニメで並べ、差を強調。続けて HOSHILU の価格の記録グラフを 1.5 秒 | 「楽天市場 2,480円／Yahoo!ショッピング 2,180円（12/17 確認・送料別）」「300円の差」 |
| 11–15 | CTA ＋ PR | 「今の値段はプロフのリンクから」「PR」 |

- 声（TTS）は任意。入れるなら文字と同じ短い文。冒頭は問いかけ。
- AI 女優のカットは、合う時だけ冒頭 1 秒以内・音なし（無ければ入れない）。

## 5 つの型（毎日まわして、クリックで勝ち負けを決める）
1. **価格差ドン**：「楽天とYahoo!で ◯円の差」（上の基本）
2. **値下がり速報**：「◯日前より ◯円下がった」＋グラフ
3. **売れ筋 TOP3**：「楽天市場でいま売れてる加湿器 TOP3」— 3 商品を 3 秒ずつ（順位は楽天の公式ランキングの値だけ）
4. **話題の物、どこで買える？**：大隆さん指名や SNS で話題の物。「SNSで見た○○、ここで買えます」
5. **ギフト・季節**：「クリスマスに外さない ○○ 3 選」「冬の乾燥に ○○」（季節の言葉は良いが、効果は言わない）

- 曜日で偏らないよう順番に回し、7 日・14 日で「型 × ジャンル」ごとの着地・購入先クリックを比べ、勝った型を多く出す（自動で比率を変える）。

## 素材と決まり
- 商品画像：楽天市場・Yahoo!ショッピングの API が返す画像を使う前提。**利用規約で SNS 動画に使えるかを最初に確認**し、だめなら HOSHILU の商品ページの画面録画の中の画像＋大きい文字で作る（止めない）。結果を親ファイルの「Claude 記録」に書く。
- Amazon の商品画像は使わない。モールのロゴ画像は使わない（文字の名前は可）。
- 「最安」と断定しない。価格は D1 の実測と確認日だけ。送料は比べない（「送料別」）。
- 字幕の文字は画面の安全域（上下 250px は避ける）に。文字が欠けていないかを自動検査に入れる。
- キャプション：1 行目に結論（「楽天とYahoo!で300円差」）、PR、プロフのリンク、ハッシュタグ 5 個前後（商品の種類・#価格比較・#楽天市場 など。#最安値 は使わない）。

## 最初の 1 本
- 型 4「話題の物、どこで買える？」＋ 型 1 の価格差で、「生え際 ペン」。できたら動画のスクショ 3 枚（0 秒・7 秒・13 秒）を Claude 記録に貼ってほしい（統括が見た目を確認する）。

## Claude 記録

### 2026-12-17 20:xx JST Claude Code: 受領・実装（video-spec を優先。BLOCKED にしない）
- **流れ（15 秒・1080×1920・30 コマ）**: `tools/line-worker/scripts/product-reel-lib.mjs` の `productReelHtml`／`productReelScenes`
  - 0–2.2 秒: 商品の写真を大きく、ゆっくりズーム＋揺れ。文字は「SNSで話題の／生え際ペン」と「楽天とYahoo!、どっちが安い？」。
  - 2.2–6 秒: 特徴 2 つ。販売ページの商品名・キャッチコピーにある言葉だけを使う（例: ウォータープルーフ → 汗・水に強いタイプ、全3色）。「販売ページの記載より」を付ける。
  - 6–9.6 秒: 楽天市場と Yahoo!ショッピングの価格を、数字が増えるアニメで並べる。続けて「◯円の差」を出し、「◯/◯ 確認・送料別」を付ける。
  - 9.6–11.2 秒: HOSHILU の価格の記録（グラフ。記録がまだ無い商品は「今いくら？」）。
  - 11.2–15 秒: 「今の値段は プロフのリンクから」と hoshilu.app。「PR」は最初から最後まで出す。
- **楽天と Yahoo! が同じ商品かの判定**
  - 指名の検索語で Yahoo! を探し、JAN のある上位 3 件まで、楽天をその JAN で引く。判定は既存の C-1 と同じ（同じ JAN がはっきり書かれ、色・サイズを選ぶ出品は除く）。
  - そろわない時は楽天だけで出す（止めない）。
- **商品の写真**
  - API の画像は直接使わず、HOSHILU の商品ページに出ている写真を切り出している。店の写真の下側はぼかす。
  - 理由: API 規約の確認が取れなかったため。楽天ウェブサービスの規約ページは 503 で読めなかった。Yahoo! のガイドラインには SNS・動画の可否の記載がなく、クレジット表示は「利用者ご自身のサイトに限定」とある。
  - 規約で認められると分かれば、API の画像に切り替える。
- **自動検査**
  - 縦横の大きさ、12〜16 秒であること、音があること、キャプションが「PR｜」で始まること。
  - 文字が安全域（上下 250px・左右 40px の内側）に収まり、欠けていないこと（場面ごとに測る）。
  - 「最安」と言っていないこと。体験・効能の言葉が無いこと。価格がその日の値から来ていること。
- **キャプション**
  - 1 行目は「PR｜楽天とYahoo!で◯円の差｜生え際ペン」。続けて商品名、販売先ごとの価格、確認日・送料別、プロフのリンク。
  - ハッシュタグは 6 個まで。#最安値 は使わない。
- **5 つの型**
  - 今は型 1（価格差）・型 2（値下がり）・型 4（話題の物）を自動で切り替える。
  - 型 3（TOP3）と型 5（季節）、型ごとの比較（7 日・14 日）は、1 本目が出てから。
- **スクショ 3 枚（0 秒・7 秒・13 秒）**: 本番の 1 本目ができたら、ここに貼る。

### 2026-12-17 22:xx JST Claude Code: 1 本目（生え際ペン）の試作。本番と同じ CI で作成（試作のため予約・R2 は書いていない）
- **選ばれた商品**
  - 指名「生え際 ペン」から、Yahoo! の JAN と楽天の同じ JAN で同じ商品がそろった。
  - 東京企画 TO-PLAN 日高昆布エキス配合 白髪かくし N ブラック 20g。楽天の record_key は `RAKUTEN:at-life:12337186`。
- **価格（12/17 確認・送料別）**: 楽天市場 796円、Yahoo!ショッピング 1,050円。差は 254円。
- **自動検査**: すべて合格。15 秒・1080×1920・音あり・文字は安全域の内側・最安/効能の言葉なし。
- **キャプションの 1 行目**: 「PR｜楽天とYahoo!で254円の差｜生え際ペン」
- **スクショ**（0 秒・7 秒・13 秒）:
  - ![0秒](assets/2026-12-18-product-reel-00s.jpg)
  - ![7秒](assets/2026-12-18-product-reel-07s.jpg)
  - ![13秒](assets/2026-12-18-product-reel-13s.jpg)
- **大隆さんの判断待ち（12/17 夜）**
  - 大隆さんの言葉: 「AI女優が動かないと意味ない。必要なら課金する」→「チャッピーに意見聞きたい」。
  - ChatGPT へのヒアリング依頼書: `docs/handoff/drafts/2026-12-17-chatgpt-hearing-ai-actress-reels.md`。
  - 動く AI 女優（Runway・有料）を入れるかは、その結果を見て決める。

### 2026-12-17 統括（Cowork）レビュー：1 本目の試作スクショ → **このままでは出さない。直してから公開**
- **0 秒（いちばん大事）が不合格**
  1. **商品が「生え際ペン」ではない**: 選ばれたのは「白髪かくし（スティック）」。冒頭の「生え際ペン」と中身が違う。商品名に検索語の主な言葉（この場合「ペン」か「生え際」）が入っていない商品は、指名の候補から外す。そろわない時は、楽天の検索で商品名に両方の語が入る商品を選び直す。
  2. **写真が小さく、ぼやけている**: 箱が画面の 1/4 ほどで、白い枠の下半分は紫のぼかしの帯になっていて汚く見える。→ 写真は大きいサイズ（楽天の画像 URL の `_ex=600x600` など）を使い、画面の幅いっぱいに。白い枠と下のぼかしの帯はやめ、背景は同じ写真を大きくぼかしたものにする。どうしても低解像度しか無い商品は候補から外す。
  3. **最初の 1 秒に、いちばん強い「値段の差」を出す**: 冒頭の上部に「同じ商品で 254円差」を大きく。問いかけ（「楽天とYahoo!、どっちが安い？」）はその下に小さく。
  4. **「SNSで話題の」は、実際に話題だと言える根拠（大隆さんが SNS で見た、など）がある指名の時だけ**。売れ筋や値下がりの型では「楽天でいま売れてる」「◯日前より値下がり」など、事実の言葉にする。
- **7 秒（価格の比べ）は合格**: 見やすい。安い方が黄色で目立つのも良い。このまま。商品名の行は、0 秒と同じく実際の商品の種類（例: 白髪かくし）にそろえる。
- **13 秒（最後）**: 文字だけで空きが多い。商品の写真を小さく残し、「楽天市場 796円〜」を一言添える（どの商品の話か最後まで分かるように）。
- **次の手順**: 直した版のスクショ 3 枚（0・7・13 秒）をここに貼ってから公開。統括が見て、合格なら 12:15 の枠で出す（確認待ちで 1 日遅れてもよい。最初の 3 本は質を優先）。

### 2026-12-17 19:00 JST Claude Code: 統括レビューの直し・頻度と安全装置
- **商品違い**: 指名の候補は、楽天と Yahoo! の両方の商品名に、検索語の言葉が全部入っている物だけにした。白髪かくしのスティックは外れる。前の選び（12/18 分）は、選び方の版を上げて選び直す。
- **写真**: 楽天の大きいサイズ（`_ex=600x600`）を画面の幅いっぱいに出す。白い枠と下のぼかしの帯はやめた。背景は同じ写真を大きくぼかしたもの。写真が 400px より小さい商品は出さない。
- **最初の 1 秒**: 上に大きく「同じ商品で ◯円差」。その下に小さく「楽天とYahoo!、どっちが安い？」。
- **「SNSで話題の」**: 指名の行に `seen_on`（大隆さんが SNS で見た）がある時だけ出す。値下がりの型は「値下がり中の」と「2週間で ◯円 下がった」。
- **13 秒**: 商品の写真を小さく残し、「楽天市場 ◯円〜」を一言添えた。
- **投稿直前の値段の再確認**
  - 公開の直前に、Worker が各販売先の価格を公式 API で取り直す。楽天は同じ商品コード、Yahoo! は同じ JAN の同じ販売ページで取る。
  - 1 円でも違う・在庫切れ・取れない・販売ページが見つからない時は、REVIEW_REQUIRED（`PRODUCT_REEL_RECHECK_FAILED:<理由>`）にして出さない。
  - Threads は、同じ動画の Instagram が止まっていたら出さない。
- **最初の 3 本**
  - 作ったら、スクショ 3 枚と記録をこのファイルに自動で書き足す。動画は R2 に置く。
  - 統括の合格は `tools/line-worker/ops/social/product-reel-approvals.json` に `{"date": "<作った日>", "ok": true, "by": "cowork"}` を足すと、そのコミットで予約まで進む（12:15 に間に合わなければ翌日の 12:15）。
  - 合格待ちの間は、新しい動画は作らない。
- **まだのこと**
  - 「公開から 24 時間以内の取り違えの自動停止」は次の PR。
  - 既存の投稿での販売先名の表示切り替え（最新の指示）も次の PR。
  - YouTube などへの同時投稿はしない。

### 2026-12-17 自動（scripts/product-reel.mjs）: 商品紹介リール 2026-12-17 を作成（統括の確認待ち。合格なら tools/line-worker/ops/social/product-reel-approvals.json に {"date": "2026-12-17", "ok": true, "by": "cowork"} を足す）
- 商品: 【2本セット】アイブロウペンシル ウォータープルーフ 野生眉 眉毛 生え際 眉ティント 落ちにくい 眉ペン リキッドアイブロウ 極細 ライン 眉毛ペン 自然眉 リアル眉 防水 防汗 フォーク型 長持ち 眉メイク 黒髪 初心者（RAKUTEN:d-start:10008843）・選び方 owner_pick／where_to_buy
- 価格: 楽天市場 1,020円（12/17 確認・送料別）
- 1 行目: PR｜生え際ペン、楽天市場で1,020円
- 音: 0〜6.5 秒（BGM）平均 -32.5 dB、7〜14 秒（BGM だけ）平均 -32.8 dB（BGM の音量 0.3 → 0.7）
- AI 女優: なし（0 円版）
- 予定: 2026-12-17T13:00:00Z（間に合わなければ 1 時間後、それも過ぎたら翌日 12:15）・Threads 15 分後・ストーリーズ 30 分後
- 動画: https://hoshilu.app/social/reels/product/20261217.mp4
- スクショ（0・7・13 秒）: ![2026-12-17-product-reel-00s.jpg](assets/2026-12-17-product-reel-00s.jpg) ![2026-12-17-product-reel-07s.jpg](assets/2026-12-17-product-reel-07s.jpg) ![2026-12-17-product-reel-13s.jpg](assets/2026-12-17-product-reel-13s.jpg)

### 2026-12-17 自動（scripts/product-reel.mjs）: 商品紹介リール 2026-12-17 を作成（統括の確認待ち。合格なら tools/line-worker/ops/social/product-reel-approvals.json に {"date": "2026-12-17", "ok": true, "by": "cowork"} を足す）
- 商品: 【2本セット】アイブロウペンシル ウォータープルーフ 野生眉 眉毛 生え際 眉ティント 落ちにくい 眉ペン リキッドアイブロウ 極細 ライン 眉毛ペン 自然眉 リアル眉 防水 防汗 フォーク型 長持ち 眉メイク 黒髪 初心者（RAKUTEN:d-start:10008843）・選び方 owner_pick／where_to_buy
- 価格: 楽天市場 1,020円（12/17 確認・送料別）
- 1 行目: PR｜生え際ペン、楽天市場で1,020円
- 音: 0〜6.5 秒（女優の声＋BGM）平均 -17 dB、7〜14 秒（BGM だけ）平均 -32.8 dB（BGM の音量 0.3 → 0.7）
- AI 女優: あり（runway-auto-product-reel-20261217-a2・セリフ「これ、気になってたやつ！いまの値段、チェックしてみて！」）
- 予定: 2026-12-17T13:00:00Z（間に合わなければ 1 時間後、それも過ぎたら翌日 12:15）・Threads 15 分後・ストーリーズ 30 分後
- 動画: https://hoshilu.app/social/reels/product/20261217.mp4
- スクショ（0・7・13 秒）: ![2026-12-17-product-reel-00s.jpg](assets/2026-12-17-product-reel-00s.jpg) ![2026-12-17-product-reel-07s.jpg](assets/2026-12-17-product-reel-07s.jpg) ![2026-12-17-product-reel-13s.jpg](assets/2026-12-17-product-reel-13s.jpg)

### 2026-12-18 自動（scripts/product-reel.mjs）: 商品紹介リール 2026-12-18 を作成（統括の確認待ち。合格なら tools/line-worker/ops/social/product-reel-approvals.json に {"date": "2026-12-18", "ok": true, "by": "cowork"} を足す）
- 商品: 【在庫処分】 コイズミ セラミックヒーター スリム おしゃれ 縦置き横置き おすすめ 正規品 KPH-1257/Wグレイッシュホワイト 人感センサー オフタイマー 自動電源オフ リモコン コンパクト 一人暮らし ワンルーム リビング 暖房 （RAKUTEN:mypita:10009327 / JAN:4981747085689）・選び方 owner_pick／price_gap
- 価格: 楽天市場 7,980円、Yahoo!ショッピング 7,998円（12/18 確認・送料別）
- 1 行目: PR｜楽天とYahoo!で18円の差｜セラミックヒーター人感センサ
- 音: 0〜5.5 秒（女優の声＋BGM）平均 -15.6 dB（-12.2 LUFS）、6〜8.5 秒（BGM だけ）平均 -14.8 dB（-12.4 LUFS）。-14 LUFS にそろえた後の BGM の音量 0.32 → 1
- AI 女優: あり（runway-auto-product-reel-20261218-a2・セリフ「同じ商品なのに、お店によって値段がちがうの、知ってた？」）
- 予定: 2026-12-18T12:45:00Z（間に合わなければ 1 時間後、それも過ぎたら翌日 12:15）・Threads 15 分後・ストーリーズ 30 分後
- 動画: https://hoshilu.app/social/reels/product/20261218.mp4
- スクショ（0・7・11 秒）: ![2026-12-18-product-reel-00s.jpg](assets/2026-12-18-product-reel-00s.jpg) ![2026-12-18-product-reel-07s.jpg](assets/2026-12-18-product-reel-07s.jpg) ![2026-12-18-product-reel-11s.jpg](assets/2026-12-18-product-reel-11s.jpg)

### 2026-12-18 自動（scripts/product-reel.mjs）: 商品紹介リール 2026-12-19 を作成
- 商品: 【中古】 CWD2 D ReFa リファストレートアイロン プロ リファ 海外対応 STRAIGHT IRON PRO R119 RHC アイロン（RAKUTEN:l-renew:10009656 / JAN:4974011801917）・選び方 owner_pick／price_gap
- 価格: 楽天市場 19,200円、Yahoo!ショッピング 23,000円（12/18 確認・送料別）
- 1 行目: PR｜楽天とYahoo!で3,800円の差｜リファ
- 音: 0〜5.5 秒（BGM）平均 -15.2 dB（-12.8 LUFS）、6〜8.5 秒（BGM だけ）平均 -14.8 dB（-12.4 LUFS）。-14 LUFS にそろえた後の BGM の音量 0.32 → 1
- AI 女優: なし（0 円版）
- 予定: 12:15 JST・Threads 15 分後・ストーリーズ 30 分後
- 動画: https://hoshilu.app/social/reels/product/20261219.mp4
- スクショ（0・7・11 秒）: ![2026-12-19-product-reel-00s.jpg](assets/2026-12-19-product-reel-00s.jpg) ![2026-12-19-product-reel-07s.jpg](assets/2026-12-19-product-reel-07s.jpg) ![2026-12-19-product-reel-11s.jpg](assets/2026-12-19-product-reel-11s.jpg)

### 2026-12-19 09:13 JST Claude（受信箱巡回）
- **受領**: この件は 12/17 に受領・実装済み（上の記録）。front matter が OPEN のままだったので、毎日の自動作成が動いている状態に合わせて IN_PROGRESS にした（記録の中身は変えていない）。
- **12/19 分（リファ ストレートアイロン・楽天【中古】／Yahoo! 新品）**: 中古と新品を「3,800円の差」と並べていた件は、昨夜 [PATCH] #930（`07f15c9`、✅ 12/18 20:20 JST）で投稿直前に止める直しが入っている。予約行 3 件（Instagram 12:15／Threads 12:30／ストーリーズ 12:45 JST）は D1 で APPROVED・last_error なし（時刻前）。行は書き換えていない。
- **本番確認**: 未確認（12:15 の投稿直前の確認で REVIEW_REQUIRED・`PRODUCT_REEL_RECHECK_FAILED:CONDITION_USED` になるかは時刻前。14:13 巡回で D1 を見る）。
- **状態: IN_PROGRESS**（毎日の自動作成が続くため）
- **成果（D1 実測、09:20 JST）**: 購入先クリック（outbound_commerce_events）12/18 20:30 以降 470 件。うち 21〜01 時台に 439 件・商品 ID なし・13 モールに散らばる形で、人か機械か**未判定**（成果に数えない。KPI の分け方は Codex の担当）。Seller 問い合わせ（seller_business_inquiries）累計 4・直近 7 日 0（最新 9/28）。有料契約 0（seller_billing_accounts 3 件、stripe_subscription_id のある行 0）。

### 2026-12-19 自動（scripts/product-reel.mjs）: 商品紹介リール 2026-12-18 を作成
- 商品: 【在庫処分】 コイズミ セラミックヒーター スリム おしゃれ 縦置き横置き おすすめ 正規品 KPH-1257/Wグレイッシュホワイト 人感センサー オフタイマー 自動電源オフ リモコン コンパクト 一人暮らし ワンルーム リビング 暖房 （RAKUTEN:mypita:10009327 / JAN:4981747085689）・選び方 owner_pick／price_gap
- 価格: 楽天市場 7,980円、Yahoo!ショッピング 7,998円（12/18 確認・送料別）
- 1 行目: PR｜セラミックヒーター、楽天市場で7,980円
- 音: 0〜5.5 秒（女優の声＋BGM）平均 -16.6 dB（-13 LUFS）、6〜8.5 秒（BGM だけ）平均 -14.8 dB（-12.5 LUFS）。-14 LUFS にそろえた後の BGM の音量 0.32 → 1
- AI 女優: あり（runway-auto-product-reel-20261218-a3・セリフ「これ、うちにも欲しい！どこで買えるか、見てみて！」）
- 予定: 2026-12-19T04:30:00Z（間に合わなければ 1 時間後、それも過ぎたら翌日 12:15）・Threads 15 分後・ストーリーズ 30 分後
- 動画: https://hoshilu.app/social/reels/product/20261218.mp4
- スクショ（0・7・11 秒）: ![2026-12-18-product-reel-00s.jpg](assets/2026-12-18-product-reel-00s.jpg) ![2026-12-18-product-reel-07s.jpg](assets/2026-12-18-product-reel-07s.jpg) ![2026-12-18-product-reel-11s.jpg](assets/2026-12-18-product-reel-11s.jpg)

### 2026-12-19 自動（scripts/product-reel.mjs）: 商品紹介リール 2026-12-19 を作成（統括の確認待ち。合格なら tools/line-worker/ops/social/product-reel-approvals.json に {"date": "2026-12-19", "ok": true, "by": "cowork"} を足す）
- 商品: 【クーポンで最安5580円】「楽天1位」加湿器 ハイブリッド加湿器 大容量 5L 超音波式 加熱式 加湿器 おしゃれ 4重除菌 6段階調節 卓上加湿器 上部給水 湿度設定 自動湿度調節 空焚き防止 UVライト付き タイマー アロマ対応 静音（RAKUTEN:liberesta:10000108）・選び方 owner_pick／where_to_buy
- 価格: 楽天市場 6,780円（12/19 確認・送料別）
- 1 行目: PR｜ハイブリッド加湿器5l、楽天市場で6,780円
- 音: 0〜5.5 秒（BGM）平均 -15.2 dB（-12.8 LUFS）、6〜8.5 秒（BGM だけ）平均 -14.8 dB（-12.4 LUFS）。-14 LUFS にそろえた後の BGM の音量 0.32 → 1
- AI 女優: なし（0 円版）
- 予定: 2026-12-19T12:45:00Z（間に合わなければ 1 時間後、それも過ぎたら翌日 12:15）・Threads 15 分後・ストーリーズ 30 分後
- 動画: https://hoshilu.app/social/reels/product/20261219.mp4
- スクショ（0・7・11 秒）: ![2026-12-19-product-reel-00s.jpg](assets/2026-12-19-product-reel-00s.jpg) ![2026-12-19-product-reel-07s.jpg](assets/2026-12-19-product-reel-07s.jpg) ![2026-12-19-product-reel-11s.jpg](assets/2026-12-19-product-reel-11s.jpg)

### 2026-12-19 自動（scripts/product-reel.mjs）: 商品紹介リール 2026-12-19 を作成（統括の確認待ち。合格なら tools/line-worker/ops/social/product-reel-approvals.json に {"date": "2026-12-19", "ok": true, "by": "cowork"} を足す）
- 商品: 【クーポンで最安5580円】「楽天1位」加湿器 ハイブリッド加湿器 大容量 5L 超音波式 加熱式 加湿器 おしゃれ 4重除菌 6段階調節 卓上加湿器 上部給水 湿度設定 自動湿度調節 空焚き防止 UVライト付き タイマー アロマ対応 静音（RAKUTEN:liberesta:10000108）・選び方 owner_pick／where_to_buy
- 価格: 楽天市場 6,780円（12/19 確認・送料別）
- 1 行目: PR｜ハイブリッド加湿器5L、楽天市場で6,780円
- 音: 0〜5.5 秒（BGM）平均 -15.2 dB（-12.8 LUFS）、6〜8.5 秒（BGM だけ）平均 -14.8 dB（-12.4 LUFS）。-14 LUFS にそろえた後の BGM の音量 0.32 → 1
- AI 女優: なし（0 円版）
- 予定: 2026-12-19T12:45:00Z（間に合わなければ 1 時間後、それも過ぎたら翌日 12:15）・Threads 15 分後・ストーリーズ 30 分後
- 動画: https://hoshilu.app/social/reels/product/20261219.mp4
- スクショ（0・7・11 秒）: ![2026-12-19-product-reel-00s.jpg](assets/2026-12-19-product-reel-00s.jpg) ![2026-12-19-product-reel-07s.jpg](assets/2026-12-19-product-reel-07s.jpg) ![2026-12-19-product-reel-11s.jpg](assets/2026-12-19-product-reel-11s.jpg)

### 2026-12-20 自動（scripts/product-reel.mjs）: 商品紹介リール 2026-12-20 を作成
- 商品: d'Alba ダルバ ホワイトトリュフ スプレー セラム 50ml 100ml ファーストスプレーセラム バイタルスプレーセラム ミスト 導入美容液 化粧水 保湿 潤い ツヤ 乾燥 スキンケア 韓国（RAKUTEN:suzuyaebisudo:10000555）・選び方 owner_pick／where_to_buy
- 価格: 楽天市場 1,780円（12/20 確認・送料別）
- 1 行目: PR｜ダルバミスト50ml、楽天市場で1,780円
- 音: 0〜5.5 秒（BGM）平均 -15.2 dB（-12.8 LUFS）、6〜8.5 秒（BGM だけ）平均 -14.8 dB（-12.4 LUFS）。-14 LUFS にそろえた後の BGM の音量 0.32 → 1
- AI 女優: なし（0 円版）
- 予定: 12:15 JST・Threads 15 分後・ストーリーズ 30 分後
- 動画: https://hoshilu.app/social/reels/product/20261220.mp4
- スクショ（0・7・11 秒）: ![2026-12-20-product-reel-00s.jpg](assets/2026-12-20-product-reel-00s.jpg) ![2026-12-20-product-reel-07s.jpg](assets/2026-12-20-product-reel-07s.jpg) ![2026-12-20-product-reel-11s.jpg](assets/2026-12-20-product-reel-11s.jpg)

### 2026-12-20 自動（scripts/product-reel.mjs）: 商品紹介リール 2026-12-21 を作成
- 商品: 【クーポンで最安5580円】「楽天1位」加湿器 ハイブリッド加湿器 大容量 5L 超音波式 加熱式 加湿器 おしゃれ 4重除菌 6段階調節 卓上加湿器 上部給水 湿度設定 自動湿度調節 空焚き防止 UVライト付き タイマー アロマ対応 静音（RAKUTEN:liberesta:10000108）・選び方 owner_pick／where_to_buy
- 価格: 楽天市場 6,780円（12/20 確認・送料込み）
- 1 行目: PR｜ハイブリッド加湿器5L、楽天市場で6,780円
- 音: 0〜5.5 秒（BGM）平均 -15.2 dB（-12.8 LUFS）、6〜8.5 秒（BGM だけ）平均 -14.8 dB（-12.4 LUFS）。-14 LUFS にそろえた後の BGM の音量 0.32 → 1
- AI 女優: なし（0 円版）
- 予定: 12:15 JST・Threads 15 分後・ストーリーズ 30 分後
- 動画: https://hoshilu.app/social/reels/product/20261221.mp4
- スクショ（0・7・11 秒）: ![2026-12-21-product-reel-00s.jpg](assets/2026-12-21-product-reel-00s.jpg) ![2026-12-21-product-reel-07s.jpg](assets/2026-12-21-product-reel-07s.jpg) ![2026-12-21-product-reel-11s.jpg](assets/2026-12-21-product-reel-11s.jpg)

### 2026-12-21 自動（scripts/product-reel.mjs）: 商品紹介リール 2026-12-22 を作成
- 商品: シャープ【SHARP】加湿空気清浄機 ホワイト 空清〜23畳 加湿空清〜15畳 エントリーモデル KC-T50-W【プラズマクラスター7000搭載】（RAKUTEN:kaden-sakura:10166553 / JAN:4550556135856）・選び方 owner_pick／price_gap
- 価格: 楽天市場 23,800円、Yahoo!ショッピング 24,980円（12/21 確認・送料は販売ページで確認）
- 1 行目: PR｜楽天とYahoo!で1,180円の差｜シャープ
- 音: 0〜5.5 秒（BGM）平均 -15.2 dB（-12.8 LUFS）、6〜8.5 秒（BGM だけ）平均 -14.8 dB（-12.4 LUFS）。-14 LUFS にそろえた後の BGM の音量 0.32 → 1
- AI 女優: なし（0 円版）
- 予定: 2026-12-22T12:45:00Z（間に合わなければ 1 時間後、それも過ぎたら翌日 12:15）・Threads 15 分後・ストーリーズ 30 分後
- 動画: https://hoshilu.app/social/reels/product/20261222.mp4
- スクショ（0・7・11 秒）: ![2026-12-22-product-reel-00s.jpg](assets/2026-12-22-product-reel-00s.jpg) ![2026-12-22-product-reel-07s.jpg](assets/2026-12-22-product-reel-07s.jpg) ![2026-12-22-product-reel-11s.jpg](assets/2026-12-22-product-reel-11s.jpg)

### 2026-12-22 自動（scripts/product-reel.mjs）: 商品紹介リール 2026-12-23 を作成
- 商品: UCC DRIPPOD ドリップポッド DP3 ホワイト カプセル式コーヒーメーカー ドリップマシン コーヒーメーカー コーヒーマシン レギュラーコーヒー おしゃれ カプセルコーヒー 本体 珈琲 UCC上島珈琲 【3〜4営業日以内に出荷】[（RAKUTEN:officeoasis:10216453 / JAN:4901201136917）・選び方 owner_pick／price_gap
- 価格: Yahoo!ショッピング 10,978円、楽天市場 12,800円（12/22 確認・送料込み）
- 1 行目: PR｜楽天とYahoo!で1,822円の差｜UCC
- 音: 0〜5.5 秒（BGM）平均 -15.2 dB（-12.8 LUFS）、6〜8.5 秒（BGM だけ）平均 -14.8 dB（-12.4 LUFS）。-14 LUFS にそろえた後の BGM の音量 0.32 → 1
- AI 女優: なし（0 円版）
- 予定: 12:15 JST・Threads 15 分後・ストーリーズ 30 分後
- 動画: https://hoshilu.app/social/reels/product/20261223.mp4
- スクショ（0・7・11 秒）: ![2026-12-23-product-reel-00s.jpg](assets/2026-12-23-product-reel-00s.jpg) ![2026-12-23-product-reel-07s.jpg](assets/2026-12-23-product-reel-07s.jpg) ![2026-12-23-product-reel-11s.jpg](assets/2026-12-23-product-reel-11s.jpg)

### 2026-12-23 自動（scripts/product-reel.mjs）: 商品紹介リール 2026-12-24 を作成
- 商品: 【保証付】【国内正規品】Refa リファ ストレートアイロン プロ ホワイト RE-AT-02A【年中無休 全国送料無料 最強翌日配送】【500円クーポン発行中】（RAKUTEN:bearmarche:10001461 / JAN:4974011801917）・選び方 owner_pick／price_gap
- 価格: 楽天市場 22,900円、Yahoo!ショッピング 23,000円（12/23 確認・送料込み）
- 1 行目: PR｜リファ、楽天市場で22,900円
- 音: 0〜5.5 秒（BGM）平均 -15.2 dB（-12.8 LUFS）、6〜8.5 秒（BGM だけ）平均 -14.8 dB（-12.4 LUFS）。-14 LUFS にそろえた後の BGM の音量 0.32 → 1
- AI 女優: なし（0 円版）
- 予定: 2026-12-24T12:45:00Z（間に合わなければ 1 時間後、それも過ぎたら翌日 12:15）・Threads 15 分後・ストーリーズ 30 分後
- 動画: https://hoshilu.app/social/reels/product/20261224.mp4
- スクショ（0・7・11 秒）: ![2026-12-24-product-reel-00s.jpg](assets/2026-12-24-product-reel-00s.jpg) ![2026-12-24-product-reel-07s.jpg](assets/2026-12-24-product-reel-07s.jpg) ![2026-12-24-product-reel-11s.jpg](assets/2026-12-24-product-reel-11s.jpg)

### 2026-12-24 自動（scripts/product-reel.mjs）: 商品紹介リール 2026-12-25 を作成
- 商品: 毛玉取り 電動 充電式 【 毛玉クリーナー 毛だまトレタ スピードタイプ TEC-KD4000 】 コードレス 51mm大型カッター 6枚刃 3段階調整 風合いガード 衣類 ニット セーター ソファ クッション 静音 コンパクト 軽量 衣替（RAKUTEN:tescom-japan:10000529 / JAN:4975302543011）・選び方 owner_pick／price_gap
- 価格: 楽天市場 2,779円、Yahoo!ショッピング 2,780円（12/24 確認・送料は販売ページで確認）
- 1 行目: PR｜毛玉取り器充電式6枚刃、楽天市場で2,779円
- 音: 0〜5.5 秒（BGM）平均 -15.2 dB（-12.8 LUFS）、6〜8.5 秒（BGM だけ）平均 -14.8 dB（-12.4 LUFS）。-14 LUFS にそろえた後の BGM の音量 0.32 → 1
- AI 女優: なし（0 円版）
- 予定: 12:15 JST・Threads 15 分後・ストーリーズ 30 分後
- 動画: https://hoshilu.app/social/reels/product/20261225.mp4
- スクショ（0・7・11 秒）: ![2026-12-25-product-reel-00s.jpg](assets/2026-12-25-product-reel-00s.jpg) ![2026-12-25-product-reel-07s.jpg](assets/2026-12-25-product-reel-07s.jpg) ![2026-12-25-product-reel-11s.jpg](assets/2026-12-25-product-reel-11s.jpg)

### 2026-12-25 自動（scripts/product-reel.mjs）: 商品紹介リール 2026-12-26 を作成
- 商品: タイガー TIGER 業務用蒸気レス電気ケトル 「わく子」（0．8L） PCJ-H081-H（RAKUTEN:r-kojima:10970998 / JAN:4904710425237）・選び方 owner_pick／price_gap
- 価格: 楽天市場 7,450円、Yahoo!ショッピング 7,800円（12/25 確認・送料込み）
- 1 行目: PR｜楽天とYahoo!で350円の差｜タイガー
- 音: 0〜5.5 秒（BGM）平均 -15.2 dB（-12.8 LUFS）、6〜8.5 秒（BGM だけ）平均 -14.8 dB（-12.4 LUFS）。-14 LUFS にそろえた後の BGM の音量 0.32 → 1
- AI 女優: なし（0 円版）
- 予定: 2026-12-26T12:45:00Z（間に合わなければ 1 時間後、それも過ぎたら翌日 12:15）・Threads 15 分後・ストーリーズ 30 分後
- 動画: https://hoshilu.app/social/reels/product/20261226.mp4
- スクショ（0・7・11 秒）: ![2026-12-26-product-reel-00s.jpg](assets/2026-12-26-product-reel-00s.jpg) ![2026-12-26-product-reel-07s.jpg](assets/2026-12-26-product-reel-07s.jpg) ![2026-12-26-product-reel-11s.jpg](assets/2026-12-26-product-reel-11s.jpg)

### 2026-12-26 自動（scripts/product-reel.mjs）: 商品紹介リール 2026-12-27 を作成
- 商品: azuma ブラシ BA719 アズマジック薄型ブラシ やわらかめ [444600] 444600 販売単位：1（RAKUTEN:loupe-studio:11498750 / JAN:4970190444600）・選び方 owner_pick／price_gap
- 価格: 楽天市場 591円、Yahoo!ショッピング 700円（12/26 確認・送料は販売ページで確認）
- 1 行目: PR｜アズマジック薄型ブラシ、楽天市場で591円
- 音: 0〜5.5 秒（BGM）平均 -15.2 dB（-12.8 LUFS）、6〜8.5 秒（BGM だけ）平均 -14.8 dB（-12.4 LUFS）。-14 LUFS にそろえた後の BGM の音量 0.32 → 1
- AI 女優: なし（0 円版）
- 予定: 12:15 JST・Threads 15 分後・ストーリーズ 30 分後
- 動画: https://hoshilu.app/social/reels/product/20261227.mp4
- スクショ（0・7・11 秒）: ![2026-12-27-product-reel-00s.jpg](assets/2026-12-27-product-reel-00s.jpg) ![2026-12-27-product-reel-07s.jpg](assets/2026-12-27-product-reel-07s.jpg) ![2026-12-27-product-reel-11s.jpg](assets/2026-12-27-product-reel-11s.jpg)

### 2026-12-27 自動（scripts/product-reel.mjs）: 商品紹介リール 2026-12-28 を作成
- 商品: Shark（シャーク） スティッククリーナー 0622356267045 EVOPOWER SYSTEM STD+ CS150JAE (ホワイト)（RAKUTEN:popai:10030764 / JAN:0622356267045）・選び方 owner_pick／price_gap
- 価格: Yahoo!ショッピング 31,790円、楽天市場 45,815円（12/27 確認・送料は販売ページで確認）
- 1 行目: PR｜楽天とYahoo!で14,025円の差｜Shark
- 音: 0〜5.5 秒（女優の声＋BGM）平均 -16 dB（-12 LUFS）、6〜8.5 秒（BGM だけ）平均 -14.9 dB（-12.4 LUFS）。-14 LUFS にそろえた後の BGM の音量 0.32 → 1
- AI 女優: あり（runway-auto-product-reel-20261228-a1・セリフ「ねえ、これ知ってる？どのお店がいいか、見てみて！」）
- 予定: 12:15 JST・Threads 15 分後・ストーリーズ 30 分後
- 動画: https://hoshilu.app/social/reels/product/20261228.mp4
- スクショ（0・7・11 秒）: ![2026-12-28-product-reel-00s.jpg](assets/2026-12-28-product-reel-00s.jpg) ![2026-12-28-product-reel-07s.jpg](assets/2026-12-28-product-reel-07s.jpg) ![2026-12-28-product-reel-11s.jpg](assets/2026-12-28-product-reel-11s.jpg)

### 2026-12-28 自動（scripts/product-reel.mjs）: 商品紹介リール 2026-12-29 を作成
- 商品: Attenir アテニア スキンクリア クレンズ オイルAe アロマタイプ 175mL リフレシングシトラスの香り レギュラーボトル クレンジングオイル[ギフトラッピング対応]（RAKUTEN:daikisone:10000150 / JAN:4533899285426）・選び方 owner_pick／price_gap
- 価格: 楽天市場 2,198円、Yahoo!ショッピング 2,200円（12/28 確認・送料込み）
- 1 行目: PR｜アテニア、楽天市場で2,198円
- 音: 0〜5.5 秒（BGM）平均 -15.2 dB（-12.8 LUFS）、6〜8.5 秒（BGM だけ）平均 -14.8 dB（-12.4 LUFS）。-14 LUFS にそろえた後の BGM の音量 0.32 → 1
- AI 女優: なし（0 円版）
- 予定: 12:15 JST・Threads 15 分後・ストーリーズ 30 分後
- 動画: https://hoshilu.app/social/reels/product/20261229.mp4
- スクショ（0・7・11 秒）: ![2026-12-29-product-reel-00s.jpg](assets/2026-12-29-product-reel-00s.jpg) ![2026-12-29-product-reel-07s.jpg](assets/2026-12-29-product-reel-07s.jpg) ![2026-12-29-product-reel-11s.jpg](assets/2026-12-29-product-reel-11s.jpg)

### 2026-12-28 自動（scripts/product-reel.mjs）: 商品紹介リール 2026-12-28 を作成
- 商品: Shark（シャーク） スティッククリーナー 0622356267045 EVOPOWER SYSTEM STD+ CS150JAE (ホワイト)（RAKUTEN:popai:10030764 / JAN:0622356267045）・選び方 owner_pick／price_gap
- 価格: Yahoo!ショッピング 31,790円、楽天市場 45,815円（12/27 確認・送料は販売ページで確認）
- 1 行目: PR｜楽天とYahoo!で14,025円の差｜Shark
- 音: 0〜5.5 秒（女優の声＋BGM）平均 -16 dB（-12 LUFS）、6〜8.5 秒（BGM だけ）平均 -14.9 dB（-12.4 LUFS）。-14 LUFS にそろえた後の BGM の音量 0.32 → 1
- AI 女優: あり（runway-auto-product-reel-20261228-a1・セリフ「ねえ、これ知ってる？どのお店がいいか、見てみて！」）
- 予定: 2026-12-28T15:19:00Z（間に合わなければ 1 時間後、それも過ぎたら翌日 12:15）・Threads 15 分後・ストーリーズ 30 分後
- 動画: https://hoshilu.app/social/reels/product/20261228.mp4
- スクショ（0・7・11 秒）: ![2026-12-28-product-reel-00s.jpg](assets/2026-12-28-product-reel-00s.jpg) ![2026-12-28-product-reel-07s.jpg](assets/2026-12-28-product-reel-07s.jpg) ![2026-12-28-product-reel-11s.jpg](assets/2026-12-28-product-reel-11s.jpg)

### 2026-12-29 自動（scripts/product-reel.mjs）: 商品紹介リール 2026-12-30 を作成
- 商品: 【新品】DeLonghi デロンギ 全自動コーヒーマシン マグニフィカ スタート ECAM22062B ブラック（RAKUTEN:auc-worldichi:10032954 / JAN:4988371024831）・選び方 owner_pick／price_gap
- 価格: Yahoo!ショッピング 106,189円、楽天市場 152,297円（12/29 確認・送料込み）
- 1 行目: PR｜楽天とYahoo!で46,108円の差｜デロンギ
- 音: 0〜5.5 秒（女優の声＋BGM）平均 -18.5 dB（-14.5 LUFS）、6〜8.5 秒（BGM だけ）平均 -14.9 dB（-12.4 LUFS）。-14 LUFS にそろえた後の BGM の音量 0.32 → 1
- AI 女優: あり（runway-auto-product-reel-20261230-a1・セリフ「ねえ、これ知ってる？値段、お店でちがうんだって！」）
- 予定: 2026-12-30T12:45:00Z（間に合わなければ 1 時間後、それも過ぎたら翌日 12:15）・Threads 15 分後・ストーリーズ 30 分後
- 動画: https://hoshilu.app/social/reels/product/20261230.mp4
- スクショ（0・7・11 秒）: ![2026-12-30-product-reel-00s.jpg](assets/2026-12-30-product-reel-00s.jpg) ![2026-12-30-product-reel-07s.jpg](assets/2026-12-30-product-reel-07s.jpg) ![2026-12-30-product-reel-11s.jpg](assets/2026-12-30-product-reel-11s.jpg)

### 2026-12-30 自動（scripts/product-reel.mjs）: 商品紹介リール 2026-12-31 を作成
- 商品: スムースエピ パワー＆クール グレー パナソニック ES-WG0B-H（RAKUTEN:b-surprise2:10136144 / JAN:4549980872321）・選び方 owner_pick／price_gap
- 価格: 楽天市場 119,889円、Yahoo!ショッピング 124,935円（12/30 確認・送料込み）
- 1 行目: PR｜楽天とYahoo!で5,046円の差｜パナソニック
- 音: 0〜5.5 秒（BGM）平均 -15.2 dB（-12.8 LUFS）、6〜8.5 秒（BGM だけ）平均 -14.8 dB（-12.4 LUFS）。-14 LUFS にそろえた後の BGM の音量 0.32 → 1
- AI 女優: なし（0 円版）
- 予定: 12:15 JST・Threads 15 分後・ストーリーズ 30 分後
- 動画: https://hoshilu.app/social/reels/product/20261231.mp4
- スクショ（0・7・11 秒）: ![2026-12-31-product-reel-00s.jpg](assets/2026-12-31-product-reel-00s.jpg) ![2026-12-31-product-reel-07s.jpg](assets/2026-12-31-product-reel-07s.jpg) ![2026-12-31-product-reel-11s.jpg](assets/2026-12-31-product-reel-11s.jpg)

### 2027-01-02 自動（scripts/product-reel.mjs）: 商品紹介リール 2027-01-02 を作成
- 商品: レディース 【ADIDAS】 アディダス OZGAIA W オズガイア W KZ7072 ABC-MART限定（RAKUTEN:abc-mart:10148972）・選び方 price_drop／price_drop
- 価格: 楽天市場 8,789円（1/1 確認・送料込み）
- 1 行目: PR｜レディース アディダス、2週間で 4,411円 下がった
- 音: 0〜5.5 秒（BGM）平均 -15.2 dB（-12.8 LUFS）、6〜8.5 秒（BGM だけ）平均 -14.8 dB（-12.4 LUFS）。-14 LUFS にそろえた後の BGM の音量 0.32 → 1
- AI 女優: なし（0 円版）
- 予定: 12:15 JST・Threads 15 分後・ストーリーズ 30 分後
- 動画: https://hoshilu.app/social/reels/product/20270102.mp4
- スクショ（0・7・11 秒）: ![2027-01-02-product-reel-00s.jpg](assets/2027-01-02-product-reel-00s.jpg) ![2027-01-02-product-reel-07s.jpg](assets/2027-01-02-product-reel-07s.jpg) ![2027-01-02-product-reel-11s.jpg](assets/2027-01-02-product-reel-11s.jpg)

### 2027-01-02 自動（scripts/product-reel.mjs）: 商品紹介リール 2027-01-03 を作成
- 商品: 【公式】 Roomba Mini Slim + SlimCharge ルンバ アイロボット ロボット掃除機 ルンバミニ お掃除ロボット 床拭き 拭き掃除 マッピング 小型 薄型 i（RAKUTEN:irobotstore:10000581）・選び方 price_drop／price_drop
- 価格: 楽天市場 29,800円（1/2 確認・送料込み）
- 1 行目: PR｜Roomba Mini、2週間で 10,000円 下がった
- 音: 0〜5.5 秒（BGM）平均 -15.2 dB（-12.8 LUFS）、6〜8.5 秒（BGM だけ）平均 -14.8 dB（-12.4 LUFS）。-14 LUFS にそろえた後の BGM の音量 0.32 → 1
- AI 女優: なし（0 円版）
- 予定: 2027-01-03T12:45:00Z（間に合わなければ 1 時間後、それも過ぎたら翌日 12:15）・Threads 15 分後・ストーリーズ 30 分後
- 動画: https://hoshilu.app/social/reels/product/20270103.mp4
- スクショ（0・7・11 秒）: ![2027-01-03-product-reel-00s.jpg](assets/2027-01-03-product-reel-00s.jpg) ![2027-01-03-product-reel-07s.jpg](assets/2027-01-03-product-reel-07s.jpg) ![2027-01-03-product-reel-11s.jpg](assets/2027-01-03-product-reel-11s.jpg)
