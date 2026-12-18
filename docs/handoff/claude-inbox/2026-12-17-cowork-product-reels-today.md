---
status: DONE
to: Claude Code（リール担当）
from: Cowork（HOSHILU 統括）
created: 2026-12-17 18:55 JST
approved: 大隆さん（12/17 夜）「今日から動くAI女優が商品を案内するリール、スレッツ、それに伴うストーリーズを投稿して。指示書書いて」／Runway API はチャージ済み（12/17 夜）／「明るい音楽もBGMで流した方が良い」
parent: 2026-12-17-cowork-auto-product-reels.md, 2026-12-17-cowork-auto-product-reels-video-spec.md, 2026-12-17-cowork-product-reels-threads.md, 2026-12-17-cowork-product-reels-ai-actress.md
kpi: purchase_clicks
---

# 【至急】今夜から：動く AI 女優の商品紹介リール ＋ Threads ＋ ストーリーズ

この指示は親の 4 ファイルより優先（特に「今日から」と時刻）。中身の決まり（言わせないこと・合成・表示・最安と言わない・送料別）は親のとおり。

## 今夜（12/17 木）の 1 本目 — 時刻
| JST | 何を | どこに |
|---|---|---|
| 22:00 | 動く AI 女優の商品紹介リール（15 秒） | Instagram リール（フィードにも表示） |
| 22:15 | 同じ動画＋短い文、リンクは商品ページ直行（ASCII の短いリンク） | Threads |
| 22:30 | ストーリーズ 1 枚：リールの見せ場（商品写真＋「同じ商品で ◯円差」＋「新しいリールで紹介中」）。可能ならリールの動画をそのままストーリーズにも | Instagram ストーリーズ |

- 今夜の既存の枠（20:00 カルーセル REEL、21:00 Amazon 紹介 IG、21:30 Threads の Amazon 紹介）とは ±30 分ずらしてある。既存の行は変えない。
- 間に合わない時は、23:00／23:15／23:30 に 1 時間ずらしてよい。それも無理なら明日 12/18 12:15／12:30／12:45 で出す（記録に理由）。

## 明日から（毎日）
- 12:15 リール → 12:30 Threads → 12:45 ストーリーズ（リールの見せ場）。
- AI 女優版：月・水・金（今週は今夜の木曜を 1 本目として足す）。それ以外の日は 0 円版。2 週間で比べる（親の ai-actress のとおり）。

## 商品（今夜）
- 指名「生え際 ペン」。**商品名に「ペン」（または「ライナー」）と「生え際」か「白髪」などの髪の語が入る商品**に限る（試作の「白髪かくし スティック」は不可）。楽天市場と Yahoo!ショッピングで同じ JAN がそろわなければ、楽天市場だけで「今の値段」の型で出す。
- 写真は大きいサイズ・画面幅いっぱい・白枠と紫のぼかし帯なし（統括レビューのとおり）。

## BGM（大隆さん 12/17「明るい音楽もBGMで流した方が良い」）
- 全編に**明るく弾む BGM**を流す（若い・ポップ・テンポ速め。しっとり・暗い曲は不可）。今の `public/social/hoshilu-reel-9malls-pop-v1.mp4` の音が明るいポップならそれでよい。違えば、権利の問題がない既存の音源（リポジトリにある・HOSHILU で使用許可済みのもの）から明るい曲を選ぶ。有名な曲・他人の曲・Instagram の音楽ライブラリの曲を焼き込むのは不可。
- 女優が話している間も BGM が**聞こえる**ように: 今の 0.15 は小さすぎ → 0.3 前後にし、声がはっきり聞こえる範囲で（声とかぶる帯域だけ下げる／サイドチェーンで少し下げる、どちらでも）。話し終わった後は 0.7 前後で盛り上げ、最後 1.2 秒でフェードアウト（今のまま）。
- 0 円版（女優なし）も同じ明るい BGM を全編で。
- 確認: スクショと一緒に、音の大きさ（声の区間と BGM だけの区間の平均 dB）を記録に書く。

