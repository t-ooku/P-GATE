# Cowork 売上 週次記録（追記）— 2026-12-21 週

`docs/handoff/2026-10-20-cowork-revenue-weekly.md` の続き（元のファイルが大きいため、12/14・12/21 と同じく別ファイル）。Claude Code の点検で元のファイルの末尾へ移してよい。店名・件名・日時だけを書き、メールアドレス・個人名は書かない。

## 2026-12-21 週

> 実行: 2026-12-28（月）08:49〜09:10 JST（Cowork 月曜の定期タスク・無人）。対象は **12/21（月）00:00〜12/27（日）24:00 JST**。D1 は読み取りのみ・QA（traffic_class='QA'）除外。Gmail は 2 アカウント（案内用の専用アカウント＝送信用／旧アカウント＝照合・返信・不達の確認だけ）。

### 1. 訪問・検索・送客（growth_events）

| 項目 | 12/21 週 | 前週（12/14 週） |
|---|---|---|
| 訪問（landing_view のセッション） | 36 | 45 |
| 訪問の visitor | 23 | 29 |
| 検索開始（search_started のセッション） | 8（visitor 8） | 13（visitor 6） |
| 検索成功（search_completed のセッション） | 8（visitor 8） | 13（visitor 6） |
| モール送客（marketplace_click） | 4 回（すべて楽天。visitor 5未満） | 1 回 |
| `marketplace_shown` | 104 件・8 セッション | 234 件・13 セッション |
| `/for-sellers` 閲覧（seller_landing_view） | 0 | 2 |
| メールの計測つきリンク（campaign=sample30）の閲覧 | 今週 0（累計は 12/12 送信分の 1 セッションだけ） | 0 |

- 訪問は 2 週続けて減った（88→45→36 セッション）。検索した人は 6→8 とほぼ横ばい、送客は 1→4 回。前週の急減（検索 visitor 32→6）は戻っていない。
- **セラー案内メールは 12/21 週に約 170 通送ったが、計測つきリンクの閲覧も `/for-sellers` 閲覧も 0**。リンクが踏まれていないのか、計測（seller_landing_view に utm が残る経路）が動いていないのかは Cowork から区別できない。→ Claude Code に、`/for-sellers?utm_source=seller_mail...` を開いたときに seller_landing_view が記録されるか確認してほしい（12/9 から未確認のまま）。

流入元（landing_view のセッション／visitor。今週は 4 種類だけ）

| 流入元 | 着地 | visitor |
|---|---|---|
| 不明（参照元なし） | 22 | 9 |
| threads（social） | 12 | 12 |
| chatgpt.com | 1 | 5未満 |
| facebook（social） | 1 | 5未満 |

### 2. アフィリエイト 3 社（12/21〜12/27）
- 未計測（スクショ未着）。Gmail にもレポートメールは無い（Amazon アソシエイトのアンケート案内だけ）。大隆さんのスクショが届いたらこの節に追記する。

### 3. Seller

| 項目 | 12/21 週 | メモ |
|---|---|---|
| 送信数 | 170（専用アカウント） | 12/21 の 15（新規）＋12/22 20＋12/23 21＋12/24 40＋12/25 25＋12/26 22＋12/27 27（12/22 以降はほぼ再送）。デイリー記録から計算 |
| 返信数 | 1 | 信州うらさとハーブ園（12/9 送信・旧アカウント）が 12/21 に辞退（「ご遠慮」）→ 送らない店。URL 3 つの返信 0・苦情 0 |
| 不達（確定） | 今週送った分は 0 | 前週送信分の確定: 奄美ビール（12/18・旧）、KSK工房（12/20・専用、受信箱が満杯で 12/23 に確定）。どちらも送らない店 |
| 相談数（seller_business_inquiries、QA 以外） | 0 | 全体 4 行のまま |
| 見本掲載の開始 | 0 | seller_listing_pilots は全体 1 行のまま。claude-inbox への依頼なし |
| 契約 | 0 | |
| seller_outreach_suppressions | 5 件（変化なし） | |
| seller_outreach_contacts | 12/20 以降の新しい行 0 | Gmail 送信は D1 に書かない運用 |

