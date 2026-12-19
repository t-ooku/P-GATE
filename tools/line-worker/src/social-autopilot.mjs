import { socialTrialCaption } from '../public/seller-trial-policy.mjs';
import {
  normalizeSocialPost,
  runDueSocialPosts,
  retractOldPricingPosts,
  retractRequestedPosts,
  socialPublisherReadinessWithStoredCredentials,
  syncInstagramPublishedPermalinks,
  syncThreadsInsights,
  syncInstagramInsights,
  xPublishingSafetyReadiness
} from './social-publisher.mjs';
import { buzzThemeFor } from './buzz-shelf.mjs';
import { policyV3Allows, seedCarouselQueue, seedMediaQueue, seedReelFallbackQueue } from './social-weekly-plan-v3.mjs';
import { applyRealScreens, seedDailyDropsPost } from './social-screens.mjs';
import { seedAmazonPicksInstagram } from './amazon-picks-instagram.mjs';
import { seedDailyInstagramStory } from './instagram-reels.mjs';
import { loadPriceDrops } from './owned-media.mjs';
import { amazonPicksThreadsQa, buildAmazonPicksThreadsDrafts } from './amazon-picks-threads.mjs';

const CAMPAIGN_ID = 'hoshilu-official-13mall-v2';
const NEW_SEARCH_LAUNCH_UTM_CAMPAIGN = 'hoshilu-new-search-launch-20260829';
const NEW_SEARCH_PROMO_CONTENT_IDS = new Set([
  'howto-four-input-search',
  'continuous-search',
  'guide-search-screen',
  'guide-continuous-search'
]);
const DAILY_AI_ACTRESS_CAMPAIGN_ID = 'hoshilu-ai-actress-daily-v1';
const DAILY_AI_ACTRESS_POLICY = 'DAILY_AI_ACTRESS_22';
const DAILY_AI_ACTRESS_PERSONA_ID = 'hoshilu-approved-model-reference-v2';
const DAILY_AI_DISCLOSURE = '※この動画はAI生成・AI加工映像です。 #AI生成';
// Amazonアソシエイトはアカウント作成から180日以内に適格販売3件が必要
// (期限2027-02-09)。現状のペースでは届かない試算のため、Threadsの投稿は
// 汎用の13モール訴求ではなく、Amazonが強いカテゴリ(本・家電・日用品)の
// 検索例でAmazonクリックを底上げすることを優先する。価格はSNS本文に直書き
// せず(Amazonアソシエイト規約)、affiliate:trueで開示文を必ず付ける。
const THREADS_AMAZON_CAMPAIGN_ID = 'hoshilu-threads-amazon-boost-v1';
const APPROVED_MODEL_REEL = Object.freeze({
  post_id: 'hoshilu-approved-model-reel-20260812',
  content_id: 'approved-ai-model-reel-20260812',
  platform: 'INSTAGRAM',
  campaign_id: 'hoshilu-ai-model-reel-20260812',
  caption: '「名前は分からないけど、こんな商品が欲しい」をHOSHILUで。覚えている特徴から探して、最大13モールを見比べられます。HOSHILUはこちら → https://hoshilu.app/?utm_source=instagram&utm_medium=organic_social&utm_campaign=hoshilu_ai_model_reel_20260812&utm_content=approved_video 気になった商品をコメントで教えてね。@hoshilu.app ※この動画はAI生成映像を使用しています。 #AI生成',
  link: 'https://hoshilu.app/?utm_source=instagram&utm_medium=organic_social&utm_campaign=hoshilu_ai_model_reel_20260812&utm_content=approved_video',
  media_url: 'https://hoshilu.app/social/hoshilu-approved-model-reel-20260812.mp4',
  scheduled_at: '2026-08-12T14:00:00.000Z',
  status: 'APPROVED'
});
const JST_OFFSET_MS = 9 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const SOCIAL_ROTATION_EPOCH_MONDAY_UTC = Date.UTC(2026, 7, 24);
const DAILY_CONTENT_TOPICS = Object.freeze({
  PHOTO: 'PHOTO_SEARCH',
  SCREENSHOT: 'SCREENSHOT_SEARCH',
  SOCIAL_POST_URL: 'SOCIAL_POST_URL_SEARCH',
  BUZZ: 'HOSHILU_BUZZ',
  AMBIGUOUS_SEARCH: 'AMBIGUOUS_SEARCH'
});

// The seven reels are deliberately scoped as a weekly owned series. The
// creative-assets ledger validates persona v2, age 22, actress presence, audio,
// rights and QA before a queue row using this policy can be published. Caption
// topics are explicit plan metadata: the approved video keeps its primary
// visual theme, while the post copy combines at least two truthful product
// features each day. Every seven-day cycle covers all five caption topics, and
// the five BUZZ-led videos keep their matching /buzz destination.
const DAILY_AI_ACTRESS_REELS = Object.freeze([
  Object.freeze({
    weekday: 'sun',
    creative_asset_id: 'hoshilu_ai_actress_daily_sun_v1',
    media_url: 'https://hoshilu.app/social/hoshilu-ai-actress-daily-sun-v1.mp4',
    caption: '日曜日は、Amazon・楽天・Qoo10をまとめて検索。撮った写真からでも、名前が分からない物でも探せます。HOSHILU BUZZも。',
    topics: Object.freeze([
      DAILY_CONTENT_TOPICS.PHOTO,
      DAILY_CONTENT_TOPICS.BUZZ,
      DAILY_CONTENT_TOPICS.AMBIGUOUS_SEARCH
    ]),
    link_path: '/buzz'
  }),
  Object.freeze({
    weekday: 'mon',
    creative_asset_id: 'hoshilu_ai_actress_daily_mon_v1',
    media_url: 'https://hoshilu.app/social/hoshilu-ai-actress-daily-mon-v1.mp4',
    caption: '月曜日は1回検索して、まとめて探す。カメラで撮る・スクショ・公開SNS投稿URL・名前が分からない一言のどれでもOK。',
    query: '軽くて折りたためる小さいサーキュレーター',
    topics: Object.freeze([
      DAILY_CONTENT_TOPICS.PHOTO,
      DAILY_CONTENT_TOPICS.SCREENSHOT,
      DAILY_CONTENT_TOPICS.SOCIAL_POST_URL,
      DAILY_CONTENT_TOPICS.AMBIGUOUS_SEARCH
    ])
  }),
  Object.freeze({
    weekday: 'tue',
    creative_asset_id: 'hoshilu_ai_actress_daily_tue_v1',
    media_url: 'https://hoshilu.app/social/hoshilu-ai-actress-daily-tue-v1.mp4',
    caption: '火曜日は韓国トレンド。Qoo10やSHEINだけで決める前に、楽天・Amazonもまとめて確認。撮った写真や名前が分からない一言でも。HOSHILU BUZZから。',
    topics: Object.freeze([
      DAILY_CONTENT_TOPICS.PHOTO,
      DAILY_CONTENT_TOPICS.BUZZ,
      DAILY_CONTENT_TOPICS.AMBIGUOUS_SEARCH
    ]),
    link_path: '/buzz'
  }),
  Object.freeze({
    weekday: 'wed',
    creative_asset_id: 'hoshilu_ai_actress_daily_wed_v1',
    media_url: 'https://hoshilu.app/social/hoshilu-ai-actress-daily-wed-v1.mp4',
    caption: '水曜日はHOSHILU BUZZ。気になった商品は、Amazon・楽天・Qoo10へまとめて探しに行けます。スクショからも探せます。',
    topics: Object.freeze([
      DAILY_CONTENT_TOPICS.SCREENSHOT,
      DAILY_CONTENT_TOPICS.BUZZ
    ]),
    link_path: '/buzz'
  }),
  Object.freeze({
    weekday: 'thu',
    creative_asset_id: 'hoshilu_ai_actress_daily_thu_v1',
    media_url: 'https://hoshilu.app/social/hoshilu-ai-actress-daily-thu-v1.mp4',
    caption: '木曜日は、アプリを何個も開かない買い物。1回検索して複数モールから選ぶだけ。公開SNS投稿URLや名前の分からない一言でも探せます。',
    query: 'スマホの背面にくっつく薄いモバイルバッテリー',
    topics: Object.freeze([
      DAILY_CONTENT_TOPICS.SOCIAL_POST_URL,
      DAILY_CONTENT_TOPICS.AMBIGUOUS_SEARCH
    ])
  }),
  Object.freeze({
    weekday: 'fri',
    creative_asset_id: 'hoshilu_ai_actress_daily_fri_v1',
    media_url: 'https://hoshilu.app/social/hoshilu-ai-actress-daily-fri-v1.mp4',
    caption: '金曜日はHOSHILU BUZZ。見つけた商品も、Amazon・楽天・Qoo10をまとめて探せます。撮った写真やスクショからも。',
    topics: Object.freeze([
      DAILY_CONTENT_TOPICS.PHOTO,
      DAILY_CONTENT_TOPICS.SCREENSHOT,
      DAILY_CONTENT_TOPICS.BUZZ
    ]),
    link_path: '/buzz'
  }),
  Object.freeze({
    weekday: 'sat',
    creative_asset_id: 'hoshilu_ai_actress_daily_sat_v1',
    media_url: 'https://hoshilu.app/social/hoshilu-ai-actress-daily-sat-v1.mp4',
    caption: '土曜日は、Amazon？楽天？Qoo10？で迷う時間をなくす。公開SNS投稿URLや名前の分からない一言でも探せます。HOSHILU BUZZも。',
    topics: Object.freeze([
      DAILY_CONTENT_TOPICS.SOCIAL_POST_URL,
      DAILY_CONTENT_TOPICS.BUZZ,
      DAILY_CONTENT_TOPICS.AMBIGUOUS_SEARCH
    ]),
    link_path: '/buzz'
  })
]);
const DAILY_AI_ACTRESS_ASSETS = new Map(
  DAILY_AI_ACTRESS_REELS.map((reel) => [reel.creative_asset_id, reel])
);

// The owner explicitly approved both 2026-08-28 cross-post rows for release
// after they were held as completed-video replays. Keep the exception scoped to
// those exact queue identities; later replays still require a newly varied and
// reviewed creative under HOSHILU_REELS_AUDIO_DIRECTION_v1.0.
const USER_APPROVED_REPLAY_POST_IDS = new Set([
  'hoshilu-official-13mall-v2-x-2026-08-28',
  'hoshilu-official-13mall-v2-instagram-2026-08-28'
]);

