import { startPhotoTiming, startPhotoRequest, recordPhotoTokenWait, finishPhotoTiming } from '/photo-qa-timing.mjs?v=2';
const qaPreparedPhotoTimings = new WeakMap();
// Root-absolute imports keep this module valid from both /app.js and the
// atomic rollout path /assets-v147/app.js. Relative specifiers from the latter
// would incorrectly resolve to /assets-v147/*.mjs and stop the whole UI.
import { campaignContext } from '/campaign-attribution.mjs';
import { buildMarketplaceSearchKeywords } from '/marketplace-search-keywords-v2.mjs?v=147';
import { RESULT_ROW_LIMIT, excludePresentedCandidates, fallbackRecommendationCandidates, resultRowCopyFor, splitCandidateRows } from '/result-rows.mjs';
import { localizedWishLabel } from '/wish-localization.mjs';
import { safeDiscoverySearchQuery, socialDiscoverySearchLinks, swippittDiscoveryMatch, gmailShareLink } from '/discovery-actions.mjs';
import { attachVerticalTicker, detachVerticalTicker } from '/vertical-ticker.mjs';
import { createRankingConfirmationFlow, currentRankingCategoryProposal, rejectRankingCategoryProposal } from '/ranking-confirmation-flow.mjs';
import { clientSearchFailureTelemetry } from '/search-failure-telemetry.mjs';
import { growthSessionId, growthVisitorId } from '/growth-identity.mjs';
// A healthy knowledge request can include bounded query refinement plus a
// Rakuten affiliate/direct-URL retry. Multimodal requests additionally run
// Vision WEB_DETECTION and Gemini before local lookup and signed marketplace
// handoff decoration, so they need a larger single-request window. Keep screenshots to one attempt below: retrying
// the whole request would reserve and bill the Vision request twice.
const KNOWLEDGE_HTTP_TIMEOUT_MS = 25000;
const SUPPLEMENTAL_KNOWLEDGE_HTTP_TIMEOUT_MS = 45000;
const timedAbortController = timeoutMs => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  return { controller, clear: () => clearTimeout(timer) };
};
const copy = {
  JA: { hero:'商品名が分からなくても、|欲しい物を探せる。', userView:'ユーザー体験', sellerView:'セラー体験', languageLabel:'表示言語', title:'商品名が分からなくても、うまく説明できなくても大丈夫。\n見た目、見た場所、使い方。覚えていることから話してください。', titleSummary:'使い方を見る', placeholder:'例：インスタで見た、ピンクで小さいカメラみたいなもの', submit:'一緒に見つける', results:'ホシルからの提案', loading:'候補を探しています…', buy:'販売ページで確認', total:'合計', shipping:'送料', delivery:'配送目安', days:'日', error:'現在検索できません。入力内容または通信状態を確認して、もう一度お試しください。', examples:['TikTokで見た光るスマホケース','推し活で使える小さな写真プリンター','韓国っぽい透明のワイヤレスイヤホン'], wish:'この条件を見つかるまで探す', wishSaved:'検索条件を保存しました', emptyWish:'まだありません。検索して「ホシっとく」を押すと、ここに入ります。', filteredEmptyWish:'一致するものはありません。', wishTitle:'探しているもの', wishDescription:'「ホシっとく」した条件を、HOSHILUが定期的に探します。\n新しく一致する実在商品が見つかったときだけお知らせします。', watchSavedStatus:'これで毎日見なくてOK。この価格になったら知らせます。', watchTitle:'購入希望価格ウォッチ', watchDescription:'希望価格を設定すると、対象商品のAPI確認価格を定期確認し、条件を満たした場合にお知らせします。', sellerTitle:'欲しいを、|売上機会に。', sellerDescription:'米国Amazon仕入れの並行輸入商品を、在日外国人と米国商品を探す日本人へ届けます。' },
  EN: { hero:'What are you |looking for today?', userView:'Shopper', sellerView:'Seller', languageLabel:'Language', title:'You do not need to know the product name.\nAppearance, where you saw it, and how it is used. Tell us whatever you remember.', titleSummary:'How it works', placeholder:'Example: a small US car part whose name I do not know in Japanese', submit:'Find it with me', results:'Suggestions from HOSHILU', loading:'Looking for matches…', buy:'View product page', total:'Total', shipping:'Shipping', delivery:'Delivery estimate', days:'days', error:'Search is unavailable. Check your input or connection and try again.', examples:['a US-exclusive collectible figure','a small US appliance that works in Japan','a small car part whose name I forgot'], wish:'Notify me of new matches', wishSaved:'Search condition saved', emptyWish:'No saved search conditions with notifications yet.', filteredEmptyWish:'No saved conditions match your search.', wishTitle:'Saved search conditions', wishDescription:'HOSHILU regularly searches only conditions for which you explicitly enable continuous search.\nWe alert you only when a newly matched real product is found.', watchSavedStatus:'Done. No need to keep checking — we will tell you at this price.', watchTitle:'Target price watch', watchDescription:'Set a target price. We periodically check marketplace API prices and notify you when the condition is met.', sellerTitle:'Turn demand into |sales opportunities.', sellerDescription:'Connect US Amazon imports with international residents in Japan and Japanese shoppers seeking American products.' },
  ZH: { hero:'今天，您想找|什么？', userView:'买家体验', sellerView:'卖家体验', languageLabel:'显示语言', title:'不知道商品名称也没关系。\n外观、看到它的地方、用途。请告诉我们您记得的内容。', titleSummary:'查看使用方法', placeholder:'例如：不知道日语名称的美国小型汽车零件', submit:'一起寻找', results:'HOSHILU 的推荐', loading:'正在寻找候选商品…', buy:'前往销售页面确认', total:'合计', shipping:'运费', delivery:'配送预计', days:'天', error:'目前无法搜索。请确认输入或网络后重试。', examples:['美国限定收藏手办','可在日本使用的美国小家电','忘记名称的小型汽车零件'], wish:'为此条件开启新品提醒', wishSaved:'已保存搜索条件', emptyWish:'还没有设置新品提醒的搜索条件。', filteredEmptyWish:'没有符合条件的保存条件。', wishTitle:'已保存的搜索条件', wishDescription:'HOSHILU 只会定期搜索您明确启用持续搜索的条件。\n仅在发现新匹配的真实商品时通知您。', watchSavedStatus:'搞定。不用每天看价格了，到价就通知你。', watchTitle:'目标价监控', watchDescription:'设置目标价后，我们会定期检查商城API价格，并在达到条件时通知您。', sellerTitle:'把需求变成|销售机会。', sellerDescription:'将美国亚马逊进口商品带给在日外国人及寻找美国商品的日本消费者。' },
  KO: { hero:'오늘은 무엇을|찾고 있나요?', userView:'구매자', sellerView:'판매자', languageLabel:'표시 언어', title:'상품명을 몰라도 괜찮습니다.\n생김새, 본 장소, 사용법. 기억나는 것을 말해 주세요.', titleSummary:'사용법 보기', placeholder:'예: 일본어 이름을 모르는 미국산 소형 자동차 부품', submit:'함께 찾기', results:'HOSHILU 추천', loading:'후보를 찾고 있습니다…', buy:'판매 페이지에서 확인', total:'합계', shipping:'배송비', delivery:'배송 예상', days:'일', error:'현재 검색할 수 없습니다. 입력이나 연결 상태를 확인하고 다시 시도해 주세요.', examples:['미국 한정 피규어','일본에서 쓸 수 있는 미국 소형 가전','이름을 잊은 작은 자동차 부품'], wish:'이 조건으로 새 상품 알림 받기', wishSaved:'검색 조건을 저장했습니다', emptyWish:'새 상품 알림을 설정한 검색 조건이 아직 없습니다.', filteredEmptyWish:'검색과 일치하는 저장된 조건이 없습니다.', wishTitle:'저장한 검색 조건', wishDescription:'연속 검색을 명시적으로 활성화한 조건만 HOSHILU가 정기적으로 검색합니다.\n새로 일치하는 실제 상품을 찾았을 때만 알려드립니다.', watchSavedStatus:'끝. 매일 확인하지 않아도 돼요. 이 가격이 되면 알려드릴게요.', watchTitle:'목표 가격 감시', watchDescription:'목표 가격을 설정하면 쇼핑몰 API 가격을 정기적으로 확인하고 조건 충족 시 알려드립니다.', sellerTitle:'원하는 마음을|판매 기회로.', sellerDescription:'미국 Amazon 병행수입 상품을 일본 거주 외국인과 미국 상품을 찾는 일본인에게 연결합니다.' }
};
// 2026-09-03（成長戦略・方向転換指示書）: 中心価値を「欲しいもの、まとめて探す。」
// に変更する。ユーザーが Amazon → 楽天 → Yahoo! → Qoo10 → SHEIN と何個も開いて
// 回る面倒を無くすことが主訴求。「名前が分からなくても探せる」は捨てず、強い
// 2026-09-03 大隆さん指示: 第一画面から「名前が分からなくても探せます。」の
// 1行を削除し、その役割は検索欄のプレースホルダへ移す。
// 検索例はタップで即検索(画像が要る例は画像選択を開く)。
Object.assign(copy.JA,{hero:'探さなくていい。|ホシっといて。',heroSub:'スクショでも、SNSでも、うろ覚えでも。HOSHILUが見つけます。\nなければ、見つかるまで探します。',title:'商品名が分からなくても大丈夫。\n撮った写真、画像、公開投稿URL、覚えている一言から探せます。',placeholder:'何が欲しい？',examples:['韓国っぽいブラウス 3000円以内','きれいめワンピース 通勤 5000円以内','乾燥肌向けの韓国コスメ 化粧水','A4が入る 軽いトートバッグ','オフィスで履ける 白のきれいめスニーカー','玄関に置ける スリムな傘立て','秋のカーディガン 韓国風 ゆったり','洗える ワイドパンツ 黒','メンズ 白シャツ アイロン不要']});
Object.assign(copy.EN,{hero:'Stop searching. |Leave it to HOSHILU.',heroSub:'A screenshot, a social post, a vague memory. HOSHILU finds it.\nIf it is not out there yet, HOSHILU keeps looking.',title:'You do not need the product name.\nSearch from a photo, image, public post URL, or anything you remember.',placeholder:'What are you looking for?',examples:['a white bag I saw on Instagram','a Korean-style silver ring','the mattress in this screenshot','a leather tote that stands up on its own','something like these shoes','a pink lip tint I saw on social media']});
Object.assign(copy.ZH,{hero:'不用自己找了。|交给 HOSHILU。',heroSub:'截图、社交帖子、模糊的记忆都可以。HOSHILU 帮你找到。\n现在没有的话，会一直找下去。',title:'不知道商品名称也没关系。\n可通过照片、图片、公开帖子链接或记得的一句话搜索。',placeholder:'想找什么？',examples:['在 Instagram 看到的白色包','韩系银戒指','这张截图里的床垫','能自立的真皮托特包','和这双鞋相似的','在社交平台看到的粉色唇釉']});
Object.assign(copy.KO,{hero:'직접 찾지 않아도 돼요.|HOSHILU에 맡기세요.',heroSub:'스크린샷도, SNS도, 어렴풋한 기억도. HOSHILU가 찾아드립니다.\n없으면 찾을 때까지 계속 찾아요.',title:'상품명을 몰라도 괜찮습니다.\n촬영한 사진, 이미지, 공개 게시물 URL, 기억나는 한마디로 찾아보세요.',placeholder:'무엇을 찾으세요?',examples:['인스타에서 본 흰색 가방','한국풍 실버 반지','이 스크린샷 속 매트리스','자립하는 가죽 토트백','이 신발과 비슷한 것','SNS에서 본 핑크 립']});

// 2026-09-19 大隆さん決定「トップの主役は値下がり待ち」（90日計画）: 第一画面の言葉を差し替える。上の Object.assign は
// 履歴として残し、ここで hero/heroSub だけ上書きする（title/placeholder/examples はそのまま）。
Object.assign(copy.JA,{hero:'欲しい値段を、|先に決めておく。',heroSub:'値下がりしたら、HOSHILUが知らせます。\n探し続けるのはもう終わり。ホシっといて。'});
Object.assign(copy.EN,{hero:'Set your price first. |Then forget about it.',heroSub:'When it drops, HOSHILU tells you.\nNo more checking every day. Leave it to HOSHILU.'});
Object.assign(copy.ZH,{hero:'先定好想要的价格。|然后交给 HOSHILU。',heroSub:'降价时，HOSHILU 会通知你。\n不用每天去看。'});
Object.assign(copy.KO,{hero:'원하는 가격을 |먼저 정해두세요.',heroSub:'가격이 내리면 HOSHILU가 알려드립니다.\n매일 확인하지 않아도 돼요.'});
// 2026-10-02 指示書「今ほしい人が買うためのサービス」§9: 第一画面は「欲しいもの、今いくら？」。上は履歴として残す。
Object.assign(copy.JA,{hero:'欲しいもの、|今いくら？',heroSub:'スクショでも、一言でも。\n商品を見つけて。今と過去の値段を比べて、買う。'});
Object.assign(copy.EN,{hero:'Want it? |See the price now.',heroSub:'A screenshot or a few words is enough.\nFind it, compare today\'s price with the past, and buy.'});
Object.assign(copy.ZH,{hero:'想要的东西，|现在多少钱？',heroSub:'截图或一句话就够了。\n找到商品，比较现价与过去价格，然后购买。'});
Object.assign(copy.KO,{hero:'갖고 싶은 그것, |지금 얼마?',heroSub:'스크린샷이나 한마디면 충분해요.\n상품을 찾고, 지금 가격과 과거 가격을 비교해 구매하세요.'});
// 2026-09-19 同（転換率）: Turnstile の初期化に失敗しても赤文字「セキュリティ設定を確認中」を即出さず、3/6/9 秒で3回まで静かに
// やり直す（ページ全体で3回まで。検索ボタン押下時の取り直しは acquireTurnstileToken 側のまま）。関数宣言は再代入できるので、
// 巨大な起動行(末尾)を触らずにここで包む。
let turnstileInitRetries=0;const initializeTurnstileBase=initializeTurnstile;
initializeTurnstile=async function(){for(;;){try{return await initializeTurnstileBase();}catch(error){if(turnstileInitRetries>=3)throw error;turnstileInitRetries+=1;await new Promise(resolve=>setTimeout(resolve,3000*turnstileInitRetries));}}};

const actionCopy = {
  JA:{advancedSearch:'詳細検索',advancedSearchClose:'詳細検索を閉じる',deleteWishAria:'この検索条件を削除',deleteAllWishes:'すべて削除',deleteAllConfirm:'保存した検索条件をすべて削除しますか？この操作は取り消せません。',clear:'クリア',searchAgain:'もう一度検索',updateWish:'変更を保存',updated:'変更を保存しました',deleteWish:'削除',deleteConfirm:'この条件の継続検索を解除しますか？',insightTitle:'ホシってるもの',insightTemplate:'HOSHILUに預けている「欲しい」 {count}件。探し続けている条件 {enabled}件。',saveWish:'この条件を見つかるまで探す',wishSaved:'検索条件を保存しました',insightToggleLabel:'この条件を見つかるまで探す',insightToggleDescription:'HOSHILUが定期的に検索し、新しく一致する実在商品が見つかったときだけお知らせします。',saveWatch:'購入希望価格を保存',watchSaved:'購入希望価格を保存しました',bundleNote:'対象商品のAPI確認価格を定期確認し、希望価格以下になった場合にお知らせします。',discoveryTitle:'名前が分からなくても、\n記憶から探せる。',discoveryBody:'見た目、見た場所、使い方。覚えていることから話してください。',discoveryExample:'SNSで見た、ピンクの小さいカメラみたいなもの',journey:['4つの探し方から、|購入先・価格通知まで。','AIで探す・すぐ検索・ランキング・ショップから探す。|見つかった商品はweb検索とまとめて1列で出します。','探し方を選ぶ','商品名が曖昧なら「AIで探す」、分かるなら「すぐ検索」。ランキング・ショップからも探せます。','HOSHILUとweb検索を1列で','HOSHILUが2モールをまとめて比較し、その他11を含む合計最大13モールで探せます。web検索で見つけた商品も同じ列に並べます。','価格比較・価格通知・いつもの','カードの「価格比較」で最安を確認し、「🔔 価格通知」で希望価格まで待てます。よく買うものは「↻ いつもの」へ。'],copyKeywords:'検索ワードをコピー',copiedKeywords:'コピーしました'},
  EN:{advancedSearch:'Advanced search',advancedSearchClose:'Close advanced search',deleteWishAria:'Delete this saved condition',deleteAllWishes:'Delete all',deleteAllConfirm:'Delete every saved search condition? This cannot be undone.',clear:'Clear',searchAgain:'Search again',updateWish:'Save changes',updated:'Changes saved',deleteWish:'Delete',deleteConfirm:'Turn off new-match notifications for this condition?',insightTitle:'Review your saved search conditions.',insightTemplate:'{count} saved conditions, {enabled} with notifications on.',saveWish:'Save this search condition',wishSaved:'Search condition saved',insightToggleLabel:'Notify me of new matches',insightToggleDescription:'We will let you know when a new product matches this search condition.',saveWatch:'Save target price',watchSaved:'Target price saved',bundleNote:'We periodically check marketplace API prices and notify you when the product reaches your target price.',discoveryTitle:'Find it from what you remember—\neven without the name.',discoveryBody:'Appearance, where you saw it, and how it is used. Tell us whatever you remember.',discoveryExample:'A small pink camera-like thing I saw on social media',journey:['Talk to HOSHILU before you search.','Turn a vague want into a search that finds it.','Describe what you remember','A look, a use, or where you saw it is enough.','Sharpen the search','HOSHILU turns clues into product categories and precise terms.','Continue to purchase','Link directly to product pages. HOSHILU compares 2 marketplaces together, plus up to 13 in total.'],copyKeywords:'Copy search terms',copiedKeywords:'Copied'},
  ZH:{advancedSearch:'详细搜索',advancedSearchClose:'关闭详细搜索',deleteWishAria:'删除此保存条件',deleteAllWishes:'全部删除',deleteAllConfirm:'要删除所有已保存的搜索条件吗？此操作无法撤销。',clear:'清空',searchAgain:'再次搜索',updateWish:'保存更改',updated:'更改已保存',deleteWish:'删除',deleteConfirm:'要关闭此条件的新品提醒吗？',insightTitle:'回顾已保存的搜索条件。',insightTemplate:'已保存条件 {count} 项，已开启新品提醒 {enabled} 项。',saveWish:'保存此搜索条件',wishSaved:'已保存搜索条件',insightToggleLabel:'为此条件开启新品提醒',insightToggleDescription:'当有新商品符合此搜索条件时，我们会通知您。',saveWatch:'保存目标价',watchSaved:'目标价已保存',bundleNote:'我们会定期检查商城API价格，并在商品达到目标价时通知您。',discoveryTitle:'不知道名字，\n也能从记忆中寻找。',discoveryBody:'外观、看到它的地方、用途。请告诉我们您记得的内容。',discoveryExample:'在社交媒体上看到的粉色小相机一样的东西',journey:['搜索之前，先告诉 HOSHILU。','把模糊的“想要”变成更容易找到的搜索。','说出记得的线索','不知道名称也没关系，外观、用途或看到的地方即可。','优化搜索条件','HOSHILU 将线索整理为商品类别和准确关键词。','引导至购买页面','直接链接商品页面。HOSHILU可整合比较2个商城，最多可在13个商城查找。'],copyKeywords:'复制搜索词',copiedKeywords:'已复制'},
  KO:{advancedSearch:'상세 검색',advancedSearchClose:'상세 검색 닫기',deleteWishAria:'이 저장된 조건 삭제',deleteAllWishes:'전체 삭제',deleteAllConfirm:'저장한 검색 조건을 모두 삭제할까요? 되돌릴 수 없습니다.',clear:'전체 삭제',searchAgain:'다시 검색',updateWish:'변경 저장',updated:'변경을 저장했습니다',deleteWish:'삭제',deleteConfirm:'이 조건의 새 상품 알림을 해제할까요?',insightTitle:'저장한 검색 조건을 돌아보기.',insightTemplate:'저장한 조건 {count}건, 새 상품 알림 켬 {enabled}건.',saveWish:'이 검색 조건 저장',wishSaved:'검색 조건을 저장했습니다',insightToggleLabel:'이 조건으로 새 상품 알림 받기',insightToggleDescription:'이 검색 조건에 맞는 상품을 새로 찾으면 알려드립니다.',saveWatch:'목표 가격 저장',watchSaved:'목표 가격을 저장했습니다',bundleNote:'쇼핑몰 API 가격을 정기적으로 확인하고 상품이 목표 가격에 도달하면 알려드립니다.',discoveryTitle:'이름을 몰라도,\n기억에서 찾을 수 있어요.',discoveryBody:'생김새, 본 장소, 사용법. 기억나는 것을 말해 주세요.',discoveryExample:'SNS에서 본 분홍색 작은 카메라 같은 것',journey:['검색하기 전에 HOSHILU에게 말하세요.','막연한 원하는 것을 찾을 수 있는 검색으로 바꿉니다.','기억나는 대로 말하기','이름을 몰라도 생김새, 용도, 본 장소만으로 충분합니다.','검색 조건 정밀화','HOSHILU가 단서를 상품 분류와 정확한 검색어로 바꿉니다.','구매처까지 안내','상품 페이지로 바로 연결합니다. HOSHILU가 함께 비교하는 2개 쇼핑몰을 포함해 최대 13개 쇼핑몰에서 찾을 수 있습니다.'],copyKeywords:'검색어 복사',copiedKeywords:'복사했습니다'}
};
Object.assign(actionCopy.JA,{insightToggleDescription:'有効にすると、初回確認では現在の候補を基準として記録し、この時点では通知しません。以後、新しく一致する実在商品が見つかったときだけ、アプリ内と接続済みのLINE・メールへお知らせします。',frequencyLabel:'通知頻度',frequencyInstant:'すぐに通知',frequencyDaily:'1日1回',frequencyWeekly:'週1回',frequencyMuted:'通知を停止'});
Object.assign(actionCopy.EN,{insightToggleDescription:'When enabled, the first check records current candidates as the baseline and sends no alert. After that, only newly matched real products trigger alerts in the app and through connected LINE or email.',frequencyLabel:'Notification frequency',frequencyInstant:'Immediately',frequencyDaily:'Once a day',frequencyWeekly:'Once a week',frequencyMuted:'Pause notifications'});
Object.assign(actionCopy.ZH,{insightToggleDescription:'启用后，首次检查会将当前候选商品记录为基准，此时不发送通知。之后，仅在发现新匹配的真实商品时，通过应用内通知及已连接的 LINE 或电子邮件提醒您。',frequencyLabel:'通知频率',frequencyInstant:'立即通知',frequencyDaily:'每天一次',frequencyWeekly:'每周一次',frequencyMuted:'暂停通知'});
Object.assign(actionCopy.KO,{insightToggleDescription:'활성화하면 첫 확인에서 현재 후보를 기준으로 기록하고 이때는 알림을 보내지 않습니다. 이후 새로 일치하는 실제 상품을 찾았을 때만 앱과 연결된 LINE·이메일로 알려드립니다.',frequencyLabel:'알림 빈도',frequencyInstant:'즉시 알림',frequencyDaily:'하루 한 번',frequencyWeekly:'주 1회',frequencyMuted:'알림 중지'});

const navigationCopy = {
  JA:{features:['ホシル検索','購入希望価格ウォッチ'],account:'ログイン／無料登録',candidateAmazon:'Amazonでこの商品を探す'},
  EN:{features:['HOSHILU Search','Target price watch'],account:'Log in / Sign up free',candidateAmazon:'Find this product on Amazon'},
  ZH:{features:['HOSHILU 搜索','目标价监控'],account:'登录／免费注册',candidateAmazon:'在 Amazon 查找此商品'},
  KO:{features:['HOSHILU 검색','목표 가격 감시'],account:'로그인／무료 가입',candidateAmazon:'Amazon에서 이 상품 찾기'}
};
const searchModeCopy={
  // 2026-10-02 指示書「今ほしい人が買うためのサービス」§9: 主ボタンは「探す」1つ。AI相談は補助導線。
  JA:{step:'検索方法',identify:'AIに確認して探す',direct:'探す',identifySubmit:'AIに相談して探す',directSubmit:'検索'},
  EN:{step:'Search mode',identify:'Confirm with AI',direct:'Search',identifySubmit:'Ask AI first',directSubmit:'Search'},
  ZH:{step:'搜索方式',identify:'先让 AI 确认',direct:'搜索',identifySubmit:'先问 AI',directSubmit:'搜索'},
  KO:{step:'검색 방법',identify:'AI 확인 후 찾기',direct:'검색',identifySubmit:'AI에게 먼저 묻기',directSubmit:'검색'}
};
const searchInputCopy={
  JA:{cameraAction:'カメラで撮る',cameraRetake:'撮り直す',cameraPhoto:'撮影した写真',screenshotAction:'画像を選ぶ',socialAction:'投稿URLを追加',socialLabel:'HOSHILU対応形式の公開SNS投稿単体URL（Instagram・TikTok・X・Threads・Facebook・Pinterest）',notice:'候補抽出にGoogleのAIを利用。顔や住所は写さないでください。',imageReady:'この画像を商品候補の抽出に使います',removeImage:'追加した画像を削除',missing:'一言・公開投稿URL・写真・画像のどれか1つを追加してください。',imageType:'JPEG・PNG・WebPの画像を選んでください。',imageLarge:'画像が大きすぎます。別の画像を選んでください。',urlUnsupported:'Instagram・TikTok・X・Threads・Facebook・Pinterestの、HOSHILU対応形式の公開SNS投稿単体URLを入力してください。'},
  EN:{cameraAction:'Take photo',cameraRetake:'Retake',cameraPhoto:'Photo just taken',screenshotAction:'Choose image',socialAction:'Add post URL',socialLabel:'HOSHILU-supported public single-post URL (Instagram, TikTok, X, Threads, Facebook, or Pinterest)',notice:'Google AI extracts candidates. Keep faces and addresses out of frame.',imageReady:'This image will be used to extract product clues',removeImage:'Remove added image',missing:'Add a phrase, public post URL, photo, or image.',imageType:'Choose a JPEG, PNG, or WebP image.',imageLarge:'That image is too large. Choose another image.',urlUnsupported:'Enter a HOSHILU-supported public single-post URL from Instagram, TikTok, X, Threads, Facebook, or Pinterest.'},
  ZH:{cameraAction:'拍照搜索',cameraRetake:'重新拍摄',cameraPhoto:'刚拍摄的照片',screenshotAction:'选择图片',socialAction:'添加帖子链接',socialLabel:'HOSHILU 支持格式的公开社交平台单帖链接（Instagram、TikTok、X、Threads、Facebook 或 Pinterest）',notice:'识别候选商品时使用 Google AI。请勿拍入人脸或地址。',imageReady:'此图片将用于提取商品线索',removeImage:'删除已添加的图片',missing:'请添加一句描述、公开帖子链接、照片或图片。',imageType:'请选择 JPEG、PNG 或 WebP 图片。',imageLarge:'图片过大，请选择其他图片。',urlUnsupported:'请输入来自 Instagram、TikTok、X、Threads、Facebook 或 Pinterest，且格式受 HOSHILU 支持的公开单帖链接。'},
  KO:{cameraAction:'카메라로 촬영',cameraRetake:'다시 촬영',cameraPhoto:'촬영한 사진',screenshotAction:'이미지 선택',socialAction:'게시물 URL 추가',socialLabel:'HOSHILU 지원 형식의 공개 SNS 단일 게시물 URL(Instagram·TikTok·X·Threads·Facebook·Pinterest)',notice:'후보 추출에 Google AI를 사용합니다. 얼굴·주소는 찍지 마세요.',imageReady:'이 이미지를 상품 단서 추출에 사용합니다',removeImage:'추가한 이미지 삭제',missing:'한마디, 공개 게시물 URL, 사진 또는 이미지를 추가해 주세요.',imageType:'JPEG·PNG·WebP 이미지를 선택해 주세요.',imageLarge:'이미지가 너무 큽니다. 다른 이미지를 선택해 주세요.',urlUnsupported:'Instagram·TikTok·X·Threads·Facebook·Pinterest의 HOSHILU 지원 형식 공개 단일 게시물 URL을 입력해 주세요.'}
};
Object.assign(searchInputCopy.JA,{socialActionClose:'投稿URLを削除',actionsLabel:'検索の手がかりを追加',queryLabel:'欲しいものについて話す',previewAlt:'追加した画像のプレビュー',preparing:'画像を準備しています。少し待ってからもう一度押してください。',heroPromise:'AIは手がかりを理解し、HOSHILUは実際の購入先を探す。最大13モールの検索、おすすめ理由、取得元を確認できる口コミ評価・件数、モール公式ランキングから候補を見つけられます。'});
Object.assign(searchInputCopy.EN,{socialActionClose:'Remove post URL',actionsLabel:'Add a search clue',queryLabel:'Describe what you want',previewAlt:'Preview of the added image',preparing:'Preparing the image. Please wait a moment and try again.',heroPromise:'AI turns a photo into product clues; HOSHILU searches real purchase destinations. Continue to product pages we find or marketplace search pages.'});
Object.assign(searchInputCopy.ZH,{socialActionClose:'删除帖子链接',actionsLabel:'添加搜索线索',queryLabel:'描述您想找的商品',previewAlt:'已添加图片的预览',preparing:'正在处理图片，请稍候再试。',heroPromise:'AI 将照片转为商品线索，HOSHILU 寻找真实购买处，并引导至找到的商品页面或商城搜索页。'});
Object.assign(searchInputCopy.KO,{socialActionClose:'게시물 URL 삭제',actionsLabel:'검색 단서 추가',queryLabel:'원하는 상품 설명하기',previewAlt:'추가한 이미지 미리보기',preparing:'이미지를 준비하고 있습니다. 잠시 후 다시 시도해 주세요.',heroPromise:'AI가 사진을 상품 단서로 바꾸고 HOSHILU가 실제 구매처를 찾습니다. 찾은 상품 페이지나 쇼핑몰 검색으로 안내합니다.'});
const journeyStep4Copy={JA:['比較・通知・SNSへつなぐ','ランキング・AI最安比較・購入希望価格ウォッチを使い、見つからなければInstagram・X・TikTok・YouTubeでも探せます。'],EN:['Continue to comparison, alerts, and social search','Use rankings, AI price comparison, and a target price watch, then search Instagram, X, TikTok, and YouTube if needed.'],ZH:['继续比较、提醒和社交搜索','使用排行榜、AI价格比较和目标价监控，仍未找到时继续搜索 Instagram、X、TikTok 和 YouTube。'],KO:['비교·알림·SNS 검색으로 이어가기','랭킹·AI 최저가 비교·목표 가격 감시를 사용하고, 찾지 못하면 Instagram·X·TikTok·YouTube에서도 검색합니다.']};
const latestSearchAgentCopy={
  JA:['2つの探し方から、|購入先・次の候補まで。','AI確認とすぐ検索を選べ、|比較・レコメンド・通知まで続けられます。','探し方を選ぶ','商品名が曖昧なら「AIに確認」、分かるなら「すぐ検索」。','条件を検索語へ整理','AIが見た目・用途・予算を整理し、必要なときだけ候補を確認。','最大13モールと関連商品','楽天・Yahoo!をまとめて確認し、11モールの検索先と横レコメンドを提示。'],
  EN:['Two ways to search,|then products and next options.','Choose AI confirmation or direct search,|then compare, browse recommendations, and set alerts.','Choose how to search','Use AI confirmation for a vague item, or direct search when you know what to enter.','Turn clues into search terms','AI organizes appearance, use, and budget, and only asks for confirmation when needed.','Up to 13 marketplaces and related products','Review Rakuten and Yahoo together, then continue to 11 marketplace searches and horizontal recommendations.'],
  ZH:['从两种搜索方式开始，|直达购买处和下一批候选。','可选择 AI 确认或立即搜索，|并继续比较、相关推荐和提醒。','选择搜索方式','商品不明确时使用 AI 确认，已知条件时立即搜索。','整理为可搜索的条件','AI整理外观、用途和预算，只在必要时确认候选。','最多13个商城与相关商品','汇总查看乐天和Yahoo，并提供另外11个商城的搜索入口和横向推荐。'],
  KO:['두 가지 검색 방법에서,|구매처와 다음 후보까지.','AI 확인 또는 바로 검색을 선택하고,|비교·추천·알림까지 이어집니다.','검색 방법 선택','상품이 모호하면 AI 확인, 조건을 알면 바로 검색을 사용합니다.','조건을 검색어로 정리','AI가 생김새·용도·예산을 정리하고 필요할 때만 후보를 확인합니다.','최대 13개 쇼핑몰과 관련 상품','라쿠텐·Yahoo를 함께 확인하고 11개 쇼핑몰 검색과 가로 추천을 제공합니다.']
};
for(const language of Object.keys(latestSearchAgentCopy))actionCopy[language].journey=latestSearchAgentCopy[language];
const wishSearchCopy={JA:'探しているものを検索',EN:'Search saved wants',ZH:'搜索已保存的心愿',KO:'저장한 원하는 것 검색'};
// v4.2 項目10・11: 検索履歴の個別削除(×)・全削除。ローカル保存のみ(サーバー
// 同期なし)なので、削除はlocalStorageから消すだけでよく、ページ更新しても
// 復活しない。
const searchHistoryCopy={
  JA:{title:'検索履歴',deleteAll:'すべて削除',deleteAllConfirm:'検索履歴をすべて削除しますか？この操作は取り消せません。',rowDeleteAria:'この検索履歴を削除'},
  EN:{title:'Search history',deleteAll:'Delete all',deleteAllConfirm:'Delete your entire search history? This cannot be undone.',rowDeleteAria:'Delete this search history entry'},
  ZH:{title:'搜索历史',deleteAll:'全部删除',deleteAllConfirm:'要删除全部搜索历史吗？此操作无法撤销。',rowDeleteAria:'删除此搜索历史'},
  KO:{title:'검색 기록',deleteAll:'전체 삭제',deleteAllConfirm:'검색 기록을 모두 삭제할까요? 되돌릴 수 없습니다.',rowDeleteAria:'이 검색 기록 삭제'}
};
const shareCopy={
  JA:{title:'HOSHILUで探した',button:'他アプリでシェア',copy:'リンクをコピー',gmail:'Gmailで送る',include:'検索内容も投稿に含める',privacy:'初期状態では検索内容を共有しません。',tag:'#ホシルで見つけた',prefix:'HOSHILUで探しました：',copied:'投稿文とHOSHILUリンクをコピーしました'},
  EN:{title:'Found with HOSHILU',button:'Share with another app',copy:'Copy link',gmail:'Send with Gmail',include:'Include my search in the post',privacy:'Your search is not shared by default.',tag:'#FoundWithHOSHILU',prefix:'I searched with HOSHILU: ',copied:'Post text and HOSHILU link copied'},
  ZH:{title:'用 HOSHILU 找到',button:'用其他应用分享',copy:'复制链接',gmail:'用 Gmail 发送',include:'在帖子中包含搜索内容',privacy:'默认不会分享您的搜索内容。',tag:'#用HOSHILU找到',prefix:'我用 HOSHILU 搜索了：',copied:'已复制文字和 HOSHILU 链接'},
  KO:{title:'HOSHILU로 찾았어요',button:'다른 앱으로 공유',copy:'링크 복사',gmail:'Gmail로 보내기',include:'검색 내용도 게시물에 포함',privacy:'기본 상태에서는 검색 내용을 공유하지 않습니다.',tag:'#HOSHILU로찾음',prefix:'HOSHILU로 검색했어요: ',copied:'게시 문구와 HOSHILU 링크를 복사했습니다'}
};

const $ = (selector) => document.querySelector(selector);
const elements = { form:$('#knowledgeForm'), query:$('#query'), queryLabel:$('#queryLabel'), searchInputActions:$('#searchInputActions'), camera:$('#searchCamera'), cameraActionLabel:$('#cameraActionLabel'), screenshot:$('#searchScreenshot'), screenshotPreview:$('#screenshotPreview'), screenshotPreviewImage:$('#screenshotPreviewImage'), screenshotPreviewName:$('#screenshotPreviewName'), screenshotPreviewStatus:$('#screenshotPreviewStatus'), removeScreenshot:$('#removeScreenshot'), screenshotActionLabel:$('#screenshotActionLabel'), socialUrlToggle:$('#socialUrlToggle'), socialUrlActionLabel:$('#socialUrlActionLabel'), socialUrlField:$('#socialUrlField'), socialUrl:$('#socialUrl'), socialUrlLabel:$('#socialUrlLabel'), searchInputNotice:$('#searchInputNotice'), language:$('#languageSelect'), languageLabel:$('#languageLabel'), heroTitle:$('#heroTitle'), heroSub:$('#heroSub'), heroPromise:$('#heroPromise'), searchStep:$('#searchStep'), searchTitle:$('#searchTitle'), searchTitleSummary:$('#searchTitleSummary'), submitText:$('#submitText'), submit:$('#submitButton'), askAiButton:$('#askAiButton'), rankingButton:$('#rankingSearchButton'), rankingDialog:$('#rankingDialog'), rankingModes:$('#rankingModeList'), rankingStatus:$('#rankingStatus'), rankingResults:$('#rankingResults'), status:$('#status'), quick:$('#quickQueries'), searchHistorySection:$('#searchHistorySection'), searchHistoryTitle:$('#searchHistoryTitle'), searchHistoryList:$('#searchHistoryList'), deleteAllSearchHistory:$('#deleteAllSearchHistory'), results:$('#resultsSection'), resultsTitle:$('#resultsTitle'), message:$('#resultMessage'), instantMarketplace:$('#instantMarketplaceHandoff'), cards:$('#resultCards'), turnstile:$('#turnstileContainer'), install:$('#installButton'), wishList:$('#wishList'), wishTitle:$('#wishTitle'), wishDescription:$('#wishDescription'), wishFilter:$('#wishFilter'), clear:$('#clearQuery'), memberLink:$('#memberLink'), memberLogout:$('#memberLogout'), insightTitle:$('#insightTitle'), insightSummary:$('#insightSummary'), discoveryTitle:$('#discoveryTitle'), discoveryBody:$('#discoveryBody'), discoveryExample:$('#discoveryExample'), journey:[$('#journeyTitle'),$('#journeyLead'),$('#journeyStep1Title'),$('#journeyStep1Body'),$('#journeyStep2Title'),$('#journeyStep2Body'),$('#journeyStep3Title'),$('#journeyStep3Body')] };
let turnstileWidget = null; let turnstileSiteKey=''; let turnstileToken=''; let lastIssuedTurnstileToken=''; let turnstileTokenWaiter=null; let turnstileUnsupported=false; let turnstileInitPromise=null; let turnstileRecoveryPromise=null; let lastTurnstileClientError=''; let turnstileRequestQueue=Promise.resolve(); let installPrompt = null; let memberSession = null; let memberWishRecords = []; let preparedSearchImage=null; let preparedSearchImageSource=''; let searchImagePreparing=false; let searchImagePreparingSource=''; let searchImageGeneration=0; let searchAttempt=0; let searchRoot=''; let rankingCategorySelection=null; let rankingConfirmationFlow=null; let rankingRequestSequence=0; const sessionId = getSessionId();

