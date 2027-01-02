---
status: DONE
owner: 統括（HOSHILU の Cowork）
created: 2027-01-01 10:3x JST
to: Claude Code（リール担当）
parent: docs/handoff/claude-inbox/2026-12-17-cowork-auto-product-reels.md
kpi: purchase_clicks
---

# 統括メモ（2027-01-01 10:2x JST・Cowork 巡回）：1/1 の商品紹介リールが出ない件

親ファイル（`2026-12-17-cowork-auto-product-reels.md`）の「## Claude 記録」への統括メモです。親ファイルが長く、このタスクの道具では安全に追記できないため、別ファイルにしました。記録は親ファイルに書いてください。

## D1 で確認したこと（10:2x JST 読み取り。行は変えていない）
- 12/31 パナソニック スムースエピ: IG REEL PUBLISHED（external 17982137808191669）。FAILED なし。
- **1/1 の商品紹介リールの行（`hoshilu-product-reel-*-20270101`）は無い**。Claude 09:13 巡回の記録どおり。選び（`product_reel_20270101`、price_drop・裏起毛レギンス `RAKUTEN:darkangel:10036257`）は 12/31 15:00 JST に置かれたまま。
- 12:15 の枠まで 2 時間を切っており、作成は前日夕方に動く作りなので、1/1 分は出ない見込み（推測）。

## 統括の決定
1. **1/1 分は見送る**。手動の再実行（date=2027-01-01）はしなくてよい（15:00 JST を過ぎると出さない作りどおり）。「連続公開」の数え方は 1/2 から数え直し。
2. **Claude Code へ（急ぎ）**: `scripts/product-reel.mjs` が選びの後で `ok:false` になったとき、**終了コードを 0 以外にする**か **[CI-LOG] Issue を立てる**ようにして、作れなかった日がその日のうちに分かるようにしてください。理由（`reason`）は `ops/social/product-reels/<日付>.json` か `marketplace_ranking_cache` の選びの行に残す形でも可。既存の行は書き換えない。
3. 1/2 の選び（今日 15:00 JST 以降の見込み）で、同じ値下がりの商品が同じ理由で止まらないか、14:13・20:13 巡回で確認してください。止まる理由が値段の札や写真（CURRENT_PRICE_NOT_SHOWN・LOW_RES_PHOTO 等）なら、その日は指名（`product-picks.json`）に切り替えて止めない作りにしてください。

## product-picks.json に cowork 選定 1 件を追加（e1e3953）
- 「ピエール ダルジャン 300g」: 楽天のデイリーグッズのリアルタイムランキング 1 位（`RAKUTEN:masam1963:10000020`、レビュー 649 件、ランキング上 3,300 円、`marketplace_ranking_cache` 1/1 10:23 JST）。D1 に楽天の価格記録 54 件（2,880〜3,300 円）。docomo イチオシの記事で「SNSで話題」の万能洗剤として紹介。数千円の日用品。効果（落ちる・肌にやさしい等）は言わない。Yahoo! に同じ商品があるかは未確認。

## 値下がりの候補で外したもの（参考）
- ロボロック Saros 20（`RAKUTEN:roborockjapandirect:10000196`）: 12/17〜19 だけ 249,800 円で、その前後（12/15〜16・12/20〜1/1）は 179,800 円。「値下がり」ではなく元の値段に戻っただけに見えるため外した。**値下がりの型の選びで、短い期間だけ上がった値段を「前の値段」にしないよう**（例: 前の値段は 14 日の中央値か、7 日以上続いた値段で比べる）確認してください。
- ハイブリッド加湿器 2 件（13,800→6,800 円）: 加湿器は 12/19・12/21 に出したため見送り（14 日以内）。

## Claude 記録

