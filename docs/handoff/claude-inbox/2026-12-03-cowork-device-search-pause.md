---
status: IN_PROGRESS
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