**ほかに届いた通知（Cowork では対応しない・参考）**
- GitHub「HOSHILU production monitor」（main dfd2f80）の失敗が 12/27 23:41 UTC も続いている。
- 「【HOSHILU・要確認】AI販促 週次ジョブが3回失敗しました」（12/27 21:32 UTC、seller_key は qa-shop-1、2026-W53、SELLER_PROMO_FAILED）。QA の店なので実害は小さいと思われるが、Claude Code で原因を見てほしい。
- Amazon Solution Provider の SP-API 通知（期限 12/26）は期限を過ぎた。必要かどうかの判断は大隆さん。
- Threads API: 2027-03-22 以降、18 歳以上の公開プロフィールだけが使えるという開発者向けの通知（12/22）。

### 4. Search Console
- 未計測（Cowork のクラウド環境に Search Console の接続が無い）。

### 5. Instagram・Threads（social_post_queue の PUBLISHED／FAILED、12/21〜12/27。反応は social_post_performance の最大値）
- Instagram 公開 32 本: `hoshilu-product-reel` 14（**最大リーチ 105**、前週の 88 を超えてこれまでの最大）、`hoshilu-daily-story` 7（反応の記録なし）、`amazon_picks_instagram` 4（最大 5）、`hoshilu-carousel-v3` 4（最大 11）、`hoshilu-price-drops-daily` 2（最大 6）、`hoshilu-media-notes` 1（9）。
- Threads 公開 23 本・失敗 3: `hoshilu-product-reel` 7（最大 22）、`hoshilu-buy-first-v1` 6（最大 8）・失敗 1、`amazon_picks_threads` 5（最大 7）・失敗 2、`hoshilu-threads-seller-v1` 4（最大 13）、`hoshilu-media-notes` 1（4）。
- 保存は全部 0。リンクのタップは記録なし（空）。threads からの着地は 12 セッション（前週 8）。

### 6. LINE の値下がり見張り（growth_events）
- `line_watch_clicked` 194 件・11 セッション（visitor は空。前週 1,021 件・18 セッション）。`line_watch_started`・`line_watch_notified`・`line_watch_returned` は 0。人数は出せない（件数だけ）。1 セッションあたり約 18 件で、前週と同じく自動の操作か計測の重複の疑いが残る。

### 7. 今週（12/28 週）やること
1. **新規の店を毎週 15 通、出典 URL つきで続ける**（今日の 15 店は出典 URL を下に記録した。毎日のタスクは再送の 11/15 以降を続ける）。
2. **メールのリンクの計測を確かめる**: 約 170 通送って閲覧 0。Claude Code に seller_landing_view の記録経路を確認してもらう。
3. **報酬額の 2 回目の記録**: 大隆さんのスクショで、楽天・Amazon の 12/14 週・12/21 週を記録する（バリューコマースも、あれば）。

