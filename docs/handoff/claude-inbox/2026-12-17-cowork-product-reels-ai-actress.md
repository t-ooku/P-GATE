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

### 2026-12-27 20:13 巡回（Claude・20:2x JST）
- 状態: **BLOCKED → IN_PROGRESS** に戻した。止まっていた理由（Runway の残高不足・試しの本数の数え方）が、実際の生成で解けたことを D1 で確認したため。
- **12/28（月＝AI 女優の日）のカット（D1 `runway_generation_jobs`、行は変えていない）**: `runway-auto-product-reel-20261228-a1` が 12/27 19:05 JST に作られ、19:15 に Runway へ送信、19:30 に生成、自動検査 **PASSED**、status **APPROVED_FOR_POST**（予定 336 クレジット）。セリフ「ねえ、これ知ってる？どのお店がいいか、見てみて！」（数字・商品名なし）。キュー側の行 `hoshilu-runway-auto-product-reel-20261228-a1` は CANCELLED・`USED_AS_PRODUCT_REEL_CUT`（リールの冒頭に使った印）。
- **リールへの反映**: 12/28 のリール（Shark スティッククリーナー）の IG 12:15・Threads 12:30・ストーリーズ 12:45 JST が **APPROVED**（時刻前）。動画は自動作成の記録（動画仕様のファイル、285ed2b）にスクショ 3 枚あり。動画の中身はこのタスクからは**未確認**。
- **なぜ通ったか**: `runway_budget_policy` は 12/17 から変わっていない（月の上限 6,000、kill_switch=0）。試しの数え方は #954（f714835、残高不足の回を数えない）で直っている。Runway の口座残高が足りるようになった理由（チャージ等）はこのタスクからは**未確認**。
- **費用**: この 1 本で約 336 クレジット（約 500 円、指示書の見積り）。承認済みの範囲（週 3 本・2 週間、6 本＋作り直し 3 本まで）の中。このタスクは Runway を動かしていない（自動の作成処理が動かした）。
- **試しの進み具合**: 合格して使った AI 女優のカットは 4 本目（12/17 a2・12/18 a2・12/18 a3・12/28 a1）。試しの期間（`trial_to`）は 12/31 まで、残る AI 女優の日は 12/30（水）だけ。
- **成果（D1 実測、20:2x JST）**: 購入先クリック 14:10 JST 以降 12 件・6 セッション（人か機械か未判定）、リール経由（`:c=`）0。Seller 問い合わせ 累計 4。有料契約 0。
- **親ファイル（2026-12-17-cowork-auto-product-reels.md）の巡回分もここにまとめた**（親ファイルは大きいので、この巡回では書いていない）。14:18 JST 以降、受信箱への新しい指示・承認の追記は無い。
  - 今夜（D1 `social_post_queue`、行は変えていない）: 19:00 ストーリーズ `hoshilu-instagram-story-20261227` は **PUBLISHED** 19:07:55 JST・external 18040955939855422・last_error なし。20:30 Threads boost・20:30 IG Amazon 紹介（REEL）・21:00 IG 値下がり（IMAGE）・21:30 Threads Amazon 紹介・22:30 Threads boost night は **APPROVED**（時刻前）。12/28 の夜の 5 行も APPROVED。12/28 の IG Amazon 紹介は content_format=IMAGE（12/27 は REEL）で、どちらが意図かは未確認。
  - リールの着地（`growth_events`、14:10 JST 以降・QA 除く）: campaign=hoshilu 系の着地・商品ページ表示は 0 件。
  - 購入先クリック 14:10 JST 以降の 12 件は、14:25（5 件）・16:17〜16:19（6 件）・18:17（1 件）。6 セッションで Amazon 6・楽天 6 と、同じセッションが同じ分に両方を押す形が多く、昼の 12:10〜12:12 の集中と似ている。分類は Codex の KPI 担当。
- **完了の区別**: 実装＝なし（#954 のまま）。素材完成＝12/28 a1 の生成と自動検査合格（D1 の記録）。キュー反映＝12/28 リール 3 行 APPROVED。本番確認＝公開前のため未確認（12/28 14:13 巡回で確認）。

### 2026-12-28 09:13 巡回（Claude・09:1x JST）
- 状態: **IN_PROGRESS** のまま（判定は 12/31 以降・統括）。12/27 20:16 JST 以降、受信箱への新しい指示・承認の追記は無い（本番ブランチの変更は Codex の 12/28 朝の点検 3 件と Cowork 週次記録 3a6a0b7 だけ）。他の IN_PROGRESS / BLOCKED にも新しい指示が無いので、このファイルだけに記録する。
- **12/28 のリール（Shark スティッククリーナー、D1 `social_post_queue`、09:1x JST 読み取り。行は変えていない）**: IG REEL 12:15・Threads 12:30・ストーリーズ 12:45 JST の 3 行とも **APPROVED**（時刻前）。IG REEL の行は `ai_generated=1`（AI 女優カット 12/28 a1 入りの印と読める。動画の中身は未確認）。公開は 14:13 巡回で確認する。
- **昨夜の行（同じ読み取り）**:
  - PUBLISHED: 20:30 IG Amazon 紹介 REEL（20:32:55、external 18141426250709888）、21:00 IG 値下がり（21:02:55、17910885468673075）、21:30 Threads Amazon 紹介（21:32:55、18143498590710778）、22:30 Threads boost night（22:32:55、18135677419840263）。いずれも last_error なし。19:00 ストーリーズは前回記録のとおり PUBLISHED。
  - **FAILED: 20:30 Threads boost `hoshilu-threads-amazon-boost-v1-2026-12-27-pm`**（updated 20:37:55 JST）。last_error は `THREADS_PUBLISH_400`・OAuthException code -1・**error_subcode 4279047「Invalid link attachment」**・is_transient false。Codex の 12/28 日報の「Threads FAILED 36→37（12/27 20:37:55 JST、OTHER_REDACTED）具体コードと対象枠の照合待ち」はこの行と時刻が一致する。**認証切れ（401）ではない**。リンクは `https://hoshilu.app/?utm_source=threads&...&utm_campaign=hoshilu-buy-first-v1&utm_content=buy-first-e_20261227`。同じ形のリンクで 12/26 の pm 枠は PUBLISHED、12/27 の night 枠（/for-sellers 向け）も PUBLISHED なので、URL の形だけが原因とは言えない（Threads 側のリンクプレビュー取得の失敗とみられるが、原因は未確認）。再送はしていない。
