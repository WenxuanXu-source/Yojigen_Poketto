import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CORPUS = path.resolve(__dirname, '../../_corpus/annals/changbian');
const OUT_DIR = path.resolve(__dirname, '../public/data/changbian');

const ERAS = [
  ['建隆', 960], ['乾德', 963], ['開寶', 968], ['太平興國', 976], ['雍熙', 984],
  ['端拱', 988], ['淳化', 990], ['至道', 995], ['咸平', 998], ['景德', 1004],
  ['大中祥符', 1008], ['天禧', 1017], ['乾興', 1022], ['天聖', 1023], ['明道', 1032],
  ['景祐', 1034], ['寶元', 1038], ['康定', 1040], ['慶曆', 1041], ['皇祐', 1049],
  ['至和', 1054], ['嘉祐', 1056], ['治平', 1064], ['熙寧', 1068], ['元豐', 1078],
  ['元祐', 1086], ['紹聖', 1094], ['元符', 1098],
];
const ERA_MAP = new Map(ERAS);
const ERA_ALT = ERAS.map(([n]) => n).join('|');
const MONTH = '(?:正|二|三|四|五|六|七|八|九|十|十一|十二)月';
const HEAD_RX = new RegExp(`^(${ERA_ALT})(元|[一二三四五六七八九十]+)年(?:(?:春|夏|秋|冬)?(?:閏)?${MONTH}|[春夏秋冬]|$)`);
const BODY_RX = new RegExp(`^(?:${ERA_ALT})|^(?:春|夏|秋|冬)?(?:閏)?${MONTH}`);

const VAR = { 寳: '寶', 徳: '德', 厯: '曆', 歴: '曆', 歷: '曆', 熈: '熙', 秂: '年', 巻: '卷', 寜: '寧', 寕: '寧', 豊: '豐', 湻: '淳' };
const norm = (s) => s.replace(/[寳徳厯歴歷熈秂寜寕豊湻]/g, (c) => VAR[c] ?? c);

const D = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
function cnNum(raw) {
  const s = raw.replace(/有/g, '').replace(/零|〇/g, '');
  if (!s) return null;
  if (s === '元') return 1;
  if (/^\d+$/.test(s)) return Number(s);
  let total = 0;
  let rest = s;
  const bai = rest.match(/^([一二三四五六七八九]?)百(.*)$/);
  if (bai) { total += (bai[1] ? D[bai[1]] : 1) * 100; rest = bai[2]; }
  const shi = rest.match(/^([一二三四五六七八九]?)十(.*)$/);
  if (shi) { total += (shi[1] ? D[shi[1]] : 1) * 10; rest = shi[2]; }
  if (rest) {
    if (!/^[一二三四五六七八九]$/.test(rest)) return null;
    total += D[rest];
  }
  return total || null;
}
function cnOrdinal(n) {
  const d = '〇一二三四五六七八九';
  if (n === 1) return '元';
  if (n < 10) return d[n];
  if (n < 20) return `十${n % 10 ? d[n % 10] : ''}`;
  return `${d[Math.floor(n / 10)]}十${n % 10 ? d[n % 10] : ''}`;
}
function eraLabel(name, n) {
  return `${name}${cnOrdinal(n)}年`;
}
function eraForYear(y) {
  let found = null;
  for (const [name, start] of ERAS) {
    if (y >= start) found = { name, start };
    else break;
  }
  if (!found) return null;
  return eraLabel(found.name, y - found.start + 1);
}