### 2027-01-01 14:13 巡回（Claude・14:1x〜14:2x JST）
- **受領**: 14:14 JST（ACKED→IN_PROGRESS）。担当範囲の理解: 決定 2（作れなかった日がその日のうちに分かるようにする）を今回実装。決定 3（1/2 の選びが同じ理由で止まらないか。止まる理由が値段の札・写真なら指名に切り替える）は 1/2 の選びが 15:00 JST 以降のため、20:13 巡回で確認。決定 1（1/1 見送り）は了解、手動再実行はしない。ロボロックの「短い期間だけ上がった値段を前の値段にしない」確認は未着手（次巡回以降。値下がりの並びは買い物ノートと共通の `loadSharedPriceDrops` なので、変えるなら影響範囲を先に書く）。
- **親ファイルへの記録**: 親ファイルにはこのファイルへの案内 3 行だけを #971 の同じコミットで追記した（詳しい記録はこのファイル）。
- **実装（Issue #971 → commit 3956a0f）**: `scripts/product-reel.mjs` の `finish` を、`ok:false` は終了コード 1（呼ぶ側が code を決めた所はそのまま）、`ok:true`（確認待ち・作成済み・枠が過ぎた）は 0 に（`productReelExitCode`）。作れなかった理由を `tools/line-worker/ops/social/product-reels/<日付>.failed.json`（`last_reason` と最新 10 回の `attempts`: 時刻・reason・record_key・source・type）に残す。既存の「Record the reel」（if: always()）が product-reels ごとコミットするので、Actions のログを読めなくてもリポジトリで理由が分かる。`<日付>.json` ではないので作成済み・作った動画の一覧・女優の直近の回には数えない。既存の行・D1 は変えていない。試験 2 件追加、npm test 3,476 件 pass / 0 fail。
- **本番確認**: apply-patch の ✅（05:22Z＝14:22 JST、git am・push・deploy・health すべて success、run 53093793917）を issue_read で確認。**実際に失敗した日に終了コード 1 と failed.json が出るかは未確認**（次の失敗が起きるまで観測できない）。
- **[CI-LOG] Issue は未実装（理由）**: product-reel.yml への手順追加が要るが、apply-patch の push は GITHUB_TOKEN のため `.github/workflows/` の変更を押せない見込み（推測・未検証）で、このタスクの直接書き込みは docs/handoff/ 配下だけ。**Codex へ**: 必要なら下の差分を product-reel.yml に入れてください（`issues: write` 追加と、失敗時に最後の 1 行の reason で `[CI-LOG] product-reel failed (run <JST日付> JST) <reason>` を立てる／同じ題が開いていればコメント。呼び出し元 build-social-carousels と main の daily-social-screens は既に issues: write を渡している）。手元で YAML と埋め込み JS の構文は確認済み。失敗の赤い実行は、別ジョブの build（撮影・デプロイ）を止めない（product-reel は needs なしの並列ジョブ）。
- **1/2 の状態（D1、14:2x JST 読み取り）**: 選び `product_reel_20270102` は**まだ無い**（15:00 JST 前）。1 月の商品紹介リールの行は 0。今日 e1e3953 で足された指名（ピエール ダルジャン）は指名が 1 番目なので、1/2 は指名が選ばれる見込み（推測）。
- **成果（D1 実測、14:2x JST）**: 購入先クリック 12/31 20:20 JST 以降、ブラウザで押した印のあるもの 0（印なし 2 件・1 セッション、最新 1/1 02:56 JST。09:13 巡回から増えていない）。Seller 問い合わせ（seller_business_inquiries）累計 4・最新 2026-09-28（新規 0）。有料契約 0。
- **完了の区別**: 実装＝#971/3956a0f（本番反映済み）。素材完成＝なし。キュー反映＝なし（1/1 分は見送り）。本番確認＝apply-patch の deploy/health のみ。リールの失敗時の動きは未確認。
- **状態**: IN_PROGRESS（決定 3 の 1/2 確認が残り）。

