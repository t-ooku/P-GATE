// 2026-12-05 大隆さん「Amazon アフィリエイトで僕のこと稼がせて。君に全て自動で任せた」
// （docs/handoff/claude-inbox/2026-12-05-cowork-amazon-picks-instagram.md の 3・5・6 と追記 1・3）。
// Instagram の「◯◯に使える物、3 つ」カルーセル（5 枚・1080×1350）を 月・水・木・日 20:30 JST に自動で予約する。
// 2026-12-10: 火・金は自動リール（auto-runway-reel、20:15）の枠。同じ時間帯に Instagram の行があるとリールが
// AUTO_REEL_COMPETING_SLOT_PRECHECK で止まる（12/8 のリールが作られなかった）。大隆さん「リール動画制作が止まってると思う」。
// - 画像は毎日の撮影（scripts/build-social-screens.mjs → scripts/social-amazon-picks.mjs）が、先の投稿日の分を
//   public/social/screens/amazon-picks/<YYYYMMDD>/1〜5.jpg と manifest.json に作る（文字だけ。Amazon・楽天の商品写真やロゴは使わない）。
// - テーマは amazonPicksThemeFor（/picks/<日付> のページと同じ）。投稿の日のページ＝プロフィールのリンク先（/picks/latest）の中身。
// - 自動 QA を 1 つでも落ちたら積まない: 先頭の PR／アソシエイトの一文／書かない言葉（最安・底値・買い時・絶対・No.1・使ってみた 等）／
//   価格（円・¥）・割引率を書かない／コメント→DM の案内を書かない（追記 3 で取り消し）／ハッシュタグ 5 個まで／画像 5 枚／リンク。
// - 既存の行は変えない（INSERT OR IGNORE。決まった post_id で 1 日 1 本）。予約の 10 分前を過ぎた日は足さない。
// - リール（追記 1「うち 1 本は同じ内容のリール」）: 日曜の回は、撮影が同じ 5 枚から reel.mp4（9 秒・既存の音源・費用 0）を作れた時だけ
//   REEL で積む（manifest.reel）。作れなかった日はカルーセルのまま。最初は 12/20（12/13 は既にカルーセルで予約済み＝行は変えない）。
// - 1 行目は「PR｜◯◯に使える物、3 つ」。Creators API が使えない間（アソシエイト未承認）はリンク先の主な商品が楽天なので
//   「Amazon で見つけた」とは書かない（ページと食い違わせない）。

import { normalizeSocialPost } from './social-publisher.mjs';
import { AMAZON_ASSOCIATE_NOTE, AMAZON_PICKS_FIRST_DATE, amazonPicksThemeFor } from './amazon-picks-page.mjs';

const JST_OFFSET_MS = 9 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export const AMAZON_PICKS_IG = Object.freeze({
  campaign_id: 'amazon_picks_instagram',
  weekdays: Object.freeze([1, 3, 4, 0]), // 月・水・木・日（JST）。火・金はリールの枠なので使わない
  publish_utc: '11:30', // 20:30 JST
  slides: 5,
  dir: 'amazon-picks',
  lookahead_days: 8,
  reel_weekday: 0, // 日（JST）
  reel_from: '20261220',
  reel_file: 'reel.mp4'
});

// その日の回をリールにするか（曜日と開始日だけで決める。動画ができたかは manifest で見る）。
export function isAmazonPicksReelDay(dateKey) {
  if (!/^\d{8}$/u.test(String(dateKey || '')) || dateKey < AMAZON_PICKS_IG.reel_from) return false;
  const d = new Date(Date.UTC(Number(dateKey.slice(0, 4)), Number(dateKey.slice(4, 6)) - 1, Number(dateKey.slice(6, 8))));
  return d.getUTCDay() === AMAZON_PICKS_IG.reel_weekday;
}

export function amazonPicksReelUrl(dateKey) {
  return `https://hoshilu.app/social/screens/${AMAZON_PICKS_IG.dir}/${dateKey}/${AMAZON_PICKS_IG.reel_file}`;
}

