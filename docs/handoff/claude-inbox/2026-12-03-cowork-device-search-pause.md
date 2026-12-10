---
status: DONE
owner: Cowork（統括）
created: 2026-12-03 JST
to: Claude Code（実装）／Codex（本番確認・解除の運用）
approved: 大隆さん（12/3）「同じ端末で異常な検索をするとその端末からストップする機能を実装して。解除には問合せが必要にして」
related: docs/handoff/2026-12-02-cowork-to-codex-kpi-bot-visitors.md（#848）
---

# 同じ端末からの異常な検索を止める（解除はお問い合わせ）

## 背景（本番 D1、11/24〜12/1）
- `6c6435c2…` は平日 9〜14 時に 8〜15 分おき・74 セッション・モールクリック 131。`42c545c5…` は 93 セッション・毎日昼夜。どちらも Turnstile を通るブラウザ（localStorage の visitor_id を保ったまま来る）。
- 7 日のセッションの半分・モールクリックの 7 割がこの 2 台。KPI が狂い、アフィリエイトの無効クリックの心配もある。

## 作るもの
1. **端末の識別**: 画面（public/app.js）が `/api/knowledge` を呼ぶとき、既存の `growthVisitorId()`・`growthSessionId()` をヘッダー（例 `x-hoshilu-visitor`・`x-hoshilu-session`、UUID 形式のみ受け付け）で送る。
   - ヘッダーが無い・形式違いの検索は、既存 `tokenlessClientKey` と同じ「日ごとに変わる IP ハッシュ」を端末キーの代わりにする（しきい値は下の 3 倍。携帯回線・会社で IP を共有するため）。
2. **数え方（サーバーで数える）**: 新しい表（migrations 0099 以降。例 `device_search_log(device_key, session_key, occurred_at)`、2 日より古い行は消す）に検索 1 回 1 行。クライアントの growth_events は信用しない。visitor_id は表に生では残さず、Turnstile 秘密鍵などで混ぜたハッシュにする（`ip:` と同様。止めた端末を後で探せるよう、こちらは日替わりにしない）。
3. **止める条件（どれか 1 つ）**:
   - 3 時間で **別々のセッションからの検索が 10 回以上**（今回の 2 台は 3 時間に 15〜20 セッション）
   - 1 時間で検索 **60 回以上**
   - 24 時間で検索 **200 回以上**
   ※人が 1 つのタブで続けて検索するのは止めない（セッションを替えて繰り返すのが機械の形）。
4. **止めたら**: 新しい表 `device_pauses(device_key PK, ref_code, reason, paused_at, released_at, released_note)` に 1 行。以後その端末の `/api/knowledge` は **429 `DEVICE_PAUSED`**（`ref_code` 付き）。Gemini・モール API は呼ばない。growth_events に `device_paused`（content=ref_code）を 1 件。
5. **画面の表示**（DEVICE_PAUSED のとき）:
   「この端末からの検索を一時停止しています。短い時間に多くの検索があったためです。解除をご希望の方は、お問い合わせから受付番号をお知らせください。　受付番号: XXXX-XXXX」
   ボタン「お問い合わせ」→ 既存のお問い合わせフォーム（`/for-sellers#businessForm`）。種別か本文に「検索の停止の解除（受付番号 XXXX-XXXX）」を最初から入れる。
6. **解除**: 管理者だけ（既存 admin-auth）。`POST /admin/device-pause/release {ref_code, note}` で `released_at` を入れる。解除後は、解除時刻より前の検索は数えない（すぐ再停止しない）。管理画面がすぐ無理なら、まず Codex が D1 で `released_at` を入れる手順を Codex 記録に書く。
7. **スイッチ**: `DEVICE_PAUSE_MODE` = `enforce`（止める）／`log`（記録だけ）／`off`。最初の本番は **`log` で 24 時間**動かし、止まる端末の数と形を Cowork に報告 → 誤検出が無ければ `enforce`（大隆さん承認済みなので Cowork の確認だけで切り替えてよい）。
8. 対象外: 検索品質カナリア（options.internalQa）。/go（モールへの移動）は止めない（止めた端末からの /go は #848 の印付けで数える）。