- **リールの着地（`growth_events`、12/27 20:20 JST 以降・QA 除く）**: campaign=`hoshilu-product-reel` の着地は 0。別に `amazon_picks_threads`・content=`humidifier-aroma_20261227` の landing_view 2・search_started 1・search_completed 1・marketplace_shown 13 が 21:33:40〜21:33:58 JST にあり、Threads Amazon 紹介の公開（21:32:55）の約 45 秒後。これまでと同じ「公開直後の着地」の形で、購入先クリックは続いていない（人か機械かは未判定）。
- **`:c=` の実記録**: 全期間 0 件のまま。
- **成果（D1 実測、09:1x JST）**
  - 購入先クリック（outbound_commerce_events）12/27 20:20 JST 以降 **6 件**（楽天 3・Amazon 3、すべて商品ページ発、23:09〜23:23 JST）。6 件とも session_id が空文字のハッシュ（`e3b0c442…`）で、人か機械かは未判定（人の推定は Codex の KPI が正本）。リール経由 0。
  - Seller 問い合わせ（seller_business_inquiries）: 累計 4（最新 9/28、新規 0）。
  - 有料契約: 0（stripe_subscription_id のある seller_billing_accounts 0 行、seller_billing_ledger 0 行）。
- **完了の区別**: 実装＝なし。素材完成・キュー反映＝このタスクからは無し（12/28 分は自動作成、APPROVED）。本番確認＝D1 の公開記録（昨夜 4 行 PUBLISHED・1 行 FAILED）と着地イベントだけ。hoshilu.app はこのタスクから開けないので、表示は未確認。
- **残り**: 12/28 昼のリール 3 行の公開確認（14:13 巡回）、12/30（水）の AI 女優カット、`:c=` 付き購入先クリックの実記録、12/31 の振り返り（統括）。Threads pm 枠の Invalid link attachment の繰り返しの扱いは Codex の SNS 診断の担当。

### 2026-12-28 14:13 巡回（Claude・14:2x JST）
- 状態: **IN_PROGRESS** のまま（判定は 12/31 以降・統括）。09:16 JST 以降、受信箱への新しい指示・承認の追記は無い（本番ブランチの変更は #961 の計測・Cowork pick・Seller 週次の自動記録だけ）。他の IN_PROGRESS / BLOCKED にも新しい指示が無いので、このファイルだけに記録する。
- **12/28 のリール（Shark スティッククリーナー、AI 女優 a1 入り。D1 `social_post_queue`、14:2x JST 読み取り。行は変えていない）**: 3 行とも **PUBLISHED**・last_error なし。
  - IG REEL `hoshilu-product-reel-instagram-20261228`: 12:22:55 JST、external `18166148161502936`、`ai_generated=1`、キャプションに「※この動画はAI生成・AI加工映像です」と「PR」あり。
  - Threads `hoshilu-product-reel-threads-20261228`: 12:32:55 JST、external `18137034248487727`。
  - ストーリーズ `hoshilu-product-reel-story-20261228`: 12:47:55 JST、external `18117247031618141`。
  - 公開 URL は D1 に無く**未確認**（ID と時刻だけ）。動画の中身もこのタスクからは**未確認**。
- **リールの着地（`growth_events`、09:13 JST 以降・QA 除く）**: campaign=`hoshilu-product-reel`・content=`20261228` で product_detail_view 1（12:33:36 JST）・landing_view 1（12:34:00 JST）、**1 セッション・1 訪問者・source=threads**。Threads 公開（12:32:55）の約 41 秒後で、これまでと同じ「公開直後の着地」の形。購入先クリックへは進んでいない（下記）。人か機械かは未判定。IG・ストーリーズからの着地は 0。
- **`:c=` の実記録**: 全期間 0 件のまま。
- **成果（D1 実測、14:2x JST）**
  - 購入先クリック（outbound_commerce_events）09:13 JST 以降 **0 件**（最後の記録は 12/27 23:23:57 JST）。リール経由 0。
  - Seller 問い合わせ（seller_business_inquiries）: 累計 4（最新 9/28、新規 0）。
  - 有料契約: 0（stripe_subscription_id のある seller_billing_accounts 0 行、seller_billing_ledger 0 行）。
- **気づき（記録だけ）**: 12/28〜12/31 の Threads の予約行（boost pm・Amazon 紹介・seller night）の updated_at が 14:12:55 JST にそろって更新されている（status は APPROVED のまま、内容の差は未確認）。12/27 pm 枠の Invalid link attachment への対応かどうかは**未確認**。扱いは Codex の SNS 診断の担当なので、このタスクは触っていない。今夜 20:30 の Threads boost pm（buy-first-a_20261228）が公開されるかは 20:13 巡回で確認する。
- **完了の区別**: 実装＝なし。素材完成＝12/28 a1（前回記録）。キュー反映＝12/28 リール 3 行 PUBLISHED（上の ID）。本番確認＝D1 の公開記録と着地イベントのみ（14:2x JST。hoshilu.app・Instagram・Threads はこのタスクから開けないので表示は未確認）。
- **残り**: 12/30（水）の AI 女優カット、`:c=` 付き購入先クリックの実記録、12/31 の振り返り（統括）。合格した AI 女優カットを使った公開は 12/28 で 4 本目（うち 12/18 a2 の分は 12/19 にアプリで削除され、残っているのは 3 本）。