// BUZZ、検索操作、価格通知を一つの補助枠で循環させる。新機能ローンチの
// 2投稿は初週に出る位置へ置き、その後も非セラー枠だけで均等に回す。
const X_NON_VIDEO_POSTS = Object.freeze([
  {
    id: 'buzz-shelves-intro',
    caption: '「今、これ来てる」を小ジャンル別にまとめたHOSHILU BUZZができました。順位はモール公式ランキングだけが根拠。欲しい商品が決まっていなくても、開けば何か見つかるかも。',
    link_path: '/buzz'
  },
  {
    id: 'howto-price-compare',
    caption: '候補を見つけたら「AI最安比較」へ。確認済み価格とAIによる参考価格を区別しながら、購入先を見比べられます。',
    query: 'スモーキークォーツのおしゃれなリング'
  },
  {
    id: 'howto-four-input-search',
    caption: '検索の手がかりは4通り。カメラで撮る、保存画像・スクショ、Instagram・TikTok・XなどHOSHILU対応の公開SNS投稿URL（投稿単体）、うろ覚えの一言。どれか1つから候補と検索語を整理します。非対応・非公開投稿は画像か一言を追加。'
  },
  {
    id: 'continuous-search',
    caption: '1回で見つからなくても、そこで終わりじゃない。「見つかるまで探す」を無料会員で有効にするとHOSHILUが定期的に検索し、新しく一致する実在商品が見つかった時だけお知らせします。値下げ通知とは別機能です。'
  },
  {
    id: 'howto-price-alert',
    caption: '今すぐ買わない商品は「購入希望価格ウォッチ☑」へ。希望価格を保存し、APIで確認できた価格がその金額以下になった時に知らせます。',
    query: '軽くて持ち運べる小型写真プリンター'
  },
  {
    id: 'buzz-budget-shelves',
    caption: '3,000円以下・5,000円以下で、いま売れている商品だけを集めた棚をHOSHILU BUZZに用意しました。価格を確認できた商品だけを載せています。予算から探したい日はこちら。',
    link_path: '/buzz'
  },
  // 2026-08-19 大隆さん指示: 韓流に繋がるBUZZ棚の常設に合わせて紹介投稿も追加。
  {
    id: 'buzz-korean-beauty',
    caption: '韓国コスメの高評価トレンドをまとめた棚がHOSHILU BUZZにあります。順位はYahoo!ショッピング公式ランキングだけが根拠。気になった商品はQoo10など他モールへの横断検索にもつながります。',
    link_path: '/buzz'
  },
  {
    id: 'buzz-open-first',
    caption: '欲しい商品が決まってない夜ほど、ランキングから。HOSHILU BUZZはモール公式ランキングをもとに、小ジャンルごとに1位から見られます。次に欲しくなるもの、先に見つけよう。',
    link_path: '/buzz'
  },
  {
    id: 'search-no-name-needed',
    caption: '名前が分からない。それ、検索できない理由じゃない。見た目・使い方・見かけた場所をそのままHOSHILUへ。',
    query: '韓国っぽい、透明で小さいワイヤレスイヤホン'
  },
  // 2026-09-03 方向転換: X枠にも主訴求「まとめて探す」を入れる。
  {
    id: 'x-cross-market-tabs',
    caption: 'Amazon見て、楽天見て、Qoo10も見て。1個買うのにアプリ何回開いてますか。HOSHILUは1回検索すると、Amazon・楽天・Yahoo!・Qoo10・SHEINへその場で行けます。',
    query: 'ワイヤレスイヤホン'
  },
  {
    id: 'x-cross-market-which-mall',
    caption: 'Amazon？楽天？Qoo10？ 迷う前にHOSHILUで検索すると、同じ商品の探し先がまとめて出ます。商品名が分からなくても、見た目や使い道からで大丈夫です。',
    query: 'モバイルバッテリー 軽い'
  },
  {
    id: 'x-cross-market-first',
    caption: 'ネットで何か買おうと思ったら、まずHOSHILU。1回検索して、Amazon・楽天・Yahoo!・Qoo10・SHEINから選ぶ。商品を探す時間そのものを減らします。',
    query: '加湿器 静か'
  }
]);
const X_BUZZ_POSTS = Object.freeze(
  X_NON_VIDEO_POSTS.filter(post => post.link_path === '/buzz')
);
const X_SEARCH_GUIDE_POSTS = Object.freeze(
  X_NON_VIDEO_POSTS.filter(post => post.link_path !== '/buzz')
);
const X_NON_VIDEO_POST_BY_ID = new Map(X_NON_VIDEO_POSTS.map(post => [post.id, post]));
const X_INITIAL_DATE_OVERRIDES = new Map([
  // The 1.22.0 deploy completed during the evening of 2026-08-29 JST. Keep
  // that pre-launch slot on the established BUZZ series so the dedicated
  // four-input launch copy does not publish on two consecutive evenings.
  ['2026-08-29', X_NON_VIDEO_POST_BY_ID.get('buzz-shelves-intro')],
  ['2026-08-30', X_NON_VIDEO_POST_BY_ID.get('howto-four-input-search')],
  ['2026-09-01', X_NON_VIDEO_POST_BY_ID.get('continuous-search')],
  // Avoid repeating continuous-search on X four days after its launch; the
  // same evening already carries the dedicated Instagram guide.
  ['2026-09-05', X_NON_VIDEO_POST_BY_ID.get('buzz-shelves-intro')]
]);

// 2026-08-22 大隆さん承認済み。ユーザー向け投稿を主役のまま保つため、
// セラー向けはX非動画枠の6回に1回だけ差し込む。自然掲載を先に伝え、
// 架空の成果・需要件数・売上は書かない。
const X_SELLER_POSTS = Object.freeze([
  {
    id: 'seller-natural-listing',
    caption: '欲しい人が、先に見える。HOSHILUで探して見つからなかった「欲しい」が、匿名の需要としてお店に届きます。商品を登録すると、HOSHILUが条件を確かめて探していた本人に知らせます。',
    link_path: '/for-sellers'
  },
  {
    id: 'seller-demand-insight',
    caption: '商品を出したら、探していた人へHOSHILUが届けます。料金は月額1,980円だけ。クリックによる追加料金はありません。新規Sellerは商品公開から30日間無料。体験開始は準備中で、掲載見本を相談できます。売上や掲載順位は保証しません。',
    link_path: '/for-sellers'
  },
  {
    id: 'seller-business-simple',
    caption: 'HOSHILU Sellerは月額1,980円、新規Sellerは商品公開から30日間無料。体験開始は準備中で、掲載見本を相談できます。探している人が先に見えて、商品を出したらHOSHILUがその人に届けます。今ある販売先はそのまま。',
    link_path: '/for-sellers'
  }
]);

const INSTAGRAM_GUIDE_POSTS = Object.freeze([
  {
    id: 'guide-search-screen',
    caption: '操作案内① カメラ、保存画像・スクショ、HOSHILU対応形式の公開SNS投稿単体URL、または一言を入力。どれか1つから商品候補と検索語を整理できます。写真・画像・投稿URLはHOSHILUに保存しません。画像はブラウザ内でJPEGへ再変換するため、元画像のEXIF・位置情報を引き継ぎません。商品特定の補助にGoogle Cloud VisionのWeb画像照合とGoogle Gemini APIを使う場合があります。顔・住所・伝票などは写さないでください。@hoshilu.app',
    media_url: 'https://hoshilu.app/social/hoshilu-visual-search-launch-v1.png'
  },
  {
    id: 'guide-continuous-search',
    caption: '操作案内② 1回で見つからなくても、そこで終わりじゃない。「見つかるまで探す」を無料会員で有効にするとHOSHILUが定期的に検索し、新しく一致する実在商品が見つかった時だけお知らせします。値下げ通知ではなく、新しい商品の発見通知です。@hoshilu.app',
    media_url: 'https://hoshilu.app/social/hoshilu-continuous-search-v1.png'
  },
  {
    id: 'guide-save-alert',
    // This approved creative asks viewers to describe the item they want. Keep
    // the caption aligned with the visible card; it is not a price-alert screen.
    caption: '操作案内③ 商品名が分からなくても大丈夫。見た場所・色・形・使い方を、そのままHOSHILUへ入力してみて。@hoshilu.app',
    query: '動画で見た、軽くて持ち運べる小型写真プリンター',
    media_url: 'https://hoshilu.app/social/instagram-want-poll-v1.png'
  },
  {
    id: 'buzz-ranking-portrait',
    caption: '今、これ来てる。HOSHILU BUZZなら、小ジャンルごとのランキングを1位からチェック。欲しいものが決まってない日も、開けば何か見つかる。@hoshilu.app #HOSHILUBUZZ #ホシル',
    link_path: '/buzz',
    media_url: 'https://hoshilu.app/social/hoshilu-buzz-ranking-v1.jpg'
  },
  {
    id: 'buzz-discovery-portrait',
    caption: '検索するものが決まってなくてもいい。ランキングから見つけるか、覚えている特徴から探すか。買い物の入口を、もっと今っぽく。@hoshilu.app #HOSHILUBUZZ #商品検索',
    link_path: '/buzz',
    media_url: 'https://hoshilu.app/social/hoshilu-buzz-ranking-v1.jpg'
  }
]);

const INSTAGRAM_NON_BUZZ_GUIDE_POSTS = Object.freeze(
  INSTAGRAM_GUIDE_POSTS.filter((post) => !post.link_path || post.link_path !== '/buzz')
);
const BUZZ_MEDIA_URL = 'https://hoshilu.app/social/hoshilu-buzz-ranking-v1.jpg';