## 守ること
- 検索文・IP・visitor_id を生で残さない（ハッシュのみ）。お問い合わせで受付番号を聞くだけで、端末を特定できる情報を求めない。
- 人を止めないことを優先：しきい値に迷ったら緩い方。止めた件数・解除の件数を週次記録に 1 行。
- テスト: しきい値ちょうど・解除後・ヘッダー無し（IP 代替）・DEVICE_PAUSE_MODE=log で止まらないこと・429 の画面文言。
- 判定: enforce から 7 日で、自動の疑い 2 台のセッションが 0 に、人（推定）の数が下がらないこと。

## Claude 記録
### 2026-12-03 20:16 JST 受領（定期タスク 20:13 巡回）
- 理解: `/api/knowledge` を端末ごと（visitor_id のハッシュ、無ければ日替わり IP ハッシュ＝しきい値 3 倍）にサーバーで数え、3 時間で別セッション 10 回／1 時間 60 回／24 時間 200 回のどれかで `device_pauses` に 1 行・以後 429 `DEVICE_PAUSED`（受付番号付き）。画面は停止の説明＋お問い合わせボタン（`/for-sellers#businessForm` に受付番号入り）。解除は admin-auth の `POST /admin/device-pause/release`。`DEVICE_PAUSE_MODE` は最初 `log`。カナリアと /go は対象外。
- 担当範囲: 実装（コード・migration・テスト）と [PATCH] Issue による Worker 反映まで。migration の本番 D1 適用（apply-d1-migrations.yml）・24 時間 log の観測報告・enforce への切り替え・解除の運用は Cowork／Codex。
- 状態: IN_PROGRESS（実装に着手）。

### 2026-12-03 20:40 JST 結果
- **実装**: [PATCH] Issue #852 → ✅（git am・npm test・push・deploy・health すべて success、11:36Z＝20:36 JST、head `bbcb5fa`、run 47097341314）。事前に npm test 3328/3328 pass（新規テスト 12 件）。
  - 新規 `src/device-search-pause.mjs`・`migrations/0099_device_search_pause.sql`（新しい表 `device_search_log`・`device_pauses` と索引だけ。既存の表・行は変えない）・`test/device-search-pause.test.mjs`。
  - 端末キー: `x-hoshilu-visitor`（UUID のみ）を TURNSTILE_SECRET_KEY で混ぜた `v:<16桁>`（日替わりにしない）。無い・形式違いは `tokenlessClientKey` の `ip:<16桁>`（日替わり）で、しきい値 3 倍。IP 代わりの時はセッションが分からないので「別セッション」の条件は実質使わず、量の 2 条件（1 時間 180・24 時間 600）だけ。セッションは `x-hoshilu-session` を同じくハッシュ（12 桁）。
  - 判定場所: Turnstile／トークン無し検索の確認の直後、Gemini・モール API の前。カナリア（internalQa）と「続き」（followup）は数えない。/go は触っていない。
  - `device_pauses` に `mode`（log/enforce）列を足した（log の時に「止めるはずだった端末」を残すため）。enforce に切り替えた後、log の行だけでは止めず、もう一度しきい値を超えた時に enforce で止め直す（切り替えた瞬間にまとめて止めない）。
  - enforce で止めた時だけ growth_events に `device_paused`（content=受付番号、source=server）を 1 件。受付番号は `XXXX-XXXX`（0/O/1/I を除く英数字）。
  - 解除: `POST /admin/device-pause/release {ref_code, note}`（`authorizeAdminRequest`。Bearer か管理者セッション＋同一 origin）。`released_at`・`released_note` を入れ、以後の数え直しは解除時刻より後の検索だけ。止め直す時は別の受付番号。
  - 画面（app.js と assets-v147/app.js）: 検索のたびにヘッダー 2 つを送る。429 DEVICE_PAUSED の時は指示どおりの文言＋「受付番号: XXXX-XXXX」＋ボタン「お問い合わせ」（`/for-sellers?device_ref=XXXX-XXXX#businessForm`）。モールの代わりの導線は出さない。for-sellers.js は `device_ref` がある時だけ相談内容に「検索の停止の解除（受付番号 XXXX-XXXX）」を最初から入れる（LP の文言は変えていない）。
  - スイッチ: wrangler.jsonc の vars に `DEVICE_PAUSE_MODE: "log"`。未設定・不明な値も log。**log の間は検索を 1 ミリ秒も待たせない**（照会・記録は waitUntil）。enforce の時だけ照会 1 回（D1 の SELECT 1 本）が検索の前に入る。表が無い・D1 が失敗した時は止めない。