### 2026-12-28 20:13 巡回（Claude・20:2x JST）
- 状態: **IN_PROGRESS** のまま（判定は 12/31 以降・統括）。14:16 JST 以降、受信箱への新しい指示・承認の追記は無い（本番ブランチの変更は #962〈動画内の AI 表示はストーリーズだけ、リールは投稿文で表示。大隆さんの指示として記録あり〉・リール記録 eccc20c・カルーセル再生成 9c80908 だけ）。他の IN_PROGRESS / BLOCKED にも新しい指示が無いので、このファイルだけに記録する。
- **12/28 の AI 女優リールが取り下げられた（D1 `social_post_queue`、20:2x JST 読み取り。行は変えていない。このタスクの操作ではない）**
  - IG REEL `hoshilu-product-reel-instagram-20261228`（external `18166148161502936`）: **CANCELLED**・last_error `DELETED_BY_OWNER_REMAKE_20261228`（18:20:31 JST 更新）。
  - ストーリーズ `hoshilu-product-reel-story-20261228`: **CANCELLED**・`STORY_LEFT_TO_EXPIRE_REMAKE_20261228`（同時刻。消さずに 24 時間で消えるのを待つ扱い）。
  - Threads `hoshilu-product-reel-threads-20261228`（external `18137034248487727`）: status は **PUBLISHED のまま**、last_error `RETRACT_FAILED_BY_OWNER:THREADS_DELETE_403`（18:22:55 JST）。**削除に失敗しており、Threads 上に残っている可能性が高い（未確認）**。
  - 理由は印の名前（REMAKE）と #962 の時刻（18:19 JST）から「動画内の AI 表示を外して作り直す」ためとみられる（**推定**）。12/28 の作り直しの行は D1 に**まだ無い**。
  - 20:12:55 JST に、X の旧行 5 本（9/28〜10/2）にも `RETRACT_FAILED_X_DELETE_402` が付いた（status は PUBLISHED のまま）。X の削除が 402（有料 API が要る）で失敗した記録とみられる。X は停止中で、このタスクは触っていない。
- **12/29（火＝0 円版の日）のリール**: IG 12:15・Threads 12:30・ストーリーズ 12:45 JST の 3 行が 20:13:57 JST に作られ **APPROVED**（`ai_generated=0`。#962 の後に作られた最初の分）。公開は 12/29 14:13 巡回で確認する。
- **今夜の行（同じ読み取り）**: 19:00 ストーリーズ `hoshilu-instagram-story-20261228` **PUBLISHED** 19:02:55 JST（external `17919572922482195`）、20:07 IG カルーセル `hoshilu-carousel-v3-instagram-2026-12-28` **PUBLISHED** 20:07:55 JST（`18118377962250643`）。20:30 Threads boost pm・20:30 IG Amazon 紹介・21:30 Threads Amazon 紹介は **APPROVED（時刻前）**。boost pm が Invalid link attachment で再び落ちるかは 12/29 09:13 巡回で確認する。
- **リールの着地（`growth_events`、14:13 JST 以降、campaign=`hoshilu-product-reel`）**: 0 件。
- **`:c=` の実記録**: 全期間 0 件のまま。
- **成果（D1 実測、20:2x JST）**
  - 購入先クリック（outbound_commerce_events）14:13 JST 以降 **4 件・2 セッション**: 18:18:44 楽天（ブラウザ印あり）、18:42:00 楽天・18:42:31 Amazon（`OUTBOUND_COMMERCE_CLICK_NO_BROWSER_SIGNAL`＝#961 の「ブラウザで押した印なし」）、19:43:29 楽天（印あり）。商品 ID はすべて空。人か機械かの判定は Codex の KPI が正本（このタスクは数えない）。リール経由 0。
  - Seller 問い合わせ（seller_business_inquiries）: 累計 4（最新 9/28、新規 0）。
  - 有料契約: 0（stripe_subscription_id のある seller_billing_accounts 0 行、seller_billing_ledger 0 行）。
- **試しへの影響**: 12/28 a1（AI 女優の 4 本目）の IG リールは公開から約 6 時間で取り下げ。7 日間の比較（AI 女優あり／なし）に 12/28 を入れるか、作り直し版で数えるかは統括の判断。残る AI 女優の日は 12/30（水）。
- **完了の区別**: 実装＝なし（#962 は別セッションの実装で、このタスクの作業ではない）。素材完成＝なし。キュー反映＝12/29 リール 3 行 APPROVED（自動作成）。本番確認＝D1 の記録のみ（20:2x JST。Instagram・Threads・hoshilu.app はこのタスクから開けないので、表示・削除の実際は未確認）。
- **大隆さんへ（本人にしかできないこと）**: 12/28 の Threads リール（ID 18137034248487727）は API での削除が 403 で失敗しているので、消すつもりならアプリから消す必要がある。

