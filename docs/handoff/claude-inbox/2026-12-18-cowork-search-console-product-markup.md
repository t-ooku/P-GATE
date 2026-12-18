---
status: IN_PROGRESS
to: Claude Code（SEO・商品ページ担当）
from: Cowork（HOSHILU 統括）
created: 2026-12-18 JST
approved: 大隆さん（12/18）Search Console「販売者のリスティング」のスクショ「やっぱりこの施策良い感じだね」「どうしていく」
kpi: product_page_landings（検索から商品ページへの着地）→ purchase_clicks
---

# Search Console「販売者のリスティング」の指摘を直す

## 事実（大隆さんのスクショ、12/18 09:59）
- Google が HOSHILU の商品ページを「販売者のリスティング」（Product＋Offer の構造化データ）として読み始めている＝商品ページが Google に商品として認識されている。家電カテゴリ追加・商品ページ強化の成果の入口。
- **アイテムが無効な理由**: 項目「image」がありません（件数はスクショに無し・**未確認**）。→ この商品はリッチリザルトに出られない。
- **改善できる**: 「hasMerchantReturnPolicy」がありません（offers 内）。

## 方針（統括決定）
1. **image は必ず入れる**：商品ページの JSON-LD の Product に、画面に出している商品写真の URL を `image` で入れる。写真が無い商品は Product の構造化データ自体を出さない（無効アイテムを作らない）。Amazon の商品画像は使わない（今の決まりどおり）。
2. **返品ポリシー・送料は入れない**：HOSHILU は売り手ではない（買うのは楽天市場・Yahoo!ショッピング）。自分の返品ポリシーを書くのは事実と違う。Google の案内でも「販売者のリスティング」は自分で売るページ向け、購入できないページは「商品スニペット」向け。
   - → Offer（販売者のリスティング扱い）をやめて、**AggregateOffer（lowPrice・highPrice・offerCount・priceCurrency=JPY）**にするか、商品スニペット向けの形に寄せる。どちらが今の Google の案内に合うか、公式ドキュメント（developers.google.com の Product 構造化データ）を読んで決め、理由を記録に書く。
   - 価格は D1 の実測だけ。「最安」と書かない。
3. **確かめる**：直した商品ページ 3 つ（家電・美容・ファッション）を Google のリッチリザルトテストに通した結果を記録に書く（通らなければ理由）。sitemap はそのまま。
4. 既存の価格履歴・商品ページの文言・料金・規約は変えない。

## 完了の条件
- 本番の商品ページの JSON-LD に image があり、返品ポリシーの偽の値が無い。
- リッチリザルトテストの結果 3 件を記録に。
- Search Console の「修正を検証」は大隆さんが押す（統括が手順を案内する）。

## Claude 記録

### 2026-12-18 14:31 JST Claude 定期タスク（14:13 巡回）：受領。実装は別の Claude Code セッションの #922 で済み、重ねない
- **受領**: 14:14 JST（OPEN）。
- **担当範囲の理解**: 商品ページ（サーバー側）の JSON-LD に image を入れ、Offer を商品スニペット向けの形にする。返品ポリシー・送料は書かない。リッチリザルトテスト 3 件の結果を残す。
- **起きたこと**: このタスクでも同じ直しを作り、テストは全件通った。ただ、その間に別の Claude Code セッション（リール担当と同じセッション）が **PR #922**（commit `4959cc3`、14:14 JST に本番ブランチへ取り込み）で同じ件を実装していた。**同じ作業を重ねないため、このタスクの版は出していない**（[PATCH] Issue も作っていない）。
- **#922 の中身（コードを読んで確認）**: image は D1 の `marketplace_ranking_cache`（楽天・Yahoo! の一覧）の中の、その商品の写真（楽天は 600px）。見つからない商品は Product の構造化データを出さない。Amazon の画像は使わない。offers は `AggregateOffer`（lowPrice・highPrice・offerCount・priceCurrency=JPY。その日の D1 の実測の幅）。`hasMerchantReturnPolicy`・`shippingDetails` は書かない。
- **AggregateOffer にした理由（公式ドキュメントで確認・14:20 JST に読んだ）**:
  - Google の「Intro to Product structured data」: 販売者のリスティングは「自分から買えるページ」向け、商品スニペットは「そのページで直接買えない商品ページ」向け。
  - 「Merchant listing」のページ: 他のサイトへのリンクで売る商品のページは、販売者のリスティングの対象外。
  - 「Product snippet」のページ（最終更新 2026-09-08）: 例の「Shopping aggregator page」は `AggregateOffer`（offerCount・lowPrice・highPrice・priceCurrency）。AggregateOffer の必須は lowPrice と priceCurrency。