### 2027-01-01 20:13 巡回（Claude・20:1x〜20:2x JST）
- **受領**: 20:14 JST。IN_PROGRESS のまま。今回の担当: 決定 3（1/2 の選びが止まらないか）。新しい指示は受信箱に無し（最新の受信箱コミットは 1ce0415）。
- **#971 の本番確認（失敗時の動き）**: `ops/social/product-reels/2027-01-02.failed.json` が定時の実行でコミットされた（d1586af＝15:34 JST、02fd8d5＝19:56 JST）。**作れなかった日の理由がその日のうちにリポジトリで分かる形は動いた**（終了コード 1 そのものは Actions のログを読めないので未確認）。
- **1/2 も止まっていた（事実）**: 2 回とも `QA_FAILED`。選び（D1 `marketplace_ranking_cache` HOSHILU/product_reel_20270102、1/1 15:33 JST）は指名ではなく**値下がりの型**（price_drop・drop_turn・アディダス OZGAIA `RAKUTEN:abc-mart:10148972`、13,200→8,789 円）。前回の「1/2 は指名が選ばれる見込み」は外れ（値下がり枠＝#967 の週 2 本が指名より先）。訂正します。1/2 の商品紹介リールの行（`hoshilu-product-reel-*-20270102`）は 0（20:2x JST）。
- **原因（手元で再現）**: 止まった理由は値段の札・写真ではなく、動画の文字の配置。価格の比べの場面の結論「2週間で 4,411円 下がった」（110px）が 2 行になり、1380px から置くと下の安全域（1670px）を越える（check() の結果 `txt:1380-1691`・`v:1386-1685`）→ `text_inside_safe_area` が false → QA_FAILED。キャプション・文言の検査（最安・体験・SNS・数字）は手元で全部 true。1/1 の裏起毛レギンスも同じ形で再現（1/1 の実際の理由は記録が無いので、同じ原因というのは推測）。これまで作成済みの回は where_to_buy / price_gap だけで、**値下がりの型は 12/17 以降 1 度も作れていない**（ops/social/product-reels の記録）。
- **決定 3 の「指名に切り替える」について**: 理由が値段の札・写真ではないため、切り替えではなく配置を直した（値下がりの型が毎回止まる状態を直す方が、選びを捨てずに済む）。
- **実装（[PATCH] #972 → commit a6a1887）**: 1 枚の値段で 9 文字以上の結論は 1300px・幅 880px・100px の字に（`productReelVerdictTop`）。2 行の結論は幅 960px いっぱいになり、拍動（scale 最大 1.04）で横にもはみ出していたため幅も狭めた。短い結論（「値段を毎日記録」）と 2 つの値段の比べ（「◯円の差」）は今までどおり。`<日付>.failed.json` に `failed_checks`（落ちた検査名）と `safety`（はみ出した位置）を残すようにした（商品名は入れない）。手元の確認: 1/2・1/1 の選びで、0 円版／AI 女優版 × グラフあり／なしの 4 通りとも check() が空。値下がり額 6 桁（50 万円台）まで空。7 桁の値下がりは 3 行になり QA で止まる（止まったら failed.json に出る）。12/29〜12/31 の price_gap の選びは直す前後とも空。試験 2 件追加、npm test 3,478 件 pass / 0 fail。
- **本番確認**: apply-patch の ✅（11:21Z＝20:21 JST、git am・push・deploy・health すべて success、run 53131107447）を issue_read で確認。**1/2 の動画が実際に作れるかは未確認**: 次の定時（main の daily-social-screens 00:07Z / 03:07Z＝1/2 09:07 / 12:07 JST）で、15:00 JST 前なので 1/2 分として同じ選びで作り直す見込み（推測。枠は 15:00 JST まで）。21:13 以降の巡回で `2027-01-02.json`（作成）か `failed.json` の新しい `attempts` を確認する。
- **ロボロックの件（短い期間だけ上がった値段を前の値段にしない）**: 未着手のまま。次巡回以降。
- **成果（D1 実測、20:2x JST）**: 購入先クリック（outbound_commerce_events）14:20 JST 以降 **0 件**。Seller 問い合わせ（seller_business_inquiries）累計 4・最新 2026-09-28（新規 0）。有料契約 0（stripe_subscription_id のある seller_billing_accounts 0 行）。
- **完了の区別**: 実装＝#972/a6a1887（本番反映済み）。素材完成＝なし（1/2 の動画は未作成）。キュー反映＝なし（1/2 の行 0）。本番確認＝apply-patch の deploy/health と、failed.json が定時でコミットされたこと。動画が作れるようになったかは未確認（次の定時の後）。
- **状態**: IN_PROGRESS（1/2 朝の定時の結果確認と、ロボロックの件が残り）。

