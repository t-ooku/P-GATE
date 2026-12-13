# 家電カテゴリを増やす（Cowork → Claude Code）

- status: OPEN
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
