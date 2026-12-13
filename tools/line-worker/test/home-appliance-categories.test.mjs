import test from 'node:test';
import assert from 'node:assert/strict';
import { RAKUTEN_RANKING_CATEGORIES, resolveRankingCategory } from '../src/marketplace-ranking.mjs';
import { recordRakutenApplianceRankings, RAKUTEN_APPLIANCE_SOURCE, shelfItemsMatchCategory } from '../src/buzz-shelf.mjs';
import { MEDIA_GENRES, MEDIA_GENRE_PATHS } from '../src/owned-media.mjs';

// 2026-12-13 大隆さん「家電は注文入ると単価高い。家電も力いれようか」（受信箱 2026-12-13-cowork-home-appliance-categories）
// 楽天の公式ランキングページの子ジャンル一覧で名前と ID を照合した物だけ。
const VERIFIED = {
  living_appliance: ['生活家電', '204200'],
  robot_cleaner: ['ロボット掃除機', '562638'],
  air_purifier: ['空気清浄機', '204519'],
  humidifier: ['加湿器', '204549'],
  ceramic_heater: ['セラミックヒーター・電気ファンヒーター', '212277'],
  hair_dryer_iron: ['ヘアドライヤー・ヘアアイロン', '212540'],
  coffee_maker: ['コーヒーメーカー・エスプレッソマシン', '208452'],
  electric_kettle: ['電気ケトル', '562661']
};

test('家電カテゴリ: 照合済みの公式ジャンル ID・名前で登録し、ジャンルページの道もできる', () => {
  for (const [id, [label, genreId]] of Object.entries(VERIFIED)) {
    const category = RAKUTEN_RANKING_CATEGORIES.find((entry) => entry.id === id);
    assert.ok(category, id);
    assert.equal(category.label, label);
    assert.equal(category.genre_id, genreId);
    assert.ok(MEDIA_GENRES.some((genre) => genre.id === id));
    assert.ok(MEDIA_GENRE_PATHS.includes(`/media/genre/${id.replaceAll('_', '-')}`));
  }
  const ids = RAKUTEN_RANKING_CATEGORIES.map((entry) => entry.genre_id);
  assert.equal(new Set(ids).size, ids.length, '同じジャンル ID を二重に登録しない');
  assert.deepEqual([...RAKUTEN_APPLIANCE_SOURCE.categories].sort(), Object.keys(VERIFIED).sort());
});

test('家電カテゴリ: 検索の語→分類はラベル完全一致だけ（勝手に広げない）', () => {
  assert.equal(resolveRankingCategory('ロボット掃除機').category?.id, 'robot_cleaner');
  assert.equal(resolveRankingCategory('加湿器').category?.id, 'humidifier');
  assert.notEqual(resolveRankingCategory('加湿器 フィルター').category?.id, 'humidifier');
  assert.notEqual(resolveRankingCategory('ロボット').category?.id, 'robot_cleaner');
});

test('家電カテゴリ: 商品名がジャンルと過半一致しない結果（絞り込み漏れ）は保存しない', () => {
  assert.equal(shelfItemsMatchCategory('air_purifier', [{ name: 'シャープ 空気清浄機 プラズマクラスター' }, { name: 'ダイキン 加湿空気清浄機' }]), true);
  assert.equal(shelfItemsMatchCategory('air_purifier', [{ name: 'ワイヤレスイヤホン' }, { name: 'スニーカー' }, { name: '空気清浄機' }]), false);
});

function memoryDb() {
  const cache = new Map();
  const observations = [];
  return {
    cache, observations,
    prepare(sql) {
      return {
        bind(...args) {
          return {
            async first() { return /FROM marketplace_ranking_cache/u.test(sql) ? cache.get(args.join('|')) || null : null; },
            async run() { if (/INSERT INTO marketplace_ranking_cache/u.test(sql)) cache.set(args.slice(0, 3).join('|'), { payload_json: args[3], expires_at: args[4] }); return {}; },
            sql, args
          };
        }
      };
    },
    async batch(statements) { observations.push(...statements.map((statement) => statement.args)); return []; }
  };
}

test('家電の公式ランキング: 6 時間に 1 回・1 秒以上あけて取り、ランキングの保存と価格の記録に残す', async () => {
  const db = memoryDb();
  const env = { PRODUCT_DB: db, RAKUTEN_APPLICATION_ID: 'app', RAKUTEN_ACCESS_KEY: 'key' };
  const names = { '562638': 'ロボット掃除機 ルンバ', '204519': '空気清浄機', '204549': '加湿器 スチーム式', '212277': 'セラミックヒーター',
    '212540': 'ヘアドライヤー 大風量', '208452': 'コーヒーメーカー 全自動', '562661': '電気ケトル 1.0L', '204200': 'コードレス掃除機' };
  const calls = [];
  const waits = [];
  const fetcher = async (url) => {
    const parsed = new URL(url);
    calls.push(parsed);
    const genreId = parsed.searchParams.get('genreId');
    return Response.json({ Items: [{ Item: { rank: 1, itemName: names[genreId] || 'その他', itemCode: `shop:${genreId}`, itemUrl: `https://item.rakuten.co.jp/shop/${genreId}/`, itemPrice: 19800, mediumImageUrls: [{ imageUrl: 'https://thumbnail.image.rakuten.co.jp/a.jpg' }] } }] });
  };
  const now = Date.parse('2026-12-13T03:00:00Z');
  const first = await recordRakutenApplianceRankings(env, fetcher, now, { wait: async (ms) => { waits.push(ms); } });
  assert.equal(first.called, RAKUTEN_APPLIANCE_SOURCE.categories.length);
  assert.equal(first.stored, RAKUTEN_APPLIANCE_SOURCE.categories.length);
  assert.deepEqual(calls.map((url) => url.searchParams.get('genreId')).sort(), Object.values(VERIFIED).map(([, id]) => id).sort());
  assert.ok(calls.every((url) => !url.searchParams.get('keyword')), '固定のジャンルだけ（検索語は使わない）');
  assert.ok(waits.length === calls.length && waits.every((ms) => ms >= 1000), '楽天 API は 1 秒以上あける');
  assert.ok(db.cache.has('RAKUTEN_JP|robot_cleaner|APPLIANCE_RANKING'));
  assert.ok(db.observations.length >= 1 && db.observations.every((args) => args.includes('rakuten_appliance_ranking')));
  const second = await recordRakutenApplianceRankings(env, fetcher, now + 60 * 1000, { wait: async () => {} });
  assert.equal(second.called, 0, '保存が新しい間は API を呼ばない');
  assert.equal((await recordRakutenApplianceRankings({ PRODUCT_DB: db }, fetcher, now, { wait: async () => {} })).skipped, 'NOT_CONFIGURED');
});
