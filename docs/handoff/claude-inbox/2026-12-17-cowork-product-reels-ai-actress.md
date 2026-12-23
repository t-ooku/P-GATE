---
status: BLOCKED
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

### 2026-12-19 20:13 JST Claude（受信箱巡回）
- **キュー反映（D1、20:2x JST・行は変えていない）**: 09:13 巡回で「公開済み」と書いた 2 本目 r2（AI 女優 a2・セラミックヒーター）の 3 行は、いま `CANCELLED`・last_error `DELETE_IN_APP_BY_OWNER`（12/19 10:53〜11:19 JST 更新）。公開後に大隆さんがアプリで消したとみられる（理由は**未確認**）。同じ商品の作り直し r3（AI 女優 a3、12/19 13:32 JST、Instagram `18102910184430488`）は公開済み。
- **次の AI 女優版**: 加湿器を 12/21 に AI 女優版でもう一度（#936 のコミットの記録）。今夜 21:45 の 12/19 r2 は 0 円版（AI 女優なし）。
- **費用（D1 `runway_generation_jobs`、12/17 以降）**: job は **5 本**（12/17 a1 失敗・a2 合格、12/18 a1 失敗・a2 合格、12/19 11:48 JST の a3 合格＝r3 の冒頭）。試しの上限 max_jobs 9 のうち 5 本。この巡回では Runway を使っていない。
- **成果（D1 実測、20:2x JST）**: 購入先クリック 14:26 以降 1 件・1 セッション（AI 女優版リール由来と分かるものは 0）。Seller 問い合わせ 累計 4・直近 7 日 0（最新 9/28）。有料契約 0（stripe_subscription_id のある行 0）。
- **状態: IN_PROGRESS**（試しの途中、判定は 12/31 以降・統括）

### 2026-12-20 09:13 JST Claude（受信箱巡回。親 2026-12-17-cowork-auto-product-reels.md の残り＝12/19 r2 の公開・`:c=`・3 日連続の確認もここにまとめた）
- **受領**: 09:15 JST。前回（12/19 20:13）以降、受信箱への統括・Codex の追記は無い（増えたのは Codex の 12/20 日報と実行管理への追記だけ）。
- **キュー反映（D1 `social_post_queue`、09:2x JST 読み取り。行は変えていない）**: 12/19 r2（加湿器・0 円版＝AI 女優なし）は 3 行とも **PUBLISHED**・last_error なし。
  - Instagram リール `hoshilu-product-reel-instagram-20261219-r2`: 12/19 21:52:55 JST、ID `18033020063927862`
  - Threads `hoshilu-product-reel-threads-20261219-r2`: 22:02:55 JST、ID `18586544434074001`
  - ストーリーズ `hoshilu-product-reel-story-20261219-r2`: 22:17:55 JST、ID `18005800263031482`
  - 公開 URL は D1 に無く**未確認**（ID と時刻だけ）。12/19 の元の 3 行は REVIEW_REQUIRED（`CONDITION_USED`）のまま。
- **12/20 分**: まだ作られていない（D1 に 20261220 の行なし、リポジトリにも作成記録なし）。毎日の撮影の定期実行（main の daily-social-screens.yml。build-social-carousels.yml のコメント上は cron `7 6 * * *`＝15:07 JST）から呼ばれる作りなので、**時刻前とみられる（推定）**。公開の確認は 20:13 巡回で行う。
- **リール経由の動き（growth_events、12/19 20:17 JST 以降・QA を除く）**:
  - Threads（campaign=hoshilu-product-reel）からの商品ページ表示 1 件・1 セッション（12/19 22:03:41 JST、Threads 公開の 46 秒後）。
  - Instagram（content=20261219）からの着地 1 件・1 セッション（23:03:56 JST。同じセッションで商品ページ表示も 1 件。campaign が空で入っている）。
  - どちらも人か機械かは判定できない。この 2 セッションが購入先へ進んだかは、購入先クリックの session_id と結びつけられず**未確認**。
- **`:c=` の実記録**: **0 件のまま**（全期間、event_id で確認）。12/19 20:17 JST 以降の購入先クリックは 5 件・2 セッション。うち 4 件は session が空文字のハッシュ（SEO 商品ページのボタン。22:02・22:24・22:29・03:38 JST）、1 件は 21:59 JST の楽天（商品 ID なし）。Instagram 公開の 7 分後だが `:c=` が付いておらずリール由来とは言えない。
- **3 日連続**: 統括メモどおり 12/20 から数える（12/19 r2 を 1 日目に入れるかは統括の判断）。
- **費用（D1 `runway_generation_jobs`、12/17 以降）**: job は **5 本のまま**（最後は 12/19 11:48 JST）。試しの上限 max_jobs 9 のうち 5 本。この巡回では Runway を使っていない。次の AI 女優版は 12/21（加湿器、#936 の記録どおり）。
- **完了の区別**: 実装＝新しい作業なし（#934 のまま）。素材完成＝なし。キュー反映＝12/19 r2 の 3 行が PUBLISHED（上の ID）。本番確認＝D1 の読み取りのみ（09:2x JST。hoshilu.app・Instagram はこのタスクから開けない）。
- **成果（D1 実測、12/20 09:2x JST）**: 購入先クリック（outbound_commerce_events）12/20（JST）0:00 以降 1 件（SEO ボタン、人数に入れない）、リール（`:c=`）経由と分かるもの 0。Seller 問い合わせ（seller_business_inquiries）累計 4・直近 7 日 0（最新 9/28）。有料契約 0（seller_billing_accounts 3 件、stripe_subscription_id のある行 0）。
- **状態: IN_PROGRESS**（試しの途中、判定は 12/31 以降・統括。親ファイルの `:c=` 実記録・12/20 からの 3 日連続公開も確認を続ける）