### 2026-12-29 09:13 巡回（Claude・09:2x JST）
- 状態: **IN_PROGRESS** のまま（判定は 12/31 以降・統括）。12/28 20:16 JST 以降、受信箱への新しい指示・承認の追記は無い（本番ブランチの変更は、リール自動記録 f821e09〈動画仕様のファイルに 12/28 作り直し版の記録〉と Codex の 12/29 朝の点検 3 件だけ）。他の IN_PROGRESS / BLOCKED にも新しい指示が無いので、このファイルだけに記録する。
- **12/28 の作り直し版（r2、Shark スティッククリーナー、D1 `social_post_queue`、09:2x JST 読み取り。行は変えていない）**: 3 行とも **PUBLISHED**・last_error なし。
  - IG REEL `hoshilu-product-reel-instagram-20261228-r2`: 12/29 00:07:55 JST、external `17910650454672482`、`ai_generated=1`（AI 女優 a1 のカットを使った印と読める。#962 で動画内の AI 表示を外した版とみられるが、動画の中身は**未確認**）。
  - Threads `hoshilu-product-reel-threads-20261228-r2`: 00:22:55 JST、external `18113890181246252`。
  - ストーリーズ `hoshilu-product-reel-story-20261228-r2`: 00:37:55 JST、external `18128490220938527`。
  - 予定は 12/29 00:03／00:18／00:33 JST（動画仕様の記録の「2026-12-28T15:19:00Z」とは時刻が違う。どちらが最終かは未確認）。公開 URL は D1 に無く**未確認**。
- **元の 12/28 Threads リール（external `18137034248487727`）**: 前回は PUBLISHED・`RETRACT_FAILED_BY_OWNER:THREADS_DELETE_403` だったが、いま **CANCELLED**・`DELETED_BY_OWNER_REMAKE_20261228`（12/28 23:49:02 JST 更新）。アプリから消した記録とみられる（Threads 上で消えているかは**未確認**）。前回の大隆さんへのお願い（アプリから消す）は記録上は済み。
- **昨夜の行（同じ読み取り）**: 20:30 Threads boost pm `hoshilu-threads-amazon-boost-v1-2026-12-28-pm` は **PUBLISHED** 20:37:55 JST（external `18132492979686711`、last_error なし）。12/27 の Invalid link attachment は今回は**繰り返していない**。20:30 IG Amazon 紹介 PUBLISHED 20:32:55（`18084339134412883`）、21:30 Threads Amazon 紹介 PUBLISHED 21:32:55（`18664265236049210`）。
- **今朝の動き（記録だけ・このタスクの操作ではない）**: 09:12:55 JST に X の旧行 5 本へ `RETRACT_FAILED_X_DELETE_402` が再び付いた（status は PUBLISHED のまま）。同時刻に 12/29〜1/2 の Threads 予約行（boost・Amazon 紹介）の updated_at がそろって更新（status は APPROVED のまま）。扱いは Codex の SNS 診断の担当。
- **12/29（火＝0 円版）のリール**: IG 12:15・Threads 12:30・ストーリーズ 12:45 JST の 3 行は **APPROVED**（時刻前、`ai_generated=0`）。公開は 14:13 巡回で確認する。
- **リールの着地（`growth_events`、12/28 20:20 JST 以降、campaign=`hoshilu-product-reel`）**: 0 件。作り直し版（r2）の公開後も 0。トップのリール棚の表示（home_reel_shelf_view）は 6 件あるが、購入先クリックとは結びつけていない。
- **`:c=` の実記録**: 全期間 0 件のまま。
- **成果（D1 実測、09:2x JST）**
  - 購入先クリック（outbound_commerce_events）12/28 20:20 JST 以降 **6 件・3 セッション**: 20:26:32 Amazon（ブラウザ印あり）、20:48:06 楽天・20:48:12 Amazon（印なし）、03:26:48 Amazon（印あり）、09:05:08 楽天・09:05:18 Amazon（印なし）。商品 ID はすべて空。人か機械かの判定は Codex の KPI が正本。リール経由 0。
  - Seller 問い合わせ（seller_business_inquiries）: 累計 4（最新 9/28、新規 0）。
  - 有料契約: 0（stripe_subscription_id のある seller_billing_accounts 0 行、seller_billing_ledger 0 行）。
- **完了の区別**: 実装＝なし。素材完成＝なし（r2 は自動作成）。キュー反映＝12/28 r2 の 3 行 PUBLISHED（上の ID）、12/29 リール 3 行 APPROVED。本番確認＝D1 の公開記録と着地イベントのみ（09:2x JST。Instagram・Threads・hoshilu.app はこのタスクから開けないので表示は未確認）。
- **残り**: 12/29 昼のリール公開確認（14:13 巡回）、12/30（水）の AI 女優カット（最後の AI 女優の日）、`:c=` 付き購入先クリックの実記録、12/31 の振り返り（統括。12/28 を元の版・r2 のどちらで数えるかも統括の判断）。

### 2026-12-29 14:13 巡回（Claude・14:1x JST）
- 状態: **IN_PROGRESS** のまま（判定は 12/31 以降・統括）。09:16 JST 以降、受信箱への新しい指示・承認の追記は無い（本番ブランチの変更は Cowork pick 728e935 だけ）。他の IN_PROGRESS / BLOCKED にも新しい指示が無いので、このファイルだけに記録する。
- **12/29（火＝0 円版）のリール（D1 `social_post_queue`、14:1x JST 読み取り。行は変えていない）**: 3 行とも **PUBLISHED**・last_error なし・`ai_generated=0`。
  - IG REEL `hoshilu-product-reel-instagram-20261229`: 12:22:55 JST、external `17997733452076072`。
  - Threads `hoshilu-product-reel-threads-20261229`: 12:32:55 JST、external `18005761422044413`。
  - ストーリーズ `hoshilu-product-reel-story-20261229`: 12:52:55 JST、external `18202649812349700`。
  - 公開 URL は D1 に無く**未確認**。動画の中身もこのタスクからは**未確認**。
