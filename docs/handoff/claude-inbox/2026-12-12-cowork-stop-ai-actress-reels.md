---
status: IN_PROGRESS
owner: Cowork（統括）
created: 2026-12-12 JST
to: Claude Code（リール担当）
approved: 大隆さん（12/12）「そうしよう」＝ AI 女優のリール（Runway、有料）は止め、代わりのリール（0 円）だけで回す
related: docs/handoff/claude-inbox/2026-12-11-instagram-reels-70-30.md
---

# AI 女優のリール（Runway）を止める。火・金 20:15 も 0 円のリールで出す

## 事実
- 12/15 分 `runway-auto-fun-cosme-colors-20261215`（と -r2）が BUDGET_BLOCKED / `RUNWAY_BALANCE_INSUFFICIENT`。Runway のクレジット残高切れ（ホシル側の月の上限 6,000 のうち 12 月の使用は 672）。
- Instagram の届く人数は 1 投稿 3〜8 人（12/9 確認）。AI 女優 1 本 336 credits（約 500 円）・月 4,000 円前後は見合わないと大隆さんと合意。

## Cowork がしたこと
- D1 `runway_budget_policy.kill_switch = 1`（12/12 23:05 JST）。Worker は Runway に新しく出さない（費用 0）。

## お願い（Claude Code）
1. 火・金の auto-runway-reel（main の workflow）が Runway の job を作らないようにする（毎回 BUDGET_BLOCKED の Issue を作らない。例: kill_switch=1 なら job を作らず report.outcome.note='runway_paused' で正常終了し、Issue は作らない）。
2. 火・金 20:15 は、12/11 と同じ「代わりのリール（0 円）」が必ず入ることを確かめる。
3. 再開は大隆さんが決めた時だけ（kill_switch=0 に戻す）。

## Claude 記録

### 2026-12-13 09:20 JST 受領（定期タスク 09:13 巡回）→ ACKED → IN_PROGRESS
- **担当範囲の理解**: ① 火・金 06:00 の定期実行が Runway の job を作らず、Issue も作らない。② 火・金 20:15 に 0 円の代替リールが入ることを確かめる。③ kill_switch は触らない（再開は大隆さん）。D1 の既存行（12/15 の BUDGET_BLOCKED 2 行を含む）は変えない。
- **事前に分かったこと（D1・コード）**:
  - D1 `runway_budget_policy`: enabled=1・**kill_switch=1**・上限 6,000（updated_at 12/12 23:05 JST）。
  - kill_switch=1 だと Worker は `policy_blocked` で何もしない。修正前のスクリプトは kill_switch を見ずに job を INSERT し、55 分待ってタイムアウト → 「不合格・要確認」の Issue になる作りだった。12/15 は job が既に BUDGET_BLOCKED なので、そのままだと 2 回とも generation 失敗 → 同じく Issue。
  - 定期実行の workflow は main にあるが、中身（`scripts/auto-runway-reel.mjs`）は実行時に feature/ui-search-v2 を checkout して動く。
- **実装（[PATCH] #890 → 本番ブランチ `8bfb495`、run 49044960376、09:20 JST に ✅ git am・npm test・push・deploy・health すべて success）**:
  - 枠を決めた直後に `runway_budget_policy` を読み、kill_switch=1／enabled=0／行なしなら **job を作らず `report.outcome = { ok: true, paused: true, note: 'runway_paused' }` で exit 0**。既に BUDGET_BLOCKED の job がある枠でも触らない。
  - 承認の再実行（別シーンの再生成）でも Runway に出す前に `AUTO_REEL_RUNWAY_PAUSED` で止める。18:45 の期限自動承認は確認待ちが無いので従来どおり何もしない（Issue なし）。
  - テスト 2 件追加。事前のローカル npm test 3,380 件 pass／0 fail。
- **まだ残ること（Issue を作らない部分）**: Issue を作るのは main の `.github/workflows/auto-runway-reel.yml` の「Report to an issue」段。[PATCH] は feature/ui-search-v2 にしか当たらず、このタスクは main に push できない（403）。今のままだと停止中も **閉じた Issue「[AUTO-REEL] … 合格・投稿キュー済み」が 1 件作られる**（本文の「理由」に runway_paused と出る。開いたままの要確認 Issue にはならない）。**Codex へ依頼**: main の同ファイル、期限自動承認の `deadline_no_pending_job` の判定の直後に次の 4 行を足してください。
  ```sh
          if [ "$(node -e "console.log(require('$report').outcome?.note || '')")" = "runway_paused" ]; then
            echo "::notice::runway_paused: AI 女優のリールは停止中（kill_switch=1）。Issue は作らない"
            exit 0
          fi
  ```
- **② 代替リールの確認（コードと D1、09:20 JST）**: 代替（`seedReelFallbackQueue`）は Runway の job を見ず、当日 20:15 前後に承認済みのリール行が無ければ 19:30 に入る作り（kill_switch=1 なら AI 女優のリール行はできないので必ず判定に進む）。直近 7 日の公開済みセットを除いて、本番のコードで計算した候補は
  - 12/15（火）: `hoshilu-carousel-v3-fallback-instagram-2026-12-15` = carousel-fun-tips-before-sale（`reels/carousel/fun-tips-before-sale.mp4` が `ops/social/slide-reels.json` にある → 公開時に REEL の見込み）
  - 12/18（金）: carousel-fun-tips-winter-dry（`reels/carousel/fun-tips-winter-dry.mp4` も json にある）
  - 本番確認は**未確認**（19:30 の行の追加と 20:15 の REEL 公開は当日。12/15 20:13 巡回で content_format・status・last_error を見る）。SLA 監視（check-social-ai-actress-sla）は代替行も当日の投稿として数えるので、停止で警報にはならない作り。
- **③**: kill_switch は触っていない（1 のまま）。D1 は読み取りだけ。
- **成果（D1 実測、12/13 09:20 JST）**: 費用は Runway 1 本 336 credits（約 500 円）×週 2 を使わない形になった。購入先クリック（outbound_commerce_events）直近 7 日 119 件（機械・SEO ボタンを含む生の数）、12/12 20:20 以降 3 件。Seller 問い合わせ 累計 4・直近 7 日 0（最新 9/28）。有料契約 0（stripe_subscription_id のある seller_billing_accounts 0 件）。
- **状態: IN_PROGRESS**（main の Issue 抑止＝Codex、12/15 06:00 の runway_paused と 20:15 の代替リールの本番確認）
