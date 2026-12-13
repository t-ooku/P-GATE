import test from 'node:test';
import assert from 'node:assert/strict';
import { APPLIANCE_CATEGORIES, APPLIANCE_RULES, applianceItemEligible, pickVerifiedGenre, recordApplianceRankings } from '../src/appliance-ranking.mjs';
import { MEDIA_GENRES } from '../src/owned-media.mjs';
import { RAKUTEN_RANKING_CATEGORIES } from '../src/marketplace-ranking.mjs';

// 2026-12-13 Cowork 依頼「家電カテゴリを増やす」（大隆さん「家電は注文入ると単価高い。家電も力いれようか」）
function fakeEnv() {
  const cache = new Map();
  const observations = [];
  const db = {
    prepare(sql) {
      return {
        bind(...args) {
          return {
            async first() {
              if (!/FROM marketplace_ranking_cache/u.test(sql)) return null;
              return cache.get(args.join('|')) || null;
            },
            async run() {
              if (/INSERT INTO marketplace_ranking_cache/u.test(sql)) cache.set(args.slice(0, 3).join('|'), { payload_json: args[3], expires_at: args[4] });
              return {};
            },
            sql, args
          };
        }
      };
    },
    async batch(statements) { observations.push(...statements.map((statement) => statement.args)); return []; }
  };
  return { env: { PRODUCT_DB: db, RAKUTEN_APPLICATION_ID: 'app', RAKUTEN_ACCESS_KEY: 'key' }, cache, observations };
}

// 公式階層: 家電 > 生活家電 > 掃除機 > ロボット掃除機 など（ID はテスト用）
const GENRES = {
  '9001': [['101', '家電'], ['110', '生活家電'], ['130', '掃除機'], ['9001', 'ロボット掃除機']],
  '9002': [['101', '家電'], ['140', '家電パーツ・消耗品'], ['9002', '空気清浄機用フィルター']],
  '9003': [['101', '家電'], ['110', '生活家電'], ['9003', '加湿器']],
  '9004': [['101', '家電'], ['120', '季節・空調家電'], ['9004', 'ヒーター・ストーブ']]
};
const KEYWORD_GENRE = { 'ロボット掃除機': '9001', '空気清浄機': '9002', '加湿器': '9003', 'セラミックヒーター': '9004' };

function rakutenFetcher(calls, items) {
  return async (raw) => {
    const url = new URL(raw);
    calls.push(url);
    if (/IchibaGenre/u.test(url.pathname)) {
      const nodes = GENRES[url.searchParams.get('genreId')] || [];
      const toNode = ([genreId, nameJa], level) => ({ genre: { genreId, nameJa, level: level + 1 } });
      return Response.json({ genre: toNode(nodes.at(-1), nodes.length - 1).genre, ancestors: nodes.slice(0, -1).map(toNode) });
    }
    if (/IchibaItem\/Search/u.test(url.pathname)) {
      return Response.json({ Items: [{ genreId: KEYWORD_GENRE[url.searchParams.get('keyword')] || '', itemName: 'x' }] });
    }
    if (/Ranking/u.test(url.pathname)) return Response.json({ Items: items(url.searchParams.get('genreId')) });
    return new Response('not found', { status: 404 });
  };
}

const rankingItem = (code, name, price = 39800) => ({ itemName: name, itemCode: `shop:${code}`, itemUrl: `https://item.rakuten.co.jp/shop/${code}/`, itemPrice: price, mediumImageUrls: [`https://thumbnail.image.rakuten.co.jp/${code}.jpg`] });

test('家電: 公式階層の中で名前が完全一致した階層の ID だけを使う（違う名前・付属品のジャンルは使わない）', () => {
  const nodes = [{ genre_id: '101', name: '家電' }, { genre_id: '110', name: '生活家電' }, { genre_id: '9001', name: 'ロボット掃除機' }];
  assert.deepEqual(pickVerifiedGenre(nodes, ['ロボット掃除機']), { genre_id: '9001', name: 'ロボット掃除機' });
  assert.deepEqual(pickVerifiedGenre(nodes, ['生活家電']), { genre_id: '110', name: '生活家電' }, '祖先の階層でも一致すれば使える');
  assert.equal(pickVerifiedGenre([{ genre_id: '9002', name: '空気清浄機用フィルター' }], ['空気清浄機']), null, '部分一致では使わない');
  assert.equal(pickVerifiedGenre(nodes, ['電気ケトル']), null);
  // 優先順: 先に書いた名前の階層
  assert.equal(pickVerifiedGenre([{ genre_id: '505', name: 'ヘアアイロン' }, { genre_id: '606', name: 'カールアイロン' }], ['カールアイロン', 'ヘアアイロン']).genre_id, '606');
});

test('家電: 交換部品・消耗品は外し、小ジャンルは商品名に商品語がある本体だけ', () => {
  const robot = APPLIANCE_CATEGORIES.find((category) => category.id === 'robot_vacuum');
  const broad = APPLIANCE_CATEGORIES.find((category) => category.id === 'home_appliances');
  const ok = (name, category = robot) => applianceItemEligible({ product_name: name }, category);
  assert.equal(ok('ロボット掃除機 Eufy 水拭き対応 自動ゴミ収集'), true);
  assert.equal(ok('ルンバ 互換 消耗品 フィルター ブラシ セット ロボット掃除機'), false);
  assert.equal(ok('ロボット掃除機用 交換フィルター 3枚'), false);
  assert.equal(ok('コードレス掃除機 スティック'), false, '別の商品はロボット掃除機の棚に入れない');
  assert.equal(ok('空気清浄機 交換用フィルター', broad), false);
  assert.equal(ok('加湿器 大容量 上から給水', broad), true, '広いジャンルは商品語で絞らない');
  assert.equal(applianceItemEligible({ product_name: 'ロボット掃除機 替えブラシ', ranking_category_verified: true }, robot), false, '確認済み印があっても付属品は外す');
});