// Amazonが強い(在庫・レビューが厚い)カテゴリの検索例に絞った、Threads専用の
// 常設ローテーション。1日2枠(昼・夜)で先頭から順番に消費する。
//
// 2026-08-17: 4本→20本へ拡張した。4本しかなかった頃は同じ文面が4日ごとに
// 再投稿され、月7回同じ文章が出る状態だった。楽天アフィリエイトガイドライン
// の重複投稿禁止に触れうるうえ、Meta側のスパム判定リスクもある。
//
// うち5本(index 3・7・11・15・19)は affiliate:false のリンク無し投稿。
// claude/hoshilu_affiliate_ops_spec_v1.0.md 第2部が「アカウントが宣伝botでは
// ないことを示す」ために全体の25%を非アフィリエイト投稿にする設計としており、
// 4本時代はこの枠が丸ごと抜けていた(全件アフィリエイトリンク付き)。
// Amazonアソシエイトの承認メールは「3件の適格販売が発生した段階で、紐づいて
// いるWebサイトまたはSNSを審査する」と明記しているので、リンクだけの
// アカウントに見えることは実害になりうる。
//
// 非アフィリエイト枠は query を持たない=リンクを付けない。affiliate:false の
// ときは social-publisher.mjs の normalizeSocialPost がPR表記を付けないので、
// 「広告ではないのにPR表記がある」という逆向きの不正確さも起きない。
const AMAZON_SEARCH_ONLY_NOTICE = 'HOSHILUからAmazonを含む検索先を開けます。Amazonの商品候補・価格・在庫・レビューはリンク先で確認してください。';
// 2026-09-03（成長戦略・方向転換指示書 §6〜§8）: SNSの主訴求を変更する。
// 旧「名前が分からなくてもHOSHILU」中心 → 新「Amazonも楽天もQoo10も見るの、
// 面倒じゃない？」→「HOSHILUならまとめて探せる。」中心。
// 比率の目安は まとめて検索60% / BUZZ20% / 写真・スクショ・曖昧検索20%。
// 事実だけを書く。価格・在庫・順位・「最安」は本文に書かない。
const CROSS_MARKET_POSTS = Object.freeze([
  {
    id: 'cross-market-tired-of-tabs',
    caption: 'Amazon見て、楽天見て、Qoo10も見て。1個買うのにアプリ何回開いてますか。\nHOSHILUは1回検索すると、Amazon・楽天・Yahoo!・Qoo10・SHEINへその場で行けます。',
    query: 'ワイヤレスイヤホン'
  },
  {
    id: 'cross-market-one-search',
    caption: '欲しいものが決まってるのに、どこで買うかで時間が溶ける。\nHOSHILUなら検索は1回。行きたいモールを選んで開くだけです。',
    query: '折りたたみ 傘 軽量'
  },
  {
    id: 'cross-market-which-mall',
    caption: 'Amazon？楽天？Qoo10？\n迷う前にHOSHILUで探すと、同じ商品の探し先がまとめて出ます。',
    query: 'モバイルバッテリー 軽い'
  },
  {
    id: 'cross-market-no-retype',
    caption: 'モールを移るたびに商品名を打ち直すの、地味に面倒。\nHOSHILUは1回入れた言葉のまま、各モールの検索結果へ飛べます。',
    query: '珪藻土 バスマット'
  },
  {
    id: 'cross-market-korean',
    caption: '韓国コスメ、Qoo10だけで決めてませんか。\nHOSHILUなら楽天・Yahoo!・Amazonの取り扱いも同じ検索から見に行けます。',
    query: '韓国コスメ ティント'
  },
  {
    id: 'cross-market-apparel',
    caption: '服はSHEIN、雑貨はAmazon、日用品は楽天。アプリを行き来する日常。\nHOSHILUで1回検索すれば、その場でどれにも行けます。',
    query: 'オーバーサイズ Tシャツ'
  },
  {
    id: 'cross-market-gift',
    caption: 'プレゼント選び、候補を見るためだけに何個もアプリを開くことになりがち。\nHOSHILUなら1回の検索で、複数モールの探し先が並びます。',
    query: 'ギフト マグカップ'
  },
  {
    id: 'cross-market-restock',
    caption: '同じ物をまた買いたいだけなのに、どこで買ったか思い出せない。\nHOSHILUで特徴を入れれば、扱っているモールをまとめて確認できます。',
    query: '詰め替え 洗剤 大容量'
  },
  {
    id: 'cross-market-compare-habit',
    caption: 'ネットで何か買おうと思ったら、まずHOSHILU。\n1回検索して、Amazon・楽天・Yahoo!・Qoo10・SHEINから選ぶ。それだけです。',
    query: '加湿器 静か'
  },
  {
    id: 'cross-market-time',
    caption: '「探す時間」がいちばんもったいない。\nHOSHILUは検索1回で複数モールの入口を並べます。あとは開くだけ。',
    query: 'デスクライト 目に優しい'
  },
  {
    id: 'cross-market-not-on-amazon',
    caption: 'Amazonで見つからない＝売ってない、ではない。\nHOSHILUなら同じ言葉のまま楽天・Yahoo!・Qoo10・SHEINも続けて探せます。',
    query: '韓国 シルバー リング'
  },
  {
    id: 'cross-market-phone-tabs',
    caption: 'スマホのタブ、買い物のたびに増えていきませんか。\nHOSHILUで1回検索すると、行き先が1画面に並びます。',
    query: 'スマホスタンド 卓上'
  },
  // 2026-09-03: Threadsの投稿枠を1日2本から4本へ増やすにあたり、主訴求
  // (まとめて探す)の文面を12本から24本へ倍にする。枠だけ増やすと同じ文面が
  // 5日で再登場して宣伝botに見えるため。送客規模や最安値は書かない。
  {
    id: 'cross-market-sale-season',
    caption: '買い時が重なる時期ほど、どこで買うか決められなくなる。\nHOSHILUで1回検索して、行きたいモールから順に見に行くのが早いです。',
    query: '掃除機 コードレス 軽量'
  },
  {
    id: 'cross-market-out-of-stock',
    caption: '欲しかったものが在庫切れ。そこで諦めるのがいちばんもったいない。\nHOSHILUなら同じ言葉のまま、他のモールの検索結果へ続けて行けます。',
    query: 'ランニングシューズ 幅広'
  },
  {
    id: 'cross-market-shipping',
    caption: '商品より送料の条件でモールを変えることってありますよね。\nHOSHILUは1回の検索で行き先を並べるので、条件は各モールで確認できます。',
    query: '米 5kg'
  },
  {
    id: 'cross-market-points',
    caption: 'ポイントの付き方でどこで買うかが変わる人へ。\nHOSHILUは検索1回で複数モールの入口を出すので、あとは普段使っている所を開くだけです。',
    query: 'シャンプー 詰め替え 大容量'
  },
  {
    id: 'cross-market-model-number',
    caption: '家電は型番が分かっていても、扱っている店がモールごとに違う。\nHOSHILUで型番を入れて、各モールの検索結果へそのまま行けます。',
    query: '電気ケトル 温度調節'
  },
  {
    id: 'cross-market-oshikatsu',
    caption: '推し活グッズ、公式以外の取り扱いを探すのが大変。\nHOSHILUで特徴を入れれば、複数モールの探し先がまとめて出ます。',
    query: 'アクリルスタンド ケース'
  },
  {
    id: 'cross-market-outdoor',
    caption: 'キャンプ用品は同じ用途でも呼び方が店ごとに違う。\nHOSHILUは使いたい場面のまま検索して、各モールへ行けます。',
    query: '折りたたみ ローチェア 軽量'
  },
  {
    id: 'cross-market-new-life',
    caption: '引っ越しの買い出し、リストが長いほどアプリを行き来する回数が増える。\nHOSHILUなら1件ずつ検索1回で、行き先が並びます。',
    query: 'カーテン 遮光 既製サイズ'
  },
  {
    id: 'cross-market-season-change',
    caption: '衣替えのたびに「あれ、去年どこで買ったっけ」となる。\nHOSHILUで特徴を入れると、扱っているモールをまとめて確認しに行けます。',
    query: '衣類 圧縮袋 布団用'
  },
  {
    id: 'cross-market-parents-gift',
    caption: '親に贈るものは、実物の情報が多いところで選びたい。\nHOSHILUで1回検索して、レビューが多いモールから見に行くのもありです。',
    query: 'マッサージ クッション'
  },
  {
    id: 'cross-market-bulk',
    caption: 'まとめ買いは、どこで買うかで手間がまるで変わる。\nHOSHILUは検索1回で複数モールの入口を出します。数量や条件は各モールで確認してください。',
    query: 'トイレットペーパー まとめ買い'
  },
  {
    id: 'cross-market-start-here',
    caption: 'ネット通販、まずどこを開くか決まっていますか。\nHOSHILUから始めると、1回の検索でAmazon・楽天・Yahoo!・Qoo10・SHEINへ行けます。',
    query: 'ノートパソコン スタンド 折りたたみ'
  }
]);

// 2026-09-03 指示書 §SNS「これ、どこの？」。直近14日の実測で自動投稿62件・
// 1件あたり表示およそ54、着地からの流入はほぼゼロだった。原因は全投稿が
// 機能説明(「最大13モール」「4通りの手がかり」)で、読む理由が本文に無いこと。
// この枠は先に読者へ答えを渡す: 誰でも見たことがあるのに名前が出てこない物の
// 「本当の名前」を書き、その名前で実際に検索できるリンクを添える。
// 事実だけを書く(商品名・価格・在庫は書かない)。名前は一般名称または
// 出典が明確な商標のみ。
const NAME_QUIZ_POSTS = Object.freeze([
  {
    id: 'name-quiz-baran',
    caption_body: 'お弁当に入ってる、緑のギザギザした仕切り。あれ名前あるの？\n→「バラン」。もとは葉蘭（ハラン）という植物の葉で仕切っていた名残です。\n名前が出てこない物は、見た目の説明のまま検索できます。',
    query: '弁当 バラン 仕切り'
  },
  {
    id: 'name-quiz-bag-closure',
    caption_body: '食パンの袋を留めてる、あの四角いプラスチック。名前、言えますか。\n→「バッグクロージャー」。袋の口を留めるためだけに作られた専用品です。\n名前を知らない物も、形の説明だけで検索できます。',
    query: 'バッグクロージャー パン 袋 留め具'
  },
  {
    id: 'name-quiz-aglet',
    caption_body: '靴ひもの先っぽの、硬い部分。ほつれると通せなくなるあれ。\n→「アグレット」。ひもをまとめて穴に通すための金具・樹脂パーツです。\n分からないのは名前だけ。見た目の説明で商品を検索できます。',
    query: 'アグレット 靴ひも 先端 補修'
  },
  {
    id: 'name-quiz-lunch-charm',
    caption_body: 'お弁当に入ってる、魚の形をした醤油の容器。\n→「ランチャーム」。1957年に旭創業が作った容器の名前で、そのまま商標になっています。\n名前が分からない物は、見た目や使い道から検索できます。',
    query: 'ランチャーム 魚型 醤油 容器'
  },
  {
    id: 'name-quiz-drip-sheet',
    caption_body: 'スーパーの刺身や肉のトレー、下に白いシートが敷いてありますよね。\n→「ドリップシート」。出てきた水分を吸って、味やにおいが落ちるのを防ぎます。\n用途しか分からない物も、その説明のまま商品を検索できます。',
    query: 'ドリップシート 吸水シート 冷蔵'
  },
  {
    id: 'name-quiz-coin-pocket',
    caption_body: 'ジーンズの右前にある、小さすぎるポケット。何を入れる用か知ってますか。\n→「コインポケット」。もとは懐中時計を入れるためのポケットでした。\n名前が出てこない物は、場所と形から検索できます。',
    query: 'コインポケット 付き デニム'
  },
  {
    id: 'name-quiz-ishizuki',
    caption_body: '傘のいちばん先、地面に着く金具の部分。\n→「石突き」。もともとは槍や杖の先端を指す言葉で、傘にもそのまま使われています。\n壊れた部品も、名前を知らないまま検索できます。',
    query: '傘 石突き 交換 部品'
  },
  {
    id: 'name-quiz-air-cushion',
    caption_body: '荷物に入ってる、つぶすと気持ちいいあれ。「プチプチ」は実は商標です。\n→「気泡緩衝材」が一般名称です。プチプチは川上産業の登録商標です。\n呼び名が人によって違う物も、説明のまま検索できます。',
    query: '気泡緩衝材 プチプチ ロール'
  }
]);