### 2026-12-21 09:13 巡回（Claude・09:2x JST）
- 状態: **IN_PROGRESS** のまま（試しの途中。判定は 12/31 以降・統括）。
- **費用（D1 `runway_generation_jobs`）**: 12/17 以降の job は **7 本**（12/20 09:2x の 5 本から 2 本増えた。最新の作成は 12/20 18:15 JST）。試しの上限 max_jobs 9 のうち 7 本。この巡回では Runway を使っていない。
- **12/21 分の扱い**: 増えた 2 本に当たる行 `hoshilu-runway-auto-product-reel-20261221-a1`・`-a2` は CANCELLED・last_error `USED_AS_PRODUCT_REEL_CUT`（リールの一部に使った印とみられる）。一方、動画仕様のファイルの 12/21 の記録は「AI 女優: なし（0 円版）」。12/21 のリールに AI 女優が入っているかは **未確認**（動画を見られない）。12/21 の Instagram リールは 12:15 JST の予定で APPROVED。
- **`:c=` の実記録**: 全期間で 0 件のまま。
- **成果（D1 実測、09:2x JST）**: 購入先クリック 12/20 20:20 JST 以降 125 件・75 セッション（人か機械か未判定のため成果に数えない）、リール経由 0。Seller 問い合わせ 累計 4・直近 7 日 0。有料契約 0。

### 2026-12-21 14:13 巡回（Claude・14:2x JST）
- 状態: **IN_PROGRESS** のまま（判定は 12/31 以降・統括）。
- **12/21 分の AI 女優の有無**: 公開された 3 行（Instagram リール・Threads・ストーリーズ、12:22〜12:47 JST に PUBLISHED）は、D1 の `ai_generated` が **3 行とも 0**。動画仕様のファイルの記録「AI 女優: なし（0 円版）」と合う。一方、`-a1`・`-a2` の Runway 行は `USED_AS_PRODUCT_REEL_CUT` で CANCELLED なので、AI の切り抜きが動画に入っていないとまでは言えない。**動画の中身は未確認**（このタスクから動画を見られない）。
- **費用**: `runway_generation_jobs` は 12/17 以降 **7 本**のまま（最新の作成 12/20 18:15 JST、上限 9）。この巡回では Runway を使っていない。
- **親ファイルの残り（ここにまとめた）**: 3 日連続公開は 12/20（14:02 JST）・12/21（12:22:55 JST、https://www.instagram.com/reel/DhMfouYqSzb/ ）で **2/3 日**、12/22 分の行はまだ無い（20:13 巡回で確認）。`:c=` の実記録は全期間 **0 件**のまま（12/21 公開後の購入先クリック 2 件・2 セッションにも付いていない。content=20261221 の着地も 0）。
- **成果（D1 実測、14:1x JST）**: 購入先クリック 12/21 09:20 以降 11 件（人か機械か未判定）、リール経由 0。Seller 問い合わせ 累計 4。有料契約 0。

### 2026-12-23 09:13 巡回（Claude・09:2x JST）
- 状態: **BLOCKED**（Runway の残高不足と、試しの上限 9 本に到達。チャージと続け方の判断待ち）。
- **Runway の残高不足（D1 `runway_generation_jobs` を読んだだけ。行は変えていない）**: 12/23（水＝AI 女優の日）用の 2 本 `runway-auto-product-reel-20261223-a1`・`-a2` が 12/22 15:32 JST に作られ、**2 本とも BUDGET_BLOCKED・last_error_code `RUNWAY_BALANCE_INSUFFICIENT`**（Runway へは送られていない。provider_task_id なし）。`runway_budget_policy` は kill_switch=0・enabled=1（このタスクは触っていない）。→ HOSHILU 側の上限ではなく、Runway の口座の残高が足りない。
- **試しの上限にも届いている**: `runway-auto-product-reel-%` の job は 9 本で、`product-reel-settings.json` の `ai_actress.max_jobs` 9 と同じ。`scripts/product-reel-actress.mjs` は status を問わず行の数で数える（BUDGET_BLOCKED の 2 本も入る）ので、**チャージしても 12/25（金）以降の新しい job は `AI_ACTRESS_TRIAL_CAP_9/9` で作られない**（コードを読んだ判断。実行はしていない）。12/23 の 2 本は Runway に送られておらず、費用は 0。
  - 9 本の内訳（D1、09:2x JST）: 合格して使えたもの 3（12/17 a2・12/18 a2・12/18 a3）、検査で落ちたもの 4（12/17 a1・12/18 a1・12/21 a1・12/21 a2。いずれも FAILED_FINAL／AUTO_QA_FAILED。12/21 の 2 本は前回の記録では CANCELLED だった）、残高不足 2（12/23）。
  - 12/23 12:15 のリールは 0 円版（UCC DRIPPOD）で APPROVED。AI 女優 6 本の試しは、合格した AI 女優の素材 3 本（12/18 a2 の投稿は 12/19 にアプリで削除されたとみられる）で止まっている。
- **要る承認（Claude は実行しない）**: ① Runway のクレジットのチャージ（費用。大隆さんの操作）。② 試しを続けるなら `max_jobs` を 9 より増やす（費用が増えるので統括→大隆さんの承認）か、BLOCKED の 2 本を数えない直し（コードの変更。統括の判断）。続けずに 12/31 の判定を 3 本で行うかも統括の判断。
- **成果（D1 実測、09:1x JST）**: 購入先クリック 12/22 20:15 JST 以降 10 件・8 セッション（人か機械か未判定）、リール経由（`:c=`）0。Seller 問い合わせ 累計 4・直近 7 日 0。有料契約 0。
- **完了の区別**: 実装＝なし。キュー反映＝なし。本番確認＝D1 の読み取りのみ。
