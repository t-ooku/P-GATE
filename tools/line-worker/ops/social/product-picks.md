# 商品紹介リールの指名（product-picks.json）

大隆さんが「これ紹介して」と言った商品を、`product-picks.json` に 1 行足すと、次の商品紹介リール（毎日 12:15 JST の Instagram リール）で最優先に出ます。

- 形: `{ "query": "検索語" }` か `{ "url": "https://item.rakuten.co.jp/<店>/<商品>/" }`。あわせて `"added": "YYYY-MM-DD"`, `"by": "owner"`。
- 検索語は、楽天市場の公式 API の商品検索で探します。言葉が全部、商品名に入っている商品の中から、楽天の検索の並びの一番上を選びます。見つからない時は、その日は値下がりの商品を出します。
- 出した行は消さずに、`posted_at`（出した日）と `record_key`（商品）が書き足されます。直近 14 日に出した商品・指名は、もう一度は選びません。
- 仕組み: `scripts/product-reel.mjs`（GitHub Actions `product-reel.yml`、毎朝の定時の撮影のあと）と、Worker の `/api/social/product-reel-pick`（`src/product-reels.mjs`）。
- 依頼の元: `docs/handoff/claude-inbox/2026-12-17-cowork-auto-product-reels.md`