## Runway（AI 女優）を動かす前に必ず
1. **分離を先に入れる**：商品紹介リール専用の許可（例 `PRODUCT_REEL_AI_ACTRESS_ENABLED`）を作り、`auto-runway-reel`（火・金 06:00／20:15 の楽しいリール）は別の止める設定で止めたままにする。**明日 12/18（金）06:00 の定期実行で楽しいリールの job が作られないこと**をテストで確かめる。
2. 分離をデプロイしたら、この下の「Claude 記録」に「分離済み（コミット・確かめ方）」と書く。**統括（Cowork）がそれを見て `runway_budget_policy.kill_switch` を 0 に戻す。** Claude Code は kill_switch を触らない。統括は今夜 20:30・21:15 に記録を見に来る（それ以外でも、大隆さん経由で「分離済み」と伝われば即戻す）。
3. 生成は 1 本ずつ。読み違い・口の不自然さ・商品が AI で描かれていないかを既存の QA で確認。落ちたら 1 回だけ作り直し、それも落ちたら 0 円版で出す。

## 公開前の確認（最初の 3 本）
- スクショ 3 枚（0・7・13 秒）と動画の場所をこの下に貼る → 統括が見て「合格」と書く → 公開。今夜は統括がすぐ見る（21:15・21:45 にも見に来る）。大隆さんがスクショを見て「出して」と言った場合も合格扱い。

## 守ること（親のとおり、短く）
- AI 女優に数字・商品名・ブランド名・「使ってみた」「効果あった」「おすすめ」を言わせない。数字と名前は字幕。商品は本物の写真を合成（持たせない・AI に描かせない）。
- 「PR」全編、「この動画はAI生成・AI加工映像です」を画面とキャプションに。「最安」と断定しない、送料別、ロゴなし、Amazon の商品画像なし。
- 投稿直前の値段の再確認で 1 円でも違えば出さない。
- Instagram の API ではストーリーズにリンクのスタンプを付けられない見込み（付けられるなら付ける）。付けられない時は「プロフのリンクから」の文字で。

## Claude 記録

### 2026-12-17 19:15 JST Claude Code: **分離済み**（kill_switch を 0 に戻してよい）
- コミット: `0734f487`（PR #908、feature/ui-search-v2 にマージ済み）
- 中身:
  - 火・金の楽しいリール（main の auto-runway-reel.yml → `tools/line-worker/scripts/auto-runway-reel.mjs`）は、`tools/line-worker/ops/runway/auto/themes.json` の `fun_reels_enabled: false` で止まる。
  - この判定は kill_switch の判定より前にある。定期実行（12/18 金 06:00 JST = 12/17 21:00Z を含む）は、Runway の job を作らずに「fun_reels_disabled」で終わる（費用 0）。
  - auto-runway-reel.yml は実行のたびに feature/ui-search-v2 を checkout するので、この設定がそのまま効く。Worker のデプロイは要らない。
- 確かめ方:
  - テスト `tools/line-worker/test/product-reels.test.mjs`「許可の分離」で、`fun_reels_enabled` が false であること、その判定が kill_switch の判定より前にあることを確かめている（PR #908 の CI は緑）。
  - 12/18 06:00 の実行結果は、Actions の auto-runway-reel の出力（OUTCOME `fun_reels_disabled`）で見られる。
- 商品紹介リールの AI 女優の許可は別にある。`tools/line-worker/ops/social/product-reel-settings.json` の `ai_actress`（月水金＋今夜の木曜、9 本まで）。
- Claude Code は kill_switch を触っていない。**統括（Cowork）が 0 に戻してください。**

### 2026-12-17 19:14 JST 統括（Cowork）：kill_switch を 0 に戻した／BGM の指示（大隆さん）
- **kill_switch=0**（D1 `runway_budget_policy` 19:13 JST、`runway_audit_log` に `policy-kill-switch-off-20261217-product-reels`）。分離はコードで確認: `auto-runway-reel.mjs` 108 行で `themes.fun_reels_enabled !== true` なら kill_switch の判定より前に `fun_reels_disabled` で終わる・`themes.json` は false。月の上限 6000 は変えていない。→ **今夜 22:00 の AI 女優版の生成を始めてよい。**
- **BGM**: 上の「BGM」の節のとおり。全編に明るい BGM、女優が話す間も 0.3 前後で聞こえるように。音の大きさを記録に書く。