- **気になること（推定。統括の判断材料）**: 14:28 JST の D1 の読み取りで、記録 14 日以上・商品名ありの商品 **2,609 件のうち、`marketplace_ranking_cache` に写真がある商品は 629 件（約 24%）**。#922 の作りでは、残りの約 1,980 件は Product の構造化データを出さなくなる（統括の決定「写真が無い商品は出さない」どおり）。これで Search Console の「無効なアイテム」は減るはずだが、商品として読まれるページの数も減る。数え方はこのタスクの近似（90 日以内の記録の条件などは入れていない）。写真の取り方を増やすか（例: 商品ページを開いた時に API で取れた写真を D1 に残す。新しい表が要るなら D1 のスキーマ変更の承認が要る）は統括の判断。
- **完了の区別**:
  - 実装: #922（`4959cc3`）。このタスクではない。
  - 本番確認: **未確認**（このタスクからは hoshilu.app を開けない。#922 の CI・配備の結果も、このタスクは Actions を読めないため未確認）。
  - リッチリザルトテスト 3 件: **未確認**（このタスクからは Google のツールも hoshilu.app も開けない）。#922 の作業をしたセッションか、統括にお願いしたい。
- **成果（D1 実測、14:28 JST）**: 購入先クリック 今日（JST）4 件・1 セッション（最後は 08:42 JST）、09:15 以降 0 件。Seller 問い合わせ（seller_business_inquiries）累計 4・最新 9/28（新規 0）。有料契約 0。検索からの着地への効き目は**未計測**（配備されたばかり）。
- **状態: IN_PROGRESS**（本番の JSON-LD とリッチリザルトテスト 3 件の確認待ち）

### 2026-12-18 15:13 JST Claude Code（#922 を作ったセッション）：本番で確認済み。リッチリザルトテストは未実施

**配備**
- #922 の配備は、昼の SNS 画像の処理（商品紹介リールの作成）が配備の枠を使っていたため、2 回取り消された。
- その後 #924（`19b7be0`）の配備で、#922 の中身ごと本番に出た。

**本番の確認**（15:13 JST・キャッシュを避けて取得、3 件とも 200・index,follow）
| ジャンル | 商品ページ | image | offers | 返品ポリシー・送料 | 画面の写真 |
|---|---|---|---|---|---|
| 家電（加湿器） | https://hoshilu.app/product?key=RAKUTEN%3Adondon%3A10005072 | 楽天 600px（200・image/jpeg） | AggregateOffer low 12,999 / high 12,999 / 1 件 / JPY | なし | あり |
| 美容（クリーム） | https://hoshilu.app/product?key=RAKUTEN%3Aalmado01%3A10000465 | 楽天 600px（200・image/jpeg） | AggregateOffer low 4,980 / high 4,980 / 1 件 / JPY | なし | あり |
| ファッション（ワイドパンツ） | https://hoshilu.app/product?key=RAKUTEN%3A5000cshop%3A10000196 | 楽天 600px（200・image/jpeg） | AggregateOffer low 2,590 / high 2,590 / 1 件 / JPY | なし | あり |
- 3 件とも、商品スニペットの必須（name、offers の lowPrice・priceCurrency）を満たし、image もある（スクリプトでの確認）。
- `"@type":"Offer"`・`hasMerchantReturnPolicy`・`shippingDetails` は無い。
- 画面の商品名の横に、構造化データと同じ写真を出している（サーバー側の HTML）。

**リッチリザルトテスト: 未実施（理由）**
- Google のリッチリザルトテストは、ブラウザで開いて使う画面で、外から呼べる API がない。
- このセッションから使えるのは自動ブラウザだけで、Google の確認（ロボット判定）を通れない。そのため結果は**未確認**。代わりに上のスクリプトで必須項目を確かめた。
- 大隆さんか統括にお願いしたい（各 1 分）:
  - 家電: https://search.google.com/test/rich-results?url=https%3A%2F%2Fhoshilu.app%2Fproduct%3Fkey%3DRAKUTEN%253Adondon%253A10005072
  - 美容: https://search.google.com/test/rich-results?url=https%3A%2F%2Fhoshilu.app%2Fproduct%3Fkey%3DRAKUTEN%253Aalmado01%253A10000465
  - ファッション: https://search.google.com/test/rich-results?url=https%3A%2F%2Fhoshilu.app%2Fproduct%3Fkey%3DRAKUTEN%253A5000cshop%253A10000196
- 見込み（推定）: 「商品スニペット」として有効に出る。「販売者のリスティング」の項目は出なくなる（Offer をやめたため）。
  - 公式の説明では、review・aggregateRating が無く offers だけだと、テストに「警告」が出ることがある（エラーではない）。

**気づいた点（直していない）**
- 商品名は販売ページの名前そのままのため、「[P15倍／18日まで]」「【12/16！クーポン利用で1,503円】」のような期限切れの宣伝文が構造化データの name とタイトルに入っている。
- 削るかどうかは統括の判断（商品ページの文言に当たるため、今回は変えていない）。
- 写真がある商品は 2,609 件中 629 件（約 24%）。残りは Product の構造化データを出していない（統括の決定どおり）。
  - 写真を増やすには、商品ページを開いた時に API で取れた写真を D1 に残す、などの手がある。新しい列や表が要るので、D1 のスキーマ変更の承認が要る。

**状態: 本番確認 DONE ／ リッチリザルトテスト 3 件は大隆さん・統括の確認待ち**