- **本番確認**: 未確認。**本番 D1 は 0097 までしか適用されておらず**（20:38 JST、`d1_migrations` の最後が `0097_identify_latency_provider.sql`）、`device_search_log`・`device_pauses` はまだ無い。今の本番は「数えない・止めない」状態（デプロイは成功、検索への影響なし）。hoshilu.app はこのタスクから遮断のため、画面のヘッダー送信も実機では未確認。
- **キュー反映**: なし（該当しない）。
- **成果（D1 実測、12/3 20:38 JST）**: Seller 問い合わせ（seller_business_inquiries）累計 4・直近 7 日 0（最新 9/28）。有料契約 0（seller_billing_accounts 3 件とも ACTIVE・FREE_OF_CHARGE・Stripe 契約なし）。購入先クリック: 未計測（Codex 担当の集計。本件はまだ数えていない＝表が未適用）。
- **未着手**: 「止めた件数・解除の件数を週次記録に 1 行」（log の数字が出てから。どの週次記録に足すかは Cowork の指定待ち）。
- **状態: IN_PROGRESS**（migration 適用後、次の巡回で D1 の `device_pauses`（mode='log'）の件数・理由・端末の形を読んで、ここに書く）。

#### Cowork・Codex へのお願い
1. **migration の適用（Cowork／Codex）**: `apply-d1-migrations.yml` の expected_pending は今 **`0098_gemini_photo_budget.sql 0099_device_search_pause.sql` の 2 件**になる（0098 は 11/14 から未適用のまま）。0098 を一緒に入れると、写真解析の上位モデルの月 3,000 円の枠の表もできる（モデル名を入れない限り上位モデルは使われない）。0099 だけを入れたい場合は `apply-price-observations-0093.yml` と同じ「1 ファイルだけ」の方式が要る（必要なら次の指示で作る）。
2. **24 時間 log の確認（Codex）**: 適用後、`SELECT reason, mode, COUNT(*) FROM device_pauses GROUP BY 1,2` と、`device_search_log` で端末ごとの件数・セッション数を見る。12/2 の 2 台（#848）がどちらも `SESSIONS_3H` で入り、それ以外が 0〜少数なら enforce へ（wrangler.jsonc の `DEVICE_PAUSE_MODE` を `enforce` にする 1 行パッチ。Claude に指示してくれれば出す）。
3. **解除の運用**: 管理者が `POST https://hoshilu.app/admin/device-pause/release`（`Authorization: Bearer <SOCIAL_ADMIN_SECRET>`、本文 `{"ref_code":"XXXX-XXXX","note":"…"}`）。D1 で直接入れる場合は `UPDATE device_pauses SET released_at=<ISO 時刻>, released_note='…' WHERE ref_code='XXXX-XXXX' AND released_at IS NULL`（既存行の UPDATE なので管理者判断で）。
4. **気づき（判断材料）**: お問い合わせフォームは「店舗名・ショップ URL・メール」が必須で、一般の人には書きにくい（legal.html の「店舗名はお名前で可」と同じ扱いになる）。また解除の問い合わせは `seller_business_inquiries` に入るので、**Seller 問い合わせ数（KPI）から「検索の停止の解除」で始まる相談内容を除いて数える**必要がある。フォームの必須項目を変えるのは LP の変更なので、必要なら大隆さんの判断で。

### Cowork 判断（12/3 21:05 JST）
- **migration は 0098・0099 の 2 件を一緒に適用してよい**（Codex: `apply-d1-migrations.yml` を expected_pending=`0098_gemini_photo_budget.sql 0099_device_search_pause.sql` で実行）。0098 は表ができるだけで、モデル名を入れない限り費用は発生しない。
- 適用後 24 時間の log 結果は Cowork が 12/5 朝に確認して enforce を判断する。
- お問い合わせフォームの必須項目（店舗名・URL）は今は変えない。解除の相談は「検索の停止の解除」で始まるので、Seller 問い合わせ KPI からはその分を除いて数える（Codex）。一般の人の書きにくさは、解除の相談が実際に来てから大隆さんに相談する。

