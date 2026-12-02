import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CORPUS = path.resolve(__dirname, '../../_corpus/base');
const OUT = path.resolve(__dirname, '../public/data/chunqiu.json');

// 公即位年（天文年 astro = 1 - BCE）
const EPOCH = { 隱: -721, 桓: -710, 莊: -692, 閔: -660, 僖: -658, 文: -625, 宣: -607, 成: -589, 襄: -571, 昭: -540, 定: -508, 哀: -493 };

const D = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
function cnNum(raw) {
  const s = raw.replace(/有/g, '').replace(/亖/g, '四').replace(/卄|廿/g, '二十').replace(/卅/g, '三十').replace(/卌/g, '四十');
  if (s === '元') return 1;
  if (/^十[一二三四五六七八九]?$/.test(s)) return 10 + (D[s[1]] ?? 0);
  if (/^[一二三四五六七八九]十$/.test(s)) return D[s[0]] * 10;
  const m = s.match(/^([一二三四五六七八九])十([一二三四五六七八九])$/);
  if (m) return D[m[1]] * 10 + D[m[2]];
  if (/^[一二三四五六七八九]$/.test(s)) return D[s];
  return null;
}

function stripTemplates(text) {
  let prev;
  let t = text;
  do {
    prev = t;
    t = t.replace(/\{\{([^{}]*)\}\}/g, (_m, inner) => {
      const parts = inner.split('|');
      const name = parts[0].trim();
      if (name === 'YL' || name === '僻字' || name === 'ProperName' || name === 'lang' || name === 'ruby') return parts[1] ?? '';
      if (name === '+' || name === '*') return parts.slice(1).join('|');
      return '';
    });
  } while (t !== prev);
  return t;
}