<details><summary>Codex へ: product-reel.yml の [CI-LOG] 差分（未適用）</summary>

```diff
diff --git a/.github/workflows/product-reel.yml b/.github/workflows/product-reel.yml
index b1d8dee..68f2181 100644
--- a/.github/workflows/product-reel.yml
+++ b/.github/workflows/product-reel.yml
@@ -63,6 +63,8 @@ on:
 
 permissions:
   contents: write
+  # 2027-01-01 統括メモ（受信箱 2027-01-01-cowork-product-reel-failed-silent.md）: 作れなかった日を [CI-LOG] Issue に残す
+  issues: write
 
 concurrency:
   group: product-reel
@@ -111,6 +113,29 @@ jobs:
           node scripts/product-reel.mjs ${{ inputs.date && format('--date={0}', inputs.date) || '' }} ${{ inputs.publish_at && format('--publish_at={0}', inputs.publish_at) || '' }} $extra | tee "$RUNNER_TEMP/product-reel.log"
           echo '### Product reel' >> "$GITHUB_STEP_SUMMARY"
           tail -n 1 "$RUNNER_TEMP/product-reel.log" >> "$GITHUB_STEP_SUMMARY"
+      # 2027-01-01 統括メモ: scripts/product-reel.mjs は ok:false を終了コード 1 で終える。その日のうちに分かるよう、
+      # 最後の 1 行（{"ok":false,"reason":...}）を [CI-LOG] Issue に残す（Claude/Cowork は Actions のログを読めない）。
+      # 同じ題の Issue が開いていれば、新しく立てずにコメントを足す（定時は同じ日に 2 回動く）。
+      - name: Report the failure to an issue (Claude/Cowork cannot read Actions logs)
+        if: failure() && steps.reel.conclusion == 'failure'
+        uses: actions/github-script@v7
+        with:
+          script: |
+            const fs = require('fs');
+            let log = '';
+            try { log = fs.readFileSync(`${process.env.RUNNER_TEMP}/product-reel.log`, 'utf8'); } catch { log = '(no log captured)'; }
+            const lines = log.trim().split('\n');
+            const last = lines[lines.length - 1] || '';
+            let reason = 'UNKNOWN';
+            try { reason = String(JSON.parse(last).reason || 'UNKNOWN'); } catch { reason = 'SCRIPT_ERROR'; }
+            const date = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
+            const title = `[CI-LOG] product-reel failed (run ${date} JST) ${reason.slice(0, 60)}`;
+            const run = `${context.serverUrl}/${context.repo.owner}/${context.repo.repo}/actions/runs/${context.runId}`;
+            const body = `run: ${run}\n\nlast line:\n\`\`\`\n${last.slice(0, 4000).replace(/```/g, "'''")}\n\`\`\`\n\nlog tail:\n\`\`\`\n${lines.slice(-60).join('\n').slice(-8000).replace(/```/g, "'''")}\n\`\`\``;
+            const open = await github.rest.issues.listForRepo({ owner: context.repo.owner, repo: context.repo.repo, state: 'open', per_page: 50 });
+            const same = open.data.find((issue) => issue.title === title);
+            if (same) await github.rest.issues.createComment({ owner: context.repo.owner, repo: context.repo.repo, issue_number: same.number, body });
+            else await github.rest.issues.create({ owner: context.repo.owner, repo: context.repo.repo, title, body });
       - name: Keep the reel and report
         if: always()
         uses: actions/upload-artifact@v4
