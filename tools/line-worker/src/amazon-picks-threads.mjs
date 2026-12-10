// 2026-12-05 大隆さん「Amazon アフィリエイトで僕のこと稼がせて。君に全て自動で任せた」
// （docs/handoff/claude-inbox/2026-12-05-cowork-amazon-picks-instagram.md、追記 1・4）。
// Threads に毎日 21:30 JST、Amazon で探しやすい物を 1 つ紹介する（1 商品 1 投稿、くだけた 1〜2 行＋PR）。
// - 12/5〜12/11 は Cowork が D1 に手で 7 本入れた。自動はその続きの 12/12 分から（同じ post_id の形・同じ campaign）。
// - リンクは短い検索リンク /s/<id>（Worker が /?q= へ 302）。publisher はホシルのリンクしか通さない。開くと検索され、Amazon は /go でタグ hoshilu00-22。
// - affiliate=1（publisher がアフィリエイト表記を付ける）。本文の先頭は必ず「PR｜」。
// - 書かないこと: 最安・底値・買い時・絶対・No.1・使ってみた（体験）・価格・割引率・ランキング・口コミの件数。
//   amazonPicksThreadsQa で 1 つでも落ちた投稿は積まない。
// - X は 10/10 から停止中なので作らない。

export const AMAZON_PICKS_THREADS_CAMPAIGN_ID = 'amazon_picks_threads';
export const AMAZON_PICKS_THREADS_FROM = '2026-12-12';
const POST_ID_PREFIX = 'hoshilu-threads-amazon-picks-';
const SLOT = Object.freeze({ hour: 21, minute: 30 });
const JST_OFFSET_MS = 9 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export const AMAZON_PICKS_BANNED = /最安|底値|買い時|絶対|No\.?\s*1|ナンバーワン|１位|1位|使ってみた|使ってみて|愛用|リピ買い|激安|\d+\s*%\s*(?:OFF|オフ)|[¥￥]\s*\d|\d[\d,]*\s*円/iu;