function clean(text) {
  let t = text;
  t = t.replace(/-{([^{}]*)}-/g, '$1');
  t = t.replace(/<ref[^>]*\/>/gi, '');
  t = t.replace(/<ref[^>]*>[\s\S]*?<\/ref>/gi, '');
  t = t.replace(/<[^>]+>/g, '');
  t = t.replace(/\[\[(Category|分类|分類):[^\]]*\]\]/gi, '');
  t = stripTemplates(t);
  t = t.replace(/\[\[([^\]|]*)\|([^\]]*)\]\]/g, '$2');
  t = t.replace(/\[\[([^\]]*)\]\]/g, '$1');
  t = t.replace(/'''|''/g, '');
  t = t.replace(/&nbsp;|&#160;/g, ' ');
  t = t.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"');
  t = t.split('\n')
    .map((line) => line.replace(/^[\s　]+|[\s　]+$/g, '').replace(/^[*:#;]+\s*/, ''))
    .filter((line) => line && !/^-{4,}$/.test(line))
    .join('\n');
  return t;
}

function blockSegments(block) {
  const parts = block.split(/^===\s*(經|傳)\s*===\s*$/m);
  const jing = [];
  const zuo = [];
  for (let i = 1; i < parts.length; i += 2) {
    const kind = parts[i];
    const text = clean(parts[i + 1] ?? '');
    if (!text) continue;
    if (kind === '經') jing.push(text);
    else zuo.push(text);
  }
  return { jing: jing.join('\n'), zuo: zuo.join('\n') };
}

function parseYearsFromFile(file, book) {
  const raw = fs.readFileSync(file, 'utf8');
  const out = [];
  const lines = raw.split('\n');
  let cur = null;
  const flush = () => {
    if (!cur) return;
    const heading = stripTemplates(cur.name).replace(/[{}\[\]|]/g, '').trim();
    let gong = null;
    let n = null;
    if (heading === '悼公') {
      gong = '悼';
      n = 4;
    } else {
      const m = heading.match(/^(隱|桓|莊|閔|僖|文|宣|成|襄|昭|定|哀)公(.+)年$/);
      if (m) {
        gong = m[1];
        n = cnNum(m[2].replace(/秂/g, '年'));
      }
    }
    if (gong && n) {
      const body = cur.lines.join('\n');
      if (book === 'zuozhuan') {
        const { jing, zuo } = blockSegments(body);
        const fallback = zuo || jing ? '' : clean(body);
        out.push({ g: gong, n, jing, zuo: zuo || fallback, gy: '', gl: '' });
      } else if (book === 'gongyang') {
        out.push({ g: gong, n, jing: '', zuo: '', gy: clean(body), gl: '' });
      } else {
        out.push({ g: gong, n, jing: '', zuo: '', gy: '', gl: clean(body) });
      }
    }
    cur = null;
  };
  for (const line of lines) {
    const m = line.match(/^==\s*([^=][^=]*?)\s*==\s*$/);
    if (m) {
      flush();
      cur = { name: m[1], lines: [] };
    } else if (cur) {
      cur.lines.push(line);
    }
  }
  flush();
  return out;
}

const VARIANTS = { 萅: '春', 秂: '年', 亖: '四', 歬: '前', 矦: '侯' };
const normVariants = (s) => s.replace(/[萅秂亖歬矦]/g, (c) => VARIANTS[c]).replace(/廿/g, '二十').replace(/卅/g, '三十');

function parseFragment(file) {
  const raw = fs.readFileSync(file, 'utf8');
  const sec = raw.match(/\|\s*section\s*=\s*([^\n]+)/);
  if (!sec) return null;
  const name = normVariants(stripTemplates(sec[1])).trim();
  const m = name.match(/^(隱|桓|莊|閔|僖|文|宣|成|襄|昭|定|哀)公(.+?)年/);
  if (!m) return null;
  const n = cnNum(m[2]);
  if (!n) return null;
  const inc = raw.match(/<onlyinclude>([\s\S]*?)<\/onlyinclude>/);
  const body = inc ? inc[1] : raw;
  const { jing, zuo } = blockSegments(body);
  return { g: m[1], n, jing: normVariants(jing), zuo: normVariants(zuo), gy: '', gl: '' };
}

const seen = new Set();
function readBook(book) {
  const dir = path.join(CORPUS, book);
  const years = [];
  for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.txt')).sort()) {
    const full = path.join(dir, file);
    const hash = crypto.createHash('md5').update(fs.readFileSync(full)).digest('hex');
    if (seen.has(hash)) {
      console.log(`skip dup ${book}/${file}`);
      continue;
    }
    seen.add(hash);
    let got = parseYearsFromFile(full, book);
    if (!got.length && book === 'zuozhuan') {
      const frag = parseFragment(full);
      if (frag) {
        got = [frag];
        console.log(`${book}/${file}: fragment ${frag.g}${frag.n}`);
      }
    }
    console.log(`${book}/${file}: ${got.length} years`);
    years.push(...got);
  }
  return years;
}

const zuo = readBook('zuozhuan');
const gy = readBook('gongyang');
const gl = readBook('guliang');

const byYear = new Map();
for (const entry of zuo) {
  const gong = entry.g;
  const astro = gong === '悼' ? -463 : EPOCH[gong] + (entry.n - 1);
  const rec = byYear.get(astro);
  if (!rec) byYear.set(astro, { g: gong, n: entry.n, y: astro, jing: entry.jing, zuo: entry.zuo, gy: '', gl: '' });
  else if (!rec.jing && !rec.zuo) {
    rec.jing = entry.jing;
    rec.zuo = entry.zuo;
  }
}
for (const entry of gy) {
  const astro = EPOCH[entry.g] + (entry.n - 1);
  const rec = byYear.get(astro);
  if (rec) rec.gy = entry.gy;
  else console.log(`warning: gongyang ${entry.g}${entry.n} has no zuozhuan year`);
}
for (const entry of gl) {
  const astro = EPOCH[entry.g] + (entry.n - 1);
  const rec = byYear.get(astro);
  if (rec) rec.gl = entry.gl;
  else console.log(`warning: guliang ${entry.g}${entry.n} has no zuozhuan year`);
}

const years = [...byYear.values()].sort((a, b) => a.y - b.y);
const problems = [];
for (const rec of years) {
  for (const key of ['jing', 'zuo', 'gy', 'gl']) {
    const text = rec[key];
    if (/[{}]|\[\[|<ref/i.test(text)) problems.push(`residue in ${rec.g}${rec.n}.${key}`);
  }
  if (rec.jing && !rec.zuo) problems.push(`${rec.g}${rec.n}: jing without zuo`);
  const expectedJing = !(rec.g === '哀' && rec.n > 14) && rec.g !== '悼';
  if (expectedJing && !rec.jing) problems.push(`${rec.g}${rec.n}: missing jing`);
  if (expectedJing && !rec.gy) problems.push(`${rec.g}${rec.n}: missing gongyang`);
  if (expectedJing && !rec.gl) problems.push(`${rec.g}${rec.n}: missing guliang`);
  if (!rec.zuo) problems.push(`${rec.g}${rec.n}: missing zuo`);
}

const anchors = [
  ['隱', 1, 'zuo', '惠公元妃孟子'],
  ['隱', 1, 'jing', '元年'],
  ['僖', 5, 'zuo', '宮之奇'],
  ['宣', 12, 'zuo', '邲'],
  ['成', 2, 'zuo', '鞍'],
  ['哀', 14, 'jing', '西狩獲麟'],
  ['哀', 27, 'zuo', ''],
  ['悼', 4, 'zuo', '知伯'],
];
for (const [g, n, key, needle] of anchors) {
  const rec = years.find((r) => r.g === g && r.n === n);
  if (!rec) problems.push(`anchor missing: ${g}${n}`);
  else if (needle && !rec[key].includes(needle)) problems.push(`anchor text missing: ${g}${n}.${key} ${needle}`);
}

const counts = {};
for (const rec of years) counts[rec.g] = (counts[rec.g] ?? 0) + 1;

console.log('years:', years.length, 'jing:', years.filter((r) => r.jing).length, 'gy:', years.filter((r) => r.gy).length, 'gl:', years.filter((r) => r.gl).length);
console.log('counts:', JSON.stringify(counts));

const note = '《春秋》經文（左氏本）、《左傳》、公羊傳、穀梁傳按年彙錄。經文至哀公十四年（前481）止；左傳記事至哀公二十七年（前468），末附悼公四年（前464）一條。公羊、穀梁為經傳合編本。以天文年索引（前722＝−721）。';
const payload = {
  note,
  min: years[0].y,
  max: years[years.length - 1].y,
  epochs: EPOCH,
  years: Object.fromEntries(years.map((rec) => [rec.y, rec])),
};
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(payload));
console.log('written', OUT, fs.statSync(OUT).size, 'bytes');

if (problems.length) {
  console.error('PROBLEMS:');
  for (const p of problems) console.error(' -', p);
  process.exit(1);
}
