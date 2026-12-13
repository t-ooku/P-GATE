import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  buildApprovalSql, buildAssCutA, buildLink, buildAssCutB, buildJobId, buildJobSql, buildPostId, buildRejectSql,
  classifyRunwaySlotCompetition, evaluateFaces, evaluateGeneratedText, evaluateTranscript, GENERATED_TEXT_MAX_CHARS_TOTAL,
  nextPublishSlot, parseVolume, pendingReviewJobsForSlot, runwayGenerationPaused, REQUIRED_QA_CHECKS, similarity, slotFromApprovedJobId
} from '../scripts/auto-runway-reel-lib.mjs';

const themes = JSON.parse(readFileSync(new URL('../ops/runway/auto/themes.json', import.meta.url), 'utf8'));

// 2026-09-17 大隆さん決定: リールは火・金の週2回。火=ユーザー向け、金=セラー向け（内容を半々に）。
test('2026-09-17 大隆さん決定: 火・金の型が揃い、セリフに固有名詞・数字がなく、キャプションにAI開示がある', () => {
  assert.deepEqual(Object.keys(themes.slots), ['tue', 'fri']);
  assert.ok(themes.slots.tue.every((key) => themes.themes[key].audience === 'user'));
  assert.ok(themes.slots.fri.every((key) => themes.themes[key].audience === 'seller'));
  assert.ok(themes.slots.fri.every((key) => themes.themes[key].link_path === '/for-sellers'));
  for (const key of Object.values(themes.slots).flat()) {
    const theme = themes.themes[key];
    assert.ok(theme, `theme ${key}`);
    assert.doesNotMatch(theme.spoken_line, /HOSHILU|ホシル|ホスル|Amazon|楽天|\d|円|%/u, `${key} spoken_line`);
    assert.ok(theme.spoken_line.length <= 45, `${key} spoken_line length ${theme.spoken_line.length}`);
    assert.match(theme.caption, /AI生成/u);
    assert.doesNotMatch(theme.caption, /\d+%|\d+円|最安|必ず/u, `${key} caption must not claim numbers`);
    assert.ok(theme.subtitles.length >= 2 && theme.subtitles.every((s) => s.end <= themes.duration_seconds));
    assert.ok(theme.scenes.length >= 2, '再生成用に別シーンが必要');
  }
  assert.match(themes.character_image_url, /^https:\/\/hoshilu\.app\/social\/runway\//u);
  assert.match(themes.product_image_url, /^https:\/\/hoshilu\.app\/social\/runway\//u);
});

test('次の投稿枠は火・金 20:15 JST。直近すぎる枠は飛ばし、型は週ごとに順送り', () => {
  const sunday = new Date('2026-09-20T01:00:00Z'); // JST 日曜 10:00
  const slot = nextPublishSlot(sunday, themes);
  assert.equal(slot.slot, 'tue');
  assert.equal(slot.theme_key, 'stop_chasing_sales'); // 9/14 週=0 → 9/21 週=1
  assert.equal(slot.publish_at.toISOString(), '2026-09-22T11:15:00.000Z');
  assert.equal(slot.date_key, '20260922');
  const tuesdayLate = new Date('2026-09-22T10:30:00Z'); // JST 火曜 19:30（90分未満）
  const friday = nextPublishSlot(tuesdayLate, themes);
  assert.equal(friday.slot, 'fri');
  assert.equal(friday.theme_key, 'seller_shop_entrance');
  assert.equal(nextPublishSlot(sunday, themes, { slotOverride: 'fri' }).date_key, '20260925');
  assert.equal(nextPublishSlot(new Date('2026-09-27T01:00:00Z'), themes).theme_key, 'price_drop_notice');
  assert.equal(nextPublishSlot(new Date('2026-09-27T01:00:00Z'), themes, { slotOverride: 'fri' }).theme_key, 'seller_demand_visible');
  // セラー向けの型のリンクは /for-sellers
  assert.match(buildLink(themes.themes.seller_demand_visible, '20260925'), /^https:\/\/hoshilu\.app\/for-sellers\?utm_source=instagram/u);
  assert.match(buildLink(themes.themes.want_at_price, '20260922'), /^https:\/\/hoshilu\.app\/\?utm_source=instagram/u);
});

test('job_id / post_id / SQL は既存の ops/runway/reel_job_*.sql と同じ列構成で、再投入しても重複しない', () => {
  const jobId = buildJobId('want_at_price', '20260907');
  assert.equal(jobId, 'runway-auto-want-at-price-20260907');
  assert.equal(buildJobId('want_at_price', '20260907', 2), 'runway-auto-want-at-price-20260907-r2');
  assert.equal(buildPostId(jobId), 'hoshilu-runway-auto-want-at-price-20260907');
  const sql = buildJobSql({ themes, theme: themes.themes.want_at_price, jobId, dateKey: '20260907', now: new Date('2026-09-06T01:00:00Z'), publishAt: new Date('2026-09-07T11:15:00Z') });
  const statements = sql.split('\n');
  assert.equal(statements.length, 3);
  for (const statement of statements) assert.match(statement, /^INSERT OR IGNORE INTO runway_[a-z_]+ \(/u);
  assert.match(statements[0], /'APPROVED','product_ugc','2026-06'/u);
  assert.match(statements[0], /,8,'720:1280',1,/u);
  assert.match(statements[0], /,336,1,1,1,'PENDING',/u, '8秒 720:1280 = 336クレジット');
  assert.match(statements[0], /utm_content=runway_auto_want_at_price_20260907/u);
  assert.match(statements[0], /画面内の文字・UI・字幕・テロップは一切生成しない/u);
  // 2回目は別シーン
  const retry = buildJobSql({ themes, theme: themes.themes.want_at_price, jobId: `${jobId}-r2`, dateKey: '20260907', attempt: 2, now: new Date(), publishAt: new Date() });
  assert.match(retry, /キッチン/u);
  assert.doesNotMatch(statements[0], /キッチン/u);
});

test('字幕(.ass)は ブランド帯・AI表記・固定セリフ、カットBは実画面表記・CTA・URL', () => {
  const a = buildAssCutA(themes.themes.want_at_price, 8);
  assert.match(a, /Brand,,0,0,0,,HOSHILU {2}\| {2}hoshilu\.app/u);
  assert.match(a, /Disclosure,,0,0,0,,AI生成・AI加工映像/u);
  assert.match(a, /0:00:00\.00,0:00:02\.90,Subtitle,,0,0,0,,(?:\{[^}]*\})?これ、もう少し安かったら.N買うのに。/u);
  assert.match(a, /PlayResX: 720\nPlayResY: 1280/u);
  const b = buildAssCutB(themes, 6);
  assert.match(b, /実際の画面（AI生成ではありません）/u);
  assert.match(b, /Cta,,0,0,0,,(?:\{[^}]*\})?「この価格になったら教えて」を登録。.Nあとは待つだけ。.N欲しい商品に、希望価格を入れてみて。/u);
  assert.match(b, /Url,,0,0,0,,hoshilu\.app/u);
});

test('セリフの自動QA: 表記ゆれは通し、別のセリフ・サービス名の発話は落とす', () => {
  const theme = themes.themes.want_at_price;
  assert.ok(similarity('これもう少し安かったら買うのにそんな時は欲しい値段を決めてあとは待つだけ', theme.spoken_line) > 0.95);
  assert.equal(evaluateTranscript('これ、もう少し安かったら買うのに。そんなときは、欲しいねだんを決めて、あとはまつだけ。', theme, themes).ok, true);
  assert.equal(evaluateTranscript('9月はセールが続くから先に欲しい物の名前を決めておくと迷わないよ', theme, themes).ok, false);
  const branded = evaluateTranscript('これ、もう少し安かったら買うのに。ホシルで欲しい値段を決めて、あとは待つだけ。', theme, themes);
  assert.equal(branded.ok, false);
  assert.deepEqual(branded.forbidden, ['ホシル']);
  assert.equal(evaluateTranscript('', theme, themes).ok, false);
});

test('顔の自動QA: 各フレームで顔がちょうど1つ・鮮明・セーフサーチ問題なし', () => {
  const good = { faceAnnotations: [{ detectionConfidence: 0.96, blurredLikelihood: 'VERY_UNLIKELY' }], safeSearchAnnotation: { adult: 'VERY_UNLIKELY', racy: 'UNLIKELY', violence: 'VERY_UNLIKELY' } };
  const twoFaces = { faceAnnotations: [{ detectionConfidence: 0.9 }, { detectionConfidence: 0.8 }], safeSearchAnnotation: {} };
  const noFace = { faceAnnotations: [], safeSearchAnnotation: {} };
  assert.equal(evaluateFaces([good, good, good, good, good]).ok, true);
  assert.equal(evaluateFaces([good, good, good, good, noFace]).ok, true, '5枚中4枚で合格');
  assert.equal(evaluateFaces([good, good, good, twoFaces, noFace]).ok, false);
  assert.equal(evaluateFaces([{ ...good, safeSearchAnnotation: { racy: 'LIKELY' } }, good, good, good, good]).ok, false);
  assert.equal(evaluateFaces([]).ok, false);
});

test('承認SQLは後処理済みキーへ差し替えてから APPROVED_FOR_POST/PASSED → キュー APPROVED(20:15 JST) → X 相互投稿', () => {
  const sha = 'a'.repeat(64);
  const sql = buildApprovalSql({ jobId: 'runway-auto-want-at-price-20260907', postId: 'hoshilu-runway-auto-want-at-price-20260907', storageKey: `runway/runway-auto-want-at-price-20260907/postprocessed-${sha}.mp4`, sizeBytes: 1234567, sha256: sha, publishAt: new Date('2026-09-07T11:15:00Z'), evidence: { faces: { passed: 5, total: 5 } }, now: new Date('2026-09-06T02:00:00Z') });
  const statements = sql.split('\n');
  assert.equal(statements.length, 4);
  assert.match(statements[0], /^UPDATE runway_generation_jobs SET storage_key='runway\/runway-auto-want-at-price-20260907\/postprocessed-a{64}\.mp4',storage_etag=NULL,storage_size_bytes=1234567,storage_content_type='video\/mp4',status='APPROVED_FOR_POST',qa_status='PASSED'/u);
  assert.match(statements[1], /QA_APPROVED_FOR_POST/u);
  assert.match(statements[1], /"reviewed_by_owner_in_chat":false,"automated":true/u, '人がチャットで見たと偽らない');
  assert.match(statements[2], /^UPDATE social_post_queue SET status='APPROVED',scheduled_at='2026-09-07T11:15:00\.000Z'/u);
  assert.match(statements[2], /status='REVIEW_REQUIRED' AND external_post_id='' AND platform_job_id='' AND published_at=''/u);
  assert.match(statements[3], /^INSERT INTO social_post_queue .*'hoshilu-runway-auto-want-at-price-20260907-x','X'/u);
  // 2026-10-10 X 停止中は X 行を作らない（Instagram の承認までの3文だけ）。
  const paused = buildApprovalSql({ jobId: 'runway-auto-want-at-price-20260907', postId: 'hoshilu-runway-auto-want-at-price-20260907', storageKey: `runway/runway-auto-want-at-price-20260907/postprocessed-${sha}.mp4`, sizeBytes: 1234567, sha256: sha, publishAt: new Date('2026-09-07T11:15:00Z'), evidence: {}, now: new Date('2026-09-06T02:00:00Z'), xEnabled: false }).split('\n');
  assert.equal(paused.length, 3);
  assert.ok(paused.every((statement) => !/'X'/u.test(statement)));
  assert.match(readFileSync(new URL('../scripts/auto-runway-reel.mjs', import.meta.url), 'utf8'), /xEnabled: \/"X_PUBLISHING_ENABLED"/u);
  const reject = buildRejectSql({ jobId: 'j1', postId: 'p1', reason: "face_check,speech_similarity_0.2 it's", now: new Date() });
  assert.match(reject, /status='FAILED_FINAL',qa_status='FAILED',last_error_code='AUTO_QA_FAILED'/u);
  assert.match(reject, /it''s/u, 'SQL escape');
  assert.match(reject, /UPDATE social_post_queue SET status='CANCELLED'/u);
});

test('volumedetect の平均音量を読む', () => {
  assert.equal(parseVolume('[Parsed_volumedetect_0 @ 0x1] mean_volume: -21.3 dB\nmax_volume: -3.0 dB'), -21.3);
  assert.equal(parseVolume(''), Number.NEGATIVE_INFINITY);
});

test('同じ枠のAI女優日次リール（既存素材）は Runway 新規生成に置き換える: APPROVED の行だけ CANCELLED にする', async () => {
  const { buildReplaceDailyReelSql } = await import('../scripts/auto-runway-reel-lib.mjs');
  const sql = buildReplaceDailyReelSql({ postIds: ['hoshilu-ai-actress-daily-v1-instagram-2026-09-07'], replacedBy: 'hoshilu-runway-auto-want-at-price-20260907', now: new Date('2026-09-06T03:00:00Z') });
  assert.match(sql, /^UPDATE social_post_queue SET status='CANCELLED',last_error='replaced_by:hoshilu-runway-auto-want-at-price-20260907'/u);
  assert.match(sql, /campaign_id='hoshilu-ai-actress-daily-v1' AND status='APPROVED' AND external_post_id='' AND platform_job_id=''/u);
  const runner = readFileSync(new URL('../scripts/auto-runway-reel.mjs', import.meta.url), 'utf8');
  const competition = classifyRunwaySlotCompetition([
    { post_id: 'old-daily', campaign_id: 'hoshilu-ai-actress-daily-v1', status: 'APPROVED' },
    { post_id: 'other-approved', campaign_id: 'another-campaign', status: 'APPROVED' },
    { post_id: 'already-live', campaign_id: 'another-campaign', status: 'PUBLISHED' }
  ]);
  assert.deepEqual(competition.replaceable, ['old-daily']);
  assert.deepEqual(competition.blocking.map((row) => row.post_id), ['other-approved', 'already-live']);
  assert.match(runner, /status IN \('APPROVED','PUBLISHING','PUBLISHED'\)/u);
  assert.match(runner, /if \(!qualityFailure\) \{ log\('non-quality failure; job left as-is for a re-run'/u, '生成物以外の理由では FAILED_FINAL にしない');
});

test('競合枠は Runway のジョブ投入・336 credits消費より前に固定コードで停止する', () => {
  const runner = readFileSync(new URL('../scripts/auto-runway-reel.mjs', import.meta.url), 'utf8');
  const ensureGenerated = runner.slice(runner.indexOf('async function ensureGenerated'));
  const preflight = ensureGenerated.indexOf('AUTO_REEL_COMPETING_SLOT_PRECHECK');
  const jobSql = ensureGenerated.indexOf('buildJobSql({');
  assert.ok(preflight >= 0, '競合枠の生成前チェックが必要');
  assert.ok(jobSql > preflight, '競合枠を止めてからRunwayジョブを投入する');
});

// 2026-09-08 大隆さん指摘（実際に Instagram と X へ公開してしまった）:
// 生成映像の中でスマホ画面に崩れた日本語が並んでいた。themes.json は既に
// 「画面内の文字・UI・字幕・テロップは一切生成しない」と指示していたが、
// 動画モデルは否定指示を守らない。指示ではなく機械で弾く。
test('生成映像に文字が写っていたら不合格にする（崩れた画面の公開を止める）', () => {
  // 後処理前のフレーム＝こちらの焼き込み字幕はまだ無い。文字が出たらモデルの捏造。
  const dirty = [
    { fullTextAnnotation: { text: 'ちB日ぬ 敵ぴ痛しじ？\nフプリとして使う' } },
    { textAnnotations: [{ description: '日本本鈎のよい' }] },
    {}, {}, {}
  ];
  const bad = evaluateGeneratedText(dirty);
  assert.equal(bad.ok, false);
  assert.ok(bad.total > GENERATED_TEXT_MAX_CHARS_TOTAL);

  // 文字が無いフレームは通る
  assert.equal(evaluateGeneratedText([{}, {}, {}, {}, {}]).ok, true);

  // 服の柄などの誤検出は少しだけ許容する（1フレーム2文字まで・合計3文字まで）
  assert.equal(evaluateGeneratedText([{ fullTextAnnotation: { text: 'AB' } }, {}, {}]).ok, true);
  assert.equal(evaluateGeneratedText([{ fullTextAnnotation: { text: 'ABC' } }, {}, {}]).ok, false);
  assert.equal(evaluateGeneratedText([
    { fullTextAnnotation: { text: 'AB' } }, { fullTextAnnotation: { text: 'CD' } }, {}
  ]).ok, false);
});

test('自動QAの必須項目に「生成映像に文字なし」が入っている', () => {
  assert.ok(REQUIRED_QA_CHECKS.includes('no_generated_text'));
  const runner = readFileSync(new URL('../scripts/auto-runway-reel.mjs', import.meta.url), 'utf8');
  // 後処理前の生成映像（raw）から取ったフレームを Cloud Vision の TEXT_DETECTION にかけ、
  // 文字が出たら problems に積む
  assert.match(runner, /TEXT_DETECTION/u);
  assert.match(runner, /evaluateGeneratedText\(vision\.responses\)/u);
  assert.match(runner, /problems\.push\('generated_text_detected'\)/u);
});

test('生成の指示は、画面のある機器そのものを写さないと言い切る', () => {
  const config = JSON.parse(readFileSync(new URL('../ops/runway/auto/themes.json', import.meta.url), 'utf8'));
  assert.match(config.concept_rules, /スマートフォン・タブレット・パソコン・テレビなど画面のある機器を画面内に一切写さない/u);
  assert.match(config.concept_rules, /画面内の文字・UI・字幕・テロップは一切生成しない/u);
});

// 2026-09-18 大隆さん決定 (a): 本人一致は大隆さんが contact-sheet を見て人手で確認し、
// 確認済みの job_id を workflow_dispatch の approve_job_id に入れて再実行する。
test('approve_job_id から枠・型・20:15 JST を復元し、投稿時刻に近すぎる/不正な ID は拒否する', () => {
  const now = new Date('2026-09-18T06:20:00.000Z');
  const slot = slotFromApprovedJobId('runway-auto-seller-demand-visible-20260918', themes, now);
  assert.equal(slot.slot, 'fri');
  assert.equal(slot.theme_key, 'seller_demand_visible');
  assert.equal(slot.publish_at.toISOString(), '2026-09-18T11:15:00.000Z');
  assert.equal(slot.date_key, '20260918');
  assert.equal(buildJobId(slot.theme_key, slot.date_key), 'runway-auto-seller-demand-visible-20260918');
  const retry = slotFromApprovedJobId('runway-auto-want-at-price-20260922-r2', themes, new Date('2026-09-22T01:00:00.000Z'));
  assert.equal(retry.slot, 'tue');
  assert.equal(retry.theme_key, 'want_at_price');
  assert.throws(() => slotFromApprovedJobId('runway-auto-seller-demand-visible-20260918', themes, new Date('2026-09-18T11:00:00.000Z')), /AUTO_REEL_APPROVE_TOO_LATE/u);
  assert.throws(() => slotFromApprovedJobId('runway-auto-unknown-theme-20260918', themes, now), /AUTO_REEL_APPROVE_THEME_UNKNOWN/u);
  assert.throws(() => slotFromApprovedJobId("x'; DROP TABLE", themes, now), /AUTO_REEL_APPROVE_JOB_ID_INVALID/u);
  // スクリプト側: approve_job_id と一致する job だけ本人一致を「大隆さん確認済み」にし、それ以外は fail closed のまま
  const script = readFileSync(new URL('../scripts/auto-runway-reel.mjs', import.meta.url), 'utf8');
  assert.match(script, /if \(approvedJobId && approvedJobId === jobId\) \{\s*evidence\.identity = \{\s*ok: true,[\s\S]*?reason: identityReason/u);
  assert.match(script, /let identityReason = 'owner_confirmed_contact_sheet'/u);
  assert.match(script, /reason: 'biometric_face_match_not_implemented'[\s\S]*?problems\.push\('identity_check_unavailable'\)/u);
  // 2026-10-23: 承認と見るだけ（preview）の両方で、job_id から枠を復元する
  assert.match(script, /slotFromApprovedJobId\(fixedJobId, themes, now\)/u);
});

// 2026-10-27 大隆さん決定「19:00 までに返事が無ければ、レイアウト検査に通ったリールはそのまま投稿」:
// 18:45 JST の定期実行（--deadline_auto_approve=true）は、今日の枠で確認待ちのジョブだけを期限自動承認に回す。
// 10/27 は 10:18 の /preview に返事が無く、代替カルーセルが出て前日と同じ投稿になった。
test('期限自動承認は今日の枠の確認待ちジョブだけを対象にし、無ければ何もしない', () => {
  const now = new Date('2026-10-27T09:45:00.000Z'); // 火 18:45 JST
  const slot = nextPublishSlot(now, themes, { leadMinutes: 45 });
  assert.equal(slot.date_key, '20261027');
  assert.equal(slot.publish_at.toISOString(), '2026-10-27T11:15:00.000Z');
  const rows = [
    { job_id: 'runway-auto-price-drop-notice-20261027', status: 'GENERATED_REVIEW_REQUIRED' },
    { job_id: 'runway-auto-price-drop-notice-20261027-r2', status: 'GENERATED_REVIEW_REQUIRED' },
    { job_id: 'runway-auto-want-at-price-20261020', status: 'GENERATED_REVIEW_REQUIRED' }, // 先週の残りは対象外
    { job_id: 'runway-auto-seller-shop-entrance-20261030', status: 'GENERATED_REVIEW_REQUIRED' } // 次の枠は対象外
  ];
  assert.deepEqual(pendingReviewJobsForSlot(slot, rows), ['runway-auto-price-drop-notice-20261027-r2', 'runway-auto-price-drop-notice-20261027']);
  assert.deepEqual(pendingReviewJobsForSlot(slot, [{ job_id: 'runway-auto-price-drop-notice-20261027', status: 'APPROVED_FOR_POST' }]), []);
  assert.deepEqual(pendingReviewJobsForSlot({ date_key: '' }, rows), []);
  // 19:30 の代替カルーセルより前に終わるよう 18:45 に動く。20:15 の 45 分前（19:30）を過ぎたら今日の枠は選ばれない
  assert.notEqual(nextPublishSlot(new Date('2026-10-27T10:31:00.000Z'), themes, { leadMinutes: 45 }).date_key, '20261027');
  const script = readFileSync(new URL('../scripts/auto-runway-reel.mjs', import.meta.url), 'utf8');
  assert.match(script, /deadline_auto_approve/u);
  assert.match(script, /identityReason = 'deadline_auto_approve_no_owner_reply'/u);
  assert.match(script, /note: 'deadline_no_pending_job'/u);
  // 承認・見るだけの指定があるときは期限自動承認にならない
  assert.match(script, /const deadlineAutoApprove = !approvedJobId && !String\(args\.preview_job_id \|\| ''\)\.trim\(\) && String\(args\.deadline_auto_approve \|\| ''\) === 'true'/u);
});

// 2026-10-20 大隆さん「動画投稿は何故止まってるの？再開できない？」
test('確認待ちのまま投稿日を過ぎたジョブは次の枠の生成を止めない（生成中・課金中は止める）', async () => {
  const { activePipelineBlockers } = await import('../scripts/auto-runway-reel-lib.mjs');
  const rows = [
    { job_id: 'runway-auto-seller-demand-visible-20261002', status: 'GENERATED_REVIEW_REQUIRED' },
    { job_id: 'runway-auto-price-drop-notice-20261020-r2', status: 'GENERATED_REVIEW_REQUIRED' },
    { job_id: 'runway-auto-want-at-price-20261013', status: 'PROCESSING' }
  ];
  assert.deepEqual(activePipelineBlockers(rows, '20261023').map((row) => row.job_id), ['runway-auto-want-at-price-20261013']);
  assert.deepEqual(activePipelineBlockers(rows, '20261020').map((row) => row.job_id), ['runway-auto-price-drop-notice-20261020-r2', 'runway-auto-want-at-price-20261013'], '同じ日の確認待ちは止める');
  const script = readFileSync(new URL('../scripts/auto-runway-reel.mjs', import.meta.url), 'utf8');
  assert.match(script, /activePipelineBlockers\(d1\(/u);
  // Whisper は PyAV で音声を読まない（10/20 に CI で落ちた）。WAV を標準ライブラリで読んで配列で渡す
  assert.match(script, /model\.transcribe\(audio, language="ja"/u);
  assert.match(script, /'-c:a', 'pcm_s16le', wav\]/u);
});

// 2026-10-23 大隆さん「女優が説明しながらスマホ映像をメインで、価格履歴の画面を案内しよう。最後に女優が出てくる構成」
test('画面（声つき）→ 女優の構成: 最後の字幕から女優、価格の記録の画面を録画、ぼかし前の映像は使わない', async () => {
  const lib = await import('../scripts/auto-runway-reel-lib.mjs');
  const theme = themes.themes.price_history_check;
  assert.ok(themes.slots.tue.includes('price_history_check'));
  const plan = lib.voiceoverPlan(theme, 8);
  assert.deepEqual([plan.intro, plan.split, plan.hold, plan.total], [1, 5.6, 1.5, 10.5]);
  assert.ok(plan.total >= 10, '自動QA の長さ（10 秒以上）');
  for (const key of Object.values(themes.slots).flat()) assert.ok(lib.voiceoverPlan(themes.themes[key], 8), `${key} は新しい構成で作れる`);
  assert.equal(lib.voiceoverPlan({ subtitles: [{ start: 0, end: 8, text: 'x' }] }, 8), null, '女優の出番が作れない型は従来の構成');
  const screenAss = lib.buildAssVoiceoverScreen(theme, plan);
  assert.match(screenAss, /実際の画面（声はAI生成）/u);
  assert.match(screenAss, /Dialogue: 0,0:00:01\.00,0:00:03\.80,Subtitle/u, '字幕は無音の 1 秒ぶん後ろへ');
  assert.doesNotMatch(screenAss, /下がった時に/u, '最後の字幕は女優の部分');
  const actressAss = lib.buildAssVoiceoverActress(theme, themes, plan);
  assert.match(actressAss, /AI生成・AI加工映像/u);
  assert.match(actressAss, /下がった時に/u);
  assert.match(actressAss, /Url,,0,0,0,,hoshilu\.app/u);
  assert.match(lib.buildAssVoiceoverActress(themes.themes.seller_shop_entrance, themes, lib.voiceoverPlan(themes.themes.seller_shop_entrance, 8)), /ショップ・セラーの方は/u, 'セラー向けの最後の案内');
  assert.equal(lib.voiceoverScreenPath(theme, '/product?key=RAKUTEN%3Aa&from=top'), '/product?key=RAKUTEN%3Aa&from=top');
  assert.equal(lib.voiceoverScreenPath(theme, 'https://evil.example/'), '/media/price-drops', '商品ページ以外の行き先は使わない');
  assert.equal(lib.voiceoverScreenPath(themes.themes.seller_demand_visible, '/product?key=x'), '/for-sellers');
  const script = readFileSync(new URL('../scripts/auto-runway-reel.mjs', import.meta.url), 'utf8');
  assert.match(script, /if \(plan && screen\) \{\n\s+out = composeVoiceover\(raw, screen, dir, plan\);/u);
  assert.match(script, /out = compose\(raw, ui\.file, dir, durationA\);/u, '録画できない時は従来の構成');
  assert.match(script, /trim=start=\$\{screen\.offset\.toFixed\(2\)\}/u, 'ぼかしが掛かる前の映像は切る');
  assert.match(script, /recordReelScreen\(\{ theme, plan, dir, base: SCREEN_BASE/u);
  const screenSource = readFileSync(new URL('../scripts/auto-reel-screen.mjs', import.meta.url), 'utf8');
  assert.match(screenSource, /\$\{BLUR_CSS\}/u);
  assert.match(screenSource, /bypassCSP: true,\n\s+serviceWorkers: 'block', recordVideo/u, '本番の CSP でぼかしの CSS が入らない（10/23）');
  assert.match(screenSource, /PRICE_TEXT\.source/u);
  assert.match(script, /tile=4x2'.*sheet-actress\.jpg/u, '本人確認用に生成の女優のコマを一覧に入れる');
});

// 2026-10-23 大隆さん「見せて」: 承認の前に仕上がりを見る実行（承認・不合格・新しい生成をしない）
test('見るだけの実行（--preview_job_id）は承認・不合格・新しい生成をしない', () => {
  const script = readFileSync(new URL('../scripts/auto-runway-reel.mjs', import.meta.url), 'utf8');
  assert.match(script, /if \(!existing\.length && previewJobId\) throw new Error\(`AUTO_REEL_PREVIEW_JOB_MISSING/u, '新しい生成をしない');
  const previewAt = script.indexOf('if (previewJobId) {');
  const rejectAt = script.indexOf('reject(generated.jobId');
  const approveAt = script.indexOf('approve(generated.jobId');
  assert.ok(previewAt > 0 && previewAt < rejectAt && previewAt < approveAt, '承認・不合格より前に抜ける');
  assert.match(script.slice(previewAt, rejectAt), /break;/u);
  assert.match(script, /const previewJobId = approvedJobId \? '' :/u, '承認と同時には使わない');
});

// 2026-10-23 大隆さん「金額がぼやけてるよ。あと、価格履歴グラフが出てきてない」
test('リールの画面: HOSHILU の料金と記録の価格はぼかさず、商品名・販売先はぼかす。セラー向けは商品ページの価格グラフへ続ける', async () => {
  const lib = await import('../scripts/auto-runway-reel-lib.mjs');
  const screen = await import('../scripts/auto-reel-screen.mjs');
  const themes = JSON.parse(readFileSync(new URL('../ops/runway/auto/themes.json', import.meta.url), 'utf8'));
  const product = screen.reelScreenCss('/product?key=a');
  assert.doesNotMatch(product, /\.product-now-price[^{]*\{filter:blur/u, '今いくら？はぼかさない');
  assert.doesNotMatch(product, /\.product-history-list|\.product-chart-label/u, '価格の記録・グラフの数字はぼかさない');
  for (const selector of ['.product-name', '.product-mall', '.product-now-note', '.product-offers', '.product-offer-table']) {
    assert.ok(product.includes(selector), `${selector} はぼかす`);
  }
  assert.match(screen.reelScreenCss('/for-sellers'), /\.price-card \.price\{filter:none!important\}/u, '出品者向けページの料金は見せる');
  assert.equal(screen.REEL_PRICE_TEXT_KEEP, '.product-now-price,.product-history');
  const source = readFileSync(new URL('../scripts/auto-reel-screen.mjs', import.meta.url), 'utf8');
  assert.match(source, /if \(!seller\) \{\n\s+await page\.evaluate/u, '出品者向けページは文字の金額をぼかさない');
  assert.match(source, /parent\.closest\(keep\)/u);
  const shop = themes.themes.seller_shop_entrance;
  const plan = lib.voiceoverPlan(shop, 8);
  assert.equal(lib.voiceoverSecondScreen(shop, '/product?key=RAKUTEN%3Aa&from=top'), '/product?key=RAKUTEN%3Aa&from=top');
  assert.equal(lib.voiceoverSecondScreen(shop, 'https://evil.example/'), '', '商品ページ以外は続けない');
  assert.equal(lib.voiceoverSecondScreen(themes.themes.seller_demand_visible, '/product?key=a'), '');
  assert.equal(lib.voiceoverScreenSplit(shop, plan), 3.8, '最初の字幕（お店の入口を…）まで出品者向けページ');
  assert.ok(plan.screen - lib.voiceoverScreenSplit(shop, plan) >= 1.5);
});

// 2026-11-21 大隆さん「明るい BGM や文字表示。若くて明るい感じ」
test('リール: 字幕と CTA は弾んで出る・明るい色の帯・BGM はその場で作って声の下で小さく流す', async () => {
  const lib = await import('../scripts/auto-runway-reel-lib.mjs');
  const a = lib.buildAssCutA(themes.themes.want_at_price, 8);
  assert.match(a, /Subtitle,,0,0,0,,\{.fad\(120,150\).fscx80.fscy80.t\(0,140,.fscx108.fscy108\).t\(140,240,.fscx100.fscy100\)\}これ/u, '字幕がぽんっと出る');
  assert.match(a, /Style: Subtitle,[^\n]*,&H00FFFFFF,&H00FFFFFF,&H009A4BFF,/u, '字幕の帯はピンク（帯の色は OutlineColour）');
  assert.doesNotMatch(a, /Style: (Subtitle|Cta|Brand|Url),[^\n]*,&H00FFFFFF,&H00FFFFFF,&H00000000,/u, '黒い帯は使わない');
  assert.match(lib.BGM_PY, /chords = \[/u);
  assert.doesNotMatch(lib.BGM_PY, /https?:|\.mp3|\.wav'/u, '外部の曲を読み込まない');
  const mix = lib.bgmMixFilter('avoice', 4, 'a');
  assert.match(mix, /\[4:a\][^;]*volume=0\.22\[bgraw\]/u);
  assert.match(mix, /sidechaincompress/u, '声がある所は BGM を下げる');
  assert.match(mix, /amix=inputs=2:duration=first:normalize=0\[a\]$/u);
  const script = readFileSync(new URL('../scripts/auto-runway-reel.mjs', import.meta.url), 'utf8');
  assert.equal((script.match(/= makeBgm\(dir, /gu) || []).length, 2, '両方の構成で BGM を入れる');
});

test('runwayGenerationPaused: kill_switch=1 / enabled=0 / 行なし は job を作らない（2026-12-12 AI 女優リール停止）', () => {
  assert.equal(runwayGenerationPaused([{ enabled: 1, kill_switch: 1 }]), true);
  assert.equal(runwayGenerationPaused([{ enabled: '1', kill_switch: '1' }]), true);
  assert.equal(runwayGenerationPaused([{ enabled: 0, kill_switch: 0 }]), true);
  assert.equal(runwayGenerationPaused([]), true);
  assert.equal(runwayGenerationPaused(undefined), true);
  assert.equal(runwayGenerationPaused([{ enabled: 1, kill_switch: 0 }]), false);
});

test('auto-runway-reel: 止めている間は定期実行で job を作らず runway_paused で正常終了する', () => {
  const src = readFileSync(new URL('../scripts/auto-runway-reel.mjs', import.meta.url), 'utf8');
  const pausedAt = src.indexOf("note: 'runway_paused'");
  assert.ok(pausedAt > 0);
  assert.ok(pausedAt < src.indexOf('async function ensureGenerated('), '枠を決めた直後（job を見る前）に止める');
  assert.match(src, /if \(!fixedJobId && runwayGenerationPaused\(d1\(RUNWAY_POLICY_SQL\)\)\)/u);
  const submit = src.indexOf('const preflight = runwaySlotCompetition(postId);');
  const guard = src.indexOf("throw new Error('AUTO_REEL_RUNWAY_PAUSED')");
  assert.ok(guard > 0 && guard < submit, '再実行の再生成でも Runway に出す前に止める');
});
