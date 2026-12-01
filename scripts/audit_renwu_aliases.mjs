// 別名審計：掃描語料中高危別名的出現上下文，找出誤配風險
// 用法：ELECTRON_RUN_AS_NODE=1 Qoder.exe scripts/audit_renwu_aliases.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { CURATED, STATES } from './renwu_dict.mjs';

const CACHE = process.env.RENWU_CACHE || path.join(os.tmpdir(), 'renwu_cache');
const VAR_MAP = new Map(Object.entries({
  説: '說', 爲: '為', 强: '強', 晋: '晉', 衞: '衛', 啓: '啟', 羣: '群', 眞: '真', 敎: '教',
  卽: '即', 旣: '既', 衆: '眾', 吴: '吳', 内: '內', 册: '冊', 却: '卻', 彊: '強',
  歎: '嘆', 麤: '粗', 僞: '偽', 敍: '敘', 冑: '胄', 峯: '峰', 牀: '床', 擧: '舉', 隣: '鄰',
  寳: '寶', 劒: '劍', 鷄: '雞', 兎: '兔', 牠: '他', 恆: '恒', 瞶: '聵',
}));
const norm = (s) => { let out = ''; for (const ch of s) out += VAR_MAP.get(ch) || ch; return out; };

// 收集所有別名（含 n、a、state+post、post）
const aliasOwners = new Map();
const owners = (alias, n) => {
  const k = norm(alias);
  if (!aliasOwners.has(k)) aliasOwners.set(k, new Set());
  aliasOwners.get(k).add(n);
};
for (const c of CURATED) {
  for (const al of [c.n, ...(c.a || [])]) owners(al, c.n);
  if (c.post && c.state) owners(c.state + c.post, c.n);
  if (c.post) owners(c.post, c.n);
}

// 讀取語料全文（逐章）
const passages = [];
for (const entry of fs.readdirSync(CACHE)) {
  const dir = path.join(CACHE, entry);
  const mf = path.join(dir, 'manifest.json');
  if (!fs.existsSync(mf)) continue;
  const manifest = JSON.parse(fs.readFileSync(mf, 'utf8'));
  for (const c of manifest.chapters) {
    const raw = fs.readFileSync(path.join(dir, c.file), 'utf8');
    const t = norm(raw.replace(/<ref[^>]*>[\s\S]*?<\/ref>/g, '').replace(/\{\{[^{}]*\}\}/g, ''));
    passages.push({ work: entry, ch: c.file, t });
  }
}
console.log(`passages: ${passages.length}`);

// 目標別名：共享別名 + 子X字號類 + 所有 post（諡爵）
const shared = [];
const courtesy = [];
const posts = [];
const POST_HEAD = new Set('文武成康昭穆共懿孝惠襄頃匡定簡靈景悼敬元哀幽厲宣平桓莊閔僖釐聲隱懷殤煬戴考烈顯安慎靖肅愍衝出捷荒豫繆孝'.split(''));
const DUKE = '王公侯伯男君';
for (const [alias, ns] of aliasOwners) {
  if (ns.size > 1) shared.push(alias);
  if (alias.length >= 2 && alias.length <= 3 && alias[0] === '子') courtesy.push(alias);
  const last = alias[alias.length - 1];
  const head = alias.slice(0, -1);
  if (DUKE.includes(last) && head.length <= 2 && head.length >= 1 && [...head].every((c) => POST_HEAD.has(c))) posts.push(alias);
}
console.log(`shared aliases: ${shared.length}, courtesy(子X): ${courtesy.length}, bare titles: ${posts.length}`);

const report = {};
const targets = new Set([...shared, ...courtesy]);
const PREV_FLAG = (prev, alias) => {
  const flags = [];
  if (prev === '字') flags.push('字');
  if (prev === '子' && alias[0] === '子') flags.push('子子');
  if (prev === '生' && alias[0] === '子') flags.push('生');
  return flags;
};
for (const alias of targets) {
  const hits = [];
  for (const p of passages) {
    let idx = 0;
    while ((idx = p.t.indexOf(alias, idx)) !== -1) {
      const prev = idx > 0 ? p.t[idx - 1] : '';
      const flags = PREV_FLAG(prev, alias);
      hits.push({
        w: p.work, c: p.ch, prev, flags,
        ctx: p.t.slice(Math.max(0, idx - 14), idx + alias.length + 10).replace(/\s+/g, ''),
      });
      idx += alias.length;
    }
  }
  if (!hits.length) continue;
  const flagN = hits.filter((h) => h.flags.length).length;
  report[alias] = {
    owners: [...aliasOwners.get(alias)],
    total: hits.length,
    flagged: flagN,
    samples: hits.filter((h) => h.flags.length).slice(0, 6),
    plain: hits.filter((h) => !h.flags.length).slice(0, 4),
  };
}
const outPath = path.join(CACHE, 'alias_audit.json');
fs.writeFileSync(outPath, JSON.stringify(report, null, 1));

// 控制台摘要：按 flagged 排序
const rows = Object.entries(report)
  .map(([a, r]) => ({ a, owners: r.owners.join('/'), total: r.total, flagged: r.flagged }))
  .sort((x, y) => y.flagged - x.flagged || y.total - x.total);
console.log('\nalias | owners | total | flagged');
for (const r of rows) console.log(`${r.a} | ${r.owners} | ${r.total} | ${r.flagged}`);
console.log(`\nfull report → ${outPath}`);