// 書かない言葉（体験・断定・最安の主張）。価格と割引率も書かない（時刻つきで書けないため。値段はリンク先で）。
export const AMAZON_PICKS_IG_BANNED = /最安|底値|買い時|絶対|No\.?\s*1|ナンバーワン|１位|1位|使ってみた|使ってみて|愛用|激安|最高/iu;
const PRICE_OR_RATE = /[¥￥]\s?\d|\d[\d,]*\s?円|\d+\s?[%％]|割引|OFF/iu;

// 検索語 → 画像に出す短い名前と、使う場面の一言（体験・効果の断定は書かない。15〜24 文字程度）。
export const AMAZON_PICKS_ITEM_COPY = Object.freeze({
  '着る毛布': { label: '着る毛布', line: 'ソファから動きたくない夜に' },
  '卓上加湿器': { label: '卓上加湿器', line: '朝起きたら喉カラカラ…な人に' },
  '電気 ひざ掛け 充電式': { label: '充電式ひざ掛け', line: 'コンセントが遠い席でもぬくぬく' },
  'ハンドクリーム ミニ': { label: 'ミニハンドクリーム', line: 'ポーチに入れても邪魔にならない' },
  'モバイルバッテリー 薄型': { label: '薄型モバイルバッテリー', line: '充電が切れそうな帰り道に' },
  'ワイヤレスイヤホン ノイズキャンセリング': { label: 'ノイキャンイヤホン', line: '電車の音を小さくしたい日に' },
  '入浴剤 ギフト': { label: '入浴剤ギフト', line: '気をつかわせない小さなお礼に' },
  'ハンドクリーム ギフトセット': { label: 'ハンドクリームのセット', line: '何人かに配りたい時に' },
  'ホットアイマスク 充電式': { label: '充電式ホットアイマスク', line: '画面を見すぎた日の夜に' },
  'リップバーム 保湿': { label: 'リップバーム', line: '暖房の部屋で唇がカサつく人に' },
  'ボディクリーム 保湿': { label: 'ボディクリーム', line: 'お風呂上がりの乾燥が気になる人に' },
  'スチーマー 美顔器': { label: 'スチーマー', line: '寝る前のスキンケアの時間に' },
  'ルームソックス もこもこ': { label: 'もこもこルームソックス', line: 'フローリングが冷たい朝に' },
  'ルームシューズ あったか': { label: 'あったかルームシューズ', line: '足元から冷える部屋に' },
  '電熱インソール': { label: '電熱インソール', line: '外で待つ時間が長い日に' },
  'タンブラー 保温 蓋付き': { label: '蓋付き保温タンブラー', line: 'デスクで飲み物が冷めがちな人に' },
  'ホットアイマスク': { label: 'ホットアイマスク', line: '画面を見すぎた日の夜に' },
  'ネックマッサージャー': { label: 'ネックマッサージャー', line: '肩まわりがガチガチな日に' },
  '韓国 リップティント': { label: '韓国リップティント', line: 'マスクを外す日の血色に' },
  '韓国 クッションファンデ': { label: '韓国クッションファンデ', line: '朝のメイクを短くしたい人に' },
  'ヘアオイル 韓国': { label: '韓国ヘアオイル', line: '乾燥で広がる髪が気になる人に' },
  'ヘアオイル': { label: 'ヘアオイル', line: '乾燥で広がる髪が気になる人に' },
  'リップバーム': { label: 'リップバーム', line: '暖房の部屋で唇がカサつく人に' },
  'ドライヤー 速乾': { label: '速乾ドライヤー', line: '冬の朝、髪を早く乾かしたい人に' },
  'スマホ対応 手袋': { label: 'スマホ対応手袋', line: '手袋のまま地図を見たい日に' },
  'ニット帽 韓国': { label: '韓国っぽいニット帽', line: '寒い日のおでかけコーデに' },
  '充電式 カイロ': { label: '充電式カイロ', line: '使い捨てを買い忘れがちな人に' },
  'スマホ ショルダーストラップ': { label: 'スマホショルダー', line: '両手を空けて歩きたい日に' },
  'ミニ財布 レディース': { label: 'ミニ財布', line: '小さいバッグの日に' },
  'ショルダーバッグ 小さめ': { label: '小さめショルダー', line: '荷物が少ない日のおでかけに' },
  'アロマ 加湿器 小型': { label: '小型アロマ加湿器', line: '寝る前に部屋を整えたい人に' },
  'スニーカー 防水スプレー': { label: '防水スプレー', line: '雨や雪の日に出かける前に' },
  'スニーカー クリーナー': { label: 'スニーカークリーナー', line: '白スニの汚れが気になる人に' },
  'スニーカー レディース': { label: 'レディーススニーカー', line: 'たくさん歩く日の足元に' },
  'ヘアブラシ 静電気': { label: '静電気対策ブラシ', line: 'ニットを脱ぐたび髪が広がる人に' },
  '歯ブラシ やわらかめ': { label: 'やわらかめ歯ブラシ', line: '毎日の歯みがきを見直したい人に' },
  'デンタルフロス': { label: 'デンタルフロス', line: '歯みがきのあとにもう一手間' },
  '電動歯ブラシ 音波': { label: '音波電動歯ブラシ', line: '歯みがきを習慣にしたい人に' },
  '裏起毛 レギンス': { label: '裏起毛レギンス', line: 'スカートの日の足元の寒さに' },
  'ワイヤレスイヤホン': { label: 'ワイヤレスイヤホン', line: '通勤の時間を好きな音で' }
});

