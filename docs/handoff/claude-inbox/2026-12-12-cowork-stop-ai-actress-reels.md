---
status: OPEN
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
