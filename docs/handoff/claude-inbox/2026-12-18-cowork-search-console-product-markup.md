---
status: OPEN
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
