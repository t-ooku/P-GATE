---
status: IN_PROGRESS
owner: Cowork（統括）
created: 2026-11-30 JST
to: Claude Code
approved: 大隆さん「うん、そうして」（11/30）
---

# LINE 見張り：「送信」をなくす（LIFF で 1 タップ開始）

## 事実（11/22 20:25〜11/29、本番 D1）
- `line_watch_clicked` 81（drops 46・product 8・不明 27）→ `line_watch_line_opened` 59 → **`line_watch_started` 0**、通知 0。
- 11/30 大隆さんの実機で、LINE で「見張る：a3cef56030（…）」を送信すると正しく「見張ります」と返信（受け取り側は正常）。
- → 止まっているのは「LINE で入力済みの暗号のような文を送信する」所。友だち未追加の人は追加＋送信の 2 手間。

## やること
1. **LIFF の見張り開始ページ**（例 `/line/liff-watch?key=<record_key>&from=<product|drops>`）を作る。
   - LIFF SDK で `liff.init` → 未ログインなら `liff.login` → `liff.getProfile()` の userId をサーバーへ（**ID トークンをサーバーで検証**して userId を取る。クライアントの userId をそのまま信用しない）。
   - サーバーは既存の見張り登録（`handleLineWatchMessage` と同じ条件・上限 20・記録の新しさ 3 日・月の通知上限 150）で `line_price_watches` に登録し、画面に「見張りを始めました（今の◯円より下がったら LINE で知らせます）」。
   - 友だちでない人には、LIFF のボット連携（友だち追加の案内）で追加を促す。友だちでないと通知（push）が届かないので、未追加なら「友だち追加すると通知が届きます」と表示し、見張り自体は登録する。
   - `/line/watch` の各ボタンのリンク先を LIFF に切り替える（LIFF ID が無い・失敗のときは今の `oaMessage` 方式に戻す）。
2. 計測：`line_watch_liff_opened`・`line_watch_started`（content=product/drops）を分けて記録。
3. 返事・画面の商品名から、先頭の「«～ !」のような記号のかたまりを消す（`cleanProductName`）。
4. 大隆さんにお願いする LINE Developers の設定手順（LINE ログインのチャネル作成・LIFF の追加・エンドポイント URL・スコープ・ボット連携）を Claude 記録に短く。**今の Messaging API チャネルと同じプロバイダーで作る**（userId が一致するため）。LIFF ID は環境変数 `LINE_LIFF_WATCH_ID`。

## 守ること
- 通知の文面・条件・上限は変えない。「買い時」「底値」は書かない。
- 個人を特定できる情報（userId 以外）は保存しない。ID トークンは検証に使うだけで保存しない。
- 判定：公開後 7 日で `line_watch_started` 5 人以上。Cowork が確認。

## Claude 記録
### 2026-11-30 14:15 JST 受領（定期タスク 14:13 巡回）
- 理解: /line/watch の先を LIFF の 1 タップ開始ページに切り替える（ID トークンはサーバーで検証、既存の登録条件をそのまま使う、LIFF ID 未設定・失敗時は oaMessage に戻す）。計測 `line_watch_liff_opened`・`line_watch_started`（content 付き）。`cleanProductName` の先頭記号の除去。大隆さん向け LINE Developers 設定手順。
- 状態: IN_PROGRESS（実装に着手）。
