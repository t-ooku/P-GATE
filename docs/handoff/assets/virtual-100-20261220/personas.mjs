// 仮想100人の作り方（seed 20261220）。実データが無いので割合は仮置き。
let s = 20261220; const rnd = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
const pick = (table) => { const r = rnd() * 100; let a = 0; for (const [v, w] of table) { a += w; if (r < a) return v; } return table.at(-1)[0]; };
const T = {
  gender: [['女性', 68], ['男性', 30], ['答えない', 2]],
  age: [['10代', 6], ['20代', 26], ['30代', 30], ['40代', 23], ['50代以上', 15]],
  life: [['一人暮らし', 30], ['夫婦・カップル', 22], ['子育て中', 30], ['実家暮らし', 10], ['親の介護あり', 8]],
  relation: [['フォローしていない（おすすめで流れてきた）', 85], ['フォロー中', 15]],
  need: [['加湿器を今まさに探している', 10], ['冬の乾燥が気になっていて、いつか買うかも', 25], ['もう持っている', 35], ['興味なし', 30]],
  mall: [['楽天派', 38], ['Amazon派', 32], ['Yahoo!/PayPay派', 10], ['店頭・家電量販店派', 15], ['メルカリ・中古派', 5]],
  it: [['スマホは得意', 45], ['ふつう', 40], ['苦手（リンクやアプリ移動が面倒）', 15]],
  money: [['余裕あり', 20], ['ふつう', 50], ['節約中', 30]],
  attitude: [['広告・PRはほぼスルー', 55], ['中身によっては見る', 35], ['新しいもの・お得情報は試したい', 10]],
  scroll: [['寝る前にだらだら', 35], ['通勤・休憩のすきま', 35], ['家事・育児の合間', 20], ['目的があって検索中', 10]]
};
const out = [];
for (let i = 1; i <= 100; i++) { const p = { id: i }; for (const k in T) p[k] = pick(T[k]); out.push(p); }
import { writeFileSync } from 'node:fs';
writeFileSync('personas.json', JSON.stringify({ seed: 20261220, tables: T, people: out }, null, 1));
for (let g = 0; g < 4; g++) writeFileSync(`group${g + 1}.json`, JSON.stringify(out.slice(g * 25, g * 25 + 25), null, 1));
const count = (k) => Object.entries(out.reduce((m, p) => (m[p[k]] = (m[p[k]] || 0) + 1, m), {})).map(([a, b]) => `${a} ${b}`).join(' / ');
for (const k in T) console.log(k, ':', count(k));