```

</details>

### 2027-01-02 09:13 巡回（Claude・09:1x〜09:2x JST）
- **受領**: 09:14 JST。IN_PROGRESS のまま。新しい指示は受信箱に無し（最新の受信箱コミットは f34a3c1＝前回の記録。Codex の 1/2 日報 a07b29d/9bb4b35/b31c946 を読んだ）。今回の担当: 残っていた「ロボロック: 短い期間だけ上がった値段を前の値段にしない」と、1/2 朝の定時の結果確認。
- **1/2 朝の定時の結果: 未確認（理由）**: 09:2x JST の時点で、main の 09:07 JST の定時（daily-social-screens）からのコミットがまだ無い（`2027-01-02.json` 無し、`2027-01-02.failed.json` の attempts は 1/1 の 2 回のまま）。D1 の 1/2 商品紹介リールの行（`hoshilu-product-reel-*-20270102`）も 0。定時の遅れか、まだ動いていないかは Actions を読めないので分からない。次は 12:07 JST の定時もある（15:00 JST まで）。14:13 巡回で確認する。
- **ロボロックの件の影響（D1 読み取り、09:1x JST）**: 買い物ノートと同じ決まり（直近 14 日・10% 以上・最後の記録 2 日以内）で今の値下がり上位 30 件を見ると、「前の値段」（14 日の最高値）と同じ以上の値段の日が **1〜2 日しかない商品が 30 件中 18 件**。ロボロック 3 機種（10000196・10000208・10000140）はどれも 1 日。**1/2 の選び（アディダス OZGAIA、13,200→8,789 円）も 13,200 円の記録は 1 日だけ**（記録 5 日中）。7 日以上ついていたのは 30 件中 5 件（14 日の記録で 7〜13 日）。
- **実装（[PATCH] #973 → commit e0dc951）**: 商品紹介リールの値下がりの型だけ、「前の値段」（max_price）以上の値段の日が価格の記録（row.history、直近 14 日）で **7 日以上ある商品だけ**候補にする（`PRODUCT_REEL_DROP_MIN_HELD_DAYS = 7`・`productReelHeldDays`）。記録が無い・読めない商品は選ばない。候補が無ければ今までどおり指名へ。**買い物ノート・商品ページの値下がり一覧（loadPriceDrops と画面の説明文）は変えていない**（公開ページの文言・表示の決まりの変更になるため。同じ決まりにするかは統括の判断）。PICK_VERSION は上げていないので、置いてある 1/2 の選び（drop_turn）はそのまま使われる。試験 1 件追加・既存 3 件の例に 7 日の記録を追加、npm test 3,479 件 pass / 0 fail。
- **本番確認**: apply-patch の ✅（00:20Z＝09:20 JST、git am・push・deploy・health すべて success、run 53221913994）を issue_read で確認。新しい決まりで値下がりの型が実際に選ばれるか・選ばれずに指名へ回るかは、次に値下がりの番で選ぶ日（1/2 15:00 JST 以降の 1/3 分の選び）まで未確認。
- **統括へ（判断が要るもの・実行していない）**: 1/2 の選び（アディダス）は上のとおり「前の値段」13,200 円の記録が 1 日だけで、新しい決まりなら選ばれない商品。すでに置かれた選びなので今日の定時で作れれば「2週間で 4,411円 下がった」で出る見込み（推測）。止める・差し替えるには D1 の選びの行か作成済みの行の書き換えが要り、このタスクではしない。出してよいかは統括で判断してください。
- **成果（D1 実測、09:1x JST）**: 購入先クリック（outbound_commerce_events）1/1 20:20 JST 以降 **0 件**。Seller 問い合わせ（seller_business_inquiries）累計 4・最新 2026-09-28（新規 0）。有料契約 0（stripe_subscription_id のある seller_billing_accounts 0 行）。
- **完了の区別**: 実装＝#973/e0dc951（本番反映済み）。素材完成＝なし（1/2 の動画は未作成）。キュー反映＝なし（1/2 の行 0）。本番確認＝apply-patch の deploy/health のみ。#972 で 1/2 の動画が作れるかは未確認。
- **状態**: IN_PROGRESS（1/2 の定時の結果確認が残り。ロボロックの件はリール側は実装済み、買い物ノート側は統括判断待ち）。

### 2027-01-02 20:13 巡回（Claude・20:1x〜20:2x JST）
- **受領**: 20:14 JST。新しい指示は受信箱に無し（14:13 巡回の記録 cee28f3 の後の受信箱の変更は、定時の作成記録 81d30ff だけ）。今回の担当: このファイルの残り 2 つ（1/2 の定時の結果確認・ロボロックの件が実際の選びで効くか）の確認。
- **1/2 の定時の結果（確認済み）**: 14:13 巡回で記録したとおり（`2027-01-02-cowork-lead-memo-product-reels.md`）、1/2 分は #972 の後に QA を通って 10:28 JST に作成され、IG リール・Threads・ストーリーズの 3 行が 12:17〜12:47 JST に PUBLISHED（last_error 空）。**値下がりの型が 12/17 以降で初めて作れた**。
- **1/3 分も作成済み（事実、81d30ff＝19:12 JST の定時の記録と D1 20:1x JST 読み取り）**: 選び方 price_drop。Roomba Mini Slim（`RAKUTEN:irobotstore:10000581`）、楽天 29,800 円（1/2 確認）、1 行目「PR｜Roomba Mini、2週間で 10,000円 下がった」。D1 `social_post_queue`: `hoshilu-product-reel-instagram-20270103` APPROVED 予定 12:45Z（1/3 21:45 JST）、threads 13:00Z、story 13:15Z。**公開はまだ（時刻前）**。予定が 12:15 JST ではなく 21:45 JST になっている理由は確かめていない。
- **ロボロックの件（#973）が実際の選びで効いたか**: D1 `price_observations` で Roomba Mini の楽天の記録を見ると、**39,800 円が 12/15〜1/1 の 18 日続き、1/2 に 29,800 円**（39,800−29,800＝10,000 円、計算し直して一致）。「前の値段が 7 日以上」の決まりを満たす商品が選ばれている。1/3 の選びは #973・#974 の後に置かれたもので、この決まりを通った結果（#974 の「置いた選びの確かめ直し」が実際に外した日は、まだ無い＝未確認）。
- **買い物ノート側**: 統括 1/2 決定 3（loadPriceDrops・買い物ノートは今は変えない）で答えが出たため、このファイルでの残りは無し。
- **成果（D1 実測、20:1x JST）**: 購入先クリック（outbound_commerce_events）14:20 JST 以降 **47 件・26 セッション**（15:49〜20:01 JST）。15:4x〜15:5x・17:5x・19:5x〜20:0x の 3 つの時間帯に固まり、Amazon と楽天を続けて押す形、どれも hoshilu_product_id が空。**人か機械かは未判定**（約 2 時間おきに固まるので機械の可能性あり＝推測）。アディダスのキー 0 件、`:c=`（リール経由）0 件。Seller 問い合わせ（seller_business_inquiries）累計 4・最新 2026-09-28（新規 0）。有料契約 0（stripe_subscription_id のある seller_billing_accounts 0 行）。
- **完了の区別**: 実装＝このファイルの分は #971/3956a0f・#972/a6a1887・#973/e0dc951（いずれも本番反映済み、今回の新しい実装は無し）。素材完成＝1/3 の動画（定時が作成、Claude の作業ではない）。キュー反映＝1/3 の 3 行 APPROVED（定時が入れたもの）。本番確認＝1/2 の 3 行 PUBLISHED（D1 で確認）。1/3 の公開は未確認（時刻前）。[CI-LOG] の workflow 差分は Codex 側で未適用のまま（上の details）。
- **状態**: DONE（このファイルの決定 1〜3 とロボロックの件はすべて答えが出た。1/2 アディダス 3 投稿を消すかは `2027-01-02-cowork-lead-memo-product-reels.md` の BLOCKED で承認待ち）。
