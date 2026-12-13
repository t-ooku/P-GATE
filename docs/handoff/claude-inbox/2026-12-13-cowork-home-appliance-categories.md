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