const THREADS_AMAZON_POSTS = Object.freeze([
  {
    id: 'amazon-boost-books',
    caption: `読みたかったのに、正式なタイトルを忘れてしまった本。覚えている表紙の色やあらすじの断片をHOSHILUへ。${AMAZON_SEARCH_ONLY_NOTICE}`,
    query: '表紙が青くてタイトルを忘れた海外小説'
  },
  {
    id: 'amazon-boost-appliances',
    caption: `地味に助かる小型家電ほど、正式名称が分からないもの。使う場所や機能の特徴をHOSHILUへ。${AMAZON_SEARCH_ONLY_NOTICE}`,
    query: '布団を素早く乾かす小型の家電'
  },
  {
    id: 'amazon-boost-daily-goods',
    caption: `切れてから気づく日用品のストック。置き場所や見た目の特徴をHOSHILUへ。${AMAZON_SEARCH_ONLY_NOTICE}`,
    query: 'キッチンの排水溝に使う小さいゴミ受けネット'
  },
  {
    id: 'trust-how-to-describe',
    caption: '商品名が分からないときは、カメラで撮る、保存画像・スクショ、HOSHILU対応の公開SNS投稿URL（投稿単体）、一言のどれかを手がかりに探せます。非対応・非公開投稿は画像か一言を追加してください。'
  },
  {
    id: 'amazon-boost-reviews',
    caption: `「これAmazonにあるかな」と思ったら、覚えている特徴をHOSHILUへ。${AMAZON_SEARCH_ONLY_NOTICE}`,
    query: '軽くて持ち運べる小型写真プリンター'
  },
  {
    id: 'amazon-boost-kitchen',
    caption: `作り置きを始めると急に足りなくなる保存容器。冷凍したいのか、そのまま温めたいのか、用途をHOSHILUへ。${AMAZON_SEARCH_ONLY_NOTICE}`,
    query: '冷凍してそのままレンジで温められる保存容器'
  },
  {
    id: 'amazon-boost-storage',
    caption: `クローゼットの上の段を、あと少しだけ使いこなしたい。奥行きや高さの条件をHOSHILUへ。${AMAZON_SEARCH_ONLY_NOTICE}`,
    query: 'クローゼット上段の奥行きが深い場所に置く収納ケース'
  },
  {
    id: 'trust-why-multiple-malls',
    caption: '同じ商品でも、扱っているモールによって在庫も配送も違います。1つのモールだけ見て「無い」と判断してしまうのがいちばんもったいないので、HOSHILUは横断して確認できるようにしています。'
  },
  {
    id: 'amazon-boost-stationery',
    caption: `書き心地が気に入っていたペン、軸の色しか覚えていない。覚えている特徴をHOSHILUへ。${AMAZON_SEARCH_ONLY_NOTICE}`,
    query: 'インクが早く乾く細字のボールペン'
  },
  {
    id: 'amazon-boost-hobby',
    caption: `久しぶりに趣味を再開すると、消耗品の名前を忘れているもの。何をするための道具かをHOSHILUへ。${AMAZON_SEARCH_ONLY_NOTICE}`,
    query: '刺繍で使う輪っかの形をした固定する道具'
  },
  {
    id: 'amazon-boost-pet',
    caption: `うちの子にちょうどいいサイズが分からない。体格や使う場所の条件をHOSHILUへ。${AMAZON_SEARCH_ONLY_NOTICE}`,
    query: '小型犬用の折りたためる移動用キャリー'
  },
  {
    id: 'trust-no-price-in-post',
    caption: 'HOSHILUの投稿では価格を書きません。モールも時期も違えば値段は変わるので、こちらで数字を書くと必ず古くなります。実際の価格は、その場でご確認ください。'
  },
  {
    id: 'amazon-boost-baby',
    caption: `育児用品は「いつ使うものか」で名前がまるで違います。月齢や使う場面をHOSHILUへ。${AMAZON_SEARCH_ONLY_NOTICE}`,
    query: '寝返りを始めた赤ちゃんの転落を防ぐベッド用の柵'
  },
  {
    id: 'amazon-boost-car',
    caption: `車内のちょっとした不便。困っている場面をそのままHOSHILUへ。${AMAZON_SEARCH_ONLY_NOTICE}`,
    query: '運転席のドリンクホルダーを増やす後付けの台'
  },
  {
    id: 'amazon-boost-tools',
    caption: `一度きりの作業で使う工具の名前が分からない。何をしたいかをHOSHILUへ。${AMAZON_SEARCH_ONLY_NOTICE}`,
    query: '家具の組み立てに使う小さい電動ドライバー'
  },
  {
    id: 'trust-child-and-senior',
    caption: 'HOSHILUは、正式な商品名を知らない人が使えることを大事にしています。お子さんやご高齢の方が、思いついた言葉のまま入力しても探せることを目指しています。'
  },
  {
    id: 'amazon-boost-health',
    caption: `肩や腰を支える道具は種類が多くて選びにくいもの。使う場所や形の希望をHOSHILUへ。${AMAZON_SEARCH_ONLY_NOTICE}`,
    query: '座ったまま腰を支えるクッション'
  },
  {
    id: 'amazon-boost-cable',
    caption: `ケーブル類は規格の名前が覚えづらい。つなぎたい機器の組み合わせをHOSHILUへ。${AMAZON_SEARCH_ONLY_NOTICE}`,
    query: 'ノートパソコンとテレビをつなぐ映像用のケーブル'
  },
  {
    id: 'amazon-boost-seasonal',
    caption: `季節家電を早めに探すなら、置き場所や使い方の条件をHOSHILUへ。${AMAZON_SEARCH_ONLY_NOTICE}`,
    query: '狭い部屋でも使える静かな衣類乾燥用の除湿機'
  },
  {
    id: 'trust-not-found-is-ok',
    caption: '探しても見つからなかった検索は、HOSHILUにとって一番の手がかりです。どんな言葉で探されたかを匿名で集計して、次に同じ言葉で探した人が見つけられるように改善しています。'
  }
]);

// 昼と夜の2枠。投稿量を増やすために夜枠を足した。
// §8 比率: 「まとめて探す」を主力(目安6割)、残りを Amazon カテゴリ枠・名前クイズ・
// 信頼枠に割り当てる。配列の並び＝配信順なので、3:2 で交互に組み立てる。
const THREADS_DAILY_POSTS = Object.freeze((() => {
  const cross = CROSS_MARKET_POSTS.map(post => ({
    id: post.id, caption: `${post.caption}${AMAZON_SEARCH_ONLY_NOTICE}`, query: post.query
  }));
  const others = [
    ...NAME_QUIZ_POSTS.map(post => ({
      id: post.id, caption: `${post.caption_body}${AMAZON_SEARCH_ONLY_NOTICE}`, query: post.query
    })),
    ...THREADS_AMAZON_POSTS
  ];
  // 3:2 の塊を cross.length 個ちょうど並べる。こうすると主訴求は1周でぴったり
  // 3巡し、同じ文面の間隔が常に20本(=10日)以上あくので、10日以内に同じ投稿が
  // 再掲されない。others は足りない分だけ先頭から巡回して埋める。
  const blocks = cross.length;
  const mixed = [];
  for (let block = 0; block < blocks; block += 1) {
    for (let n = 0; n < 3; n += 1) mixed.push(cross[(block * 3 + n) % cross.length]);
    for (let n = 0; n < 2; n += 1) mixed.push(others[(block * 2 + n) % others.length]);
  }
  return mixed;
})());

// 2026-09-03: 直近30日の実数で、SNSの流入はThreads 30セッションに対し
// X 6・Instagram 5。SNSで人が来ているのは実質Threadsだけなので、投稿枠を
// 1日2本から4本へ増やす。文面プールは60本あり、4本/日でも一巡15日なので、
// 「10日以内に同じ文面を出さない」条件は維持できる。
// 既存キューとの互換のため、昼枠のpost_idには接尾辞を付けない。1日1本だった
// 頃に積まれた `{campaign}-{JST日付}` の行をそのまま更新でき、同じ日に
// 重複して積まれることがない。
const THREADS_AMAZON_SLOTS = Object.freeze([
  { suffix: '-am', hour: 9, minute: 30 },
  { suffix: '', hour: 12, minute: 30 },
  { suffix: '-pm', hour: 20, minute: 30 },
  // 2026-09-19 大隆さん指示「スレッツでもセラー募集は積極的に」: 夜枠(22:30 JST)は毎日セラー向け。
  { suffix: '-night', hour: 22, minute: 30, seller: true }
]);

// 2026-09-19 大隆さん指示: Threads の 1 日 4 枠のうち夜枠を毎日セラー募集に充てる（週 7 本）。
// 文面は実装済みの事実だけ（1,980円/月・最初の 3 か月 0 円・呼び戻せた時だけ 50 円・匿名需要は 5 人以上）。
// 成果保証・「多数のセラー」・実績の水増しは書かない（§33・§49）。10 本を日替わりで回すので 10 日以内に同じ文面は出ない。
// 2026-11-01 大隆さん「合っていないのは消していい」: 旧入口（商品公開から30日間無料・カード登録必須）の前置きと、
// 旧条件を説明する 2 本（seller-price-plain・seller-start-flow）を外した。
const THREADS_SELLER_CAMPAIGN_ID = 'hoshilu-threads-seller-v1';
const THREADS_SELLER_POSTS = Object.freeze([
  { id: 'seller-first-visible', caption: '欲しい人が、先に見える。\nHOSHILUで探して見つからなかった「欲しい」が、個人を特定できない匿名の需要としてお店に届きます。ネットショップ・メーカーの方へ。' },
  { id: 'seller-keep-your-mall', caption: '新しいECモールを増やす必要はありません。\nAmazon・楽天・Yahoo!など今ある販売先はそのまま。HOSHILUは受注や発送を移す場所ではなく、探している人と商品をつなぐ入口です。' },
  // 2026-09-27 大隆さん「Amazonや楽天市場の月額に1,980円出すだけで、ホシルを通して需要が分かる、と謳って」。
  // 見えるのは HOSHILU で探された需要（個人が分からない形の集計）なので「世の需要」とは書かない。
  { id: 'seller-keep-mall-see-demand', caption: 'Amazonや楽天市場の出店はそのまま。月1,980円を足すだけで、HOSHILUで何が探されていて、何が見つからなかったかを契約者画面で見られます。\n見えるのは、個人が分からない形でまとめた需要だけ。クリックで料金が増えることはありません。' },
  { id: 'seller-anonymous-5', caption: 'Sellerの画面に出るのは、同じ条件を5人以上が探している需要だけ。\n検索文そのものや、メール・LINE・電話番号は出しません。HOSHILUが間に入って、本人にだけ知らせます。' },
  { id: 'seller-register-judge', caption: '「この需要に商品を登録」を押すと、HOSHILUが商品名と条件を突き合わせて判定します。\n自己申告では一致になりません。一致した時だけ、探していた本人にお知らせします。' },
  { id: 'seller-real-numbers', caption: 'Sellerの契約者画面にあるのは、確認できた実数だけ。\n横断検索の回数、0件だった検索、近い商品しか無かった検索。推定売上や見込みは出しません。' },
  // 2026-10-13: ショップページ（ロゴ・商品一覧・クーポン等）の案内は外す。大隆さん決定（10/9）「shop専用ページはまだ先。それまでは優先出品を謳えばよい」。
  // LP からショップの説明を消した後もこの投稿が回っており、来訪者が LP で同じ説明を見つけられない（10/11 のフォーム開始はこの投稿経由）。
  { id: 'seller-pr-slot', caption: '探している人の、検索結果の一番上に。\nお店の商品が検索語の条件にすべて合うとき、HOSHILUの検索結果の一番上に「PR」と表示して出します（最大2件）。条件に合わない検索では出さず、掲載順位や表示回数は保証しません。購入先は今の販売先のままです。' },
  { id: 'seller-no-guarantee', caption: 'HOSHILUは売上や掲載順位を保証しません。\nできるのは、探している人の条件と商品を突き合わせて、一致した時にその人へ届けること。数字は実数だけをお見せします。' }
]);

