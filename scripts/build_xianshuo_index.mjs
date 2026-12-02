import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as OpenCC from 'opencc-js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CORPUS = path.resolve(__dirname, '../../_corpus/base');
const CURATION = path.resolve(__dirname, 'curation_xianshuo.json');
const OUT_DIR = path.resolve(__dirname, '../public/data');

const s2t = OpenCC.Converter({ from: 'cn', to: 't' });

const VOLS = {
  guoyu: {
    '000.txt': '周語上', '001.txt': '周語中', '002.txt': '周語下', '003.txt': '魯語上', '004.txt': '魯語下',
    '005.txt': '齊語', '006.txt': '晉語一', '007.txt': '晉語二', '008.txt': '晉語三', '009.txt': '晉語四',
    '010.txt': '晉語五', '011.txt': '晉語六', '012.txt': '晉語七', '013.txt': '晉語八', '014.txt': '晉語九',
    '015.txt': '鄭語', '016.txt': '楚語上', '017.txt': '楚語下', '018.txt': '吳語', '019.txt': '越語上',
    '020.txt': '越語下',
  },
  zhanguoce: {
    '000.txt': '東周', '001.txt': '西周', '002.txt': '秦一', '003.txt': '秦二', '004.txt': '秦三', '005.txt': '秦四',
    '006.txt': '秦五', '007.txt': '齊一', '008.txt': '齊二', '009.txt': '齊三', '010.txt': '齊四', '011.txt': '齊五',
    '012.txt': '齊六', '013.txt': '楚一', '014.txt': '楚二', '015.txt': '楚三', '016.txt': '楚四', '017.txt': '趙一',
    '018.txt': '趙二', '019.txt': '趙三', '020.txt': '趙四', '021.txt': '魏一', '022.txt': '魏二', '023.txt': '魏三',
    '024.txt': '魏四', '025.txt': '韓一', '026.txt': '韓二', '027.txt': '韓三', '028.txt': '燕一', '029.txt': '燕二',
    '030.txt': '燕三', '031.txt': '宋衞', '032.txt': '中山',
  },
};

const BOOKS = {
  guoyu: {
    name: '國語',
    note: '《國語》按年索引。據維基文庫原文，以韋昭注所繫魯公、周王紀年定年；僅收有明確紀年之章，依原文照錄，注文另見維基文庫。',
  },
  zhanguoce: {
    name: '戰國策',
    note: '《戰國策》按年索引。據維基文庫原文，以鮑彪注、吳師道正曰及《大事記》所繫紀年定年；僅收有明確紀年之章，依原文照錄。',
  },
};

function stripTemplates(text) {
  let prev;
  let t = text;
  do {
    prev = t;
    t = t.replace(/\{\{([^{}]*)\}\}/g, (_m, inner) => {
      const parts = inner.split('|');
      const name = parts[0].trim();
      if (name === 'YL' || name === '僻字' || name === 'ProperName' || name === 'lang' || name === 'ruby') return parts[1] ?? '';
      if (name === '+') return parts.slice(1).join('|');
      return '';
    });
  } while (t !== prev);
  return t;
}

function clean(text) {
  let t = text;
  t = t.replace(/__NOTOC__|__NOEDITSECTION__/g, '');
  t = t.replace(/-{([^{}]*)}-/g, '$1');
  t = t.replace(/<ref[^>]*\/>/gi, '');
  t = t.replace(/<ref[^>]*>[\s\S]*?<\/ref>/gi, '');
  t = t.replace(/<\/?onlyinclude>/gi, '');
  t = t.replace(/<\/?blockquote>/gi, '');
  t = t.replace(/<\/?p>/gi, '\n');
  t = t.replace(/<br\s*\/?>/gi, '\n');
  t = t.replace(/<[^>]+>/g, '');
  t = t.replace(/\[\[(?:Category|分类|分類):[^\]]*\]\]/gi, '');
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

function splitSections(raw) {
  const sections = [];
  let cur = null;
  for (const line of raw.split('\n')) {
    const m = line.match(/^={2,3}\s*(.+?)\s*={2,3}\s*$/);
    if (m) {
      if (cur) sections.push(cur);
      cur = { title: m[1].trim(), lines: [] };
    } else if (cur) {
      cur.lines.push(line);
    }
  }
  if (cur) sections.push(cur);
  return sections;
}

function normalizeTitle(text) {
  return s2t(text).replace(/[\s　，、。；：！？「」『』（）()《》〈〉·,.!?;:'"\-—]/g, '');
}

function build(kind, items) {
  const book = BOOKS[kind];
  const vols = VOLS[kind];
  const byFile = new Map();
  const years = {};
  let min = Infinity;
  let max = -Infinity;
  let chars = 0;
  const seen = new Set();

  for (const item of items) {
    const key = `${item.f}#${item.i}`;
    if (seen.has(key)) throw new Error(`${kind} duplicate curation ${key}`);
    seen.add(key);

    if (!byFile.has(item.f)) {
      const file = path.join(CORPUS, kind, item.f);
      byFile.set(item.f, splitSections(fs.readFileSync(file, 'utf8')));
    }
    const sections = byFile.get(item.f);
    const section = sections[item.i];
    if (!section) throw new Error(`${kind} ${key}: section ${item.i} not found (max ${sections.length - 1})`);

    const got = normalizeTitle(section.title);
    const want = normalizeTitle(item.t);
    if (!got.startsWith(want.slice(0, 4))) {
      throw new Error(`${kind} ${key}: title mismatch\n  corpus: ${section.title}\n  curate: ${item.t}`);
    }

    const body = clean(section.lines.join('\n'));
    if (!body) throw new Error(`${kind} ${key}: empty body`);
    if (/[{}]|\[\[|<ref/i.test(body)) throw new Error(`${kind} ${key}: markup residue in body`);

    const vol = vols[item.f];
    if (!vol) throw new Error(`${kind} ${item.f}: no volume mapping`);

    if (!Number.isInteger(item.y)) throw new Error(`${kind} ${key}: bad year ${item.y}`);
    const rec = { v: vol, t: item.t, d: item.d, x: body };
    (years[String(item.y)] ??= []).push({ ...rec, _f: item.f, _i: item.i });
    min = Math.min(min, item.y);
    max = Math.max(max, item.y);
    chars += body.length;
  }

  for (const [y, list] of Object.entries(years)) {
    list.sort((a, b) => (a._f === b._f ? a._i - b._i : a._f < b._f ? -1 : 1));
    for (const rec of list) {
      delete rec._f;
      delete rec._i;
    }
    years[y] = list;
  }

  return {
    payload: { note: book.note, min, max, years },
    stats: { entries: items.length, years: Object.keys(years).length, min, max, chars },
  };
}

const curation = JSON.parse(fs.readFileSync(CURATION, 'utf8'));
fs.mkdirSync(OUT_DIR, { recursive: true });

for (const [kind, outName] of [['guoyu', 'guoyu_years.json'], ['zhanguoce', 'zhanguoce_years.json']]) {
  const { payload, stats } = build(kind, curation[kind]);
  const out = path.join(OUT_DIR, outName);
  fs.writeFileSync(out, JSON.stringify(payload));
  console.log(`${kind}: ${stats.entries} entries, ${stats.years} years, ${stats.min}..${stats.max}, ${stats.chars} chars -> ${out} (${fs.statSync(out).size} bytes)`);
  const years = Object.keys(payload.years).map(Number).sort((a, b) => a - b);
  for (const y of years) {
    const list = payload.years[String(y)];
    console.log(`  ${y}: ${list.length} · ${list.map((r) => `${r.v}〈${r.t}〉`).join('；')}`);
  }
}