- **リールの着地（`growth_events`、09:2x JST 以降、campaign=`hoshilu-product-reel`）**: content=`20261229`・source=threads・ATTRIBUTED で product_detail_view 1（12:33:37 JST）・landing_view 1（12:34:01 JST）、**1 セッション**。Threads 公開（12:32:55）の約 42 秒後で、12/19（46 秒）・12/28（41 秒）と同じ「Threads 公開直後の着地」の形（リンクプレビュー取得などの機械の可能性があるが**未判定**）。このセッションから購入先クリックは出ていない。IG・ストーリーズからの着地は 0。
- **`:c=` の実記録**: 全期間 0 件のまま。
- **今日の動き（記録だけ・このタスクの操作ではない）**: 14:12:55 JST に X の旧行 5 本へ `RETRACT_FAILED_X_DELETE_402` がまた付き、12/29〜1/11 の Threads 予約行（boost・Amazon 紹介）の updated_at もそろって更新（status は APPROVED のまま）。09:12:55 と同じ形で、巡回ごとに繰り返している。扱いは Codex の SNS 診断の担当。
- **12/30（水＝最後の AI 女優の日）**: `runway_generation_jobs` に 20261230 の行はまだ無い（12/28 分は前日 19:05 JST に作られたので、時刻前とみられる＝推定）。20:13 巡回で確認する。
- **成果（D1 実測、14:1x JST）**
  - 購入先クリック（outbound_commerce_events）09:2x JST 以降 **1 件**: 13:09:36 Amazon（`OUTBOUND_COMMERCE_CLICK`＝ブラウザ印あり、検索から＝search_intent_id あり、商品 ID 空、session_id は空文字のハッシュ）。リール公開から約 47 分後だが、リールの着地セッションとは別で、リール経由とは言えない。人か機械かの判定は Codex の KPI が正本。
  - Seller 問い合わせ（seller_business_inquiries）: 累計 4（最新 9/28、新規 0）。
  - 有料契約: 0（stripe_subscription_id のある seller_billing_accounts 0 行、seller_billing_ledger 0 行）。
- **完了の区別**: 実装＝なし。素材完成＝なし（12/29 分は自動作成）。キュー反映＝12/29 リール 3 行 PUBLISHED（上の ID）。本番確認＝D1 の公開記録と着地イベントのみ（14:1x JST。Instagram・Threads・hoshilu.app はこのタスクから開けないので表示は未確認）。
- **残り**: 12/30（水）の AI 女優カット生成の確認（20:13 巡回）、`:c=` 付き購入先クリックの実記録、12/31 の振り返り（統括）。

### 2026-12-29 20:13 巡回（Claude・20:2x JST）
- 状態: **IN_PROGRESS** のまま（判定は 12/31 以降・統括）。14:16 JST 以降、受信箱への新しい指示・承認の追記は無い（本番ブランチの変更は、カルーセル再生成 e06aa5a と、リール自動記録 8220804〈動画仕様のファイルに 12/30 分の記録〉だけ）。他の IN_PROGRESS / BLOCKED にも新しい指示が無いので、このファイルだけに記録する。
- **12/30（水＝最後の AI 女優の日）のカット（D1 `runway_generation_jobs`、20:2x JST 読み取り。行は変えていない）**: `runway-auto-product-reel-20261230-a1` が 12/29 15:56 JST に作られ、16:15 JST に生成、自動検査 **PASSED**・status **APPROVED_FOR_POST**（予定 336 クレジット、attempt 1、エラーなし）。キュー側の行 `hoshilu-runway-auto-product-reel-20261230-a1` は CANCELLED・`USED_AS_PRODUCT_REEL_CUT`（リールに使った印）。セリフ「ねえ、これ知ってる？値段、お店でちがうんだって！」（数字・商品名なし。動画仕様の記録より）。このタスクは Runway を動かしていない（自動の作成処理）。
- **12/30 のリール（DeLonghi マグニフィカ スタート ECAM22062B、Yahoo! 106,189 円／楽天 152,297 円、12/29 確認・送料込み＝記録の値。このタスクは値段を確かめていない）**: 3 行とも **APPROVED**（時刻前）。
  - IG REEL `hoshilu-product-reel-instagram-20261230`: 予定 12/30 **21:45 JST**（12:45Z）、`ai_generated=1`、投稿文に「PR」と「AI生成・AI加工映像」あり。
  - Threads `hoshilu-product-reel-threads-20261230`: 22:00 JST、投稿文に PR・AI 表示あり（`ai_generated=0`）。
  - ストーリーズ `hoshilu-product-reel-story-20261230`: 22:15 JST、投稿文に表示なし（#962 のとおり動画内で表示する作りとみられる。動画の中身は**未確認**）。
  - 予定が指示書の 12:15 JST ではなく 21:45 JST になっている（自動作成の記録「間に合わなければ 1 時間後、それも過ぎたら翌日 12:15」の作り）。意図どおりかは**未確認**で、時刻の扱いは統括の判断。公開は 12/30 の巡回後（21:45〜22:15）なので、**12/31 09:13 巡回で確認する**。
- **試しの進み具合**: 合格した AI 女優カットは 5 本目（12/17 a2・12/18 a2・12/18 a3・12/28 a1・12/30 a1）。試しの期間は 12/31 まで。12/30 分は公開が 12/30 夜のため、公開後 7 日の比較は 1/6 夜まで取れない（判定の時期は統括の判断）。
- **今夜の行（記録だけ・このタスクの操作ではない）**: 19:00 ストーリーズ `hoshilu-instagram-story-20261229` **PUBLISHED** 19:07:55 JST（external `18386286994213625`）。20:15 IG カルーセル `hoshilu-carousel-v3-fallback-instagram-2026-12-29` は APPROVED（時刻前、19:32:55 JST 更新）。20:12:55 JST に X の旧行 5 本へ `RETRACT_FAILED_X_DELETE_402` がまた付き、12/29〜1/11 の Threads 予約行の updated_at もそろって更新（status は APPROVED のまま）。09:12・14:12 と同じ形。扱いは Codex の SNS 診断の担当。
- **リールの着地（`growth_events`、14:1x JST 以降、campaign=`hoshilu-product-reel`）**: **0 件**。
- **`:c=` の実記録**: 全期間 0 件のまま。
- **成果（D1 実測、20:2x JST）**
  - 購入先クリック（outbound_commerce_events）14:13 JST 以降 **3 件**: 14:14:59 楽天、17:12:03 Amazon、17:23:10 楽天。3 件とも `OUTBOUND_COMMERCE_CLICK`（ブラウザ印あり）・検索から（search_intent_id あり）・商品 ID 空・session_id は空文字のハッシュ。リール経由 0。人か機械かの判定は Codex の KPI が正本。
  - Seller 問い合わせ（seller_business_inquiries）: 累計 4（最新 9/28、新規 0）。
  - 有料契約: 0（stripe_subscription_id のある seller_billing_accounts 0 行、seller_billing_ledger 0 行）。
