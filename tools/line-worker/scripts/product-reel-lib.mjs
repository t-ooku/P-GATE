// 商品紹介リール（scripts/product-reel.mjs）の文字・枠・SQL を作る部分（テストできるように分けた）。
// 受信箱 docs/handoff/claude-inbox/2026-12-17-cowork-auto-product-reels.md・統括の修正（12/17）に合わせる:
// - 毎日 12:15 JST（03:15Z）。前後 30 分に既存の Instagram 行がある日は 12:45（03:45Z）
// - キャプションの先頭は「PR｜」。「最安」「最安値」と断定しない・#最安値 は使わない。送料は比べない
//   （12/20 仮想100人テスト・大隆さん ok: 送料込みと確かめた時だけ「送料込み」、それ以外は「送料は販売ページで確認」。商品ページの表記とそろえる）
// - 楽天市場・Yahoo!ショッピングは文字の名前で出してよい（12/17〜。ロゴは使わない・公式に見せない）
// - 体験・効能は言わない（価格と買える場所だけ）。数字は D1 の実測・公式 API の値だけ

import { productShortId } from '../src/product-reels.mjs';

export const AMAZON_CAPTION_LINE = 'Amazonの値段は、商品ページの「Amazonでも探す」から確かめられます。';
export const PRODUCT_REEL_CAMPAIGN = 'hoshilu-product-reel';
export const SLOT_UTC = Object.freeze({ primary: '03:15', fallback: '03:45' });

const yen = (n) => `${Math.round(Number(n) || 0).toLocaleString('ja-JP')}円`;
const md = (date) => { const [, m, d] = String(date).split('-'); return `${Number(m)}/${Number(d)}`; };

// 店が付けた商品名から、飾り（【】［］★…）と「最安」系の言葉を外して短くする
// 2026-12-18: 販売ページの商品名に「おすすめ」が入っていて（コイズミ セラミックヒーター）、自動検査で止まった。
// 販売店が商品名に入れた推奨・体験・効能の言葉は、HOSHILU の言葉として出さないよう商品名から外す
export const SELLER_CLAIM_WORDS = /おすすめ|オススメ|お勧め|お薦め|使ってみた|効果\S*|効く|効いた|治る|生える|改善\S*/gu;
// 2026-12-31: 1/1 の値下がり枠（裏起毛レギンス）の名前が「85%OFF! 元祖裏起毛」になり、店の割引率（二重価格）が
// HOSHILU の言葉としてリールの題・キャプションに出るところだった（HOSHILU の記録は 1,590→999 円）。
// 割引率・セールの言葉は商品名から外す（統括 12/31「効果・割引率は言わない」。「綿100%」のような % は残す）
export const SELLER_DISCOUNT_WORDS = /\d+(?:\.\d+)?\s*%\s*(?:OFF|オフ|引き?)!?|半額|(?:タイム)?セール|SALE!?|割引|期間限定/giu;
export function shortProductName(name, max = 32) {
  let text = String(name || '').normalize('NFKC')
    .replace(/【[^】]*】|\[[^\]]*\]|［[^］]*］|＜[^＞]*＞|<[^>]*>|★[^★]*★|☆[^☆]*☆|◆[^◆]*◆/gu, ' ')
    .replace(/最安値?(?:挑戦|保証)?|激安|送料無料|ポイント\d+倍|クーポン\S*|あす楽|楽天\d+位|楽天ランキング\S*|ランキング\d+位/gu, ' ')
    .replace(SELLER_CLAIM_WORDS, ' ')
    .replace(SELLER_DISCOUNT_WORDS, ' ')
    // 中の言葉を外した後に残った空のかっこ（12/19:「楽天1位」を外した跡の「 」）
    .replace(/「\s*」|『\s*』|（\s*）|\(\s*\)/gu, ' ')
    .replace(/\s+/gu, ' ').trim();
  if (text.length > max) text = `${text.slice(0, max).replace(/\s+\S*$/u, '').trim() || text.slice(0, max)}…`;
  return text;
}

// 値下がりの言い方（記録した最高値と今の価格の差。記録が 2 日以上ある時だけ）
// 送料の言い方。全部の販売先で送料込み（送料 0 円と確認）の時だけ「送料込み」。確かめていない時は言い切らない
export function shippingNote(pick = {}) {
  const offers = Array.isArray(pick.offers) && pick.offers.length ? pick.offers : [];
  return offers.length && offers.every((offer) => offer?.shipping_included === true) ? '送料込み' : '送料は販売ページで確認';
}

// 12/20 仮想100人テスト・大隆さん ok: 販売店の写真に入った値段の札（「半額 SALE 5,580円」など）が、
// HOSHILU の値段と食い違って見える。写真の文字（OCR）にこれが入っていたら、次の写真を使う
// 12/20 再テスト「下の字が小さくて読めない」→ 大隆さん「注記を大きくして出す」: 短くして大きく（46px）・白地に濃い字
// 12/20 3 回目のテスト「どっちが本当の値段？」→ 大隆さん ok: どちらを信じればいいかを注記の中で言い切る
export const PHOTO_PRICE_NOTE_TAIL = '（写真の値段はお店の表示）';
export const photoPriceNote = (price) => `今の値段は ${Math.round(Number(price) || 0).toLocaleString('ja-JP')}円${PHOTO_PRICE_NOTE_TAIL}`;
export function photoPriceText(text = '') {
  const value = String(text || '').normalize('NFKC');
  const match = value.match(/SALE|OFF|半額|割引|クーポン|ポイント|セール|\d[,.]\d{3}|\d+\s*円|\d+\s*%/iu);
  return match ? match[0] : '';
}

// 12/20 仮想100人テスト・大隆さん ok: 値段がずっと同じ時は、キャプション 2 行目で事実を言う（7 日以上同じ時だけ）
export function flatPriceLine(pick = {}) {
  const days = Number(pick.flat_days) || 0;
  const offers = Array.isArray(pick.offers) ? pick.offers : [];
  if (days < 7 || offers.length !== 1) return '';
  return `HOSHILUの記録では${days}日間 ${yen(offers[0].price || pick.price)}のまま。急いで買わなくて大丈夫`;
}

