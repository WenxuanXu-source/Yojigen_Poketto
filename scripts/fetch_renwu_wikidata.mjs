// 人物 Wikidata 補充：生卒年、身份（職業）、中文描述、中文維基百科連結
// 用法：ELECTRON_RUN_AS_NODE=1 Qoder.exe scripts/fetch_renwu_wikidata.mjs [--limit=N] [--force] [--persons=名1,名2]
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as OpenCC from 'opencc-js';
import { CURATED } from './renwu_dict.mjs';

const s2t = OpenCC.Converter({ from: 'cn', to: 'tw' });

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_FILE = path.join(ROOT, 'scripts', 'renwu_wikidata.json');
const PROXY = 'http://127.0.0.1:6789';
const UA = 'BnKnSystem-renwu-index/1.0 (personal scholarly tool; https://tools.wenxuanxu.uk)';
const API = 'https://www.wikidata.org/w/api.php';

const args = process.argv.slice(2);
const FORCE = args.includes('--force');
const limitArg = args.find((a) => a.startsWith('--limit='));
const LIMIT = limitArg ? Number(limitArg.slice(8)) : Infinity;
const personsArg = args.find((a) => a.startsWith('--persons='));
const ONLY = personsArg ? new Set(personsArg.slice(10).split(',')) : null;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function curl(url) {
  const res = spawnSync('curl', ['-sS', '--proxy', PROXY, '--max-time', '60', '-A', UA, url], {
    encoding: 'buffer',
    maxBuffer: 64 * 1024 * 1024,
  });
  if (res.status !== 0) throw new Error(`curl exit ${res.status}: ${(res.stderr || '').toString('utf8').slice(0, 200)}`);
  return res.stdout.toString('utf8');
}

async function withRetry(label, fn, attempts = 3) {
  const waits = [2000, 8000, 20000];
  let lastErr;
  for (let i = 0; i < attempts; i++) {
    try {
      return fn();
    } catch (err) {
      lastErr = err;
      console.error(`  ! retry ${i + 1}/${attempts} ${label}: ${String(err.message || err).slice(0, 160)}`);
      await sleep(waits[Math.min(i, waits.length - 1)]);
    }
  }
  throw lastErr;
}

function api(params) {
  const qs = Object.entries({ ...params, format: 'json' })
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
    .join('&');
  return JSON.parse(curl(`${API}?${qs}`));
}

// ── 人物清單與時代範圍 ──
const personsPayload = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/data/renwu/persons.json'), 'utf8'));
const rows = personsPayload.p; // [id,name,aliases,eraLabel,dc,pc,src]

function eraLabelFromRange(era) {
  const mid = (era[0] + era[1]) / 2;
  if (mid < -771) return '上古';
  if (mid < -476) return '春秋';
  if (mid < -222) return '戰國';
  if (mid < -206) return '秦';
  if (mid < 9) return '西漢';
  if (mid <= 220) return '東漢';
  return '先秦兩漢';
}
const eraByKey = new Map();
const eraByName = new Map();
for (const c of CURATED) {
  if (!c.era) continue;
  eraByKey.set(`${c.n}|${eraLabelFromRange(c.era)}`, c.era);
  const list = eraByName.get(c.n) || [];
  list.push(c.era);
  eraByName.set(c.n, list);
}
function eraForRow(name, label) {
  const exact = eraByKey.get(`${name}|${label}`);
  if (exact) return exact;
  const list = eraByName.get(name);
  if (list && list.length === 1) return list[0];
  return null;
}

// ── 載入既有進度 ──
let store = { v: 1, builtAt: '', occLabels: {}, data: {} };
if (fs.existsSync(OUT_FILE)) {
  try {
    store = JSON.parse(fs.readFileSync(OUT_FILE, 'utf8'));
  } catch {
    store = { v: 1, builtAt: '', occLabels: {}, data: {} };
  }
}
store.data ||= {};
store.occLabels ||= {};

// ── 查詢與評分 ──
const MODERN_BAD = /電影|歌曲|演員|足球|籃球|歌手|電視劇|動畫|遊戲|現代|當代|香港|澳門|台灣|日本|韓國|美國|英國|法國|德國|作家張|网络|網絡/;
const ERA_HINTS = {
  上古: /上古|三皇|五帝|夏朝|商朝|西周|周初|傳說|神话|神話|中國古代/,
  春秋: /春秋/,
  戰國: /戰國/,
  秦: /秦朝|秦代|秦國|先秦/,
  西漢: /西漢|前漢|漢朝|漢代/,
  東漢: /東漢|後漢|漢朝|漢代/,
  先秦兩漢: /先秦|漢朝|漢代|中國古代/,
};
const ANCIENT_HINT = /中國|周朝|周代|春秋|戰國|秦|漢|古代|上古|先秦|諸侯|大夫/;