// from/to は MM-DD（年をまたぐ期間は from > to）。無指定は通年（冬の間）。
// high: 単価の高い物（家電小物・美容家電・バッグ）。3 本に 1 本は入るよう並べている。
export const AMAZON_PICKS_THREADS_THEMES = Object.freeze([
  { id: 'heated-insole', query: '電熱インソール', caption: '通勤の足先、冷えすぎてない？🥶 電熱インソール、モールごとに見比べられるよ👇' },
  { id: 'xmas-gift-bath', query: '入浴剤 ギフト', caption: 'ちょっとしたお礼に、入浴剤のギフトって外さないやつ🛁 まとめて見てみて👇', to: '12-24' },
  { id: 'hair-dryer', query: 'ドライヤー 速乾', caption: '冬の朝、髪乾かすの寒くて無理な人へ💨 速乾ドライヤー、一気に見比べよ👇', high: true },
  { id: 'fleece-socks', query: 'ルームソックス もこもこ', caption: '床が冷たい季節、これないと無理🧦 もこもこルームソックス、まとめて探せるよ👇' },
  { id: 'lip-balm', query: 'リップバーム 保湿', caption: '冬の唇カサカサ問題💋 リップバーム、どこで買うか迷ったらここで並べて見て👇' },
  { id: 'mini-backpack', query: 'ミニリュック レディース', caption: '荷物少ない日はこれくらいがちょうどいい🎒 ミニリュック、モールごとに見比べてから選ぼ👇', high: true },
  { id: 'hot-eye-mask', query: 'ホットアイマスク', caption: 'スマホ見すぎた日の夜に😴 ホットアイマスク、使い捨てと充電式どっちも探せるよ👇' },
  { id: 'touch-gloves', query: 'スマホ対応 手袋', caption: '手袋はずさずにスマホいじりたい人🧤 スマホ対応の手袋、まとめて見られるよ👇' },
  { id: 'xmas-gift-cosme', query: 'コスメ ギフトセット', caption: 'クリスマスのプチギフト、まだの人🎄 コスメのギフトセット、モールごとに見比べよ👇', to: '12-24' },
  { id: 'facial-steamer', query: 'スチーマー 美顔器', caption: '乾燥する部屋で肌がつっぱる人へ✨ スチーマー、買う前に置き場所のサイズだけ見て👇', high: true },
  { id: 'room-shoes', query: 'ルームシューズ あったか', caption: '在宅の足元、寒すぎ問題の答えのひとつ👣 あったかルームシューズ、まとめて探せるよ👇' },
  { id: 'cushion-foundation', query: '韓国 クッションファンデ', caption: '冬のメイク、乾燥でヨレる人💄 韓国のクッションファンデ、値段まとめて見てみて👇' },
  { id: 'usb-hand-warmer', query: '充電式 カイロ', caption: '使い捨てカイロ、毎日買うの地味にめんどい人🔥 充電式カイロ、一気に見比べられるよ👇', high: true },
  { id: 'shoulder-bag', query: 'ショルダーバッグ 小さめ', caption: '冬のコートにも合わせやすい小さめショルダー👜 気になるのあったら並べて見て👇', high: true },
  { id: 'humidifier-aroma', query: 'アロマ 加湿器 小型', caption: '部屋カラカラ＋いい匂いにしたい欲張りな人🌿 小さいアロマ加湿器、まとめて探せるよ👇' },
  { id: 'body-cream', query: 'ボディクリーム 保湿', caption: 'お風呂上がりの粉ふき肌、冬あるある🫧 ボディクリーム、モールごとに見比べよ👇' },
  { id: 'new-year-wallet', query: 'ミニ財布 レディース', caption: '年明けに財布かえたい派の人👛 ミニ財布、気になるのあったら値段まとめて見てみて👇', from: '12-20', to: '01-15', high: true },
  { id: 'neck-massager', query: 'ネックマッサージャー', caption: 'デスクワークで首ガチガチな人🙆 ネックマッサージャー、買う前に重さだけ見ておいて👇', high: true },
  { id: 'knit-beanie', query: 'ニット帽 韓国', caption: '寒い日もかわいくいたい🧶 韓国っぽいニット帽、まとめて探せるよ👇' },
  { id: 'phone-strap', query: 'スマホ ショルダーストラップ', caption: '冬は手がふさがりがち📱 スマホのショルダーストラップ、地味に助かるやつ👇' },
  { id: 'hair-oil', query: 'ヘアオイル 韓国', caption: '静電気で髪バチバチの季節⚡ 韓国のヘアオイル、値段まとめて見比べよ👇' },
  { id: 'wearable-blanket', query: '着る毛布', caption: '暖房つけるほどじゃない夜に🛋️ 着る毛布、モールごとに見比べられるよ👇' },
  { id: 'wireless-earbuds', query: 'ワイヤレスイヤホン ノイズキャンセリング', caption: '通勤の電車、音を消したい人へ🎧 ノイキャンのイヤホン、一気に見比べよ👇', high: true },
  { id: 'thermo-tumbler', query: 'タンブラー 保温 蓋付き', caption: 'あったかい飲み物、すぐ冷めちゃう問題☕ 蓋付きの保温タンブラー、まとめて探せるよ👇' },
  { id: 'hand-cream-mini', query: 'ハンドクリーム ミニ', caption: 'バッグに1本入れとくと地味に助かる🧴 ミニのハンドクリーム、値段まとめて見て👇' },
  { id: 'fleece-leggings', query: '裏起毛 レギンス', caption: 'スカートの日の寒さ対策、これでいける🦵 裏起毛レギンス、モールごとに見比べよ👇' },
  { id: 'cordless-lap-blanket', query: '電気 ひざ掛け 充電式', caption: 'コードなしで使えるひざ掛けって便利😌 充電式の電気ひざ掛け、まとめて探せるよ👇', high: true },
  { id: 'electric-toothbrush', query: '電動歯ブラシ 音波', caption: '年末に歯ブラシ新しくしたい人🪥 電動歯ブラシ、替えブラシもいっしょに見ておくと安心👇', high: true },
  { id: 'sneaker-cleaner', query: 'スニーカー クリーナー', caption: '雪と泥でスニーカー汚れがちな季節👟 クリーナー、どこで買うか迷ったら並べて見て👇' },
  // 2026-12-10 大隆さん「そうしよう」（楽天で 6〜7 万円の買い物が 1 件出た＝高い物は 1 件の報酬が大きい）: 単価の高い物を足す。
  { id: 'air-purifier', query: '空気清浄機 小型', caption: '乾燥と花粉の季節が来る前に🌬️ 部屋に置ける小さい空気清浄機、まとめて見比べよ👇', high: true },
  { id: 'hair-iron', query: 'ヘアアイロン ストレート', caption: '冬の静電気で髪まとまらない人へ✨ ストレートのヘアアイロン、モールごとに並べて見て👇', high: true },
  { id: 'smart-watch', query: 'スマートウォッチ', caption: '通知も歩数も手首でサッと見たい人⌚ スマートウォッチ、一気に見比べよ👇', high: true },
  { id: 'robot-cleaner', query: 'ロボット掃除機', caption: '年末の大掃除、ちょっと楽したい人🧹 ロボット掃除機、買う前に部屋の段差だけ見ておいて👇', high: true },
  { id: 'mobile-projector', query: 'モバイルプロジェクター', caption: '冬のおうち時間、壁で映画見たい人🎬 小さいプロジェクター、まとめて探せるよ👇', high: true },
  { id: 'coffee-maker', query: 'コーヒーメーカー 全自動', caption: '寒い朝のコーヒー、豆から自動で淹れたい人☕ 全自動コーヒーメーカー、並べて見て👇', high: true },
  { id: 'ceramic-heater', query: 'セラミックヒーター 小型', caption: '脱衣所とトイレが寒すぎ問題🥶 小さいセラミックヒーター、モールごとに見比べよ👇', high: true },
  { id: 'xmas-gift-perfume', query: '香水 ギフト', caption: 'クリスマスに香りを贈りたい人🎁 香水のギフト、モールごとに見比べてから選ぼ👇', to: '12-24', high: true },
  { id: 'bluetooth-speaker', query: 'Bluetoothスピーカー 防水', caption: 'お風呂で音楽聴きたい派の人🛁 防水のBluetoothスピーカー、一気に見比べよ👇', high: true },
  { id: 'leather-tote', query: 'トートバッグ 本革 レディース', caption: '通勤バッグ、そろそろ替えたい人👜 本革のトートバッグ、気になるのあったら並べて見て👇', high: true }
]);

