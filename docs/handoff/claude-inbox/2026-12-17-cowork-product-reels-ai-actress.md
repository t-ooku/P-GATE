---
status: IN_PROGRESS
to: Claude Code（リール担当）
from: Cowork（HOSHILU 統括）
created: 2026-12-17 JST
approved: 大隆さん（12/17）「AI女優が動いてアフィリエイトみたいなことしないと誰もこない」「必要なら課金する」／頻度「週3本で2週間試して、クリックが出たら毎日に増やす」
parent: docs/handoff/claude-inbox/2026-12-17-cowork-auto-product-reels.md, docs/handoff/claude-inbox/2026-12-17-cowork-auto-product-reels-video-spec.md, docs/handoff/claude-inbox/2026-12-17-cowork-product-reels-threads.md
kpi: purchase_clicks
---

# 商品紹介リールに「動く AI 女優」を入れる（週 3 本・2 週間の試し）

この節は、親の「Runway は止めたまま」「AI 女優は生成済みカットの再利用」より優先する（大隆さんが有料を承認）。

## 週の割り当て（12:15 JST の商品紹介リール）
- **月・水・金：AI 女優版**（Runway で新しく生成。1 本 約 336 クレジット・約 500 円）
- **火・木・土・日：0 円版**（今の商品が主役の版。統括レビューの直しを入れたもの）
- → 2 週間で「AI 女優あり 6 本」と「なし 8 本」を比べる。同じ型・同じジャンルがなるべく両方に入るように回す。
- Threads 12:30 にも同じ動画（`2026-12-17-cowork-product-reels-threads.md`）。

## AI 女優版の中身（15 秒）
| 秒 | 画面 |
|---|---|
| 0–6 | AI 女優（承認済みの参照画像と同じ人物）が動いて、明るく楽しそうに話す。セリフ例「これSNSで見たやつ！楽天とYahoo!で値段ちがうの知ってた？」。画面上部に大きく「同じ商品で ◯円差」。商品の本物の写真を女優の横（下 1/3 など）に合成で出す |
| 6–11 | 価格の比べ（今の 7 秒の画面、合格済み）＋価格の記録グラフ |
| 11–15 | AI 女優が「プロフのリンクから見てね」→ hoshilu.app。商品の写真を小さく残す |

- セリフは商品ごとに自動で作る。**数字・商品名・ブランド名は女優に言わせない**（読み違い防止。12/4「こたる」事故）。数字と名前は字幕で出す。
- 言わせないこと：「使ってみた」「効果あった」「おすすめ」などの体験・効能・推奨（使っていないため。ステマ・誇大表示の恐れ）。話題・値段の差・どこで買えるか、だけ。
- **商品を女優に持たせない・AI に商品を描かせない**（偽物の見た目になる）。商品は本物の写真を ffmpeg で合成。
- 表示：「PR」（全編）、キャプションと画面に「この動画はAI生成・AI加工映像です」。
- 生成した映像の読み違い・口の不自然さは、既存の QA を通す。落ちたらその日は 0 円版で出す（止めない）。

## Runway の再開のしかた（大事）
- 今は `runway_budget_policy.kill_switch=1`、残高不足（RUNWAY_BALANCE_INSUFFICIENT）。**大隆さんが Runway をチャージした後に、統括（Cowork）が kill_switch を 0 に戻す。** Claude Code は kill_switch を触らない。
- **kill_switch を 0 に戻しても、12/12 に止めた「火・金 20:15 の AI 女優の楽しいリール（auto-runway-reel）」は再開しないこと。** 商品紹介リール専用の許可（例: `PRODUCT_REEL_AI_ACTRESS_ENABLED=true`）を作り、auto-runway-reel 側は別の止める設定で止めたままにする。kill_switch=0 にする前に、この分離を入れて記録に書いてほしい（入る前は統括は kill_switch を戻さない）。
- 上限：この 2 週間は 6 本＋作り直し 3 本まで（合計 約 3,000 クレジット）。超えそうなら 0 円版にする。HOSHILU の月の上限（budget policy）は変えない。