export function dropLine(pick) {
  const max = Number(pick?.max_price) || 0;
  const price = Number(pick?.price) || 0;
  if (!(max > price && price > 0) || !(Number(pick?.days) >= 2)) return '';
  return `この2週間のHOSHILUの記録の最高値 ${yen(max)} より ${yen(max - price)} 下がっています（${Number(pick.days)}日分の記録）`;
}

function hashtags(pick) {
  const words = String(pick?.query || '').normalize('NFKC').split(/[\s　]+/u).filter((word) => /^[\p{L}\p{N}ー]{2,15}$/u.test(word));
  const mall = pick?.marketplace === 'YAHOO_JP' ? '#Yahooショッピング' : '#楽天市場';
  return [...new Set([...words.map((word) => `#${word}`), '#価格比較', '#値下がり', mall, '#HOSHILU'])].filter((tag) => !/最安/u.test(tag)).join(' ');
}

export function productReelCaption(pick) {
  const lines = [
    `PR｜${shortProductName(pick.product_name, 40)}`,
    `${pick.marketplace_label}で ${yen(pick.price)}（${md(pick.checked_on || pick.date)} HOSHILU 確認・${shippingNote(pick)}）`,
    dropLine(pick),
    '今の価格と価格の記録は @hoshilu.app のプロフィールのリンクから。',
    '価格は変わることがあります。購入前に販売ページで確かめてください。',
    '',
    hashtags(pick)
  ].filter((line, index) => line || index === 5);
  return lines.join('\n').replace(/最安値?/gu, '').trim();
}

// 動画の字幕（3 画面＋最後の 1 枚）
export function productReelOverlays(pick) {
  const drop = dropLine(pick);
  return [
    { kicker: 'PR｜いま売れている商品', title: shortProductName(pick.product_name, 30), sub: `${pick.marketplace_label}で ${yen(pick.price)}`, note: `${md(pick.checked_on || pick.date)} HOSHILU 確認・${shippingNote(pick)}` },
    { kicker: 'HOSHILUの価格の記録', title: drop ? `${yen(Number(pick.max_price) - Number(pick.price))} 下がっています` : '価格を毎日記録しています', sub: drop ? `2週間の最高値 ${yen(pick.max_price)} → 今 ${yen(pick.price)}` : '下がったら分かるように', note: drop ? `${Number(pick.days)}日分の記録` : '' },
    { kicker: '買える場所と今の価格', title: `${pick.marketplace_label}で買えます`, sub: '価格・送料・在庫を確認', note: '購入前に販売ページで確かめてください' }
  ];
}

// 予約の時刻。前後 30 分に既存の Instagram 行（予約・投稿中・投稿済み）があれば 03:45Z。
// 予定時刻を過ぎていたら（定時の遅れ）、15 分後。ただし JST 15:00（06:00Z）を過ぎたらその日は出さない（null）。
export function productReelSlot(date, existingTimes = [], now = new Date()) {
  const at = (hm) => new Date(`${date}T${hm}:00.000Z`);
  const busy = (when) => existingTimes.some((value) => Math.abs(new Date(value).getTime() - when.getTime()) <= 30 * 60 * 1000);
  let slot = busy(at(SLOT_UTC.primary)) ? at(SLOT_UTC.fallback) : at(SLOT_UTC.primary);
  if (slot.getTime() < now.getTime() + 10 * 60 * 1000) slot = new Date(Math.ceil((now.getTime() + 15 * 60 * 1000) / 60000) * 60000);
  if (slot.getTime() > new Date(`${date}T06:00:00.000Z`).getTime()) return null;
  return slot;
}

const sqlText = (value) => `'${String(value ?? '').replaceAll("'", "''")}'`;

// rev: 同じ日に取り消し行（CANCELLED など）がある時の別 post_id（例: -r2）。既存行は書き換えず、新しい行を入れる（統括メモ 12/18）
const revSuffix = (rev) => (rev ? `-${rev}` : '');
export function productReelPostId(date, rev = '') {
  return `${PRODUCT_REEL_CAMPAIGN}-instagram-${String(date).replaceAll('-', '')}${revSuffix(rev)}`;
}

// 統括メモ 12/18: 同じ日の重複の確認は、予約中・公開中・公開済み（APPROVED/PUBLISHING/PUBLISHED）の行だけで行う。
// rows: その日の Instagram リールの post_id（基本の id と -rN）と status。
// 返り値 active: 動いている行があればその日は予約しない。rev: 新しく入れる時の版（'' か 'r2'・'r3'…。使われていない最初のもの）
export const PRODUCT_REEL_ACTIVE_STATUSES = ['APPROVED', 'PUBLISHING', 'PUBLISHED'];
export function productReelSlotRevision(rows = [], date) {
  const base = productReelPostId(date);
  const mine = rows.filter((row) => String(row.post_id || '') === base || new RegExp(`^${base}-r\\d+$`, 'u').test(String(row.post_id || '')));
  const active = mine.find((row) => PRODUCT_REEL_ACTIVE_STATUSES.includes(String(row.status || '')));
  if (active) return { active: true, post_id: String(active.post_id), rev: '' };
  const used = new Set(mine.map((row) => String(row.post_id)));
  if (!used.has(base)) return { active: false, rev: '' };
  for (let n = 2; ; n += 1) if (!used.has(productReelPostId(date, `r${n}`))) return { active: false, rev: `r${n}` };
}

export function productReelLink(pick) {
  const url = new URL(`https://hoshilu.app${pick.product_path}`);
  url.searchParams.set('utm_source', 'instagram');
  url.searchParams.set('utm_medium', 'reel');
  url.searchParams.set('utm_campaign', PRODUCT_REEL_CAMPAIGN);
  url.searchParams.set('utm_content', String(pick.date).replaceAll('-', ''));
  return url.toString();
}

