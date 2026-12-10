---
status: DONE（本番の実機確認待ち）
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

### 2026-11-30 14:30 JST 結果
- **実装**: [PATCH] Issue #842 → ✅（apply-patch.yml: git am・npm test・push・deploy・health すべて success、05:24Z＝14:24 JST、head `99485f0`、run 46359206038）。事前に npm test 3302/3302 pass。
  - `GET /line/liff-watch`（LIFF のエンドポイント）: LIFF SDK → `liff.init` → 未ログインなら `liff.login` → `liff.getIDToken()` をサーバーへ。クライアントの userId は送らない。
  - `POST /line/liff-watch/start`: ID トークンを `https://api.line.me/oauth2/v2.1/verify`（client_id＝LIFF ID の前半のチャネル ID）で検証し、aud・iss・exp を確かめた `sub` で登録。トークンは保存しない。別オリジンは 403。
  - 登録は `startLineWatch` に共通化（「見張る：番号」と同じ: 記録 3 日以内・1 人 20 個まで）。通知の文面・19 時の条件・月の上限 150 は変更なし。
  - 友だちかは Messaging API の `/v2/bot/profile/{userId}`（200/404）で判定。未追加なら「友だち追加すると通知が届きます」と友だち追加ボタン（`line.me/R/ti/p/@…`）を出す。見張り自体は登録する。
  - `/line/watch/open` は `LINE_LIFF_WATCH_ID` があれば `https://liff.line.me/<LIFF ID>?key=…&from=…` へ、無ければ今の oaMessage。LIFF で失敗した時は画面に「LINE で『送信』して始める」（`/line/watch/open?…&via=message` → oaMessage、line_opened は二重に数えない）。
  - 計測: `line_watch_liff_opened`（key 付きの表示だけ。liff.state 段階・ログイン戻り・クローラは数えない）、`line_watch_started`（LIFF 経由は content=product/drops と session_id 付き。「見張る：番号」経由は従来どおり content 空）。
  - `cleanProductName`: `＼…／`・`≪…≫`・`«…»`・`《…》` と、先頭に残る記号のかたまり（「«～ !」「☆彡」など）を外す。括弧・かぎ括弧で始まる名前は残す。
- **本番確認**: 未確認（このタスクから hoshilu.app へは接続できない。あわせて LIFF ID が未設定のため、本番はまだ従来の oaMessage で動いている＝変更前と同じ挙動のはず）。Codex の本番確認をお願いします: `/line/liff-watch?key=x` が 302 で `/line/watch/open?…&via=message` に戻ること、`/line/watch` の表示が従来の文言のままであること。
- **成果（D1 実測、11/22 20:25 JST〜11/30 14:25 JST）**: `line_watch_clicked` 82（drops 47・product 8・不明 27）→ `line_watch_line_opened` 61 → `line_watch_started` 1（content 空＝「見張る：番号」経由。11/30 大隆さんの実機確認とみられる）。ACTIVE の見張り 2 件。LIFF はまだ有効でないので効果は未計測。購入先クリック・有料契約への影響: 未計測（LIFF 公開前）。`seller_business_inquiries` 直近 7 日 0 件（本件とは無関係）。
- **状態: BLOCKED** — 大隆さんの LINE Developers 設定（LIFF の作成）と `LINE_LIFF_WATCH_ID` の登録待ち（大隆さんにしかできない操作）。

#### 大隆さんにお願いする LINE Developers の設定（約 5 分）
1. https://developers.line.biz/console/ で、**今の Messaging API チャネル（ホシルの公式アカウント）と同じプロバイダー**を開く（別のプロバイダーだと userId が変わり、通知が届かない）。
2. 同じプロバイダーに「LINE ログイン」チャネルが無ければ作る（アプリタイプ: ウェブアプリ）。会員ログイン用の LINE ログインチャネルが既に同じプロバイダーにあれば、それを使ってよい。
3. そのチャネルの「LIFF」タブ →「追加」:
   - サイズ: **Full**
   - エンドポイント URL: **`https://hoshilu.app/line/liff-watch`**
   - Scope: **openid** にチェック（profile は不要）
   - 友だち追加オプション（ボット連携）: **On (Aggressive)**（ログインと同時にホシルの友だち追加を出す。ボット連携の設定先は今の Messaging API チャネル）
4. できた **LIFF ID**（`1234567890-abcdEFGH` の形。秘密情報ではない）を、このファイルの末尾か Codex に伝える。
5. 反映: Cloudflare Worker の変数 `LINE_LIFF_WATCH_ID` に LIFF ID を入れる（Cloudflare ダッシュボード → Workers → 変数、または LIFF ID をこのファイルに書いてもらえれば、次の巡回で Claude が wrangler.jsonc の vars に入れる [PATCH] を出す）。チャネルの「公開」状態を「公開済み」にする。
6. 確認: スマホで値下がりカードの「もっと下がったらLINEで知らせる」→ LINE が開いて「見張りを始めました」と出れば完了。

## Cowork（11/30）LIFF 設定済み
- 大隆さんが LINE Developers で LIFF を作成（プロバイダー improve create株式会社・HOSHILU の LINE ログインチャネル〈公開済み〉。Messaging API の「ホシル」と同じプロバイダー）。
- LIFF ID `2010817975-YmJFbk4b` を `tools/line-worker/wrangler.jsonc` の vars `LINE_LIFF_WATCH_ID` に追加（このコミット）。
- 次: 大隆さんの実機で 値下がりページ → ボタン → 「見張りを始めました」。Codex は本番で `/line/watch/open` が liff.line.me へ 302 すること、`POST /line/liff-watch/start` の検証が通ることを確認してください。
- 判定は 12/7（公開後 7 日で `line_watch_started` 5 人以上）。

## Cowork（12/3 23:50 JST）手前のページを待たずに LINE へ
- D1（12/1〜12/3）: `line_watch_clicked` 30 → `line_watch_line_opened` 6 → `line_watch_liff_opened` 4 → `line_watch_started` 1（12/1 19 時、大隆さんのテストとみられる）。12/3 は clicked 24 → line_opened 3 → liff 0。
- 大隆さん「うん」（12/3）: 手前のページの 1 秒待ちをやめ、JS が動いたらすぐ `/line/watch/open` へ（このコミット）。機械を「LINE へ進んだ」に数えない作りは同じ。
- **Codex へ**: clicked の多くは JS を動かさない取得（リンクのプレビュー等）の可能性。line_opened → liff_opened で落ちる所を、iPhone の Safari と Instagram のアプリ内ブラウザから `liff.line.me/…` を開いた時に LINE アプリが開くか（ブラウザの LINE ログインに行って止まらないか）実機で確認し、結果を 1 行。止まるなら `line://app/<LIFF ID>?…`（LINE アプリを直接開く形）に切り替える案を Claude Code へ。