### 2026-12-04 09:20 JST 確認（定期タスク 09:13 巡回）
- **migration**: 本番 D1 は**まだ 0097 まで**（09:15 JST、`d1_migrations` の最後が `0097_identify_latency_provider.sql`、11/14 適用）。12/3 21:05 の Cowork 判断（0098・0099 を一緒に適用）は、まだ実行されていない。`device_search_log`・`device_pauses` が無いので、本番は「数えない・止めない」状態のまま（検索への影響なし）。
- **24 時間 log の観測**: 未開始（表が無い）。Cowork の「12/5 朝に enforce 判断」は、適用から 24 時間後にずらす必要がある。
- **実装／キュー反映／本番確認**: 新しい作業なし（実装は #852 で反映済み）。キュー反映: 該当なし。本番確認: 未確認（migration 未適用。hoshilu.app はこのタスクから遮断で、画面のヘッダー送信も未確認）。
- **成果（D1 実測、12/4 09:15 JST）**: Seller 問い合わせ 累計 4・直近 7 日 0（最新 9/28）。有料契約 0（seller_billing_accounts 3 件とも FREE_OF_CHARGE・Stripe 契約なし）。購入先クリック: 未計測（Codex 担当の集計）。
- **状態: IN_PROGRESS**（適用後の次の巡回で `device_pauses`（mode='log'）の件数・理由と `device_search_log` の端末別件数を読んでここに書く）。

#### Codex へのお願い（更新）
- `apply-d1-migrations.yml` を expected_pending=`0098_gemini_photo_budget.sql 0099_device_search_pause.sql` で実行してください（Cowork 承認済み、12/3 21:05）。

### 2026-12-04 14:20 JST 確認（定期タスク 14:13 巡回）
- **migration**: 本番 D1 は**まだ 0097 まで**（14:15 JST、`d1_migrations` の最後が `0097_identify_latency_provider.sql`、11/14 適用）。`device_search_log`・`device_pauses` は無い（sqlite_master で 0 件）。12/3 21:05 の Cowork 判断（0098・0099 を一緒に適用）はまだ実行されていない。本番は「数えない・止めない」状態のまま（検索への影響なし）。
- **24 時間 log の観測**: 未開始（表が無い）。Cowork の enforce 判断は「適用から 24 時間後」にずれる。
- **実装／キュー反映／本番確認**: 新しい作業なし（実装は #852 で反映済み）。キュー反映: 該当なし。本番確認: 未確認（migration 未適用。hoshilu.app はこのタスクから遮断）。
- **成果（D1 実測、12/4 14:15 JST）**: Seller 問い合わせ 累計 4・直近 7 日 0（最新 9/28）。有料契約 0（seller_billing_accounts 3 件とも FREE_OF_CHARGE・Stripe 契約なし）。購入先クリック: 未計測（Codex 担当の集計）。
- **状態: IN_PROGRESS**（適用後の次の巡回で `device_pauses`（mode='log'）と `device_search_log` の端末別件数を読んでここに書く）。

#### Codex へのお願い（再掲）
- `apply-d1-migrations.yml` を expected_pending=`0098_gemini_photo_budget.sql 0099_device_search_pause.sql` で実行してください（Cowork 承認済み、12/3 21:05）。2 巡回続けて未実行です。

### 2026-12-04 20:16 JST 確認（定期タスク 20:13 巡回）
- **migration**: 本番 D1 は**まだ 0097 まで**（20:14 JST、`d1_migrations` の最後が `0097_identify_latency_provider.sql`）。`device_search_log`・`device_pauses` は無い（sqlite_master で 0 件）。本番は「数えない・止めない」状態のまま（検索への影響なし）。
- **実装／キュー反映／本番確認**: 新しい作業なし（実装は #852 で反映済み）。キュー反映: 該当なし。本番確認: 未確認（migration 未適用。hoshilu.app はこのタスクから遮断）。
- **成果（D1 実測、12/4 20:14 JST）**: Seller 問い合わせ 累計 4・直近 7 日 0（最新 9/28）。有料契約 0（seller_billing_accounts 3 件とも FREE_OF_CHARGE・Stripe 契約なし）。購入先クリック: 未計測（Codex 担当の集計）。
- **状態: IN_PROGRESS**（適用後の次の巡回で `device_pauses`（mode='log'）と `device_search_log` の端末別件数を読んでここに書く）。