const pad = (value) => String(value).padStart(2, '0');

function jstParts(date) {
  const shifted = new Date(date.getTime() + JST_OFFSET_MS);
  return { year: shifted.getUTCFullYear(), month: shifted.getUTCMonth() + 1, day: shifted.getUTCDate() };
}

function inSeason(theme, mmdd) {
  const from = theme.from || '01-01';
  const to = theme.to || '12-31';
  return from <= to ? (mmdd >= from && mmdd <= to) : (mmdd >= from || mmdd <= to);
}

export function amazonPicksThreadsThemesFor(key) {
  const mmdd = key.slice(5);
  return AMAZON_PICKS_THREADS_THEMES.filter((theme) => inSeason(theme, mmdd));
}

// 2026-12-05 Threads が日本語の ?q= 付きリンクを「invalid link attachment」で拒否した（12/5 21:30 の 1 本目が FAILED）。
// また人がトップから自分で検索するのは 1 日 0〜2 件だけ。そこで ASCII だけの短いリンク /s/<id> にし、
// Worker が /?q=<言葉> へ 302 して、押すだけで検索結果まで開くようにする（大隆さん「そうして」）。
// 12/5〜12/11 に Cowork が手で入れた 7 本の言葉もここに置く（同じ /s/<id> で開けるように）。
export const AMAZON_PICKS_MANUAL_SEARCHES = Object.freeze({
  neckwarmer: 'ネックウォーマー',
  'desk-humidifier': '卓上加湿器',
  'thin-battery': 'モバイルバッテリー 薄型',
  blanket: '電気毛布 ひざ掛け',
  'lip-tint': '韓国 リップティント',
  'waterproof-spray': '防水スプレー スニーカー',
  'hand-cream-gift': 'ハンドクリーム ギフトセット'
});

const SHORT_SEARCH_SLUG = /^[a-z0-9-]{1,40}$/u;

export function amazonPicksSearchQuery(slug) {
  const id = String(slug || '');
  if (!SHORT_SEARCH_SLUG.test(id)) return '';
  if (Object.hasOwn(AMAZON_PICKS_MANUAL_SEARCHES, id)) return AMAZON_PICKS_MANUAL_SEARCHES[id];
  return AMAZON_PICKS_THREADS_THEMES.find((theme) => theme.id === id)?.query || '';
}

// GET /s/<id>?utm_...: 知っている id なら /?q=<言葉>&utm_... へ 302（utm_* だけ引き継ぐ）。知らない id はトップへ。
export function shortSearchRedirect(requestUrl) {
  const url = new URL(requestUrl);
  const slug = url.pathname.slice('/s/'.length); // ASCII の id だけ（%エンコードは知らない id 扱い）
  const query = amazonPicksSearchQuery(slug);
  const target = new URL('/', url.origin);
  if (query) target.searchParams.set('q', query);
  for (const [key, value] of url.searchParams) {
    if (/^utm_(?:source|medium|campaign|content)$/u.test(key)) target.searchParams.set(key, value.slice(0, 120));
  }
  // 2026-12-07: 点検で /s/ を開く時の ?qa=1 も引き継ぐ（KPI から QA として外れる）。
  if (url.searchParams.get('qa') === '1') target.searchParams.set('qa', '1');
  return Response.redirect(target.toString(), 302);
}