// slotDate: 出す日（JST）。統括の確認待ちで作った日より後に出すことがある。作った日（＝価格を確かめた商品の選び）は creative_asset_id に残す
export function productReelInsertSql({ pick, mediaUrl, scheduledAt, caption, now = new Date(), slotDate = pick.date, aiGenerated = false, rev = '' }) {
  const at = now.toISOString();
  return `INSERT OR IGNORE INTO social_post_queue
(post_id,platform,campaign_id,content_id,caption,link,media_url,scheduled_at,status,affiliate,external_post_id,last_error,approved_at,published_at,
 created_at,updated_at,platform_job_id,creative_asset_id,content_format,creative_policy,jst_publish_date,ai_generated,crosspost_group_id,media_urls)
VALUES (${sqlText(productReelPostId(slotDate, rev))},'INSTAGRAM',${sqlText(PRODUCT_REEL_CAMPAIGN)},${sqlText(`product-reel-${pick.source}-${String(pick.date).replaceAll('-', '')}`)},
 ${sqlText(caption)},${sqlText(productReelLink(pick))},${sqlText(mediaUrl)},${sqlText(scheduledAt.toISOString())},'APPROVED',1,'','',${sqlText(at)},'',
 ${sqlText(at)},${sqlText(at)},'',${sqlText(`product-reel-pick:${pick.date}`)},'REEL',${sqlText(`auto_product_reel:${pick.source}`)},${sqlText(slotDate)},${aiGenerated ? 1 : 0},'','');`;
}

// 2026-12-17 受信箱 …-product-reels-today.md: リールの 30 分後に、同じ動画をストーリーズにも（リンクのスタンプは API で付けられないので、動画の「プロフのリンクから」で案内）
export function productReelStoryPostId(date, rev = '') {
  return `${PRODUCT_REEL_CAMPAIGN}-story-${String(date).replaceAll('-', '')}${revSuffix(rev)}`;
}
export function productReelStoryInsertSql({ pick, mediaUrl, scheduledAt, now = new Date(), slotDate = pick.date, rev = '' }) {
  const at = now.toISOString();
  return `INSERT OR IGNORE INTO social_post_queue
(post_id,platform,campaign_id,content_id,caption,link,media_url,scheduled_at,status,affiliate,external_post_id,last_error,approved_at,published_at,
 created_at,updated_at,platform_job_id,creative_asset_id,content_format,creative_policy,jst_publish_date,ai_generated,crosspost_group_id,media_urls)
VALUES (${sqlText(productReelStoryPostId(slotDate, rev))},'INSTAGRAM',${sqlText(PRODUCT_REEL_CAMPAIGN)},${sqlText(`product-reel-story-${String(slotDate).replaceAll('-', '')}`)},
 '','',${sqlText(mediaUrl)},${sqlText(scheduledAt.toISOString())},'APPROVED',0,'','',${sqlText(at)},'',
 ${sqlText(at)},${sqlText(at)},'',${sqlText(`product-reel-pick:${pick.date}`)},'STORY',${sqlText(`auto_product_reel:${pick.source}`)},${sqlText(slotDate)},0,${sqlText(productReelPostId(slotDate, rev))},'');`;
}

// 最初の N 本は統括の合格（approvals に {date, ok:true}）があるものだけ予約する（video-spec「最初の 3 本」）
export function reviewState({ queuedCount = 0, required = 3, approvals = [], pickDate = '' } = {}) {
  if (Number(queuedCount) >= Number(required)) return { ok: true, note: 'review_not_required' };
  const approved = (Array.isArray(approvals) ? approvals : []).some((item) => String(item?.date) === String(pickDate) && item?.ok === true);
  return approved ? { ok: true, note: 'approved' } : { ok: false, note: `awaiting_review_${Number(queuedCount) + 1}_of_${required}` };
}

export function picksSyncSql(picks, now = new Date()) {
  const json = JSON.stringify(Array.isArray(picks) ? picks : []);
  const at = now.toISOString();
  return `INSERT INTO marketplace_ranking_cache(marketplace_id,category_id,ranking_type,payload_json,expires_at,updated_at)
VALUES ('HOSHILU','product_picks','PICKS',${sqlText(json)},'2099-12-31T00:00:00.000Z',${sqlText(at)})
ON CONFLICT(marketplace_id,category_id,ranking_type) DO UPDATE SET payload_json=excluded.payload_json,expires_at=excluded.expires_at,updated_at=excluded.updated_at;`;
}

// 出した指名の行に posted_at を書く（行は消さない）
// 2026-12-20 統括（受信箱 2026-12-20-cowork-product-reels-improve.md 決定 1）: 予約した時ではなく、
// その日の Instagram リールが PUBLISHED になった時だけ書く（publishedPickPosts → markPickPosted）。
export function markPickPosted(picks, pick) {
  return (Array.isArray(picks) ? picks : []).map((entry) => {
    const ref = String(entry?.url || entry?.query || '').trim().slice(0, 200);
    return ref && ref === pick.pick_ref && !entry.posted_at
      ? { ...entry, posted_at: pick.date, record_key: pick.record_key }
      : entry;
  });
}

// 作った動画の記録（ops/social/product-reels/<日付>.json）のうち、指名（owner_pick）で予約済み・取り下げていないものから、
// 公開を確かめるリールの行（post_id）と指名を取り出す。post_id の無い古い記録（12/17）は日付から作る。
export function queuedOwnerPickPosts(metas = []) {
  return (Array.isArray(metas) ? metas : [])
    .filter((meta) => meta?.queued_at && !meta.dropped_at && meta.pick?.source === 'owner_pick' && meta.pick?.pick_ref)
    .map((meta) => {
      const date = /^\d{4}-\d{2}-\d{2}$/u.test(String(meta.slot_date || '')) ? String(meta.slot_date) : String(meta.pick.date || '');
      return { post_id: String(meta.post_id || productReelPostId(date)), pick_ref: String(meta.pick.pick_ref), record_key: String(meta.pick.record_key || ''), date };
    })
    .filter((item) => /^hoshilu-product-reel-instagram-\d{8}(?:-r\d+)?$/u.test(item.post_id));
}
// PUBLISHED になったリールの指名だけ posted_at を書く（published: PUBLISHED の Instagram リールの post_id の集合）。消すことはしない
export function publishedPickPosts(picks, posts = [], published = new Set()) {
  let next = Array.isArray(picks) ? picks : [];
  for (const post of posts) {
    if (published.has(post.post_id)) next = markPickPosted(next, { pick_ref: post.pick_ref, date: post.date, record_key: post.record_key });
  }
  return next;
}