function parseYear(timeStr) {
  const m = /^([+-])(\d{3,})-/.exec(timeStr || '');
  if (!m) return null;
  const y = parseInt(m[2], 10);
  return m[1] === '-' ? -y : y;
}

const REL_PROPS = { f: 'P22', m: 'P25', sp: 'P26', c: 'P40', sib: 'P3373', t: 'P69', st: 'P1066' };

function extract(entity) {
  const claims = entity.claims || {};
  const p31 = (claims.P31 || []).map((c) => c.mainsnak?.datavalue?.value?.id).filter(Boolean);
  if (!p31.includes('Q5')) return null;
  const birth = parseYear(claims.P569?.[0]?.mainsnak?.datavalue?.value?.time);
  const death = parseYear(claims.P570?.[0]?.mainsnak?.datavalue?.value?.time);
  const occ = (claims.P106 || []).map((c) => c.mainsnak?.datavalue?.value?.id).filter(Boolean);
  const rel = {};
  for (const [key, prop] of Object.entries(REL_PROPS)) {
    const ids = [...new Set((claims[prop] || [])
      .map((c) => c.mainsnak?.datavalue?.value?.id)
      .filter((id) => id && id !== entity.id))];
    if (ids.length) rel[key] = ids.slice(0, 20);
  }
  const desc =
    entity.descriptions?.zh?.value ||
    entity.descriptions?.['zh-hant']?.value ||
    entity.descriptions?.['zh-hans']?.value ||
    entity.descriptions?.en?.value ||
    '';
  const label = entity.labels?.zh?.value || entity.labels?.['zh-hant']?.value || entity.labels?.['zh-hans']?.value || entity.labels?.en?.value || '';
  const aliasSet = new Set();
  for (const lang of ['zh', 'zh-hant', 'zh-hans']) {
    for (const a of entity.aliases?.[lang] || []) aliasSet.add(a.value);
  }
  const zhwiki = entity.sitelinks?.zhwiki?.title || null;
  return { birth, death, occ, desc, label, aliasSet, zhwiki, rel };
}

function scoreCandidate(name, label, eraRange, info) {
  const { birth, death, desc, label: l, aliasSet, zhwiki } = info;
  const td = s2t(desc);
  const isBceAnc = ['上古', '春秋', '戰國', '秦', '西漢', '東漢', '先秦兩漢'].includes(label);
  const anchor = death ?? birth;
  if (isBceAnc) {
    if (anchor != null && anchor > 300) return -Infinity; // 秦漢以後的人
  }
  const tl = s2t(l);
  const tAliases = new Set([...aliasSet].map((a) => s2t(a)));
  let score = 0;
  if (l === name || tl === name) score += 3;
  else if (aliasSet.has(name) || tAliases.has(name)) score += 2;
  else if (tl.includes(name) || name.includes(tl)) score += 1;
  else return -Infinity; // 名稱完全無關
  if (zhwiki) score += 1;
  if (eraRange && (birth != null || death != null)) {
    const lo = (birth ?? death) - 12;
    const hi = (death ?? birth) + 12;
    const expLo = eraRange[0] - 40;
    const expHi = eraRange[1] + 40;
    if (lo <= expHi && expLo <= hi) score += 5;
    else score -= 4;
  } else if (eraRange) {
    const hint = ERA_HINTS[label];
    if (hint && hint.test(td)) score += 2;
    else if (ANCIENT_HINT.test(td)) score += 1;
  } else if (anchor == null && ANCIENT_HINT.test(td)) {
    score += 1;
  }
  if (MODERN_BAD.test(td)) score -= 6;
  return score;
}

const entityCache = new Map();
async function fetchEntities(ids) {
  const missing = ids.filter((id) => !entityCache.has(id));
  for (let i = 0; i < missing.length; i += 40) {
    const batch = missing.slice(i, i + 40);
    const res = await withRetry(`entities ${batch[0]}…`, () =>
      api({
        action: 'wbgetentities',
        ids: batch.join('|'),
        props: 'claims|labels|descriptions|sitelinks|aliases',
        languages: 'zh|zh-hant|zh-hans|en',
        languagefallback: 1,
      }),
    );
    await sleep(250);
    for (const [id, ent] of Object.entries(res.entities || {})) {
      entityCache.set(id, ent.missing ? null : ent);
    }
  }
  return ids.map((id) => entityCache.get(id) || null).filter(Boolean);
}