// 2026-10-17 大隆さん承認（Cowork 経由、docs/handoff/2026-10-16-cowork-to-claude-code-revenue.md「本数を半分にして、
// 買い物ノートの実データに寄せる」）。10/16 の実測では Threads の着地 57 件のうち 52 件が投稿 40〜90 秒後のリンク先取得で、
// 1 日 4 本（9:30・12:30・20:30・22:30）出しても人はほとんど来ていなかった。
// この日から: 9:30・12:30 は出さない。20:30 は /media の価格記録を使う投稿に替える。22:30 のセラー向けは 1 日おき。
const THREADS_HALVED_FROM = '2026-10-17';
const THREADS_MEDIA_CAMPAIGN_ID = 'hoshilu-threads-media-v1';
// 20:30 の投稿に数字を入れるのは、その日の 17:00 JST 以降（投稿前の最新の記録を使う。15 分ごとに上書きされる）。
const THREADS_MEDIA_FACTS_FROM_HOUR = 17;
const THREADS_MEDIA_GENERIC = Object.freeze([
  { id: 'media-drops-daily', path: '/media/price-drops', caption: 'ホシルは毎日、楽天市場の公式ランキングに入った商品の価格を記録しています。\nその記録の中で、ここ2週間に値下がりした商品を毎日まとめています。今の価格は商品ページで確認してください。' },
  { id: 'media-ranking-price', path: '/media', caption: 'いま売れている物、値段は動いてる？\nジャンル別のランキング上位を、ホシルの価格記録の折れ線と一緒に並べています。' },
  { id: 'media-check-before-buy', path: '/media', caption: '買う前に、最近の値段を見ておく。\nホシルの買い物ノートは、記録した日の価格だけで推移を描いています（値段の予想はしません）。' }
]);

// 2026-11-15 大隆さん新方針「買う前に、まずホシル。」（docs/handoff/2026-11-15-cowork-daily-shopping-price-first-growth.md）:
// この日から 20:30 の枠は、型番・品番が決まっている人向けの訴求を主役にする（買い物ノートの投稿はこの枠から外す）。
// 書かないこと：最安の保証、節約額、全モール対応、まだ無い機能。リンク先はトップ（検索窓）。
const THREADS_BUY_FIRST_FROM = '2026-11-15';
const THREADS_BUY_FIRST_CAMPAIGN_ID = 'hoshilu-buy-first-v1';
const THREADS_BUY_FIRST_POSTS = Object.freeze([
  { id: 'buy-first-a', path: '/', caption: '買う前に、まずホシル。\n\n型番や品番が分かっている物は、そのまま入れるだけ。楽天市場・Yahoo!ショッピングなどの販売先と価格を並べて、気になる店の商品ページへそのまま進めます。\n\n送料・在庫は購入先で確認してください。' },
  { id: 'buy-first-b', path: '/', caption: '同じ商品なら、できるだけ安く。\n\n商品名や型番でホシルを検索すると、楽天市場・Yahoo!ショッピングなどの販売先と商品価格が並びます。送料は購入先で確認してください。' },
  { id: 'buy-first-c', path: '/', caption: '型番・品番で検索。購入先を比較。\n\n洗剤の詰め替え、プリンターのインク、電動歯ブラシの替えブラシ。毎回同じ物を買うなら、品番をホシルに貼るだけで、販売先ごとの価格が一覧で出ます。\n\n表示は確認した時点の価格です。' },
  { id: 'buy-first-d', path: '/', caption: 'いつもの日用品、どこで買うのが安い?\n\n商品名や品番をホシルに入れると、販売先ごとの価格がまとめて出ます。気になった店は、そのまま商品ページへ。\n\n買う前に、まずホシル。' },
  { id: 'buy-first-e', path: '/', caption: '家電の型番、メモしてありますか。\n\n型番をそのまま入れると、ホシルが販売先と価格を並べます。色や容量が違う物も並ぶことがあるので、買う前に商品ページで型番を確かめてください。' }
]);

// 楽天の商品名には【楽天1位】や送料無料などの売り文句が入るので、投稿には商品そのものの名前だけを使う。
export function threadsMediaProductName(name) {
  const cleaned = String(name || '')
    .replace(/【[^】]*】|［[^］]*］|\[[^\]]*\]|＜[^＞]*＞|<[^>]*>|★[^★]*★/gu, ' ')
    .replace(/最安[値]?|No\.?\s*1|１位|1位|ランキング|ポイント\s*\d*\s*倍|送料無料|クーポン|SALE|セール|限定|激安/giu, ' ')
    .replace(/\s+/gu, ' ').trim();
  if (cleaned.length < 4) return '';
  return cleaned.length > 30 ? `${cleaned.slice(0, 30)}…` : cleaned;
}

export function threadsMediaFacts(drops = []) {
  const list = Array.isArray(drops) ? drops : [];
  if (list.length < 3) return null;
  const top = list[0];
  const name = threadsMediaProductName(top.product_name);
  const [, month, day] = String(top.latest_date || '').split('-');
  if (!name || !month || !day || !(top.max_price > top.latest_price)) return null;
  return {
    count: list.length,
    capped: list.length >= 30,
    name,
    max_price: top.max_price,
    latest_price: top.latest_price,
    drop_rate: top.drop_rate,
    checked: `${Number(month)}/${Number(day)}`
  };
}

export function threadsMediaCaption(facts) {
  if (!facts) return '';
  const yen = (value) => `¥${Number(value).toLocaleString('ja-JP')}`;
  return `ここ2週間、ホシルの価格記録で値下がりした商品は${facts.count}件${facts.capped ? '以上' : ''}。\n`
    + `下げ幅がいちばん大きかったのは「${facts.name}」で、${yen(facts.max_price)}→${yen(facts.latest_price)}（-${facts.drop_rate}%、${facts.checked}確認）。\n`
    + '今の価格は商品ページで確認してください。';
}

function threadsMediaLink(path, contentId, key, campaignId = THREADS_MEDIA_CAMPAIGN_ID) {
  const params = new URLSearchParams({ utm_source: 'threads', utm_medium: 'social', utm_campaign: campaignId, utm_content: `${contentId}_${key.replace(/-/gu, '')}` });
  return `https://hoshilu.app${path}?${params}`;
}

// 止めた枠の post_id（既に積まれている未投稿の行を取り消すため）。
export function threadsHalvedRemovedPostIds(now = new Date(), days = 15) {
  const ids = [];
  const start = new Date(now.getTime() + JST_OFFSET_MS);
  start.setUTCHours(0, 0, 0, 0);
  for (let offset = 0; offset < days; offset += 1) {
    const parts = jstDateParts(new Date(start.getTime() + offset * DAY_MS - JST_OFFSET_MS));
    const key = dateKey(parts);
    if (key < THREADS_HALVED_FROM) continue;
    const dayIndex = Math.floor(Date.UTC(parts.year, parts.month - 1, parts.day) / DAY_MS);
    ids.push(`${THREADS_AMAZON_CAMPAIGN_ID}-${key}-am`, `${THREADS_AMAZON_CAMPAIGN_ID}-${key}`);
    if (positiveModulo(dayIndex, 2) === 1) ids.push(`${THREADS_AMAZON_CAMPAIGN_ID}-${key}-night`);
  }
  return ids;
}

const pad = value => String(value).padStart(2, '0');

function positiveModulo(value, size) {
  return ((value % size) + size) % size;
}

function jstDateParts(date) {
  const shifted = new Date(date.getTime() + JST_OFFSET_MS);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
    weekday: shifted.getUTCDay()
  };
}

function dateKey(parts) {
  return `${parts.year}-${pad(parts.month)}-${pad(parts.day)}`;
}

function scheduledAt(parts, hour, minute) {
  return new Date(Date.UTC(parts.year, parts.month - 1, parts.day, hour - 9, minute)).toISOString();
}

function mediaSlotNumber(parts, weekdays) {
  const localMidnight = Date.UTC(parts.year, parts.month - 1, parts.day);
  const weekday = new Date(localMidnight).getUTCDay();
  const mondayOffset = weekday === 0 ? -6 : 1 - weekday;
  const monday = localMidnight + mondayOffset * DAY_MS;
  const weekIndex = Math.floor((monday - SOCIAL_ROTATION_EPOCH_MONDAY_UTC) / (7 * DAY_MS));
  return weekIndex * weekdays.length + weekdays.indexOf(parts.weekday);
}

function isBuzzMediaSlot(parts, weekdays) {
  return mediaSlotNumber(parts, weekdays) % 2 === 0;
}

function buzzCaption(platform, themeLabel) {
  if (platform === 'X') {
    return `今週のHOSHILU BUZZは「${themeLabel}」。モール公式ランキングを小ジャンル別にチェック。無料会員なら火・金のテーマ更新も通知。韓国コスメやQoo10・SHEINで探したい商品の入口に。 #韓国コスメ #Qoo10 #SHEIN`;
  }
  return `今週のHOSHILU BUZZは「${themeLabel}」。モール公式ランキングを根拠に、小ジャンル別の今をチェックできます。無料会員なら、火曜・金曜にテーマが変わった時も通知。韓国コスメやQoo10・SHEINで探したい商品の入口に。@hoshilu.app #韓国コスメ #Qoo10購入品 #SHEIN購入品 #HOSHILUBUZZ`;
}

function campaignIdForContent(content) {
  return NEW_SEARCH_PROMO_CONTENT_IDS.has(content)
    ? NEW_SEARCH_LAUNCH_UTM_CAMPAIGN
    : CAMPAIGN_ID;
}

function campaignLink(platform, date, content = date, searchQuery = '', path = '/') {
  const params = new URLSearchParams({
    utm_source: platform === 'X' ? 'x' : 'instagram',
    utm_medium: 'social',
    utm_campaign: campaignIdForContent(content),
    utm_content: content
  });
  if (searchQuery) params.set('q', searchQuery);
  return `https://hoshilu.app${path}?${params}`;
}

// 2026-09-03: 日次リールの着地はトップの空欄だった。流入元別の実数では
// X 4人・Instagram 4人の着地から検索開始はほぼ0件。検索語を持てる回
// (トップ着地の曜日)は ?q= を付け、着地した時点で検索が走る状態にする。
function dailyAiActressLink(platform, date, path = '/', searchQuery = '') {
  const params = new URLSearchParams({
    utm_source: platform === 'X' ? 'x' : 'instagram',
    utm_medium: 'social',
    utm_campaign: DAILY_AI_ACTRESS_CAMPAIGN_ID,
    utm_content: `hoshilu-ai-actress-daily-${date}`
  });
  if (path === '/' && searchQuery) params.set('q', searchQuery);
  return `https://hoshilu.app${path}?${params}`;
}