export function amazonPicksItemCopy(query, scene = '') {
  const known = AMAZON_PICKS_ITEM_COPY[query];
  if (known) return known;
  const label = String(query || '').split(/\s+/u)[0] || String(query || '');
  return { label, line: scene ? `${scene}にあると助かる` : 'あると助かる' };
}

function pad(value) { return String(value).padStart(2, '0'); }

export function amazonPicksIgDateKeys(now = new Date(), days = AMAZON_PICKS_IG.lookahead_days) {
  const start = new Date(now.getTime() + JST_OFFSET_MS);
  start.setUTCHours(0, 0, 0, 0);
  const keys = [];
  for (let offset = 0; offset < days; offset += 1) {
    const d = new Date(start.getTime() + offset * DAY_MS);
    if (!AMAZON_PICKS_IG.weekdays.includes(d.getUTCDay())) continue;
    const key = `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}`;
    if (key < AMAZON_PICKS_FIRST_DATE) continue;
    keys.push(key);
  }
  return keys;
}

// 画像 5 枚の中身（撮影側のスクリプトと Worker の両方で使う）。
export function amazonPicksSlides(dateKey) {
  const theme = amazonPicksThemeFor(dateKey);
  if (!theme) return null;
  const items = theme.queries.slice(0, 3).map((query) => ({ query, ...amazonPicksItemCopy(query, theme.scene) }));
  return {
    theme_id: theme.id,
    scene: theme.scene,
    title: `${theme.scene}に使える物、3 つ`,
    items,
    end_line: 'リンクはプロフィールから',
    note: AMAZON_ASSOCIATE_NOTE
  };
}

const SCENE_TAGS = Object.freeze({
  'solo-winter': '#一人暮らし', 'commute-bag': '#通勤バッグの中身', 'xmas-petit-gift': '#プチギフト', 'dry-skin': '#乾燥対策',
  'cold-feet': '#冷え対策', 'desk-work': '#デスク周り', 'korean-cosme': '#韓国コスメ', 'morning-routine': '#朝の支度',
  'outing-cold': '#冬のおでかけ', 'small-bag': '#ミニバッグ', 'night-relax': '#夜のリラックス', 'sneaker-care': '#スニーカー',
  'new-year-change': '#新年', 'study-room': '#おうち時間', 'hair-care': '#ヘアケア', 'teeth-care': '#歯みがき',
  'commute-train': '#通勤', 'skirt-day': '#冬コーデ', 'gift-her': '#プチギフト', 'phone-life': '#スマホ'
});

