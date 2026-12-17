// 商品紹介リール（scripts/product-reel.mjs）の文字・枠・SQL を作る部分（テストできるように分けた）。
// 受信箱 docs/handoff/claude-inbox/2026-12-17-cowork-auto-product-reels.md・統括の修正（12/17）に合わせる:
// - 毎日 12:15 JST（03:15Z）。前後 30 分に既存の Instagram 行がある日は 12:45（03:45Z）
// - キャプションの先頭は「PR｜」。「最安」「最安値」と断定しない・#最安値 は使わない。送料は比べない（「送料別」）
// - 楽天市場・Yahoo!ショッピングは文字の名前で出してよい（12/17〜。ロゴは使わない・公式に見せない）
// - 体験・効能は言わない（価格と買える場所だけ）。数字は D1 の実測・公式 API の値だけ

export const PRODUCT_REEL_CAMPAIGN = 'hoshilu-product-reel';
export const SLOT_UTC = Object.freeze({ primary: '03:15', fallback: '03:45' });

const yen = (n) => `${Math.round(Number(n) || 0).toLocaleString('ja-JP')}円`;
const md = (date) => { const [, m, d] = String(date).split('-'); return `${Number(m)}/${Number(d)}`; };

// 店が付けた商品名から、飾り（【】［］★…）と「最安」系の言葉を外して短くする
export function shortProductName(name, max = 32) {
  let text = String(name || '').normalize('NFKC')
    .replace(/【[^】]*】|\[[^\]]*\]|［[^］]*］|＜[^＞]*＞|<[^>]*>|★[^★]*★|☆[^☆]*☆|◆[^◆]*◆/gu, ' ')
    .replace(/最安値?(?:挑戦|保証)?|激安|送料無料|ポイント\d+倍|クーポン\S*|あす楽|楽天\d+位|楽天ランキング\S*|ランキング\d+位/gu, ' ')
    .replace(/\s+/gu, ' ').trim();
  if (text.length > max) text = `${text.slice(0, max).replace(/\s+\S*$/u, '').trim() || text.slice(0, max)}…`;
  return text;
}

// 値下がりの言い方（記録した最高値と今の価格の差。記録が 2 日以上ある時だけ）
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
    `${pick.marketplace_label}で ${yen(pick.price)}（${md(pick.checked_on || pick.date)} HOSHILU 確認・送料別）`,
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
    { kicker: 'PR｜いま売れている商品', title: shortProductName(pick.product_name, 30), sub: `${pick.marketplace_label}で ${yen(pick.price)}`, note: `${md(pick.checked_on || pick.date)} HOSHILU 確認・送料別` },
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

export function productReelPostId(date) {
  return `${PRODUCT_REEL_CAMPAIGN}-instagram-${String(date).replaceAll('-', '')}`;
}

export function productReelLink(pick) {
  const url = new URL(`https://hoshilu.app${pick.product_path}`);
  url.searchParams.set('utm_source', 'instagram');
  url.searchParams.set('utm_medium', 'reel');
  url.searchParams.set('utm_campaign', PRODUCT_REEL_CAMPAIGN);
  url.searchParams.set('utm_content', String(pick.date).replaceAll('-', ''));
  return url.toString();
}

export function productReelInsertSql({ pick, mediaUrl, scheduledAt, caption, now = new Date() }) {
  const at = now.toISOString();
  return `INSERT OR IGNORE INTO social_post_queue
(post_id,platform,campaign_id,content_id,caption,link,media_url,scheduled_at,status,affiliate,external_post_id,last_error,approved_at,published_at,
 created_at,updated_at,platform_job_id,creative_asset_id,content_format,creative_policy,jst_publish_date,ai_generated,crosspost_group_id,media_urls)
VALUES (${sqlText(productReelPostId(pick.date))},'INSTAGRAM',${sqlText(PRODUCT_REEL_CAMPAIGN)},${sqlText(`product-reel-${pick.source}-${String(pick.date).replaceAll('-', '')}`)},
 ${sqlText(caption)},${sqlText(productReelLink(pick))},${sqlText(mediaUrl)},${sqlText(scheduledAt.toISOString())},'APPROVED',1,'','',${sqlText(at)},'',
 ${sqlText(at)},${sqlText(at)},'','','REEL',${sqlText(`auto_product_reel:${pick.source}`)},${sqlText(pick.date)},0,'','');`;
}

export function picksSyncSql(picks, now = new Date()) {
  const json = JSON.stringify(Array.isArray(picks) ? picks : []);
  const at = now.toISOString();
  return `INSERT INTO marketplace_ranking_cache(marketplace_id,category_id,ranking_type,payload_json,expires_at,updated_at)
VALUES ('HOSHILU','product_picks','PICKS',${sqlText(json)},'2099-12-31T00:00:00.000Z',${sqlText(at)})
ON CONFLICT(marketplace_id,category_id,ranking_type) DO UPDATE SET payload_json=excluded.payload_json,expires_at=excluded.expires_at,updated_at=excluded.updated_at;`;
}

// 出した指名の行に posted_at を書く（行は消さない）
export function markPickPosted(picks, pick) {
  return (Array.isArray(picks) ? picks : []).map((entry) => {
    const ref = String(entry?.url || entry?.query || '').trim().slice(0, 200);
    return ref && ref === pick.pick_ref && !entry.posted_at
      ? { ...entry, posted_at: pick.date, record_key: pick.record_key }
      : entry;
  });
}
