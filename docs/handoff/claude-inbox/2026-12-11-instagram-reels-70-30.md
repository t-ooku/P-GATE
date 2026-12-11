---
status: IN_PROGRESS
owner: Claude Code（実装）
created: 2026-12-11 JST
approved: 大隆さん 12/11「SNSでたいせつなのは、リール投稿…リール投稿が7割、フィード投稿が3割。＋ストーリーズ」。選択: 無料の自動動画を中心に／投稿数は今のまま置き換え／ストーリーズ 1 日 1 本
---

# Instagram をリール 7 割・フィード 3 割＋ストーリーズ 1 日 1 本に

## 仕組み
- **カルーセル → リール**: Instagram のカルーセル行は、同じ画像の組から作った縦動画（1080×1920・9〜15 秒・既存の音源・ffmpeg で費用 0）が R2（`hoshilu-social-media` の `reels/`）にあれば、投稿の時にリール（REELS・フィードにも表示）で出す。動画が無ければ今までどおりカルーセル（止めない）。出した行は `content_format='REEL'` に記録。
  - 動画づくり: `build-social-carousels.yml`（毎日 15:07・18:07 JST の画像づくり・撮影）の後に `scripts/build-slide-reels.mjs --upload`。画像が前回と同じ組は作り直さない（`ops/social/slide-reels.json`）。
  - 対象: carousel の全セット（セラー向けの旧画像を除く）と、撮影の今日・明日の組（drops・notes・buzz）。
  - **Amazon 紹介（amazon_picks_instagram）は変えない**（別の仕組みで日曜だけリール）。これがフィード 3 本の枠。
- **火・金 20:15 の予備（代替）**: AI 女優のリールが 19:30 までに無い日に入る代替カルーセルも、上の仕組みでリールになる（＝火・金の 20:15 は必ずリールが出る）。
- **ストーリーズ**: 毎日 19:00 JST に 1 本（`hoshilu-daily-story`）。その日の値下がりの動画 → 1 枚目の画像 → 買い物ノートの値下がり画像 の順で使える物。12/12 から。
- 止める設定: `INSTAGRAM_SLIDE_REELS_ENABLED=false`（リール化）、`INSTAGRAM_DAILY_STORY_ENABLED=false`（ストーリーズ）。

## 週の内訳（目安・週 10 本前後）
- リール 7: 月（楽しい・役に立つ）、火 20:15（AI 女優 or 代替）、水（値下がり）、木（買い物ノート）、金 20:15（AI 女優 or 代替）、土（サービス直結）、日（Amazon 紹介のリール）
- フィード 3: Amazon 紹介（月・水・木）
- ＋ストーリーズ 毎日 1

## Cowork へ
- 12/11（金）20:15 の確認: AI 女優のリールが無ければ 19:30 に代替が入り、20:15 にリール（自動動画）で出る見込み。出なかった時は `social_post_queue` の 12/11 11:15Z の行の `content_format`・`last_error` を見てください。
- 判定（2 週間後）: Instagram の表示（views）・リーチがリール化の前の週と比べて増えたか。数字は Claude Code の週次 PDCA（月曜）でも出します。