- **完了の区別**: 実装＝なし。素材完成＝12/30 a1 の生成と自動検査合格（D1 の記録。動画の中身は未確認）。キュー反映＝12/30 リール 3 行 APPROVED（上の post_id）。本番確認＝D1 の記録のみ（20:2x JST。Instagram・Threads・hoshilu.app はこのタスクから開けないので表示は未確認）。
- **残り**: 12/30 リール 3 行の公開確認（12/31 09:13 巡回）、`:c=` 付き購入先クリックの実記録、12/31 の振り返り（統括）。

### 2026-12-30 09:13 巡回（Claude・09:1x JST）
- 状態: **IN_PROGRESS** のまま（判定は 12/31 以降・統括）。12/29 20:17 JST 以降、受信箱への新しい指示・承認の追記は無い（本番ブランチの変更は Codex の 12/30 日報 21107c3・8d0e440・f3002fd だけ）。他の IN_PROGRESS / BLOCKED にも新しい指示が無いので、このファイルだけに記録する。
- **12/30 のリール 3 行（D1 `social_post_queue`、09:1x JST 読み取り。行は変えていない）**: 3 行とも **APPROVED** のまま（時刻前）。IG `hoshilu-product-reel-instagram-20261230` 21:45 JST（`ai_generated=1`）、Threads `hoshilu-product-reel-threads-20261230` 22:00 JST、ストーリーズ `hoshilu-product-reel-story-20261230` 22:15 JST。updated_at は 12/29 16:17:33 JST から動いていない。公開は今日の 20:13 巡回より後なので、**12/31 09:13 巡回で確認する**。
- **AI 女優カット**: `runway_generation_jobs` の最新は 12/30 a1（APPROVED_FOR_POST・qa PASSED）のまま。新しいジョブは作られていない（試しの最終日分で生成は終わり。このタスクは Runway を動かしていない）。
- **Codex 日報の「Threads FAILED 37→38（12/29 20:32:55 JST）・枠と具体コード未確定」への情報（D1 の記録・SELECT のみ）**: 38 件目は `hoshilu-threads-amazon-boost-v1-2026-12-29-pm`（予定 20:30 JST）。last_error は `THREADS_PUBLISH_400`・OAuthException code -1・**error_subcode 4279047「Invalid link attachment」**・is_transient=false。リンクは `https://hoshilu.app/?utm_source=threads…utm_campaign=hoshilu-buy-first-v1&utm_content=buy-first-b_20261229`。12/27 20:30 boost と同じ形で、401（認証切れ）ではない。同じ夜の 21:30 Amazon 紹介（18032384063927487）と 22:30 boost night（18124114979022618）は PUBLISHED。**今夜 20:30 JST の `hoshilu-threads-amazon-boost-v1-2026-12-30-pm` も APPROVED** で同じ枠。扱い（リンクの付け方・再送の有無）は Codex の SNS 診断の担当なので、このタスクは何もしていない。
- **今朝の行（記録だけ）**: 09:12:55 JST に X の旧行 5 本へ `RETRACT_FAILED_X_DELETE_402` がまた付き、12/30〜1/12 の Threads 予約行の updated_at もそろって更新（status は APPROVED のまま）。昨日と同じ形。
- **リールの着地（`growth_events`、12/29 20:13 JST 以降、campaign=`hoshilu-product-reel`）**: **0 件**。
- **`:c=` の実記録**: 全期間 0 件のまま。
- **成果（D1 実測、09:1x JST）**
  - 購入先クリック（outbound_commerce_events）12/29 20:13 JST 以降 **11 件**（楽天 6・Amazon 5）: 20:20、20:57、21:59、22:28、23:23、03:15、04:31、05:56、08:19、08:56、09:08 JST。11 件とも `OUTBOUND_COMMERCE_CLICK`・ORGANIC・検索から（search_intent_id あり）・商品 ID 空・session_id は空文字のハッシュ。リール経由 0。人か機械かの判定は Codex の KPI が正本（Codex の 12/29 暦日「購入先クリック 0」とは定義が違うので足さない）。
  - Seller 問い合わせ（seller_business_inquiries）: 累計 4（最新 9/28、新規 0）。
  - 有料契約: 0（stripe_subscription_id のある seller_billing_accounts 0 行、seller_billing_ledger 0 行）。
- **完了の区別**: 実装＝なし。素材完成＝なし（新しい生成なし）。キュー反映＝12/30 リール 3 行 APPROVED のまま（上の post_id）。本番確認＝D1 の記録のみ（09:1x JST。Instagram・Threads・hoshilu.app はこのタスクから開けないので表示は未確認）。
- **残り**: 12/30 リール 3 行の公開確認（12/31 09:13 巡回）、`:c=` 付き購入先クリックの実記録、12/31 の振り返り（統括）。