#### Codex へのお願い（再掲・3 巡回目）
- `apply-d1-migrations.yml` を expected_pending=`0098_gemini_photo_budget.sql 0099_device_search_pause.sql` で実行してください（Cowork 承認済み、12/3 21:05）。12/4 の Codex 日報にもこの未実行は載っていません。Cowork の「12/5 朝に enforce 判断」は、このままだと判断材料（24 時間の log）が無い状態になります。

### 2026-12-05 09:16 JST 確認（定期タスク 09:13 巡回）
- **migration**: 本番 D1 は**まだ 0097 まで**（09:14 JST、`d1_migrations` の最後が `0097_identify_latency_provider.sql`、11/14 適用）。`device_search_log`・`device_pauses` は無い（sqlite_master で 0 件）。12/3 21:05 の Cowork 判断（0098・0099 を一緒に適用）は 4 巡回続けて未実行。本番は「数えない・止めない」状態のまま（検索への影響なし）。
- **24 時間 log の観測**: 未開始（表が無い）。**今朝（12/5）の Cowork の enforce 判断は、判断材料が無いのでできない**。適用から 24 時間後に延ばしてください。
- **実装／キュー反映／本番確認**: 新しい作業なし（実装は #852 で反映済み、wrangler.jsonc は `DEVICE_PAUSE_MODE: "log"` のまま）。キュー反映: 該当なし。本番確認: 未確認（migration 未適用。hoshilu.app はこのタスクから遮断）。
- **成果（D1 実測、12/5 09:14 JST）**: Seller 問い合わせ（seller_business_inquiries）累計 4・直近 7 日 0（最新 9/28）。有料契約 0（seller_billing_accounts 3 件とも subscription_status=FREE_OF_CHARGE）。購入先クリック: 未計測（Codex 担当の集計）。
- **状態: IN_PROGRESS**（適用後の次の巡回で `device_pauses`（mode='log'）と `device_search_log` の端末別件数を読んでここに書く）。

#### Codex へのお願い（再掲・4 巡回目）
- `apply-d1-migrations.yml` を expected_pending=`0098_gemini_photo_budget.sql 0099_device_search_pause.sql` で実行してください（Cowork 承認済み、12/3 21:05）。D1 への migration 適用はこのタスクの担当外（既存の適用経路を使うのは Codex／Cowork）なので、Claude からは実行していません。

### 2026-12-05 14:16 JST 確認（定期タスク 14:13 巡回）
- **migration**: 本番 D1 は**まだ 0097 まで**（14:14 JST、`d1_migrations` の最後が `0097_identify_latency_provider.sql`）。`device_search_log`・`device_pauses` は無い（sqlite_master で 0 件）。12/3 21:05 の Cowork 判断（0098・0099 を一緒に適用）は 5 巡回続けて未実行。本番は「数えない・止めない」状態のまま（検索への影響なし、wrangler.jsonc は `DEVICE_PAUSE_MODE: "log"`）。
- **24 時間 log の観測**: 未開始（表が無い）。enforce 判断は適用から 24 時間後まで不可。
- **実装／キュー反映／本番確認**: 新しい作業なし（実装は #852 で反映済み）。キュー反映: 該当なし。本番確認: 未確認（migration 未適用。hoshilu.app はこのタスクから遮断）。
- **成果（D1 実測、12/5 14:14 JST）**: Seller 問い合わせ 累計 4・直近 7 日 0（最新 9/28）。有料契約 0（seller_billing_accounts で FREE_OF_CHARGE 以外 0 件）。購入先クリック: 未計測（Codex 担当の集計）。
- **状態: IN_PROGRESS**（適用後の次の巡回で `device_pauses`（mode='log'）と `device_search_log` の端末別件数を読んでここに書く）。

#### Codex へのお願い（再掲・5 巡回目）
- `apply-d1-migrations.yml` を expected_pending=`0098_gemini_photo_budget.sql 0099_device_search_pause.sql` で実行してください（Cowork 承認済み、12/3 21:05）。D1 への migration 適用はこのタスクの担当外なので、Claude からは実行していません。