export function amazonPicksThreadsLink(theme, key) {
  const params = new URLSearchParams({
    utm_source: 'threads',
    utm_medium: 'social',
    utm_campaign: AMAZON_PICKS_THREADS_CAMPAIGN_ID,
    utm_content: `${theme.id}_${key.replace(/-/gu, '')}`
  });
  return `https://hoshilu.app/s/${theme.id}?${params}`;
}

// 1 つでも理由が返れば、その投稿は積まない。
export function amazonPicksThreadsQa(post) {
  const reasons = [];
  const caption = String(post?.caption || '');
  if (!/^PR[｜|]/u.test(caption)) reasons.push('PR_LABEL_MISSING');
  if (AMAZON_PICKS_BANNED.test(caption)) reasons.push('BANNED_WORDING');
  if (post?.affiliate !== true && post?.affiliate !== 1) reasons.push('AFFILIATE_FLAG_MISSING');
  try {
    const url = new URL(String(post?.link || ''));
    if (url.protocol !== 'https:' || url.hostname !== 'hoshilu.app') reasons.push('LINK_HOST_INVALID');
    // 日本語の ?q= は Threads が拒否する。/s/<id>（知っている id）だけ通す。
    if (url.searchParams.has('q')) reasons.push('LINK_QUERY_NOT_ALLOWED');
    if (!url.pathname.startsWith('/s/') || !amazonPicksSearchQuery(url.pathname.slice(3))) reasons.push('LINK_QUERY_MISSING');
    if (url.searchParams.get('utm_campaign') !== AMAZON_PICKS_THREADS_CAMPAIGN_ID) reasons.push('LINK_CAMPAIGN_INVALID');
  } catch {
    reasons.push('LINK_INVALID');
  }
  if (post?.platform !== 'THREADS') reasons.push('PLATFORM_INVALID');
  return reasons;
}

// 生の投稿（normalizeSocialPost の前）を返す。日付の通し番号で、その日に使えるテーマを順番に回す
// （約 29 本あるので、同じ紹介がまた出るのは約 4 週間後）。
// 2026-12-10 大隆さん「そうしよう」: 単価の高い物（high）と普段の物を交互に出す（2 本に 1 本は高い物）。
export function interleaveHighValue(themes) {
  const high = themes.filter((t) => t.high);
  const normal = themes.filter((t) => !t.high);
  const out = [];
  for (let i = 0; i < Math.max(high.length, normal.length); i += 1) {
    if (high[i]) out.push(high[i]);
    if (normal[i]) out.push(normal[i]);
  }
  return out;
}

export function buildAmazonPicksThreadsDrafts(now = new Date(), days = 14) {
  const drafts = [];
  const today = jstParts(now);
  const startUtc = Date.UTC(today.year, today.month - 1, today.day);
  for (let offset = 0; offset < days; offset += 1) {
    const day = new Date(startUtc + offset * DAY_MS);
    const key = `${day.getUTCFullYear()}-${pad(day.getUTCMonth() + 1)}-${pad(day.getUTCDate())}`;
    if (key < AMAZON_PICKS_THREADS_FROM) continue;
    const themes = interleaveHighValue(amazonPicksThreadsThemesFor(key));
    if (!themes.length) continue;
    // 12/12 からの通し番号で回す（季節の物が増減した日に順番が少しずれることはある）。
    const ordinal = Math.floor((day.getTime() - Date.parse(`${AMAZON_PICKS_THREADS_FROM}T00:00:00Z`)) / DAY_MS);
    const theme = themes[ordinal % themes.length];
    const scheduledAt = new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), SLOT.hour, SLOT.minute) - JST_OFFSET_MS).toISOString();
    if (Date.parse(scheduledAt) <= now.getTime()) continue;
    drafts.push({
      post_id: `${POST_ID_PREFIX}${key}`,
      content_id: theme.id,
      platform: 'THREADS',
      campaign_id: AMAZON_PICKS_THREADS_CAMPAIGN_ID,
      caption: `PR｜${theme.caption}`,
      link: amazonPicksThreadsLink(theme, key),
      affiliate: true,
      scheduled_at: scheduledAt,
      status: 'APPROVED'
    });
  }
  return drafts;
}