export function amazonPicksInstagramCaption(dateKey) {
  const slides = amazonPicksSlides(dateKey);
  if (!slides) return '';
  const names = slides.items.map((item, index) => `${index + 1}. ${item.label}（${item.line}）`);
  return [
    `PR｜${slides.scene}に使える物、3 つ`,
    'これ地味に助かるやつ、3 つ集めました。',
    '',
    ...names,
    '',
    '今の値段と詳しいことは、リンク先のページで見てね（値段は変わります）。',
    'リンクはプロフィールから👆',
    'どれが気になる？コメントで教えてね。',
    '',
    AMAZON_ASSOCIATE_NOTE,
    `#PR #Amazon #HOSHILU ${SCENE_TAGS[slides.theme_id] || '#暮らし'}`
  ].join('\n');
}

export function amazonPicksInstagramMediaUrls(dateKey, count = AMAZON_PICKS_IG.slides) {
  return Array.from({ length: count }, (_, index) => `https://hoshilu.app/social/screens/${AMAZON_PICKS_IG.dir}/${dateKey}/${index + 1}.jpg`);
}

export function amazonPicksInstagramLink(dateKey) {
  const url = new URL(`/picks/${dateKey}`, 'https://hoshilu.app/');
  url.searchParams.set('utm_source', 'instagram');
  url.searchParams.set('utm_medium', 'social');
  url.searchParams.set('utm_campaign', 'amazon_picks');
  url.searchParams.set('utm_content', `ig_${dateKey}`);
  return url.toString();
}

export function amazonPicksInstagramScheduledAt(dateKey) {
  return `${dateKey.slice(0, 4)}-${dateKey.slice(4, 6)}-${dateKey.slice(6, 8)}T${AMAZON_PICKS_IG.publish_utc}:00.000Z`;
}

export function buildAmazonPicksInstagramPost(dateKey, { reel = false } = {}) {
  const slides = amazonPicksSlides(dateKey);
  if (!slides) return null;
  const asReel = Boolean(reel) && isAmazonPicksReelDay(dateKey);
  return normalizeSocialPost({
    post_id: `hoshilu-instagram-amazon-picks-${dateKey}`,
    platform: 'INSTAGRAM',
    campaign_id: AMAZON_PICKS_IG.campaign_id,
    content_id: `amazon-picks-${slides.theme_id}`,
    caption: amazonPicksInstagramCaption(dateKey),
    link: amazonPicksInstagramLink(dateKey),
    media_url: asReel ? amazonPicksReelUrl(dateKey) : '',
    media_urls: asReel ? [] : amazonPicksInstagramMediaUrls(dateKey),
    scheduled_at: amazonPicksInstagramScheduledAt(dateKey),
    status: 'APPROVED',
    content_format: asReel ? 'REEL' : 'IMAGE',
    affiliate: true
  });
}

function mediaList(post) {
  if (Array.isArray(post?.media_urls)) return post.media_urls;
  try { const parsed = JSON.parse(post?.media_urls || '[]'); return Array.isArray(parsed) ? parsed : []; } catch { return []; }
}