// 四庫罕用字：解析 Wikisource Module:SKchar 映射
const SKCHAR_LUA = path.join(__dirname, 'cache', 'SKchar.lua');
const SKCHAR = new Map();
if (fs.existsSync(SKCHAR_LUA)) {
  for (const line of fs.readFileSync(SKCHAR_LUA, 'utf8').split('\n')) {
    const m = line.match(/^\['(\d+)'\]\s*=\s*\{(.*)\},?\s*$/);
    if (!m) continue;
    const vals = [...m[2].matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((x) => x[1].replace(/\\"/g, '"').replace(/\\\\/g, '\\'));
    let ch = vals[0];
    if (ch && [...ch].length > 1) {
      const parts = ch.split('--');
      const pick = (s) => [...s.replace(/（[^）]*）|\([^)]*\)/g, '')].find((c) => /\p{Script=Han}/u.test(c));
      const head = [...parts[0].trim()];
      ch = parts.length > 1
        ? (pick(parts.slice(1).join('--')) ?? (head.length === 1 && /\p{Script=Han}/u.test(head[0]) ? head[0] : null))
        : null;
    }
    if (ch && [...ch].length === 1 && /\p{Script=Han}/u.test(ch) && !/[\u2FF0-\u2FFB\u31EF]/.test(ch)) SKCHAR.set(m[1], ch);
  }
}

function stripTemplates(text) {
  let prev;
  let t = text;
  do {
    prev = t;
    t = t.replace(/\{\{([^{}]*)\}\}/g, (_m, inner) => {
      const parts = inner.split('|');
      const name = parts[0].trim();
      if (name === 'YL' || name === 'SK anchor' || name === 'lang' || name === 'ruby') return parts[1] ?? '';
      if (name === 'SKchar') return SKCHAR.get(parts[1]?.trim()) ?? '□';
      if (name === '*' || name === 'SK notes') {
        const note = parts.slice(1).join('|').trim();
        return note ? `（${note}）` : '';
      }
      if (name === '+') return parts.slice(1).join('|');
      return '';
    });
  } while (t !== prev);
  return t;
}

const DROP_LINE = /^(欽定四庫全書|續資治通鑑長編[卷巻].*|宋\s*李燾\s*撰|太祖|太宗|真宗|仁宗|英宗|神宗|哲宗|徽宗|欽宗|史部.*)$/;

function clean(raw) {
  let t = raw;
  t = t.replace(/<!--[\s\S]*?-->/g, '');
  t = t.replace(/<ref[^>]*\/>/gi, '');
  t = t.replace(/<ref[^>]*>[\s\S]*?<\/ref>/gi, '');
  t = t.replace(/<[^>]+>/g, '');
  t = t.replace(/\[\[(Category|分类|分類):[^\]]*\]\]/gi, '');
  t = stripTemplates(t);
  t = t.replace(/\[\[([^\]|]*)\|([^\]]*)\]\]/g, '$2');
  t = t.replace(/\[\[([^\]]*)\]\]/g, '$1');
  t = t.replace(/'''|''/g, '');
  t = t.replace(/[{}]/g, '');
  t = t.replace(/&nbsp;|&#160;/g, ' ');
  t = t.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"');
  return t.split('\n')
    .map((line) => line.replace(/^[\s　]+|[\s　]+$/g, '').replace(/^[*:#;]+\s*/, '').replace(/[ \t]+/g, ' '))
    .filter((line) => line && !/^-{4,}$/.test(line) && !/^=+.*=+$/.test(line) && !/^<.*>$/.test(line) && !DROP_LINE.test(line.replace(/[\s　]/g, '')))
    .join('\n');
}

function bodyOf(raw) {
  const inc = raw.match(/<onlyinclude>([\s\S]*?)<\/onlyinclude>/);
  return inc ? inc[1] : raw;
}

function parseVol(sec) {
  if (!sec) return null;
  const m = sec.match(/[卷巻]\s*第?\s*([零〇一二三四五六七八九十百]+|\d+)/);
  return m ? cnNum(m[1]) : null;
}

const files = fs.readdirSync(CORPUS).filter((f) => f.endsWith('.txt')).sort();
const vols = new Map();
for (const file of files) {
  const raw = fs.readFileSync(path.join(CORPUS, file), 'utf8');
  const head = raw.slice(0, 600);
  const kind = head.includes('SKQS read all header') ? 'toc'
    : head.includes('{{SKQS header') ? 'skqs'
    : head.includes('{{header2') ? 'punct'
    : 'other';
  if (kind !== 'skqs' && kind !== 'punct') continue;
  const secM = head.match(/\|\s*section\s*=\s*([^\n|]+)/);
  const vol = parseVol(secM?.[1]?.trim());
  if (!vol) continue;
  const rec = vols.get(vol) ?? { vol };
  if (rec[kind]) {
    console.log(`duplicate ${kind} for vol ${vol}: ${file}`);
    continue;
  }
  rec[kind] = raw;
  vols.set(vol, rec);
}

function parsePunct(raw) {
  let year = null;
  let era = null;
  for (const line of raw.split('\n').slice(0, 30)) {
    if (!/年[\s　]*號/.test(line)) continue;
    const em = norm(line).match(new RegExp(`(${ERA_ALT})(元|[一二三四五六七八九十]+)年`));
    if (!em) continue;
    const n = cnNum(em[2]);
    const start = ERA_MAP.get(em[1]);
    if (n && start !== undefined) {
      year = start + n - 1;
      era = eraLabel(em[1], n);
    }
    break;
  }
  const main = raw.split(/==\s*校勘記\s*==/)[0];
  const usable = clean(main).split('\n');
  let bodyStart = usable.findIndex((l) => BODY_RX.test(l));
  if (bodyStart < 0) bodyStart = 0;
  const body = usable.slice(bodyStart).filter((l) => !/^(起訖時間|帝\s*號|年\s*號)/.test(l));
  return { year, era, body };
}

function parseSkqs(raw) {
  const lines = clean(bodyOf(raw)).split('\n');
  const items = [];
  let era = null;
  for (const line of lines) {
    const t = norm(line);
    const m = t.match(HEAD_RX);
    if (m) {
      const n = cnNum(m[2]);
      const start = ERA_MAP.get(m[1]);
      if (n && start !== undefined) {
        era = eraLabel(m[1], n);
        const rest = line.replace(/^[^\s　]*?年/, '').trim();
        items.push({ kind: 'head', year: start + n - 1, era });
        if (rest && rest.length > 1) items.push({ kind: 'text', text: rest, era });
        continue;
      }
    }
    if (line.length < 2) continue;
    items.push({ kind: 'text', text: line, era });
  }
  return items;
}

// 逐卷定年：punctuated 本優先；無標題者承前
const volOrder = [...vols.keys()].sort((a, b) => a - b);
const volYear = new Map();
const volItems = new Map();
let curYear = null;
let curEra = null;
for (let v = 1; v <= 520; v++) {
  const rec = vols.get(v);
  if (!rec) continue;
  if (rec.punct) {
    const p = parsePunct(rec.punct);
    if (p.year === null) throw new Error(`punct volume ${v} has no year`);
    volYear.set(v, p.year);
    volItems.set(v, [{ year: p.year, era: p.era ?? eraForYear(p.year), lines: p.body }]);
    curYear = p.year;
    curEra = p.era ?? eraForYear(p.year);
    continue;
  }
  const items = parseSkqs(rec.skqs);
  const segs = [];
  let localYear = curYear;
  let localEra = curEra;
  for (const item of items) {
    if (item.kind === 'head') {
      localYear = item.year;
      localEra = item.era;
      continue;
    }
    if (!localYear) continue;
    if (!segs.length || segs[segs.length - 1].year !== localYear) {
      segs.push({ year: localYear, era: localEra ?? eraForYear(localYear), lines: [] });
    }
    segs[segs.length - 1].lines.push(item.text);
    if (item.era) segs[segs.length - 1].era = item.era;
  }
  if (!segs.length) segs.push({ year: curYear, era: curEra ?? eraForYear(curYear ?? 960), lines: [] });
  volYear.set(v, segs[segs.length - 1].year);
  volItems.set(v, segs);
  curYear = segs[segs.length - 1].year;
  curEra = segs[segs.length - 1].era;
}

// 彙編逐年
const byYear = new Map();
for (const v of volOrder) {
  for (const seg of volItems.get(v)) {
    if (!seg || seg.year === null) continue;
    if (!seg.lines.length) continue;
    const rec = byYear.get(seg.year) ?? { y: seg.year, era: seg.era, segs: [] };
    if (!rec.segs.some((s) => s.v === v)) rec.segs.push({ v, e: seg.era, a: seg.lines });
    byYear.set(seg.year, rec);
  }
}

const missingVols = [];
for (let v = 1; v <= 520; v++) if (!vols.has(v)) missingVols.push(v);
const missingByYear = new Map();
for (const v of missingVols) {
  const prev = [...volYear.entries()].filter(([k]) => k < v).sort((a, b) => a[0] - b[0]).pop();
  const next = [...volYear.entries()].filter(([k]) => k > v).sort((a, b) => a[0] - b[0])[0];
  const ys = new Set();
  if (prev) ys.add(prev[1]);
  if (next) ys.add(next[1]);
  for (const y of ys) {
    if (!missingByYear.has(y)) missingByYear.set(y, []);
    missingByYear.get(y).push(v);
  }
}

const GAPS = [
  { from: 1067, to: 1070, text: '治平四年四月至熙寧三年三月原本並闕' },
  { from: 1093, to: 1097, text: '元祐八年七月至紹聖四年三月原本並闕' },
];
function yearNote(y) {
  const notes = [];
  if (y === 1067) notes.push('此年僅存正月至三月；四月起至熙寧三年三月，原本並闕。');
  if (y === 1070) notes.push('熙寧三年三月以前原本並闕，此年起自四月。');
  if (y === 1093) notes.push('此年僅存正月至六月；七月起至紹聖四年三月，原本並闕。');
  if (y === 1097) notes.push('紹聖四年三月以前原本並闕，此年起自四月。');
  const miss = missingByYear.get(y);
  if (miss?.length) notes.push(`卷${miss.map((v) => v).join('、')}原缺，此年記事有闕。`);
  return notes.join('');
}

const years = [...byYear.keys()].sort((a, b) => a - b);
const emptyYears = [];
for (let y = 960; y <= 1100; y++) if (!byYear.has(y)) emptyYears.push(y);

const problems = [];
for (const rec of byYear.values()) {
  rec.segs.sort((a, b) => a.v - b.v);
  rec.e = rec.segs[0]?.e ?? eraForYear(rec.y);
  for (const seg of rec.segs) {
    for (const line of seg.a) {
      if (/[{}]|\[\[|<ref|SKchar|SK notes|YL\||校勘記/.test(line)) problems.push(`residue y${rec.y} v${seg.v}: ${line.slice(0, 40)}`);
    }
    if (!seg.a.length) problems.push(`empty segment y${rec.y} v${seg.v}`);
  }
  if (rec.y < 960 || rec.y > 1100) problems.push(`out of range year ${rec.y}`);
}
const expectedEmpty = [1068, 1069, 1094, 1095, 1096];
if (JSON.stringify(emptyYears) !== JSON.stringify(expectedEmpty)) problems.push(`unexpected empty years ${emptyYears.join(',')}`);
const totalLines = [...byYear.values()].reduce((a, r) => a + r.segs.reduce((b, s) => b + s.a.length, 0), 0);
if (totalLines < 5000) problems.push(`too few lines ${totalLines}`);

const anchor = (y, needle) => byYear.get(y)?.segs.some((s) => s.a.some((l) => l.includes(needle)));
const anchors = [
  [960, '陳橋'],
  [1004, '澶'],
  [1067, '尊號'],
  [1070, '熙寧三年'],
  [1093, '元祐八年'],
  [1097, '紹聖四年'],
  [1100, '元符三年'],
];
for (const [y, needle] of anchors) {
  if (!anchor(y, needle)) problems.push(`anchor missing ${y} ${needle}`);
}

const meta = {
  note: '《續資治通鑑長編》五百二十卷（宋李燾撰，四庫全書本；卷一、卷二十五及八十八卷取維基文庫加標點轉錄本），記事自建隆元年（960）至元符三年（1100）。現存五百一十四卷，卷一百四十一、一百八十、三百二、三百五十九、三百六十六、三百八十三原缺；卷二百十注「治平四年四月至熙寧三年三月原本並闕」，卷四百八十五注「元祐八年七月至紹聖四年三月原本並闕」。徽宗朝（1101–1127）不在此本。四庫本罕用字依維基文庫 SKchar 表轉為通用字或異體字，少數無對應者作「□」。',
  min: 960,
  max: 1100,
  years,
  empty: emptyYears,
  gaps: GAPS,
  missing: missingVols,
  missingByYear: Object.fromEntries([...missingByYear.entries()].map(([y, vs]) => [y, vs])),
  source: '維基文庫《續資治通鑑長編》（四庫全書本）CC BY-SA 4.0',
  count: { years: years.length, lines: totalLines, vols: volOrder.length, punctVols: volOrder.filter((v) => vols.get(v).punct).length },
};

fs.rmSync(OUT_DIR, { recursive: true, force: true });
fs.mkdirSync(OUT_DIR, { recursive: true });
fs.writeFileSync(path.join(OUT_DIR, 'meta.json'), JSON.stringify(meta));
let bytes = 0;
for (const rec of years.map((y) => byYear.get(y))) {
  const payload = { y: rec.y, e: rec.e, n: yearNote(rec.y), s: rec.segs.map((seg) => ({ v: seg.v, e: seg.e, a: seg.a })) };
  const file = path.join(OUT_DIR, `y${rec.y}.json`);
  const text = JSON.stringify(payload);
  fs.writeFileSync(file, text);
  bytes += text.length;
}

console.log('volumes:', volOrder.length, 'punct:', meta.count.punctVols, 'missing:', missingVols.join(','));
console.log('years:', years.length, 'empty:', emptyYears.join(','), 'lines:', totalLines);
console.log('SKchar mapped:', SKCHAR.size, 'used unique:', new Set((fs.readFileSync(path.join(OUT_DIR, 'y960.json'), 'utf8')).match(/SKchar/g) ?? []).size);
console.log('bytes:', bytes, 'avg/year:', Math.round(bytes / years.length));
console.log('problems:', problems.length);
for (const p of problems.slice(0, 20)) console.error(' -', p);
if (problems.length) process.exit(1);