test('家電: 楽天の公式ランキングを取り、D1 に置いて価格を記録する。1 回 4 ジャンルまで・1 秒以上あける・新しい間は呼ばない', async () => {
  const { env, cache, observations } = fakeEnv();
  const calls = [];
  const waits = [];
  const items = (genreId) => genreId === '9001'
    ? [rankingItem('r1', 'ロボット掃除機 A'), rankingItem('r2', 'ロボット掃除機 B'), rankingItem('r3', 'ロボット掃除機用 交換ブラシ'), rankingItem('r4', 'ロボット掃除機 C'), rankingItem('r5', 'ロボット掃除機 D')]
    : genreId === '9003'
      ? [rankingItem('h1', '加湿器 A', 5980), rankingItem('h2', '加湿器 B', 4980), rankingItem('h3', '加湿器 C', 3980)]
      : [rankingItem('z1', '何か')];
  const fetcher = rakutenFetcher(calls, items);
  const now = Date.parse('2026-12-13T03:00:00Z');
  const first = await recordApplianceRankings(env, fetcher, now, { wait: async (ms) => { waits.push(ms); } });
  assert.equal(first.called, APPLIANCE_RULES.perRun);
  assert.deepEqual(first.stored, ['robot_vacuum', 'humidifier']);
  const robot = JSON.parse(cache.get('RAKUTEN_JP|robot_vacuum|APPLIANCE_REALTIME').payload_json);
  assert.deepEqual(robot.map((item) => item.record_key), ['RAKUTEN:shop:r1', 'RAKUTEN:shop:r2', 'RAKUTEN:shop:r4', 'RAKUTEN:shop:r5'], '付属品を外し、順位はそのまま');
  // 空気清浄機: 公式名が「空気清浄機用フィルター」なので使わない（照合できないジャンルは出さない）
  assert.equal(cache.has('RAKUTEN_JP|air_purifier|APPLIANCE_REALTIME'), false);
  assert.equal(JSON.parse(cache.get('RAKUTEN_JP|appliance_genre_air_purifier|GENRE_VERIFIED').payload_json)[0].genre_id, '');
  // ヒーター: 公式名が names と一致しない → 出さない（ランキング API は呼ばない）
  assert.equal(JSON.parse(cache.get('RAKUTEN_JP|appliance_genre_electric_heater|GENRE_VERIFIED').payload_json)[0].genre_id, '');
  const rankingCalls = calls.filter((url) => /Ranking/u.test(url.pathname));
  assert.deepEqual(rankingCalls.map((url) => url.searchParams.get('genreId')), ['9001', '9003'], 'ランキングは照合した ID だけ');
  assert.ok(calls.every((url) => !/IchibaItem\/Search/u.test(url.pathname) || KEYWORD_GENRE[url.searchParams.get('keyword')]), '検索語は決めた家電の語だけ（利用者の検索は使わない）');
  assert.ok(waits.length === calls.length && waits.every((ms) => ms >= 1000), '楽天 API は 1 秒以上あける');
  assert.ok(observations.length >= 7 && observations.every((args) => args.includes('rakuten_appliance_ranking')));

  // 2 回目: 保存が新しいジャンルと、照合できなかったジャンル（1 日）は呼ばない。残りのジャンルへ進む
  calls.length = 0;
  const second = await recordApplianceRankings(env, fetcher, now + 15 * 60 * 1000, { wait: async () => {} });
  assert.ok(!calls.some((url) => ['9001', '9003'].includes(url.searchParams.get('genreId')) && /Ranking/u.test(url.pathname)));
  assert.ok(second.called <= APPLIANCE_RULES.perRun);
  // 生活家電: ロボット掃除機の検索で見つけた階層の祖先「生活家電」(110) を使う
  calls.length = 0;
  for (let i = 2; i < 5; i += 1) await recordApplianceRankings(env, fetcher, now + i * 15 * 60 * 1000, { wait: async () => {} });
  const broad = JSON.parse(cache.get('RAKUTEN_JP|appliance_genre_home_appliances|GENRE_VERIFIED').payload_json)[0];
  assert.equal(broad.genre_id, '110');

  assert.equal((await recordApplianceRankings({ PRODUCT_DB: env.PRODUCT_DB }, fetcher, now)).skipped, 'NOT_CONFIGURED');
  assert.equal((await recordApplianceRankings({ ...env, APPLIANCE_RANKING_ENABLED: 'false' }, fetcher, now)).skipped, 'DISABLED');
});

test('家電: ジャンルのページ（/media/genre/<slug>）とジャンル用サイトマップの対象に入る。既存のジャンルと id がかぶらない', () => {
  const ids = MEDIA_GENRES.map((genre) => genre.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const category of APPLIANCE_CATEGORIES) {
    assert.ok(ids.includes(category.id));
    assert.ok(!RAKUTEN_RANKING_CATEGORIES.some((entry) => entry.id === category.id));
    assert.ok(category.names.length >= 1 && category.discover);
  }
  assert.ok(MEDIA_GENRES.some((genre) => genre.slug === 'robot-vacuum' && genre.label === 'ロボット掃除機'));
});