// 2027-01-01 統括メモ（受信箱 2027-01-01-cowork-product-reel-failed-silent.md）: 1/1 分が選びの後に ok:false で止まったのに
// 終了コード 0 で終わり、その日のうちに誰も気づけなかった。ok:false は、呼ぶ側が code を決めていない限り 1 で終える
// （定時は同じ日に 2 回動くので、1 回目の失敗は 2 回目で作り直される）。ok:true（確認待ち・枠が過ぎた・作成済み）は 0。
export function productReelExitCode(outcome = {}, code) {
  if (Number.isInteger(code)) return code;
  return outcome?.ok === false ? 1 : 0;
}
// 作れなかった日の記録（ops/social/product-reels/<日付>.failed.json）。Actions のログを読めない統括・Claude が理由を見るため。
// <日付>.json ではないので「作成済み」「作った動画の一覧」「女優の直近の回」には数えない。商品情報は公開してよいものだけ。
// 価格の比べの場面の結論（.verdict 110px）の位置。値下がりの型の「2週間で 4,411円 下がった」は 2 行になり、
// 1380px からだと下の安全域（1670px）を越えて QA_FAILED（text_inside_safe_area）になっていた（1/2 の値下がり枠の QA_FAILED を手元で再現。1/1 の枠も同じ形で再現＝理由の記録は無い）。
// 1 行に収まる短い結論（「値段を毎日記録」など 8 文字以下）だけ、今までどおり 1380px。
// 2 行の結論は幅いっぱい（960px）になり、結論の拍動（scale 最大 1.04）で横にはみ出すので、幅 880px・100px の字にする（1 枚の値段の時だけ）。
export function productReelVerdictTop(scenes = {}) {
  const single = Array.isArray(scenes.prices) && scenes.prices.length === 1;
  return single && [...String(scenes.verdict || '')].length <= 8 ? 1380 : 1300;
}
export function productReelFailureRecord({ date, outcome = {}, pick = null, previous = null, at = new Date() } = {}) {
  const attempt = {
    at: at.toISOString(),
    reason: String(outcome?.reason || 'UNKNOWN').slice(0, 120),
    record_key: String(outcome?.record_key || pick?.record_key || ''),
    source: String(pick?.source || ''),
    type: String(pick?.type || '')
  };
  // 2027-01-01 20:13: QA_FAILED の時は、どの検査に落ちたか（名前）と、はみ出した文字の位置を残す（商品名・検索文は入れない）
  const failed = outcome?.checks && typeof outcome.checks === 'object' ? Object.keys(outcome.checks).filter((key) => !outcome.checks[key]).slice(0, 12) : [];
  if (failed.length) attempt.failed_checks = failed;
  const safety = Array.isArray(outcome?.safety) ? outcome.safety.slice(0, 5).map((item) => String(item).slice(0, 60)) : [];
  if (safety.length) attempt.safety = safety;
  const attempts = [...(Array.isArray(previous?.attempts) ? previous.attempts : []), attempt].slice(-10);
  return { date: String(date || ''), last_reason: attempt.reason, attempts };
}

// ---------- 2026-12-17 動画の中身（受信箱 2026-12-17-cowork-auto-product-reels-video-spec.md が優先） ----------
// 主役は商品。HOSHILU の画面は「値段の証拠」として短く。15 秒・1080×1920・1.5〜2 秒ごとに場面が変わる。
// 文字は安全域（上下 250px を避ける）に置き、欠けていないかを撮る前に自動で確かめる（productReelHtml の check()）。
// 統括 12/18（受信箱 2026-12-18-cowork-product-reels-grow.md）: 1 本目は当たったが最初の数秒で 8 割が離れた → 12 秒に。
//   AI 女優版: 0–5.5 秒 女優（驚いた顔のアップ・上に大きく値段の見出し・0.5 秒後に写真が下から）／5.5–9 秒 価格の比べ（グラフは 1 秒、無ければ省く）／9–12 秒 女優の CTA（保存の一言）
//   0 円版:    0–2 秒 写真と見出し／2–4.5 秒 特徴／4.5–9 秒 価格の比べ（グラフ 1 秒）／9–12 秒 CTA（保存の一言）
export const REEL_SECONDS = 12;
export const ACTRESS_HOOK_SECONDS = 5.5;
export const REEL_CTA_FROM = 9;
export const REEL_SAVE_LINE = '保存して、あとで値段を比べてね';

// 商品の種類（セリフ・キャプションの質問を種類ごとに変える。当たらない時は other）
const CATEGORY_PATTERNS = [
  ['beauty', /眉|アイブロウ|アイライナ|まつ毛|まつげ|リップ|口紅|ファンデ|コンシーラ|化粧|コスメ|美容|化粧水|乳液|クレンジング|日焼け止め|ネイル|香水|生え際|白髪|ヘアカラー|シャンプー|トリートメント|ヘアオイル|スキンケア|クリーム|洗顔/u],
  ['appliance', /家電|掃除機|空気清浄|加湿器|除湿機|電子レンジ|炊飯器|冷蔵庫|洗濯機|テレビ|イヤホン|ヘッドホン|スピーカー|充電器|モバイルバッテリー|電気毛布|ヒーター|扇風機|ケトル|ドライヤー|アイロン|コーヒーメーカー/u],
  ['fashion', /バッグ|財布|靴|スニーカー|ブーツ|コート|ニット|パーカー|ワンピース|帽子|マフラー|手袋|パンツ|スカート|セーター|ジャケット|レディース|メンズ/u],
  ['food', /食品|お菓子|スイーツ|チョコ|コーヒー豆|紅茶|お茶|米|ミネラルウォーター|サプリ|プロテイン|ラーメン|カレー|グルメ/u]
];
export function productReelCategory(pick = {}) {
  const text = `${pick.query || ''} ${pick.label || ''} ${pick.product_name || ''}`.normalize('NFKC');
  return CATEGORY_PATTERNS.find(([, pattern]) => pattern.test(text))?.[0] || 'other';
}

// キャプション 2 行目の、答えやすい質問（体験・効能は書かない。HOSHILU の言葉としての推奨もしない）
const QUESTIONS = { beauty: 'これ、気になってた人いる？', appliance: 'これ、おうちにあったら使う？', fashion: 'これ、どんな服に合わせる？', food: 'これ、食べたことある？', other: 'これ、知ってた？' };
export function productReelQuestion(pick = {}) {
  const two = Array.isArray(pick.offers) && pick.offers.length > 1;
  return two ? 'あなたは楽天派？Yahoo!派？' : QUESTIONS[productReelCategory(pick)];
}
export const SAFE_AREA = Object.freeze({ top: 250, bottom: 1920 - 250, left: 40, right: 1080 - 40 });

