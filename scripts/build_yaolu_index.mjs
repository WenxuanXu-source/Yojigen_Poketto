import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CORPUS = path.resolve(__dirname, '../../_corpus/annals/yaolu');
const OUT_DIR = path.resolve(__dirname, '../public/data/yaolu');

const ERAS = [['建炎', 1127], ['紹興', 1131]];
const ERA_MAP = new Map(ERAS);
const ERA_ALT = ERAS.map(([n]) => n).join('|');
const MONTH = '(?:十有二月|正|二|三|四|五|六|七|八|九|十|十一|十二)月';
const HEAD_RX = new RegExp(`^(${ERA_ALT})(元|[一二三四五六七八九十百有]+)年(?:（[^）]*）)?[，,]?((?:春|夏|秋|冬)?(?:閏)?${MONTH}|[春夏秋冬])?`);

const VAR = { 巻: '卷', 録: '錄', 髙: '高', 夀: '壽', 㑹: '會', 寳: '寶', 徳: '德', 寜: '寧', 寕: '寧' };
const norm = (s) => s.replace(/[巻録髙夀㑹寳徳寜寕]/g, (c) => VAR[c] ?? c);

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
function eraForYear(y) {
  if (y >= 1131) return `紹興${cnOrdinal(y - 1131 + 1)}年`;
  return `建炎${cnOrdinal(y - 1127 + 1)}年`;
}
const STEMS = '甲乙丙丁戊己庚辛壬癸';
const BRANCHES = '子丑寅卯辰巳午未申酉戌亥';
function ganzhi(y) {
  const n = ((y - 4) % 60 + 60) % 60;
  return STEMS[n % 10] + BRANCHES[n % 12];
}
const SEX_RX = /[歲嵗歳]次\s*([甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥])/;

const SKCHAR = loadLuaMap(path.join(__dirname, 'cache', 'SKchar.lua'), false);
const SKCHAR2 = loadLuaMap(path.join(__dirname, 'cache', 'SKchar2.lua'), true);

function isHan(c) {
  return /\p{Script=Han}/u.test(c) && !/[\u2FF0-\u2FFB\u31EF]/.test(c);
}

function loadLuaMap(file, second) {
  const map = new Map();
  if (!fs.existsSync(file)) return map;
  const pick = (s) => (s ? [...s.replace(/（[^）]*）|\([^)]*\)/g, '')].find(isHan) : null);
  const pickVariant = (s) => {
    if (!s) return null;
    if (s.includes('--')) {
      const tail = s.split('--').slice(1).join('--');
      return pick(tail) ?? null;
    }
    const chars = [...s.replace(/（[^）]*）|\([^)]*\)/g, '')].filter(isHan);
    return chars.length === 1 ? chars[0] : null;
  };
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    const m = line.match(/^\['(\d+)'\]\s*=\s*\{(.*)\},?\s*$/);
    if (!m) continue;
    const inner = m[2];
    const vals = [...inner.matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((x) => x[1].replace(/\\"/g, '"').replace(/\\\\/g, '\\'));
    let ch = null;
    if (second) {
      const nilFirst = /^\s*nil\s*,/.test(inner);
      ch = nilFirst ? pickVariant(vals[0]) : pick(vals[0]);
    } else {
      ch = vals[0];
      if (ch && [...ch].length > 1) {
        const parts = ch.split('--');
        const head = [...parts[0].trim()];
        ch = parts.length > 1
          ? (pick(parts.slice(1).join('--')) ?? (head.length === 1 && isHan(head[0]) ? head[0] : null))
          : null;
      }
    }
    if (ch && [...ch].length === 1 && isHan(ch)) map.set(m[1], ch);
  }
  return map;
}

const IDS = { '⿱山成': '𡷫', '⿱⺮差': '𥰭' };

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
      if (name === 'SKchar2') return SKCHAR2.get(parts[1]?.trim()) ?? '□';
      if (name === '?') return IDS[parts[1]?.trim()] ?? '□';
      if (name === '*' || name === 'SK notes' || name === '-') {
        const note = parts.slice(1).join('|').trim();
        return note ? `（${note}）` : '';
      }
      if (name === 'color') return parts.slice(2).join('|');
      if (name === '仿宋' || name === '楷體' || name === '楷体') return parts.slice(1).join('|');
      if (name === '另') return parts[1] ?? '';
      if (name === '+' || name === '++') return parts.slice(1).join('|');
      return '';
    });
  } while (t !== prev);
  return t;
}