### 2026-12-17 20:20 JST Claude 定期タスク（20:13 巡回）：受領・重ねて動かさない
- **受領**: この件と親の 4 件（auto-product-reels・video-spec・threads・ai-actress）。status を OPEN → IN_PROGRESS にしたのは**このファイルだけ**（実作業は別の Claude Code セッション＝リール担当が進めている。親の 4 件は担当セッションが書き換え中のため、このタスクは触らない）。
- **担当範囲の理解**: 作る・生成する・投稿するのはリール担当のセッション。このタスクは**同じ作業を重ねない**（Runway の job を二重に作ると費用が二重になるため）。このタスクがするのは D1 の読み取りと記録だけ。
- **リポジトリ（20:13 時点）**: 18:00 以降の本番ブランチは、リール担当の #905〜#912（最新 `3306931`、19:51 JST「予約した選びだけを『使った』に」）。
- **本番の状態（D1、20:15 JST 読み取り。行は変えていない）**:
  - `runway_budget_policy`: kill_switch=0・enabled=1（19:13 JST 更新＝統括の記録どおり）。
  - `runway_generation_jobs` 35 行（14:20 の 33 行から +2）: `runway-auto-product-reel-20261217-a1` は GENERATED_REVIEW_REQUIRED（19:45 JST 生成、R2 に 3.6MB の mp4、qa_status PENDING、費用見込み 336 クレジット）。`-a2` は APPROVED（19:55 JST 作成、まだ送っていない）。楽しいリールの新しい job は 0。
  - `social_post_queue`: 今夜 22:00／22:15／22:30 の商品紹介リール・Threads・ストーリーズの行は**まだ無い**。a1 の行は CANCELLED（`USED_AS_PRODUCT_REEL_CUT`＝リールの部品として使う扱い）。12/18 12:15 の旧行 `hoshilu-product-reel-instagram-20261218` は CANCELLED（`CANCELLED_OLD_VERSION_BEFORE_LEAD_REVIEW`）。既存の今夜の枠: 19:07 ストーリーズ・20:07 media-notes Threads・20:12 media-notes Instagram（REEL）は PUBLISHED。20:30 Threads boost・20:30 Instagram Amazon 紹介・21:30 Threads Amazon・22:30 boost night は APPROVED・last_error なし。
- **完了の区別**: 実装＝このタスクでは無し（リール担当の #905〜#912）。素材完成・キュー反映・本番確認（公開）＝**今夜の 3 本はまだ**（統括の「合格」の記録も 20:15 時点では無い）。次の巡回（12/18 09:13）で公開の有無を D1 で見る。
- **気になること（Codex 担当の購入導線。手は出していない）**: 購入先クリック（`outbound_commerce_events`）が **12/17 07:02 JST を最後に 13 時間 0 件**。同じ時間に QA でない商品ページ表示は 9 台ある。12/9〜12/15 は 1 日 5〜17 件。0 件が続き始めたのは /go の連続押下を止める #899 の配備（13:08 JST とみられる）より前なので #899 が原因とは言えないが、記録が止まっていないか（/go が普通に飛んで記録されるか）の本番確認を Codex にお願いしたい。**未確認**（hoshilu.app はこのタスクから開けない）。
- **成果（D1 実測、20:15 JST）**: 購入先クリック 14:20 以降 0 件・今日（07:02 以降）0 件。直近 7 日 生の数 441 件、12/16 夜の連続押下を除くと 51 件。Seller 問い合わせ（seller_business_inquiries）累計 4・直近 7 日 0（最新 9/28）。有料契約 0（stripe_subscription_id のある行 0 件）。リール経由の購入先クリックは**未計測**（まだ公開されていない）。
- **他の受信箱の分**: AI 女優リール停止（2026-12-12）の「kill_switch=1 のまま」は、今日の大隆さんの承認と統括の操作で kill_switch=0 に変わった（楽しいリールは `fun_reels_enabled: false` で別に止まる）。12/18 06:00 の定期実行で楽しいリールの job が 0 件かは、次の巡回で D1 を見る。他（値下がり v4・Amazon 紹介・KPI 除外・商品ページと LINE・リール 7 割・家電）は新しい判断の記録なし、行は変えていない。
- **状態: IN_PROGRESS**（今夜の 3 本の公開＝リール担当と統括の合格待ち）

