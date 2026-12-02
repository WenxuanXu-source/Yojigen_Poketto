// 存疑資料一致性校驗：u/ 與 uncertain.json 互相對應、每行可回落到實際段落且段中含該稱謂、
// p/{id}.json 的 q 欄與 u 檔及候選列表對稱。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(REPO, 'public', 'data', 'renwu');

const VAR_MAP = new Map(
  Object.entries({
    説: '說', 爲: '為', 强: '強', 晋: '晉', 衞: '衛', 啓: '啟', 羣: '群', 眞: '真', 敎: '教',
    卽: '即', 旣: '既', 衆: '眾', 吴: '吳', 内: '內', 册: '冊', 却: '卻', 彊: '強',
    歎: '嘆', 麤: '粗', 僞: '偽', 敍: '敘', 冑: '胄', 峯: '峰', 牀: '床', 擧: '舉', 隣: '鄰',
    寳: '寶', 劒: '劍', 鷄: '雞', 兎: '兔', 牠: '他', 恆: '恒', 瞶: '聵',
  }),
);
const norm = (s) => {
  let out = '';
  for (const ch of s) out += VAR_MAP.get(ch) || ch;
  return out.replaceAll('邾婁', '邾');
};

const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
let fail = 0;
const bad = (msg) => { fail++; if (fail <= 30) console.log('FAIL', msg); };

const index = readJson(path.join(OUT, 'uncertain.json'));
const persons = readJson(path.join(OUT, 'persons.json'));
const meta = readJson(path.join(OUT, 'meta.json'));
const docIndex = new Map(meta.docs.map((d, k) => [d.id, k]));
const shardCache = new Map();
const shard = (w, c) => {
  const key = `${w}/${c}`;
  if (!shardCache.has(key)) {
    let t = null;
    try { t = readJson(path.join(OUT, 't', w, `${c}.json`)); } catch { /* missing */ }
    shardCache.set(key, t);
  }
  return shardCache.get(key);
};
const detailCache = new Map();
const detail = (id) => {
  if (!detailCache.has(id)) detailCache.set(id, readJson(path.join(OUT, 'p', `${id}.json`)));
  return detailCache.get(id);
};

// 1) index ↔ u 檔
let rowTotal = 0;
const rowKey = (r) => `${r[0]}|${r[1]}|${r[2]}|${r[5]}|${r[4]}`;
const uRows = new Map(); // uid → rows
for (const [uid, name, count] of index.u) {
  const e = readJson(path.join(OUT, 'u', `${uid}.json`));
  if (e.n !== name) bad(`u/${uid}.json name ${e.n} ≠ index ${name}`);
  if (e.r.length !== count) bad(`u/${uid}.json rows ${e.r.length} ≠ index count ${count}`);
  rowTotal += e.r.length;
  uRows.set(uid, e.r);
}
if (rowTotal !== index.total) bad(`row total ${rowTotal} ≠ index.total ${index.total}`);

// 2) 每行回落段落、段中含稱謂、候選 id 合法
const byPerson = new Map(); // pid → Set(rowKey)
const KIND = new Set(['succ', 'court', 'gen', 'gated', 'drop']);
for (const [uid, rows] of uRows) {
  for (const r of rows) {
    const [w, c, p, ids, k, alias] = r;
    if (!docIndex.has(w)) bad(`unknown work ${w}`);
    if (!KIND.has(k)) bad(`unknown kind ${k} @${w}/${c}/${p}`);
    const t = shard(w, c);
    if (!t) { bad(`missing shard ${w}/${c} (uid ${uid})`); continue; }
    if (!(p >= 0 && p < t.p.length)) { bad(`passage OOB ${w}/${c}/${p} (uid ${uid})`); continue; }
    if (!norm(t.p[p][0]).includes(norm(alias))) bad(`alias ${alias} absent in ${w}/${c}/${p}`);
    for (const id of ids) {
      if (!persons.p[id]) bad(`bad cand id ${id} (${alias})`);
      const key = `${w}|${c}|${p}|${alias}|${k}`;
      if (!byPerson.has(id)) byPerson.set(id, new Set());
      byPerson.get(id).add(key);
    }
    if (!ids.length) bad(`empty cands ${w}/${c}/${p} ${alias}`);
  }
}

// 3) 人物 q 欄對稱
let qTotal = 0;
for (const [pidStr, keys] of byPerson) {
  const pid = Number(pidStr);
  let d;
  try { d = detail(pid); } catch { bad(`missing p/${pid}.json`); continue; }
  const q = d.q || [];
  qTotal += q.length;
  const qKeys = new Set(q.map(rowKey));
  for (const key of keys) if (!qKeys.has(key)) bad(`p/${pid} q missing ${key}`);
  for (const r of q) {
    const key = rowKey(r);
    if (!keys.has(key)) bad(`p/${pid} q extra ${key}`);
    if (!r[3].includes(pid)) bad(`p/${pid} q row lacks self ${key}`);
  }
}

// 4) 無 q 的人物檔不應有殘留
const pFiles = fs.readdirSync(path.join(OUT, 'p'));
for (const f of pFiles) {
  const pid = Number(f.replace('.json', ''));
  if (!byPerson.has(pid)) {
    const d = detail(pid);
    if (d.q) bad(`p/${pid} has stale q`);
  }
}

console.log(`checked: ${index.u.length} names, ${rowTotal} rows, ${byPerson.size} persons with q (qTotal ${qTotal}), shards ${shardCache.size}`);
console.log(fail ? `FAILURES: ${fail}` : 'ALL OK');
process.exit(fail ? 1 : 0);