const priceYen = (n) => `${Math.round(Number(n) || 0).toLocaleString('ja-JP')}円`;

// 統括 12/18（2 本目の合格メモ）: 価格差が 300 円未満か 3% 未満の時は、冒頭に差額を出さない（18 円差は弱い）
export function weakPriceGap(pick = {}) {
  const prices = (Array.isArray(pick.offers) ? pick.offers : []).map((offer) => Number(offer.price) || 0).filter((price) => price > 0);
  if (prices.length < 2) return false;
  const low = Math.min(...prices);
  const gap = Math.max(...prices) - low;
  return gap < 300 || gap / low < 0.03;
}

export function productReelScenes(pick) {
  const offers = Array.isArray(pick.offers) && pick.offers.length ? pick.offers : [{ label: pick.marketplace_label, price: pick.price }];
  const two = offers.length > 1;
  const strongGap = two && !weakPriceGap(pick);
  // 置いた結果の label（値下がり枠は店の商品名の先頭 2 語）にも割引率が入りうるので、出す前に外す
  const label = shortProductName(pick.label || '', 14) || shortProductName(pick.product_name, 14);
  const drop = pick.type === 'price_drop' && Number(pick.max_price) > Number(pick.price) ? Number(pick.max_price) - Number(pick.price) : 0;
  const checked = `${md(pick.checked_on || pick.date)} 確認・${shippingNote(pick)}`;
  // 特徴も、推奨・効能の言葉を含むものは出さない
  const features = (Array.isArray(pick.features) ? pick.features : []).filter((feature) => !new RegExp(SELLER_CLAIM_WORDS.source, 'u').test(String(feature))).slice(0, 2);
  const gap = two ? (pick.gap || (offers[offers.length - 1].price - offers[0].price)) : 0;
  const cheapest = [...offers].sort((a, b) => a.price - b.price)[0];
  return {
    hook: {
      // 統括レビュー 12/17: 最初の 1 秒にいちばん強い「値段の差」。問いかけはその下に小さく。
      headline: strongGap ? `同じ商品で ${priceYen(gap)}差` : drop ? `2週間で ${priceYen(drop)} 下がった` : `${cheapest.label}で ${priceYen(cheapest.price)}`,
      // 「SNSで見かける」は根拠（大隆さんが SNS で見た = seen_on）がある指名の時だけ（統括 12/17: 「話題の」より事実に近い言い方）。
      // 値下がりは事実の言葉
      kicker: pick.seen_on ? 'SNSで見かける' : drop ? '値下がり中の' : '',
      title: label,
      // 12/20 仮想100人テスト・大隆さん ok: 1 か所しか無い時に「どこで」と聞くと「楽天しか出ない」と引っかかる
      question: two ? ['楽天とYahoo!、', 'どっちが安い？'] : drop ? ['いくら下がった？'] : [label.length <= 8 ? `この${label}、` : 'これ、', '今いくら？']
    },
    features: features.length ? features : [shortProductName(pick.product_name, 22)],
    featureNote: features.length ? '販売ページの記載より' : '',
    prices: offers.map((offer) => ({ label: offer.label, price: Math.round(Number(offer.price) || 0) })),
    // 統括 12/17: 「HOSHILUで毎日記録」では中身が分からない → 何を記録しているかの言葉に
    verdict: two ? `${priceYen(gap)}の差` : drop ? `2週間で ${priceYen(drop)} 下がった` : '値段を毎日記録',
    checked,
    proofLabel: 'HOSHILUの価格の記録',
    cta: ['今の値段は', 'プロフのリンクから'],
    // 統括 12/18: 保存・コメントを増やす（最後の画面の一言）
    save: REEL_SAVE_LINE,
    // 統括レビュー 12/17: 最後まで「どの商品の話か」分かるように、写真と「楽天市場 796円」を残す
    // 12/20 仮想100人テスト・大隆さん ok: 「〜」は意味が分からないのでやめる
    ctaPrice: `${cheapest.label} ${priceYen(cheapest.price)}`,
    nowPrice: Math.round(Number(cheapest.price) || 0)
  };
}

// 1 行目に結論。「PR｜」で始める（統括の 8）。ハッシュタグは 5 個前後、#最安値 は使わない。
export function productReelCaptionV2(pick) {
  const scenes = productReelScenes(pick);
  const two = scenes.prices.length > 1;
  const conclusion = two && !weakPriceGap(pick) ? `楽天とYahoo!で${scenes.verdict}｜${scenes.hook.title}`
    : pick.type === 'price_drop' && dropLine(pick) ? `${scenes.hook.title}、${scenes.verdict}`
      : `${scenes.hook.title}、${scenes.prices[0].label}で${priceYen(scenes.prices[0].price)}`;
  const words = String(pick?.query || '').normalize('NFKC').split(/[\s　]+/u).filter((word) => /^[\p{L}\p{N}ー]{2,15}$/u.test(word));
  const tags = [...new Set([...words.map((word) => `#${word}`), '#価格比較', '#楽天市場', ...(two ? ['#Yahooショッピング'] : pick.type === 'price_drop' ? ['#値下がり'] : []), '#HOSHILU'])]
    .filter((tag) => !/最安/u.test(tag)).slice(0, 6).join(' ');
  return [
    `PR｜${conclusion}`,
    // 統括 12/18: 2 行目に答えやすい質問（コメントを増やす）。値段がずっと同じ時は事実の一言（12/20 仮想100人テスト）
    flatPriceLine(pick) || productReelQuestion(pick),
    `${shortProductName(pick.product_name, 40)}`,
    ...scenes.prices.map((item) => `${item.label}：${priceYen(item.price)}`),
    `（${scenes.checked}）`,
    // 12/20 仮想100人テスト「楽天しか出ない（Amazonと並べたい）」・大隆さん「Amazonも比較に入るように」（値段は出さない）
    AMAZON_CAPTION_LINE,
    dropLine(pick),
    // 12/20 仮想100人テスト・大隆さん ok: リンクの先のどこにあるかまで書く（トップの見出しは「Instagramで紹介中」か「Instagramで見た商品、ここにあります」）
    `@hoshilu.app のプロフィールのリンク → トップの「Instagram」の棚に、この${scenes.hook.title}があります。`,
    `${REEL_SAVE_LINE}。`,
    '',
    tags
  ].filter((line, index, all) => line || index === all.length - 2).join('\n').replace(/最安値?/gu, '').trim();
}