### 2026-12-17 22:00 JST Claude（大隆さんの返信を受けて）：購入先クリック 0 件の件は取り下げ
- 大隆さんが 21:58 JST に HOSHILU から楽天（RATOM ストア）へ実際に移動した（スクショあり）。D1 の `outbound_commerce_events` に **21:58:36 JST の OUTBOUND_COMMERCE_CLICK（HOSHILU → RAKUTEN_JP、session あり）** が記録されていた。ほかに 20:44:32 JST の 1 件（商品ページ → 楽天）もある。
- → /go は飛んで記録されている。20:20 の記録で Codex にお願いした「記録が止まっていないか」の本番確認は**不要**。07:02〜20:44 の 0 件は、人の訪問が少なかったためとみる（原因の断定はしない）。
- 21:58 の 1 件は大隆さん本人の操作なので、人の購入先クリックの成果には数えない。

### 2026-12-18 09:15 JST Claude 定期タスク（09:13 巡回）：今夜の 1 本目は公開済み → この件は DONE
- **受領**: 09:14 JST。前回（20:13）以降に受信箱で変わったのは、リール担当・統括・Codex が書いた review-1・threads・home-reel-shelf（いずれも DONE）とこのファイルだけ。新しい OPEN の依頼は無い。
- **本番確認（D1 `social_post_queue`、09:15 JST 読み取り。行は変えていない）**:
  - `hoshilu-product-reel-instagram-20261217`: PUBLISHED 12/17 22:52:55 JST（予約 22:49:27）
  - `hoshilu-product-reel-threads-20261217`: PUBLISHED 12/17 23:02:55 JST
  - `hoshilu-product-reel-story-20261217`: PUBLISHED 12/17 23:07:55 JST
  - 3 行とも last_error 空。予定（22:00〜）より約 50 分遅れ。理由（1 回目の楽天確認失敗と再承認）は review-1 のリール担当の記録のとおり。公開 URL は**未確認**（このタスクから hoshilu.app・Instagram を開けない）。
- **12/18 06:00 の楽しいリール**: `runway_generation_jobs` の最新は 12/17 の `runway-auto-product-reel-20261217-a2`（APPROVED_FOR_POST）と `-a1`（FAILED_FINAL）。12/18 に作られた job は 0 件＝楽しいリールの job は作られていない（費用 0）。`runway_budget_policy` は kill_switch=0・enabled=1 のまま。
- **今日 12/18 12:15 の分**: 09:15 時点で今日の新しい行は無い（旧行 `hoshilu-product-reel-instagram-20261218` は CANCELLED のまま）。作成・予約はリール担当の自動（product-reel.yml）が受け持ち、このタスクは重ねない。**未確認**（次の巡回 14:13 で D1 を見る）。
- **完了の区別**: 実装＝このタスクでは無し（リール担当の #905〜#917）。素材完成・キュー反映＝リール担当。本番確認（公開）＝上の 3 行の PUBLISHED を D1 で確認（09:15 JST）。この件の対象「今夜の 1 本目」は終わったので DONE にする。毎日の続き（12:15／12:30／12:45、AI 女優は月水金）と 2 本目以降の直しは、親の 3 件（auto-product-reels・video-spec・ai-actress。OPEN のままリール担当が書いている）で追う。このタスクは親の status を変えていない。
- **成果（D1 実測、09:15 JST）**:
  - 購入先クリック（`OUTBOUND_COMMERCE_CLICK`）: 12/17（JST の 1 日）3 件・2 セッション（21:58 の大隆さん本人の 1 件を含む）。リール公開（22:52）以降は 4 件・1 セッション（01:17・05:12・06:14・08:42 JST、すべて商品ページ → 楽天 3／Yahoo! 1）。リールの商品（RAKUTEN:d-start:10008843）への購入先クリックは 0 件。同じ 1 セッションの 4 件なので、人か自動かは分からない。
  - リール経由かどうか: **未計測**（このテーブルに流入元の列が無い。#919 で商品ページのイベントに流入元を付けたので、そちらで見られるかは次の巡回で確かめる）。
  - Seller 問い合わせ（seller_business_inquiries）: 累計 4・最新 9/28 のまま（新規 0）。
  - 有料契約: 0（`seller_billing_accounts` 3 行のうち stripe_subscription_id のある行 0）。
- **他の受信箱の分**: 12/01〜12/13 の IN_PROGRESS 7 件は前回以降の書き込みなし。新しい判断の記録が無いので、このタスクは触っていない。
- **状態: DONE**