async function resolvePerson(name, label) {
  const search = await withRetry(`search ${name}`, () =>
    api({ action: 'wbsearchentities', search: name, language: 'zh', uselang: 'zh', type: 'item', limit: 8 }),
  );
  await sleep(250);
  const candidates = (search.search || []).map((item) => item.id);
  if (!candidates.length) return null;
  const entities = await fetchEntities(candidates);
  const eraRange = eraForRow(name, label);
  let best = null;
  let bestScore = -Infinity;
  for (const ent of entities) {
    const info = extract(ent);
    if (!info) continue;
    const s = scoreCandidate(name, label, eraRange, info);
    if (s > bestScore) {
      bestScore = s;
      best = { q: ent.id, ...info };
    }
  }
  if (!best || bestScore < 4) return null;
  const zhDesc = /[\u4e00-\u9fff]/.test(best.desc) ? s2t(best.desc) : '';
  return {
    q: best.q,
    b: best.birth,
    d: best.death,
    g: zhDesc.slice(0, 80),
    occ: [...new Set(best.occ)].slice(0, 6),
    w: best.zhwiki,
    rel: best.rel && Object.keys(best.rel).length ? best.rel : undefined,
  };
}

async function resolveOccLabels(qids) {
  const missing = qids.filter((q) => !store.occLabels[q]);
  for (let i = 0; i < missing.length; i += 50) {
    const batch = missing.slice(i, i + 50);
    const res = await withRetry(`occlabels ${batch[0]}…`, () =>
      api({
        action: 'wbgetentities',
        ids: batch.join('|'),
        props: 'labels',
        languages: 'zh|zh-hant|zh-hans',
        languagefallback: 1,
      }),
    );
    await sleep(200);
    for (const [id, ent] of Object.entries(res.entities || {})) {
      const lbl = ent?.labels?.zh?.value || ent?.labels?.['zh-hant']?.value || ent?.labels?.['zh-hans']?.value;
      if (lbl) store.occLabels[id] = lbl;
    }
  }
}

async function resolveRelTargets() {
  store.entLabels ||= {};
  const qids = new Set();
  for (const rec of Object.values(store.data)) {
    if (!rec || !rec.rel) continue;
    for (const list of Object.values(rec.rel)) for (const q of list) qids.add(q);
  }
  const missing = [...qids].filter((q) => !(q in store.entLabels));
  console.log(`relation targets: ${qids.size} total, ${missing.length} to resolve`);
  for (let i = 0; i < missing.length; i += 50) {
    const batch = missing.slice(i, i + 50);
    try {
      const res = await withRetry(`reltargets ${batch[0]}…`, () =>
        api({
          action: 'wbgetentities',
          ids: batch.join('|'),
          props: 'labels|sitelinks',
          languages: 'zh|zh-hant|zh-hans|en',
          languagefallback: 1,
          sitefilter: 'zhwiki',
        }),
      );
      for (const [id, ent] of Object.entries(res.entities || {})) {
        const lbl =
          ent?.labels?.zh?.value || ent?.labels?.['zh-hant']?.value || ent?.labels?.['zh-hans']?.value || ent?.labels?.en?.value || '';
        store.entLabels[id] = { n: lbl ? s2t(lbl) : '', w: ent?.sitelinks?.zhwiki?.title || null };
      }
    } catch (err) {
      console.error(`  x reltargets ${batch[0]}: ${String(err.message || err).slice(0, 160)}`);
    }
    await sleep(200);
  }
}

function save() {
  store.builtAt = new Date().toISOString();
  fs.writeFileSync(OUT_FILE, JSON.stringify(store), 'utf8');
}

// ── 主流程 ──
const queue = rows
  .filter((row) => (ONLY ? ONLY.has(row[1]) : true))
  .filter((row) => FORCE || !(`${row[1]}|${row[3]}` in store.data))
  .slice(0, LIMIT === Infinity ? undefined : LIMIT);

console.log(`persons total: ${rows.length}, to fetch: ${queue.length}, existing: ${Object.keys(store.data).length}`);

let done = 0;
let matched = 0;
for (const row of queue) {
  const [, name, , label] = row;
  const key = `${name}|${label}`;
  try {
    const rec = await resolvePerson(name, label);
    store.data[key] = rec; // null 表示查無可靠匹配，避免重複查詢
    if (rec) matched += 1;
    done += 1;
    if (done % 20 === 0) {
      save();
      console.log(`progress ${done}/${queue.length}  matched ${matched}`);
    }
  } catch (err) {
    console.error(`  x ${name}: ${String(err.message || err).slice(0, 160)}`);
  }
}

// 解析職業標籤與關係對象名稱
const occQids = [...new Set(Object.values(store.data).filter(Boolean).flatMap((r) => r.occ))];
await resolveOccLabels(occQids);
await resolveRelTargets();
save();

const total = Object.keys(store.data).length;
const hits = Object.values(store.data).filter(Boolean).length;
console.log(`summary: ${hits} matched / ${total} persons, occ labels ${Object.keys(store.occLabels).length}`);