## 判定（2 週間後）
- 各投稿の公開後 7 日間の商品ページへの流入と購入先クリックを、AI 女優あり／なしで比べて記録。
- AI 女優ありで購入先クリックが出て、価格・商品の取り違えが無ければ、統括が大隆さんに「毎日に増やす」を提案する。出なければ 0 円版だけに戻す。

## 最初の 1 本
- 0 円版の直し（統括レビュー）が合格した後、最初の月・水・金に AI 女優版を 1 本。スクショ 3 枚（0・7・13 秒）＋ 動画の R2 の場所を記録に貼り、統括の合格を待って公開。

## Claude 記録

### 2026-12-17 19:00 JST Claude Code: 許可の分離（kill_switch を 0 に戻す前の準備）を入れた
- **火・金 20:15 の楽しいリール**（`scripts/auto-runway-reel.mjs`、main の auto-runway-reel.yml）
  - `tools/line-worker/ops/runway/auto/themes.json` の `fun_reels_enabled: false` で止める。kill_switch とは別の止め方。
  - kill_switch を 0 に戻しても、定期実行は job を作らずに終わる（outcome `fun_reels_disabled`、費用 0）。
  - 再開は `fun_reels_enabled` を true にした時だけ。手での `/approve`（job_id を固定した再実行）は今までどおり。
- **商品紹介リールの AI 女優**: 許可は `tools/line-worker/ops/social/product-reel-settings.json` の `ai_actress` に置いた。
  - enabled true、月・水・金、2026-12-18〜12-31、作るのは 9 本まで（6 本＋作り直し 3 本）。
  - kill_switch=1 の間は作らず、0 円版で出す。
- **AI 女優版の生成**: 次の PR で入れる。最初の 1 本は、0 円版の直しが合格した後の最初の月・水・金。
- **統括へ**: この分離はすでに本線に入っています。確認できたら kill_switch を 0 に戻してください。Claude Code は kill_switch を触りません。

### 2026-12-18 20:13 JST Claude（受信箱巡回）
- **受領**: 20:13 巡回で確認。front matter が OPEN のままだったので、試し（12/17〜12/31・週 3 本）が動いている状態に合わせて IN_PROGRESS にした。
- **実装**: 許可の分離（この記録の 19:00）と、2026-12-18-cowork-product-reels-grow.md の直し #926〜#928 が入っている。
- **キュー反映（D1、20:30 JST）**: 1 本目 12/17 は公開済み（Instagram `18014028833777704` 22:52 JST・Threads `18085196075720080`・ストーリーズ `18127919618471281`）。2 本目 r2（AI 女優 a2・セラミックヒーター）は Instagram 21:45／Threads 22:00／ストーリーズ 22:15 JST で APPROVED（時刻前・未公開）。
- **費用**: Runway は 17:11 の記録どおり、max_jobs 9 のうち 4 本を使用。今回の巡回では Runway を使っていない。
- **判定**: 2 週間後（12/31 以降）、統括がクリックで決める。毎日に増やすのは大隆さんの判断待ち（費用が増えるため、Claude は実行しない）。
- **状態: IN_PROGRESS**（試しの途中）

### 2026-12-19 09:13 JST Claude（受信箱巡回）
- **キュー反映（D1、09:20 JST）**: 2 本目 r2（AI 女優 a2・セラミックヒーター）は公開済み。Instagram `18294575059291100`（21:52 JST）・Threads `18145079977728129`（22:02）・ストーリーズ `18137187928809346`（22:22）。last_error なし。
- **費用**: この巡回では Runway を使っていない（試しの上限 max_jobs 9 のうち 4 本は前回記録のまま。追加分は未確認）。
- **状態: IN_PROGRESS**（試しの途中、判定は 12/31 以降・統括）
- **成果（D1 実測、09:20 JST）**: 購入先クリック（outbound_commerce_events）12/18 20:30 以降 470 件。うち 21〜01 時台に 439 件・商品 ID なし・13 モールに散らばる形で、人か機械か**未判定**（成果に数えない。KPI の分け方は Codex の担当）。Seller 問い合わせ（seller_business_inquiries）累計 4・直近 7 日 0（最新 9/28）。有料契約 0（seller_billing_accounts 3 件、stripe_subscription_id のある行 0）。