// 自動 QA。戻り値は落ちた理由の配列（空なら合格）。
export function amazonPicksInstagramQa(post, dateKey) {
  const reasons = [];
  const caption = String(post?.caption || '');
  if (!/^PR\s*[|｜]/u.test(caption)) reasons.push('PR_LABEL_MISSING');
  if (!caption.includes(AMAZON_ASSOCIATE_NOTE)) reasons.push('ASSOCIATE_NOTE_MISSING');
  if (AMAZON_PICKS_IG_BANNED.test(caption)) reasons.push('BANNED_WORD');
  if (PRICE_OR_RATE.test(caption)) reasons.push('PRICE_OR_RATE_IN_CAPTION');
  if (/ほしい.{0,10}(?:コメント|DM)|DM で送/u.test(caption)) reasons.push('COMMENT_DM_NOT_ALLOWED');
  if (!caption.includes('プロフィール')) reasons.push('PROFILE_LINK_LINE_MISSING');
  const tags = caption.match(/#[\p{L}\p{N}_ー]+/gu) || [];
  if (tags.length > 5) reasons.push('TOO_MANY_HASHTAGS');
  const media = mediaList(post);
  const prefix = `https://hoshilu.app/social/screens/${AMAZON_PICKS_IG.dir}/${dateKey}/`;
  if (post?.content_format === 'REEL') {
    if (!isAmazonPicksReelDay(dateKey) || post?.media_url !== amazonPicksReelUrl(dateKey) || media.length) reasons.push('MEDIA_INVALID');
  } else if (post?.media_url || media.length !== AMAZON_PICKS_IG.slides || media.some((url) => !String(url).startsWith(prefix))) reasons.push('MEDIA_INVALID');
  try {
    const link = new URL(post?.link || '');
    if (link.hostname !== 'hoshilu.app' || link.pathname !== `/picks/${dateKey}` || link.searchParams.get('utm_campaign') !== 'amazon_picks') reasons.push('LINK_INVALID');
  } catch { reasons.push('LINK_INVALID'); }
  if (post?.scheduled_at !== amazonPicksInstagramScheduledAt(dateKey)) reasons.push('SCHEDULE_INVALID');
  return reasons;
}

export async function loadAmazonPicksManifest(env, dateKey) {
  if (!env?.ASSETS?.fetch) return null;
  try {
    const response = await env.ASSETS.fetch(new Request(`https://hoshilu.app/social/screens/${AMAZON_PICKS_IG.dir}/${dateKey}/manifest.json`));
    if (!response.ok) return null;
    return await response.json();
  } catch {
    return null;
  }
}

export async function seedAmazonPicksInstagram(env, now = new Date()) {
  if (!env?.PRODUCT_DB || env.AMAZON_PICKS_INSTAGRAM_ENABLED === 'false') return { enabled: false, inserted: 0 };
  const results = [];
  let inserted = 0;
  for (const dateKey of amazonPicksIgDateKeys(now)) {
    const scheduledAt = amazonPicksInstagramScheduledAt(dateKey);
    // 予約の 10 分前を過ぎた日は足さない（遅れて急に出さない）
    if (now.getTime() > Date.parse(scheduledAt) - 10 * 60 * 1000) { results.push({ date: dateKey, reason: 'too_late' }); continue; }
    const manifest = await loadAmazonPicksManifest(env, dateKey);
    const slides = amazonPicksSlides(dateKey);
    if (!manifest || !Array.isArray(manifest.files) || manifest.files.length !== AMAZON_PICKS_IG.slides) { results.push({ date: dateKey, reason: 'no_images' }); continue; }
    if (manifest.theme_id !== slides?.theme_id) { results.push({ date: dateKey, reason: 'theme_mismatch' }); continue; }
    const reel = isAmazonPicksReelDay(dateKey) && manifest.reel === AMAZON_PICKS_IG.reel_file;
    const post = buildAmazonPicksInstagramPost(dateKey, { reel });
    const qa = amazonPicksInstagramQa(post, dateKey);
    if (qa.length) { results.push({ date: dateKey, reason: `qa:${qa.join(',')}` }); continue; }
    const at = now.toISOString();
    const jstDate = `${dateKey.slice(0, 4)}-${dateKey.slice(4, 6)}-${dateKey.slice(6, 8)}`;
    const result = await env.PRODUCT_DB.prepare(`INSERT OR IGNORE INTO social_post_queue
        (post_id,platform,campaign_id,content_id,caption,link,media_url,scheduled_at,status,affiliate,external_post_id,last_error,approved_at,published_at,
         created_at,updated_at,platform_job_id,creative_asset_id,content_format,creative_policy,jst_publish_date,ai_generated,crosspost_group_id,media_urls)
        VALUES (?1,'INSTAGRAM',?2,?3,?4,?5,?10,?6,'APPROVED',1,'','',?7,'',?7,?7,'','',?11,'',?8,0,'',?9)`)
      .bind(post.post_id, post.campaign_id, post.content_id, post.caption, post.link, scheduledAt, at, jstDate,
        reel ? '' : (Array.isArray(post.media_urls) ? JSON.stringify(post.media_urls) : String(post.media_urls || '')),
        reel ? post.media_url : '', reel ? 'REEL' : 'IMAGE').run();
    const changes = Number(result?.meta?.changes || 0);
    inserted += changes;
    results.push({ date: dateKey, post_id: post.post_id, inserted: changes, format: reel ? 'REEL' : 'IMAGE' });
  }
  return { enabled: true, inserted, results };
}