function dailyAiActressCrossposts(parts) {
  const reel = DAILY_AI_ACTRESS_REELS[parts.weekday];
  const publishDate = dateKey(parts);
  const crosspostGroupId = `hoshilu-ai-actress-daily-${publishDate}`;
  return ['X', 'INSTAGRAM'].map((platform) => ({
    ...normalizeSocialPost({
      post_id: `${DAILY_AI_ACTRESS_CAMPAIGN_ID}-${platform.toLowerCase()}-${publishDate}`,
      content_id: crosspostGroupId,
      platform,
      campaign_id: DAILY_AI_ACTRESS_CAMPAIGN_ID,
      caption: `${reel.caption} ${DAILY_AI_DISCLOSURE}`,
      link: dailyAiActressLink(platform, publishDate, reel.link_path || '/', reel.query || ''),
      media_url: reel.media_url,
      scheduled_at: scheduledAt(parts, 20, 15),
      status: 'APPROVED'
    }),
    creative_asset_id: reel.creative_asset_id,
    content_format: 'REEL',
    creative_policy: DAILY_AI_ACTRESS_POLICY,
    jst_publish_date: publishDate,
    ai_generated: 1,
    crosspost_group_id: crosspostGroupId,
    // These mirror the immutable asset-ledger contract and make the generated
    // plan self-describing in tests and audit output. Publication still checks
    // the authoritative social_creative_assets row.
    persona_id: DAILY_AI_ACTRESS_PERSONA_ID,
    persona_age: 22,
    ai_actress_present: 1,
    ai_disclosure_confirmed: 1,
    caption_topics: reel.topics
  }));
}

function isCertifiedDailyAiActressPost(post) {
  const asset = DAILY_AI_ACTRESS_ASSETS.get(String(post.creative_asset_id || ''));
  const expectedGroup = `hoshilu-ai-actress-daily-${post.jst_publish_date}`;
  return Boolean(asset)
    && post.campaign_id === DAILY_AI_ACTRESS_CAMPAIGN_ID
    && post.content_id === expectedGroup
    && post.crosspost_group_id === expectedGroup
    && post.media_url === asset.media_url
    && post.content_format === 'REEL'
    && post.creative_policy === DAILY_AI_ACTRESS_POLICY
    && post.ai_generated === 1
    && post.persona_id === DAILY_AI_ACTRESS_PERSONA_ID
    && post.persona_age === 22
    && post.ai_actress_present === 1
    && post.ai_disclosure_confirmed === 1
    && post.caption.includes('※この動画はAI生成・AI加工映像です。')
    && post.caption.includes('#AI生成');
}

// query を持たない=非アフィリエイト枠。リンクを付けない。
function threadsAmazonLink(content) {
  if (!content.query) return '';
  const params = new URLSearchParams({
    utm_source: 'threads',
    utm_medium: 'social',
    utm_campaign: THREADS_AMAZON_CAMPAIGN_ID,
    utm_content: content.id,
    q: content.query
  });
  return `https://hoshilu.app/?${params}`;
}

// 依頼2(Threads publisher)と同じ180日/3件のAmazon適格販売という制約に対する
// 施策なので、13モール汎用ローテーションとは別の関数に分けている。1日1本、
// THREADS_AMAZON_POSTSを順番に繰り返す。
export function buildThreadsAmazonBoostPosts(now = new Date(), days = 14, { mediaFacts = null } = {}) {
  const posts = [];
  const start = new Date(now.getTime() + JST_OFFSET_MS);
  start.setUTCHours(0, 0, 0, 0);
  for (let offset = 0; offset < days; offset += 1) {
    const day = new Date(start.getTime() + offset * DAY_MS - JST_OFFSET_MS);
    const parts = jstDateParts(day);
    const key = dateKey(parts);
    const dayIndex = Math.floor(Date.UTC(parts.year, parts.month - 1, parts.day) / DAY_MS);
    const userSlots = THREADS_AMAZON_SLOTS.filter((slot) => !slot.seller);
    const halved = key >= THREADS_HALVED_FROM;
    const todayKey = dateKey(jstDateParts(now));
    THREADS_AMAZON_SLOTS.forEach((slot) => {
      if (halved && (slot.suffix === '-am' || slot.suffix === '')) return;
      if (halved && slot.seller && positiveModulo(dayIndex, 2) === 1) return;
      if (halved && slot.suffix === '-pm') {
        // 2026-10-17: 20:30 は買い物ノート（/media）の価格記録を使う。数字は当日 17:00 以降に、その時点の記録で入れる。
        // 2026-11-15: この日からは「買う前に、まずホシル。」の訴求（5 本を日替わり）。
        const buyFirst = key >= THREADS_BUY_FIRST_FROM;
        const facts = !buyFirst && key === todayKey ? mediaFacts : null;
        const generic = buyFirst
          ? THREADS_BUY_FIRST_POSTS[positiveModulo(dayIndex, THREADS_BUY_FIRST_POSTS.length)]
          : THREADS_MEDIA_GENERIC[positiveModulo(dayIndex, THREADS_MEDIA_GENERIC.length)];
        const content = facts
          ? { id: 'media-drops-today', path: '/media/price-drops', caption: threadsMediaCaption(facts) }
          : generic;
        const campaignId = buyFirst ? THREADS_BUY_FIRST_CAMPAIGN_ID : THREADS_MEDIA_CAMPAIGN_ID;
        posts.push(normalizeSocialPost({
          post_id: `${THREADS_AMAZON_CAMPAIGN_ID}-${key}${slot.suffix}`,
          content_id: content.id,
          platform: 'THREADS',
          campaign_id: campaignId,
          caption: content.caption,
          link: threadsMediaLink(content.path, content.id, key, campaignId),
          affiliate: false,
          scheduled_at: scheduledAt(parts, slot.hour, slot.minute),
          status: 'APPROVED'
        }));
        return;
      }
      if (slot.seller) {
        // 2026-09-19: 夜枠はセラー募集（日替わり 10 本）。post_id の接頭辞は既存キュー行を上書きするため据え置く。
        // 2026-11-01: 1 日おき（偶数日だけ）になってから dayIndex のままだと偶数番の文面しか出なかった。1 日おきの回数で回す
        const sellerOrdinal = halved ? Math.floor(dayIndex / 2) : dayIndex;
        const content = THREADS_SELLER_POSTS[positiveModulo(sellerOrdinal, THREADS_SELLER_POSTS.length)];
        const params = new URLSearchParams({ utm_source: 'threads', utm_medium: 'social', utm_campaign: THREADS_SELLER_CAMPAIGN_ID, utm_content: content.id });
        posts.push(normalizeSocialPost({
          post_id: `${THREADS_AMAZON_CAMPAIGN_ID}-${key}${slot.suffix}`,
          content_id: content.id,
          platform: 'THREADS',
          campaign_id: THREADS_SELLER_CAMPAIGN_ID,
          caption: content.caption,
          link: `https://hoshilu.app/for-sellers?${params}`,
          affiliate: false,
          scheduled_at: scheduledAt(parts, slot.hour, slot.minute),
          status: 'APPROVED'
        }));
        return;
      }
      const slotIndex = userSlots.indexOf(slot);
      // 枠数ぶん通し番号を進める。文面は60本あるので3枠/日なら一巡20日。
      // 同じ文面が再登場するまでの間隔を最大化する。
      const rotation = (dayIndex * userSlots.length + slotIndex) % THREADS_DAILY_POSTS.length;
      const content = THREADS_DAILY_POSTS[rotation];
      const link = threadsAmazonLink(content);
      posts.push(normalizeSocialPost({
        post_id: `${THREADS_AMAZON_CAMPAIGN_ID}-${key}${slot.suffix}`,
        content_id: content.id,
        platform: 'THREADS',
        campaign_id: THREADS_AMAZON_CAMPAIGN_ID,
        caption: content.caption,
        link,
        affiliate: Boolean(link),
        scheduled_at: scheduledAt(parts, slot.hour, slot.minute),
        status: 'APPROVED'
      }));
    });
  }
  return posts.filter(post => Date.parse(post.scheduled_at) > now.getTime());
}

export function buildSocialAutopilotPosts(now = new Date(), days = 14) {
  const posts = [];
  const start = new Date(now.getTime() + JST_OFFSET_MS);
  start.setUTCHours(0, 0, 0, 0);

  for (let offset = 0; offset < days; offset += 1) {
    const day = new Date(start.getTime() + offset * DAY_MS - JST_OFFSET_MS);
    const parts = jstDateParts(day);
    const key = dateKey(parts);
    // One owned 22-year-old v2 actress reel is cross-posted to both platforms
    // every JST day. The same group and asset make cross-post identity explicit;
    // the old actress-less M/W/F videos are no longer part of the daily slot.
    posts.push(...dailyAiActressCrossposts(parts));

    // Preserve the useful non-video X rotation as a supplementary 20:00 post on
    // the days where it already ran. It never substitutes for the daily actress.
    if (![1, 3, 5].includes(parts.weekday)) {
      const slot = mediaSlotNumber(parts, [0, 2, 4, 6]);
      // Even supplementary slots remain BUZZ so any seven JST days keep the
      // approved BUZZ share. Odd slots are search guides, except every third
      // odd slot reserved for sellers. Search and seller ordinals advance
      // independently so the insertion never starves a consumer theme.
      const buzzSlot = positiveModulo(slot, 2) === 0;
      const oddOrdinal = Math.floor(slot / 2);
      // 2026-09-19 大隆さん指示「SNS 含めた全ての販促で積極的にセラー募集」: 奇数枠の 2 回に 1 回をセラー向けに（従来 3 回に 1 回）。
      const sellerSlot = !buzzSlot && positiveModulo(oddOrdinal, 2) === 1;
      const sellerOrdinal = Math.floor(oddOrdinal / 2);
      const searchOrdinal = Math.floor(oddOrdinal / 2);
      const content = X_INITIAL_DATE_OVERRIDES.get(key) || (buzzSlot
        ? X_BUZZ_POSTS[positiveModulo(Math.floor(slot / 2), X_BUZZ_POSTS.length)]
        : sellerSlot
          ? X_SELLER_POSTS[positiveModulo(sellerOrdinal, X_SELLER_POSTS.length)]
          : X_SEARCH_GUIDE_POSTS[positiveModulo(searchOrdinal, X_SEARCH_GUIDE_POSTS.length)]);
      posts.push(normalizeSocialPost({
        post_id: `${CAMPAIGN_ID}-x-guide-${key}`,
        content_id: content.id,
        platform: 'X',
        campaign_id: campaignIdForContent(content.id),
        caption: content.caption,
        link: campaignLink('X', key, content.id, content.query, content.link_path || '/'),
        scheduled_at: scheduledAt(parts, 20, 0),
        status: 'APPROVED'
      }));
    }

    // Static Instagram guides remain supplementary; put them at 20:00 so the
    // daily 20:15 Reel has its own deterministic publishing slot.
    if ([2, 4, 6].includes(parts.weekday)) {
      const rotationDay = Math.floor(Date.UTC(parts.year, parts.month - 1, parts.day) / DAY_MS);
      const buzz = isBuzzMediaSlot(parts, [2, 4, 6]);
      const theme = buzzThemeFor(day);
      const content = buzz ? {
        id: `buzz-image-${theme.id}`,
        caption: buzzCaption('INSTAGRAM', theme.label),
        link_path: '/buzz',
        media_url: BUZZ_MEDIA_URL
      } : INSTAGRAM_NON_BUZZ_GUIDE_POSTS[rotationDay % INSTAGRAM_NON_BUZZ_GUIDE_POSTS.length];
      posts.push(normalizeSocialPost({
        post_id: `${CAMPAIGN_ID}-instagram-guide-${key}`,
        content_id: content.id,
        platform: 'INSTAGRAM',
        campaign_id: campaignIdForContent(content.id),
        caption: content.caption,
        link: campaignLink('INSTAGRAM', key, content.id, content.query, content.link_path || '/'),
        media_url: content.media_url,
        scheduled_at: scheduledAt(parts, 20, 0),
        status: 'APPROVED'
      }));
    }
  }
  return posts.filter(post => Date.parse(post.scheduled_at) > now.getTime());
}