const installCopy = {
  JA: ['iPhone / iPad：Safariの共有ボタンを押し、「ホーム画面に追加」を選びます。','Android：Chromeのメニューから「アプリをインストール」または「ホーム画面に追加」を選びます。','PC：Chrome / Edgeのアドレスバー右側にあるインストールアイコンを押します。'],
  EN: ['iPhone / iPad: In Safari, tap Share, then Add to Home Screen.','Android: In Chrome, choose Install app or Add to Home screen.','PC: In Chrome or Edge, select the install icon in the address bar.'],
  ZH: ['iPhone / iPad：在 Safari 中点击共享，然后选择“添加到主屏幕”。','Android：在 Chrome 菜单中选择“安装应用”或“添加到主屏幕”。','PC：点击 Chrome / Edge 地址栏右侧的安装图标。'],
  KO: ['iPhone / iPad: Safari에서 공유를 누른 뒤 홈 화면에 추가를 선택하세요.','Android: Chrome 메뉴에서 앱 설치 또는 홈 화면에 추가를 선택하세요.','PC: Chrome / Edge 주소창 오른쪽의 설치 아이콘을 선택하세요.']
};

function getSessionId(){ const key='mygate_session_id'; const current=localStorage.getItem(key); if(current&&/^[A-Za-z0-9_-]{16,100}$/.test(current))return current; const value=crypto.randomUUID().replaceAll('-',''); localStorage.setItem(key,value); return value; }
function selectedCopy(){ return copy[elements.language.value]||copy.JA; }
function splitEmphasis(value){ const [plain,accent='']=value.split('|'); const fragment=document.createDocumentFragment(); const first=document.createElement('span');first.className='hero-title-line';first.textContent=plain;fragment.append(first);if(accent){const span=document.createElement('span');span.className='hero-title-line hero-title-accent';span.textContent=accent;fragment.append(span);}return fragment; }
function splitLines(value){return String(value||'').split('|').map(line=>textElement('span','',line));}
// 2026-09-05 大隆さん指示: 上部の切替(AIに確認して探す/すぐ検索)は撤去。検索欄の下に「AIに商品を聞く」と
// 「すぐ検索」を常設し、押したボタンで方式を決める(既定は すぐ検索)。
let requestedSearchMode='direct';
function currentSearchMode(){return requestedSearchMode==='identify'?'identify':'direct';}
function isUsableProductQuery(value){const query=String(value||'').normalize('NFKC').trim();return query.length>=2||/^[\p{Script=Han}\p{Script=Katakana}]$/u.test(query);}
const deicticReference=/(?:\b(?:this|that|it|these|those)\b|これ|それ|あれ|この|その|あの|(?:写真|画像|スクショ|投稿|動画)の(?:これ|それ|あれ)|这个|這個|那个|那個|這|这|那|它|이거|그거|저거|이게|그게|저게|이것|그것|저것|(?:이|그|저)\s*(?:제품|상품|물건|이미지|사진|게시물))/iu;
const englishDeicticStopWords=new Set(['a','an','are','be','been','being','buy','can','could','do','does','find','for','get','i','identify','image','is','it','item','look','me','name','need','of','one','photo','picture','please','post','product','search','show','s','tell','that','the','these','thing','this','those','to','want','what','where','which','would','you','call','called','sell','sold','selling','found','obtain','obtained','available','locate','located','retail','stocked','carry','carried','supply','supplied','ship','shipped','fulfill','fulfilled','dispatch','dispatched']);
const japaneseDeicticStop=/(?:お願いします|おねがいします|教えてください|探してください|見つけてください|特定してください|検索してください|買いたいです|これ|それ|あれ|この|その|あの|教えて|探して|見つけて|特定して|検索して|調べて|欲しい|ほしい|買いたい|買える|買う|売っている|売ってる|売られている|売る|手に入ります|手に入る|取り寄せる|取り扱っている|扱っている|置いている|置いてる|見つかる|呼ばれる|呼ぶ|商品名|名前|商品|製品|品物|もの|物|やつ|画像|写真|スクショ|投稿|動画|何|なに|どれ|どこ|何処|ある|あります|ください|下さい|お願い|です|ます|って|なの|なん|名|は|が|を|の|に|で|と|か)/gu;
const chineseDeicticStop=/(?:帮我|幫我|请|請|麻烦|麻煩|给我|給我|我想要|我想买|我想買|想要|想买|想買|找一下|找找|帮忙|幫忙|是什么|是什麼|叫什么|叫什麼|告诉我|告訴我|寻找|尋找|搜索|搜一下|识别|識別|看看|购买|購買|可以买|可以買|买到|買到|有卖|有賣|出售|销售|銷售|这个|這個|那个|那個|這|这|那|它|商品|产品|產品|物品|东西|東西|图片|圖片|照片|截图|截圖|帖子|貼文|名称|名稱|名字|什么|什麼|哪个|哪個|哪里|哪裡|哪儿|哪兒|请问|請問|里的|裡的|件|张|張|找|买|買|要|的|是|吗|嗎|呢|啊|吧|我)/gu;
const koreanDeicticStop=/(?:찾아\s*주세요|찾아\s*줘|검색해\s*주세요|검색해\s*줘|알려\s*주세요|알려\s*줘|말해\s*주세요|말해\s*줘|사고\s*싶어|갖고\s*싶어|살\s*수\s*있어요|구할\s*수\s*있어요|찾을\s*수\s*있어요|이게\s*뭐야|그게\s*뭐야|저게\s*뭐야|이거|그거|저거|이게|그게|저게|이것|그것|저것|찾아|검색해|알려|말해|식별해|원해|원합니다|사요|팔아요|판매해|구해|어디서|어디|상품명|이름|상품|제품|물건|이미지|사진|스크린샷|게시물|영상|무엇|뭔지|뭐예요|뭐야|이에요|예요|주세요|줘|좀|뭐|그|저|명|은|는|이|가|을|를|의|야|요)/gu;
function deicticMeaningRemainder(value){let query=String(value||'').normalize('NFKC').toLocaleLowerCase().replace(/[!?！？。.,，、:：;；'’"“”()（）\[\]{}]/gu,' ').replace(/\s+/gu,' ').trim();if(!deicticReference.test(query))return query;return query.replace(/[a-z0-9]+/giu,token=>englishDeicticStopWords.has(token)?' ':token).replace(japaneseDeicticStop,' ').replace(chineseDeicticStop,' ').replace(koreanDeicticStop,' ').replace(/[^\p{L}\p{N}]+/gu,'');}
function isIndependentSearchText(value){const query=String(value||'').normalize('NFKC').trim();return isUsableProductQuery(query)&&Boolean(deicticMeaningRemainder(query));}
function selectedSearchInputCopy(){return searchInputCopy[elements.language.value]||searchInputCopy.JA;}
function supportedSocialUrl(value){
  try{
    const xReserved=new Set(['about','account','accounts','compose','download','explore','hashtag','help','home','i','intent','jobs','login','logout','messages','notifications','oauth','privacy','search','settings','share','signup','tos','topics']);
    const facebookReserved=new Set(['about','account','accounts','admin','ads','bookmarks','business','commerce','creatorstudio','developers','events','friends','fundraisers','gaming','groups','help','home','legal','live','login','logout','marketplace','memories','messages','notifications','pages','photos','policies','privacy','profile.php','reels','saved','search','settings','share','signup','stories','support','terms','watch']);
    const url=new URL(String(value||'').trim());
    const host=url.hostname.toLowerCase().replace(/\.$/u,'');
    if(url.protocol!=='https:'||url.username||url.password||url.port)return false;
    const path=url.pathname;
    let match=false;
    if(['instagram.com','www.instagram.com','m.instagram.com'].includes(host))match=/^\/(?:p|reel|reels|tv)\/[A-Za-z0-9_-]{5,100}\/?$/u.test(path);
    else if(['tiktok.com','www.tiktok.com','m.tiktok.com'].includes(host))match=/^\/@[A-Za-z0-9._-]{2,64}\/video\/\d{8,30}\/?$/u.test(path)||/^\/t\/[A-Za-z0-9_-]{5,100}\/?$/u.test(path);
    else if(['vm.tiktok.com','vt.tiktok.com'].includes(host))match=/^\/[A-Za-z0-9_-]{5,100}\/?$/u.test(path);
    else if(['x.com','www.x.com','mobile.x.com','twitter.com','www.twitter.com','mobile.twitter.com'].includes(host)){
      const account=path.match(/^\/([^/]+)\/(?:status|statuses)\//u)?.[1]?.toLowerCase()||'';
      match=!xReserved.has(account)&&/^\/(?:[A-Za-z0-9_]{1,50}|i\/web)\/status\/\d{5,30}(?:\/|$)/u.test(path);
    }else if(['threads.com','www.threads.com','threads.net','www.threads.net'].includes(host))match=/^\/@[A-Za-z0-9._-]{2,64}\/post\/[A-Za-z0-9_-]{5,100}\/?$/u.test(path);
    else if(['facebook.com','www.facebook.com','m.facebook.com'].includes(host)){
      const storyId=(path==='/permalink.php'||path==='/story.php')?url.searchParams.get('story_fbid'):((path==='/watch'||path==='/watch/')?url.searchParams.get('v'):'');
      const account=path.match(/^\/([^/]+)\/(?:posts|videos)\//u)?.[1]?.toLowerCase()||'';
      match=/^[A-Za-z0-9_-]{5,100}$/u.test(String(storyId||''))||/^\/reel\/[A-Za-z0-9_-]{5,100}\/?$/u.test(path)||/^\/share\/(?:p|r|v)\/[A-Za-z0-9_-]{5,100}\/?$/u.test(path)||(!facebookReserved.has(account)&&/^\/[A-Za-z0-9._-]{2,100}\/(?:posts|videos)\/[A-Za-z0-9_-]{5,100}\/?$/u.test(path));
    }else if(['pinterest.com','www.pinterest.com'].includes(host))match=/^\/pin\/[A-Za-z0-9_-]{5,100}\/?$/u.test(path);
    else if(host==='pin.it')match=/^\/[A-Za-z0-9_-]{4,100}\/?$/u.test(path);
    return match;
  }catch{return false;}
}
function fileAsDataUrl(file){return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result||''));reader.onerror=()=>reject(reader.error||new Error('IMAGE_READ_FAILED'));reader.readAsDataURL(file);});}
function canvasBlob(canvas,type,quality){return new Promise(resolve=>canvas.toBlob(resolve,type,quality));}
async function prepareSearchImage(file){
  const labels=selectedSearchInputCopy();
  if(!['image/jpeg','image/png','image/webp'].includes(file?.type)){throw new Error(labels.imageType);}
  if(file.size>15*1024*1024)throw new Error(labels.imageLarge);
  const sourceUrl=await fileAsDataUrl(file);
  const image=await new Promise((resolve,reject)=>{const node=new Image();node.onload=()=>resolve(node);node.onerror=()=>reject(new Error(labels.imageType));node.src=sourceUrl;});
  const longest=Math.max(image.naturalWidth,image.naturalHeight);const scale=Math.min(1,1600/Math.max(1,longest));
  const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
  const context=canvas.getContext('2d',{alpha:false});if(!context)throw new Error(labels.imageType);context.fillStyle='#fff';context.fillRect(0,0,canvas.width,canvas.height);context.drawImage(image,0,0,canvas.width,canvas.height);
  let blob=null;for(const quality of [.88,.76,.64,.52]){blob=await canvasBlob(canvas,'image/jpeg',quality);if(blob&&blob.size<=1900000)break;}
  if(!blob||blob.size>2*1024*1024)throw new Error(labels.imageLarge);
  const dataUrl=await fileAsDataUrl(blob);const data=dataUrl.split(',')[1]||'';if(!data)throw new Error(labels.imageType);
  return {payload:{mime_type:'image/jpeg',data},preview:dataUrl,name:String(file.name||'screenshot').slice(0,100)};
}
// 1回目が5xxで落ちた画像検索の再送用。1600px→1024px・低画質で再エンコードし、
// 解析側(Vision/Gemini)の入力量を1/3程度に減らして同じ写真でもう1回だけ試す
// (2026-09-02: 「認識できませんでした」を構造的に減らす)。失敗時は元の画像を返す。
async function shrinkPreparedSearchImage(payload){
  try{
    if(!payload?.data)return payload;
    const image=await new Promise((resolve,reject)=>{const node=new Image();node.onload=()=>resolve(node);node.onerror=()=>reject(new Error('IMAGE_DECODE_FAILED'));node.src=`data:${payload.mime_type||'image/jpeg'};base64,${payload.data}`;});
    const longest=Math.max(image.naturalWidth,image.naturalHeight);if(longest<=1024)return payload;
    const scale=1024/longest;const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
    const context=canvas.getContext('2d',{alpha:false});if(!context)return payload;context.fillStyle='#fff';context.fillRect(0,0,canvas.width,canvas.height);context.drawImage(image,0,0,canvas.width,canvas.height);
    const blob=await canvasBlob(canvas,'image/jpeg',.6);if(!blob)return payload;
    const dataUrl=await fileAsDataUrl(blob);const data=dataUrl.split(',')[1]||'';return data?{mime_type:'image/jpeg',data}:payload;
  }catch{return payload;}
}
function clearPreparedSearchImage(){searchImageGeneration+=1;preparedSearchImage=null;preparedSearchImageSource='';searchImagePreparing=false;searchImagePreparingSource='';if(elements.camera)elements.camera.value='';if(elements.screenshot)elements.screenshot.value='';if(elements.screenshotPreviewImage)elements.screenshotPreviewImage.removeAttribute('src');elements.screenshotPreview?.classList.add('hidden');elements.screenshotPreview?.removeAttribute('aria-busy');if(elements.cameraActionLabel)elements.cameraActionLabel.textContent=selectedSearchInputCopy().cameraAction;}
function hasSupplementalSearchInput(){return Boolean(preparedSearchImage||String(elements.socialUrl?.value||'').trim());}
function setSearchMode(mode){requestedSearchMode=mode==='identify'?'identify':'direct';const labels=searchModeCopy[elements.language.value]||searchModeCopy.JA;if(elements.askAiButton)elements.askAiButton.textContent=labels.identifySubmit;if(elements.submitText)elements.submitText.textContent=labels.directSubmit;}
function setLanguage(language){
  const t=copy[language]||copy.JA;const nav=navigationCopy[language]||navigationCopy.JA;const modes=searchModeCopy[language]||searchModeCopy.JA;const inputLabels=searchInputCopy[language]||searchInputCopy.JA;
  window.HoshiluI18n?.apply(language);document.documentElement.lang={JA:'ja',EN:'en',ZH:'zh-CN',KO:'ko'}[language]||'ja';localStorage.setItem('mygate_language',language);elements.language.value=language;
  elements.heroTitle.replaceChildren(splitEmphasis(t.hero));if(elements.heroSub&&t.heroSub)renderHeroSub(elements.heroSub,t.heroSub);elements.languageLabel.textContent=t.languageLabel;if(elements.searchStep)elements.searchStep.textContent=modes.step;elements.searchTitleSummary.textContent=t.titleSummary;elements.searchTitle.replaceChildren(...t.title.split('\n').map(line=>{const span=document.createElement('span');span.textContent=line;return span;}));elements.query.placeholder=t.placeholder;
  if(elements.heroPromise)elements.heroPromise.textContent=inputLabels.heroPromise;if(elements.queryLabel)elements.queryLabel.textContent=inputLabels.queryLabel;if(elements.searchInputActions)elements.searchInputActions.setAttribute('aria-label',inputLabels.actionsLabel);if(elements.cameraActionLabel)elements.cameraActionLabel.textContent=preparedSearchImageSource==='CAMERA'?inputLabels.cameraRetake:inputLabels.cameraAction;if(elements.screenshotActionLabel)elements.screenshotActionLabel.textContent=inputLabels.screenshotAction;if(elements.socialUrlActionLabel)elements.socialUrlActionLabel.textContent=elements.socialUrlToggle?.getAttribute('aria-expanded')==='true'?inputLabels.socialActionClose:inputLabels.socialAction;if(elements.socialUrlLabel)elements.socialUrlLabel.textContent=inputLabels.socialLabel;if(elements.searchInputNotice)elements.searchInputNotice.textContent=inputLabels.notice;if(elements.screenshotPreviewStatus)elements.screenshotPreviewStatus.textContent=searchImagePreparing?inputLabels.preparing:inputLabels.imageReady;if(searchImagePreparing&&searchImagePreparingSource==='CAMERA'&&elements.screenshotPreviewName)elements.screenshotPreviewName.textContent=inputLabels.cameraPhoto;if(elements.screenshotPreviewImage)elements.screenshotPreviewImage.alt=inputLabels.previewAlt;if(elements.removeScreenshot)elements.removeScreenshot.setAttribute('aria-label',inputLabels.removeImage);
  elements.resultsTitle.textContent=t.results;elements.wishTitle.textContent=t.wishTitle;elements.wishDescription.replaceChildren(...t.wishDescription.split('\n').map(line=>{const span=document.createElement('span');span.textContent=line;return span;}));const actions=actionCopy[language]||actionCopy.JA;elements.clear.setAttribute('aria-label',actions.clear);elements.clear.textContent=actions.clear;elements.discoveryTitle.replaceChildren(...actions.discoveryTitle.split('\n').map(line=>{const span=document.createElement('span');span.textContent=line;return span;}));elements.discoveryBody.textContent=actions.discoveryBody;elements.discoveryExample.textContent=actions.discoveryExample;elements.journey.forEach((node,index)=>{node.replaceChildren(...(index<2?splitLines(actions.journey[index]):[document.createTextNode(actions.journey[index])]));});elements.quick.replaceChildren(...t.examples.map(example=>{const b=document.createElement('button');b.type='button';b.className='chip';b.textContent=example;b.addEventListener('click',()=>{elements.query.value=example;elements.query.focus();});return b;}));setSearchMode(currentSearchMode());renderWishes();
}
const baseSetLanguage=setLanguage;setLanguage=function(language){baseSetLanguage(language);renderQuickExamples(language);renderSearchHistory();};
document.addEventListener('hoshilu:languagechange',event=>{const step4=journeyStep4Copy[event.detail?.language]||journeyStep4Copy.JA;$('#journeyStep4Title').textContent=step4[0];$('#journeyStep4Body').textContent=step4[1];});
function textElement(tag,className,text){ const node=document.createElement(tag); if(className)node.className=className; node.textContent=String(text||''); return node; }
// v4.2 項目14: SHOPLIST_JP/MUSINSA_JPは新規検索導線には出なくなったが、既存
// のAIウォッチ・注文履歴等に保存済みのデータを表示する際に必要なため表示名
// は残す。LOFT_JP以降が今回追加した5モール。
function marketplaceLabel(value){ return {AMAZON_JP:'Amazon',RAKUTEN_JP:'楽天市場',QOO10_JP:'Qoo10',SHEIN_JP:'SHEIN',ZOZOTOWN_JP:'ZOZOTOWN',SHOPLIST_JP:'SHOPLIST',MUSINSA_JP:'MUSINSA',BUYMA_JP:'BUYMA',SNKRDUNK_JP:'SNKRDUNK',YAHOO_JP:'Yahoo!ショッピング',LOFT_JP:'ロフト',HANDS_JP:'ハンズ',MATSUKIYO_JP:'マツキヨココカラ',COSME_JP:'@cosme',ABCMART_JP:'ABC-MART'}[value]||String(value||''); }
// 楽天/Yahoo!内のモール公式店(ZOZOTOWN・ハンズ・マツキヨ・@cosme・ABC-MART)
// のオファーは、サーバが official_store を付けてくる。表示ラベルにだけ使い、
// 並び順(total_cost昇順)には一切影響させない(モール平等の方針)。ラベルは
// 「◯◯公式 楽天市場店」のように取得元を明記し、モール本体と誤認させない。
function offerMarketplaceLabel(offer){ return offer?.official_store?.label||marketplaceLabel(offer?.marketplace); }
function outboundRel(marketplace){return String(marketplace||'').toUpperCase()==='AMAZON_JP'?'sponsored nofollow noopener noreferrer':'noopener noreferrer';}
function priorityListingBadge(offer,language){if(offer?.priority_listing!==true)return null;return textElement('span','priority-listing-badge',language==='EN'?'Priority listing':language==='ZH'?'优先刊登':language==='KO'?'우선 노출':'優先出品');}
function formatMoney(value,currency,language){ const number=Number(value||0); if(!Number.isFinite(number)||number<=0)return''; try{return new Intl.NumberFormat({JA:'ja-JP',EN:'en-US',ZH:'zh-CN',KO:'ko-KR'}[language]||'ja-JP',{style:'currency',currency:currency||'JPY',maximumFractionDigits:0}).format(number);}catch{return`${currency||'JPY'} ${Math.round(number).toLocaleString()}`;} }
function offerDetail(offer,t,language){ if(!offer)return''; const total=formatMoney(offer.total_cost,offer.currency,language); const shipping=Number(offer.shipping_fee||0)>0?formatMoney(offer.shipping_fee,offer.currency,language):''; const delivery=Number(offer.delivery_days||0)>0?`${t.delivery} ${Number(offer.delivery_days)}${t.days}`:''; return[offerMarketplaceLabel(offer),total?`${t.total} ${total}`:'',shipping?`${t.shipping} ${shipping}`:'',delivery].filter(Boolean).join(' · '); }
function getWishes(){try{const value=JSON.parse(localStorage.getItem('mygate_wishes')||'[]');return Array.isArray(value)?value.filter(item=>typeof item==='string'&&item.trim()):[];}catch{return[];}}
function setWishes(values){localStorage.setItem('mygate_wishes',JSON.stringify(values.slice(0,100)));}
function getSearchHistory(){try{const value=JSON.parse(localStorage.getItem('hoshilu_member_search_history')||'[]');return Array.isArray(value)?value.filter(item=>typeof item==='string'&&item.trim()).slice(0,20):[];}catch{return[];}}
function rememberMemberSearch(query){if(!memberSession)return;const value=String(query||'').trim().slice(0,180);if(!value)return;const history=[value,...getSearchHistory().filter(item=>item!==value)].slice(0,20);localStorage.setItem('hoshilu_member_search_history',JSON.stringify(history));updateDiscoveryExample();renderQuickExamples();renderSearchHistory();}
// v4.2 項目10・11: 検索履歴の個別削除・全削除。hoshilu_member_search_history
// はサーバー同期を持たないlocalStorage専用のキーなので(syncMemberWishesの
// ようなAPI往復が無い)、ここで削除すればページ更新後も復活しない。
function setSearchHistory(values){localStorage.setItem('hoshilu_member_search_history',JSON.stringify(values.slice(0,20)));}
function deleteSearchHistoryEntry(value){setSearchHistory(getSearchHistory().filter(item=>item!==value));updateDiscoveryExample();renderQuickExamples();renderSearchHistory();}
function deleteAllSearchHistory(){const history=getSearchHistory();if(!history.length)return;const t=searchHistoryCopy[elements.language.value]||searchHistoryCopy.JA;if(!confirm(t.deleteAllConfirm))return;localStorage.removeItem('hoshilu_member_search_history');updateDiscoveryExample();renderQuickExamples();renderSearchHistory();}
function searchHistoryRowDeleteButton(value,t){const button=document.createElement('button');button.type='button';button.className='search-history-row-delete';button.textContent='×';button.setAttribute('aria-label',`${t.rowDeleteAria}: ${value}`);button.addEventListener('click',event=>{event.preventDefault();event.stopPropagation();deleteSearchHistoryEntry(value);});return button;}
function searchHistoryRow(value,t){const row=document.createElement('li');row.className='search-history-row';const apply=document.createElement('button');apply.type='button';apply.className='search-history-apply';apply.textContent=value;apply.title=value;apply.addEventListener('click',()=>{elements.query.value=value;elements.clear.classList.remove('hidden');focusSearch();});row.append(apply,searchHistoryRowDeleteButton(value,t));return row;}
function renderSearchHistory(){if(!elements.searchHistorySection)return;const t=searchHistoryCopy[elements.language.value]||searchHistoryCopy.JA;if(elements.searchHistoryTitle)elements.searchHistoryTitle.textContent=t.title;if(elements.deleteAllSearchHistory)elements.deleteAllSearchHistory.textContent=t.deleteAll;const history=memberSession?getSearchHistory():[];elements.searchHistorySection.classList.toggle('hidden',!history.length);if(elements.deleteAllSearchHistory){elements.deleteAllSearchHistory.classList.toggle('hidden',!history.length);elements.deleteAllSearchHistory.onclick=deleteAllSearchHistory;}if(elements.searchHistoryList){elements.searchHistoryList.replaceChildren(...history.map(value=>searchHistoryRow(value,t)));attachVerticalTicker(elements.searchHistoryList,{intervalMs:4200});}}
const discoveryIdeas=[
  {match:/camera|photo|写真|カメラ|撮影|相机|照片|카메라|사진/i,JA:'スマホの写真をその場で印刷できる、手のひらサイズのもの',EN:'A palm-sized thing that prints phone photos on the spot',ZH:'可以现场打印手机照片的掌上小物',KO:'스마트폰 사진을 바로 인쇄하는 손바닥 크기의 물건'},
  {match:/推し|アイドル|figure|collect|フィギュア|收藏|偶像|피규어|덕질/i,JA:'推しのグッズを光らせて飾れる、透明な小さいケース',EN:'A small clear case that lights up collectibles on display',ZH:'可以发光展示收藏品的小型透明盒',KO:'최애 굿즈를 빛나게 전시하는 작은 투명 케이스'},
  {match:/beauty|makeup|skin|美容|メイク|化粧|美妆|护肤|뷰티|메이크업/i,JA:'外出先で髪やメイクを直せる、充電式の小さいもの',EN:'A small rechargeable thing for fixing hair or makeup on the go',ZH:'外出时可整理头发或补妆的充电式小物',KO:'외출 중 머리나 메이크업을 고치는 충전식 작은 물건'},
  {match:/car|車|ドライブ|汽车|车载|자동차|차량/i,JA:'車内をすっきり使える、取り付けが簡単な収納グッズ',EN:'An easy-to-install organizer that keeps a car tidy',ZH:'安装简单、让车内更整洁的收纳用品',KO:'설치가 쉽고 차 안을 깔끔하게 하는 수납용품'},
  {match:/lamp|light|room|部屋|ライト|照明|灯|房间|조명|방/i,JA:'部屋の雰囲気を変えられる、置くだけの小さいライト',EN:'A small light you can place anywhere to change a room’s mood',ZH:'随手摆放就能改变房间氛围的小灯',KO:'놓기만 해도 방 분위기를 바꾸는 작은 조명'},
  {match:/kitchen|cook|料理|キッチン|厨房|烹饪|주방|요리/i,JA:'一人分の料理が手軽に作れる、洗いやすい小型家電',EN:'An easy-clean compact appliance for cooking one portion',ZH:'适合一人份料理、容易清洗的小家电',KO:'1인분 요리를 쉽게 만들고 세척하기 편한 소형 가전'}
];
function personalizedDiscoveryExample(language){if(!memberSession)return'';const history=getSearchHistory();if(!history.length)return'';const recent=history.slice(0,5).join(' ');const idea=discoveryIdeas.find(item=>item.match.test(recent));if(idea)return idea[language]||idea.JA;const seed=history[0].split(' / ')[0].slice(0,48);const templates={JA:`${seed}に合いそうな、まだ名前を知らない便利グッズ`,EN:`A useful product related to “${seed}” whose name I do not know yet`,ZH:`与“${seed}”有关、但我还不知道名称的实用商品`,KO:`“${seed}”와 관련 있지만 아직 이름을 모르는 편리한 제품`};return templates[language]||templates.JA;}
function updateDiscoveryExample(){const language=elements.language.value||'JA';const actions=actionCopy[language]||actionCopy.JA;elements.discoveryExample.textContent=personalizedDiscoveryExample(language)||actions.discoveryExample;}
// 2026-08-08: 履歴由来の「次の検索例」は検索履歴と同じ文字列を×なしで
// 直下に再掲していた。利用者には消せない検索履歴に見えるため、会員時は
// この重複欄を表示せず、×付きの正式な履歴だけを残す。
// 検索窓のすぐ下の枠。ここは「何も打たずに1タップで試せる」唯一の場所なのに、
// 以前は setLanguage が組み立てた例示チップをこの関数が丸ごと消して、
// 会員登録リンク1個だけに置き換えていた。訪問68→検索開始21(離脱69%)という
// 実測に対して、初回訪問者に最初に見せるものが登録の案内だけ、という状態
// だった。例示チップを戻し、登録の案内はその後ろへ回す。
//
// チップは検索窓へ入れるだけでなく、そのまま検索を実行する。入力だけで
// 止めると、利用者が次の操作を探すことになり「1タップで試せる」という
// 利点が消えるため。
function dailyExamples(pool,count=3,now=Date.now()){const list=Array.isArray(pool)?pool:[];if(list.length<=count)return list.slice();const day=Math.floor((now+9*60*60*1000)/86400000);const start=(day*count)%list.length;return Array.from({length:count},(_,index)=>list[(start+index)%list.length]);}
// 2026-10-20 大隆さん「販促は季節やトレンドを読むこと大切よ」: 時期ごとの例（src/season-calendar.mjs と同じ。テストで一致を確かめる）。期間外は従来の例。
const SEASON_EXAMPLES=[['10-15','10-31',['ツイード風 ショートカーディガン','中綿ベスト ハイネック レディース','乾燥肌向けの韓国コスメ 化粧水','チェック柄 ボリュームマフラー','モカブラウン フレアスカート','卓上 加湿器 おしゃれ','ショートブーツ 歩きやすい 黒','ボーダー タートルニット','ハロウィン 仮装 大人 簡単']],['11-01','11-15',['ショート丈 中綿ジャケット','裏起毛 ワイドパンツ 黒','電気毛布 洗える','ボアフリース ジャケット レディース','ムートンブーツ 軽い','加湿器 寝室 静か','メンズ ダウンベスト 薄手','シャギーニット カーディガン','ハンドクリーム ギフト 韓国']],['11-16','11-30',['ウールコート ロング 黒','冬用 スニーカー 防水 レディース','ホットカーペット 2畳','ニットワンピース 韓国風','A4が入る 通勤トート 軽い','洗濯洗剤 まとめ買い','メンズ 裏起毛 パーカー','ファーバッグ 小さめ','韓国コスメ クッションファンデ']],['12-01','12-25',['マフラー カシミヤ風 ギフト','手袋 スマホ対応 レディース','韓国コスメ コフレ','ネックレス 華奢 ゴールド','パーティー ワンピース 冬','大掃除 便利グッズ','メンズ 財布 二つ折り ギフト','ニット帽 韓国風','クリスマスプレゼント 5000円以内']],['12-26','12-31',['ロングコート 黒 レディース','スノーブーツ 防水 軽い','大掃除 洗剤 まとめ買い','ニット カーディガン 白','メンズ ダウンジャケット 軽量','お正月 飾り 玄関','マフラー 大判 チェック','手袋 スマホ対応 メンズ','乾燥肌向けの韓国コスメ 化粧水']]];
function seasonExamples(now=Date.now()){const date=new Date(now+9*60*60*1000).toISOString().slice(5,10);const found=SEASON_EXAMPLES.find(([from,to])=>from<=date&&date<=to);return found?found[2]:null;}
function renderQuickExamples(language=elements.language.value||'JA'){
  elements.quick.replaceChildren();
  // ログイン会員には検索履歴が別途出るので、この枠ごと隠す(重複表示を避ける)。
  elements.quick.classList.toggle('hidden',Boolean(memberSession));
  if(memberSession)return;
  // 2026-10-19 大隆さん OK（入口の改善案 1）: 例は検索窓のすぐ下に置き、日本語は 9 個から日替わりで 3 個だけ出す
  // 同日「服に寄せる」: 9 個のうち 7 個を服・バッグ・靴に（3 個ずつの組は 服 2 + ほか 1、服 2 + ほか 1、服 3）。
  // （文字だけで探せる例。押すとそのまま検索が始まる）。
  const pool=(language==='JA'&&seasonExamples())||(copy[language]||copy.JA).examples||[];
  const examples=language==='JA'?dailyExamples(pool):pool;
  for(const example of examples){
    const chip=document.createElement('button');
    chip.type='button';chip.className='chip';chip.textContent=example;
    chip.addEventListener('click',()=>{
      elements.query.value=example;
      elements.clear.classList.remove('hidden');
      // 「このスクショの…」「この靴に似た…」のように画像が前提の例は、文字だけで
      // 検索せず画像選択を開く(選んだ時点で通常の画像検索の流れに乗る)。
      if(/(?:この|these|this|这|이 )/u.test(example)&&/(?:スクショ|靴|screenshot|shoes|截图|鞋|스크린샷|신발)/u.test(example)&&elements.screenshot){
        elements.query.focus();
        elements.screenshot.click();
        return;
      }
      // 例示チップは入力だけで止めず、そのまま検索開始まで進める。
      if(typeof elements.form.requestSubmit==='function')elements.form.requestSubmit();
      else elements.form.dispatchEvent(new Event('submit',{cancelable:true,bubbles:true}));
    });
    elements.quick.append(chip);
  }
  const link=document.createElement('a');
  link.className='chip member-example-cta';
  link.href='/login.html';
  link.textContent={JA:'無料会員登録で検索履歴を保存',EN:'Sign up free to save search history',ZH:'免费注册后保存搜索历史',KO:'무료 가입 후 검색 기록 저장'}[language]||'無料会員登録で検索履歴を保存';
  elements.quick.append(link);
}
function getWatchPreferences(){try{const value=JSON.parse(localStorage.getItem('hoshilu_watch_preferences')||'[]');return Array.isArray(value)?value:[];}catch{return[];}}
function watchOptionsFor(query){const item=getWatchPreferences().find(saved=>saved.query===query);return Number(item?.target_price_jpy)>=100?[false,true,false,false]:[false,false,false,false];}
function watchFrequencyFor(query){const item=getWatchPreferences().find(saved=>saved.query===query);return['INSTANT','DAILY','WEEKLY','MUTED'].includes(item?.frequency)?item.frequency:'INSTANT';}
function storeWatchPreference(query,options,asin='',frequency=watchFrequencyFor(query),target={}){const current=getWatchPreferences();const item={asin:String(asin||''),query:String(query||'').trim(),options:options.map(Boolean),frequency,target_price_jpy:Number(target.target_price_jpy)||null,target_product_key:String(target.target_product_key||''),target_product_name:String(target.target_product_name||''),target_image_url:/^https:\/\//u.test(String(target.target_image_url||''))?String(target.target_image_url).slice(0,500):'',updatedAt:new Date().toISOString()};localStorage.setItem('hoshilu_watch_preferences',JSON.stringify([item,...current.filter(saved=>saved.query!==item.query)].slice(0,100)));}
function removeLocalWish(query){setWishes(getWishes().filter(item=>item!==query));localStorage.setItem('hoshilu_watch_preferences',JSON.stringify(getWatchPreferences().filter(item=>item.query!==query)));}
function recordFor(query){return memberWishRecords.find(item=>item.query_text===query);}
// 2026-09-06 大隆さん指示（§27）: どこから来た人が希望価格を入れたのか数えられるよう、
// 保存時に流入元と匿名の visitor/session を一緒に送る（サーバー側で1件だけ記録する）。
function watchAttributionPayload(){
  const attribution=window.HoshiluGrowthAttribution||{};const identity=window.HoshiluGrowthIdentity||{};
  const pick=fn=>{try{return String(fn?.()||'');}catch{return '';}};
  return{...attribution,visitor_id:pick(identity.visitorId),session_id:pick(identity.sessionId)};
}
function payloadFor(query,_options,frequency=watchFrequencyFor(query),target={}){const targetPrice=Number(target.target_price_jpy)||null;return{...watchAttributionPayload(),query,language:elements.language.value,watch_sale:false,watch_price:Boolean(targetPrice),watch_coupon:false,watch_restock:false,watch_frequency:frequency,...(targetPrice?{target_price_jpy:targetPrice,target_product_key:String(target.target_product_key||''),target_product_name:String(target.target_product_name||''),...(target.watch_kind==='POST_PURCHASE'?{watch_kind:'POST_PURCHASE',purchase_price_jpy:Number(target.purchase_price_jpy)||targetPrice+1}:{})}:{})};}
// 2026-09-20 大隆さん指示: 値下がり待ちに商品画像を出す。希望額と一緒に画像 URL（https）を price_condition に添える。
{const basePayloadFor=payloadFor;payloadFor=function(query,options,frequency,target={}){const payload=basePayloadFor(query,options,frequency,target);const image=String(target?.target_image_url||'');if(payload.target_price_jpy&&/^https:\/\//u.test(image))payload.price_condition={...(payload.price_condition||{}),target_image_url:image.slice(0,500)};return payload;};}
// 2026-09-20 指示書 §P0: サーバーが上限（保存100／探し中10／値下がり待ち10）で 409 を返した時は、その文言をそのまま見せる。
// /api/member/wishes への fetch だけを包む（保存・更新の各関数はそのまま。GET の limits/usage もここで受ける）。
let wishLimitNotice=null,wishUsage=null,lastWishPersist=null;
async function captureWishLimit(response){if(!response||response.status!==409)return;try{const body=await response.clone().json();if(body?.message)wishLimitNotice={kind:String(body.limit_kind||''),message:String(body.message),usage:body.usage||null,limits:body.limits||null};}catch{}}
function takeWishLimitNotice(){const notice=wishLimitNotice;wishLimitNotice=null;return notice;}
{const nativeFetch=window.fetch.bind(window);window.fetch=async(input,init)=>{const response=await nativeFetch(input,init);try{const url=String(typeof input==='string'?input:input?.url||'');if(url.includes('/api/member/wishes')){await captureWishLimit(response);if(response.ok&&String(init?.method||'GET').toUpperCase()==='GET'&&url.endsWith('/api/member/wishes')){const body=await response.clone().json();wishUsage=body?.limits&&body?.usage?{limits:body.limits,usage:body.usage}:wishUsage;}}}catch{}return response;};}
function saveWish(query,options=watchOptionsFor(String(query||'').trim()),target={}){const value=String(query||'').trim();if(!value)return false;setWishes([value,...getWishes().filter(item=>item!==value)]);storeWatchPreference(value,options,target.target_product_key||'',watchFrequencyFor(value),target);renderWishes();if(memberSession)lastWishPersist=persistMemberWish(value,options,target);return true;}
async function persistMemberWish(query,options=watchOptionsFor(query),target={}){try{const response=await fetch('/api/member/wishes',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(payloadFor(query,options,watchFrequencyFor(query),target))});if(response.ok){const record=(await response.json()).wish;memberWishRecords=[record,...memberWishRecords.filter(item=>item.wish_id!==record.wish_id)];return record;}}catch{}return null;}
// HOSHILU INSIGHT v1.0: 保存した検索条件専用の保存/更新経路。AIウォッチ
// (🔔)のsaveWish/persistMemberWish/payloadForとは完全に別経路であり、
// watch_sale/watch_price/watch_coupon/watch_restockには一切触れない -
// サーバー側(member-wish-v2.mjs)がCOALESCEで既存のAIウォッチ設定を
// 温存するので、この経路から送るのはnotify_new_matchとwatch_frequencyだけ
// でよい。
async function persistInsightWatch(query,notifyNewMatch,frequency){try{const response=await fetch('/api/member/wishes',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({query,language:elements.language.value,notify_new_match:notifyNewMatch,watch_frequency:frequency})});if(response.ok){const record=(await response.json()).wish;memberWishRecords=[record,...memberWishRecords.filter(item=>item.wish_id!==record.wish_id)];storeWatchPreference(query,[record.watch_sale,record.watch_price,record.watch_coupon,record.watch_restock].map(Boolean),record.target_product_key||'',record.watch_frequency,record);return record;}}catch{}return null;}
async function updateInsightWatch(record,notifyNewMatch,frequency){try{const response=await fetch(`/api/member/wishes/${record.wish_id}`,{method:'PATCH',headers:{'content-type':'application/json'},body:JSON.stringify({notify_new_match:notifyNewMatch,watch_frequency:frequency})});if(response.ok){const updated=(await response.json()).wish;const merged={...record,...updated};memberWishRecords=[merged,...memberWishRecords.filter(item=>item.wish_id!==record.wish_id)];storeWatchPreference(merged.query_text,[merged.watch_sale,merged.watch_price,merged.watch_coupon,merged.watch_restock].map(Boolean),merged.target_product_key||'',merged.watch_frequency,merged);return merged;}}catch{}return null;}
// 検索結果ページの「この条件で新着を通知」ボタン(section5)から呼ばれる。
async function saveInsightWatch(query){const value=String(query||'').trim();if(!value)return false;setWishes([value,...getWishes().filter(item=>item!==value)]);renderWishes();if(memberSession){const currentFrequency=watchFrequencyFor(value);const resumeFrequency=currentFrequency==='MUTED'?'INSTANT':currentFrequency;const record=await persistInsightWatch(value,true,resumeFrequency);if(record)storeWatchPreference(value,[record.watch_sale,record.watch_price,record.watch_coupon,record.watch_restock].map(Boolean),record.target_product_key||'',record.watch_frequency,record);return Boolean(record)&&insightEnabledFor(value);}return true;}
function wishSavedCopy(){if(memberSession)return selectedCopy().wishSaved;return{JA:'この端末に条件を保存しました（登録後、通知を明示的に有効化できます）',EN:'Saved on this device (after signing up, explicitly enable alerts)',ZH:'已保存到此设备（注册后请明确启用通知）',KO:'이 기기에 저장했습니다 (가입 후 알림을 명시적으로 활성화하세요)'}[elements.language.value]||'Saved on this device';}
function wishSaveFailedCopy(){return{JA:'端末には保存しましたが、通知設定に失敗しました。もう一度お試しください。',EN:'Saved on this device, but alert setup failed. Please try again.',ZH:'已保存到此设备，但通知设置失败。请重试。',KO:'기기에는 저장했지만 알림 설정에 실패했습니다. 다시 시도해 주세요.'}[elements.language.value]||'Saved locally, but alert setup failed. Please try again.';}
function insightEnabledFor(query){const record=recordFor(query);return Boolean(record?.notify_new_match)&&Boolean(record?.insight_enabled_at)&&String(record?.watch_frequency||'MUTED').toUpperCase()!=='MUTED';}
// 2026-09-16 大隆さん指示: 補足コピーの改行。行は \n で固定し、行の中は文（。/ . 区切り）を
// inline-block にして、スマホでも文の途中で折り返さない（「見つけま／す。」を出さない）。
function renderHeroSub(target,text){
  const lines=String(text||'').split('\n').map(line=>line.trim()).filter(Boolean);
  target.replaceChildren(...lines.map(line=>{
    const block=document.createElement('span');block.className='hero-sub-line';
    const sentences=line.match(/[^。.]+[。.]?\s*/g)||[line];
    block.append(...sentences.map(sentence=>textElement('span','hero-sub-sentence',sentence.trim())));
    return block;
  }));
}
function renderMemberState(){if(memberSession){elements.memberLink.textContent=memberSession.name||window.HoshiluI18n?.t('nav.member',elements.language.value)||'無料会員';elements.memberLink.href='#wishTitle';elements.memberLogout.classList.remove('hidden');}else{elements.memberLink.textContent=(navigationCopy[elements.language.value]||navigationCopy.JA).account;elements.memberLink.href='/login.html';elements.memberLogout.classList.add('hidden');}updateDiscoveryExample();renderQuickExamples();renderSearchHistory();}
async function syncMemberWishes(){try{const sessionResponse=await fetch('/api/member/session',{cache:'no-store'});if(!sessionResponse.ok)return;memberSession=(await sessionResponse.json()).member;renderMemberState();const local=getWishes();for(const query of local){const saved=getWatchPreferences().find(item=>item.query===query)||{};await persistMemberWish(query,watchOptionsFor(query),saved);}const response=await fetch('/api/member/wishes',{cache:'no-store'});if(!response.ok)return;memberWishRecords=(await response.json()).wishes||[];memberWishRecords.forEach(item=>storeWatchPreference(item.query_text,[item.watch_sale,item.watch_price,item.watch_coupon,item.watch_restock].map(Boolean),item.target_product_key||'',item.watch_frequency,item));const merged=[...memberWishRecords.map(item=>item.query_text),...local].filter((value,index,array)=>value&&array.indexOf(value)===index);setWishes(merged);renderWishes();}catch{}}
function renderInsight(){const actions=actionCopy[elements.language.value]||actionCopy.JA;const wishes=getWishes();const enabled=wishes.filter(query=>insightEnabledFor(query)).length;elements.insightTitle.textContent=actions.insightTitle;elements.insightSummary.textContent=actions.insightTemplate.replace('{count}',String(wishes.length)).replace('{enabled}',String(enabled));renderHoshiStatus();renderKeptProducts();}
// 2026-09-15 指示書 §8/§9「ホシってるもの」: 預けている「欲しい」を4状態で見せる。
// 見つかりました = 未読の INSIGHT_NEW_MATCH / PRICE_DROP 通知がある条件、値下がり待ち = 希望価格あり、
// 探しています = 継続探索オン、あとで見る = 保存のみ。数字は会員の実データだけから数える。
const hoshiStatusCopy={
  JA:{searching:'探しています',found:'見つかりました',waiting:'値下がり待ち',later:'あとで見る',hint:{searching:'HOSHILUが定期的に探しています',found:'新しい候補があります',waiting:'希望価格になったら知らせます',later:'保存だけしています'}},
  EN:{searching:'Searching',found:'Found',waiting:'Waiting for a price drop',later:'Saved for later',hint:{searching:'HOSHILU keeps looking',found:'New candidates are in',waiting:'We will tell you at your price',later:'Saved only'}},
  ZH:{searching:'寻找中',found:'已找到',waiting:'等待降价',later:'稍后再看',hint:{searching:'HOSHILU 会定期寻找',found:'有新的候选',waiting:'到目标价时通知您',later:'仅已保存'}},
  KO:{searching:'찾는 중',found:'찾았습니다',waiting:'가격 인하 대기',later:'나중에 보기',hint:{searching:'HOSHILU가 정기적으로 찾습니다',found:'새 후보가 있습니다',waiting:'희망 가격이 되면 알려드립니다',later:'저장만 했습니다'}}
};
function hoshiStatusCounts(){
  const found=new Set((memberNotifications||[]).filter(item=>!item.read_at&&['INSIGHT_NEW_MATCH','PRICE_DROP','SHOP_DEMAND_MATCH'].includes(String(item.event_type||''))).map(item=>String(item.wish_id||'')));
  const counts={searching:0,found:0,waiting:0,later:0};
  for(const query of getWishes()){
    const record=recordFor(query);
    if(record&&found.has(String(record.wish_id||''))){counts.found+=1;continue;}
    if(Number(record?.target_price_jpy)>0){counts.waiting+=1;continue;}
    if(insightEnabledFor(query)){counts.searching+=1;continue;}
    counts.later+=1;
  }
  return counts;
}
function renderHoshiStatus(){
  const box=document.querySelector('#hoshiStatus');if(!box)return;
  const c=hoshiStatusCopy[elements.language.value]||hoshiStatusCopy.JA;
  const counts=hoshiStatusCounts();
  // 2026-09-20 大隆さん指示: 停止位置は見出しが見えるように（各ブロックの外枠へ。scroll-margin-top は mywatch.css）。
  // 「あとで見る」は「探しています」と同じ場所に飛んでいたので、専用ブロック #laterWishes を描いてそこへ。
  const targets={searching:'#mywish',found:'#mywatch',waiting:'#entrustedWatches',later:'#laterWishes'};
  renderLaterWishes(c);
  box.replaceChildren(...['searching','found','waiting','later'].map(key=>{
    const tile=document.createElement('button');tile.type='button';tile.className=`hoshi-status-tile ${key}${counts[key]?' active':''}`;tile.dataset.state=key;
    const limitFor={searching:wishUsage?.limits?.searching,waiting:wishUsage?.limits?.price_watch}[key];
    tile.append(textElement('strong','hoshi-status-count',limitFor?`${counts[key]}/${limitFor}`:String(counts[key])),textElement('span','hoshi-status-label',c[key]),textElement('small','hoshi-status-hint',c.hint[key]));
    tile.addEventListener('click',()=>document.querySelector(targets[key])?.scrollIntoView({behavior:'smooth',block:'start'}));
    return tile;
  }));
}
// 「あとで見る」= 保存だけ（継続検索オフ・希望価格なし）の条件。行を押すと「探しているもの」の同じ行を開く。
function renderLaterWishes(c){
  const list=document.querySelector('#laterList');if(!list)return;
  const later=getWishes().filter(query=>{const record=recordFor(query);return !(Number(record?.target_price_jpy)>0)&&!insightEnabledFor(query);});
  const laterCopy=laterWishesCopy[elements.language.value]||laterWishesCopy.JA;
  if(!later.length){list.replaceChildren(textElement('p','empty',laterCopy.empty));return;}
  list.replaceChildren(...later.map(query=>{
    const row=document.createElement('button');row.type='button';row.className='later-wish-row';
    row.append(textElement('span','later-wish-label',localizedWishLabel(query,elements.language.value)),textElement('small','later-wish-action',laterCopy.open));
    row.addEventListener('click',()=>{
      const label=localizedWishLabel(query,elements.language.value);
      const item=[...document.querySelectorAll('#wishList .wish-item')].find(node=>node.querySelector('.wish-item-label')?.textContent===label);
      if(item){item.open=true;item.scrollIntoView({behavior:'smooth',block:'center'});}
      else document.querySelector('#mywish')?.scrollIntoView({behavior:'smooth',block:'start'});
    });
    return row;
  }));
}
const laterWishesCopy={
  JA:{empty:'まだありません。保存だけした条件（継続検索オフ・希望価格なし）がここに並びます。',open:'開いて設定 →'},
  EN:{empty:'Nothing yet. Saved-only searches (no ongoing search, no target price) appear here.',open:'Open settings →'},
  ZH:{empty:'暂无。仅保存的条件（未持续搜索、无目标价）会显示在这里。',open:'打开设置 →'},
  KO:{empty:'아직 없습니다. 저장만 한 조건(계속 찾기 꺼짐·희망 가격 없음)이 여기에 표시됩니다.',open:'열어서 설정 →'}
};
// HOSHILU INSIGHT delete controls (2026-08-07 request). Removing an AI Watch
// item used to mean opening the row's <details>, finding 削除 in the editor
// and confirming - three interactions to undo one. The same removal now also
// hangs off a one-tap button on the row itself, so this is the single
// implementation both paths call: local list, stored watch preferences, the
// in-memory member records and the server record all have to go together, or
// a deleted watch reappears on the next render/reload.
async function deleteWish(value){
  const record=recordFor(value);
  removeLocalWish(value);
  memberWishRecords=memberWishRecords.filter(item=>item.query_text!==value);
  if(record)await fetch(`/api/member/wishes/${record.wish_id}`,{method:'DELETE'});
}
// Bulk delete keeps its confirm: one row is trivially re-added by searching
// again, the whole list is not.
async function deleteAllWishes(actions){
  const values=getWishes();
  if(!values.length||!confirm(actions.deleteAllConfirm))return;
  for(const value of values)await deleteWish(value);
  renderWishes();
}
function wishRowDeleteButton(value,actions){
  const button=document.createElement('button');
  button.type='button';
  button.className='wish-row-delete';
  button.textContent='×';
  button.setAttribute('aria-label',`${actions.deleteWishAria}: ${value}`);
  // Inside <summary>, a click would otherwise toggle the <details> open as
  // well as delete the row it belongs to.
  button.addEventListener('click',async event=>{
    event.preventDefault();
    event.stopPropagation();
    await deleteWish(value);
    renderWishes();
  });
  return button;
}
// HOSHILU INSIGHTは保存検索の新着通知だけを扱う。個別商品の購入希望価格
// ウォッチは検索結果カードのダイアログから設定する。
function wishItem(value,t,actions){const details=document.createElement('details');details.className='wish-item';const summary=document.createElement('summary');summary.append(textElement('span','wish-item-label',localizedWishLabel(value,elements.language.value)),wishRowDeleteButton(value,actions));const editor=document.createElement('div');editor.className='wish-editor';const toggleRow=document.createElement('label');toggleRow.className='insight-toggle';const toggleInput=document.createElement('input');toggleInput.type='checkbox';toggleInput.checked=insightEnabledFor(value);toggleRow.append(toggleInput,document.createTextNode(` ${actions.insightToggleLabel}`));const toggleDescription=textElement('p','insight-toggle-description',actions.insightToggleDescription);const frequency=document.createElement('select');frequency.setAttribute('aria-label',actions.frequencyLabel);[['INSTANT',actions.frequencyInstant],['DAILY',actions.frequencyDaily],['WEEKLY',actions.frequencyWeekly],['MUTED',actions.frequencyMuted]].forEach(([key,label])=>{const option=document.createElement('option');option.value=key;option.textContent=label;frequency.append(option);});frequency.value=watchFrequencyFor(value);const controls=document.createElement('div');controls.className='wish-controls';const search=document.createElement('button');search.type='button';search.textContent=actions.searchAgain;search.addEventListener('click',()=>{elements.query.value=value;elements.clear.classList.remove('hidden');focusSearch();});const update=document.createElement('button');update.type='button';update.textContent=actions.updateWish;const remove=document.createElement('button');remove.type='button';remove.className='danger';remove.textContent=actions.deleteWish;const status=textElement('p','wish-edit-status','');update.addEventListener('click',async()=>{const notifyNewMatch=toggleInput.checked;setWishes([value,...getWishes().filter(item=>item!==value)]);const record=recordFor(value);if(record)await updateInsightWatch(record,notifyNewMatch,frequency.value);else if(memberSession)await persistInsightWatch(value,notifyNewMatch,frequency.value);renderWishes();});remove.addEventListener('click',async()=>{if(!confirm(actions.deleteConfirm))return;await deleteWish(value);renderWishes();});controls.append(search,update,remove);editor.append(toggleRow,toggleDescription,frequency,controls,status);details.append(summary,editor);return details;}
function wishCycle(wishes,t,actions){const cycle=document.createElement('div');cycle.className='wish-cycle';cycle.append(...wishes.map(value=>wishItem(value,t,actions)));return cycle;}
// 2026-09-06 大隆さん指示（§25）: 会員が「いま HOSHILU に何を任せているか」を
// 一覧で見られるようにする。希望価格を決めた商品だけを、決めた金額と一緒に出す。
// 希望額に加えて、2026-09-21 大隆さん指示によりサーバーが返す「直近に API で確認できた価格」も出す。
// ここに出す価格は必ず API 確認済みの実測値で、AI 推定価格や推測は出さない。
function entrustedWatchRows(){
  return (memberWishRecords||[]).filter(item=>Number(item?.target_price_jpy)>0);
}
function renderEntrustedWatches(){
  const list=document.querySelector('#entrustedList');
  if(!list)return;
  const rows=entrustedWatchRows();
  if(!memberSession){list.replaceChildren(textElement('p','empty','無料会員でログインすると、値下がり待ちの商品を確認できます。'));return;}
  if(!rows.length){list.replaceChildren(textElement('p','empty','まだありません。検索結果の「価格通知」から、欲しい価格を入れてください。'));return;}
  const yen=value=>`${Number(value).toLocaleString('ja-JP')}円`;
  list.replaceChildren(...rows.map(item=>{
    const row=document.createElement('div');row.className='entrusted-row';
    const name=String(item.target_product_name||item.query_text||'').trim();
    // 2026-09-20 大隆さん指示: 楽天のように商品画像＋短い商品名（文字より視認性）。画像が無い行は頭文字のタイルを出す。
    const media=document.createElement('div');media.className='entrusted-row-media';
    const imageUrl=String(item.target_image_url||'');
    if(/^https:\/\//u.test(imageUrl)){const img=document.createElement('img');img.src=window.HoshiluImage?.upgrade?.(imageUrl,300)||imageUrl;img.alt='';img.loading='lazy';img.referrerPolicy='no-referrer';media.append(img);}
    else media.append(textElement('span','entrusted-row-media-fallback',name.slice(0,2)));
    const body=document.createElement('div');body.className='entrusted-row-body';
    body.append(textElement('span','entrusted-row-name',name));
    row.append(media,body);
    const postPurchase=String(item.watch_kind||'')==='POST_PURCHASE';
    body.append(textElement('span','entrusted-row-price',postPurchase
      ?`買った値段（${yen(item.purchase_price_jpy||Number(item.target_price_jpy)+1)}）より安くなったら知らせます`
      :`${yen(item.target_price_jpy)}になったら知らせます`));
    // 2026-09-21 大隆さん指示「今の価格を常に提示してほしい」: 希望額まで下がっていなくても
    // 見比べて買えるように、直近に API で確認できた価格と、その確認時刻を出す。
    // 推定価格は出さない。まだ確認できていない行は 0 円ではなく「まだ確認できていません」と書く。
    const lastPrice=Number(item.last_price_jpy)||0;
    const observedAt=String(item.last_price_observed_at||'');
    if(lastPrice>0){
      const when=observedAt?new Date(observedAt):null;
      const whenText=when&&!Number.isNaN(when.getTime())?`${when.toLocaleString('ja-JP',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'})}時点`:'確認時刻不明';
      const gap=lastPrice-Number(item.target_price_jpy);
      const now=textElement('span','entrusted-row-now',`いまの価格 ${yen(lastPrice)}（${whenText}）`);
      if(gap<=0)now.classList.add('entrusted-row-now-reached');
      body.append(now);
      if(gap>0)body.append(textElement('span','entrusted-row-gap',`希望額まで あと${yen(gap)}`));
    }else{
      body.append(textElement('span','entrusted-row-now entrusted-row-now-unknown','いまの価格はまだ確認できていません'));
    }
    if(postPurchase&&item.expires_at){
      body.append(textElement('span','entrusted-row-note',`${new Date(item.expires_at).toLocaleDateString('ja-JP')}まで見張ります`));
    }
    const again=document.createElement('button');again.type='button';again.className='entrusted-row-search';again.textContent='いまの価格を見る';
    again.addEventListener('click',()=>{elements.query.value=name;elements.clear.classList.remove('hidden');submitSearchNow();});
    // 2026-09-17 大隆さん報告「削除ボタンがない」: 値下がり待ちを本人がやめられるようにする（会員 DB の wish を削除）
    const remove=document.createElement('button');remove.type='button';remove.className='entrusted-row-remove';remove.textContent='やめる';
    remove.addEventListener('click',async()=>{if(!confirm('この値下がり待ちをやめますか？'))return;remove.disabled=true;await deleteWish(String(item.query_text||name));renderWishes();});
    const actions=document.createElement('div');actions.className='entrusted-row-actions';actions.append(again,remove);
    body.append(actions);
    return row;
  }));
}
function renderWishes(){const allWishes=getWishes(),term=String(elements.wishFilter?.value||'').trim().toLocaleLowerCase(),wishes=term?allWishes.filter(value=>`${value} ${localizedWishLabel(value,elements.language.value)}`.toLocaleLowerCase().includes(term)):allWishes,t=selectedCopy(),actions=actionCopy[elements.language.value]||actionCopy.JA;elements.wishFilter.placeholder=wishSearchCopy[elements.language.value]||wishSearchCopy.JA;const deleteAll=document.querySelector('#deleteAllWishes');if(deleteAll){deleteAll.textContent=actions.deleteAllWishes;deleteAll.classList.toggle('hidden',!allWishes.length);deleteAll.onclick=()=>deleteAllWishes(actionCopy[elements.language.value]||actionCopy.JA);}elements.wishList.classList.remove('circular');elements.wishList.onscroll=null;if(!wishes.length){elements.wishList.replaceChildren(textElement('p','empty',term?t.filteredEmptyWish:t.emptyWish));renderInsight();renderEntrustedWatches();return;}const first=wishCycle(wishes,t,actions);if(wishes.length<=5){elements.wishList.replaceChildren(first);renderInsight();renderEntrustedWatches();return;}const second=wishCycle(wishes,t,actions);elements.wishList.classList.add('circular');elements.wishList.replaceChildren(first,second);elements.wishList.onscroll=()=>{const cycleHeight=first.offsetHeight+9;if(elements.wishList.scrollTop>=cycleHeight)elements.wishList.scrollTop-=cycleHeight;};renderInsight();renderEntrustedWatches();}
// AI Lowest-Price Compare gap-fill (Phase C item 12/13, 2026-08-07).
//
// The price-comparison panel only lists marketplaces with a CONFIRMED total
// including shipping. A mall can still carry this exact product without a
// confirmed price (no shipping figure, stock unknown), and dropping those
// hid a real place to buy it.
//
// These entries come from candidate.offers - the same per-product offer list
// the confirmed prices come from - filtered to the ones with a tracked
// product URL but no confirmed total. So every link here opens the SAME
// product's page on that mall. It is deliberately NOT built from
// result.marketplace_search_links: those are whole-query search links, which
// would send the user to a keyword search results page rather than to this
// product, and would list malls that were never shown to carry it at all.
// No price is displayed, because none was confirmed - HOSHILU never
// estimates one.
function unverifiedMarketplaceLinks(offers,language){
  const seen=new Set();
  const links=(Array.isArray(offers)?offers:[]).filter(offer=>{
    const marketplace=String(offer?.marketplace||'');
    if(!offer?.tracking_url||!marketplace||Number(offer?.total_cost)>0||seen.has(marketplace))return false;
    seen.add(marketplace);
    return true;
  }).map(offer=>({marketplace:offer.marketplace,label:offerMarketplaceLabel(offer),url:offer.tracking_url}));
  if(!links.length)return null;
  const labels={JA:'同じ商品が見つかったモール（価格未確認）',EN:'Same product on these marketplaces (price unverified)',ZH:'在这些商城找到同一商品（价格未确认）',KO:'같은 상품이 있는 쇼핑몰 (가격 미확인)'};
  const wrap=document.createElement('div');
  wrap.className='price-compare-gap';
  wrap.append(textElement('span','price-compare-gap-label',labels[language]||labels.JA));
  const node=marketplaceLinks(links,true);
  if(node)wrap.append(node);
  return wrap.childElementCount>1?wrap:null;
}
function renderOfferOptions(candidate,t,language){const source=candidate.offers?.length?candidate.offers:[candidate.selected_offer];const linked=source.filter(o=>o?.tracking_url).slice(0,10);if(!linked.length)return null;const priced=linked.filter(o=>Number(o.total_cost)>0).sort((a,b)=>Number(a.total_cost)-Number(b.total_cost));if(!priced.length){const list=document.createElement('div');list.className='offer-list';linked.forEach(offer=>{const link=document.createElement('a');link.className='offer-link';link.dataset.marketplace=String(offer.marketplace||'');link.href=offer.tracking_url;link.target='_blank';link.rel=outboundRel(offer.marketplace);const badge=priorityListingBadge(offer,language);if(badge)link.append(badge);link.append(textElement('strong','',`${offerMarketplaceLabel(offer)}で見る`),textElement('span','',offerDetail(offer,t,language).replace(`${offerMarketplaceLabel(offer)} · `,'')));list.append(link);});return list;}const labels={JA:{button:'価格を比較',heading:`送料込み価格が確認できた${priced.length}モール`,verified:'確認済み送料込み価格',open:'商品ページへ'},EN:{button:'Compare prices',heading:`${priced.length} verified totals including shipping`,verified:'Verified total including shipping',open:'Open product page'},ZH:{button:'比较价格',heading:`已确认${priced.length}个商城的含运费价格`,verified:'已确认含运费价格',open:'前往商品页面'},KO:{button:'가격 비교',heading:`배송비 포함 가격이 확인된 ${priced.length}개 쇼핑몰`,verified:'확인된 배송비 포함 가격',open:'상품 페이지로'}}[language]||null;if(priced.length===1){const offer=priced[0];const link=document.createElement('a');link.className='price-offer single-price-offer';link.dataset.marketplace=String(offer.marketplace||'');link.href=offer.tracking_url;link.target='_blank';link.rel=outboundRel(offer.marketplace);const badge=priorityListingBadge(offer,language);if(badge)link.append(badge);link.append(textElement('span','price-rank',labels.verified),textElement('strong','',offerMarketplaceLabel(offer)),textElement('b','',formatMoney(offer.total_cost,offer.currency,language)),textElement('small','',`${t.shipping} ${formatMoney(offer.shipping_fee||0,offer.currency,language)} · ${labels.open}`));const gap=unverifiedMarketplaceLinks(linked,language);if(!gap)return link;const singleWrap=document.createElement('div');singleWrap.className='price-comparison single-price-comparison';singleWrap.append(link,gap);return singleWrap;}const wrap=document.createElement('div');wrap.className='price-comparison';const button=document.createElement('button');button.type='button';button.className='price-compare-button';button.textContent=labels.button;button.setAttribute('aria-expanded','false');const panel=document.createElement('div');panel.className='price-compare-panel hidden';panel.append(textElement('strong','price-compare-heading',labels.heading));const scroller=document.createElement('div');scroller.className='price-offer-scroll';priced.forEach((offer,index)=>{const link=document.createElement('a');link.className='price-offer';link.dataset.marketplace=String(offer.marketplace||'');link.href=offer.tracking_url;link.target='_blank';link.rel=outboundRel(offer.marketplace);const badge=priorityListingBadge(offer,language);if(badge)link.append(badge);link.append(textElement('span','price-rank',`NO. ${index+1}`),textElement('strong','',offerMarketplaceLabel(offer)),textElement('b','',formatMoney(offer.total_cost,offer.currency,language)),textElement('small','',Number(offer.shipping_fee||0)>0?`${t.shipping} ${formatMoney(offer.shipping_fee,offer.currency,language)} · ${labels.open}`:`${t.shipping} 0 · ${labels.open}`));scroller.append(link);});panel.append(scroller);const gap=unverifiedMarketplaceLinks(linked,language);if(gap)panel.append(gap);button.addEventListener('click',()=>{const open=panel.classList.toggle('hidden')===false;button.setAttribute('aria-expanded',String(open));if(open)panel.scrollIntoView({behavior:'smooth',block:'nearest'});});wrap.append(button,panel);return wrap;}
function allMarketplacesButton(){const labels={JA:'全部のモールで探す',EN:'Search all marketplaces',ZH:'在所有商城查找',KO:'모든 쇼핑몰에서 찾기'};const link=document.createElement('a');link.href='#marketplaceFallback';link.className='buy-link all-marketplaces-button';link.textContent=labels[elements.language.value]||labels.JA;link.addEventListener('click',event=>{event.preventDefault();document.querySelector('.marketplace-fallback')?.scrollIntoView({behavior:'smooth',block:'center'});});return link;}
// 2026-09-03 指示書 §18–21「登録は後」: 検索 → 発見 → 欲しい → 保存したい → 登録。
// 「♡ ホシっとく」は登録なしで即保存(端末内)。押した後に初めて「他の端末にも
// 残す」「値下がり/新商品を知らせる」で無料登録へ誘う。保存先は商品単位。
const KEPT_PRODUCTS_KEY='hoshilu_kept_products';
const keepCopy={
  JA:{keep:'♡ 気になる',kept:'♥ 気になる',keptStatus:'「ホシる中」に入れました。',guestCta:'無料登録で、値下がりやセールも知らせる →',memberCta:'ホシる中で見る →',bellGuest:'🔔 値下がり・新商品を知らせる（無料登録 30秒）→'},
  EN:{keep:'♡ Keep',kept:'♥ Kept',keptStatus:'Kept on this device.',guestCta:'Sign up free for price-drop and sale alerts →',memberCta:'Open my page →',bellGuest:'🔔 Alert me on price drops (free, 30 sec) →'},
  ZH:{keep:'♡ 先收着',kept:'♥ 已收藏',keptStatus:'已保存到此设备。',guestCta:'免费注册，接收降价和促销通知 →',memberCta:'查看我的页面 →',bellGuest:'🔔 降价·新品通知（免费注册 30 秒）→'},
  KO:{keep:'♡ 찜해두기',kept:'♥ 찜함',keptStatus:'이 기기에 저장했어요.',guestCta:'무료 가입하고 가격 인하·세일 알림 받기 →',memberCta:'마이페이지 보기 →',bellGuest:'🔔 가격 인하·신상품 알림 (무료 가입 30초) →'}
};
function getKeptProducts(){try{const value=JSON.parse(localStorage.getItem(KEPT_PRODUCTS_KEY)||'[]');return Array.isArray(value)?value:[];}catch{return[];}}
function keptProductKey(candidate){return String(candidate?.record_key||candidate?.asin||candidate?.display_name||candidate?.product_name||'').slice(0,200);}
function isKeptProduct(candidate){const key=keptProductKey(candidate);return Boolean(key)&&getKeptProducts().some(item=>item.key===key);}
// 2026-09-20 大隆さん報告: 検索結果の商品は画像を image_urls（配列）で持ち image_url が空のことがある。
function keptImageFrom(candidate){
  const list=[...(Array.isArray(candidate&&candidate.image_urls)?candidate.image_urls:[]),candidate&&candidate.image_url,candidate&&candidate.image];
  for(const value of list){const text=String(value||'').trim();if(text.slice(0,8)==='https://')return text;}
  return '';
}
// 2026-09-21 大隆さん報告「お気に入りをタップしたら TRACK_TOKEN_SIGNATURE_INVALID の白画面」:
// 署名付きの計測URL（/go?token=…）を端末に保存していたため、800字で切れて署名が壊れ、
// 期限（7日）も切れる。保存するのはモールの商品URLだけにし、切れた長いURLは保存しない。
function usableKeptUrl(value){
  const text=String(value||'').trim();
  if(text.slice(0,8)!=='https://'||text.length>800)return '';
  if(text.indexOf('/go?token=')>=0)return '';
  return text;
}
function keptProductUrl(offer,candidate){
  const list=[offer&&offer.product_url,offer&&offer.url,candidate&&candidate.product_url,candidate&&candidate.url];
  for(const value of list){const text=usableKeptUrl(value);if(text)return text;}
  return '';
}
function toggleKeptProduct(candidate){
  const key=keptProductKey(candidate);if(!key)return false;
  const current=getKeptProducts();
  const exists=current.some(item=>item.key===key);
  const offer=candidate?.selected_offer||(Array.isArray(candidate?.offers)?candidate.offers[0]:null)||{};
  const next=exists?current.filter(item=>item.key!==key):[{
    key,name:String(candidate?.display_name||candidate?.product_name||'').slice(0,160),
    image:keptImageFrom(candidate).slice(0,500),
    url:keptProductUrl(offer,candidate),
    marketplace:String(offer.marketplace||candidate?.marketplace||'').slice(0,40),
    price:Number(offer.total_cost||offer.price||0)||0,
    kept_at:new Date().toISOString()
  },...current].slice(0,50);
  try{localStorage.setItem(KEPT_PRODUCTS_KEY,JSON.stringify(next));}catch{}
  if(!exists)document.dispatchEvent(new CustomEvent('hoshilu:wish-saved',{detail:{source:'keep'}}));
  document.dispatchEvent(new CustomEvent('hoshilu:kept-changed'));
  return !exists;
}
function removeKeptProduct(key){const next=getKeptProducts().filter(item=>item.key!==key);try{localStorage.setItem(KEPT_PRODUCTS_KEY,JSON.stringify(next));}catch{}document.dispatchEvent(new CustomEvent('hoshilu:kept-changed'));}
// 2026-09-16 大隆さん指示: 「気になる」（ハート）で保存した商品を「ホシる中」に横スクロールで一覧（削除つき）。
// 端末内の保存（登録不要）。BUZZ 棚など別モジュールからも同じ保存を使えるよう window.HoshiluKeep を公開。
const keptRailCopy={JA:{title:'気になる商品',empty:'まだありません。商品の「♡ 気になる」を押すと、ここに並びます。',remove:'外す',open:'見る'},EN:{title:'Saved products',empty:'Nothing yet. Tap the heart on a product to keep it here.',remove:'Remove',open:'Open'},ZH:{title:'感兴趣的商品',empty:'还没有。点商品的心形即可保存到这里。',remove:'移除',open:'查看'},KO:{title:'관심 상품',empty:'아직 없어요. 상품의 하트를 누르면 여기에 모입니다.',remove:'삭제',open:'보기'}};
function renderKeptProducts(){
  const list=document.querySelector('#keptProductList');const title=document.querySelector('#keptProductsTitle');if(!list)return;
  const copy=keptRailCopy[elements.language.value]||keptRailCopy.JA;if(title)title.textContent=copy.title;
  const items=getKeptProducts();
  if(!items.length){list.classList.remove('kept-rail');list.replaceChildren(textElement('p','empty',copy.empty));return;}
  list.classList.add('kept-rail');
  list.replaceChildren(...items.map(item=>{
    const card=document.createElement('article');card.className='kept-card';
    // 2026-09-20 大隆さん報告「気になる商品をタップしても検索トップに飛ぶだけ」: URL を保存できていない商品は
    // href="#" で画面の先頭へ飛ぶだけになっていた。URL が無いときは、その商品名で探し直す（値下がり待ちの
    // 「いまの価格を見る」と同じ動き）。商品 URL を推測で作ることはしない。
    const openUrl=usableKeptUrl(item.url);
    const link=document.createElement(openUrl?'a':'button');link.className='kept-card-link';
    if(openUrl){link.href=openUrl;link.target='_blank';link.rel='noopener sponsored';}
    else{link.type='button';link.addEventListener('click',()=>{const name=String(item.name||'').trim();if(!name)return;elements.query.value=name;elements.clear.classList.remove('hidden');submitSearchNow();});}
    if(item.marketplace)link.dataset.marketplace=item.marketplace;
    const thumb=document.createElement('div');thumb.className='kept-card-thumb';
    if(item.image){const img=document.createElement('img');img.src=item.image;img.alt='';img.loading='lazy';img.referrerPolicy='no-referrer';thumb.append(img);}
    link.append(thumb,textElement('p','kept-card-name',item.name||''));
    if(item.price>0)link.append(textElement('p','kept-card-price',`¥${Number(item.price).toLocaleString('ja-JP')}`));
    const remove=document.createElement('button');remove.type='button';remove.className='kept-card-remove';remove.setAttribute('aria-label',copy.remove);remove.textContent='×';
    remove.addEventListener('click',()=>removeKeptProduct(item.key));
    card.append(link,remove);return card;
  }));
}
document.addEventListener('hoshilu:kept-changed',renderKeptProducts);
window.HoshiluKeep={toggle:toggleKeptProduct,isKept:isKeptProduct,remove:removeKeptProduct,list:getKeptProducts};
// 登録前に押した「値下がり通知」の希望額は、登録して戻ってきた時にそのまま保存する。
function applyPendingWatch(){
  if(!memberSession)return;
  let pending=null;try{pending=JSON.parse(localStorage.getItem('hoshilu_pending_watch')||'null');}catch{}
  if(!pending||!(Number(pending.target_price_jpy)>=100)||Date.now()-Number(pending.saved_at||0)>24*60*60*1000){try{localStorage.removeItem('hoshilu_pending_watch');}catch{}return;}
  const name=String(pending.target_product_name||'').trim();
  if(name&&saveWish(name,[false,true,false,false],{target_price_jpy:Number(pending.target_price_jpy),target_product_key:String(pending.target_product_key||''),target_product_name:name,...(pending.watch_kind==='POST_PURCHASE'?{watch_kind:'POST_PURCHASE',purchase_price_jpy:Number(pending.purchase_price_jpy)||0}:{})})){try{localStorage.removeItem('hoshilu_pending_watch');}catch{}}
}
// 2026-09-15 指示書§7: 登録前に「無料でホシっとく」した検索条件は、登録が終わった瞬間に
// そのまま INSIGHT（見つかるまで探す）として保存する。もう一度入力させない。
async function applyPendingInsight(){
  if(!memberSession)return;
  let pending=null;try{pending=JSON.parse(localStorage.getItem('hoshilu_pending_insight')||'null');}catch{}
  if(!pending||!String(pending.query||'').trim()||Date.now()-Number(pending.saved_at||0)>24*60*60*1000){try{localStorage.removeItem('hoshilu_pending_insight');}catch{}return;}
  const query=String(pending.query).trim();
  try{
    if(await saveInsightWatch(query)){
      // A newer click can replace the pending item while this request is in flight.
      const current=JSON.parse(localStorage.getItem('hoshilu_pending_insight')||'null');
      if(current?.query===pending.query&&current?.saved_at===pending.saved_at)localStorage.removeItem('hoshilu_pending_insight');
    }
  }catch{}
}
// 会員セッションの同期後に、登録前の希望額を反映する(既存の同期処理は触らない)。
const baseSyncMemberWishes=syncMemberWishes;
// 2026-09-25: 会員状態が分かったことを他のモジュール（いつものホシル・セール通知）へ知らせる。
// 以前はこのイベントを出す所が無く、登録直後に「いつもの」やセール設定が反映されなかった。
syncMemberWishes=async function(){await baseSyncMemberWishes();applyPendingWatch();await applyPendingInsight();if(memberSession)document.dispatchEvent(new CustomEvent('hoshilu:member-session-changed'));};
window.HoshiluQuickJoin={create:(options={})=>createWatchQuickJoin(0,options.onDone,options)};
function memberLoginHref(){return `/login.html?next=${encodeURIComponent('/#wishTitle')}`;}
function createKeepButton(candidate){
  const copy=keepCopy[elements.language.value]||keepCopy.JA;
  const wrap=document.createElement('div');wrap.className='keep-product';
  const button=document.createElement('button');button.type='button';button.className='keep-product-button';
  const note=document.createElement('a');note.className='keep-product-note hidden';
  const render=()=>{const kept=isKeptProduct(candidate);button.textContent=kept?copy.kept:copy.keep;button.classList.toggle('kept',kept);button.setAttribute('aria-pressed',kept?'true':'false');};
  button.addEventListener('click',()=>{
    const kept=toggleKeptProduct(candidate);render();
    if(kept){note.textContent=memberSession?copy.memberCta:copy.guestCta;note.href=memberSession?'#keptProducts':memberLoginHref();note.classList.remove('hidden');}
    else note.classList.add('hidden');
  });
  render();wrap.append(button,note);return wrap;
}

// 2026-09-06 大隆さん決定（指示書§24）: 希望価格の設定で会員登録ページを経由させない。
// ダイアログ内で「通知先のメール（6桁コード）」か「LINE」だけを受け、既存の
// /api/member/email/request → /verify（セッション発行）を使って、その場で保存まで終える。
// 保存された希望額は hoshilu_pending_watch → applyPendingWatch で会員に紐づく。
function watchQuickJoinContext(source,campaign){
  let stored={};try{const value=JSON.parse(sessionStorage.getItem('hoshilu_growth_attribution')||'null');if(value&&Date.now()-Number(value.created_at||0)<30*60*1000)stored=value;}catch{}
  const params=new URLSearchParams(location.search);
  return{locale:String(document.documentElement.lang||'ja').split('-')[0].toUpperCase(),source:params.get('utm_source')||stored.source||source||'',medium:params.get('utm_medium')||stored.medium||'watch',campaign:params.get('utm_campaign')||stored.campaign||campaign||'price-watch',content:params.get('utm_content')||stored.content||''};
}
function createWatchQuickJoin(amount,onDone,options={}){
  const copy={JA:{lead:`¥${Number(amount).toLocaleString('ja-JP')}になったら、どこに知らせる？`,email:'メールアドレス',send:'コードを送る',code:'届いた6桁コード',verify:'これで完了',line:'LINEで受け取る',sent:'6桁コードをメールに送りました（10分有効）。',wrong:'コードが違うか、期限切れです。',retry:'1分後にもう一度送れます。',fail:'送れませんでした。メールアドレスを確認してください。',done:'これで毎日見なくてOK。この価格になったら知らせます。',note:'登録はこれだけ。パスワードは要りません。'},
    EN:{lead:`Where should we tell you when it hits ¥${Number(amount).toLocaleString('ja-JP')}?`,email:'Email address',send:'Send code',code:'6-digit code from the email',verify:'Done',line:'Get it on LINE',sent:'We emailed a 6-digit code (valid 10 min).',wrong:'Wrong or expired code.',retry:'You can resend in a minute.',fail:'Could not send. Check the address.',done:'That is it. No need to keep checking the price.',note:'No password needed.'}}[elements.language.value]||null;
  const c=copy||{lead:`¥${Number(amount).toLocaleString('ja-JP')}`,email:'Email',send:'Send',code:'Code',verify:'Done',line:'LINE',sent:'',wrong:'',retry:'',fail:'',done:'',note:''};
  // 2026-09-15 指示書§6: 「無料でホシっとく」も同じ最短登録（メール6桁 or LINE）を使う。lead と流入元だけ差し替える。
  if(options.lead)c.lead=options.lead;
  // 2026-09-25: 「いつものホシル」「大型セールのお知らせ」も同じ最短登録を使う。完了文・戻り先・キャンペーン名だけ差し替える。
  if(options.done)c.done=options.done;
  const joinSource=options.source||'watch';
  const joinNext=['/#wishTitle','/#usualHoshiru','/#saleCenterTitle'].includes(options.next)?options.next:'/#wishTitle';
  const wrap=document.createElement('div');wrap.className='watch-quick-join';
  wrap.append(textElement('strong','watch-quick-lead',c.lead));
  const emailRow=document.createElement('div');emailRow.className='watch-quick-row';
  const email=document.createElement('input');email.type='email';email.inputMode='email';email.autocomplete='email';email.placeholder=c.email;email.maxLength=320;
  const send=document.createElement('button');send.type='button';send.className='watch-quick-send';send.textContent=c.send;
  emailRow.append(email,send);
  const codeRow=document.createElement('div');codeRow.className='watch-quick-row hidden';
  const code=document.createElement('input');code.type='text';code.inputMode='numeric';code.autocomplete='one-time-code';code.placeholder=c.code;code.maxLength=6;code.pattern='[0-9]{6}';
  const verify=document.createElement('button');verify.type='button';verify.className='watch-quick-verify';verify.textContent=c.verify;
  codeRow.append(code,verify);
  const message=textElement('p','watch-quick-status','');
  const line=document.createElement('a');line.className='watch-quick-line';line.textContent=c.line;
  line.href=`/api/member/line/start?${new URLSearchParams({next:joinNext,...watchQuickJoinContext(joinSource,options.campaign)})}`;
  // 2026-09-19 大隆さん決定: 登録は LINE 1タップを第一候補に（メール6桁は第二）。並びと文言だけ変え、処理は同じ。
  if(elements.language.value==='JA')line.textContent='LINEで受け取る（1タップ）';line.classList.add('watch-quick-line-primary');
  wrap.append(line,textElement('p','watch-quick-or',elements.language.value==='JA'?'LINEを使わない方はメールで':''),emailRow,codeRow,message,textElement('small','watch-quick-note',c.note));
  send.addEventListener('click',async()=>{
    const value=email.value.trim();if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)){email.reportValidity();return;}
    send.disabled=true;message.textContent='…';
    try{const response=await fetch('/api/member/email/request',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:value})});
      if(response.status===429){message.textContent=c.retry;}
      else if(!response.ok){message.textContent=c.fail;}
      else{message.textContent=c.sent;codeRow.classList.remove('hidden');code.focus();}
    }catch{message.textContent=c.fail;}
    send.disabled=false;
  });
  verify.addEventListener('click',async()=>{
    const value=email.value.trim(),digits=code.value.trim();if(!/^\d{6}$/.test(digits)){code.reportValidity();return;}
    verify.disabled=true;message.textContent='…';
    try{const response=await fetch('/api/member/email/verify',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:value,code:digits,registration_context:watchQuickJoinContext(joinSource,options.campaign)})});
      if(!response.ok){message.textContent=c.wrong;verify.disabled=false;return;}
      // セッションが発行された。会員状態を同期すると pending の希望額がそのまま保存される。
      await syncMemberWishes();
      message.textContent=c.done;emailRow.classList.add('hidden');codeRow.classList.add('hidden');line.classList.add('hidden');
      if(typeof onDone==='function')onDone();
    }catch{message.textContent=c.wrong;verify.disabled=false;}
  });
  return wrap;
}
function createWatchOptions(candidate,t){
  const dialog=document.createElement('dialog');
  dialog.className='product-watch-dialog';
  const panel=document.createElement('div');
  panel.className='product-watch-dialog-card';
  const close=document.createElement('button');
  close.type='button';close.className='product-watch-dialog-close';close.setAttribute('aria-label','close');close.textContent='✕';
  close.addEventListener('click',()=>dialog.close());
  const bell=document.createElement('button');
  // 2026-09-04 大隆さん決定（主婦層25〜40代へ転換）: ボタンは機能名ではなく、利用者の言葉で。
  // 2026-09-22 大隆さん指示「『価格』『いつもの』『気になる』『口コミ』に変えて」。
  // カードを正方形に近づけるため、ボタンの文字を短くする。押した先の説明は中の画面にある。
  const watchButtonCopy={JA:'🔔 価格通知',EN:'🔔 Price alert',ZH:'🔔 价格提醒',KO:'🔔 가격 알림'};
  bell.type='button';bell.className='watch-bell watch-settings-button';bell.setAttribute('aria-label',t.watchTitle);bell.textContent=watchButtonCopy[elements.language.value]||watchButtonCopy.JA;
  bell.addEventListener('click',()=>dialog.showModal());
  // The live scanner supports one product-level condition: a member-supplied
  // target price checked against marketplace API prices. Keep the dialog
  // limited to that implemented contract.
  panel.append(close,textElement('strong','',t.watchTitle),textElement('p','watch-save-note',t.watchDescription));
  const priceLabels={JA:{label:'この金額以下になったら購入したい',current:'現在価格',unavailable:'未取得',unit:'円',note:'API確認価格だけを監視します（AI推定価格は不使用）。希望額は5人以上で匿名集計し、契約セラーの需要分析にも使います。',required:'100円以上の希望価格を入力してください。',login:'価格監視には無料会員ログインが必要です。'},EN:{label:'Notify me at or below this price',current:'Current price',unavailable:'Unavailable',unit:'JPY',note:'We use API prices only, never AI estimates. Target prices may appear in seller demand analytics only in anonymous groups of 5+.',required:'Enter a target price of at least JPY 100.',login:'Sign in as a free member to monitor a target price.'},ZH:{label:'降到此价格以下时通知',current:'当前价格',unavailable:'未获取',unit:'日元',note:'仅使用商城API确认价格。希望价仅在5人以上时匿名汇总，用于签约卖家的需求分析。',required:'请输入100日元以上的目标价。',login:'价格监控需要登录免费会员。'},KO:{label:'이 가격 이하일 때 알림',current:'현재 가격',unavailable:'확인 불가',unit:'엔',note:'쇼핑몰 API 확인 가격만 사용합니다. 희망가는 5명 이상일 때만 익명 집계해 계약 판매자 수요 분석에 활용합니다.',required:'100엔 이상의 목표 가격을 입력해 주세요.',login:'목표 가격 감시에는 무료 회원 로그인이 필요합니다.'}}[elements.language.value]||null;
  const pricedOffers=[...(Array.isArray(candidate?.offers)?candidate.offers:[]),candidate?.selected_offer].filter(Boolean).map(offer=>({offer,total:Number(offer.total_cost||offer.price)})).filter(item=>Number.isFinite(item.total)&&item.total>0).sort((a,b)=>a.total-b.total);const currentOffer=pricedOffers[0];const currentPrice=currentOffer?.total;const currentPriceText=Number.isFinite(currentPrice)?formatMoney(currentPrice,currentOffer?.offer?.currency||'JPY',elements.language.value):priceLabels.unavailable;
  const targetWrap=document.createElement('label');targetWrap.className='target-price-field';targetWrap.append(textElement('strong','target-price-current',`${priceLabels.current}：${currentPriceText}`),textElement('span','target-price-label',priceLabels.label));
  const targetInput=document.createElement('input');targetInput.type='number';targetInput.inputMode='numeric';targetInput.min='100';targetInput.max='100000000';targetInput.step='100';targetInput.required=true;if(Number.isFinite(currentPrice))targetInput.placeholder=String(Math.max(100,Math.floor(currentPrice*.9/100)*100));const productKey=String(candidate?.target_product_key||candidate?.record_key||candidate?.asin||'');const productName=String(candidate?.display_name||candidate?.product_name||elements.query.value);const savedTarget=getWatchPreferences().find(item=>(productKey&&item.target_product_key===productKey)||item.target_product_name===productName);if(Number(savedTarget?.target_price_jpy)>=100)targetInput.value=String(savedTarget.target_price_jpy);targetWrap.append(targetInput,textElement('small','',priceLabels.unit));
  const targetNote=textElement('p','watch-save-note',priceLabels.note);
  // 2026-09-05 夜 大隆さん決定「逆ウォッチ」: 買った直後の値下がりが一番悔しい。
  // 同じダイアログで「もう買った」に切り替えると、買った値段より安くなったら
  // 30日以内に通知（サーバ側は購入価格-1 を希望価格として同じ監視に乗せる）。
  const postCopy={JA:{toggle:'もう買った。買った値段より安くなったら教えて（30日間）',label:'買った値段',note:'30日以内に、Amazon・楽天・Yahoo!のAPI確認価格が買った値段より安くなったら通知します。返金や価格保証の条件は購入先で確認してください。この設定は「みんなが値下がりを待ってる」の集計には入りません。'},EN:{toggle:'Already bought it. Tell me if it gets cheaper (30 days)',label:'Price you paid',note:'For 30 days, we notify you if an API-confirmed price on Amazon, Rakuten or Yahoo! drops below what you paid. Check the seller for refund or price-guarantee terms.'},ZH:{toggle:'已经买了。比购买价便宜时提醒我（30天）',label:'购买价格',note:'30天内，若Amazon・乐天・Yahoo!的API确认价格低于您的购买价将通知您。退款条件请向购买店铺确认。'},KO:{toggle:'이미 샀어요. 구매가보다 싸지면 알려줘 (30일)',label:'구매한 가격',note:'30일 동안 Amazon・라쿠텐・Yahoo!의 API 확인 가격이 구매가보다 낮아지면 알립니다. 환불 조건은 구매처에서 확인하세요.'}}[elements.language.value]||null;
  const modeWrap=document.createElement('label');modeWrap.className='watch-mode-toggle';const modeInput=document.createElement('input');modeInput.type='checkbox';modeWrap.append(modeInput,textElement('span','',postCopy.toggle));
  const targetLabelNode=targetWrap.querySelector('.target-price-label');const defaultPlaceholder=targetInput.placeholder;
  modeInput.addEventListener('change',()=>{const post=modeInput.checked;panel.classList.toggle('post-purchase',post);targetLabelNode.textContent=post?postCopy.label:priceLabels.label;targetNote.textContent=post?postCopy.note:priceLabels.note;targetInput.placeholder=post&&Number.isFinite(currentPrice)?String(Math.round(currentPrice)):defaultPlaceholder;});
  const actions=actionCopy[elements.language.value]||actionCopy.JA;
  const save=document.createElement('button');
  save.type='button';save.className='watch-save-button';save.textContent=actions.saveWatch;
  const status=textElement('p','watch-save-status','');
  save.addEventListener('click',()=>{
    const amount=Number(targetInput.value||0);if(!targetInput.value||amount<100||amount>100000000){targetInput.setCustomValidity(priceLabels.required);targetInput.reportValidity();return;}targetInput.setCustomValidity('');
    // 2026-09-21 大隆さん指摘: 保存を押したらキーボードを閉じる。開いたままだと
    // 「保存しました」も閉じる動きも見えず、他のボタンも押せない。
    targetInput.blur?.();
    if(!memberSession){
      // 2026-09-06 大隆さん決定（指示書§24 登録障壁）: 会員登録ページへ飛ばさない。
      // 希望額は端末に残し、この場でメールアドレス（6桁コード）か LINE だけで完了させる。
      try{localStorage.setItem('hoshilu_pending_watch',JSON.stringify({target_price_jpy:modeInput.checked?Math.max(100,amount-1):amount,target_product_key:productKey,target_product_name:productName,saved_at:Date.now(),...(modeInput.checked?{watch_kind:'POST_PURCHASE',purchase_price_jpy:amount}:{})}));}catch{}
      status.textContent='';
      if(!panel.querySelector('.watch-quick-join'))panel.append(createWatchQuickJoin(amount,()=>{status.textContent=t.watchSavedStatus;bell.classList.add('watching');setTimeout(()=>dialog.close(),1200);}));
      return;
    }
    // 2026-09-20 大隆さん報告「値下がり待ちに画像が出ない」: 検索結果の商品は画像を image_urls（配列）で持ち、
    // image_url が空のことがある。商品カードの画像と同じ順で拾う（https のみ・推測はしない）。
    const imageCandidates=[...(Array.isArray(candidate&&candidate.image_urls)?candidate.image_urls:[]),candidate&&candidate.image,candidate&&candidate.image_url];
    let targetImage='';
    for(const value of imageCandidates){const text=String(value||'').trim();if(text.slice(0,8)==='https://'){targetImage=text;break;}}
    const target=modeInput.checked?{target_price_jpy:Math.max(100,amount-1),target_product_key:productKey,target_product_name:productName,watch_kind:'POST_PURCHASE',purchase_price_jpy:amount,target_image_url:targetImage}:{target_price_jpy:amount,target_product_key:productKey,target_product_name:productName,target_image_url:targetImage};
    // 希望額は検索文ではなく商品単位で保存する。同じ検索結果から複数商品へ
    // 希望額を付けても、同じwish_idへ上書きされないよう商品名を保存キーにする。
    const wishQuery=productName;
    if(saveWish(wishQuery,[false,true,false,false],target)){
      status.textContent=t.watchSavedStatus;
      status.classList.add('watch-save-status-done');
      bell.classList.add('watching');
      // §P0: 値下がり待ち 10 件の上限（サーバー 409）はここで見せる（端末には保存済み）。
      Promise.resolve(typeof lastWishPersist==='undefined'?null:lastWishPersist).then(()=>{const notice=typeof takeWishLimitNotice==='function'?takeWishLimitNotice():null;if(notice){status.textContent=notice.message;status.classList.remove('watch-save-status-done');status.classList.add('watch-save-status-limit');bell.classList.remove('watching');return;}setTimeout(()=>dialog.close(),900);});
    }
  });
  panel.append(modeWrap,targetWrap,targetNote,save,status);
  dialog.append(panel);
  return{bell,dialog};
}
function saveWatchChoice(candidate,inputs){const current=JSON.parse(localStorage.getItem('hoshilu_watch_preferences')||'[]');const item={asin:String(candidate.asin||''),query:elements.query.value.trim(),options:inputs.map(input=>input.checked),updatedAt:new Date().toISOString()};const next=[item,...(Array.isArray(current)?current:[]).filter(saved=>saved.asin!==item.asin||saved.query!==item.query)].slice(0,100);localStorage.setItem('hoshilu_watch_preferences',JSON.stringify(next));}
function clarificationCard(result){const clarification=result?.clarification;if(!clarification?.required||!Array.isArray(clarification.options)||!clarification.options.length)return null;const card=document.createElement('article');card.className='clarification-card';card.append(textElement('strong','',clarification.question||''));const options=document.createElement('div');options.className='clarification-options';clarification.options.forEach(option=>{const button=document.createElement('button');button.type='button';button.className='clarification-option';button.textContent=String(option.label||option.value||'');button.addEventListener('click',()=>{options.querySelectorAll('button').forEach(item=>item.classList.remove('selected'));button.classList.add('selected');const addition=String(option.value||option.label||'').trim();const current=elements.query.value.trim();const parts=current.split(' / ').map(value=>value.trim());elements.query.value=addition&&!parts.includes(addition)?`${current} / ${addition}`:current;elements.clear.classList.remove('hidden');elements.submit.scrollIntoView({behavior:'smooth',block:'center'});});options.append(button);});card.append(options);return card;}
let shareDiscoveryReady=false;let shareDiscoveryQuery='';
function shareDiscoveryCard(){const copy=shareCopy[elements.language.value]||shareCopy.JA;const card=document.createElement('article');card.className='share-discovery';const intro=document.createElement('div');intro.className='share-discovery-copy';intro.append(textElement('strong','',copy.title),textElement('p','',copy.privacy));const include=document.createElement('input');include.type='checkbox';const includeLabel=document.createElement('label');includeLabel.className='share-include-query';includeLabel.append(include,document.createTextNode(` ${copy.include}`));const actions=document.createElement('div');actions.className='share-discovery-actions';const button=document.createElement('button');button.type='button';button.className='secondary share-discovery-button';button.textContent=copy.button;const copyButton=document.createElement('button');copyButton.type='button';copyButton.className='secondary share-copy-button';copyButton.textContent=copy.copy;const gmailButton=document.createElement('button');gmailButton.type='button';gmailButton.className='secondary share-gmail-button';gmailButton.textContent=copy.gmail;const status=textElement('span','share-discovery-status','');const payload=content=>{const raw=shareDiscoveryQuery.trim().slice(0,80).replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/ig,'').replace(/\b0\d{1,4}-?\d{1,4}-?\d{3,4}\b/g,'').trim();const url=`${location.origin}/?utm_source=user_share&utm_medium=social&utm_campaign=found_with_hoshilu&utm_content=${content}`;const text=include.checked&&raw?`${copy.prefix}${raw}\n${copy.tag}`:copy.tag;return{text,url};};button.addEventListener('click',async()=>{const data=payload('native_share');try{if(navigator.share){await navigator.share({title:copy.title,...data});return;}await navigator.clipboard.writeText(`${data.text}\n${data.url}`);status.textContent=copy.copied;}catch(error){if(error?.name==='AbortError')return;}});copyButton.addEventListener('click',async()=>{const data=payload('copy_link');try{await navigator.clipboard.writeText(`${data.text}\n${data.url}`);status.textContent=copy.copied;}catch{}});gmailButton.addEventListener('click',()=>{const data=payload('gmail');window.open(gmailShareLink(copy.title,`${data.text}\n${data.url}`),'_blank','noopener,noreferrer');});actions.append(button,copyButton,gmailButton);card.append(intro,includeLabel,actions,status);return card;}
async function copySearchKeywords(value,button,labels){try{await navigator.clipboard.writeText(value);}catch{const area=document.createElement('textarea');area.value=value;area.setAttribute('readonly','');area.style.position='fixed';area.style.opacity='0';document.body.append(area);area.select();document.execCommand('copy');area.remove();}button.textContent=labels.copiedKeywords;setTimeout(()=>{button.textContent=labels.copyKeywords;},1800);}
async function copySocialSearchQuery(value){try{if(!navigator.clipboard?.writeText)throw new Error('clipboard unavailable');await navigator.clipboard.writeText(value);return true;}catch{const area=document.createElement('textarea');area.value=value;area.setAttribute('readonly','');area.style.position='fixed';area.style.opacity='0';document.body.append(area);area.select();const copied=document.execCommand('copy')===true;area.remove();return copied;}}
const socialSearchHandoffCopy={
  JA:{title:'検索語をコピーしてSNSで探す',body:'Instagram・TikTokのアプリは検索語を自動入力できないことがあります。下の検索語をコピーし、SNSの検索欄へ貼り付けてください。',copy:'検索語をコピー',copied:'コピーしました',failed:'自動コピーできませんでした。検索語を長押ししてコピーしてください。',open:name=>`${name}を開く`,close:'閉じる'},
  EN:{title:'Copy the search terms, then open the app',body:'Instagram and TikTok may remove search terms when their apps open. Copy the terms below and paste them into the app search box.',copy:'Copy search terms',copied:'Copied',failed:'Automatic copy failed. Press and hold the terms to copy them.',open:name=>`Open ${name}`,close:'Close'},
  ZH:{title:'复制搜索词后打开应用',body:'Instagram或TikTok应用打开时可能不会自动填入搜索词。请复制下方文字并粘贴到应用的搜索框。',copy:'复制搜索词',copied:'已复制',failed:'无法自动复制，请长按搜索词进行复制。',open:name=>`打开${name}`,close:'关闭'},
  KO:{title:'검색어를 복사한 뒤 앱에서 찾기',body:'Instagram·TikTok 앱을 열 때 검색어가 자동 입력되지 않을 수 있습니다. 아래 검색어를 복사해 앱 검색창에 붙여 넣어 주세요.',copy:'검색어 복사',copied:'복사했습니다',failed:'자동 복사에 실패했습니다. 검색어를 길게 눌러 복사해 주세요.',open:name=>`${name} 열기`,close:'닫기'}
};
const marketplaceSearchHandoffCopy={
  JA:{title:'検索語をコピーしてモールで探す',body:'このモールでは日本語の検索語を自動入力できないため、下の検索語をコピーして検索欄へ貼り付けてください。',copy:'検索語をコピー',copied:'コピーしました。モールの検索欄へ貼り付けてください。',failed:'自動コピーできませんでした。検索語を長押ししてコピーしてください。',open:name=>`${name}を開く`,close:'閉じる'},
  EN:{title:'Copy the search terms, then open the marketplace',body:'This marketplace cannot receive Japanese search terms automatically. Copy the terms below and paste them into its search box.',copy:'Copy search terms',copied:'Copied. Paste the terms into the marketplace search box.',failed:'Automatic copy failed. Press and hold the terms to copy them.',open:name=>`Open ${name}`,close:'Close'},
  ZH:{title:'复制搜索词后打开商城',body:'该商城无法自动接收日语搜索词。请复制下方文字并粘贴到商城搜索框。',copy:'复制搜索词',copied:'已复制，请粘贴到商城搜索框。',failed:'无法自动复制，请长按搜索词进行复制。',open:name=>`打开${name}`,close:'关闭'},
  KO:{title:'검색어를 복사한 뒤 쇼핑몰에서 찾기',body:'이 쇼핑몰에는 일본어 검색어를 자동 입력할 수 없습니다. 아래 검색어를 복사해 쇼핑몰 검색창에 붙여 넣어 주세요.',copy:'검색어 복사',copied:'복사했습니다. 쇼핑몰 검색창에 붙여 넣어 주세요.',failed:'자동 복사에 실패했습니다. 검색어를 길게 눌러 복사해 주세요.',open:name=>`${name} 열기`,close:'닫기'}
};
function openSearchHandoff(item,copy,name){const dialog=document.createElement('dialog');dialog.className='social-search-handoff-dialog';const panel=document.createElement('div');panel.className='social-search-handoff-card';const close=document.createElement('button');close.type='button';close.className='social-search-handoff-close';close.setAttribute('aria-label',copy.close);close.textContent='✕';close.addEventListener('click',()=>dialog.close());const query=textElement('output','social-search-handoff-query',String(item.search_query));const status=textElement('p','social-search-handoff-status','');const copyButton=document.createElement('button');copyButton.type='button';copyButton.className='secondary social-search-copy-button';copyButton.textContent=copy.copy;const runCopy=async()=>{const copied=await copySocialSearchQuery(item.search_query);status.textContent=copied?copy.copied:copy.failed;copyButton.textContent=copied?copy.copied:copy.copy;return copied;};copyButton.addEventListener('click',()=>{void runCopy();});const open=document.createElement('a');open.className='buy-link social-search-open-button';open.href=item.url;open.target='_blank';open.rel='noopener noreferrer';open.textContent=copy.open(name);const actions=document.createElement('div');actions.className='social-search-handoff-actions';actions.append(copyButton,open);panel.append(close,textElement('strong','social-search-handoff-title',copy.title),textElement('p','social-search-handoff-body',copy.body),query,status,actions);dialog.append(panel);dialog.addEventListener('close',()=>dialog.remove());document.body.append(dialog);dialog.showModal();void runCopy();}
function openSocialSearchHandoff(item){const copy=socialSearchHandoffCopy[elements.language.value]||socialSearchHandoffCopy.JA;const name=item.channel==='instagram'?'Instagram':'TikTok';openSearchHandoff(item,copy,name);}
function openMarketplaceSearchHandoff(item){const copy=marketplaceSearchHandoffCopy[elements.language.value]||marketplaceSearchHandoffCopy.JA;const name=String(item.label||item.marketplace||'モール').replace(/(?:で探す|で検索)$/u,'');openSearchHandoff(item,copy,name);}
function marketplaceLinks(links,compact=false){const valid=(Array.isArray(links)?links:[]).filter(item=>item?.url);if(!valid.length)return null;const wrap=document.createElement('div');wrap.className=compact?'marketplace-links compact':'marketplace-links';valid.forEach(item=>{const link=document.createElement('a');link.className='buy-link marketplace-search-link';link.dataset.marketplace=String(item.marketplace||'');if(item.measurement_context)link.dataset.measurementContext=String(item.measurement_context);
// Social links carry `channel` instead of `marketplace`; ai-search-ui.css
// colours them via [data-channel]. Emitting it is what keeps them rendering
// as brand-coloured buttons rather than bare blue links.
if(item.channel)link.dataset.channel=String(item.channel);link.href=item.url;link.target='_blank';link.rel=outboundRel(item.marketplace);if(item.copy_before_open&&item.search_query){link.dataset.searchQuery=String(item.search_query);link.title='検索語を確認してモールを開きます';link.addEventListener('click',(event)=>{event.preventDefault();openMarketplaceSearchHandoff(item);});}if(item.copy_query&&item.search_query){link.dataset.searchQuery=String(item.search_query);link.title='検索語をコピーして開きます';link.addEventListener('click',(event)=>{event.preventDefault();openSocialSearchHandoff(item);});}
// Mall buttons sit under a "モールで探す" group heading, so the per-button
// "〜で探す" suffix is redundant and gets stripped. Social buttons keep their
// label verbatim ("Instagramで探す" / "LINEで共有") so the action stays explicit.
const rawLabel=String(item.label||item.marketplace||'');link.textContent=item.channel?rawLabel:rawLabel.replace(/(?:で探す|で検索)$/u,'');if(item.copy_before_open)link.setAttribute('aria-label',`${rawLabel}（検索語をコピーして開く）`);wrap.append(link);});return wrap;}
function emergencySearchKeywords(query){const source=String(query||'').trim();return source?(buildMarketplaceSearchKeywords(source,'AMAZON_JP')||source):'';}
function emergencyMarketplaceSearchLinks(query){
  const keywords=emergencySearchKeywords(query);if(!keywords)return[];
  const encoded=encodeURIComponent(keywords);
  // ZOZOTOWNとABC-MARTの検索語はShift_JIS指定のため、Workerへ到達できない
  // 最終縮退ではASCII部分だけURLへ渡し、完全な検索語を同時にコピーする。
  // 日本語だけの場合は壊れたURLを作らず公式検索画面を開く。
  const legacyKeywords=keywords.normalize('NFKC').replace(/[^\x20-\x7e]+/gu,' ').replace(/\s+/gu,' ').trim();
  const legacyEncoded=encodeURIComponent(legacyKeywords);
  return[
    {marketplace:'AMAZON_JP',label:'Amazonで探す',url:`https://www.amazon.co.jp/s?k=${encoded}&tag=hoshilu00-22`,search_query:keywords},
    {marketplace:'RAKUTEN_JP',label:'楽天市場で探す',url:`https://search.rakuten.co.jp/search/mall/${encoded}/`,search_query:keywords},
    {marketplace:'YAHOO_JP',label:'Yahoo!ショッピングで探す',url:`https://shopping.yahoo.co.jp/search?p=${encoded}`,search_query:keywords},
    {marketplace:'QOO10_JP',label:'Qoo10で探す',url:`https://www.qoo10.jp/s/?keyword=${encoded}`,search_query:keywords},
    {marketplace:'SHEIN_JP',label:'SHEINで探す',url:`https://jp.shein.com/pdsearch/${encoded}/`,search_query:keywords},
    {marketplace:'ZOZOTOWN_JP',label:'ZOZOTOWNで探す',url:legacyKeywords?`https://zozo.jp/search/?p_keyv=${legacyEncoded}`:'https://zozo.jp/search/',search_query:keywords,copy_before_open:true},
    {marketplace:'LOFT_JP',label:'ロフトで探す',url:`https://www.loft.co.jp/store/goods/search.aspx?keyword=${encoded}&search=x`,search_query:keywords},
    {marketplace:'HANDS_JP',label:'ハンズで探す',url:`https://hands.net/search/?q=${encoded}`,search_query:keywords},
    {marketplace:'MATSUKIYO_JP',label:'マツキヨココカラで探す',url:`https://www.matsukiyococokara-online.com/store/catalogsearch/result?search_keyword=${encoded}`,search_query:keywords},
    {marketplace:'COSME_JP',label:'@cosme SHOPPINGで探す',url:`https://www.cosme.com/products/list.php?name=${encoded}`,search_query:keywords},
    {marketplace:'ABCMART_JP',label:'ABC-MARTで探す',url:legacyKeywords?`https://www.abc-mart.net/shop/goods/search.aspx?keyword=${legacyEncoded}`:'https://www.abc-mart.net/shop/goods/search.aspx',search_query:keywords,copy_before_open:true},
    {marketplace:'BUYMA_JP',label:'BUYMAで探す',url:`https://www.buyma.com/r/${encoded}/`,search_query:keywords},
    {marketplace:'SNKRDUNK_JP',label:'SNKRDUNKで探す',url:`https://snkrdunk.com/search/?keywords=${encoded}`,search_query:keywords}
  ].map(item=>({...item,measurement_context:'BROWSER_EMERGENCY_FALLBACK'}));
}
const emergencyRelatedRules=[
  {match:/スマホ.{0,4}(?:ケース|カバー)|iphone.{0,4}(?:case|ケース|カバー)/iu,items:[['スマホ充電器','一緒に使う充電用品'],['スマホストラップ','持ち歩きや落下防止に関連'],['スマホ保護フィルム','端末保護に関連']]},
  {match:/ハンディファン|携帯扇風機|顔用扇風機/iu,items:[['モバイルバッテリー','外出先での給電に関連'],['冷感タオル','暑さ対策として関連'],['ネッククーラー','同じ利用場面の暑さ対策']]},
  {match:/ワイヤレスイヤホン|bluetooth.{0,3}イヤホン/iu,items:[['イヤホンケース','持ち運びと保護に関連'],['USB充電器','イヤホンの充電に関連'],['Bluetoothトランスミッター','接続機器の拡張に関連']]},
  {match:/スニーカー|ランニングシューズ/iu,items:[['靴下','一緒に着用する商品'],['インソール','履き心地の調整に関連'],['防水スプレー 靴','靴の手入れに関連']]},
  {match:/化粧水|フェイスローション/iu,items:[['乳液','スキンケア手順で関連'],['美容液','同じスキンケア用途'],['コットン 化粧用','化粧水の使用時に関連']]},
  {match:/ピアス|イヤリング/iu,items:[['アクセサリーケース','ピアスの保管に関連'],['ピアスキャッチ','紛失防止や交換に関連'],['ジュエリークロス','アクセサリーの手入れに関連']]},
  {match:/カラコン|カラー\s*コンタクト|コンタクト\s*レンズ/iu,items:[['コンタクトレンズ洗浄液','レンズの洗浄・保存に関連'],['コンタクトレンズケース','レンズの保管に関連'],['コンタクトレンズ装着液','装着時のケアに関連']]},
  {match:/ノート\s*パソコン|ノート\s*pc|laptop/iu,items:[['ワイヤレスマウス','パソコン操作に関連'],['ノートパソコンケース','持ち運びと保護に関連'],['USB Type-C ハブ','周辺機器の接続に関連']]},
  {match:/タブレット|ipad/iu,items:[['タブレットケース','端末の保護に関連'],['タブレット用タッチペン','入力や操作に関連'],['タブレット保護フィルム','画面保護に関連']]},
  {match:/デジタルカメラ|ミラーレス|一眼レフ/iu,items:[['SDカード カメラ用','写真データの保存に関連'],['カメラバッグ','持ち運びと保護に関連'],['カメラ三脚','撮影時の固定に関連']]},
  {match:/テレビ|モニター|ディスプレイ/iu,items:[['HDMIケーブル','映像機器の接続に関連'],['テレビ台','設置環境に関連'],['画面クリーナー','画面の手入れに関連']]},
  {match:/プリンター|複合機/iu,items:[['プリンター用紙','印刷時に使用する商品'],['プリンターインク','印刷用の消耗品'],['USBプリンターケーブル','機器の接続に関連']]},
  {match:/炊飯器/iu,items:[['米びつ','お米の保存に関連'],['米とぎボウル','炊飯準備に関連'],['キッチンスケール','分量の計測に関連']]},
  {match:/コーヒー\s*メーカー|コーヒー\s*マシン/iu,items:[['コーヒーフィルター','抽出時に使用する商品'],['コーヒーグラインダー','豆の準備に関連'],['コーヒーマグ','飲用時に関連']]},
  {match:/マットレス/iu,items:[['ポケットコイルマットレス','マットレス本体の別構造'],['高反発マットレス','マットレス本体の別の硬さ'],['低反発マットレス','マットレス本体の別の硬さ']]},
  {match:/ベッド/iu,items:[['ベッドシーツ','寝具として一緒に使用'],['枕','睡眠環境に関連'],['マットレスプロテクター','汚れや湿気の対策に関連']]},
  {match:/ソファ|カウチ/iu,items:[['ソファカバー','汚れ防止や模様替えに関連'],['クッション','座り心地の調整に関連'],['サイドテーブル','ソファ周辺での使用に関連']]},
  {match:/ベビーカー|バギー/iu,items:[['ベビーカー レインカバー','雨天時の利用に関連'],['ベビーカーフック','荷物の持ち運びに関連'],['ベビーカーシート','座面の汚れ対策に関連']]},
  {match:/おむつ|オムツ|紙パンツ/iu,items:[['おしりふき','おむつ交換時に使用'],['おむつ替えシート','交換時の衛生に関連'],['おむつ消臭袋','使用済みおむつの処理に関連']]},
  {match:/シャンプー/iu,items:[['コンディショナー','洗髪後のケアに関連'],['ヘアマスク','髪の集中ケアに関連'],['頭皮ブラシ','洗髪時のケアに関連']]},
  {match:/ファンデーション/iu,items:[['化粧下地','ベースメイクの前工程に関連'],['メイクスポンジ','ファンデーションの塗布に関連'],['フェイスパウダー','ベースメイクの仕上げに関連']]},
  {match:/アイブロウ|眉(?:毛)?(?:ペン|ペンシル|描き)|眉墨/iu,items:[['アイブロウブラシ','眉メイクの仕上げに関連'],['眉マスカラ','眉色の調整に関連'],['アイブロウコート','眉メイクの持続に関連']]},
  {match:/掃除機|クリーナー/iu,items:[['すき間掃除ブラシ','細部の掃除に関連'],['掃除用ウェットシート','床や家具の仕上げ掃除に関連'],['収納ラック 掃除機','掃除用品の収納に関連']]},
  {match:/ペット\s*フード|ドッグ\s*フード|キャット\s*フード/iu,items:[['ペットフード保存容器','フードの保存に関連'],['ペット用フードボウル','給餌時に使用'],['ペット用計量スプーン','給餌量の計測に関連']]}
];
function emergencyRelatedCategoryRecommendations(query){const normalized=String(query||'').normalize('NFKC');const rule=emergencyRelatedRules.find(item=>item.match.test(normalized));return rule?rule.items.map(([relatedQuery,reason])=>({query:relatedQuery,reason,marketplace_search_links:emergencyMarketplaceSearchLinks(relatedQuery)})):[];}
function emergencyMarketplaceFallback(query){const messages={JA:'商品候補を取得できなかったため、最大13モールで同じ条件を探せるリンクを表示しています。',EN:'Product suggestions are temporarily unavailable, so you can continue the same search across up to 13 marketplaces.',ZH:'暂时无法获取商品候选，因此显示可在最多13个商城继续搜索相同条件的链接。',KO:'상품 후보를 가져오지 못해 같은 조건으로 최대 13개 쇼핑몰에서 계속 찾을 수 있는 링크를 표시합니다.'};return{message:messages[elements.language.value]||messages.JA,candidates:[],search_keywords:emergencySearchKeywords(query),marketplace_search_links:emergencyMarketplaceSearchLinks(query),related_category_recommendations:emergencyRelatedCategoryRecommendations(query)};}
// linksNote (2026-08-08): AI候補のモールボタンは商品ページの直リンクでは
// なく、そのモールでの検索リンクなので、どこを見ればよいか分からないという
// 声を受けてボタンの直前に明示する(marketplaceLinksの'で探す'/'で検索'は
// これらのボタンでは既定で削られて表示されるため、ラベルだけでは検索リンク
// だと分かりにくい)。
const aiIntentLabels={JA:{category:'カテゴリ',features:'特徴',confidence:'理解度',reason:'AI選定理由',keywords:'検索ワード',brand:'ブランド',candidates:'AI特定候補（13モールで販売確認前）',unverified:'価格・在庫・販売状況は未確認',linksNote:'ZOZOTOWNを含む13モールで、この候補名を検索できます。価格・在庫・販売状況は各モールで確認してください。',referenceNote:'連携先のモールで見つからなかったため、AIが根拠にしたページを載せます（HOSHILU未確認・アフィリエイトなし）。価格と在庫は開いた先で確認してください。'},EN:{category:'Category',features:'Features',confidence:'Match confidence',reason:'Why AI selected it',keywords:'Search terms',brand:'Brand',candidates:'AI-identified candidates (not yet verified across 13 marketplaces)',unverified:'Price, stock, and listing status unverified',linksNote:'Search this candidate by name across 13 marketplaces, including ZOZOTOWN. Check each marketplace for current price, stock, and listing status.',referenceNote:'Not found on the connected marketplaces, so here are the pages the AI used as its source (not verified by HOSHILU, no affiliate links). Check price and stock on the page you open.'},ZH:{category:'类别',features:'特征',confidence:'理解度',reason:'AI选择理由',keywords:'搜索词',brand:'品牌',candidates:'AI识别候选（尚未在13个商城确认销售）',unverified:'价格、库存及销售状态未确认',linksNote:'可在包括 ZOZOTOWN 在内的13个商城按候选名称搜索。价格、库存及销售状态请以各商城为准。',referenceNote:'在合作商城未找到，因此显示AI参考的页面（HOSHILU未确认，不含联盟链接）。价格与库存请在打开的页面确认。'},KO:{category:'카테고리',features:'특징',confidence:'이해도',reason:'AI 선정 이유',keywords:'검색어',brand:'브랜드',candidates:'AI 식별 후보(13개 쇼핑몰 판매 확인 전)',unverified:'가격·재고·판매 상태 미확인',linksNote:'ZOZOTOWN을 포함한 13개 쇼핑몰에서 이 후보명으로 검색할 수 있습니다. 가격·재고·판매 상태는 각 쇼핑몰에서 확인해 주세요.',referenceNote:'연동된 쇼핑몰에서 찾지 못해, AI가 근거로 삼은 페이지를 표시합니다(HOSHILU 미확인, 제휴 링크 아님). 가격과 재고는 여는 페이지에서 확인해 주세요.'}};
function bulletList(className,items){const values=(Array.isArray(items)?items:[]).map(item=>String(item||'').trim()).filter(Boolean);if(!values.length)return null;const list=document.createElement('ul');list.className=className;values.forEach(value=>list.append(textElement('li','',value)));return list;}
function aiIntentRow(label,valueNode){if(!valueNode)return null;const row=document.createElement('div');row.className='ai-intent-row';row.append(textElement('span','ai-intent-label',label),valueNode);return row;}
function aiIntentSummaryBlock(analysis,language){if(!analysis)return null;const labels=aiIntentLabels[language]||aiIntentLabels.JA;const wrap=document.createElement('div');wrap.className='ai-intent-summary';const category=String(analysis.category||'').trim();if(category)wrap.append(aiIntentRow(labels.category,textElement('span','ai-intent-value',category)));const features=bulletList('ai-intent-features',analysis.features);if(features)wrap.append(aiIntentRow(labels.features,features));return wrap.childElementCount?wrap:null;}
// AI Search v2 STEP2 (docs/HOSHILU_AI_SEARCH_V2_SPEC_2026-08-04.md section 8):
// every candidate the AI returns - not just the first one - needs its own
// match rate, reason, matched features and marketplace search buttons.
// marketplace_search_links is attached server-side in index.mjs's
// aiDiscoveryWithSignedCandidateLinks(), so the buttons here are the same
// signed /go tracking links as every other product link (never a raw,
// client-built marketplace URL).
function aiCandidateCard(aiCandidate,labels){const card=document.createElement('article');card.className='ai-candidate-card';card.append(textElement('span','ai-candidate-status',labels.unverified));if(aiCandidate.image){const figure=document.createElement('div');figure.className='ai-candidate-image';const img=document.createElement('img');img.src=aiCandidate.image;img.alt='';img.loading='lazy';figure.append(img);card.append(figure);}const heading=document.createElement('div');heading.className='ai-candidate-heading';heading.append(textElement('strong','ai-candidate-name',aiCandidate.name));const score=Math.round(Number(aiCandidate.match_score||0));if(score>0)heading.append(textElement('span','ai-intent-confidence-score',`${score}%`));card.append(heading);if(aiCandidate.brand)card.append(aiIntentRow(labels.brand,textElement('span','ai-intent-value',aiCandidate.brand)));if(aiCandidate.reason)card.append(aiIntentRow(labels.reason,textElement('span','ai-intent-value',aiCandidate.reason)));const features=bulletList('ai-intent-features',aiCandidate.matched_features);if(features)card.append(aiIntentRow(labels.features,features));const links=marketplaceLinks(aiCandidate.marketplace_search_links,true);if(links){card.append(textElement('p','ai-candidate-links-note',labels.linksNote));card.append(links);}
// 2026-09-06 大隆さん指示: 連携先に無かったときは、AIが根拠にしたページをそのまま出す。
// アフィリエイトを通さない（トラッキングもrel=sponsoredも付けない）。見つかることを優先する。
const references=(Array.isArray(aiCandidate.reference_urls)?aiCandidate.reference_urls:[]).filter(item=>String(item?.url||'').startsWith('https://')).slice(0,3);
if(references.length){card.append(textElement('p','ai-candidate-links-note',labels.referenceNote));const list=document.createElement('div');list.className='ai-candidate-reference-links';references.forEach(item=>{const link=document.createElement('a');link.className='ai-candidate-reference-link';link.href=item.url;link.target='_blank';link.rel='noopener noreferrer nofollow';let host='';try{host=new URL(item.url).hostname.replace(/^www\./u,'');}catch{host='';}link.textContent=String(item.title||host||item.url).slice(0,120);if(host)link.append(textElement('span','ai-candidate-reference-host',host));list.append(link);});card.append(list);}
return card;}
function aiCandidateCards(candidates,language){const list=(Array.isArray(candidates)?candidates:[]).filter(aiCandidate=>aiCandidate?.name);if(!list.length)return null;const labels=aiIntentLabels[language]||aiIntentLabels.JA;const wrap=document.createElement('div');wrap.className='ai-candidate-list';wrap.append(textElement('strong','ai-candidate-list-title',labels.candidates));list.forEach(aiCandidate=>wrap.append(aiCandidateCard(aiCandidate,labels)));return wrap;}
function keywordTags(value){const seen=new Set();const tags=[];for(const part of String(value||'').split(/[\/\n]+/)){for(const token of part.trim().split(/\s+/)){const clean=token.trim();if(!clean)continue;const key=clean.toLocaleLowerCase();if(seen.has(key))continue;seen.add(key);tags.push(clean);if(tags.length>=12)return tags;}}return tags;}
function keywordTagBlock(value,actions,label){const tags=keywordTags(value);if(!tags.length)return null;const wrap=document.createElement('div');wrap.className='keyword-tag-block';if(label)wrap.append(textElement('span','ai-intent-label keyword-tag-label',label));const list=document.createElement('div');list.className='keyword-tag-list';tags.forEach(tag=>list.append(textElement('span','keyword-tag',tag)));const copyButton=document.createElement('button');copyButton.type='button';copyButton.className='copy-keywords copy-all-keywords';copyButton.textContent=actions.copyKeywords;copyButton.addEventListener('click',()=>copySearchKeywords(value,copyButton,actions));wrap.append(list,copyButton);return wrap;}
// AI related-keyword suggestions (Phase C item 11, 2026-08-07). The
// keywordTagBlock above only ever echoed the user's own words back as
// read-only chips, so on a search that returned products there was no way
// to narrow down without retyping. These chips are tappable and append to
// the existing condition using the same " / " convention runKnowledgeSearch
// already treats as "same search root, attempt 2".
//
// Every suggestion is real data, never an invented term:
//   1. the AI intent analysis (search_keywords / candidate brands+names /
//      features) when it ran - index.mjs only calls discoverProductsWithAi
//      when the search returned zero candidates, so this source is the
//      zero-result path;
//   2. the matched terms and product titles of the products HOSHILU
//      actually found, frequency-ranked, on the has-results path.
// Terms already in the query are dropped: re-adding them is a no-op.
const relatedKeywordCopy={
  JA:{ai:'AI連想キーワード（タップで検索条件に追加）',result:'検索結果からの関連キーワード（タップで検索条件に追加）',body:'覚えている色・大きさ・電源・使う場所などを検索文に追加すると、候補をさらに絞れます。',button:'条件を追加して再検索'},
  EN:{ai:'AI related keywords (tap to add to your search)',result:'Related keywords from these results (tap to add to your search)',body:'Add any remembered color, size, power source, or place of use to narrow the matches.',button:'Add details and search again'},
  ZH:{ai:'AI联想关键词（点击加入搜索条件）',result:'来自搜索结果的相关关键词（点击加入搜索条件）',body:'补充记得的颜色、大小、电源或使用场所，可以进一步缩小候选范围。',button:'补充条件并再次搜索'},
  KO:{ai:'AI 연상 키워드 (탭하여 검색 조건에 추가)',result:'검색 결과의 관련 키워드 (탭하여 검색 조건에 추가)',body:'기억나는 색상, 크기, 전원 방식, 사용 장소를 추가하면 후보를 더 좁힐 수 있습니다.',button:'조건을 추가해 다시 검색'}
};
// Marketplace listing titles are padded with promo boilerplate ("送料無料",
// "正規品", ...). Suggesting those as refinements would narrow the search by
// seller marketing rather than by product attributes, so they are dropped.
const relatedKeywordStopWords=new Set(['送料無料','送料込み','送料込','正規品','新品','中古','未使用','即日発送','あす楽','ポイント','ポイント10倍','セール','sale','限定','数量限定','期間限定','クーポン','まとめ買い','公式','公式ストア','日本製','国内発送','ラッピング','ギフト','プレゼント','人気','おすすめ','高品質','最安値','激安','翌日配送','在庫あり','set','セット','新作','対応','用','的','and','the','for','with','a','of']);
function splitKeywordTokens(value){return String(value||'').split(/[\s/／・|｜,、，.。;；:：!！?？~〜+＋*＊"'“”‘’()（）\[\]【】「」『』<>＜＞{}]+/u).map(token=>token.trim()).filter(Boolean);}
function queryTokenSet(query){const set=new Set();splitKeywordTokens(query).forEach(token=>set.add(token.toLocaleLowerCase()));return set;}
function relatedKeywordSuggestions(result,query){
  const used=queryTokenSet(query);
  const seen=new Set();
  const aiTerms=[];
  const resultTerms=new Map();
  const clean=value=>{
    const text=String(value||'').trim().replace(/\s+/g,' ');
    if(text.length<2||text.length>28)return'';
    const key=text.toLocaleLowerCase();
    if(used.has(key)||seen.has(key)||relatedKeywordStopWords.has(key))return'';
    if(!/[\p{L}\p{N}]/u.test(text)||/^[\p{N}\p{P}\s]+$/u.test(text))return'';
    return text;
  };
  const pushAi=value=>{const text=clean(value);if(!text)return;seen.add(text.toLocaleLowerCase());aiTerms.push(text);};
  const countResult=value=>{const text=clean(value);if(!text)return;const key=text.toLocaleLowerCase();resultTerms.set(key,{text,count:(resultTerms.get(key)?.count||0)+1});};
  const analysis=result?.ai_discovery?.analysis||null;
  (analysis?.search_keywords||[]).forEach(pushAi);
  (analysis?.product_candidates||[]).forEach(candidate=>{pushAi(candidate?.brand);pushAi(candidate?.name);});
  (analysis?.features||[]).forEach(pushAi);
  (result?.candidates||[]).forEach(candidate=>{
    (candidate?.evidence?.matched_terms||[]).forEach(countResult);
    splitKeywordTokens(candidate?.display_name||candidate?.product_name||'').forEach(countResult);
  });
  const ranked=[...resultTerms.values()].sort((a,b)=>b.count-a.count).map(entry=>entry.text);
  return{aiSourced:aiTerms.length>0,terms:[...aiTerms,...ranked].slice(0,12)};
}
function applyRelatedKeyword(term){
  // " / " is the refinement separator runKnowledgeSearch() already parses to
  // detect "same root, narrowed" - reusing it keeps searchAttempt correct.
  const current=String(elements.query.value||'').trim();
  elements.query.value=current?`${current} / ${term}`:term;
  elements.clear?.classList.remove('hidden');
  runKnowledgeSearch();
}
function relatedKeywordCard(result){
  const language=elements.language.value;
  const query=String(elements.query.value||'');
  const{aiSourced,terms}=relatedKeywordSuggestions(result,query);
  if(terms.length<5)return null;
  const copy=relatedKeywordCopy[language]||relatedKeywordCopy.JA;
  const card=document.createElement('article');
  card.className='refinement-card related-keyword-card';
  const wrap=document.createElement('div');
  wrap.className='keyword-tag-block related-keyword-block';
  wrap.append(textElement('span','ai-intent-label keyword-tag-label',aiSourced?copy.ai:copy.result));
  const list=document.createElement('div');
  list.className='keyword-tag-list';
  terms.forEach(term=>{
    const chip=document.createElement('button');
    chip.type='button';
    chip.className='keyword-tag related-keyword-tag';
    chip.textContent=term;
    chip.addEventListener('click',()=>applyRelatedKeyword(term));
    list.append(chip);
  });
  wrap.append(list);
  const note=textElement('p','related-keyword-note',copy.body);
  const button=document.createElement('button');
  button.type='button';
  button.className='secondary related-keyword-refine';
  button.textContent=copy.button;
  button.addEventListener('click',()=>{focusSearch();setTimeout(()=>{const end=elements.query.value.length;elements.query.setSelectionRange(end,end);},380);});
  card.append(wrap,note,button);
  return card;
}
// Condition search (Phase C item 11, 2026-08-07). This is the second entry
// point into the SAME search condition the AI free-text box drives, not a
// separate search mode: picking chips appends their labels to the current
// query with " / " - exactly what applyRefinementChips() does server-side and
// what runKnowledgeSearch() already parses as "same root, narrowed". So one
// query string remains the single condition model, reachable either by
// describing the product in words or by picking conditions.
//
// The groups, labels and per-language copy all come from the server
// (refinement_chips, built by search-refinement-policy.mjs) so this file
// never holds a second copy of that dictionary. One value per dimension,
// matching applyRefinementChips()'s own one-chip-per-dimension rule.
const conditionSearchCopy={
  JA:{title:'条件で絞り込む',body:'各項目から1つずつ選べます。選んだ条件は今の検索にそのまま追加されます。',submit:'この条件で探す'},
  EN:{title:'Narrow by condition',body:'Pick up to one from each row. Your choices are added to the current search.',submit:'Search with these conditions'},
  ZH:{title:'按条件筛选',body:'每项最多选择一个，所选条件将直接加入当前搜索。',submit:'用这些条件搜索'},
  KO:{title:'조건으로 좁히기',body:'각 항목에서 하나씩 선택할 수 있습니다. 선택한 조건은 현재 검색에 추가됩니다.',submit:'이 조건으로 찾기'}
};
const wearableSizeDimensions=new Set(['apparel_size','mens_shoe_size','womens_shoe_size','kids_apparel_size','baby_kids_shoe_size','baby_apparel_size']);
const conditionSizeTypeCopy={
  JA:{label:'サイズの種類',placeholder:'洋服・靴などを選ぶ'},
  EN:{label:'Size type',placeholder:'Choose clothing or shoes'},
  ZH:{label:'尺码类型',placeholder:'选择服装或鞋类'},
  KO:{label:'사이즈 종류',placeholder:'의류 또는 신발 선택'}
};
function conditionSearchCard(groups){
  groups=(Array.isArray(groups)?groups:[]).filter(group=>group?.label&&group?.values?.length);
  if(!groups.length)return null;
  const copy=conditionSearchCopy[elements.language.value]||conditionSearchCopy.JA;
  const selected=new Map();
  const card=document.createElement('article');
  card.className='condition-search-card';
  card.append(textElement('strong','condition-search-title',copy.title),textElement('p','condition-search-body',copy.body));
  const submit=document.createElement('button');
  submit.type='button';
  submit.className='primary condition-search-submit';
  submit.textContent=copy.submit;
  submit.disabled=true;
  const buildGroupRow=group=>{
    const isColor=group.dimension==='color';
    const row=document.createElement('div');
    row.className=isColor?'condition-group condition-group-color':'condition-group';
    row.append(textElement('span','condition-group-label',group.label));
    const list=document.createElement('div');
    // Color gets its own tap-to-pick swatch grid (2026-08-15 request: "色の
    // ボタンを作って、タップしたら多種の色が出てきて、タップで検索に色を
    // 追加できるようにして"). Every other dimension keeps the plain text
    // chip row - swatches only help when the value IS a color.
    list.className=isColor?'condition-value-list condition-color-list':'condition-value-list';
    group.values.filter(item=>item?.label).forEach(item=>{
      const chip=document.createElement('button');
      chip.type='button';
      chip.className=isColor?'condition-chip condition-color-chip':'keyword-tag condition-chip';
      chip.setAttribute('aria-pressed','false');
      if(isColor){
        const swatch=document.createElement('span');
        swatch.className='condition-color-swatch';
        if(item.swatch)swatch.style.backgroundColor=item.swatch;
        swatch.setAttribute('aria-hidden','true');
        chip.append(swatch,textElement('span','condition-color-label',item.label));
        chip.setAttribute('aria-label',item.label);
      }else{
        chip.textContent=item.label;
      }
      chip.addEventListener('click',()=>{
        const active=selected.get(group.dimension)===item.label;
        // one value per dimension: clear the row, then set unless re-tapped
        [...list.children].forEach(node=>{node.classList.remove('selected');node.setAttribute('aria-pressed','false');});
        if(active)selected.delete(group.dimension);
        else{
          if(wearableSizeDimensions.has(group.dimension)){
            wearableSizeDimensions.forEach(dimension=>selected.delete(dimension));
          }
          selected.set(group.dimension,item.label);chip.classList.add('selected');chip.setAttribute('aria-pressed','true');
        }
        submit.disabled=selected.size===0;
      });
      list.append(chip);
    });
    row.append(list);
    return row;
  };
  const sizeGroups=groups.filter(group=>wearableSizeDimensions.has(group.dimension));
  let sizeTypeInserted=false;
  groups.forEach(group=>{
    if(!wearableSizeDimensions.has(group.dimension)){
      card.append(buildGroupRow(group));
      return;
    }
    if(sizeTypeInserted)return;
    sizeTypeInserted=true;
    const sizeCopy=conditionSizeTypeCopy[elements.language.value]||conditionSizeTypeCopy.JA;
    const picker=document.createElement('label');
    picker.className='condition-group condition-size-type';
    picker.append(textElement('span','condition-group-label',sizeCopy.label));
    const select=document.createElement('select');
    select.className='condition-size-type-select';
    select.style.width='100%';select.style.minHeight='44px';
    select.setAttribute('aria-label',sizeCopy.label);
    const placeholder=document.createElement('option');
    placeholder.value='';placeholder.textContent=sizeCopy.placeholder;placeholder.selected=true;
    select.append(placeholder);
    sizeGroups.forEach(sizeGroup=>{
      const option=document.createElement('option');
      option.value=sizeGroup.dimension;option.textContent=sizeGroup.label;
      select.append(option);
    });
    picker.append(select);
    const sizeHost=document.createElement('div');
    sizeHost.className='condition-size-values';
    select.addEventListener('change',()=>{
      wearableSizeDimensions.forEach(dimension=>selected.delete(dimension));
      submit.disabled=selected.size===0;
      const chosen=sizeGroups.find(sizeGroup=>sizeGroup.dimension===select.value);
      sizeHost.replaceChildren(...(chosen?[buildGroupRow(chosen)]:[]));
    });
    card.append(picker,sizeHost);
  });
  submit.addEventListener('click',()=>{
    if(!selected.size)return;
    // A chip added by an earlier run is an exact slash-delimited segment.
    // Replace that segment when the same dimension is chosen again. Wearable
    // sizes are one shared choice, so switching from (for example) clothing
    // to shoe size also removes the earlier wearable-size segment.
    const replacedDimensions=new Set(selected.keys());
    if([...replacedDimensions].some(dimension=>wearableSizeDimensions.has(dimension))){
      wearableSizeDimensions.forEach(dimension=>replacedDimensions.add(dimension));
    }
    const replacedLabels=new Set(groups
      .filter(group=>replacedDimensions.has(group.dimension))
      .flatMap(group=>group.values.map(item=>String(item?.label||'').trim()).filter(Boolean)));
    const baseParts=String(elements.query.value||'').split(/\s*\/\s*/u)
      .map(part=>part.trim()).filter(part=>part&&!replacedLabels.has(part));
    elements.query.value=[...baseParts,...selected.values()].filter(Boolean).join(' / ');
    elements.clear?.classList.remove('hidden');
    runKnowledgeSearch();
  });
  card.append(submit);
  return card;
}
function marketplaceFallbackGroup(label,linksNode,description,searchJumpLabel){if(!linksNode)return null;const group=document.createElement('div');group.className='marketplace-fallback-group';group.append(textElement('p','marketplace-fallback-group-label',label));if(description)group.append(textElement('p','marketplace-fallback-group-description',description));if(searchJumpLabel){const jump=document.createElement('button');jump.type='button';jump.className='marketplace-fallback-search-jump';jump.textContent=searchJumpLabel;jump.addEventListener('click',()=>{document.querySelector('#hoshiluSearch')?.scrollIntoView({behavior:'smooth',block:'start'});window.setTimeout(()=>elements.query?.focus({preventScroll:true}),450);});group.append(jump);}group.append(linksNode);return group;}
function marketplaceFallbackCard(result){if(!result?.marketplace_search_links?.length&&!result?.amazon_search_url)return null;const labels={
  JA:{heading:'13モールとSNSを横断して探す',directLabel:'個別に探す',directBody:'各ショップでも同じ条件で探せます。',searchJump:'※まとめて検索する場合は、ホシル検索へ。',socialLabel:'SNSで探す',socialBody:'Instagram・TikTokは検索語もコピーして開きます。検索欄が空の場合は、そのまま貼り付けてください。'},
  EN:{heading:'Search 13 marketplaces and social platforms',directLabel:'Search individually',directBody:'You can search the same terms directly on each shop.',searchJump:'※For a combined search, go to HOSHILU Search.',socialLabel:'Social search',socialBody:'Instagram and TikTok also copy the search terms. Paste them if the app opens with an empty search field.'},
  ZH:{heading:'跨13个商城和社交平台查找',directLabel:'单独搜索',directBody:'您可以在各商城使用相同条件继续搜索。',searchJump:'※如需一次搜索多个商城，请前往HOSHILU搜索。',socialLabel:'社交平台',socialBody:'打开Instagram或TikTok时也会复制搜索词。如搜索框为空，请直接粘贴。'},
  KO:{heading:'13개 쇼핑몰과 SNS에서 함께 찾기',directLabel:'개별 검색',directBody:'각 쇼핑몰에서도 같은 조건으로 찾을 수 있습니다.',searchJump:'※한번에 검색하려면 HOSHILU 검색으로 이동하세요.',socialLabel:'SNS',socialBody:'Instagram과 TikTok을 열 때 검색어도 복사합니다. 검색창이 비어 있으면 그대로 붙여넣으세요.'}
};const {heading,directLabel,directBody,searchJump,socialLabel,socialBody}=labels[elements.language.value]||labels.JA;const actions=actionCopy[elements.language.value]||actionCopy.JA;const language=elements.language.value;const card=document.createElement('article');card.className='refinement-card marketplace-fallback';card.id='marketplaceFallback';const intro=document.createElement('div');intro.className='marketplace-fallback-intro';intro.append(textElement('strong','',heading));const analysis=result?.ai_discovery?.analysis||null;const intentBlock=aiIntentSummaryBlock(analysis,language);if(intentBlock)intro.append(intentBlock);const candidateCards=aiCandidateCards(analysis?.product_candidates,language);if(candidateCards)intro.append(candidateCards);const keywords=String(result?.search_keywords||result?.amazon_search_keywords||elements.query.value||'');const tagBlock=keywordTagBlock(keywords,actions,(aiIntentLabels[language]||aiIntentLabels.JA).keywords);if(tagBlock)intro.append(tagBlock);card.append(intro);const legacy=result.amazon_search_url?[{marketplace:'AMAZON_JP',label:'Amazonで探す',url:result.amazon_search_url,mode:'direct'}]:[];const allLinks=result.marketplace_search_links?.length?result.marketplace_search_links:legacy;const directGroup=marketplaceFallbackGroup(directLabel,marketplaceLinks(allLinks),directBody,searchJump);if(directGroup)card.append(directGroup);const socialLinks=marketplaceLinks(socialDiscoverySearchLinks(keywords));if(socialLinks){socialLinks.classList.add('social-search-links');const socialGroup=marketplaceFallbackGroup(socialLabel,socialLinks,socialBody);if(socialGroup)card.append(socialGroup);}return card;}
function aiDiscoveryCard(result){const items=(result?.ai_discovery?.candidates||[]).filter(item=>item?.url&&item?.image).slice(0,3);if(!items.length)return null;const labels={JA:['AIが見つけた可能性のある商品','API連携モールで確認できなかったため、公開Webから近い候補を探しました。未確認候補のため、商品ページで内容を確認してください。','候補ページを見る'],EN:['Possible products found by AI','The connected marketplaces had no confirmed match, so AI searched the public web. These are unconfirmed leads; verify the product page.','View candidate page'],ZH:['AI找到的可能商品','API连接商城均无确认结果，因此AI搜索了公开网页。这些是未确认候选，请在商品页核实。','查看候选页面'],KO:['AI가 찾은 가능성 있는 상품','API 연동 쇼핑몰에서 확인되지 않아 공개 웹에서 비슷한 후보를 찾았습니다. 미확인 후보이므로 상품 페이지에서 확인하세요.','후보 페이지 보기']}[elements.language.value]||null;const card=document.createElement('article');card.className='ai-discovery-card';card.append(textElement('span','ai-discovery-badge','AI DISCOVERY'),textElement('h3','',labels[0]),textElement('p','ai-discovery-notice',labels[1]));const list=document.createElement('div');list.className='ai-discovery-list';items.forEach(item=>{const link=document.createElement('a');link.className='ai-discovery-item';link.href=item.url;link.target='_blank';link.rel='noopener noreferrer';const image=document.createElement('img');image.src=item.image;image.alt='';image.loading='lazy';image.referrerPolicy='no-referrer';link.append(image,textElement('strong','',item.title),textElement('small','',item.source||''),textElement('span','',labels[2]));list.append(link);});card.append(list);return card;}// 2026-08-07: 提示欄を上下2段に分割する（Phase C 項目A）。
// 上段 = 接続済みモールで送料込みの合計金額を実際に確認できた商品。
// 下段 = 商品としては実在するが、価格・在庫が確認できていない商品。
// API連携できた商品だけを出すと提示数が極端に少なくなるが、HOSHILUは価格を
// 推測しない。したがって下段は「価格・在庫は未確認」と明示したうえで、商品
// ページへのリンクだけを出す。各段の上限は30件（Worker側は合計60件まで返す）。
// 2026-09-17 大隆さん指摘「提示商品の開いた時の画像が荒すぎる」: 楽天 API の画像は 128x128（_ex=128x128）、
// Yahoo! は中サイズで届く。同じ画像サーバーが大きいサイズを返せるので、URL のサイズ指定だけを書き換えて
// カードは 300px、拡大表示は 600px を要求する（画像の差し替えや再取得はしない）。
function upgradeProductImageUrl(url,size){
  const value=String(url||'').trim();
  if(!value)return value;
  if(/\.rakuten\.co\.jp\//i.test(value)&&/[?&]_ex=\d+x\d+/i.test(value))return value.replace(/([?&])_ex=\d+x\d+/i,`$1_ex=${size}x${size}`);
  if(/item-shopping\.c\.yimg\.jp\/i\/[a-z]\//i.test(value))return value.replace(/(item-shopping\.c\.yimg\.jp\/i\/)[a-z]\//i,size>=600?'$1l/':'$1g/');
  // 2026-09-22 大隆さん報告「画質も荒い」: web検索から来る Amazon の画像は
  // ファイル名にサイズ指定（._AC_UL320_. など）が書かれている。そこだけ書き換える。
  if(/\/images\/I\//i.test(value))return value.replace(/\._[A-Za-z0-9_,]+_\.(jpg|jpeg|png|gif)$/i,`._SL${size}_.$1`);
  return value;
}
window.HoshiluImage={upgrade:upgradeProductImageUrl};
function productImageGallery(candidate){
  const urls=[...(Array.isArray(candidate?.image_urls)?candidate.image_urls:[]),candidate?.image,candidate?.image_url]
    .map(value=>String(value||'').trim())
    .filter((value,index,values)=>/^https:\/\//i.test(value)&&values.indexOf(value)===index)
    .slice(0,8)
    // 2026-09-21 大隆さん報告「提示段階の画像が荒い」: カードは 300px 幅で表示するが、スマホは
    // 2〜3 倍の画素密度があるため 300px の画像では拡大されてぼやける。拡大表示と同じ 600px を要求する。
    .map(value=>upgradeProductImageUrl(value,600));
  if(!urls.length)return null;
  const gallery=document.createElement('div');
  gallery.className='product-image-gallery';
  const image=document.createElement('img');
  image.className='product-image';
  image.src=urls[0];
  image.alt=String(candidate?.display_name||candidate?.product_name||'商品画像');
  image.loading='lazy';
  image.referrerPolicy='no-referrer';
  image.tabIndex=0;
  image.setAttribute('role','button');
  image.setAttribute('aria-label','商品画像を拡大して見る');
  gallery.append(image);

  let current=0;
  let count=null;
  const show=index=>{
    current=(index+urls.length)%urls.length;
    image.src=urls[current];
    if(count)count.textContent=`${current+1} / ${urls.length}`;
  };
  if(urls.length>1){
    const previous=document.createElement('button');
    previous.type='button';previous.className='product-image-gallery-button previous';previous.textContent='‹';previous.setAttribute('aria-label','前の画像を見る');
    const next=document.createElement('button');
    next.type='button';next.className='product-image-gallery-button next';next.textContent='›';next.setAttribute('aria-label','次の画像を見る');
    count=textElement('span','product-image-gallery-count',`1 / ${urls.length}`);
    previous.addEventListener('click',event=>{event.preventDefault();event.stopPropagation();show(current-1);});
    next.addEventListener('click',event=>{event.preventDefault();event.stopPropagation();show(current+1);});
    gallery.append(previous,next,count);
  }

  const lightbox=document.createElement('dialog');
  lightbox.className='product-image-lightbox';
  lightbox.setAttribute('aria-label','商品画像ギャラリー');
  const close=document.createElement('button');
  close.type='button';close.className='product-image-lightbox-close';close.textContent='✕';close.setAttribute('aria-label','拡大画像を閉じる');
  const track=document.createElement('div');
  track.className='product-image-lightbox-track';
  urls.forEach((url,index)=>{
    const slide=document.createElement('div');
    slide.className='product-image-lightbox-slide';
    const expanded=document.createElement('img');
    expanded.src=upgradeProductImageUrl(url,600);expanded.alt=`${image.alt} ${index+1}枚目`;expanded.loading='lazy';expanded.referrerPolicy='no-referrer';
    slide.append(expanded);track.append(slide);
  });
  const lightboxCount=textElement('span','product-image-lightbox-count',`1 / ${urls.length}`);
  lightbox.append(close,track,lightboxCount);
  const openLightbox=()=>{
    if(typeof lightbox.showModal==='function')lightbox.showModal();else lightbox.setAttribute('open','');
    requestAnimationFrame(()=>track.scrollTo({left:current*track.clientWidth,behavior:'instant'}));
    lightboxCount.textContent=`${current+1} / ${urls.length}`;
  };
  image.addEventListener('click',openLightbox);
  image.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();openLightbox();}});
  close.addEventListener('click',()=>lightbox.close());
  lightbox.addEventListener('click',event=>{if(event.target===lightbox)lightbox.close();});
  track.addEventListener('scroll',()=>{
    const index=Math.max(0,Math.min(urls.length-1,Math.round(track.scrollLeft/Math.max(1,track.clientWidth))));
    show(index);
    lightboxCount.textContent=`${index+1} / ${urls.length}`;
  },{passive:true});
  gallery.append(lightbox);
  return gallery;
}
// 2026-09-04 ショップページ（Business）: 「この商品を扱うショップ」と HOSHILU限定クーポンの 🎟。
function shopLinkElement(candidate,language){
  const shop=candidate?.shop;
  if(!shop||!shop.slug||!shop.name)return null;
  const link=document.createElement('a');
  link.className='shop-link';
  link.href=`/shop/${encodeURIComponent(shop.slug)}`;
  const label=language==='EN'?'Shop carrying this item: ':language==='ZH'?'销售此商品的店铺：':language==='KO'?'이 상품을 취급하는 숍: ':'この商品を扱うショップ: ';
  link.append(textElement('span','shop-link-label',label),textElement('strong','',shop.name));
  if(shop.coupon)link.append(textElement('span','shop-link-coupon',language==='EN'?'🎟 HOSHILU coupon':'🎟 HOSHILU限定クーポン'));
  return link;
}
function productCard(candidate,index,t,confirmed,searchQuery=''){
  const card=document.createElement('article');
  card.className=confirmed?'product-card':'product-card unverified-card';
  // Every rendered shelf starts at NO.1 after filtering/splitting. The
  // server-side rank belongs to the pre-filtered aggregate and can start at
  // NO.3 when rows 1-2 were removed or placed in another shelf.
  const safeRank=index+1;
  card.append(textElement('span','rank',`NO. ${safeRank}`));
  if(!confirmed)card.append(textElement('span','unverified-badge',resultRowCopyFor(elements.language.value).badge));
  const mediaColumn=document.createElement('div');
  mediaColumn.className='product-card-media-column';
  const gallery=productImageGallery(candidate);
  if(gallery)mediaColumn.append(gallery);
  const mediaActions=document.createElement('div');
  mediaActions.className='product-card-media-actions';
  mediaColumn.append(mediaActions);
  card.append(mediaColumn);
  const title=textElement('h3','',candidate.display_name||candidate.product_name||candidate.asin);
  card.append(title);
  if(!confirmed&&candidate.recommendation_reason)title.after(textElement('div','recommendation-reason',`AI選定理由：${candidate.recommendation_reason}`));
  // 2026-09-21 大隆さん指示: 写真 → 商品名（見切れてよい）→ 価格 → ボタン の順。
  // ボタンは これ、今買う？ / この価格になったら教えて / いつものにする / 気になる / 口コミ。
  // 順番を外の部品（いつものにする・AI最安比較・口コミ）に任せないよう、先に空の置き場を作る。
  const options=renderOfferOptions(candidate,t,elements.language.value);
  if(options)card.append(options);else card.append(allMarketplacesButton());
  const slots=productCardActionSlots(card);
  if(candidate.description)card.append(textElement('p','',candidate.description));
  const terms=candidate.evidence?.matched_terms||[];
  if(terms.length)card.append(textElement('div','evidence',`${window.HoshiluI18n?.t('search.evidence',elements.language.value)||'一致した手がかり：'}${terms.slice(0,4).join(' / ')}`));
  const shopLink=shopLinkElement(candidate,elements.language.value);
  if(shopLink)card.append(shopLink);
  fillProductCardActions(card,slots,candidate,t,searchQuery);
  return card;
}
// 2026-09-22 大隆さん指示「ホシル提示は、5個ボタン設置」。
// 統合した「ホシルからの提案」のカードにも、商品カードと同じ5個のボタンを出す。
// 同じ作り方を2か所に書かないよう、置き場を作る所と中身を入れる所に分けて、
// unified-results-ui.mjs からも同じ順番で呼べるようにした。
function productCardActionSlots(card){
  const actions=document.createElement('div');actions.className='product-card-actions';
  const actionSlot=name=>{const slot=document.createElement('div');slot.className=`product-card-action product-card-action-${name}`;return slot;};
  const buySlot=actionSlot('buy'),watchSlot=actionSlot('watch'),usualSlot=actionSlot('usual'),keepSlot=actionSlot('keep');
  actions.append(buySlot,watchSlot,usualSlot,keepSlot);
  card.append(actions);
  return {actions,buySlot,watchSlot,usualSlot,keepSlot};
}
function fillProductCardActions(card,slots,candidate,t,searchQuery=''){
  const {buySlot,watchSlot,usualSlot,keepSlot}=slots;
  keepSlot.append(createKeepButton(candidate));
  // 2026-09-21 指示書 §3「いつものにする」。ボタン本体は usual-hoshiru.mjs が足す（app.js を太らせない）。
  document.dispatchEvent(new CustomEvent('hoshilu:product-card-actions',{detail:{candidate,container:usualSlot}}));
  const watch=createWatchOptions(candidate,t);
  card.append(watch.dialog);
  window.HoshiluPriceComparison?.attach(card,{...candidate,search_query:searchQuery||candidate.search_query||'',search_category:searchQuery||candidate.search_category||candidate.related_category||''});
  const priceComparisonButton=card.querySelector(':scope > .ai-price-compare-button');
  if(priceComparisonButton)buySlot.append(priceComparisonButton);
  watch.bell.classList.add('watch-full-row');
  watchSlot.append(watch.bell);
  return slots;
}
// 口コミ（experience-layer.mjs）は .product-card を見て後から足す。統合カードにも
// 同じ札を付けて、5個目のボタンがそこに出るようにする。
window.HoshiluCardActions={
  attach(card,candidate,searchQuery=''){
    const slots=productCardActionSlots(card);
    return fillProductCardActions(card,slots,candidate,selectedCopy(),searchQuery);
  },
  // 口コミの開け閉めは1か所だけ。レコメンドも統合カードも同じものを使う。
  reviewsToggle(card){return createReviewsToggle(card);}
};
function rankingCard(candidate,index,rankingType,searchQuery,rankingKind='popularity'){
  const card=productCard(candidate,index,selectedCopy(),true,searchQuery);
  card.classList.add('ranking-product-card');
  const rank=card.querySelector(':scope > .rank');
  const number=Math.max(1,Number(rankingKind==='cheapest'?candidate.ai_cheapest_rank:(candidate.hoshilu_popularity_rank||candidate.rank))||index+1);
  if(rank)rank.textContent=number===1?'🥇 1位':number===2?'🥈 2位':number===3?'🥉 3位':`${number}位`;
  const review=document.createElement('div');review.className='ranking-review-summary';
  const average=Number(candidate.review_average)||0;const count=Math.max(0,Number(candidate.review_count)||0);
  review.textContent=average&&count?`★ ${average.toFixed(2)} ・ 口コミ ${count.toLocaleString()}件`:'口コミ評価は公式データ未取得';
  const title=card.querySelector(':scope > h3');
  const fullTitle=String(title?.textContent||candidate.display_name||candidate.product_name||'商品名未取得').trim();
  if(title){title.classList.add('ranking-product-title');title.title=fullTitle;title.after(review);}
  const description=card.querySelector(':scope > p');
  const descriptionText=String(description?.textContent||'').trim();
  description?.remove();
  const evidence=card.querySelector(':scope > .evidence');
  evidence?.remove();
  let detailsAnchor=review;
  if(rankingKind==='cheapest'){
    const price=document.createElement('div');price.className='ranking-price-summary';
    const itemPrice=Number(candidate.ai_cheapest_price_min);
    price.textContent=`商品価格（送料別） ¥${itemPrice.toLocaleString()}`;
    review.after(price);detailsAnchor=price;
  }
  const details=document.createElement('details');details.className='ranking-product-details';
  const summary=document.createElement('summary');summary.append(textElement('span','ranking-details-open','詳細を見る'),textElement('span','ranking-details-close','閉じる'));
  const content=document.createElement('div');content.className='ranking-product-details-content';
  content.append(textElement('strong','ranking-full-product-title',fullTitle));
  if(descriptionText)content.append(textElement('p','ranking-product-description',descriptionText));
  if(evidence)content.append(evidence);
  details.append(summary,content);detailsAnchor.after(details);
  card.dataset.rankingType=rankingType;
  return card;
}
function resultCarousel(cards,rowKind='confirmed'){
  const carousel=document.createElement('div');
  carousel.className='result-carousel';
  const track=document.createElement('div');
  track.className='result-track';
  track.append(...cards);
  carousel.append(track);
  // The product lineup uses the page's normal vertical scroll. A nested
  // ticker made the usable result viewport too small on mobile.
  if(cards.length>3){
    const previous=document.createElement('button');
    // 2026-09-20 大隆さん指示: 提案（確認済み）商品も横スワイプ。矢印も左右にする。
    const horizontal=rowKind==='recommended'||rowKind==='confirmed';
    previous.type='button';previous.className='carousel-button previous';previous.setAttribute('aria-label','前の商品を見る');previous.textContent=horizontal?'‹':'↑';
    const next=document.createElement('button');
    next.type='button';next.className='carousel-button next';next.setAttribute('aria-label','次の商品を見る');next.textContent=horizontal?'›':'↓';
    const move=direction=>{const first=track.querySelector(':scope > .product-card');const distance=horizontal?(first?.getBoundingClientRect().width||280)+14:(first?.getBoundingClientRect().height||220)+14;track.scrollBy(horizontal?{left:direction*distance,behavior:'smooth'}:{top:direction*distance,behavior:'smooth'});};
    previous.addEventListener('click',()=>move(-1));
    next.addEventListener('click',()=>move(1));
    carousel.append(previous,next);
  }
  return carousel;
}
// 2026-09-04 大隆さん指示: 確認済み商品（最大30件）は縦の回転スクロール（vertical-ticker、
// スマホは固定高さの枠内を自動で1枚ずつ送り、触ると止まる）。レコメンドだけ横の回転。
const VERTICAL_TICKER_QUERY='(max-width:760px)';
function attachConfirmedTicker(track){
  if(!track||typeof matchMedia!=='function'||!matchMedia(VERTICAL_TICKER_QUERY).matches)return;
  attachVerticalTicker(track,{intervalMs:6000,rowSelector:':scope > .product-card',useRowOffsets:true});
}
function resultRow(cards,title,note,rowKind){
  if(!cards.length)return null;
  const row=document.createElement('section');
  row.className=`result-row result-row-${rowKind}`;
  row.dataset.row=rowKind;
  const heading=document.createElement('div');
  heading.className='result-row-heading';
  heading.append(textElement('h3','result-row-title',title),textElement('span','result-row-count',String(cards.length)));
  const carousel=resultCarousel(cards,rowKind);
  // 2026-09-20 大隆さん指示: 「価格まで確認できた商品 N／接続済みモールで…」の見出しは出さず、上に詰める。
  if(rowKind==='confirmed')row.append(carousel);
  else row.append(heading,textElement('p','result-row-note',note),carousel);
  // 2026-09-20 大隆さん指示: 提案商品は縦回転（result-track-vertical-ticker）をやめて横スワイプへ。
  // 縦回転のヘルパー（attachConfirmedTicker）は他の棚で使うため残す。
  return row;
}
const relatedCategoryShelfCopy={
  JA:{badge:'関連商品の検索候補',title:'こんなのもホシりそう',note:'関連カテゴリを横スクロールし、最大13モールで実在商品を確認できます。',reason:'関連候補の理由'},
  EN:{badge:'Related search idea',title:'Related products to explore',note:'Browse related categories horizontally and verify real products across up to 13 marketplaces.',reason:'Why it is related'},
  ZH:{badge:'相关商品搜索候选',title:'可一起查找的相关商品',note:'可横向浏览相关类别，并在最多13个商城中确认真实商品。',reason:'相关理由'},
  KO:{badge:'관련 상품 검색 후보',title:'함께 찾을 관련 상품',note:'관련 카테고리를 가로로 보고 최대 13개 쇼핑몰에서 실제 상품을 확인할 수 있습니다.',reason:'관련 후보 이유'}
};
function relatedCategoryCard(item){const language=elements.language.value||'JA';const labels=relatedCategoryShelfCopy[language]||relatedCategoryShelfCopy.JA;const card=document.createElement('article');card.className='product-card unverified-card related-category-card';card.append(textElement('span','unverified-badge',labels.badge),textElement('h3','',String(item?.query||'')),textElement('div','recommendation-reason',`${labels.reason}：${String(item?.reason||'検索内容と一緒に使えるカテゴリ')}`));const links=marketplaceLinks(item?.marketplace_search_links,true);if(links)card.append(links);return card;}
// 2026-09-22 大隆さん指示「まだレコメンド欄のボタンがホシル提示欄と全く同じ配置に
// なってないよ」。統合カード（unified-results-ui.mjs）と同じ形にそろえる:
//   ・「価格比較」は4つのボタンの外へ出して、価格と同じ行に置く
//   ・口コミは「💬 口コミ」ボタン1つだけ。押したときに中身と入力欄が開く
// 口コミの作りは experience-layer.mjs のものをそのまま使う（二重に持たない）。
//
// 2026-09-22 大隆さん報告「口コミ開いた後に閉じたら、口コミだけ旧配置になる」。
// 原因は2つ。投稿欄の「閉じる」は欄だけを消す作りで、口コミ欄そのものは開いたまま
// 残っていた。もう一つは、押した時点でまだ口コミの中身が来ていないと、入力欄が開かず
// 後から中身だけが出てくること。どちらもここで面倒をみる。統合カードも同じものを使う。
function createReviewsToggle(card){
  const button=document.createElement('button');
  button.type='button';button.className='unified-reviews-toggle';button.textContent='💬 口コミ';
  button.setAttribute('aria-expanded','false');
  const setOpen=open=>{card.classList.toggle('reviews-open',open);button.setAttribute('aria-expanded',open?'true':'false');};
  const openPost=()=>{
    const post=card.querySelector('.experience-post');
    if(post){post.click();return;}
    // 口コミの中身は後から届く。出てきたら1回だけ開く（押しても何も起きない、を無くす）。
    const observer=new MutationObserver(()=>{
      const later=card.querySelector('.experience-post');
      if(!later)return;
      observer.disconnect();
      if(card.classList.contains('reviews-open'))later.click();
    });
    observer.observe(card,{childList:true,subtree:true});
    setTimeout(()=>observer.disconnect(),8000);
  };
  button.addEventListener('click',()=>{const open=!card.classList.contains('reviews-open');setOpen(open);if(open)openPost();});
  card.addEventListener('click',event=>{if(event.target instanceof Element&&event.target.closest('.experience-cancel'))setOpen(false);});
  return button;
}
function compactCardActions(card){
  const actions=card.querySelector(':scope > .product-card-actions');
  if(!actions)return card;
  const buy=actions.querySelector(':scope > .product-card-action-buy');
  if(buy){const row=document.createElement('div');row.className='product-card-price-row';row.append(buy);actions.before(row);}
  actions.append(createReviewsToggle(card));
  return card;
}
function recommendationCard(candidate,index,t,confirmed,query){return compactCardActions(productCard(candidate,index,t,confirmed,query));}
function recommendationRowFor(result,t,query,fallbackProducts={candidates:[],confirmed:false},presented=[]){const products=excludePresentedCandidates(result?.related_recommendations,presented).slice(0,RESULT_ROW_LIMIT);const copy=resultRowCopyFor(elements.language.value);if(products.length){const row=resultRow(products.map((candidate,index)=>recommendationCard(candidate,index,t,false,query)),copy.unconfirmedTitle,copy.unconfirmedNote,'recommended');if(row)row.dataset.recommendationProducts='true';return row;}const verifiedFallback=excludePresentedCandidates(fallbackProducts?.candidates,presented).slice(0,RESULT_ROW_LIMIT);if(verifiedFallback.length){const confirmed=Boolean(fallbackProducts.confirmed);const row=resultRow(verifiedFallback.map((candidate,index)=>recommendationCard(candidate,index,t,confirmed,query)),confirmed?copy.verifiedRecommendationTitle:copy.unconfirmedTitle,confirmed?copy.verifiedRecommendationNote:copy.unconfirmedNote,'recommended');if(row)row.dataset.recommendationProducts='true';return row;}const categories=(Array.isArray(result?.related_category_recommendations)?result.related_category_recommendations:[]).filter(item=>item?.query).slice(0,3);if(!categories.length)return null;const labels=relatedCategoryShelfCopy[elements.language.value]||relatedCategoryShelfCopy.JA;return resultRow(categories.map(relatedCategoryCard),labels.title,labels.note,'recommended');}
// 2026-09-03（方向転換指示書 §5/§19）: 主訴求は「まとめて探す」。モール導線は
// 「他のモールでも」という付け足しではなく、検索直後にまず出す本体にする。
const marketplaceQuickStripCopy={
  JA:{heading:'ショッピングサイトで探す',jump:'13モールすべて見る'},
  EN:{heading:'Search them together (one tap to each marketplace)',jump:'See all 13 marketplaces'},
  ZH:{heading:'一次搜完（一键前往各商城）',jump:'查看全部13个商城'},
  KO:{heading:'한 번에 찾기(원터치로 쇼핑몰로)',jump:'13개 쇼핑몰 모두 보기'}
};
// 2026-08-19 マスター優先順位の実装: 13モール横断カードは結果一覧の最後尾に
// あり、商品カードを全部スクロールし切った人しか到達しなかった(実測の
// 訪問→送客の細り方から到達者はごく少数)。Amazon 180日3件の適格販売に
// 直結するため、確認済み商品の直後へ「先頭6モール(サーバー側の並びで
// Amazonが先頭)」の小型ストリップを挿入する。順位・リンク生成は変えず、
// 既存の署名付き/goリンクをそのまま使う。完全版カードは従来どおり最後尾に
// 残し、ストリップからスクロールで飛べるようにする。
function marketplaceQuickStrip(result){
  const links=(Array.isArray(result?.marketplace_search_links)?result.marketplace_search_links:[]).filter(item=>item?.url).slice(0,6);
  if(!links.length)return null;
  const copy=marketplaceQuickStripCopy[elements.language.value]||marketplaceQuickStripCopy.JA;
  const card=document.createElement('article');
  card.className='refinement-card marketplace-quick-strip';
  card.append(textElement('strong','marketplace-quick-strip-heading',copy.heading));
  const linksNode=marketplaceLinks(links);
  if(linksNode)card.append(linksNode);
  const jump=document.createElement('button');
  jump.type='button';jump.className='marketplace-fallback-search-jump marketplace-quick-strip-jump';
  jump.textContent=copy.jump;
  jump.addEventListener('click',()=>{document.querySelector('#marketplaceFallback')?.scrollIntoView({behavior:'smooth',block:'start'});});
  card.append(jump);
  return card;
}
function clearInstantMarketplaceHandoff(){elements.instantMarketplace?.replaceChildren();elements.instantMarketplace?.classList.add('hidden');if(elements.instantMarketplace)delete elements.instantMarketplace.dataset.searchExecutionId;}
function prepareResultsForNewSearch(){
  shareDiscoveryReady=false;shareDiscoveryQuery='';
  elements.cards.querySelectorAll('.result-track').forEach(detachVerticalTicker);
  elements.cards.replaceChildren();delete elements.cards.dataset.searchExecutionId;elements.message.textContent='';
}
function renderInstantMarketplaceHandoff(query,hasSupplementalInput=false,executionId=''){
  const fallback=emergencyMarketplaceFallback(query);
  const card=marketplaceFallbackCard(fallback);
  if(!card||!elements.instantMarketplace)return;
  card.id='instantMarketplaceFallback';card.classList.add('instant-marketplace-fallback');
  const language=elements.language.value||'JA';
  const message=hasSupplementalInput
    ?({JA:'商品候補を確認中です。待たずに、入力した文章で最大13モールを検索できます。',EN:'We are checking product matches. You can search up to 13 marketplaces using your text now.',ZH:'正在确认商品候选。您现在即可用输入的文字搜索最多13个商城。',KO:'상품 후보를 확인 중입니다. 기다리지 않고 입력한 문장으로 최대 13개 쇼핑몰을 검색할 수 있습니다.'}[language])
    :({JA:'商品候補を確認中です。待たずに最大13モールで同じ条件を探せます。',EN:'We are checking product matches. You can search the same terms across up to 13 marketplaces now.',ZH:'正在确认商品候选。您现在即可用相同条件搜索最多13个商城。',KO:'상품 후보를 확인 중입니다. 기다리지 않고 같은 조건으로 최대 13개 쇼핑몰을 검색할 수 있습니다.'}[language]);
  const liveStatus=textElement('p','instant-marketplace-status',message||'Marketplace search links are ready now.');
  liveStatus.setAttribute('role','status');liveStatus.setAttribute('aria-live','polite');liveStatus.setAttribute('aria-atomic','true');
  elements.instantMarketplace.replaceChildren(liveStatus,card);
  elements.instantMarketplace.dataset.searchExecutionId=String(executionId||'');
  elements.instantMarketplace.classList.remove('hidden');
  elements.results.classList.remove('hidden');document.documentElement.classList.add('search-results-active');
  elements.message.textContent='';syncStickySearch();
  elements.results.scrollIntoView({behavior:'smooth',block:'start'});
}
function finishInstantMarketplaceHandoff(degraded=false){
  // 2026-09-05 大隆さん報告: 検索完了後に「13モールとSNSを横断して探す」が2枚(即時版と結果版)並んでいた。
  // 結果側に同じ欄(#marketplaceFallback)が入ったら、即時版は役目を終えたので丸ごと消す。
  if(elements.cards?.querySelector('#marketplaceFallback')){clearInstantMarketplaceHandoff();return;}
  const status=elements.instantMarketplace?.querySelector('.instant-marketplace-status');if(!status)return;
  const language=elements.language.value||'JA';
  status.textContent=degraded
    ?({JA:'本検索へ接続できませんでした。下のモール検索はそのまま利用できます。',EN:'The main search is unavailable. The marketplace links below remain available.',ZH:'无法连接主搜索。仍可使用下方商城搜索链接。',KO:'본 검색에 연결할 수 없습니다. 아래 쇼핑몰 검색 링크는 계속 이용할 수 있습니다.'}[language]||'The marketplace links remain available.')
    :({JA:'商品候補を上に表示しました。モール・SNS検索はこの下で引き続き利用できます。',EN:'Product candidates are shown above. Marketplace and SNS links remain available below.',ZH:'商品候选已显示在上方。下方仍可使用商城和SNS搜索链接。',KO:'상품 후보를 위에 표시했습니다. 쇼핑몰·SNS 검색 링크는 아래에서 계속 이용할 수 있습니다.'}[language]||'Product candidates are shown above.');
}
function cancelInstantMarketplaceHandoff(){
  const status=elements.instantMarketplace?.querySelector('.instant-marketplace-status');if(!status)return;
  const language=elements.language.value||'JA';
  status.textContent=({JA:'AI確認を終了しました。下のモール検索はそのまま利用できます。',EN:'AI confirmation ended. The marketplace links below remain available.',ZH:'AI 确认已结束，仍可使用下方商城搜索链接。',KO:'AI 확인을 종료했습니다. 아래 쇼핑몰 검색 링크는 계속 이용할 수 있습니다.'}[language]||'The marketplace links remain available.');
}
const continuousSearchCopy={
  JA:{title:'この条件、ホシっといて探し続けてもらう？',titleNotFound:'ホシっといて、HOSHILUに探し続けてもらいますか？',memberBody:'ホシっとくと、この条件で HOSHILU が探し続けます。新しく一致する実在商品が見つかったときだけ、アプリ内と接続済みのLINE・メールへお知らせします（初回は現在の候補を基準に記録し、この時点では通知しません）。',guestBody:'無料登録（メールの6桁コード か LINE）だけで、この条件を HOSHILU が探し続けます。見つかったら、新しい候補をお知らせします。',note:'値下げ通知ではなく、検索条件に合う新しい商品の発見通知です。',action:'ホシっとく',localAction:'無料でホシっとく',active:'HOSHILU が探し続けています',local:'この端末に保存しました',login:'無料会員登録後に通知を有効にする',lead:'見つかったら、どこに知らせる？'},
  EN:{title:'Leave it to HOSHILU to keep looking?',titleNotFound:'Nothing yet. Leave it to HOSHILU to keep looking?',lead:'Where should we tell you when it is found?',memberBody:'When enabled, the first check records current candidates as the baseline and sends no alert. After that, only newly matched real products trigger alerts in the app and through connected LINE or email.',guestBody:'Save the condition on this device first. After signing up, explicitly enable alerts for this condition.',note:'This is a new-product discovery alert, separate from price-drop alerts.',action:'Keep looking for free',localAction:'Save on this device',active:'HOSHILU is continuing this search',local:'Search saved on this device',login:'Sign up, then enable alerts'},
  ZH:{title:'交给 HOSHILU 继续找？',titleNotFound:'现在还没找到。交给 HOSHILU 继续找？',lead:'找到后通知到哪里？',memberBody:'启用后，首次检查会将当前候选商品记录为基准，此时不发送通知。之后，仅在发现新匹配的真实商品时，通过应用内通知及已连接的 LINE 或电子邮件提醒您。',guestBody:'可先将条件保存到此设备。免费注册后，请为此条件明确启用通知。',note:'这是新商品发现通知，与降价通知不同。',action:'免费继续寻找',localAction:'保存到此设备',active:'HOSHILU 正在继续寻找',local:'条件已保存到设备',login:'注册后启用通知'},
  KO:{title:'HOSHILU에 맡겨서 계속 찾을까요?',titleNotFound:'아직 못 찾았어요. HOSHILU에 맡겨서 계속 찾을까요?',lead:'찾으면 어디로 알릴까요?',memberBody:'활성화하면 첫 확인에서 현재 후보를 기준으로 기록하고 이때는 알림을 보내지 않습니다. 이후 새로 일치하는 실제 상품을 찾았을 때만 앱과 연결된 LINE·이메일로 알려드립니다.',guestBody:'먼저 이 기기에 조건을 저장할 수 있어요. 무료 가입 후 이 조건의 알림을 명시적으로 활성화하세요.',note:'가격 인하 알림과는 다른 새 상품 발견 알림입니다.',action:'무료로 계속 찾기',localAction:'이 기기에 저장',active:'HOSHILU가 이 조건을 계속 찾고 있어요',local:'이 기기에 조건을 저장했어요',login:'가입 후 알림 활성화'}
};
// 2026-09-20 大隆さん指示: 補足は 1 文（会員・未登録とも同じ）。JA の note は出さない。
Object.assign(continuousSearchCopy.JA,{memberBody:'ホシっとくと、HOSHILU が探し続けます。一致する商品が見つかったときだけ、アプリ・LINE・メールへお知らせします。',guestBody:'ホシっとくと、HOSHILU が探し続けます。一致する商品が見つかったときだけ、アプリ・LINE・メールへお知らせします。',note:''});
function showWishSaveFeedback({saved,member,query}){
  const language=elements.language.value;
  const labels=continuousSearchCopy[language]||continuousSearchCopy.JA;
  const titles={JA:saved?'保存しました':'保存を確認できませんでした',EN:saved?'Saved':'Could not confirm saving',ZH:saved?'已保存':'无法确认保存',KO:saved?'저장했습니다':'저장을 확인하지 못했습니다'};
  const dialog=document.createElement('dialog');
  dialog.className='product-watch-dialog';
  dialog.setAttribute('aria-labelledby','wishSaveFeedbackTitle');
  const panel=document.createElement('div');panel.className='product-watch-dialog-card';
  const heading=textElement('strong','',titles[language]||titles.EN);heading.id='wishSaveFeedbackTitle';
  const failure={JA:'通信または端末への保存に問題がありました。もう一度お試しください。',EN:'There was a connection or device storage problem. Please try again.',ZH:'网络或设备保存出现问题，请重试。',KO:'통신 또는 기기 저장에 문제가 있습니다. 다시 시도해 주세요.'};
  const limitNotice=saved?null:(typeof takeWishLimitNotice==='function'?takeWishLimitNotice():null);
  if(limitNotice){heading.textContent={JA:'上限に達しています',EN:'Limit reached',ZH:'已达上限',KO:'상한에 도달했습니다'}[language]||'Limit reached';}
  panel.append(heading,textElement('p','watch-save-note',saved?(member?labels.memberBody:wishSavedCopy()):(limitNotice?limitNotice.message:(failure[language]||failure.EN))),textElement('p','watch-save-note',query));
  if(limitNotice){const manage=document.createElement('a');manage.href='#laterWishes';manage.className='watch-save-manage';manage.textContent={JA:'ホシってるものを整理する →',EN:'Manage saved searches →',ZH:'整理保存的条件 →',KO:'저장한 조건 정리 →'}[language]||'Manage →';manage.addEventListener('click',()=>dialog.close());panel.append(manage);}
  if(saved&&!member){
    const login=document.createElement('a');login.href='/login.html?source=continuous_search&next=%2F%23wishTitle';login.textContent=labels.login;panel.append(login);
  }
  const close=document.createElement('button');close.type='button';close.className='watch-save-button';close.textContent='OK';
  close.addEventListener('click',()=>dialog.close());panel.append(close);dialog.append(panel);
  dialog.addEventListener('close',()=>dialog.remove(),{once:true});
  document.body.append(dialog);dialog.showModal();
}
function continuousSearchCard(query,options={}){
  const value=String(query||'').trim();
  if(!value)return null;
  const labels=continuousSearchCopy[elements.language.value]||continuousSearchCopy.JA;
  const found=options.found!==false;
  const card=document.createElement('article');
  card.className='continuous-search-card';
  card.dataset.continuousSearch='true';
  const copyWrap=document.createElement('div');
  copyWrap.className='continuous-search-copy';
  // 2026-09-20 大隆さん指示: 補足説明は「ホシっとく」ボタンの下に 1 文（note が空の言語は出さない）。
  copyWrap.append(textElement('h3','',found?labels.title:(labels.titleNotFound||labels.title)));
  const supplement=textElement('p','continuous-search-supplement',memberSession?labels.memberBody:labels.guestBody);
  if(labels.note)supplement.append(document.createElement('br'),textElement('small','',labels.note));
  const queryChip=textElement('span','continuous-search-query',value);
  const actions=document.createElement('div');
  actions.className='continuous-search-actions';
  const button=document.createElement('button');
  button.type='button';button.className='continuous-search-button';
  const login=document.createElement('a');
  login.className='continuous-search-login hidden';login.href='/login.html?source=continuous_search&next=%2F%23wishTitle';login.textContent=labels.login;
  const alreadySaved=getWishes().includes(value);
  const memberActive=Boolean(memberSession)&&insightEnabledFor(value);
  button.textContent=memberActive?labels.active:(!memberSession&&alreadySaved?labels.local:memberSession?labels.action:labels.localAction);
  button.disabled=memberActive;
  if(alreadySaved&&!memberSession)login.classList.remove('hidden');
  button.addEventListener('click',async()=>{
    button.disabled=true;
    const memberPersistenceRequired=Boolean(memberSession);
    let saved=false;
    try{saved=await saveInsightWatch(value);}catch{button.disabled=false;showWishSaveFeedback({saved:false,member:memberPersistenceRequired,query:value});return;}
    document.dispatchEvent(new CustomEvent('hoshilu:wish-saved',{detail:{source:'continuous_search'}}));
    if(memberPersistenceRequired&&!saved){button.textContent=wishSaveFailedCopy();button.disabled=false;showWishSaveFeedback({saved:false,member:memberPersistenceRequired,query:value});return;}
    button.textContent=memberSession?labels.active:labels.local;
    if(!memberSession){
      // 2026-09-15 指示書§6/§7: ここで無料登録（メール6桁 or LINE）。登録ページへ飛ばさず、
      // 検索条件は hoshilu_pending_insight に残して登録直後に INSIGHT として保存する。
      try{localStorage.setItem('hoshilu_pending_insight',JSON.stringify({query:value,saved_at:Date.now()}));}catch{}
      if(!card.dataset.quickJoin){card.dataset.quickJoin='shown';actions.append(createWatchQuickJoin(0,()=>{const active=Boolean(memberSession)&&insightEnabledFor(value);button.textContent=active?labels.active:wishSaveFailedCopy();button.disabled=active;},{lead:labels.lead,source:'hoshittoku'}));}
      button.disabled=true;
      // 2026-09-25 D1 実測: 9/16〜9/24 に未登録の人が「無料でホシっとく」を6回押したのに、その後の
      // 登録操作（LINE開始・メールコード要求）は0回だった。押した直後に「保存しました／OK」の
      // モーダルが LINE 1タップ・メールの登録欄の上に被さり、OK で終わった気になる導線だったため、
      // 未登録のときはモーダルを出さず、カード内の登録欄へそのまま視線を移す（登録欄は上で足してある）。
      // 上に固定される検索バー（#stickySearch 約108px）に隠れないよう scroll-margin を取る。保存直後に
      // 上の要素が描き直されて高さが変わる（実測 −310px）ので、少し待ってから位置を確かめてやり直す。
      const join=card.querySelector('.watch-quick-join');
      if(join){
        join.style.scrollMarginTop='124px';
        const reduced=Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
        join.scrollIntoView({block:'start',behavior:reduced?'auto':'smooth'});
        window.setTimeout(()=>{const rect=join.getBoundingClientRect();if(rect.top<116||rect.top>window.innerHeight*0.6)join.scrollIntoView({block:'start',behavior:'auto'});},450);
      }
      return;
    }
    showWishSaveFeedback({saved:true,member:memberPersistenceRequired,query:value});
  });
  actions.append(button,login);
  if(options.compact){
    card.classList.add('continuous-search-card-compact');
    card.append(actions);
  }else card.append(copyWrap,queryChip,actions,supplement);
  return card;
}
// Reuse the member/guest save flow, limits and feedback for Google product cards.
// Store only the returned title as a search condition, never a fabricated offer.
document.addEventListener('hoshilu:google-mall-save-control',(event)=>{
  const {item,container}=event.detail||{};
  if(item?.product_page!==true||!container?.append)return;
  const control=continuousSearchCard(String(item.title||''),{compact:true});
  if(control)container.append(control);
});
// 検索完了時、結果セクションが画面外だと「検索できたのか分からない」ため
// (2026-09-02 実機フィードバック)、結果の先頭へ視点を移す。既に結果の
// 先頭が画面内に見えている場合(絞り込みバーからの再検索など)は動かさず、
// reduced-motion設定ではアニメーションを使わない。
function revealSearchResults(){
  const section=elements.results;if(!section||section.classList.contains('hidden'))return;
  const rect=section.getBoundingClientRect();
  // 既に結果の先頭に居る場合だけ動かさない。それ以外は常に結果へ移動する
  // (2026-09-02 実機フィードバック: 検索したら商品提示欄へ一気に移動)。
  if(rect.top>=-8&&rect.top<=120)return;
  const reducedMotion=Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
  section.scrollIntoView({behavior:reducedMotion?'auto':'smooth',block:'start'});
  // モバイルではスムーススクロールが描画・通信・慣性で中断されることが
  // あるため、着地を確認して届いていなければ即時スクロールでやり直す。
  window.setTimeout(()=>{
    const after=section.getBoundingClientRect();
    if(after.top>=-8&&after.top<=120)return;
    section.scrollIntoView({behavior:'auto',block:'start'});
  },600);
}
function renderResults(result,requestId,shareQuery=elements.query.value,executionId=''){
  const preserveInstantPosition=Boolean(elements.instantMarketplace&&!elements.instantMarketplace.classList.contains('hidden'));
  // resultCarouselは検索ごとに新しいtrackを作るため、DOMから外す前に旧tickerの
  // interval・アニメーション・イベントを明示解除する。
  elements.cards.querySelectorAll('.result-track').forEach(detachVerticalTicker);
  const t=selectedCopy();
  elements.results.classList.remove('hidden');
  elements.cards.dataset.searchExecutionId=String(executionId||'');
  document.documentElement.classList.add('search-results-active');
  const copy=resultRowCopyFor(elements.language.value);
  const candidateRows=splitCandidateRows(result.candidates,RESULT_ROW_LIMIT);
  const {confirmed}=candidateRows;
  // 商品を表示できたのに「今は特定できない/ほしっとくへ保存」系の文言を
  // 上に重ねると矛盾して見える(2026-09-02 実機フィードバック)。絞り込みの
  // 質問自体はclarificationCardが担うため、確認済み商品がある時だけ
  // この種のメッセージを出さない。
  const fallbackProducts=fallbackRecommendationCandidates(candidateRows,RESULT_ROW_LIMIT);
  const recommended=(Array.isArray(result.related_recommendations)?result.related_recommendations:[]).slice(0,RESULT_ROW_LIMIT);
  // 2026-11-15 写真検索の実機（たけのこの里・きき湯・ファミマル）: 価格未確認の
  // Web 結果や関連商品だけが出ている時も「それは何に使うものですか？ 今は特定
  // できないため…」が出て行き止まりに見えた。確認済みに限らず、商品を 1 件でも
  // 表示する時はこの種の文言を出さない。
  const resultMessageText=String(result.message||'');
  const showsAnyProduct=confirmed.length>0||fallbackProducts.length>0||recommended.length>0;
  const contradictsShownProducts=showsAnyProduct&&(/ほしっとく|特定でき|MYWISH|信息不足|특정하기|Save it to MYWISH|not enough information/iu.test(resultMessageText)||/[?？]\s*$/u.test(resultMessageText)||/何に使うもの|What would you use it for|它主要用来做什么|어디에 사용하는/u.test(resultMessageText));
  // 2026-09-20 大隆さん指示: 商品が出ている時の「近い種類・特徴を選んでください。」は出さない（余白を詰める）。
  elements.message.textContent=(contradictsShownProducts||(showsAnyProduct&&/種類・特徴を選んで/u.test(resultMessageText)))?'':resultMessageText;
  // 「見つけた」共有は、確認済みまたはモールAPI由来の商品を1件以上表示
  // できた検索だけに限定する。検索リンクだけの即時/縮退表示を成功扱いしない。
  shareDiscoveryReady=confirmed.length>0;
  shareDiscoveryQuery=String(shareQuery||'');
  console.info('SEARCH_TRACE_CLIENT',{requestId,stage:'11_ui_render',ui_render_count:confirmed.length+recommended.length,ui_confirmed_count:confirmed.length,ui_recommended_count:recommended.length});
  const sharedSearchQuery=String(result?.search_keywords||result?.amazon_search_keywords||elements.query.value||'');
  const rows=[
    resultRow(confirmed.map((candidate,index)=>productCard(candidate,index,t,true,sharedSearchQuery)),copy.confirmedTitle,copy.confirmedNote,'confirmed'),
    recommendationRowFor(result,t,sharedSearchQuery,fallbackProducts,confirmed)
  ].filter(Boolean);
  if(rows.length){
    const resultCards=[];
    const clarification=clarificationCard(result);
    if(clarification)resultCards.push(clarification);
    // 2026-09-17 大隆さん指示: 「ホシルからの提案」のモール導線（まとめて探す）は商品提示の下に置く。
    // 先に商品を見せ、その直下で 13 モールへ 1 タップで行けるようにする。
    resultCards.push(rows[0]);
    const quickStrip=marketplaceQuickStrip(result);
    if(quickStrip)resultCards.push(quickStrip);
    const continuous=continuousSearchCard(elements.query.value,{found:true});
    if(continuous)resultCards.push(continuous);
    resultCards.push(...rows.slice(1));
    const relatedKeywords=relatedKeywordCard(result);
    if(relatedKeywords)resultCards.push(relatedKeywords);
    const marketplaceFallback=marketplaceFallbackCard(result);
    if(marketplaceFallback)resultCards.push(marketplaceFallback);
    elements.cards.replaceChildren(...resultCards);
  }else{
    const emptyCards=[];
    const clarification=clarificationCard(result);
    if(clarification)emptyCards.push(clarification);
    // 2026-09-22 大隆さん指示「検索語だけの欄は不用。ホシッとく欄にもあるから」。
    // すぐ下の「ホシっといて探し続けてもらう？」に同じ検索語が入っているので、
    // 検索語だけの箱は出さない。
    const continuous=continuousSearchCard(elements.query.value,{found:false});
    if(continuous)emptyCards.push(continuous);
    const emptyRelatedKeywords=relatedKeywordCard(result);
    if(emptyRelatedKeywords)emptyCards.push(emptyRelatedKeywords);
    const aiCard=aiDiscoveryCard(result);
    if(aiCard)emptyCards.push(aiCard);
    const marketplaceFallback=marketplaceFallbackCard(result);
    if(marketplaceFallback)emptyCards.push(marketplaceFallback);
    elements.cards.replaceChildren(...emptyCards);
  }
  const hasProductDestination=Boolean(elements.cards.querySelector('.product-primary-link[href],.offer-link[href],.price-offer[href]'));
  shareDiscoveryReady=shareDiscoveryReady&&hasProductDestination;
  if(shareDiscoveryReady)elements.cards.append(shareDiscoveryCard());
  // 2026-09-19: 描画した結果を他モジュール（google-mall-results.mjs 等）へ渡す。検索文・個人情報は含めない。
  // 2026-09-22: 商品カードを並べ**終わってから**送る。以前はこの行が renderResults の先頭に
  // あったため、統合表示（unified-results-ui.mjs）が畳もうとした時点でまだ古い棚が
  // DOM に無く、「ホシルからの提案」が二重に出ていた。
  try{document.dispatchEvent(new CustomEvent('hoshilu:results-rendered',{detail:{executionId,google_mall_results:result?.google_mall_results||null,unified_results:result?.unified_results||null,candidates:Array.isArray(result?.candidates)?result.candidates:[],marketplace_followup:result?.marketplace_followup||null}}));}catch{}
  syncStickySearch();
  if(!preserveInstantPosition)elements.results.scrollIntoView({behavior:'smooth',block:'start'});
}

let relatedRecommendationSequence=0;
async function loadRelatedRecommendations(query,sequence,sourceQuery=query){
  try{
      // This is an optional enhancement over the already-rendered category
      // shelf. Never wait/reset/recover Turnstile in the background because
      // that serialized issuer is also needed by the user's next search.
      const token=await takeReadyTurnstileToken();
      if(sequence!==relatedRecommendationSequence||!token)return;
      const request=timedAbortController(12000);
      let response;let payload;
      try{response=await fetch('/api/related-recommendations',{method:'POST',headers:{'content-type':'application/json'},signal:request.controller.signal,body:JSON.stringify({
        query,source_query:sourceQuery,processing_notice_shown:true,session_id:sessionId,language:elements.language.value,turnstile_token:token
      })});payload=await response.json().catch(()=>({}));}finally{request.clear();}
      if(sequence!==relatedRecommendationSequence)return;
      if(!response.ok||!payload.ok)throw new Error(String(payload.error||`RELATED_RECOMMENDATIONS_HTTP_${response.status}`));
      const recommendations=(Array.isArray(payload.result?.recommendations)?payload.result.recommendations:[]).slice(0,RESULT_ROW_LIMIT);
      const categories=(Array.isArray(payload.result?.categories)?payload.result.categories:[]).slice(0,3);
      const oldRow=elements.cards.querySelector('[data-row="recommended"]');
      if(!recommendations.length&&!categories.length)return;
      if(!recommendations.length&&oldRow?.dataset.recommendationProducts==='true')return;
      const copy=resultRowCopyFor(elements.language.value);
      const categoryCopy=relatedCategoryShelfCopy[elements.language.value]||relatedCategoryShelfCopy.JA;
      const row=recommendations.length?resultRow(recommendations.map((candidate,index)=>recommendationCard(candidate,index,selectedCopy(),false,query)),copy.unconfirmedTitle,copy.unconfirmedNote,'recommended'):resultRow(categories.map(relatedCategoryCard),categoryCopy.title,categoryCopy.note,'recommended');
      if(recommendations.length&&row)row.dataset.recommendationProducts='true';
      if(!row)return;
      if(oldRow)oldRow.replaceWith(row);else{
        const anchor=elements.cards.querySelector('.related-keywords-card,.marketplace-fallback');
        if(anchor)elements.cards.insertBefore(row,anchor);else elements.cards.append(row);
      }
    }catch(error){
      console.warn('RELATED_RECOMMENDATIONS_FAILED',String(error?.message||error).slice(0,80));
    }
}
function scheduleRelatedRecommendations(query,sequence,sourceQuery=query){
  const safeQuery=String(query||'').trim();
  const safeSourceQuery=String(sourceQuery||safeQuery).trim();
  if(!safeQuery)return;
  setTimeout(()=>{loadRelatedRecommendations(safeQuery,sequence,safeSourceQuery).catch(()=>{});},0);
}
function onTurnstileToken(token){turnstileUnsupported=false;lastTurnstileClientError='';turnstileToken=String(token||'');const waiter=turnstileTokenWaiter;if(turnstileToken&&waiter){turnstileTokenWaiter=null;clearTimeout(waiter.timeout);waiter.resolve(turnstileToken);}if(turnstileToken)runPendingInboundSearch();}
function onTurnstileUnsupported(){turnstileUnsupported=true;clearTurnstileToken();console.warn('TURNSTILE_CLIENT_UNSUPPORTED');const waiter=turnstileTokenWaiter;if(!waiter)return;turnstileTokenWaiter=null;clearTimeout(waiter.timeout);waiter.reject(new Error('TURNSTILE_UNSUPPORTED'));}
function clearTurnstileToken(){turnstileToken='';}
function waitForTurnstileCallback(timeoutMs=15000){if(turnstileUnsupported)return Promise.reject(new Error('TURNSTILE_UNSUPPORTED'));if(turnstileToken&&turnstileToken!==lastIssuedTurnstileToken)return Promise.resolve(turnstileToken);return new Promise((resolve,reject)=>{const waiter={resolve,reject,timeout:null};waiter.timeout=setTimeout(()=>{if(turnstileTokenWaiter===waiter)turnstileTokenWaiter=null;resolve('');},timeoutMs);turnstileTokenWaiter=waiter;});}
function removeTurnstileWidget(){clearTurnstileToken();if(turnstileWidget!==null){try{window.turnstile?.remove?.(turnstileWidget);}catch(error){console.warn('TURNSTILE_REMOVE_FAILED',String(error?.message||error).slice(0,80));}}turnstileWidget=null;if(elements.turnstile?.isConnected)elements.turnstile.replaceChildren();}
async function waitForTurnstileApi(){for(let i=0;i<300;i+=1){if(typeof window.turnstile?.render==='function'&&typeof window.turnstile?.remove==='function')return window.turnstile;await new Promise(resolve=>setTimeout(resolve,50));}throw new Error('TURNSTILE_UNAVAILABLE');}
async function renderTurnstileWidget(){if(!turnstileSiteKey||!elements.turnstile?.isConnected)throw new Error('TURNSTILE_CONTAINER_UNAVAILABLE');const api=await waitForTurnstileApi();turnstileUnsupported=false;try{turnstileWidget=api.render(elements.turnstile,{sitekey:turnstileSiteKey,theme:'light',size:'flexible',appearance:'interaction-only',retry:'auto','retry-interval':3000,'refresh-expired':'auto','refresh-timeout':'auto',callback:onTurnstileToken,'expired-callback':clearTurnstileToken,'timeout-callback':clearTurnstileToken,'unsupported-callback':onTurnstileUnsupported,'error-callback':code=>{clearTurnstileToken();lastTurnstileClientError=String(code||'').replace(/[^0-9A-Za-z]/g,'').slice(0,12).toUpperCase();console.warn('TURNSTILE_CLIENT_ERROR',String(code||'').slice(0,40));return false;}});}catch(error){turnstileWidget=null;throw error;}}
async function initializeTurnstile(){const response=await fetch('/api/config',{cache:'no-store'});if(!response.ok)throw new Error('TURNSTILE_NOT_CONFIGURED');const config=await response.json();turnstileSiteKey=String(config.turnstile_site_key||'');if(!turnstileSiteKey)throw new Error('TURNSTILE_NOT_CONFIGURED');await waitForTurnstileApi();await renderTurnstileWidget();}
async function recoverTurnstileWidget(){if(turnstileRecoveryPromise)return turnstileRecoveryPromise;turnstileRecoveryPromise=(async()=>{removeTurnstileWidget();await renderTurnstileWidget();})().finally(()=>{turnstileRecoveryPromise=null;});return turnstileRecoveryPromise;}
// 2026-09-18 #170/#249 の再実装: turnstileInitPromise は一度失敗すると再代入されず、以後は
// 手動検索を含む全経路がその失敗を投げ直すだけだった(再読み込みまで検索不能)。失敗して
// いたら取り直す。取り直しも失敗した場合だけ呼び出し元へ投げる。
async function ensureTurnstileWidget(){if(!turnstileInitPromise)turnstileInitPromise=initializeTurnstile();try{await turnstileInitPromise;}catch{turnstileInitPromise=initializeTurnstile();await turnstileInitPromise;}if(turnstileRecoveryPromise)await turnstileRecoveryPromise;if(turnstileWidget===null)await recoverTurnstileWidget();}
async function resetTurnstileWidget(){clearTurnstileToken();try{window.turnstile?.reset(turnstileWidget);}catch(error){console.warn('TURNSTILE_RESET_FAILED',String(error?.message||error).slice(0,80));await recoverTurnstileWidget();}}

const notificationUiCopy={JA:{title:'見つかりました・お知らせ',refresh:'更新',login:'無料会員でログインすると通知を確認できます。',empty:'通知はまだありません。',read:'既読にする',dismiss:'非表示'},EN:{title:'HOSHILU notifications',refresh:'Refresh',login:'Sign in as a free member to see notifications.',empty:'No notifications yet.',read:'Mark read',dismiss:'Dismiss'},ZH:{title:'HOSHILU 通知',refresh:'更新',login:'登录免费会员后即可查看通知。',empty:'暂无通知。',read:'标为已读',dismiss:'隐藏'},KO:{title:'HOSHILU 알림',refresh:'새로고침',login:'무료 회원으로 로그인하면 알림을 확인할 수 있습니다.',empty:'아직 알림이 없습니다.',read:'읽음',dismiss:'숨기기'}};
let memberNotifications=[];
async function updateNotification(id,action){const response=await fetch(`/api/member/notifications/${id}`,{method:'PATCH',headers:{'content-type':'application/json'},body:JSON.stringify({action})});if(!response.ok)return false;if(action==='DISMISS')memberNotifications=memberNotifications.filter(item=>item.notification_id!==id);else memberNotifications=memberNotifications.map(item=>item.notification_id===id?{...item,read_at:new Date().toISOString()}:item);renderNotifications();return true;}
function parseInsightResultUrl(raw,expectedWishId=''){try{const url=new URL(String(raw||''),location.origin);const keys=[...url.searchParams.keys()];const wishId=url.searchParams.get('search_watch')||'';if(url.origin!==location.origin||url.pathname!=='/'||url.hash!=='#hoshiluSearch'||keys.length!==1||keys[0]!=='search_watch'||!/^[A-Za-z0-9_-]{1,80}$/.test(wishId)||(expectedWishId&&wishId!==String(expectedWishId)))return null;return{url,wishId,path:`${url.pathname}${url.search}${url.hash}`};}catch{return null;}}
function safeNotificationDestination(item){const raw=String(item.result_url||item.source_url||'');if(!raw)return'';if(item.event_type==='INSIGHT_NEW_MATCH')return parseInsightResultUrl(raw,item.wish_id)?.path||'';try{const url=new URL(raw,location.origin);return url.protocol==='https:'?url.toString():'';}catch{return'';}}
function insightResultLoginUrl(){const parsed=parseInsightResultUrl(location.href);return parsed?`/login.html?next=${encodeURIComponent(parsed.path)}`:'';}
function consumeInsightResultLink(){const parsed=parseInsightResultUrl(location.href);if(!parsed)return false;const record=memberWishRecords.find(item=>item.wish_id===parsed.wishId);if(!record?.query_text)return false;history.replaceState(null,'',`${parsed.url.pathname}${parsed.url.hash}`);elements.query.value=record.query_text;elements.clear.classList.remove('hidden');setSearchMode('direct');focusSearch();elements.form.dispatchEvent(new Event('submit',{cancelable:true,bubbles:true}));return true;}
// Vertical ticker row (2026-08-05 v3/v4.0 instructions): one line per
// notification, unread first, unread/read visually distinguished, small
// thumbnail only. Replaces the previous 3-card-per-page horizontal
// carousel, but keeps every action the old card exposed (product click,
// read, dismiss) - v4.0 explicitly requires not dropping existing features,
// which the first ticker pass incorrectly did by removing the read/dismiss
// buttons entirely. A <div> (not <a>) is the row root so the action buttons
// can be real, independently-clickable <button> children without nesting
// interactive elements inside an <a>; the row itself is keyboard-operable
// via role="link"/tabindex.
function notificationRow(item,ui){const destination=safeNotificationDestination(item);const row=document.createElement('div');row.className=`info-row notification-row${item.read_at?'':' unread'}`;row.tabIndex=0;row.setAttribute('role','link');const open=()=>{if(!item.read_at)updateNotification(item.notification_id,'READ');if(destination){window.open(destination,'_blank','noopener,noreferrer');document.dispatchEvent(new CustomEvent('notification-destination-opened',{detail:{marketplace:item.marketplace||''}}));}};row.addEventListener('click',open);row.addEventListener('keydown',event=>{if(event.target===row&&(event.key==='Enter'||event.key===' ')){event.preventDefault();open();}});const dot=document.createElement('span');dot.className='info-row-label notification-unread-dot';dot.setAttribute('aria-hidden','true');if(item.image_url){const thumb=document.createElement('img');thumb.className='notification-thumb';thumb.src=item.image_url;thumb.alt='';thumb.loading='lazy';thumb.referrerPolicy='no-referrer';row.append(thumb);}else{row.append(dot);}const dateEl=document.createElement('time');dateEl.className='info-row-date';dateEl.textContent=new Date(item.delivered_at||item.created_at).toLocaleDateString();row.append(dateEl);const content=document.createElement('span');content.className='notification-row-content';const title=document.createElement('span');title.className='info-row-title';title.textContent=item.title;content.append(title);if(item.marketplace){const mall=document.createElement('span');mall.className='info-row-mall';mall.textContent=marketplaceLabel(item.marketplace);content.append(mall);}if(item.body){const body=document.createElement('span');body.className='notification-row-body';body.textContent=item.body;content.append(body);}row.append(content);const actions=document.createElement('span');actions.className='notification-row-actions';if(!item.read_at){const read=document.createElement('button');read.type='button';read.className='notification-row-action';read.setAttribute('aria-label',ui.read);read.textContent='✓';read.addEventListener('click',event=>{event.stopPropagation();updateNotification(item.notification_id,'READ');});actions.append(read);}const dismiss=document.createElement('button');dismiss.type='button';dismiss.className='notification-row-action dismiss';dismiss.setAttribute('aria-label',ui.dismiss);dismiss.textContent='×';dismiss.addEventListener('click',event=>{event.stopPropagation();updateNotification(item.notification_id,'DISMISS');});actions.append(dismiss);row.append(actions);return row;}
function renderNotifications(){const ui=notificationUiCopy[elements.language.value]||notificationUiCopy.JA;const title=document.querySelector('#mywatchTitle'),refresh=document.querySelector('#refreshNotifications'),list=document.querySelector('#notificationList');title.textContent=ui.title;refresh.textContent=ui.refresh;if(!memberSession){list.replaceChildren(textElement('p','empty',ui.login));return;}if(!memberNotifications.length){list.replaceChildren(textElement('p','empty',ui.empty));return;}list.classList.add('info-row-list');const sorted=[...memberNotifications].sort((a,b)=>{const unreadDiff=Number(!a.read_at)-Number(!b.read_at);if(unreadDiff)return -unreadDiff;return new Date(b.delivered_at||b.created_at)-new Date(a.delivered_at||a.created_at);});list.replaceChildren(...sorted.map(item=>notificationRow(item,ui)));attachVerticalTicker(list);renderHoshiStatus();}
async function showNewDeviceNotifications(items){if(!('serviceWorker'in navigator)||!('Notification'in window)||Notification.permission!=='granted')return;const shown=new Set(JSON.parse(localStorage.getItem('hoshilu_device_notifications')||'[]'));const registration=await navigator.serviceWorker.ready;for(const item of items.filter((entry)=>!entry.read_at&&!shown.has(entry.notification_id))){registration.active?.postMessage({type:'HOSHILU_NOTIFY',id:item.notification_id,title:item.title,body:item.body,url:safeNotificationDestination(item)||'/#mywatchTitle'});shown.add(item.notification_id);}localStorage.setItem('hoshilu_device_notifications',JSON.stringify([...shown].slice(-100)));}
async function loadNotifications(){if(!memberSession){memberNotifications=[];renderNotifications();return;}try{const response=await fetch('/api/member/notifications',{cache:'no-store'});if(!response.ok)throw new Error('NOTIFICATION_LOAD_FAILED');memberNotifications=((await response.json()).notifications||[]).filter(item=>item.wish_id!=='AI_WATCH_TEST');await showNewDeviceNotifications(memberNotifications);}catch{memberNotifications=[];}renderNotifications();}
// 2026-09-17 大隆さん報告「いまの価格を見る、押しても反応しない」: 下部タブ導入(#291)後は検索欄が「探す」タブの中に隠れているため、
// 先に「探す」タブを開いてからスクロール・フォーカスする。
function focusSearch(){window.HoshiluTabs?.activate('search',{scroll:false});document.querySelector('#hoshiluSearch').scrollIntoView({behavior:'smooth',block:'start'});setTimeout(()=>elements.query.focus({preventScroll:true}),350);}
function submitSearchNow(){window.HoshiluTabs?.activate('search',{scroll:false});if(typeof elements.form.requestSubmit==='function')elements.form.requestSubmit();else elements.form.dispatchEvent(new Event('submit',{cancelable:true}));}
const topbar=document.querySelector('.topbar');const syncTopbarHeight=()=>document.documentElement.style.setProperty('--topbar-height',`${Math.ceil(topbar.getBoundingClientRect().height)}px`);syncTopbarHeight();new ResizeObserver(syncTopbarHeight).observe(topbar);document.querySelector('.brand').addEventListener('click',event=>{event.preventDefault();window.scrollTo({top:0,behavior:'smooth'});});
elements.askAiButton?.addEventListener('click',()=>{requestedSearchMode='identify';if(typeof elements.form.requestSubmit==='function')elements.form.requestSubmit();else elements.form.dispatchEvent(new Event('submit',{cancelable:true}));});
elements.discoveryExample.addEventListener('click',()=>{elements.query.value=elements.discoveryExample.textContent;elements.clear.classList.remove('hidden');focusSearch();});
document.querySelector('#refreshNotifications').addEventListener('click',loadNotifications);
setInterval(()=>{if(document.visibilityState==='visible'&&memberSession)loadNotifications();},300000);
elements.memberLogout.addEventListener('click',async()=>{elements.memberLogout.disabled=true;try{await fetch('/api/member/logout',{method:'POST'});}finally{memberSession=null;renderMemberState();elements.memberLogout.disabled=false;location.href='/';}});
elements.query.addEventListener('input',()=>elements.clear.classList.toggle('hidden',!elements.query.value));
elements.clear.addEventListener('click',()=>{elements.query.value='';searchAttempt=0;searchRoot='';elements.clear.classList.add('hidden');elements.query.focus();});
elements.socialUrlToggle?.addEventListener('click',()=>{const opening=elements.socialUrlField.classList.contains('hidden');elements.socialUrlField.classList.toggle('hidden',!opening);elements.socialUrlToggle.setAttribute('aria-expanded',String(opening));const labels=selectedSearchInputCopy();elements.socialUrlActionLabel.textContent=opening?labels.socialActionClose:labels.socialAction;if(opening)setTimeout(()=>elements.socialUrl.focus(),0);else{elements.socialUrl.value='';elements.status.className='status';elements.status.textContent='';}});
elements.socialUrl?.addEventListener('input',()=>{if(elements.status.classList.contains('error')){elements.status.className='status';elements.status.textContent='';}});
for(const input of [elements.camera,elements.screenshot])input?.addEventListener('click',()=>{input.value='';});
async function handleSearchImageSelection(input,source){
  const file=input?.files?.[0];if(!file)return;
  const qaPhoto = startPhotoTiming(file, source);
  const generation=++searchImageGeneration;const startLabels=selectedSearchInputCopy();
  const previous={payload:preparedSearchImage,source:preparedSearchImageSource,name:elements.screenshotPreviewName?.textContent||''};
  searchImagePreparing=true;searchImagePreparingSource=source;elements.screenshotPreview?.classList.remove('hidden');elements.screenshotPreview?.setAttribute('aria-busy','true');if(!previous.payload&&elements.screenshotPreviewName)elements.screenshotPreviewName.textContent=source==='CAMERA'?startLabels.cameraPhoto:file.name;if(elements.screenshotPreviewStatus)elements.screenshotPreviewStatus.textContent=startLabels.preparing;elements.status.className='status';elements.status.textContent='';
  try{
    const prepared=await prepareSearchImage(file);if(generation!==searchImageGeneration)return;
    const labels=selectedSearchInputCopy();
    preparedSearchImage=prepared.payload;preparedSearchImageSource=source;if(source==='CAMERA'&&elements.screenshot)elements.screenshot.value='';if(source==='SCREENSHOT'&&elements.camera)elements.camera.value='';elements.screenshotPreviewImage.src=prepared.preview;elements.screenshotPreviewName.textContent=source==='CAMERA'?labels.cameraPhoto:prepared.name;elements.screenshotPreviewStatus.textContent=labels.imageReady;if(elements.cameraActionLabel)elements.cameraActionLabel.textContent=source==='CAMERA'?labels.cameraRetake:labels.cameraAction;
    if (qaPhoto) { qaPhoto.prepared = performance.now(); qaPreparedPhotoTimings.set(prepared.payload, qaPhoto); }
  }catch(error){
    if(generation!==searchImageGeneration)return;const labels=selectedSearchInputCopy();preparedSearchImage=previous.payload;preparedSearchImageSource=previous.source;input.value='';if(previous.payload){elements.screenshotPreviewName.textContent=previous.source==='CAMERA'?labels.cameraPhoto:previous.name;elements.screenshotPreviewStatus.textContent=labels.imageReady;}else{elements.screenshotPreviewImage.removeAttribute('src');elements.screenshotPreview.classList.add('hidden');}if(elements.cameraActionLabel)elements.cameraActionLabel.textContent=previous.source==='CAMERA'?labels.cameraRetake:labels.cameraAction;elements.status.className='status error';elements.status.textContent=String(error?.message||labels.imageType);
  }finally{if(generation===searchImageGeneration){searchImagePreparing=false;searchImagePreparingSource='';elements.screenshotPreview?.removeAttribute('aria-busy');}}
}
elements.camera?.addEventListener('change',()=>handleSearchImageSelection(elements.camera,'CAMERA'));
elements.screenshot?.addEventListener('change',()=>handleSearchImageSelection(elements.screenshot,'SCREENSHOT'));
elements.removeScreenshot?.addEventListener('click',()=>{clearPreparedSearchImage();elements.status.className='status';elements.status.textContent='';});
let wishMatchIndex=0;
elements.wishFilter.addEventListener('input',()=>{wishMatchIndex=0;renderWishes();elements.wishList.scrollTop=0;});
elements.wishFilter.addEventListener('keydown',event=>{if(event.key!=='Enter')return;event.preventDefault();const matches=[...elements.wishList.querySelectorAll('.wish-cycle:first-child .wish-item')];if(!matches.length)return;const target=matches[wishMatchIndex%matches.length];wishMatchIndex=(wishMatchIndex+1)%matches.length;matches.forEach(item=>{item.open=false;});target.open=true;elements.wishList.scrollTo({top:Math.max(0,target.offsetTop-matches[0].offsetTop),behavior:'smooth'});});

function issueTurnstileToken(token){lastIssuedTurnstileToken=token;turnstileToken='';return token;}
// 2026-09-18 D1実測(9/16 同一訪問者が5分間に6回、毎回15秒後に TURNSTILE_TOKEN_UNAVAILABLE): ウィジェットは
// 描画されるがトークンが一度も届かない端末がある。押し直しを求める前に、一度だけウィジェットを
// 描き直して短く待つ。それでも届かなければ従来どおり '' を返す(呼び出し元が代替モール表示)。
const TURNSTILE_RERENDER_WAIT_MS=8000;
async function acquireTurnstileToken(callbackTimeoutMs=15000){await ensureTurnstileWidget();if(turnstileToken&&turnstileToken!==lastIssuedTurnstileToken)return issueTurnstileToken(turnstileToken);if(lastIssuedTurnstileToken)await resetTurnstileWidget();let token=await waitForTurnstileCallback(callbackTimeoutMs);if(!token&&!turnstileUnsupported){try{await recoverTurnstileWidget();token=await waitForTurnstileCallback(TURNSTILE_RERENDER_WAIT_MS);}catch(error){console.warn('TURNSTILE_RERENDER_FAILED',String(error?.message||error).slice(0,80));}}return token&&token!==lastIssuedTurnstileToken?issueTurnstileToken(token):'';}
// Token acquisition already gives Cloudflare's visible widget one bounded wait.
// Repeating a client-side unavailable/unsupported outcome in the outer request
// loop cannot change the browser state and only delays the actionable guidance.
// 2026-09-11 #261 切り分け: 検索が「SNS着地の自動実行」か「手で押した」かを固定値で持つ。
// 検索文や識別子は付けない。縮退イベントの次元にだけ使う。
let searchTrigger='manual';
// 2026-09-24: TURNSTILE_TOKENLESS_*（トークン無し検索の上限超え・停止）は押し直しても変わらないので再試行しない。
function retryableOuterTurnstileFailure(code){const value=String(code||'');return /^TURNSTILE_/u.test(value)&&!/^TURNSTILE_TOKENLESS_/u.test(value)&&!['TURNSTILE_TOKEN_UNAVAILABLE','TURNSTILE_UNSUPPORTED'].includes(value);}
// 2026-09-24 大隆さん決定: Threads / Instagram のアプリ内ブラウザでは Turnstile のトークンが出ず、
// 14日で Threads から来た89人のうち検索に成功した人が0人だった（縮退は100% TURNSTILE_TOKEN_UNAVAILABLE）。
// 文字だけの検索は、トークンを短く待って来なければトークン無しで送る。サーバーが上限付きで通す
//（同じ接続元は1時間3回・全体で1日100回。src/tokenless-search.mjs）。写真・投稿URLは従来どおりトークン必須。
const TOKENLESS_FALLBACK_WAIT_MS=3500;
// Turnstile tokens are single-use. All AI chat/search/ranking callers share
// one serialized issuer so reset/render cannot race against another request.
// Tokens arrive through Turnstile's callback; getResponse polling is avoided.
function waitForTurnstileToken(callbackTimeoutMs=15000){const request=turnstileRequestQueue.then(()=>acquireTurnstileToken(callbackTimeoutMs));turnstileRequestQueue=request.catch(()=>{});return request;}
function takeReadyTurnstileToken(){const request=turnstileRequestQueue.then(()=>turnstileToken&&turnstileToken!==lastIssuedTurnstileToken?issueTurnstileToken(turnstileToken):'');turnstileRequestQueue=request.catch(()=>{});return request;}
// 待つのは最大 TOKENLESS_FALLBACK_WAIT_MS だけ。通常の waitForTurnstileToken（15秒＋描き直し）を
// 走らせっぱなしにすると、あとから来たトークンを誰も使わずに捨て、共有の順番待ちも塞ぐので、
// ここは描き直しをしない短い取得にし、時間切れ後に来たトークンは次の人のために残す。
function tokenOrTokenless(budget){
  const waitMs=Math.max(0,Math.min(budget,TOKENLESS_FALLBACK_WAIT_MS));const deadline=Date.now()+waitMs;let abandoned=false;
  const left=()=>Math.max(0,deadline-Date.now());
  const request=turnstileRequestQueue.then(async()=>{
    if(abandoned||!left())return '';
    try{await Promise.race([ensureTurnstileWidget(),new Promise(resolve=>setTimeout(resolve,left()))]);}catch{return '';}
    if(abandoned)return '';
    if(turnstileToken&&turnstileToken!==lastIssuedTurnstileToken)return issueTurnstileToken(turnstileToken);
    if(!left())return '';
    if(lastIssuedTurnstileToken&&turnstileWidget!==null)await Promise.race([resetTurnstileWidget().catch(()=>{}),new Promise(resolve=>setTimeout(resolve,left()))]);
    if(abandoned||!left())return '';
    let token='';try{token=await waitForTurnstileCallback(left());}catch{token='';}
    if(abandoned||!token||token===lastIssuedTurnstileToken)return '';
    return issueTurnstileToken(token);
  });
  turnstileRequestQueue=request.catch(()=>{});
  return Promise.race([request.catch(()=>''),new Promise(resolve=>setTimeout(()=>{abandoned=true;resolve('');},waitMs+100))]);
}
// Exposed for ai-search-ui.mjs (HOSHILU AI Chat), which needs the same
// session_id and Turnstile token as the main search form. Uses a window
// global rather than an ES module import so app.js is never evaluated a
// second time under a different cache-busting query string (which would
// silently double-register the form's submit listener).
window.HoshiluChatAuth={sessionId,requestToken:(callbackTimeoutMs)=>waitForTurnstileToken(callbackTimeoutMs),invalidateToken:()=>recoverTurnstileWidget()};
function renderCuratedDiscoveryMatch(){const existing=elements.cards.querySelector('.curated-discovery-match');const match=swippittDiscoveryMatch(elements.query.value);if(!match){existing?.remove();return;}if(existing)return;const language=elements.language.value||'JA';const question={JA:'これですか？↓',EN:'Is this it? ↓',ZH:'是这个吗？↓',KO:'이 제품인가요? ↓'}[language]||'これですか？↓';const card=document.createElement('article');card.className='product-card curated-discovery-match';const mediaLink=document.createElement('a');mediaLink.className='curated-discovery-media-link';mediaLink.href=match.url;mediaLink.target='_blank';mediaLink.rel='noopener noreferrer';mediaLink.setAttribute('aria-label',`${match.name} 公式サイト`);const image=document.createElement('img');image.className='product-image curated-discovery-media';image.src=match.imageUrl;image.alt='Swippitt HubとSwippitt Link';image.loading='lazy';image.decoding='async';image.referrerPolicy='no-referrer';mediaLink.append(image);card.append(textElement('span','rank','HOSHILU VERIFIED MATCH'),textElement('strong','curated-match-question',question),mediaLink,textElement('h3','',match.name),textElement('p','',match.description));const link=document.createElement('a');link.className='buy-link';link.href=match.url;link.target='_blank';link.rel='noopener noreferrer';link.textContent='Swippitt公式サイトで確認';card.append(link);elements.cards.prepend(card);}
const curatedDiscoveryObserver=new MutationObserver(renderCuratedDiscoveryMatch);curatedDiscoveryObserver.observe(elements.cards,{childList:true});
// Extracted from the form's submit handler so the AI chat flow (ai-search-
// ui.mjs) can run the exact same search - real success/failure included -
// instead of faking a click and polling elements.submit.disabled, which
// could not distinguish "results rendered" from "silently did nothing".
// Exposed on window (see the HoshiluChatAuth precedent above) for the same
// reason: app.js must never be evaluated a second time as an ES module.
function withAiCandidateFallback(result,candidate){const source=result&&typeof result==='object'?result:{};const name=String(candidate?.name||'').trim().slice(0,160);if(!name||(Array.isArray(source.candidates)&&source.candidates.length))return source;const analysis=source.ai_discovery?.analysis||{};const existing=(Array.isArray(analysis.product_candidates)?analysis.product_candidates:[]).filter(item=>item?.name&&String(item.name).trim().toLocaleLowerCase()!==name.toLocaleLowerCase());const candidateLinks=(Array.isArray(candidate?.marketplace_search_links)?candidate.marketplace_search_links:[]).filter(item=>item?.url);const resultLinks=(Array.isArray(source.marketplace_search_links)?source.marketplace_search_links:[]).filter(item=>item?.url);const links=candidateLinks.length?candidateLinks:resultLinks;const score=Math.max(0,Math.min(100,Math.round(Number(candidate?.match_score||0))));const selected={name,brand:String(candidate?.brand||'').trim().slice(0,120),reason:String(candidate?.reason||'').trim().slice(0,300),matched_features:(Array.isArray(candidate?.matched_features)?candidate.matched_features:[]).map(item=>String(item||'').trim().slice(0,100)).filter(Boolean).slice(0,8),match_score:score,search_keywords:(Array.isArray(candidate?.search_keywords)?candidate.search_keywords:[]).map(item=>String(item||'').trim().slice(0,100)).filter(Boolean).slice(0,8),marketplace_search_links:links,image:String(candidate?.image||'').startsWith('https://')?String(candidate.image).slice(0,600):'',reference_urls:(Array.isArray(candidate?.reference_urls)?candidate.reference_urls:[]).filter(item=>String(item?.url||'').startsWith('https://')).map(item=>({title:String(item.title||'').slice(0,120),url:String(item.url).slice(0,1000)})).slice(0,3),selected_by_user:true};return{...source,ai_discovery:{...(source.ai_discovery||{}),triggered:true,analysis:{...analysis,category:analysis.category||String(candidate?.category||'').trim().slice(0,100),product_candidates:[selected,...existing].slice(0,5)}}};}
function aiCandidateRequestPayload(candidate){const name=String(candidate?.name||'').trim();return name?{name,brand:String(candidate?.brand||''),reason:String(candidate?.reason||''),matched_features:Array.isArray(candidate?.matched_features)?candidate.matched_features:[],match_score:Number(candidate?.match_score||0)}:null;}
let knowledgeSearchSequence=0;
let activeKnowledgeFetch=null;
let activeIdentifyExecutionId='';
function endIdentifySearch(executionId,outcome='cancelled'){
  const normalized=String(executionId||'');
  if(!normalized||normalized!==activeIdentifyExecutionId)return;
  activeIdentifyExecutionId='';
  if(outcome==='cancelled'||outcome==='superseded')document.dispatchEvent(new CustomEvent('hoshilu:search-cancelled',{detail:{executionId:normalized}}));
  elements.cards.setAttribute('aria-busy','false');
  if(outcome==='cancelled'||outcome==='handoff')cancelInstantMarketplaceHandoff();
}
function beginIdentifySearch(query){
  if(activeIdentifyExecutionId)endIdentifySearch(activeIdentifyExecutionId,'superseded');
  knowledgeSearchSequence+=1;relatedRecommendationSequence+=1;activeKnowledgeFetch?.abort();
  prepareResultsForNewSearch();
  const executionId=crypto.randomUUID();activeIdentifyExecutionId=executionId;
  elements.cards.setAttribute('aria-busy','true');
  document.dispatchEvent(new CustomEvent('hoshilu:search-execution-started',{detail:{executionId,inputType:'TEXT',watchdog:false}}));
  renderInstantMarketplaceHandoff(query,false,executionId);
  return executionId;
}
async function runKnowledgeSearch(options={}){
  const t=selectedCopy();
  const trigger=searchTrigger;searchTrigger='manual';
  const submittedQuery=String(elements.query.value||'').trim();
  // 2026-09-06 大隆さん指示: 写真・投稿URLは「これですか？」の段階で解析済み。
  // YES のあとは確定した商品名で探す（同じ画像をもう一度Geminiに送らない＝待たせない）。
  const skipSupplementalInput=options.skipSupplementalInput===true;
  const submittedSocialUrl=skipSupplementalInput?'':String(elements.socialUrl?.value||'').trim();
  let submittedImage=skipSupplementalInput?null:preparedSearchImage;
  const submittedImageSource=preparedSearchImageSource;
  const hasSupplementalInput=Boolean(submittedSocialUrl||submittedImage);
  if(searchImagePreparing){elements.status.className='status error';elements.status.textContent=selectedSearchInputCopy().preparing;return{ok:false,error:'SEARCH_IMAGE_PREPARING'};}
  if(submittedSocialUrl&&!supportedSocialUrl(submittedSocialUrl)){elements.socialUrlField.classList.remove('hidden');elements.socialUrlToggle.setAttribute('aria-expanded','true');elements.socialUrl.focus();elements.status.className='status error';elements.status.textContent=selectedSearchInputCopy().urlUnsupported;return{ok:false,error:'SOCIAL_URL_UNSUPPORTED'};}
  const suppliedExecutionId=/^[a-f0-9-]{20,64}$/iu.test(String(options.executionId||''))?String(options.executionId):'';
  if(activeIdentifyExecutionId)endIdentifySearch(activeIdentifyExecutionId,suppliedExecutionId===activeIdentifyExecutionId?'searching':'superseded');
  const executionId=suppliedExecutionId||crypto.randomUUID();
  const runSequence=++knowledgeSearchSequence;
  const searchDeadlineAt=Date.now()+60000;
  activeKnowledgeFetch?.abort();
  prepareResultsForNewSearch();
  const isCurrentRun=()=>runSequence===knowledgeSearchSequence;
  const currentRoot=(submittedQuery.split(' / ')[0].trim()||submittedSocialUrl||`IMAGE:${String(submittedImage?.data||'').slice(0,32)}`).toLocaleLowerCase();
  searchAttempt=currentRoot&&currentRoot===searchRoot?Math.min(2,searchAttempt+1):1;
  searchRoot=currentRoot;
  elements.status.className='status';elements.status.textContent=t.loading;elements.submit.disabled=true;elements.cards.setAttribute('aria-busy','true');
  const sequence=++relatedRecommendationSequence;
  const qaPhoto = startPhotoRequest(submittedImage ? qaPreparedPhotoTimings.get(submittedImage) : null);
  const aiCandidatePayload=aiCandidateRequestPayload(options.aiCandidateFallback);
  const requestedMaxAttempts=Math.max(1,Math.min(2,Number(options.maxAttempts)||2));
  // 画像付きも2回まで。2回目は縮小画像で送り直す(解析側の失敗が入力量に
  // 依存する場合の救済。1回目が即時に落ちた時だけ予算内で間に合う)。
  const maxAttempts=requestedMaxAttempts;
  const tokenCallbackTimeoutMs=Math.max(1000,Math.min(15000,Number(options.tokenCallbackTimeoutMs)||15000));
  let lastRequestId='';
  // Analytics receives only this fixed category. Search text, public URL and
  // image data never leave this search module as telemetry dimensions.
  const inputType=[submittedQuery?'TEXT':'',submittedImage?(submittedImageSource==='CAMERA'?'CAMERA':'SCREENSHOT'):'',submittedSocialUrl?'SOCIAL_URL':''].filter(Boolean).join('_');
  document.dispatchEvent(new CustomEvent(suppliedExecutionId?'hoshilu:search-knowledge-started':'hoshilu:search-execution-started',{detail:{executionId,inputType}}));
  // Give text searches a stable, non-destructive marketplace handoff. It lives
  // outside resultCards so verified results cannot remove a focused link.
  if(isIndependentSearchText(submittedQuery)){
    renderInstantMarketplaceHandoff(submittedQuery,hasSupplementalInput,executionId);
  }else clearInstantMarketplaceHandoff();
  try{
    let response;let payload;
    for(let attempt=0;attempt<maxAttempts;attempt+=1){
      try{
        const remainingBeforeToken=searchDeadlineAt-Date.now();
        if(remainingBeforeToken<2000)throw new Error('SEARCH_DEADLINE_EXCEEDED');
        // Let Cloudflare's configured automatic retry keep the same widget
        // alive for an interactive visitor. A submit waits once, then asks the
        // visitor to complete the visible security check instead of silently
        // destroying it and waiting a second 15-second window.
        const tokenWaitBudget=Math.min(tokenCallbackTimeoutMs,Math.max(1000,remainingBeforeToken-1000));
        const qaTokenStarted = qaPhoto ? performance.now() : undefined;
        let token;
        try {
          token=hasSupplementalInput?await waitForTurnstileToken(tokenWaitBudget):await tokenOrTokenless(tokenWaitBudget);
        } finally {
          if (qaPhoto) recordPhotoTokenWait(qaPhoto, qaTokenStarted, performance.now());
        }
        if(!isCurrentRun())throw new Error('SEARCH_SUPERSEDED');
        if(!token&&hasSupplementalInput)throw new Error('TURNSTILE_TOKEN_UNAVAILABLE');
        const remainingBeforeFetch=searchDeadlineAt-Date.now();
        if(remainingBeforeFetch<1000)throw new Error('SEARCH_DEADLINE_EXCEEDED');
        if(attempt>0&&submittedImage){submittedImage=await shrinkPreparedSearchImage(submittedImage);if(!isCurrentRun())throw new Error('SEARCH_SUPERSEDED');}
        const requestTimeoutMs=hasSupplementalInput?SUPPLEMENTAL_KNOWLEDGE_HTTP_TIMEOUT_MS:KNOWLEDGE_HTTP_TIMEOUT_MS;
        const timed=timedAbortController(Math.min(requestTimeoutMs,remainingBeforeFetch));activeKnowledgeFetch=timed.controller;
        if (qaPhoto) { qaPhoto.lastSend = performance.now(); qaPhoto.firstSend ??= qaPhoto.lastSend; qaPhoto.headers = undefined; qaPhoto.body = undefined; qaPhoto.attempts++; }
        try{response=await fetch('/api/knowledge',{method:'POST',headers:{'content-type':'application/json',...deviceSearchHeaders()},signal:timed.controller.signal,body:JSON.stringify({query:submittedQuery,processing_notice_shown:true,session_id:sessionId,language:elements.language.value,search_attempt:searchAttempt,turnstile_token:token,...(submittedSocialUrl?{social_url:submittedSocialUrl}:{}),...(submittedImage?{image:submittedImage}:{}),...(aiCandidatePayload?{ai_candidate_fallback:aiCandidatePayload}:{}),...(options.identifyOriginalQuery?{identify_original_query:String(options.identifyOriginalQuery).slice(0,200)}:{}),...(window.HoshiluGrowthAttribution||{})})});}
        finally{timed.clear();if(activeKnowledgeFetch===timed.controller)activeKnowledgeFetch=null;}
        if(!isCurrentRun())throw new Error('SEARCH_SUPERSEDED');
        if (qaPhoto) qaPhoto.headers = performance.now();
        lastRequestId=String(response.headers.get('x-request-id')||'');
        let parseFailed=false;
        payload=await response.json().catch(()=>{parseFailed=true;return{};});
        if (qaPhoto) qaPhoto.body = performance.now();
        if(parseFailed&&attempt+1<maxAttempts)continue;
        if(response.ok&&payload.ok)break;
        const code=String(payload.error||`SEARCH_HTTP_${response.status}`);
        const retryableTurnstileFailure=retryableOuterTurnstileFailure(code);
        if(attempt+1<maxAttempts&&(retryableTurnstileFailure||response.status>=500)){
          if(retryableTurnstileFailure)await recoverTurnstileWidget();
          continue;
        }
        const failure=new Error(code);failure.requestId=lastRequestId||String(payload.request_id||'');failure.status=response.status;if(code==='DEVICE_PAUSED')failure.refCode=String(payload.ref_code||'');throw failure;
      }catch(error){
        if(!isCurrentRun())throw new Error('SEARCH_SUPERSEDED');
        if(error?.requestId)throw error;
        const code=String(error?.message||error);
        const retryableTurnstileFailure=retryableOuterTurnstileFailure(code);
        if(attempt+1<maxAttempts&&(retryableTurnstileFailure||code==='Failed to fetch'||error instanceof TypeError||error instanceof SyntaxError||error?.name==='TimeoutError'||error?.name==='AbortError'||Number(error?.status||0)>=500)){
          if(retryableTurnstileFailure)await recoverTurnstileWidget();
          continue;
        }
        error.requestId=lastRequestId;throw error;
      }
    }
    if(!isCurrentRun())throw new Error('SEARCH_SUPERSEDED');
    if(!response?.ok||!payload?.ok)throw new Error(payload?.error||'SEARCH_FAILED');
    const result=withAiCandidateFallback(payload.result,options.aiCandidateFallback);
    const effectiveQuery=String(result?.ai_query_refinement?.effective_query||'').trim();
    if(effectiveQuery&&effectiveQuery!==elements.query.value){elements.query.value=effectiveQuery;elements.query.dispatchEvent(new Event('input',{bubbles:true}));}
    if(hasSupplementalInput){clearPreparedSearchImage();if(elements.socialUrl)elements.socialUrl.value='';elements.socialUrlField?.classList.add('hidden');elements.socialUrlToggle?.setAttribute('aria-expanded','false');if(elements.socialUrlActionLabel)elements.socialUrlActionLabel.textContent=selectedSearchInputCopy().socialAction;}
    rememberMemberSearch(elements.query.value);renderResults(result,lastRequestId,submittedQuery,executionId);finishInstantMarketplaceHandoff(false);revealSearchResults();
    document.dispatchEvent(new CustomEvent('hoshilu:search-completed',{detail:{executionId}}));elements.status.textContent='';
    if (qaPhoto) requestAnimationFrame(() => requestAnimationFrame(() => {
      if (isCurrentRun() && !document.hidden && elements.cards.querySelector('.unified-card, .product-card')) {
        qaPhoto.painted = performance.now(); finishPhotoTiming(qaPhoto, 'CARD_CHECKPOINT', qaPhoto.painted);
      } else finishPhotoTiming(qaPhoto, 'NOT_RENDERED');
    }));
    scheduleRelatedRecommendations(effectiveQuery||submittedQuery,sequence,submittedQuery);
    return{ok:true,result,requestId:lastRequestId};
  }catch(error){
    finishPhotoTiming(qaPhoto, 'NOT_RENDERED');
    const rawError=String(error?.message||error).slice(0,80);lastRequestId=String(error?.requestId||lastRequestId||'');
    if(!isCurrentRun()||rawError==='SEARCH_SUPERSEDED'){
      document.dispatchEvent(new CustomEvent('hoshilu:search-cancelled',{detail:{executionId}}));
      return{ok:false,cancelled:true,error:'SEARCH_SUPERSEDED'};
    }
    // 2026-12-03 大隆さん承認: 同じ端末から異常な検索が続いて止めた時は、理由と受付番号・お問い合わせだけを出す（モールの代わりの導線は出さない）。
    if(rawError==='DEVICE_PAUSED'){showDevicePausedNotice(error?.refCode);document.dispatchEvent(new CustomEvent('hoshilu:search-cancelled',{detail:{executionId}}));return{ok:false,paused:true,error:'DEVICE_PAUSED'};}
    const failureTelemetry=clientSearchFailureTelemetry(error,lastRequestId);
    console.warn('HOSHILU_SEARCH_DEGRADED',{error:failureTelemetry.error_code,requestId:failureTelemetry.request_id});rememberMemberSearch(elements.query.value);
    if(failureTelemetry.error_code==='TURNSTILE_UNSUPPORTED'){elements.status.className='status error';elements.status.textContent={JA:'このブラウザ設定ではセキュリティ確認を表示できません。Safari／Chromeを最新版に更新し、コンテンツブロッカーを一時解除して再読み込みしてください。',EN:'This browser setup cannot display the security check. Update Safari or Chrome, temporarily disable content blockers, and reload.',ZH:'当前浏览器设置无法显示安全验证。请更新 Safari 或 Chrome，暂时停用内容拦截器并重新加载。',KO:'현재 브라우저 설정에서는 보안 확인을 표시할 수 없습니다. Safari 또는 Chrome을 업데이트하고 콘텐츠 차단기를 잠시 끈 뒤 새로고침해 주세요.'}[elements.language.value]||'This browser cannot display the security check. Update it, disable content blockers temporarily, and reload.';return{ok:false,error:failureTelemetry.error_code,requestId:failureTelemetry.request_id};}
    if(failureTelemetry.error_code==='TURNSTILE_TOKEN_UNAVAILABLE'||/^TURNSTILE_TOKENLESS_/u.test(failureTelemetry.error_code)){elements.status.className='status error';elements.status.textContent={JA:'セキュリティ確認を完了して、もう一度「検索する」を押してください。',EN:'Complete the security check, then select Search again.',ZH:'请完成安全验证，然后再次点击“搜索”。',KO:'보안 확인을 완료한 뒤 다시 검색해 주세요.'}[elements.language.value]||'Complete the security check, then search again.';elements.turnstile?.scrollIntoView({behavior:'smooth',block:'center'});
    // 2026-09-08: #147 landing auto-search fires before Turnstile can issue a
    // token, so real traffic concentrates on TURNSTILE_TOKEN_UNAVAILABLE.
    // Unlike every other failure branch below, this one returned with only
    // a status message: no fallback marketplace links, no telemetry
    // (ATTRIBUTED search_started 29 in 7d, search_completed 2, marketplace
    // click 0). Give it the same emergency fallback and telemetry as the
    // other branches so the visitor has something to click and the failure
    // is visible in growth_events as search_degraded.
    const fallback=withAiCandidateFallback(emergencyMarketplaceFallback(elements.query.value),options.aiCandidateFallback);renderResults(fallback,lastRequestId,submittedQuery,executionId);finishInstantMarketplaceHandoff(true);revealSearchResults();// ウィジェットの error-callback が返した番号(例 300030)を固定コードに添えて D1 で原因を切り分ける。
    const turnstileTelemetryCode=lastTurnstileClientError?`TURNSTILE_TOKEN_UNAVAILABLE_E${lastTurnstileClientError}`:failureTelemetry.error_code;
    document.dispatchEvent(new CustomEvent('hoshilu:search-degraded',{detail:{executionId,errorCode:turnstileTelemetryCode,requestId:failureTelemetry.request_id,trigger}}));
    return{ok:false,degraded:true,error:failureTelemetry.error_code,result:fallback,requestId:failureTelemetry.request_id};}
    if(!isIndependentSearchText(submittedQuery)&&hasSupplementalInput){elements.status.className='status error';const supplementalLanguage=elements.language.value||'JA';const supplementalTrace=` (${({JA:'コード',EN:'Code',ZH:'代码',KO:'코드'}[supplementalLanguage]||'Code')}: ${failureTelemetry.error_code||'UNKNOWN'}${failureTelemetry.request_id?` / ${({JA:'追跡ID',EN:'Tracking ID',ZH:'追踪ID',KO:'추적 ID'}[supplementalLanguage]||'Tracking ID')}: ${failureTelemetry.request_id}`:''})`;elements.status.textContent=({JA:'写真・画像・投稿URLから候補を読み取れませんでした。色・形・用途などを一言だけ足して、もう一度お試しください。',EN:'We could not read a product clue from that photo, image, or post. Add a color, shape, or use and try again.',ZH:'无法从照片、图片或帖子中提取商品线索。请补充颜色、形状或用途后重试。',KO:'사진·이미지·게시물에서 상품 단서를 읽지 못했습니다. 색상·모양·용도를 추가해 다시 시도해 주세요.'}[supplementalLanguage]||'Could not analyze this input.')+supplementalTrace;return{ok:false,error:failureTelemetry.error_code,requestId:failureTelemetry.request_id};}
    const fallback=withAiCandidateFallback(emergencyMarketplaceFallback(elements.query.value),options.aiCandidateFallback);
    const language=elements.language.value||'JA';
    const trace=lastRequestId?` (${({JA:'追跡ID',EN:'Tracking ID',ZH:'追踪ID',KO:'추적 ID'}[language]||'Tracking ID')}: ${lastRequestId})`:'';
    fallback.message=({JA:'本検索へ一時的に接続できないため、最大13モールの検索先を表示しています。商品候補がある場合はあわせて表示します。',EN:'The main search is temporarily unavailable, so links to up to 13 marketplaces are shown. Product candidates are included only when available.',ZH:'主搜索暂时不可用，现显示最多13个商城的搜索链接。仅在有商品候选时一并显示。',KO:'본 검색에 일시적으로 연결할 수 없어 최대 13개 쇼핑몰 검색 링크를 표시합니다. 상품 후보가 있을 때만 함께 표시합니다.'}[language]||'The main search is temporarily unavailable. Marketplace links are shown, with product candidates only when available.')+trace;
    renderResults(fallback,lastRequestId,submittedQuery,executionId);finishInstantMarketplaceHandoff(true);revealSearchResults();
    // Main-search/API failures must not suppress the independently resilient
    // related-product carousel. It obtains a fresh Turnstile token and shows
    // only products verified by marketplace APIs.
    scheduleRelatedRecommendations(submittedQuery,sequence,submittedQuery);
    document.dispatchEvent(new CustomEvent('hoshilu:search-degraded',{detail:{executionId,errorCode:failureTelemetry.error_code,requestId:failureTelemetry.request_id,trigger}}));
    elements.status.className='status';elements.status.textContent='';
    return{ok:false,degraded:true,error:failureTelemetry.error_code,result:fallback,requestId:failureTelemetry.request_id};
  }finally{if(isCurrentRun()){elements.submit.disabled=false;elements.cards.setAttribute('aria-busy','false');}}
}

// Advanced (condition) search panel (2026-08-07 request). Originally rendered
// with the results; moved into the search panel under the query box and the
// example chips, collapsed behind a 詳細検索 button, so conditions can be set
// BEFORE the first search instead of only narrowing one afterwards. Because
// it now renders before any search exists, the chips come from
// /api/refinement-chips rather than from a search response - still built by
// the same search-refinement-policy module, so there is one dictionary.
let advancedSearchGroups=null;
async function loadRefinementChips(){
  const language=elements.language.value;
  try{
    const response=await fetch(`/api/refinement-chips?language=${encodeURIComponent(language)}`,{cache:'no-store'});
    if(!response.ok)return null;
    return (await response.json()).groups||null;
  }catch{return null;}
}
async function renderAdvancedSearch(){
  const panel=document.querySelector('#advancedSearchPanel');
  const toggle=document.querySelector('#advancedSearchToggle');
  if(!panel||!toggle)return;
  const actions=actionCopy[elements.language.value]||actionCopy.JA;
  const open=toggle.getAttribute('aria-expanded')==='true';
  // 2026-09-05: ボタンはアイコン+ラベル構成(投稿URLの右に常設)。ラベル部分だけ差し替える。
  (toggle.querySelector('#advancedSearchLabel')||toggle).textContent=open?actions.advancedSearchClose:actions.advancedSearch;
  if(!open){panel.classList.add('hidden');return;}
  if(!advancedSearchGroups)advancedSearchGroups=await loadRefinementChips();
  const card=conditionSearchCard(advancedSearchGroups);
  // No chips (offline / endpoint down) means nothing to choose, so the panel
  // stays closed rather than opening on an empty box.
  if(!card){toggle.setAttribute('aria-expanded','false');(toggle.querySelector('#advancedSearchLabel')||toggle).textContent=actions.advancedSearch;panel.classList.add('hidden');return;}
  panel.replaceChildren(card);
  panel.classList.remove('hidden');
}
document.querySelector('#advancedSearchToggle')?.addEventListener('click',()=>{
  const toggle=document.querySelector('#advancedSearchToggle');
  toggle.setAttribute('aria-expanded',String(toggle.getAttribute('aria-expanded')!=='true'));
  renderAdvancedSearch();
});

// Standalone "色で探す" entry point (2026-08-15 request). The color swatch
// picker already existed inside 詳細検索, but that meant tapping through an
// unrelated accordion label just to reach the one dimension users care about
// most ("ユーザー心理としては色で選ぶことが重要"). This puts a dedicated
// button at the top of the search panel - visible before the query box is
// even touched - that opens ONLY the color row. It reuses the same
// /api/refinement-chips groups (and cache variable) as 詳細検索 so there is
// still one dictionary and one fetch shared between both entry points.
const colorSearchCopy={
  JA:{toggle:'色で探す',toggleClose:'色の選択を閉じる',body:'気になる色をタップすると、今の検索条件に追加されます。',submit:'この色で探す'},
  EN:{toggle:'Search by color',toggleClose:'Close color picker',body:'Tap a color to add it to your current search.',submit:'Search with this color'},
  ZH:{toggle:'按颜色搜索',toggleClose:'关闭颜色选择',body:'点按想要的颜色，即可加入当前搜索条件。',submit:'用这个颜色搜索'},
  KO:{toggle:'색상으로 찾기',toggleClose:'색상 선택 닫기',body:'원하는 색을 탭하면 지금 검색 조건에 추가됩니다.',submit:'이 색으로 찾기'}
};
function colorSearchCard(colorGroup){
  if(!colorGroup?.values?.length)return null;
  const copy=colorSearchCopy[elements.language.value]||colorSearchCopy.JA;
  const card=document.createElement('div');
  card.className='color-search-card';
  card.append(textElement('p','color-search-body',copy.body));
  const list=document.createElement('div');
  list.className='condition-value-list condition-color-list';
  const submit=document.createElement('button');
  submit.type='button';
  submit.className='primary condition-search-submit';
  submit.textContent=copy.submit;
  submit.disabled=true;
  let picked=null;
  colorGroup.values.filter(item=>item?.label).forEach(item=>{
    const chip=document.createElement('button');
    chip.type='button';
    chip.className='condition-chip condition-color-chip';
    chip.setAttribute('aria-pressed','false');
    const swatch=document.createElement('span');
    swatch.className='condition-color-swatch';
    if(item.swatch)swatch.style.backgroundColor=item.swatch;
    swatch.setAttribute('aria-hidden','true');
    chip.append(swatch,textElement('span','condition-color-label',item.label));
    chip.setAttribute('aria-label',item.label);
    chip.addEventListener('click',()=>{
      const active=picked===item.label;
      [...list.children].forEach(node=>{node.classList.remove('selected');node.setAttribute('aria-pressed','false');});
      if(active){picked=null;}
      else{picked=item.label;chip.classList.add('selected');chip.setAttribute('aria-pressed','true');}
      submit.disabled=!picked;
    });
    list.append(chip);
  });
  card.append(list);
  submit.addEventListener('click',()=>{
    if(!picked)return;
    const base=String(elements.query.value||'').trim();
    elements.query.value=[base,picked].filter(Boolean).join(' / ');
    elements.clear?.classList.remove('hidden');
    runKnowledgeSearch();
  });
  card.append(submit);
  return card;
}
async function renderColorSearch(){
  const panel=document.querySelector('#colorSearchPanel');
  const toggle=document.querySelector('#colorSearchToggle');
  const label=document.querySelector('#colorSearchToggleLabel');
  if(!panel||!toggle)return;
  const copy=colorSearchCopy[elements.language.value]||colorSearchCopy.JA;
  const open=toggle.getAttribute('aria-expanded')==='true';
  if(label)label.textContent=open?copy.toggleClose:copy.toggle;
  if(!open){panel.classList.add('hidden');return;}
  if(!advancedSearchGroups)advancedSearchGroups=await loadRefinementChips();
  const colorGroup=(advancedSearchGroups||[]).find(group=>group?.dimension==='color');
  const card=colorSearchCard(colorGroup);
  // No color chips (offline / endpoint down) means nothing to choose, so the
  // panel stays closed rather than opening on an empty box.
  if(!card){toggle.setAttribute('aria-expanded','false');if(label)label.textContent=copy.toggle;panel.classList.add('hidden');return;}
  panel.replaceChildren(card);
  panel.classList.remove('hidden');
}
document.querySelector('#colorSearchToggle')?.addEventListener('click',()=>{
  const toggle=document.querySelector('#colorSearchToggle');
  toggle.setAttribute('aria-expanded',String(toggle.getAttribute('aria-expanded')!=='true'));
  renderColorSearch();
});

// Persistent search bar over the results (2026-08-07 request). Once products
// are on screen the query has to stay reachable, so the user can add a word
// and re-search instead of scrolling back to the original panel.
//
// It deliberately does NOT hold its own state. #query stays the single source
// of truth that runKnowledgeSearch() reads and that the AI related-keyword
// chips and condition chips write into; this bar mirrors #query on every
// render and writes back into it on submit. Keeping one field authoritative
// is what stops the two inputs from drifting apart and searching different
// things.
const stickySearchCopy={
  JA:{placeholder:'ワードを足して絞り込む',submit:'絞り込む',label:'検索ワードを足して絞り込む',marketplaces:'モールで直接探す'},
  EN:{placeholder:'Add a word to narrow this search',submit:'Narrow',label:'Add a word to narrow this search',marketplaces:'Search directly on marketplaces'},
  ZH:{placeholder:'追加关键词以缩小范围',submit:'缩小范围',label:'追加关键词以缩小范围',marketplaces:'直接前往商城搜索'},
  KO:{placeholder:'단어를 추가해 좁히기',submit:'좁히기',label:'단어를 추가해 검색 좁히기',marketplaces:'쇼핑몰에서 직접 찾기'}
};
function syncStickySearch(){
  const form=document.querySelector('#stickySearch');
  const input=document.querySelector('#stickySearchInput');
  const submit=document.querySelector('#stickySearchSubmit');
  if(!form||!input||!submit)return;
  const copy=stickySearchCopy[elements.language.value]||stickySearchCopy.JA;
  input.placeholder=copy.placeholder;
  input.setAttribute('aria-label',copy.label);
  submit.textContent=copy.submit;
  const marketplaceJump=document.querySelector('#stickyMarketplaceJump');
  if(marketplaceJump)marketplaceJump.textContent=copy.marketplaces;
  // Only meaningful once there are results to refine.
  const showing=!elements.results.classList.contains('hidden');
  form.classList.toggle('hidden',!showing);
  // Do not clobber what the user is part-way through typing.
  if(showing&&document.activeElement!==input)input.value=elements.query.value;
}
document.querySelector('#stickySearch')?.addEventListener('submit',event=>{
  event.preventDefault();
  const input=document.querySelector('#stickySearchInput');
  const value=String(input?.value||'').trim();
  if(!value)return;
  elements.query.value=value;
  elements.clear?.classList.remove('hidden');
  runKnowledgeSearch();
});
document.querySelector('#stickyMarketplaceJump')?.addEventListener('click',()=>{
  (document.querySelector('#instantMarketplaceFallback')||document.querySelector('#marketplaceFallback'))?.scrollIntoView({behavior:'smooth',block:'start'});
});
// 2026-09-20 大隆さん指示: 固定バーに「ホシっとく」。押すと結果内のホシっとく欄へ移動して目立たせる。
document.querySelector('#stickyHoshittoku')?.addEventListener('click',()=>{
  const card=document.querySelector('.continuous-search-card');if(!card)return;
  card.scrollIntoView({behavior:'smooth',block:'center'});
  card.classList.add('continuous-search-card-flash');setTimeout(()=>card.classList.remove('continuous-search-card-flash'),1800);
});
// 2026-09-16 大隆さん指示: BUZZ 棚（別モジュール）からも同じ希望価格ウォッチのダイアログを開けるようにする。
window.HoshiluWatch={open(candidate){const {dialog}=createWatchOptions(candidate||{},selectedCopy());document.body.append(dialog);dialog.addEventListener('close',()=>dialog.remove());dialog.showModal();}};
window.HoshiluSearch={run:runKnowledgeSearch,beginIdentify:beginIdentifySearch,endIdentify:endIdentifySearch,revealResults:revealSearchResults};
elements.form.addEventListener('submit',event=>{event.preventDefault();pendingInboundSearch='';const identifyRequested=currentSearchMode()==='identify';requestedSearchMode='direct';const query=String(elements.query.value||'').trim();const supplemental=hasSupplementalSearchInput();if(searchImagePreparing){elements.status.className='status error';elements.status.textContent=selectedSearchInputCopy().preparing;return;}if(!isUsableProductQuery(query)&&!supplemental){elements.query.focus();elements.status.className='status error';elements.status.textContent=selectedSearchInputCopy().missing;return;}if(identifyRequested&&typeof window.HoshiluIdentifySearch?.open==='function'){const executionId=beginIdentifySearch(query);window.HoshiluIdentifySearch.open(query,elements.language.value,{executionId,image:preparedSearchImage,socialUrl:String(elements.socialUrl?.value||'').trim()});return;}runKnowledgeSearch();});
function returnFromRankingToSearch(){
  rankingRequestSequence+=1;rankingCategorySelection=null;rankingConfirmationFlow=null;
  if(elements.rankingDialog.open)elements.rankingDialog.close();
  elements.status.textContent='小ジャンルを特定できませんでした。検索文に種類・用途・対象などを追加してください。';
  elements.form.scrollIntoView({behavior:'smooth',block:'center'});
  setTimeout(()=>elements.query.focus(),300);
}
function renderRankingRefinement(rerun){
  elements.rankingModes.replaceChildren();
  elements.rankingStatus.textContent=`別の小ジャンルを探します。検索文に特徴を追加してください（NO ${rankingConfirmationFlow?.rejectionCount||0}/3）`;
  const instruction=document.createElement('form');instruction.className='ranking-category-instruction';
  const input=document.createElement('input');input.type='search';input.value=elements.query.value;input.placeholder='例：レディーススニーカー';input.setAttribute('aria-label','ランキングの小分類を入力');
  const submit=document.createElement('button');submit.type='submit';submit.textContent='AIにもう一度聞く';
  instruction.append(input,submit);instruction.addEventListener('submit',event=>{event.preventDefault();const value=String(input.value||'').trim();if(!isUsableProductQuery(value)){input.focus();return;}rankingCategorySelection=null;elements.query.value=value;rerun(null,{confirmationOnly:true,preserveRejections:true});});
  elements.rankingResults.replaceChildren(instruction);
  input.focus();
}
function renderRankingCategoryConfirmation(confirmation,rerun,rejectionCount=0){
  rankingConfirmationFlow=createRankingConfirmationFlow(confirmation.options||[],rejectionCount);
  elements.rankingModes.replaceChildren();
  const paint=()=>{
    const proposal=currentRankingCategoryProposal(rankingConfirmationFlow);
    if(!proposal){renderRankingRefinement(rerun);return;}
    elements.rankingStatus.textContent=confirmation.question||'このジャンルですか？';
    const card=document.createElement('section');card.className='ranking-confirmation-card';
    card.append(textElement('p','ranking-confirmation-guide',confirmation.guidance||'該当する場合はYES、違う場合はNOを押してください。'),textElement('strong','ranking-confirmation-label',proposal.label));
    const actions=document.createElement('div');actions.className='ranking-confirmation-actions';
    const yes=document.createElement('button');yes.type='button';yes.className='ranking-confirmation-yes';yes.textContent='YES';
    const no=document.createElement('button');no.type='button';no.className='ranking-confirmation-no';no.textContent='NO';
    yes.addEventListener('click',()=>{yes.disabled=true;no.disabled=true;rankingCategorySelection={id:proposal.value,label:proposal.label,genre_id:proposal.genre_id,source:proposal.source};rerun(rankingCategorySelection,{confirmationOnly:false,preserveRejections:false});});
    no.addEventListener('click',()=>{const outcome=rejectRankingCategoryProposal(rankingConfirmationFlow);rankingConfirmationFlow=outcome.flow;if(outcome.action==='return_to_search'){returnFromRankingToSearch();return;}if(outcome.action==='needs_refinement'){renderRankingRefinement(rerun);return;}paint();});
    actions.append(yes,no);card.append(actions,textElement('small','ranking-rejection-count',`NO ${rankingConfirmationFlow.rejectionCount}/3`));
    elements.rankingResults.replaceChildren(card);
  };
  paint();
}
function renderHoshiluRanking(result,rankingKind){
  const isCheapest=rankingKind==='cheapest';
  const ranking=isCheapest?result.ai_cheapest:{ranking_type:result.ranking_type,methodology:result.methodology,candidates:result.candidates};
  elements.rankingModes.querySelectorAll('.ranking-mode-button').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.mode===rankingKind)));
  elements.rankingStatus.textContent=`${result.category.label}｜${ranking.ranking_type}`;
  const nodes=[textElement('h3',`ranking-result-title${isCheapest?' ranking-ai-cheapest-title':''}`,ranking.ranking_type),textElement('p','ranking-ai-cheapest-methodology',ranking.methodology)];
  const categorySearchQuery=String(result.category?.label||'').split(/[>›»→]/u).map((value)=>value.trim()).filter(Boolean).at(-1)||String(result.category?.label||'').trim();
  const candidates=(ranking.candidates||[]).filter((candidate)=>!isCheapest||
    (candidate.ai_cheapest_price_source==='OBSERVED_ITEM_PRICE'&&Number.isFinite(candidate.ai_cheapest_price_min)&&candidate.ai_cheapest_price_min>0));
  if(candidates.length)nodes.push(...candidates.map((candidate,index)=>rankingCard(candidate,index,ranking.ranking_type,categorySearchQuery,isCheapest?'cheapest':'popularity')));
  else nodes.push(textElement('p','ranking-ai-cheapest-disclaimer','この小ジャンルでは、現在価格を比較できる商品がありません。'));
  if(isCheapest&&ranking.disclaimer)nodes.push(textElement('p','ranking-ai-cheapest-disclaimer',ranking.disclaimer));
  elements.rankingResults.replaceChildren(...nodes);
}
function renderRankingModeChoices(result){
  elements.rankingStatus.textContent=`小ジャンル：${result.category.label}。見たいランキングを選んでください。`;
  elements.rankingResults.replaceChildren();elements.rankingModes.replaceChildren();
  [{mode:'popularity',label:'HOSHILU総合人気ランキング'},{mode:'cheapest',label:'HOSHILU最安値ランキング'}].forEach(item=>{const button=document.createElement('button');button.type='button';button.className='ranking-mode-button';button.dataset.mode=item.mode;button.setAttribute('aria-pressed','false');button.textContent=item.label;button.addEventListener('click',()=>renderHoshiluRanking(result,item.mode));elements.rankingModes.append(button);});
}
async function prepareHoshiluRankings(categorySelection=rankingCategorySelection,{confirmationOnly=categorySelection===null,preserveRejections=false}={}){
  const requestSequence=++rankingRequestSequence;
  const rejectionCount=preserveRejections?(rankingConfirmationFlow?.rejectionCount||0):0;
  if(!preserveRejections)rankingConfirmationFlow=null;
  elements.rankingStatus.textContent='AIが小ジャンルを確認しています…';elements.rankingResults.replaceChildren();elements.rankingModes.replaceChildren();
  try{
    const token=await waitForTurnstileToken();if(!token)throw new Error('TURNSTILE_TOKEN_UNAVAILABLE');
    const response=await fetch('/api/hoshilu-rankings',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({query:elements.query.value,category_selection:categorySelection,confirmation_only:confirmationOnly,processing_notice_shown:true,session_id:sessionId,turnstile_token:token})});
    const payload=await response.json();if(!response.ok||!payload.ok)throw new Error(payload.error||'HOSHILU_RANKING_FAILED');
    if(requestSequence!==rankingRequestSequence||!elements.rankingDialog.open)return;
    const result=payload.result;
    if(result.mode==='category_confirmation'){renderRankingCategoryConfirmation(result.confirmation,prepareHoshiluRankings,rejectionCount);return;}
    if(result.mode==='clarification'){renderRankingCategoryConfirmation({question:'このジャンルですか？',guidance:result.clarification.guidance,options:result.clarification.options},prepareHoshiluRankings,rejectionCount);return;}
    renderRankingModeChoices(result);
  }catch{if(requestSequence===rankingRequestSequence&&elements.rankingDialog.open)elements.rankingStatus.textContent='現在、総合ランキングを取得できません。検索窓の文章を確認して、もう一度お試しください。';}
}
async function openRankingSearch(){
  if(!isUsableProductQuery(elements.query.value)){elements.query.focus();elements.status.textContent='ランキングを見たい商品カテゴリを入力してください。';return;}
  if(elements.rankingDialog.open)return;
  rankingCategorySelection=null;rankingConfirmationFlow=null;elements.rankingDialog.showModal();elements.rankingModes.replaceChildren();elements.rankingResults.replaceChildren();elements.rankingStatus.textContent='';
  prepareHoshiluRankings(null,{confirmationOnly:true,preserveRejections:false});
}
elements.rankingButton?.addEventListener('click',openRankingSearch);
document.querySelector('#rankingDialogClose')?.addEventListener('click',()=>{rankingRequestSequence+=1;rankingConfirmationFlow=null;elements.rankingDialog.close();});
elements.rankingDialog?.addEventListener('cancel',()=>{rankingRequestSequence+=1;rankingConfirmationFlow=null;});
elements.language.addEventListener('change',()=>{setLanguage(elements.language.value);renderMemberState();renderNotifications();advancedSearchGroups=null;renderAdvancedSearch();renderColorSearch();syncStickySearch();});
const installDialog=$('#installDialog');const installInstructions=$('#installInstructions');
function isStandalone(){return window.matchMedia('(display-mode: standalone)').matches||window.navigator.standalone===true;}
function showInstallHelp(){const language=elements.language.value||'JA';installInstructions.replaceChildren(...(installCopy[language]||installCopy.JA).map(value=>textElement('p','',value)));installDialog.showModal();}
window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();installPrompt=event;});
window.addEventListener('appinstalled',()=>{installPrompt=null;elements.install.classList.add('hidden');});
elements.install.addEventListener('click',async()=>{if(isStandalone()){elements.install.classList.add('hidden');return;}if(installPrompt){await installPrompt.prompt();const choice=await installPrompt.userChoice;installPrompt=null;if(choice.outcome==='accepted')elements.install.classList.add('hidden');return;}showInstallHelp();});
$('#installDialogClose').addEventListener('click',()=>installDialog.close());$('#installDialogDone').addEventListener('click',()=>installDialog.close());installDialog.addEventListener('click',event=>{if(event.target===installDialog)installDialog.close();});if(isStandalone())elements.install.classList.add('hidden');
// 2026-10-02 指示書「今ほしい人が買うためのサービス」§7: 使い方・継続検索の説明は補助。初回でも開かない（必要な人だけ開く）。
const panelHeadingDetails=document.querySelector('.panel-heading-details');if(panelHeadingDetails&&!localStorage.getItem('hoshilu_panel_heading_seen')){localStorage.setItem('hoshilu_panel_heading_seen','1');}
// 2026-08-08時点では、ヒーロー直下のMARKETPLACE COVERAGEウィジェットを
// 初回訪問時だけ開いた状態にしていた。しかし2026-08-16の実測データ
// (/admin/promotion)で、訪問68件のうち検索を始めたのはわずか21件
// (離脱69%)と判明し、離脱のほとんどは初回訪問者のはずの初回セッションに
// 集中していると考えられる。このパネルを開いた状態で見せると、検索窓の
// 前に13モール分のリストが挟まり、初回訪問者ほど検索窓まで遠くなって
// しまう。本来一番見せたい相手(初回訪問者)の到達を遅らせていた可能性が
// 高いため、大隆さんの判断で「初回訪問時も閉じたまま」に変更(検索窓を
// 最優先で見せる。モール一覧は見たい人だけタップで開く)。
const heroMarketplaceCoverageDetails=document.querySelector('#heroMarketplaceCoverage');if(heroMarketplaceCoverageDetails)heroMarketplaceCoverageDetails.open=false;
// 2026-09-03: 流入元別の実数(直近30日)で、Threads 29人・X 4人が着地しても
// 検索開始は0件だった。SNS・SEOのリンクは ?q= 付きなのに、着地時は検索欄へ
// 文字が入るだけで、利用者がもう一度ボタンを押さないと検索が始まらなかった。
// 「1回検索して、欲しい購入先へすぐ行ける」を守るため、条件付きで着地時に
// そのまま検索を実行する。ユーザーが自分で入力した内容は書き換えない
// (値が着地時のままの場合だけ実行する)。
// 2026-09-11 実測（D1 growth_events、30日）: SNS着地（?q= 付き）98人 → 自動検索が始まった50人
// → 検索が完了したのは 2人。直近48時間は着地のたびに TURNSTILE_TOKEN_UNAVAILABLE で
// 1件残らず止まっていた。原因は「ウィジェットが描画された」時点で submit していたこと。
// その時点ではトークンがまだ無く、15秒待ってから「セキュリティ確認を完了して、もう一度
// 検索を押してください」というエラーで止まる。SNSから来た人はここで離脱する。
//
// 直し方: トークンが実際に届いてから submit する。短く待っても届かなければエラーにせず、
// 検索語を入れたまま「確認が終わると、そのまま検索します」と案内し、届いた瞬間に自動で
// 検索する（onTurnstileToken → runPendingInboundSearch）。人が押し直す必要をなくす。
// 2026-09-24: 8秒 → 1.5秒。普通のブラウザならトークンは1〜2秒で届く。届かない端末はここで待っても届かない。
const INBOUND_AUTORUN_WAIT_MS=1500;
// 待ち続けてもトークンが来ない着地（アプリ内ブラウザ／プリフェッチ等）を数えるため、
// さらにこの時間待っても始まらなければ固定イベントを1回だけ出す。
const INBOUND_PENDING_REPORT_MS=30000;
let pendingInboundSearch='';
function submitInboundSearch(text){
  if(String(elements.query.value||'').trim()!==text)return false;
  searchTrigger='autorun';
  if(typeof elements.form.requestSubmit==='function')elements.form.requestSubmit();
  else elements.form.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));
  return true;
}
function runPendingInboundSearch(){
  const text=pendingInboundSearch;
  if(!text)return;
  // 手動で検索が始まっていたら二重に走らせない
  if(elements.submit?.disabled||activeKnowledgeFetch||activeIdentifyExecutionId){pendingInboundSearch='';return;}
  pendingInboundSearch='';
  if(submitInboundSearch(text)&&elements.status.classList.contains('inbound-waiting')){elements.status.className='status';elements.status.textContent='';}
}
function inboundSearchWaitingCopy(){
  return{JA:'下のセキュリティ確認が終わると、そのまま検索します。',EN:'Search will start automatically once the security check below completes.',ZH:'完成下方的安全验证后将自动开始搜索。',KO:'아래 보안 확인이 끝나면 바로 검색을 시작합니다.'}[elements.language.value]||'下のセキュリティ確認が終わると、そのまま検索します。';
}
function autoRunInboundSearch(query){
  const text=String(query||'').trim();
  if(!text||!isUsableProductQuery(text))return;
  if(hasSupplementalSearchInput())return;
  (async()=>{
    // 2026-09-24: Threads から来た89人のうち自動検索が始まったのは7人、成功は0人（14日）。
    // それまでは Turnstile の初期化（最大15秒×2回）とトークン（8秒）を待ってから検索していたので、
    // アプリ内ブラウザでは何も起きない画面のまま最大40秒近く待たせていた。
    // いまは待つのは最大 INBOUND_AUTORUN_WAIT_MS だけ。トークンが来なくても、人が見ている画面なら
    // そのまま検索を始める（検索側が短く待ち、来なければトークン無しの上限付きで送る）。
    // 見ている人がいない画面（事前読み込み・リンクプレビューの bot）は、従来どおりトークンを待つ。
    const settle=(ms)=>new Promise((resolve)=>setTimeout(resolve,ms));
    const startedAt=Date.now();
    // 初期化失敗を search-degraded として送らない: このあと検索はトークン無しで続くので、縮退と数えると KPI がずれる。
    if(turnstileInitPromise&&typeof turnstileInitPromise.then==='function'){
      await Promise.race([turnstileInitPromise.catch(()=>{}),settle(INBOUND_AUTORUN_WAIT_MS)]);
    }
    if(!turnstileToken){try{await waitForTurnstileCallback(Math.max(0,INBOUND_AUTORUN_WAIT_MS-(Date.now()-startedAt)));}catch{}}
    if(String(elements.query.value||'').trim()!==text)return;
    const watched=document.visibilityState==='visible'&&navigator.webdriver!==true;
    if(turnstileToken||watched){submitInboundSearch(text);return;}
    // 見ている人がいない。エラーにせず、トークンが届いた時に自動で検索する。
    pendingInboundSearch=text;
    elements.status.className='status inbound-waiting';
    elements.status.textContent=inboundSearchWaitingCopy();
    elements.turnstile?.scrollIntoView({behavior:'smooth',block:'center'});
    setTimeout(()=>{if(pendingInboundSearch!==text)return;
      // 2026-09-11 21:30 判定: 着地は投稿の61〜98秒後に2件ずつ、40秒待ってもトークンが来ない。
      // 人が見ている画面か（visible）、自動化ブラウザか（webdriver）だけを固定値で添える。
      const hidden=document.visibilityState!=='visible'||navigator.webdriver===true;
      document.dispatchEvent(new CustomEvent('hoshilu:search-inbound-pending',{detail:{hidden}}));},INBOUND_PENDING_REPORT_MS);
  })();
}
// 商品詳細や専用BUZZページで「この価格になったら教えて」を選んだ場合だけ、
// 自動検索で同じ商品候補が描画されたあと、既存の価格入力ダイアログを1回開く。
// 独自の保存処理は増やさず、通常のCTAクリックと同じ計測・認証・保存経路を通す。
// 2026-12-03: 検索 1 回ごとに端末（visitor）とセッションを送る。サーバーはハッシュにして数える（生では残さない）。
function deviceSearchHeaders(){try{return{'x-hoshilu-visitor':growthVisitorId(),'x-hoshilu-session':growthSessionId()};}catch{return{};}}
function showDevicePausedNotice(refCode){
  const ref=/^[A-Z0-9]{4}-[A-Z0-9]{4}$/u.test(String(refCode||''))?String(refCode):'';
  const ja=(elements.language?.value||'JA')==='JA';
  elements.status.className='status error device-paused';elements.status.textContent='';
  const text=document.createElement('p');text.textContent=ja?'この端末からの検索を一時停止しています。短い時間に多くの検索があったためです。解除をご希望の方は、お問い合わせから受付番号をお知らせください。':'Searches from this device are paused because many searches were made in a short time. To lift the pause, contact us with your reference number.';
  elements.status.append(text);
  if(ref){const code=document.createElement('p');code.textContent=`${ja?'受付番号':'Reference'}: ${ref}`;elements.status.append(code);}
  const link=document.createElement('a');link.className='primary';link.href=`${'/for-sellers?device_ref='}${encodeURIComponent(ref)}#businessForm`;link.textContent=ja?'お問い合わせ':'Contact us';elements.status.append(link);
  elements.status.scrollIntoView?.({behavior:'smooth',block:'center'});
}
function openInboundPriceWatch(){
  if(new URLSearchParams(location.search).get('watch')!=='1'||!elements.cards)return;
  let opened=false;
  const open=()=>{if(opened)return true;const button=elements.cards.querySelector('.watch-settings-button');if(!button)return false;opened=true;button.click();return true;};
  if(open())return;
  const observer=new MutationObserver(()=>{if(open())observer.disconnect();});
  observer.observe(elements.cards,{childList:true,subtree:true});
  setTimeout(()=>observer.disconnect(),30000);
}
const browserLanguage=(navigator.languages?.[0]||navigator.language||'ja').toLowerCase();const initialLanguage=localStorage.getItem('mygate_language')||(/^en/.test(browserLanguage)?'EN':/^zh/.test(browserLanguage)?'ZH':/^ko/.test(browserLanguage)?'KO':'JA');setSearchMode('direct');setLanguage(initialLanguage);const inboundCampaign=campaignContext(location.search);if(inboundCampaign.query){elements.query.value=inboundCampaign.query;elements.clear.classList.remove('hidden');sessionStorage.setItem('hoshilu_campaign_context',JSON.stringify(inboundCampaign));focusSearch();}syncMemberWishes().then(()=>{if(memberSession&&!inboundCampaign.query&&new URLSearchParams(location.search).get('member')==='logged-in'&&!location.hash){window.HoshiluTabs?.activate('hoshiru',{scroll:false});document.querySelector('#insight')?.scrollIntoView({block:'start'});}if(consumeInsightResultLink())return loadNotifications();const login=insightResultLoginUrl();if(!memberSession&&login){location.replace(login);return;}return loadNotifications();});turnstileInitPromise=initializeTurnstile();turnstileInitPromise.catch(()=>{elements.status.className='status error';elements.status.textContent=window.HoshiluI18n?.t('search.securityPending',elements.language.value)||'公開検索のセキュリティ設定を確認中です。設定完了後に検索できます。';});openInboundPriceWatch();autoRunInboundSearch(inboundCampaign.query);if('serviceWorker'in navigator)navigator.serviceWorker.register('/service-worker.js');
// 2026-10-03 大隆さん指示「間に合わなかったモールも『さらに見る』で」: 本検索の応答に付いた続きトークンで、
// 間に合わなかったレーンだけを取り直す。ボット確認は要らない（トークンが本検索の通過を証明する）。
// 検索文は同じものを送る（サーバーはトークンのハッシュと照合する）。結果は unified-results-ui.mjs が末尾に足す。
document.addEventListener('hoshilu:search-followup',async(event)=>{
  const token=String(event.detail?.token||'');const query=String(shareDiscoveryQuery||elements.query.value||'').trim();
  const done=(detail)=>{try{document.dispatchEvent(new CustomEvent('hoshilu:results-followup',{detail}));}catch{}};
  if(!token||!query)return done({ok:false});
  try{
    const timed=timedAbortController(12000);
    let response;try{response=await fetch('/api/knowledge',{method:'POST',headers:{'content-type':'application/json'},signal:timed.controller.signal,body:JSON.stringify({query,processing_notice_shown:true,session_id:sessionId,language:elements.language.value,followup_token:token,...(window.HoshiluGrowthAttribution||{})})});}finally{timed.clear();}
    const payload=await response.json().catch(()=>({}));
    if(!response.ok||!payload.ok)return done({ok:false});
    const result=payload.result||{};
    done({ok:true,unified_results:result.unified_results||null,candidates:Array.isArray(result.candidates)?result.candidates:[],marketplace_search_status:result.marketplace_search_status||null});
  }catch{done({ok:false});}
});