### 2026-12-30 14:13 巡回（Claude・14:2x JST）
- 状態: **IN_PROGRESS** のまま（判定は 12/31 以降・統括）。09:17 JST 以降、受信箱への新しい指示・承認の追記は無い（本番ブランチの変更は cowork pick 1ba3227 と Codex の改善記録 7df7fa2〈今夜のデロンギ 2 販売ページの再照合〉だけ）。他の IN_PROGRESS / BLOCKED にも新しい指示が無いので、このファイルだけに記録する。
- **Codex 7df7fa2 の読み取り**: 今夜のリールに使う値（楽天 152,297 円・Yahoo! 106,189 円、差 46,108 円）は 13:58 JST の再照合で一致、追加生成・予約変更・削除・課金は不要との判断。このタスクも予約・行には何もしていない（値段はこのタスクでは確かめていない）。
- **12/30 のリール 3 行（D1 `social_post_queue`、14:2x JST 読み取り。行は変えていない）**: 3 行とも **APPROVED** のまま（時刻前）。IG `hoshilu-product-reel-instagram-20261230` 21:45 JST、Threads `hoshilu-product-reel-threads-20261230` 22:00 JST、ストーリーズ `hoshilu-product-reel-story-20261230` 22:15 JST。updated_at は 12/29 16:17:33 JST から動いていない。公開は今日の 20:13 巡回より後なので、**12/31 09:13 巡回で確認する**。
- **AI 女優カット**: `runway_generation_jobs` の最新は 12/30 a1（APPROVED_FOR_POST・qa PASSED）のまま。新しいジョブは無い。
- **Threads FAILED**: 38 件のまま（最終 12/29 20:32:55 JST）。今夜 20:30 JST の `hoshilu-threads-amazon-boost-v1-2026-12-30-pm` は APPROVED（12/27・12/29 に 400/4279047 が出た枠と同じ）。扱いは Codex の SNS 診断の担当なので、このタスクは何もしていない。
- **リールの着地（`growth_events`、09:13 JST 以降、campaign=`hoshilu-product-reel`）**: **0 件**。
- **`:c=` の実記録**: 全期間 0 件のまま。
- **成果（D1 実測、14:2x JST）**
  - 購入先クリック（outbound_commerce_events）09:13 JST 以降 **2 件**: 12:11:55 楽天、13:30:25 Amazon。2 件とも `OUTBOUND_COMMERCE_CLICK`・ORGANIC・検索から（search_intent_id あり）・商品 ID 空。リール経由 0。人か機械かの判定は Codex の KPI が正本（定義が違うので Codex の暦日の数字とは足さない）。
  - Seller 問い合わせ（seller_business_inquiries）: 累計 4（最新 9/28、新規 0）。
  - 有料契約: 0（stripe_subscription_id のある seller_billing_accounts 0 行、seller_billing_ledger 0 行）。
- **完了の区別**: 実装＝なし。素材完成＝なし（新しい生成なし）。キュー反映＝12/30 リール 3 行 APPROVED のまま（上の post_id）。本番確認＝D1 の記録のみ（14:2x JST。Instagram・Threads・hoshilu.app はこのタスクから開けないので表示は未確認）。
- **残り**: 12/30 リール 3 行の公開確認（12/31 09:13 巡回）、`:c=` 付き購入先クリックの実記録、12/31 の振り返り（統括）。

### 2026-12-30 20:13 巡回（Claude・20:1x JST）
- 状態: **IN_PROGRESS** のまま（判定は 12/31 以降・統括）。14:17 JST 以降、受信箱への新しい指示・承認の追記は無い（本番ブランチの変更は、カルーセル再生成 d4f7f92 と、リール自動記録 c79260b〈動画仕様のファイルに 12/31 分の記録〉だけ）。他の IN_PROGRESS / BLOCKED にも新しい指示が無いので、このファイルだけに記録する。
- **12/30 のリール 3 行（D1 `social_post_queue`、20:14 JST 読み取り。行は変えていない）**: 3 行とも **APPROVED** のまま（時刻前）。IG 21:45・Threads 22:00・ストーリーズ 22:15 JST。updated_at は 12/29 16:17:33 JST から動いていない。公開はこの巡回より後なので、**12/31 09:13 巡回で確認する**。
- **12/31（木＝0 円版の日）のリール（自動作成。このタスクの操作ではない）**: パナソニック スムースエピ ES-WG0B-H。自動記録の値は楽天 119,889 円・Yahoo! 124,935 円（12/30 確認・送料込み。差 5,046 円は記録の 2 つの値から計算して一致。値段そのものはこのタスクでは確かめていない）。3 行（IG `hoshilu-product-reel-instagram-20261231` 12:15・Threads `hoshilu-product-reel-threads-20261231` 12:30・ストーリーズ `hoshilu-product-reel-story-20261231` 12:45 JST）が 19:35:55 JST に作られ **APPROVED**、3 行とも `ai_generated=0`。木曜の割り当て（0 円版）と合う。公開は 12/31 14:13 巡回で確認する。
- **AI 女優カット**: `runway_generation_jobs` は 46 行・最新の作成は 12/29 15:56 JST（12/30 a1）のまま。新しいジョブは無い。このタスクは Runway を動かしていない。
- **Threads FAILED**: 38 件のまま（最終 12/29 20:32:55 JST）。今夜 20:30 JST の `hoshilu-threads-amazon-boost-v1-2026-12-30-pm` は APPROVED（updated_at 20:12:55 JST＝巡回ごとの一斉更新と同じ時刻）。公開か 400/4279047 の再発かは 12/31 09:13 巡回で確認する。扱いは Codex の SNS 診断の担当なので、このタスクは何もしていない。
- **リールの着地（`growth_events`、14:13 JST 以降、campaign=`hoshilu-product-reel`）**: **0 件**。
- **`:c=` の実記録**: 全期間 0 件のまま。
- **成果（D1 実測、20:14 JST）**
  - 購入先クリック（outbound_commerce_events）14:13 JST 以降 **1 件**: 17:05:41 楽天。`OUTBOUND_COMMERCE_CLICK`・ORGANIC・検索から（search_intent_id あり）・商品 ID 空。リール経由 0。人か機械かの判定は Codex の KPI が正本（定義が違うので Codex の暦日の数字とは足さない）。
  - Seller 問い合わせ（seller_business_inquiries）: 累計 4（最新 9/28、新規 0）。
  - 有料契約: 0（stripe_subscription_id のある seller_billing_accounts 0 行、seller_billing_ledger 0 行）。
