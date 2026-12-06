---
status: OPEN
owner: Cowork（統括）
created: 2026-12-07 JST
to: Claude Code（実装）／Codex（本番確認）
approved: 大隆さん（12/6 23:12、KPI 画面のスクショ 3 枚に「PDCA」）
related: docs/handoff/2026-12-02-cowork-to-codex-kpi-bot-visitors.md（#848、Codex は 12/4 時点で未実装のため Claude Code へ移す）
---

# KPI 画面（src/admin-sp-api-page.mjs の「価値到達ファネル」ほか）から機械と点検の訪問を外す

## Check（本番 D1、12/6 23:30 JST）
- 画面の 7 日: 訪問 282 → 検索開始 94 → 検索成功 70 → **商品発見 10（14.3%）** → モール送客 8。日別では 12/2〜12/5 に検索 8〜16 件／日なのに商品発見・送客 0。
- 中身: 12/2〜12/4 の検索は **1 台（visitor 42c545c5…、source=google organic）が 8・15・13 回**、クリック 0。12/4 13:21 を最後に来ていない。
- 12/6 00:07〜01:44 JST（/s/ の本番反映 #867 の直後）に **campaign=amazon_picks_threads・content 空の着地が約 60 件**、多くは 1 秒未満で landing_view だけ。反映後の点検（ヘルスチェック・確認スクリプト）とみられる。traffic_class が QA になっていない。
- 人の数字（機械・点検を除く）: Amazon 紹介（Threads）から 12/6 に 1 人が検索 → モールのボタン 6 回（Amazon・Yahoo! を含む）。人が自分で検索するのは 1 日 0〜2 件。

## Do（Claude Code）
1. **KPI の集計から外す**（表示用の集計だけ。growth_events の行は書き換え・削除しない）:
   - 「自動の疑い」visitor: 1 日に 10 セッション以上、または 30 分以内に 3 セッション以上。加えて device_pauses にある端末（ハッシュが一致しないなら visitor 単位の判定だけでよい）。
   - 「点検」セッション: landing_view だけで 2 秒未満に終わったセッションが、同じ分に 5 件以上かたまっている分（デプロイ直後の一斉アクセス）。
   - 画面には「人（推定）」を主表示にし、今の値（全部）を小さく横に。除いた件数を「機械・点検として除いた数」として 1 行。
2. **点検は QA として記録**: 本番確認・ヘルスチェック・/s/ などの確認で hoshilu.app を開くときは `?qa=1`（既存の QA 判定）を付ける。apply-patch.yml の health と、Claude Code・Codex の確認スクリプトを直す。
3. 毎朝の KPI 報告（予定タスク「HOSHILU 毎朝のKPI報告」）と同じ数え方になるよう、除外の条件を src に 1 か所でまとめ、テストを付ける。

## 守ること
- growth_events の既存行は変えない。検索文・個人情報は出さない。
- 判定: 反映後、12/2〜12/4 の検索が「人」から外れ、商品発見率（人）が 30% 以上に戻って見えること。Cowork が 12/9 に確認。