### 送信の記録（12/28）
- **新規 15 通（上限 15）、専用アカウントから 09:00〜09:06 JST、1 通ずつ 約 25 秒間隔**。各送信の直前に JST 時刻を確認（`TZ=Asia/Tokyo date`）。最初の 1 通の後、送信済みの表示名が「HOSHILU運営事務局」であることを確認。送信エラー 0。下書きは作らず send_message で直接送信（本文は htmlBody）。送信直後（09:07）の不達 0。
- 前週の不達（今週送った約 170 通のうち確定 0）・苦情 0 → 5% 未満なので送った。フォロー（手順 4）・再送はしない（12/20 の決定）。
- 本文は毎日のセラー案内と同じ型（一字一句同じ。店名・出典・探され方の 1 文・日付だけ変える）。先頭に実画面の画像（make-real-pr-image.sh、1200×630、sha256 dc0e11cd…）、最後の行は計測つきリンク（utm_content=20261228）。
- 件名は前日の記録の「次回は①」から順送り（①②③…）。15 通目は③。**次回は①から**。
- 候補: 調査エージェント 2 体が約 30 店を出典ページで確認 → 旧・専用の両アカウントの `in:anywhere to:`（アドレス・ドメイン）で照合し、既送 4 店（オリジナルインテリア照明 HOM・サボンデシエスタ・ほっと家具工房・シライデザイン。いずれも 11 月に旧アカウントから送信済み）と、12/24 に再送済みの手袋工房ミズカミを外した。D1 seller_outreach_contacts（アドレスの一部一致）0・suppressions（sha256）0。RIZAP 関連 0。送る 15 店は、出典ページを自分でも WebFetch で開いて、アドレスと「営業メールお断り」の無いことを確かめた（一部は保存コピー、取得日 10〜12 月）。
- 送った 15 店（時刻・商品・件名・出典 URL）:
  - 09:00 常磐商店（わかさぎ等の佃煮・①）https://store.shopping.yahoo.co.jp/tokiwashouten/info.html
  - 09:00 大薗漬物店（鹿児島の漬物・②）https://store.shopping.yahoo.co.jp/oozonotsukemono/info.html
  - 09:01 いちにんべん大畑食品（焼津の佃煮・③）https://store.shopping.yahoo.co.jp/ichininben/info.html
  - 09:01 ふる川製菓（笠間の菓子・①）https://store.shopping.yahoo.co.jp/furukawaseika/info.html
  - 09:02 伊勢丸中製茶卸売Yahoo!店（伊勢茶・②）https://store.shopping.yahoo.co.jp/isechaco/info.html
  - 09:02 ごとう製茶ヤフー店（無農薬茶・③）https://store.shopping.yahoo.co.jp/gotou-seicha/info.html
  - 09:03 箱根 湯もち本舗ちもと（和菓子・①）https://store.shopping.yahoo.co.jp/yumochi/info.html
  - 09:03 八女茶の製造直売お茶の浅野園（八女茶・②）https://store.shopping.yahoo.co.jp/asanoen-yametea/info.html
  - 09:03 家と真鍮 FUTAGAMI（真鍮の道具・③）https://www.futagami-onlineshop.jp/view/contract
  - 09:04 フラージュ（紙の花のアクセサリー・①）https://www.flowje.com/info
  - 09:04 Tambedy Dog Wear（犬服・②）https://www.tambedy.com/policies/legal-notice
  - 09:05 手作り家具工房 JIN（和家具・③）https://www.kagukoubou-jin.com/info.html
  - 09:05 しっぽの森（犬の無添加おやつ・①）https://sipponomori.com/?mode=sk
  - 09:06 思い出陶器工房 ときさん（写真入り陶器・②）https://tokisun.com/free/tokutei
  - 09:06 Lanterna（アクセサリー・③）https://www.studio-lanterna.com/?mode=sk
  - 出典: Yahoo!ショッピングのストア情報 8 店、お店の特定商取引法に基づく表記 7 店。
  - 弱い根拠・注意: ちもと（プロバイダのアドレス）、伊勢丸中製茶（業務用・卸が中心）、浅野園（製造は店名の「製造直売」だけ）、ときさん（作陶ではなく加工）、Lanterna（自社製の根拠は「メイド イン 東京」の表現だけ）、FUTAGAMI（やや知られたブランド）。
- 次回の候補（出典ページで確認済み・照合は未）: 香稜苑（ハブ茶。フリーメール）https://store.shopping.yahoo.co.jp/kouryouen/info.html ／みずたま農園・もぐはぐ農園（和紅茶。フリーメール）https://store.shopping.yahoo.co.jp/moguhagu/info.html ／松本漬物（フリーメール）https://store.shopping.yahoo.co.jp/matsumoto-shop/info.html ／石黒種麹店 https://store.shopping.yahoo.co.jp/e-miso/info.html ／羽渕製茶 https://store.shopping.yahoo.co.jp/hseicha/info.html ／鈴木こうじ店 https://www.rakuten.co.jp/suzukikoujiya/info.html ／工房一粒 https://koboichiryu.com/ （特商法ページ）／delight labo https://www.delightlabo.jp/?mode=sk ／candy☆dog（フリーメール）https://candy-dog.shop-pro.jp/?mode=sk 。
- 累計（目安）: 旧アカウント 691 通＋専用アカウント 195 通（12/27 までの 180＋12/28 の 15）＝ **886 通**。
- 返信の確認（12/21〜12/28 09:07）: 店からの返信 1（ハーブ園の辞退。返信の下書きは作らない）・「不要」0・URL 3 つ 0。claude-inbox への見本掲載の依頼は無し。
