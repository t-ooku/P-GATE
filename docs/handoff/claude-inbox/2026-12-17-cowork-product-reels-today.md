---
status: OPEN（至急・今日中）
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