const htmlEscape = (value) => String(value ?? '').replace(/[&<>"']/gu, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// 時刻 t（秒）を渡すと、その瞬間の画面になる 1 枚の HTML（window.seek(t)）。アニメーションは CSS ではなく seek で決める（毎回同じ絵になる）。
// actress: true の時は、最初の 6.5 秒を「動く AI 女優の映像の上に重ねる字幕と商品の写真」（背景は透明）にする。
export function productReelHtml({ pick, photo, proof, actress = false, chart = true, hook = ACTRESS_HOOK_SECONDS, photoNote = false }) {
  const s = productReelScenes(pick);
  const data = JSON.stringify({ prices: s.prices, safe: SAFE_AREA, actress, chart: Boolean(proof && chart), hook, cta: REEL_CTA_FROM }).replace(/</gu, '\\u003c');
  // 2026-12-28 大隆さん「キャプションに記載していれば、動画内にaiである記載は不要」: リール（Instagram・Threads）は投稿文に書くので
  // 動画内には出さない。投稿文の無いストーリーズ用だけ、同じ画で表示を入れた動画を別に作る（window.setAiBand(true)）
  const aiBand = '<div class="note aiband" style="margin-top:10px;color:#fff;background:rgba(0,0,0,.6);border-radius:12px;padding:6px 20px;text-shadow:0 2px 6px rgba(0,0,0,.9)">この動画はAI生成・AI加工映像です</div>';
  const subline = `${s.hook.kicker ? `${s.hook.kicker} ` : ''}${s.hook.title}`;
  return `<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=1080,initial-scale=1">
<style>
*{box-sizing:border-box}html,body{margin:0;width:1080px;height:1920px;overflow:hidden;background:${actress ? 'transparent' : '#140f2e'};font-family:"Noto Sans CJK JP","Noto Sans JP",sans-serif;color:#fff}
.scene{position:absolute;inset:0;opacity:0}
.bg{position:absolute;inset:-60px;background:center/cover no-repeat;filter:blur(40px) brightness(.55) saturate(1.2)}
.photo{position:absolute;left:50%;width:940px;height:940px;margin-left:-470px;background:center/contain no-repeat}
.headline{font-size:90px;color:#ffd84d}
.txt{position:absolute;left:60px;right:60px;text-align:center;font-weight:900;line-height:1.25;text-shadow:0 4px 18px rgba(0,0,0,.5)}
.kicker{font-size:52px;color:#ffd84d}.title{font-size:104px}.q{font-size:64px;line-height:1.3;background:#ff4f8b;border-radius:28px;padding:20px 34px;display:inline-block}
.chip{display:block;margin:0 auto 34px;width:fit-content;max-width:940px;font-size:76px;font-weight:900;background:#fff;color:#2a1a7a;border-radius:32px;padding:26px 40px;box-shadow:0 14px 40px rgba(0,0,0,.35)}
.note{font-size:34px;color:#d9ceff;font-weight:700}
.row{display:block;background:rgba(255,255,255,.1);border-radius:30px;padding:28px 44px 22px;margin:0 0 30px}
.row .m{display:block;font-size:48px;font-weight:800;white-space:nowrap}.row .p{display:block;text-align:right;font-size:120px;font-weight:900;color:#fff;white-space:nowrap;line-height:1.15}.row.low .p{color:#ffd84d}
.verdict{font-size:110px;font-weight:900;color:#ff4f8b;background:#fff;border-radius:36px;padding:18px 40px;display:inline-block}
.proof{position:absolute;left:60px;right:60px;border-radius:30px;background:#fff center/contain no-repeat}
.pr{position:absolute;top:262px;left:50px;font-size:34px;font-weight:900;background:rgba(0,0,0,.55);border:2px solid #fff;border-radius:12px;padding:4px 16px;z-index:10}
.pill{display:inline-block;margin-top:40px;font-size:84px;font-weight:900;background:#fff;color:#4a2fd0;border-radius:999px;padding:24px 60px}
.aiband{display:none}body.ai .aiband{display:inline-block}
</style></head><body>
<div class="pr" data-safe>PR</div>
${photoNote ? `<div class="txt" id="pn" style="top:1588px;z-index:9" data-safe><span id="pnt" style="display:inline-block;white-space:nowrap;font-size:44px;font-weight:900;line-height:1.3;color:#2a1a7a;background:#ffd84d;border-radius:16px;padding:4px 22px;text-shadow:none;box-shadow:0 6px 20px rgba(0,0,0,.35)"><span style="color:#e5266f">${htmlEscape(photoPriceNote(s.nowPrice).replace(PHOTO_PRICE_NOTE_TAIL, ''))}</span>${htmlEscape(PHOTO_PRICE_NOTE_TAIL)}</span></div>` : ''}
${actress ? `<section class="scene" id="sa" style="background:transparent">
 <div class="txt" style="top:300px" data-safe><div class="headline" style="font-size:100px;text-shadow:0 4px 16px rgba(0,0,0,.75)">${htmlEscape(s.hook.headline)}</div><div class="kicker" style="font-size:54px;color:#fff;text-shadow:0 3px 12px rgba(0,0,0,.8)">${htmlEscape(subline)}</div>${aiBand}</div>
 <div class="photo" id="pa" style="top:${photoNote ? 1060 : 1110}px;width:500px;height:500px;margin-left:-250px;border-radius:36px;box-shadow:0 20px 60px rgba(0,0,0,.5);background-color:#fff;background-image:url('${photo}')"></div></section>
<section class="scene" id="sc" style="background:transparent">
 <div class="txt" style="top:300px" data-safe><div class="kicker" style="font-size:64px;line-height:1.3;color:#fff;background:linear-gradient(110deg,#7357ff,#ff4f8b);border-radius:28px;padding:14px 34px;display:inline-block;text-shadow:none">${htmlEscape(s.save).replace('、', '、<br>')}</div><div>${aiBand}</div></div>
 <div style="position:absolute;left:70px;right:70px;top:1180px;height:400px;border-radius:40px;background:rgba(255,255,255,.95);box-shadow:0 20px 60px rgba(0,0,0,.4)"></div>
 <div class="photo" style="top:1210px;left:100px;margin-left:0;width:340px;height:340px;border-radius:28px;background-color:#fff;background-image:url('${photo}')"></div>
 <div class="txt" style="top:1250px;left:470px;right:90px;text-align:left;color:#2a1a7a;text-shadow:none" data-safe><div style="font-size:48px;color:#e5266f">${htmlEscape(s.ctaPrice)}</div><div style="font-size:50px;margin-top:14px">${s.cta.map(htmlEscape).join('<br>')}</div><div style="font-size:44px;margin-top:14px;color:#4a2fd0">hoshilu.app</div></div></section>` : ''}
<section class="scene" id="s1"><div class="bg" style="background-image:url('${photo}')"></div><div class="photo" id="p1" style="top:560px;${photoNote ? 'width:820px;height:820px;margin-left:-410px;' : 'width:900px;height:900px;margin-left:-450px;'}background-image:url('${photo}')"></div>
 <div class="txt" style="top:318px" data-safe><div class="headline">${htmlEscape(s.hook.headline)}</div><span class="q" style="font-size:44px;padding:10px 28px;margin-top:8px">${s.hook.question.map(htmlEscape).join('')}</span></div>
 <div class="txt" style="top:${photoNote ? (s.hook.kicker ? 1412 : 1460) : 1490}px" data-safe>${s.hook.kicker ? `<div class="kicker" style="font-size:40px">${htmlEscape(s.hook.kicker)}</div>` : ''}<div class="title" style="font-size:84px">${htmlEscape(s.hook.title)}</div></div></section>
<section class="scene" id="s2"><div class="bg" style="background-image:url('${photo}')"></div><div class="photo" id="p2" style="top:290px;width:640px;height:640px;margin-left:-320px;background-image:url('${photo}')"></div>
 <div class="txt" style="top:960px" data-safe>${s.features.map((feature, index) => `<span class="chip" id="f${index}">${htmlEscape(feature)}</span>`).join('')}${s.featureNote ? `<div class="note">${htmlEscape(s.featureNote)}</div>` : ''}</div></section>
<section class="scene" id="s3" style="background:linear-gradient(170deg,#2a1a7a,#140f2e)">
 <div class="txt" style="top:300px" data-safe><div class="kicker">${htmlEscape(s.hook.title)}</div><div class="note" style="margin-top:12px">${htmlEscape(s.checked)}</div></div>
 <div style="position:absolute;top:560px;left:60px;right:60px" data-safe>${s.prices.map((item, index) => `<div class="row${index === 0 && s.prices.length > 1 ? ' low' : ''}" id="r${index}"><span class="m">${htmlEscape(item.label)}</span><span class="p" id="n${index}">0円</span></div>`).join('')}</div>
 ${s.prices.length === 1 ? `<div class="photo" id="p3" style="top:860px;width:460px;height:460px;margin-left:-230px;border-radius:36px;background-color:#fff;background-image:url('${photo}');box-shadow:0 20px 60px rgba(0,0,0,.45)"></div>` : ''}
 <div class="txt" style="top:${productReelVerdictTop(s)}px" data-safe><span class="verdict" id="v"${productReelVerdictTop(s) === 1300 && s.prices.length === 1 ? ' style="max-width:880px;font-size:100px"' : ''}>${htmlEscape(s.verdict)}</span></div></section>
<section class="scene" id="s4" style="background:#140f2e"><div class="txt" style="top:300px" data-safe><div class="kicker">${htmlEscape(s.proofLabel)}</div></div>
 <div class="proof" style="top:430px;height:1180px;background-image:url('${proof}')"></div></section>
<section class="scene" id="s5" style="background:linear-gradient(160deg,#6d4aff,#2a1a7a)"><div class="photo" style="top:300px;width:420px;height:420px;margin-left:-210px;background-image:url('${photo}')"></div>
 <div class="txt" style="top:750px" data-safe><div class="kicker" style="font-size:56px">${htmlEscape(s.ctaPrice)}</div><div class="title" style="font-size:88px;margin-top:24px">${s.cta.map(htmlEscape).join('<br>')}</div><span class="pill">hoshilu.app</span>
 <div class="kicker" style="margin-top:44px;font-size:56px;color:#fff;background:rgba(255,79,139,.9);border-radius:24px;padding:10px 26px;display:inline-block">${htmlEscape(s.save)}</div>
 <div class="note" style="margin-top:30px">価格は変わることがあります</div></div></section>
<script>
const D=${data};
const ease=(x)=>1-Math.pow(1-Math.min(1,Math.max(0,x)),3);
const fade=(t,a,b,f=.25)=>Math.max(0,Math.min(1,(t-a)/f,(b-t)/f));
const yen=(n)=>Math.round(n).toLocaleString('ja-JP')+'円';
// 注記は 1 行に収まるまで字を小さくする（値段の桁で長さが変わる。28px まで）
//（フォントを読んだ後に測るよう、最初の seek で 1 回だけ）
let fitted=false;const fitNote=()=>{fitted=true;const n=document.getElementById('pnt');if(n){let f=44;while(n.getBoundingClientRect().width>950&&f>28){f-=1;n.style.fontSize=f+'px';}}};
window.setAiBand=(on)=>document.body.classList.toggle('ai',Boolean(on));
window.seek=(t)=>{if(!fitted)fitNote();
  const P=D.actress?D.hook:4.5;
  const priceEnd=D.chart?D.cta-1:D.cta;
  const sc=D.actress?[['sa',0,D.hook],['s1',-9,-8],['s2',-9,-8],['s3',P,priceEnd],['s4',D.chart?priceEnd:-9,D.chart?D.cta:-8],['sc',D.cta,${REEL_SECONDS}.5],['s5',-9,-8]]:[['s1',0,2],['s2',2,4.5],['s3',P,priceEnd],['s4',D.chart?priceEnd:-9,D.chart?D.cta:-8],['s5',D.cta,${REEL_SECONDS}.5]];
  for(const [id,a,b] of sc){const el=document.getElementById(id);if(el)el.style.opacity=b<0?0:fade(t,a-(a?0.25:1),b+.25);}
  // AI 女優の部分（最初と最後）は、女優の映像に重ねる字幕だけにする（他の場面の背景が残ると透明でなくなる）
  if(D.actress){const only=t<D.hook?'sa':t>=D.cta?'sc':'';if(only)for(const [id] of sc){const el=document.getElementById(id);if(el&&id!==only)el.style.opacity=0;}}
  // 写真内の値段の注記は、写真が出ている間だけ（価格の記録のグラフの間は消す）
  const pn=document.getElementById('pn');if(pn){const s4=document.getElementById('s4');pn.style.opacity=1-Number(s4?s4.style.opacity||0:0);}
  const z=1+0.06*ease(t/2), r=Math.sin(t*3)*0.8;
  const p1=document.getElementById('p1');if(p1)p1.style.transform='scale('+z+') rotate('+r+'deg)';
  const p2=document.getElementById('p2');if(p2)p2.style.transform='scale('+(1+0.04*ease((t-2)/2.5))+')';
  const p3=document.getElementById('p3');if(p3){const k=ease((t-P-0.1)/.35);p3.style.opacity=k;p3.style.transform='scale('+(0.85+0.15*k)+')';}
  // 統括 12/18: 商品写真は 0.5 秒後に下から出す（最初の 1 秒は女優の顔と見出しが主役）
  const pa=document.getElementById('pa');if(pa){const k=ease((t-0.5)/.45);pa.style.opacity=k;pa.style.transform='translateY('+(420*(1-k))+'px) scale('+(1+0.03*Math.sin(t*2))+')';}
  [0,1].forEach((i)=>{const c=document.getElementById('f'+i);if(c){const k=ease((t-2.2-i*1)/.3);c.style.opacity=k;c.style.transform='translateY('+(40*(1-k))+'px) scale('+(0.9+0.1*k)+')';}});
  D.prices.forEach((p,i)=>{const k=ease((t-P+0.1-i*0.15)/.3);const n=document.getElementById('n'+i);n.textContent=yen(p.price*k);const row=document.getElementById('r'+i);row.style.opacity=Math.max(0,Math.min(1,(t-P+0.15-i*0.15)/.15));});
  const v=document.getElementById('v');const kv=ease((t-P-0.25)/.2);v.style.opacity=kv;v.style.transform='scale('+(0.6+0.4*kv+(kv>=1?0.04*Math.sin((t-P-0.45)*10):0))+')';
};
window.check=()=>{const bad=[];for(const n of document.querySelectorAll('[data-safe]')){const sc=n.closest('.scene');if(sc&&getComputedStyle(sc).opacity==='0')continue;
  for(const e of [n,...n.querySelectorAll('*')]){if(!e.textContent.trim())continue;const r=e.getBoundingClientRect();if(!r.width)continue;
   if(r.top<D.safe.top-1||r.bottom>D.safe.bottom+1||r.left<D.safe.left-1||r.right>D.safe.right+1||e.scrollWidth>e.clientWidth+2)bad.push((e.id||e.className||e.tagName)+':'+Math.round(r.top)+'-'+Math.round(r.bottom));}}return bad;};
</script></body></html>`;
}

// ---------- 2026-12-17 Threads にも同じ動画（受信箱 2026-12-17-cowork-product-reels-threads.md） ----------
// Instagram の 15 分後。文は短く、1 行目に結論。リンクは ASCII だけの /p/<id>（商品ページへ直行）。文末にアフィリエイトの一文。
export const THREADS_DISCLOSURE = '※リンク先にはアフィリエイト広告を含む場合があります。';
export function productReelThreadsPostId(date, rev = '') {
  return `${PRODUCT_REEL_CAMPAIGN}-threads-${String(date).replaceAll('-', '')}${revSuffix(rev)}`;
}
export function productReelThreadsLink(pick) {
  const id = productShortId(pick.record_key);
  if (!id) return '';
  const params = new URLSearchParams({ utm_source: 'threads', utm_medium: 'social', utm_campaign: PRODUCT_REEL_CAMPAIGN, utm_content: String(pick.date).replaceAll('-', '') });
  return `https://hoshilu.app/p/${id}?${params}`;
}
export function productReelThreadsCaption(pick) {
  const scenes = productReelScenes(pick);
  const two = scenes.prices.length > 1;
  const first = two
    ? `楽天市場とYahoo!ショッピングで${scenes.verdict.replace('の差', '差')}｜${scenes.hook.title}`
    : pick.type === 'price_drop' && dropLine(pick) ? `${scenes.hook.title}、${scenes.verdict}`
      : `${scenes.hook.title}、${scenes.prices[0].label}で${priceYen(scenes.prices[0].price)}`;
  return [first, `PR｜${scenes.prices.map((item) => `${item.label} ${priceYen(item.price)}`).join('／')}（${scenes.checked}）`, '今の値段と価格の記録はこちら（Amazonでも探せます）', THREADS_DISCLOSURE]
    .join('\n').replace(/最安値?/gu, '');
}
export function productReelThreadsInsertSql({ pick, mediaUrl, scheduledAt, now = new Date(), slotDate = pick.date, aiGenerated = false, rev = '' }) {
  const at = now.toISOString();
  const link = productReelThreadsLink(pick);
  return `INSERT OR IGNORE INTO social_post_queue
(post_id,platform,campaign_id,content_id,caption,link,media_url,scheduled_at,status,affiliate,external_post_id,last_error,approved_at,published_at,
 created_at,updated_at,platform_job_id,creative_asset_id,content_format,creative_policy,jst_publish_date,ai_generated,crosspost_group_id,media_urls)
VALUES (${sqlText(productReelThreadsPostId(slotDate, rev))},'THREADS',${sqlText(PRODUCT_REEL_CAMPAIGN)},${sqlText(`product-reel-${pick.source}-${String(pick.date).replaceAll('-', '')}`)},
 ${sqlText(aiGenerated ? productReelThreadsCaption(pick).replace(THREADS_DISCLOSURE, `※この動画はAI生成・AI加工映像です\n${THREADS_DISCLOSURE}`) : productReelThreadsCaption(pick))},${sqlText(link)},${sqlText(mediaUrl)},${sqlText(scheduledAt.toISOString())},'APPROVED',1,'','',${sqlText(at)},'',
 ${sqlText(at)},${sqlText(at)},'',${sqlText(`product-reel-pick:${pick.date}`)},'REEL',${sqlText(`auto_product_reel:${pick.source}`)},${sqlText(slotDate)},0,${sqlText(productReelPostId(slotDate, rev))},'');`;
}