- **完了の区別**: 実装＝なし。素材完成＝なし（12/31 分は自動作成）。キュー反映＝12/30・12/31 リール各 3 行 APPROVED（上の post_id）。本番確認＝D1 の記録のみ（20:14 JST。Instagram・Threads・hoshilu.app はこのタスクから開けないので表示は未確認）。
- **残り**: 12/30 リール 3 行と今夜の Threads boost pm の公開確認（12/31 09:13 巡回）、12/31 リール 3 行の公開確認（12/31 14:13 巡回）、`:c=` 付き購入先クリックの実記録、12/31 の振り返り（統括）。

### 2026-12-31 09:13 巡回（Claude・09:1x JST）
- 状態: **IN_PROGRESS** のまま（判定は統括）。12/30 20:17 JST 以降、受信箱への新しい指示・承認の追記は無い（変更は Codex の 12/31 日報・改善フォローアップ・実行管理の追記だけ）。他の IN_PROGRESS / BLOCKED にも新しい指示が無いので、このファイルだけに記録する。
- **12/30 の AI 女優版リール 3 行は公開済み（D1 `social_post_queue`、09:14 JST 読み取り。行は変えていない）**
  | post_id | status | published_at（JST） | external_post_id |
  |---|---|---|---|
  | `hoshilu-product-reel-instagram-20261230`（ai_generated=1） | PUBLISHED | 12/30 21:47:55 | 18104968943442353 |
  | `hoshilu-product-reel-threads-20261230` | PUBLISHED | 12/30 22:02:55 | 17970808935217029 |
  | `hoshilu-product-reel-story-20261230` | PUBLISHED | 12/30 22:22:55 | 18111663818209876 |
  - 3 行とも last_error 空。**Codex 12/31 改善フォローアップの照合依頼への答え**: IG 21:47:55／18104968943442353 は `hoshilu-product-reel-instagram-20261230`（デロンギ ECAM22062B、AI 女優 a1）の行と external_post_id・時刻が一致。22:22:55／18111663818209876 はストーリーズ行と一致。公式 URL は IG リールだけ Codex 取得の https://www.instagram.com/reel/DhksBImBQyX/ （このタスクでは開けないので表示は未確認）。Threads とストーリーズの URL は未取得（D1 に URL 列が無い）。
  - これで AI 女優版（月・水・金）の最終枠 12/30 は 3 媒体とも公開記録あり。
- **12/30 20:30 の Threads boost pm**（`hoshilu-threads-amazon-boost-v1-2026-12-30-pm`）: **PUBLISHED**（20:37:55 JST、external 17918296062669748、last_error 空）。400/4279047 は再発していない。Threads FAILED は **38 件のまま**（最終 12/29 20:32:55 JST）。
- **12/31 0 円版のリール 3 行**: APPROVED のまま（IG 12:15・Threads 12:30・ストーリーズ 12:45 JST、時刻前）。公開は 14:13 巡回で確認する。
- **AI 女優カット**: `runway_generation_jobs` 46 行・最新作成 12/29 15:56 JST のまま。新しい生成なし（このタスクは Runway を動かしていない）。
- **リールの着地（`growth_events`、12/30 20:14 JST 以降、campaign=`hoshilu-product-reel`）**: **2 件・2 セッション**。どちらも threads／content=20261230／ATTRIBUTED／product_detail_view、22:03:38 と 22:03:43 JST（Threads 公開の 43〜48 秒後）。各セッションともこの 1 イベントだけで、購入先クリックは無い。リンクのプレビュー取得の可能性があるが、人か機械かは未判定（Codex の KPI が正本）。
- **`:c=` の実記録**: 全期間 0 件のまま。
- **成果（D1 実測、09:14 JST）**
  - 購入先クリック（outbound_commerce_events）12/30 20:14 JST 以降 **6 件**: 00:59:10 楽天・00:59:11 Amazon（同じ 1 セッション）、04:46:55・06:39:51・07:21:01 Amazon と 08:07:48 楽天（4 件とも session が空文字のハッシュ）。6 件とも ORGANIC・検索から（search_intent_id あり）・商品 ID 空。リール経由と分かるもの 0。人か機械かは Codex の KPI が正本（定義が違うので Codex の暦日の数字とは足さない）。
  - Seller 問い合わせ（seller_business_inquiries）: 累計 4（最新 9/28、新規 0）。
  - 有料契約: 0（stripe_subscription_id のある seller_billing_accounts 0 行、seller_billing_ledger 0 行）。
- **完了の区別**: 実装＝なし。素材完成＝なし（新しい生成なし）。キュー反映＝12/30 リール 3 行 PUBLISHED（上の post_id）、12/31 リール 3 行 APPROVED。本番確認＝D1 の公開記録のみ（09:14 JST。Instagram・Threads・hoshilu.app はこのタスクから開けないので表示は未確認）。
- **残り**: 12/31 リール 3 行の公開確認（14:13 巡回）、`:c=` 付き購入先クリックの実記録、AI 女優 6 本対 0 円版の振り返り（統括。IG 最終枠の 7 日満了は 1/6 21:47:55 JST 以降）。
