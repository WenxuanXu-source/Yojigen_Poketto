// Parse 三國史記 卷29–31 年表 (wikisource HTML tables) into src/data/samguk_nianbiao.json
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const corpus = join(here, '..', '..', '_corpus', 'annals', 'samguksagi');
const outfile = join(here, '..', 'src', 'data', 'samguk_nianbiao.json');

const GAN = '甲乙丙丁戊己庚辛壬癸';
const ZHI = '子丑寅卯辰巳午未申酉戌亥';
const GZ_RE = /^[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]/;

function cleanText(html) {
  let text = html
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/\{\{\*\|([^{}]*)\}\}/g, '（$1）')
    .replace(/\[\[[^\]|]*\|([^\]]*)\]\]/g, '$1')
    .replace(/\[\[([^\]]*)\]\]/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
  return text;
}

function cellLines(inner) {
  const lines = [];
  const pRe = /<p>([\s\S]*?)<\/p>/g;
  let m;
  while ((m = pRe.exec(inner))) {
    const t = cleanText(m[1]);
    if (t && t !== ' ') lines.push(t);
  }
  if (!lines.length) {
    const t = cleanText(inner);
    if (t && t !== ' ') lines.push(t);
  }
  return lines;
}

function parseVolume(file) {
  const src = readFileSync(join(corpus, file), 'utf8');
  const start = src.indexOf('<table');
  const end = src.indexOf('</table>');
  if (start < 0 || end < 0) throw new Error(`no table in ${file}`);
  const table = src.slice(start, end + 8);
  const chunks = table.split('<tr>').slice(1);
  const rows = [];
  for (const chunk of chunks) {
    const body = chunk.slice(0, chunk.indexOf('</tr>'));
    const cells = [];
    const tdRe = /<td[^>]*>([\s\S]*?)<\/td>/g;
    let m;
    while ((m = tdRe.exec(body))) cells.push(cellLines(m[1]));
    if (!cells.length) continue;
    rows.push(cells);
  }
  return rows;
}

const volumes = [
  { file: '049.txt', label: '年表上' },
  { file: '050.txt', label: '年表中' },
  { file: '051.txt', label: '年表下' },
];

const all = [];
for (const vol of volumes) {
  for (const cells of parseVolume(vol.file)) {
    if (cells.length !== 5) {
      console.log(`skip ${vol.file}: ${cells.length} cells`, JSON.stringify(cells).slice(0, 120));
      continue;
    }
    const gz = (cells[0][0] || '').slice(0, 2);
    if (!GZ_RE.test(gz)) {
      const head = cells.map((c) => c.join('/')).join(' | ');
      console.log(`skip ${vol.file} non-gz row: ${head.slice(0, 100)}`);
      continue;
    }
    all.push({ gz, cells: cells.slice(1) });
  }
}

console.log('data rows:', all.length);

const START_ASTRO = -56; // 前57 BCE 五鳳元年 甲子
let mismatches = 0;
const rows = all.map((row, i) => {
  const y = START_ASTRO + i;
  const idx = ((y - 4) % 60 + 60) % 60;
  const expected = GAN[idx % 10] + ZHI[idx % 12];
  if (expected !== row.gz) {
    mismatches += 1;
    if (mismatches <= 10) console.log(`gz mismatch at y=${y}: table=${row.gz} expected=${expected}`);
  }
  return { y, gz: row.gz, c: row.cells };
});
console.log('gz mismatches:', mismatches);
console.log('range:', rows[0].y, '→', rows[rows.length - 1].y);

const stateNames = ['中國', '新羅', '高句麗', '百濟'];
const starts = [0, 0, 0, 0];
const kings = [[], [], [], []];
rows.forEach((r) => {
  r.c.forEach((lines, si) => {
    if (lines.includes('元年')) {
      starts[si] += 1;
      kings[si].push(`${r.y}:${lines[0]}`);
    }
  });
});
console.log('元年 starts (中國/新羅/高句麗/百濟):', starts.join(' / '));
console.log('新羅 kings:', kings[1].join('，'));
console.log('高句麗 kings:', kings[2].join('，'));
console.log('百濟 kings:', kings[3].join('，'));

const sample = (y) => {
  const r = rows.find((x) => x.y === y);
  console.log(y, JSON.stringify(r && { gz: r.gz, c: r.c }));
};
sample(-56);
sample(-36);
sample(-17);
sample(0);
sample(668);
sample(935);
sample(936);

const note = [
  '三國史記卷二十九至三十一 年表（金富軾，1145）。原文照錄，干支與年份對齊天文年（西元前57年＝天文年−56，甲子）。',
  '列：中國（所記中原王朝紀年）、新羅、高句麗、百濟；「元年」行為該國新王即位年。',
  '百濟一欄在亡國（660）後仍續記後百濟、泰封等事至936年，依原文保留。',
].join('\n');

const out = {
  note,
  cols: stateNames,
  startYear: rows[0].y,
  endYear: rows[rows.length - 1].y,
  rows,
};
writeFileSync(outfile, JSON.stringify(out));
console.log('wrote', outfile, (readFileSync(outfile).length / 1024).toFixed(0) + 'KB');