const DROP_LINE = /^(欽定四庫全書.*|建炎以[來来]繫年要[錄録][卷巻].*|宋\s*李心傳\s*撰|.*金人地名考證.*)$/;

function clean(raw) {
  let t = raw;
  t = t.replace(/<!--[\s\S]*?-->/g, '');
  t = t.replace(/__[A-Z]+__/g, '');
  t = t.replace(/<ref[^>]*\/>/gi, '');
  t = t.replace(/<ref[^>]*>[\s\S]*?<\/ref>/gi, '');
  t = t.replace(/^={3,}\s*([^=\n]+?)\s*={3,}$/gm, '$1');
  t = t.replace(/<[^>]+>/g, '');
  t = t.replace(/\[\[(Category|分类|分類):[^\]]*\]\]/gi, '');
  t = t.replace(/-{([^{}]*)}-/g, '$1');
  t = t.replace(/([「『])}-/g, '$1');
  t = t.replace(/-{|\}-/g, '');
  t = t.replace(/(?<!\{)\{(?!\{)/g, '').replace(/(?<!\})\}(?!\})/g, '');
  t = t.split('\n').map((line) => {
    if (!/\{\{[^{}|\n]*\|/.test(line)) return line;
    const open = (line.match(/\{\{/g) ?? []).length;
    const close = (line.match(/\}\}/g) ?? []).length;
    return open > close ? line + '}}'.repeat(open - close) : line;
  }).join('\n');
  t = stripTemplates(t);
  t = t.replace(/\[\[([^\]|]*)\|([^\]]*)\]\]/g, '$2');
  t = t.replace(/\[\[([^\]]*)\]\]/g, '$1');
  t = t.replace(/'''|''/g, '');
  t = t.replace(/[{}]/g, '');
  t = t.replace(/[\u2F00-\u2FDF]/g, (c) => c.normalize('NFKC'));
  t = t.replace(/[\u2FF0-\u2FFB\u31EF]/g, '□');
  t = t.replace(/&nbsp;|&#160;/g, ' ');
  t = t.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"');
  t = t.replace(/https?:\/\/\S+/g, '');
  return t.split('\n')
    .map((line) => line.replace(/^[\s　]+|[\s　]+$/g, '').replace(/^[*:#;]+\s*/, '').replace(/[ \t]+/g, ' '))
    .map((line) => line.replace(/^炎(?=(?:元|[一二三四五六七八九十百有]+)年)/, '建炎'))
    .filter((line) => line && !/^-{4,}$/.test(line) && !DROP_LINE.test(line.replace(/[\s　]/g, '')))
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

function labelFromLine(line) {
  const fixed = norm(line)
    .replace(/^炎(?=(?:元|[一二三四五六七八九十百有]+)年)/, '建炎')
    .replace(/^興(?=(?:元|[一二三四五六七八九十百有]+)年)/, '紹興');
  const m = fixed.match(HEAD_RX);
  if (!m) return null;
  const n = cnNum(m[2]);
  const start = ERA_MAP.get(m[1]);
  if (!n || start === undefined) return null;
  const month = (m[3] ?? '').replace(/十有二月/g, '十二月');
  return { year: start + n - 1, label: `${m[1]}${cnOrdinal(n)}年${month}` };
}

const files = fs.readdirSync(CORPUS).filter((f) => f.endsWith('.txt')).sort();
const vols = new Map();
for (const file of files) {
  const raw = fs.readFileSync(path.join(CORPUS, file), 'utf8');
  const head = raw.slice(0, 700);
  const kind = /SKQS read all header/.test(head) ? 'toc'
    : /{{SKQS header/i.test(head) ? 'skqs'
    : /{{header2/i.test(head) ? 'punct'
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
  const main = raw.split(/==\s*校勘記\s*==/)[0];
  const lines = clean(main).split('\n').filter((l) => l.length > 1);
  const head = lines.map((l) => labelFromLine(l)).find(Boolean);
  if (!head) return null;
  if (lines.join('').length < 1000) return null;
  return { year: head.year, era: head.label, lines };
}

function parseSkqs(raw) {
  const main = raw.split('金人地名考證')[0];
  const lines = clean(bodyOf(main)).split('\n');
  const items = [];
  let era = null;
  for (const line of lines) {
    const head = labelFromLine(line);
    if (head) {
      era = head.label;
      const rest = norm(line).replace(HEAD_RX, '').trim();
      items.push({ kind: 'head', year: head.year, era });
      if (rest.length > 1) items.push({ kind: 'text', text: rest, era });
      continue;
    }
    if (line.length < 2) continue;
    items.push({ kind: 'text', text: line, era });
  }
  return items;
}

const volOrder = [...vols.keys()].sort((a, b) => a - b);
const volItems = new Map();
let curYear = null;
let curEra = null;
let punctCount = 0;
for (let v = 1; v <= 200; v++) {
  const rec = vols.get(v);
  if (!rec) throw new Error(`volume ${v} missing`);
  if (rec.punct) {
    const p = parsePunct(rec.punct);
    if (p) {
      punctCount += 1;
      volItems.set(v, [{ year: p.year, era: p.era, lines: p.lines }]);
      curYear = p.year;
      curEra = p.era;
      continue;
    }
    console.log(`punct volume ${v} unusable; falling back to SKQS`);
  }
  if (!rec.skqs) throw new Error(`volume ${v} has no usable text`);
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
  }
  if (!segs.length) throw new Error(`SKQS volume ${v} yielded no dated text`);
  volItems.set(v, segs);
  curYear = segs[segs.length - 1].year;
  curEra = segs[segs.length - 1].era;
}

const problems = [];
const fixes = [];
for (const [v, segs] of volItems) {
  for (const seg of segs) {
    const head = seg.lines.slice(0, 2).join('\n');
    const m = head.match(SEX_RX);
    if (!m || ganzhi(seg.year) === m[1]) continue;
    const candidates = [];
    for (let y2 = seg.year - 6; y2 <= seg.year + 6; y2++) {
      if (y2 !== seg.year && y2 >= 1127 && y2 <= 1162 && ganzhi(y2) === m[1]) candidates.push(y2);
    }
    if (candidates.length !== 1) {
      problems.push(`sexagenary mismatch v${v} y${seg.year} ${m[1]} candidates ${candidates.join(',')}`);
      continue;
    }
    const y2 = candidates[0];
    const suffix = seg.era.replace(/^(建炎|紹興)[^年]*年/, '');
    fixes.push(`v${v} ${seg.era} -> ${eraForYear(y2)}${suffix} (歲次${m[1]})`);
    seg.era = `${eraForYear(y2)}${suffix}`;
    seg.year = y2;
    seg.lines[0] = seg.lines[0].replace(/^(建炎|紹興)(元|[一二三四五六七八九十百有]+)年/, (mm, eraName, num) => {
      const start = eraName === '建炎' ? 1127 : 1131;
      return `${eraName}${cnOrdinal(y2 - start + 1)}年`;
    });
  }
}

const byYear = new Map();
for (const v of volOrder) {
  for (const seg of volItems.get(v)) {
    if (!seg.lines.length) continue;
    const rec = byYear.get(seg.year) ?? { y: seg.year, era: seg.era, segs: [] };
    if (!rec.segs.some((s) => s.v === v)) rec.segs.push({ v, e: seg.era, a: seg.lines });
    byYear.set(seg.year, rec);
  }
}

const years = [...byYear.keys()].sort((a, b) => a - b);
const emptyYears = [];
for (let y = 1127; y <= 1162; y++) if (!byYear.has(y)) emptyYears.push(y);

for (const rec of byYear.values()) {
  rec.segs.sort((a, b) => a.v - b.v);
  rec.e = rec.segs[0]?.e ?? eraForYear(rec.y);
  for (const seg of rec.segs) {
    for (const line of seg.a) {
      if (/[{}]|\[\[|<ref|SKchar|SK notes|YL\||color\||校勘記/.test(line)) problems.push(`residue y${rec.y} v${seg.v}: ${line.slice(0, 40)}`);
    }
    if (!seg.a.length) problems.push(`empty segment y${rec.y} v${seg.v}`);
  }
  if (rec.y < 1127 || rec.y > 1162) problems.push(`out of range year ${rec.y}`);
}
const totalLines = [...byYear.values()].reduce((a, r) => a + r.segs.reduce((b, s) => b + s.a.length, 0), 0);
if (totalLines < 3000) problems.push(`too few lines ${totalLines}`);
if (emptyYears.length) problems.push(`empty years ${emptyYears.join(',')}`);

const anchor = (y, needle) => byYear.get(y)?.segs.some((s) => s.a.some((l) => l.includes(needle)));
const anchors = [
  [1127, '建炎元年'],
  [1129, '苗傅'],
  [1138, '秦檜'],
  [1141, '岳飛'],
  [1161, '采石'],
  [1162, '内禪'],
];
for (const [y, needle] of anchors) {
  if (!anchor(y, needle)) problems.push(`anchor missing ${y} ${needle}`);
}

const meta = {
  note: '《建炎以來繫年要錄》二百卷（宋李心傳撰，四庫全書本；卷一至卷一六五兼用維基文庫加標點轉錄本，卷二百標點本僅存一行，據四庫本），記事自建炎元年（1127）至紹興三十二年（1162）高宗禪位。四庫本罕用字依維基文庫 SKchar、SKchar2 表轉為通用字或異體字，少數無對應者作「□」。卷二百末金人地名考證及寶祐刊記不屬編年正文，未錄。卷一百三十九原題「紹興十有三年」，據該卷歲次辛酉及前後卷次正為紹興十一年，徑改。',
  min: 1127,
  max: 1162,
  years,
  empty: emptyYears,
  gaps: [],
  missing: [],
  missingByYear: {},
  source: '維基文庫《建炎以來繫年要錄》（四庫全書本）CC BY-SA 4.0',
  count: { years: years.length, lines: totalLines, vols: volOrder.length, punctVols: punctCount },
};

fs.mkdirSync(OUT_DIR, { recursive: true });
for (const entry of fs.readdirSync(OUT_DIR)) fs.rmSync(path.join(OUT_DIR, entry), { force: true });
fs.writeFileSync(path.join(OUT_DIR, 'meta.json'), JSON.stringify(meta));
let bytes = 0;
for (const rec of years.map((y) => byYear.get(y))) {
  const payload = { y: rec.y, e: rec.e, n: '', s: rec.segs.map((seg) => ({ v: seg.v, e: seg.e, a: seg.a })) };
  const file = path.join(OUT_DIR, `y${rec.y}.json`);
  const text = JSON.stringify(payload);
  fs.writeFileSync(file, text);
  bytes += text.length;
}

console.log('volumes:', volOrder.length, 'punct:', punctCount, 'skqs-only:', volOrder.length - punctCount);
console.log('years:', years.length, 'empty:', emptyYears.join(','), 'lines:', totalLines);
console.log('SKchar mapped:', SKCHAR.size, 'SKchar2 mapped:', SKCHAR2.size);
console.log('bytes:', bytes, 'avg/year:', Math.round(bytes / years.length));
console.log('year fixes:', fixes.length);
for (const f of fixes) console.log(' ~', f);
console.log('problems:', problems.length);
for (const p of problems.slice(0, 25)) console.error(' -', p);
if (problems.length) process.exit(1);
