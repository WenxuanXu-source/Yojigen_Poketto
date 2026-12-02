// 解析《史記》十二諸侯年表、六國年表、秦楚之際月表（維基文庫 wikitext）
// 輸入：../_corpus/base/shiji/013.txt(卷14) 014.txt(卷15) 015.txt(卷16)
// 輸出：src/data/shiji_nianbiao.json
// 用法：ELECTRON_RUN_AS_NODE=1 Qoder.exe scripts/build_nianbiao_index.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CORPUS = path.resolve(REPO, '..', '_corpus/base/shiji');
const OUT = path.join(REPO, 'src/data/shiji_nianbiao.json');

function cleanCell(text) {
  return text
    .replace(/<ref[^>]*\/>/g, '')
    .replace(/<ref[^>]*>[\s\S]*?<\/ref>/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1')
    .replace(/'''?/g, '')
    .replace(/\{\{[^}]*\}\}/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/。{2,}/g, '。')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseTable(src, name) {
  const start = src.indexOf('{|');
  const end = src.indexOf('|}', start);
  if (start < 0 || end < 0) throw new Error(`${name}: no wikitable`);
  const body = src.slice(start, end);
  const lines = body.split('\n');
  const rows = [];
  let header = null;
  let cells = [];
  let inRow = false;
  const flush = () => {
    if (!inRow) return;
    if (cells.length > 0) rows.push(cells);
    cells = [];
    inRow = false;
  };
  for (const raw of lines) {
    const line = raw.trimEnd();
    if (/^\{\|/.test(line) || /^\|}/.test(line) || /^!/.test(line)) {
      if (/^!/.test(line)) {
        // 表頭行：可能 !a!!b!!c 或逐行 !a
        flush();
        const parts = line.slice(1).split('!!').map((p) => p.trim());
        if (!header) header = [];
        header.push(...parts);
        continue;
      }
      flush();
      if (/^\|}/.test(line)) break;
      continue;
    }
    if (/^\|-/.test(line)) {
      flush();
      inRow = true;
      continue;
    }
    if (/^\|/.test(line)) {
      inRow = true;
      let content = line.replace(/^\|/, '');
      let span = 1;
      const spanMatch = content.match(/^colspan\s*=\s*"(\d+)"\s*\|/);
      if (spanMatch) {
        span = Number(spanMatch[1]);
        content = content.slice(spanMatch[0].length);
      }
      if (/^[a-zA-Z-]+\s*=/.test(content)) continue; // 其餘屬性行
      if (content.includes('||')) {
        for (const part of content.split('||')) cells.push(part.trim());
      } else {
        cells.push(content.trim());
        for (let i = 1; i < span; i += 1) cells.push('');
      }
      continue;
    }
    // 續行（多行單元格）
    if (inRow && cells.length > 0 && line.trim()) {
      cells[cells.length - 1] += ' ' + line.trim();
    }
  }
  flush();
  return { header: header || [], rows: rows.filter((r) => r.length > 0 && r.some((c) => c)) };
}

function yearOf(raw) {
  const bce = raw.match(/前\s*(\d{1,4})\s*年/);
  if (bce) return { bce: Number(bce[1]) };
  const ce = raw.match(/^\s*(?:[[\w|]*?)?(\d{1,4})\s*年/) || raw.match(/^\s*(\d{1,4})\s*$/);
  if (ce) return { bce: null, ce: Number(ce[1]) };
  return null;
}

function buildShijiTable(text, name, stateCols, hasGz) {
  const t = parseTable(text, name);
  const out = [];
  for (const row of t.rows) {
    const firstRaw = row[0] || '';
    const yr = yearOf(firstRaw);
    if (!yr) continue;
    const astro = yr.bce !== null ? 1 - yr.bce : yr.ce;
    const cells = row.slice(1).map(cleanCell);
    // 六國年表：周亡後「周欄+秦欄」以 colspan 併入首格，秦統一後整行 colspan=8——文字皆歸秦
    if (!hasGz && cells[0] && !cells[1]) {
      cells[1] = cells[0];
      cells[0] = '';
    }
    const gz = hasGz ? cells[0] ?? '' : '';
    out.push({ y: astro, gz: hasGz && gz.length <= 2 ? gz : '', states: hasGz ? cells.slice(1) : cells });
  }
  out.sort((a, b) => a.y - b.y);
  return { name, cols: stateCols, rows: out };
}

// 秦楚之際月表：兩張 wikitable（秦二世期間、滅秦以後）
// 表一：秦欄含「紀年<br>月」，年僅於每年首行；表二：無月名，依行序推定（首年以正月起，餘年以十月起，多出者為後九月）
function parseAllTables(src) {
  const tables = [];
  let pos = 0;
  for (;;) {
    const start = src.indexOf('{|', pos);
    if (start < 0) break;
    const end = src.indexOf('|}', start);
    if (end < 0) break;
    if (end - start < 400) { pos = end + 2; continue; } // 非年表的小片段
    tables.push(parseTable(src.slice(start, end + 2), `table@${start}`));
    pos = end + 2;
  }
  return tables;
}

function parseQinChu(text) {
  const tables = parseAllTables(text);
  const cols1 = ['楚', '項', '趙', '齊', '漢', '燕', '魏', '韓'];
  const section1 = { name: '秦二世期間', cols: cols1, months: [] };
  let currentYear = null;
  let era = '';
  for (const row of tables[0].rows) {
    const firstRaw = row[0] || '';
    const yr = firstRaw.trim() ? yearOf(firstRaw) : null;
    if (yr) {
      currentYear = yr.bce !== null ? 1 - yr.bce : yr.ce;
      era = '';
    }
    if (currentYear === null) continue;
    const qinRaw = row[1] || '';
    const parts = qinRaw.split(/<br\s*\/?>/i).map((p) => p.trim()).filter(Boolean);
    if (parts.length > 1) {
      era = cleanCell(parts[0]);
      parts.shift();
    }
    const mLabel = cleanCell(parts.join(' '));
    section1.months.push({ y: currentYear, era, m: mLabel, cells: row.slice(2).map(cleanCell) });
  }

  // 表二：解析組頭（楚/項×4/趙×2/齊×3/漢×4/燕×2/魏×2/韓×2）
  const groups = [];
  for (const part of tables[1].header ?? []) {
    if (/^公元前/.test(part)) continue;
    const m = part.match(/^(?:colspan\s*=\s*"?(\d+)"?\s*\|)?(.*)$/);
    const span = m[1] ? Number(m[1]) : 1;
    const label = cleanCell(m[2]);
    if (label) groups.push({ label, span });
  }
  const section2 = { name: '滅秦以後', groups, months: [] };
  const SEQ_TAIL = ['十', '十一', '十二', '正', '二', '三', '四', '五', '六', '七', '八', '九'];
  const SEQ_FIRST = ['正', '二', '三', '四', '五', '六', '七', '八', '九'];
  let y2 = null;
  let bucket = [];
  const flushYear = () => {
    if (y2 === null || bucket.length === 0) return;
    const seq = 1 - y2 === 206 ? SEQ_FIRST : SEQ_TAIL;
    bucket.forEach((row, i) => {
      let label = seq[i];
      if (label === undefined) label = i === seq.length ? '後九月' : `?${i + 1}`;
      section2.months.push({ y: y2, m: label, cells: row.cells });
    });
    bucket = [];
  };
  for (const row of tables[1].rows) {
    const firstRaw = row[0] || '';
    const yr = firstRaw.trim() ? yearOf(firstRaw) : null;
    if (yr) {
      flushYear();
      y2 = yr.bce !== null ? 1 - yr.bce : yr.ce;
    }
    if (y2 === null) continue;
    bucket.push({ cells: row.slice(1).map(cleanCell) });
  }
  flushYear();

  // 補算月序與天文年：年標籤=正月所在西曆年（天文年 y）；十/十一/十二月屬前一西曆年（天文年 y−1）
  const MONTH_NUM = { 端: 1, 正: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10, 十一: 11, 十二: 12 };
  const attach = (list) => {
    for (const row of list) {
      const exact = row.m.match(/^(後)?(十一|十二|十|端|正|[一二三四五六七八九])月?$/);
      const search = row.m.match(/(後)?(十一|十二|十|端|正|[一二三四五六七八九])月/);
      const mm = exact || search;
      row.mIdx = mm ? MONTH_NUM[mm[2]] : null;
      row.leap = Boolean(mm && mm[1]);
      row.astro = row.mIdx !== null && row.mIdx >= 10 && !row.leap ? row.y - 1 : row.y;
    }
  };
  attach(section1.months);
  attach(section2.months);

  return { name: '秦楚之際月表', sections: [section1, section2], monthCount: section1.months.length + section2.months.length };
}

const z = buildShijiTable(fs.readFileSync(path.join(CORPUS, '013.txt'), 'utf8'), '十二諸侯年表', ['周', '魯', '齊', '晉', '秦', '楚', '宋', '衛', '陳', '蔡', '曹', '鄭', '燕', '吳'], true);
const l = buildShijiTable(fs.readFileSync(path.join(CORPUS, '014.txt'), 'utf8'), '六國年表', ['周', '秦', '魏', '韓', '趙', '楚', '燕', '齊'], false);
const q = parseQinChu(fs.readFileSync(path.join(CORPUS, '015.txt'), 'utf8'));

// 校驗：年份連續、欄數一致
for (const tbl of [z, l]) {
  const ys = tbl.rows.map((r) => r.y);
  const gaps = [];
  for (let i = 1; i < ys.length; i += 1) if (ys[i] !== ys[i - 1] + 1) gaps.push(`${ys[i - 1]}→${ys[i]}`);
  console.log(`${tbl.name}: ${tbl.rows.length} 年 ${1 - ys[0]}..${1 - ys[ys.length - 1]} BCE，欄 ${tbl.cols.length}，斷檔 ${gaps.length ? gaps.slice(0, 6).join(',') : '無'}`);
  const bad = tbl.rows.filter((r) => r.states.length !== tbl.cols.length);
  if (bad.length) console.log(`  ! ${bad.length} 行欄數不符，例 ${JSON.stringify(bad[0]).slice(0, 200)}`);
}
{
  const [s1, s2] = q.sections;
  console.log(`${q.name}: 表一 ${s1.months.length} 月，表二 ${s2.months.length} 月，共 ${q.monthCount} 月`);
  console.log('  組頭', JSON.stringify(s2.groups));
  console.log('  表一首月', JSON.stringify(s1.months[0]).slice(0, 140));
  console.log('  表一末月', JSON.stringify(s1.months[s1.months.length - 1]).slice(0, 140));
  console.log('  表二首月', JSON.stringify(s2.months[0]).slice(0, 140));
  console.log('  表二末月', JSON.stringify(s2.months[s2.months.length - 1]).slice(0, 140));
  console.log('  表二年月序', s2.months.map((mm) => `${1 - mm.y}/${mm.m}`).join(' '));
}

const out = {
  note: '《史記》年表（維基文庫，CC BY-SA 4.0）：十二諸侯年表（前841–前477）、六國年表（前476–前207）、秦楚之際月表（前209–前202）。年份為公元前紀年，換算天文年 y=1−BCE；年表以正月所在西曆年為年標籤，歲首十月屬前一西曆年。月表分二表原樣保存：表二年月名依行序推定（首年以正月起，餘年以十月起，多出者為後九月）。',
  tables: { zhuhou: z, liuguo: l, qinchu: q },
};
fs.writeFileSync(OUT, JSON.stringify(out));
console.log(`wrote ${OUT}: ${(fs.statSync(OUT).size / 1024).toFixed(0)} KB`);
console.log('sample 841:', JSON.stringify(z.rows[0]).slice(0, 300));
console.log('sample 476:', JSON.stringify(l.rows[0]).slice(0, 300));
const allQ = [...q.sections[0].months, ...q.sections[1].months];
const firstHan = allQ.find((mm) => mm.astro === -206 && mm.mIdx === 10);
console.log('漢元年十月:', JSON.stringify(firstHan).slice(0, 300));
const noIdx = allQ.filter((mm) => mm.mIdx === null).length;
console.log(`月序缺漏: ${noIdx} 行`);