export async function seedSocialAutopilotQueue(env, now = new Date()) {
  if (env.SOCIAL_AUTOPILOT_ENABLED !== 'true' || !env.PRODUCT_DB) {
    return { enabled: false, planned: 0, inserted: 0 };
  }
  // Instagram credentials are stored encrypted in D1 after OAuth. Checking only
  // static environment variables would incorrectly suppress Instagram posts even
  // though the official account is connected.
  const readiness = await socialPublisherReadinessWithStoredCredentials(env);
  // Historical reel replay is off by default. Enabling stored Instagram OAuth must
  // never make a past/manual reel appear as a new post when its external publication
  // history is not present in this D1 queue.
  const approvedModelReel = env.APPROVED_MODEL_REEL_REPLAY_ENABLED === 'true'
    && now.getTime() >= Date.parse(APPROVED_MODEL_REEL.scheduled_at)
    ? [normalizeSocialPost(APPROVED_MODEL_REEL)]
    : [];
  // Stored OAuth proves connectivity, not approval for a new evergreen series.
  // Keep future Instagram seeding behind an independent opt-in so enabling the
  // official OAuth connection cannot silently publish unrelated reels.
  const evergreen = buildSocialAutopilotPosts(now).filter(post => (
    post.platform !== 'INSTAGRAM' || env.INSTAGRAM_EVERGREEN_AUTOPILOT_ENABLED === 'true'
  ));
  // Amazon適格販売3件を優先する専用ローテーション。Threadsの認証情報とは
  // 独立に、他の常設シリーズと同じ「明示的な自動運用オプトイン」を要求する。
  const threadsEnabled = env.THREADS_EVERGREEN_AUTOPILOT_ENABLED === 'true';
  let mediaFacts = null;
  const jstHour = new Date(now.getTime() + JST_OFFSET_MS).getUTCHours();
  if (threadsEnabled && jstHour >= THREADS_MEDIA_FACTS_FROM_HOUR && jstHour <= 20) {
    try { mediaFacts = threadsMediaFacts(await loadPriceDrops(env, { now })); } catch { mediaFacts = null; }
  }
  const threadsAmazonBoost = buildThreadsAmazonBoostPosts(now, 14, { mediaFacts }).filter(() => threadsEnabled);
  // 2026-12-05 大隆さん「Amazon アフィリエイトで稼がせて。全て自動で」: Threads 毎日 21:30 の Amazon 紹介（12/12 分から）。
  // 自動 QA（PR 表記・禁止語・リンク・affiliate）で 1 つでも落ちた投稿は積まない。
  const amazonPicksThreads = threadsEnabled
    ? buildAmazonPicksThreadsDrafts(now, 14)
      .map((draft) => normalizeSocialPost(draft))
      .filter((post) => amazonPicksThreadsQa(post).length === 0)
    : [];
  // 止めた枠で既に積まれている未投稿の行は取り消す（投稿済みの行・他のキャンペーンは触らない）。
  if (threadsEnabled) try {
    await env.PRODUCT_DB.prepare(`UPDATE social_post_queue SET status='CANCELLED', last_error='THREADS_HALVED_20261017', updated_at=?2
      WHERE status='APPROVED' AND scheduled_at>?2 AND post_id IN (SELECT value FROM json_each(?1))`)
      .bind(JSON.stringify(threadsHalvedRemovedPostIds(now)), now.toISOString()).run();
  } catch {}
  const xPublishingSafety = xPublishingSafetyReadiness(env);
  // 2026-09-17 大隆さん決定（SNS 方針 v3）: 旧方針の投稿（毎日 v2 女優リール・火木土の Instagram 案内・
  // リール日/カルーセル日の X 案内）は投入しない。カルーセルは seedCarouselQueue、リールは auto-runway-reel。
  const posts = [...approvedModelReel, ...evergreen, ...threadsAmazonBoost, ...amazonPicksThreads]
    .filter(post => policyV3Allows(post))
    .filter(post => readiness[post.platform]
      && (post.platform !== 'X' || (
        xPublishingSafety.ready && env.X_EVERGREEN_AUTOPILOT_ENABLED === 'true'
      )));
  const statements = [];
  for (const planned of posts) {
    // 受付開始後は Seller 投稿から「（体験開始は準備中）」を外して投入する（2026-10-02）。
    const post = { ...planned, caption: socialTrialCaption(planned.caption, env) };
    // A finished video may be shared to Instagram and X in the same slot, but it
    // must not silently become a new APPROVED post on a later date. The only
    // recurring exception is the exact seven-asset DAILY_AI_ACTRESS_22 series:
    // its asset-ledger rows explicitly approve weekday repetition and the strict
    // predicate below prevents unrelated media from inheriting that exception.
    // Keep this decision inside the INSERT so concurrent cron invocations see
    // the same D1 history and cannot both approve a later replay.
    const completedVideo = /\.mp4(?:$|[?#])/iu.test(post.media_url) ? 1 : 0;
    const approvedCompletedVideoReuse = USER_APPROVED_REPLAY_POST_IDS.has(post.post_id)
      || isCertifiedDailyAiActressPost(post) ? 1 : 0;
    statements.push(env.PRODUCT_DB.prepare(`INSERT INTO social_post_queue
      (post_id,platform,campaign_id,content_id,caption,link,media_url,scheduled_at,status,
       affiliate,creative_asset_id,content_format,creative_policy,jst_publish_date,
       ai_generated,crosspost_group_id,approved_at,created_at,updated_at)
      VALUES (?1,?2,?3,?4,?5,?6,?7,?8,
        CASE WHEN ?11=1 AND ?13=0 AND EXISTS (
          SELECT 1 FROM social_post_queue previous
          WHERE previous.post_id<>?1
            AND previous.media_url=?7
            AND previous.scheduled_at<?8
            AND (previous.status IN ('APPROVED','PUBLISHING','PUBLISHED')
              OR previous.external_post_id<>'' OR previous.published_at<>'')
        ) THEN 'REVIEW_REQUIRED' ELSE ?12 END,
        ?9,
        ?14,?15,?16,?17,?18,?19,
        CASE WHEN ?11=1 AND ?13=0 AND EXISTS (
          SELECT 1 FROM social_post_queue previous
          WHERE previous.post_id<>?1
            AND previous.media_url=?7
            AND previous.scheduled_at<?8
            AND (previous.status IN ('APPROVED','PUBLISHING','PUBLISHED')
              OR previous.external_post_id<>'' OR previous.published_at<>'')
        ) THEN '' ELSE ?10 END,
        ?10,?10)
      ON CONFLICT(post_id) DO UPDATE SET campaign_id=excluded.campaign_id,content_id=excluded.content_id,
        caption=excluded.caption,link=excluded.link,media_url=excluded.media_url,
        scheduled_at=CASE
          WHEN social_post_queue.status='APPROVED'
            AND social_post_queue.campaign_id='hoshilu-ai-actress-daily-v1'
            AND social_post_queue.creative_policy='DAILY_AI_ACTRESS_22'
            AND strftime('%s',social_post_queue.scheduled_at) IS NOT NULL
            AND (
              social_post_queue.scheduled_at='2000-01-01T00:00:00.000Z'
              OR social_post_queue.last_error IN (
                'INSTAGRAM_CONTAINER_IN_PROGRESS','INSTAGRAM_CONTAINER_TIMEOUT',
                'INSTAGRAM_CONTAINER_EXPIRED','X_MEDIA_ASSET_FETCH_FAILED',
                'X_MEDIA_PROCESSING_TIMEOUT')
              OR social_post_queue.last_error LIKE 'Too many subrequests by single Worker invocation.%'
              OR social_post_queue.last_error='X_PUBLISH_429'
              OR social_post_queue.last_error GLOB 'X_PUBLISH_429_*'
              OR social_post_queue.last_error='INSTAGRAM_PUBLISH_429'
              OR social_post_queue.last_error GLOB 'INSTAGRAM_PUBLISH_429_*'
              OR social_post_queue.last_error GLOB 'X_MEDIA_FETCH_40[8]'
              OR social_post_queue.last_error GLOB 'X_MEDIA_FETCH_40[8]_*'
              OR social_post_queue.last_error GLOB 'X_MEDIA_FETCH_42[59]'
              OR social_post_queue.last_error GLOB 'X_MEDIA_FETCH_42[59]_*'
              OR social_post_queue.last_error GLOB 'X_MEDIA_FETCH_5[0-9][0-9]'
              OR social_post_queue.last_error GLOB 'X_MEDIA_FETCH_5[0-9][0-9]_*'
              OR social_post_queue.last_error GLOB 'X_MEDIA_INIT_40[8]'
              OR social_post_queue.last_error GLOB 'X_MEDIA_INIT_40[8]_*'
              OR social_post_queue.last_error GLOB 'X_MEDIA_INIT_42[59]'
              OR social_post_queue.last_error GLOB 'X_MEDIA_INIT_42[59]_*'
              OR social_post_queue.last_error GLOB 'X_MEDIA_INIT_5[0-9][0-9]'
              OR social_post_queue.last_error GLOB 'X_MEDIA_INIT_5[0-9][0-9]_*'
              OR social_post_queue.last_error GLOB 'X_MEDIA_APPEND_40[8]'
              OR social_post_queue.last_error GLOB 'X_MEDIA_APPEND_40[8]_*'
              OR social_post_queue.last_error GLOB 'X_MEDIA_APPEND_42[59]'
              OR social_post_queue.last_error GLOB 'X_MEDIA_APPEND_42[59]_*'
              OR social_post_queue.last_error GLOB 'X_MEDIA_APPEND_5[0-9][0-9]'
              OR social_post_queue.last_error GLOB 'X_MEDIA_APPEND_5[0-9][0-9]_*'
              OR social_post_queue.last_error GLOB 'X_MEDIA_FINALIZE_40[8]'
              OR social_post_queue.last_error GLOB 'X_MEDIA_FINALIZE_40[8]_*'
              OR social_post_queue.last_error GLOB 'X_MEDIA_FINALIZE_42[59]'
              OR social_post_queue.last_error GLOB 'X_MEDIA_FINALIZE_42[59]_*'
              OR social_post_queue.last_error GLOB 'X_MEDIA_FINALIZE_5[0-9][0-9]'
              OR social_post_queue.last_error GLOB 'X_MEDIA_FINALIZE_5[0-9][0-9]_*'
              OR social_post_queue.last_error GLOB 'X_MEDIA_STATUS_40[8]'
              OR social_post_queue.last_error GLOB 'X_MEDIA_STATUS_40[8]_*'
              OR social_post_queue.last_error GLOB 'X_MEDIA_STATUS_42[59]'
              OR social_post_queue.last_error GLOB 'X_MEDIA_STATUS_42[59]_*'
              OR social_post_queue.last_error GLOB 'X_MEDIA_STATUS_5[0-9][0-9]'
              OR social_post_queue.last_error GLOB 'X_MEDIA_STATUS_5[0-9][0-9]_*'
              OR social_post_queue.last_error GLOB 'INSTAGRAM_CREATE_40[8]'
              OR social_post_queue.last_error GLOB 'INSTAGRAM_CREATE_40[8]_*'
              OR social_post_queue.last_error GLOB 'INSTAGRAM_CREATE_42[59]'
              OR social_post_queue.last_error GLOB 'INSTAGRAM_CREATE_42[59]_*'
              OR social_post_queue.last_error GLOB 'INSTAGRAM_CREATE_5[0-9][0-9]'
              OR social_post_queue.last_error GLOB 'INSTAGRAM_CREATE_5[0-9][0-9]_*'
              OR social_post_queue.last_error GLOB 'INSTAGRAM_STATUS_40[8]'
              OR social_post_queue.last_error GLOB 'INSTAGRAM_STATUS_40[8]_*'
              OR social_post_queue.last_error GLOB 'INSTAGRAM_STATUS_42[59]'
              OR social_post_queue.last_error GLOB 'INSTAGRAM_STATUS_42[59]_*'
              OR social_post_queue.last_error GLOB 'INSTAGRAM_STATUS_5[0-9][0-9]'
              OR social_post_queue.last_error GLOB 'INSTAGRAM_STATUS_5[0-9][0-9]_*')
            THEN social_post_queue.scheduled_at
          ELSE excluded.scheduled_at END,
        affiliate=excluded.affiliate,
        creative_asset_id=excluded.creative_asset_id,
        content_format=excluded.content_format,
        creative_policy=excluded.creative_policy,
        jst_publish_date=excluded.jst_publish_date,
        ai_generated=excluded.ai_generated,
        crosspost_group_id=excluded.crosspost_group_id,
        status=CASE
          WHEN ?13=1 AND social_post_queue.status='REVIEW_REQUIRED'
            AND social_post_queue.last_error='MEDIA_REUSE_REVIEW_REQUIRED'
            THEN 'APPROVED'
          WHEN social_post_queue.status='CANCELLED'
            AND social_post_queue.last_error='SOCIAL_QUEUE_QUARANTINED_DUPLICATE_CAMPAIGN_20260813'
            THEN excluded.status
          WHEN excluded.status='REVIEW_REQUIRED' AND social_post_queue.status='APPROVED'
            THEN 'REVIEW_REQUIRED'
          ELSE social_post_queue.status END,
        approved_at=CASE
          WHEN ?13=1 AND social_post_queue.status='REVIEW_REQUIRED'
            AND social_post_queue.last_error='MEDIA_REUSE_REVIEW_REQUIRED'
            THEN excluded.approved_at
          WHEN social_post_queue.status='CANCELLED'
            AND social_post_queue.last_error='SOCIAL_QUEUE_QUARANTINED_DUPLICATE_CAMPAIGN_20260813'
            THEN excluded.approved_at
          WHEN excluded.status='REVIEW_REQUIRED' AND social_post_queue.status='APPROVED'
            THEN ''
          ELSE social_post_queue.approved_at END,
        last_error=CASE
          WHEN ?13=1 AND social_post_queue.status='REVIEW_REQUIRED'
            AND social_post_queue.last_error='MEDIA_REUSE_REVIEW_REQUIRED'
            THEN ''
          WHEN social_post_queue.status='CANCELLED'
            AND social_post_queue.last_error='SOCIAL_QUEUE_QUARANTINED_DUPLICATE_CAMPAIGN_20260813'
            THEN CASE WHEN excluded.status='REVIEW_REQUIRED'
              THEN 'MEDIA_REUSE_REVIEW_REQUIRED' ELSE '' END
          WHEN excluded.status='REVIEW_REQUIRED' AND social_post_queue.status='APPROVED'
            THEN 'MEDIA_REUSE_REVIEW_REQUIRED'
          ELSE social_post_queue.last_error END,
        updated_at=excluded.updated_at
      WHERE social_post_queue.status IN ('APPROVED','REVIEW_REQUIRED')
        OR (social_post_queue.status='CANCELLED'
          AND social_post_queue.last_error='SOCIAL_QUEUE_QUARANTINED_DUPLICATE_CAMPAIGN_20260813'
          AND social_post_queue.external_post_id=''
          AND social_post_queue.published_at='')`)
      .bind(post.post_id, post.platform, post.campaign_id, post.content_id, post.caption,
        post.link, post.media_url, post.scheduled_at, post.affiliate ? 1 : 0, now.toISOString(),
        completedVideo, post.status, approvedCompletedVideoReuse,
        String(post.creative_asset_id || ''), String(post.content_format || ''),
        String(post.creative_policy || ''), String(post.jst_publish_date || ''),
        post.ai_generated === 1 ? 1 : 0, String(post.crosspost_group_id || '')));
  }
  if (approvedModelReel.length) {
    statements.push(env.PRODUCT_DB.prepare(`UPDATE social_post_queue
      SET status='APPROVED',last_error='',updated_at=?2
      WHERE post_id=?1 AND status='FAILED'
      AND last_error IN ('INSTAGRAM_CONTAINER_IN_PROGRESS','INSTAGRAM_CONTAINER_TIMEOUT')`)
      .bind(APPROVED_MODEL_REEL.post_id, now.toISOString()));
  }
  let results = [];
  if (statements.length && typeof env.PRODUCT_DB.batch === 'function') {
    // Keep the 14-day X/Instagram/Threads plan in one ordered D1 round trip.
    // Internal-service limits are separate from the external publishing limit,
    // but batching still avoids dozens of sequential database calls.
    results = await env.PRODUCT_DB.batch(statements);
  } else {
    // Lightweight test adapters and local repositories may not implement batch.
    // Preserve statement order because replay review checks depend on earlier rows.
    for (const statement of statements) results.push(await statement.run());
  }
  const inserted = results.reduce((total, result) => total + Number(result?.meta?.changes || 0), 0);
  return { enabled: true, planned: posts.length, inserted };
}

export async function runSocialAutopilotCycle(env, now = new Date(), fetchImpl = fetch) {
  // Publishing is first: queue maintenance and metric sync can never consume
  // the invocation budget before an already-approved due post is attempted.
  const published = await runDueSocialPosts(env, now, fetchImpl);
  const seeded = await seedSocialAutopilotQueue(env, now);
  const carousels = await seedCarouselQueue(env, now);
  // 2026-09-18: リール日に承認済みリールが無ければ 19:30 JST 以降にカルーセルで代替（SNS を止めない）
  const reelFallback = await seedReelFallbackQueue(env, now);
  // 2026-10-14 大隆さん指示: 毎週木曜 20:00 JST に買い物ノート（/media）の紹介を Instagram と X へ
  const media = await seedMediaQueue(env, now);
  // 2026-10-15 大隆さん指示「今後の投稿も、実画像を踏まえて投稿して」: 今日の未投稿のフィード投稿を、その日に撮った本番画面に差し替える
  let realScreens;
  try {
    realScreens = await applyRealScreens(env, now);
  } catch (error) {
    realScreens = { enabled: true, updated: 0, error: String(error?.message || error).slice(0, 120) };
  }
  // 2026-10-17 大隆さん「ユーザー向け販促は今日からこの感じに」: 毎日 21:00 JST の「値下がり中」投稿（Instagram）を 1 本足す
  let dropsDaily;
  try {
    // 2026-11-15: 本文に「いちばん下がった商品」の 2 行を入れる（Threads と同じ数字・確認日。取れなければ今までの本文）
    let factLines = [];
    try { factLines = threadsMediaCaption(threadsMediaFacts(await loadPriceDrops(env, { now }))).split('\n').slice(0, 2).filter(Boolean); } catch { factLines = []; }
    dropsDaily = await seedDailyDropsPost(env, now, { factLines });
  } catch (error) {
    dropsDaily = { enabled: true, inserted: 0, error: String(error?.message || error).slice(0, 120) };
  }
  // 2026-12-05 大隆さん「Amazon アフィリエイトで稼がせて。全て自動で」: Instagram の Amazon 紹介（火・木・金・日 20:30 JST、自動 QA つき）
  let amazonPicksInstagram;
  try {
    amazonPicksInstagram = await seedAmazonPicksInstagram(env, now);
  } catch (error) {
    amazonPicksInstagram = { enabled: true, inserted: 0, error: String(error?.message || error).slice(0, 120) };
  }
  // 2026-12-11 大隆さん「＋ストーリーズ」（1 日 1 本・19:00 JST）
  let dailyStory;
  try {
    dailyStory = await seedDailyInstagramStory(env, now);
  } catch (error) {
    dailyStory = { enabled: true, inserted: 0, error: String(error?.message || error).slice(0, 120) };
  }
  const permalinks = await syncInstagramPublishedPermalinks(env, now, fetchImpl);
  const threadsInsights = await syncThreadsInsights(env, now, fetchImpl);
  const instagramInsights = await syncInstagramInsights(env, now, fetchImpl);
  // 2026-09-19 大隆さん指示: 旧料金（9,800円・送客料のみ）の公開済み投稿を取り下げる（SOCIAL_RETRACT_OLD_PRICING=true の間）
  const retracted = await retractOldPricingPosts(env, now, fetchImpl);
  // 2026-12-19: 大隆さんが消すと決めた投稿（印 RETRACT_REQUESTED_BY_OWNER）を消す
  const retractedByOwner = await retractRequestedPosts(env, now, fetchImpl);
  return { seeded, carousels, reelFallback, media, realScreens, dropsDaily, amazonPicksInstagram, dailyStory, published, permalinks, threadsInsights, instagramInsights, retracted, retractedByOwner };
}
