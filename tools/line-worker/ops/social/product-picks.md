# 商品紹介リールの指名（product-picks.json）

大隆さんが「これ紹介して」と言った商品を、`product-picks.json` に 1 行足すと、次の商品紹介リール（毎日 1 本の Instagram リール。時刻は 12:15 JST。12/22〜1/4 の 0 円版は 1 日おきに 21:45 JST、`product-reel-settings.json` の `zero_yen_night_slot`）で最優先に出ます。

- 形: `{ "query": "検索語" }` か `{ "url": "https://item.rakuten.co.jp/<店>/<商品>/" }`。あわせて `"added": "YYYY-MM-DD"`, `"by": "owner"`。
- 検索語は、楽天市場の公式 API の商品検索で探します。言葉が全部、商品名に入っている商品の中から、楽天の検索の並びの一番上を選びます。見つからない時は、その日は値下がりの商品を出します。
- 出した行は消さずに、`record_key`（商品）と `posted_at`（出した日）が書き足されます。
- `posted_at` は、その日の Instagram リールの行が **PUBLISHED になった時だけ**書きます（統括 2026-12-20 決定 1）。予約の時には書かず、次の実行の最初に `social_post_queue` を読んで PUBLISHED を確かめてから書きます。REVIEW_REQUIRED／CANCELLED で終わった指名は `posted_at` が付かないので、また選べます（手で外した時は `queued_not_published` に日付と理由を残します）。
- 直近 14 日の判定（Worker）は、その日の商品紹介リールの行が APPROVED／PUBLISHING／PUBLISHED の商品・指名を選びません。予約中（APPROVED）も入れているのは、公開前の同じ指名を翌日にもう一度選ばないためです。REVIEW_REQUIRED／CANCELLED だけの日の商品は除きません。
- 仕組み: `scripts/product-reel.mjs`（GitHub Actions `product-reel.yml`、毎朝の定時の撮影のあと）と、Worker の `/api/social/product-reel-pick`（`src/product-reels.mjs`）。
- 依頼の元: `docs/handoff/claude-inbox/2026-12-17-cowork-auto-product-reels.md`、数え方の変更: `docs/handoff/claude-inbox/2026-12-20-cowork-product-reels-improve.md`