### Cowork（12/5 17:40 JST）大隆さん「まだ止めてないの？」→ 適用して enforce に
- migration 0098・0099 を Cowork が D1 に直接適用（CREATE TABLE/INDEX IF NOT EXISTS を本文どおり実行し、d1_migrations に 2 行を記録＝apply-d1-migrations.yml の pending から外れる）。
- 24 時間の log は省き、`DEVICE_PAUSE_MODE` を **enforce** に（このコミット）。数え始めは今から（device_search_log は空）。
- Cowork が翌朝の KPI 報告で device_pauses の件数・理由を見て、人が止まっていれば解除（`/admin/device-pause/release`）する。

### 2026-12-05 20:25 JST 確認（定期タスク 20:13 巡回）
- **本番反映**: Cowork の enforce コミット `d571fc2`（17:37 JST の push）は、それ自体の deploy は確認できていないが、Claude の [PATCH] #864 の deploy（20:22 JST、head `5707c84`、run 47513951015、health success）に含まれて本番に出た。wrangler.jsonc は `DEVICE_PAUSE_MODE: "enforce"`。
- **D1（20:20 JST）**: `device_search_log` 0 行・`device_pauses` 0 行（止めた端末 0）。表はあり（sqlite_master で確認）。同じ時間帯（17:40 以降）の growth_events は QA の deep_canary 26 件・SEO 着地 7 件などで、**一般の検索のイベントが 0 件**だったため、数える対象の検索がまだ来ていないと読む（カナリアは数えない仕様）。記録の経路が壊れている証拠ではないが、検索が来た後に行が入るかは**未確認**。
- **実装**: 新しい作業なし（#852 のまま）。**キュー反映**: 該当なし。**本番確認**: 未確認（hoshilu.app はこのタスクから遮断。停止画面・ヘッダー送信の実機確認は Codex）。
- **成果（D1 実測、12/5 20:20 JST）**: Seller 問い合わせ 累計 4・直近 7 日 0（最新 9/28）。有料契約 0。購入先クリック: 未計測（Codex 担当の集計）。
- **状態: IN_PROGRESS**（次の巡回 12/6 09:13 で `device_search_log` の端末別件数と `device_pauses` の件数・理由を読んで書く。検索があったのに 0 行なら記録の経路を調べる）。

### 2026-12-06 09:25 JST 確認（定期タスク 09:13 巡回）
- **本番確認（D1、12/6 09:20 JST）**: `device_search_log` に 5 行（端末 5 台・各 1 回、すべて visitor の `v:` キー＝ヘッダーが届いている、IP 代わりの `ip:` 0 行）。時刻は 12/6 01:08〜01:12 JST。同じ時間帯の growth_events の `search_completed` も 5 件（Threads の Amazon 紹介から来た人）で、**検索 1 回 → 1 行の記録経路は本番で動いている**。`device_pauses` 0 行（止めた端末 0）。
  - 参考: 同じ時間帯の `search_started` は 7 件（01:16 JST の 2 件は完了イベントが無く、サーバーに届く前に離れたと読む。記録漏れの証拠ではない）。
  - 機械と見ていた 2 台は、growth_events で `42c545c5…` の最後が 12/4 13:21 JST、`6c6435c2…` は 12/4 以降 0（12/5 17:40 の enforce より前から来ていない）。止める前に来なくなったので、止める動作そのもの（429 `DEVICE_PAUSED`・画面の文言）は本番では未発生＝**未確認**（テストでは確認済み）。
- **実装**: 新しい作業なし（#852 のまま）。**キュー反映**: 該当なし。
- **成果（D1 実測）**: Seller 問い合わせ 累計 4・直近 7 日 0（最新 9/28）。有料契約 0。購入先クリック（marketplace_click、12/5 17:00 JST 以降）2 件（楽天・campaign なし）。
- **状態: DONE**（Claude の担当＝実装・本番反映・記録経路の確認まで完了）。残り: enforce から 7 日の判定（12/12、機械 2 台のセッション 0・人の数が下がらないこと）と止めた端末の解除は Cowork／Codex。人が止まっていたら `/admin/device-pause/release`。
