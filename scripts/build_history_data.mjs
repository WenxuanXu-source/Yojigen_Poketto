// Build 朔閏表 dataset (src/data/shuorun.json) and 資治通鑑 event buckets (public/data/zztj/).
// Inputs:
//   1. calendarData.js from https://github.com/ytliu0/ChineseCalendar (GPL-3.0)
//      month-start table covers astronomical year -104..2200 (= 前105..2200), based on
//      張培瑜《三千五百年曆日天象》/陳垣《二十史朔閏表》整理，見 repo 說明。
//   2. 資治通鑑 wikitext, one file per 卷 (vol001.txt..vol294.txt), from zh.wikisource
//      (CC BY-SA 4.0). Fetch via MediaWiki action=query&prop=revisions&rvprop=content.
// Usage: node build_history_data.mjs <calendarData.js> <zztjDir> <repoRoot>

import fs from 'node:fs';
import path from 'node:path';

const [, , calDataPath, zztjDir, repoRoot] = process.argv;
if (!calDataPath || !zztjDir || !repoRoot) {
  console.error('usage: node build_history_data.mjs <calendarData.js> <zztjDir> <repoRoot>');
  process.exit(1);
}

/* ---------- JDN helpers (hybrid Julian/Gregorian, constant offset irrelevant for diffs but needed absolute) ---------- */
function jdnJulian(y, m, d) {
  const a = Math.floor((14 - m) / 12), yy = y + 4800 - a, mm = m + 12 * a - 3;
  return d + Math.floor((153 * mm + 2) / 5) + 365 * yy + Math.floor(yy / 4) - 32083;
}
function jdnGregorian(y, m, d) {
  const a = Math.floor((14 - m) / 12), yy = y + 4800 - a, mm = m + 12 * a - 3;
  return d + Math.floor((153 * mm + 2) / 5) + 365 * yy + Math.floor(yy / 4) - Math.floor(yy / 100) + Math.floor(yy / 400) - 32045;
}
function jdnHybrid(y, m, d) {
  if (y > 1582 || (y === 1582 && (m > 10 || (m === 10 && d >= 15)))) return jdnGregorian(y, m, d);
  return jdnJulian(y, m, d);
}
const GANZHI_OFFSET = 49; // ganzhiIndex = (jdn + 49) % 60, 0 = 甲子; validated vs lunar-typescript (2024-02-10 甲辰) and 資治通鑑 元和元年正月丙寅朔

/* ---------- calendar table ---------- */
const calSrc = fs.readFileSync(calDataPath, 'utf8');
const { ChineseToGregorian } = new Function(calSrc + '\nreturn {ChineseToGregorian};')();
const rowsAll = ChineseToGregorian();
const rows = rowsAll.filter((r) => r[0] >= -104);
const rowByYear = new Map(rows.map((r) => [r[0], r]));

function yearMonths(y) {
  const row = rowByYear.get(y);
  if (!row) return null;
  const jdn0 = jdnHybrid(y - 1, 12, 31);
  const list = [];
  for (let m = 1; m <= 12; m += 1) list.push({ m, leap: false, start: jdn0 + row[m], days: 0 });
  if (row[13]) list.push({ m: row[14], leap: true, start: jdn0 + row[13], days: 0 });
  list.sort((a, b) => a.start - b.start);
  const yearDays = row[15];
  const last = list[list.length - 1];
  for (let i = 0; i < list.length; i += 1) list[i].days = (i < list.length - 1 ? list[i + 1].start : last.start + (yearDays - (last.start - list[0].start))) - list[i].start;
  return list;
}

/* ---------- chinese numerals ---------- */
const DIGITS = { '〇': 0, '零': 0, '一': 1, '二': 2, '三': 3, '四': 4, '五': 5, '六': 6, '七': 7, '八': 8, '九': 9 };
function chineseNumber(s) {
  const ascii = s.replace(/[０-９]/g, (c) => '０１２３４５６７８９'.indexOf(c));
  if (/^[0-9]+$/.test(ascii)) return parseInt(ascii, 10);
  if (/[十百千]/.test(ascii)) {
    let total = 0, num = 0;
    for (const c of ascii) {
      if (c === '十') { total += (num || 1) * 10; num = 0; }
      else if (c === '百') { total += (num || 1) * 100; num = 0; }
      else if (c === '千') { total += (num || 1) * 1000; num = 0; }
      else if (DIGITS[c] !== undefined) num = DIGITS[c];
      else if (/[0-9]/.test(c)) num = parseInt(c, 10);
      else return NaN;
    }
    return total + num;
  }
  let v = 0;
  for (const c of ascii) {
    if (DIGITS[c] === undefined) return NaN;
    v = v * 10 + DIGITS[c];
  }
  return v;
}

/* ---------- wikitext cleaning ---------- */
function stripInline(t) {
  return t
    .replace(/<ref[^>]*\/>/g, '')
    .replace(/<ref[^>]*>[\s\S]*?<\/ref>/g, '')
    .replace(/\{\{\*\|([^{}]*)\}\}/g, '$1')
    .replace(/\{\{[^{}]*\}\}/g, '')
    .replace(/\{\{[^{}]*\}\}/g, '')
    .replace(/-\{([^{}]*)\}-/g, '$1')
    .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1')
    .replace(/''+/g, '')
    .replace(/<BR\s*\/?>/gi, '\n')
    .replace(/__TOC__/g, '')
    .trim();
}

const GZ = '[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]';
const YEAR_RE = new RegExp('(' + GZ + ')\\s*[，,、]?\\s*(公元前|西元前|公元|西元|前)\\s*([0-9０-９〇零一二三四五六七八九十百千]+)\\s*年');
const MONTH_SPLIT = /((?:春|夏|秋|冬)?[，,]?\s*(?:閏(?:[一二三四五六七八九十]{1,2})?月|正月|十一月|十二月|十月|二月|三月|四月|五月|六月|七月|八月|九月))/g;
const SEASON_OF = { '春': 1, '夏': 4, '秋': 7, '冬': 10 };

function parseMonthLabel(raw) {
  const s = raw.replace(/[，,]/g, '').trim();
  const season = '春夏秋冬'.includes(s[0]) ? s[0] : '';
  const rest = season ? s.slice(1) : s;
  const label = raw.trim();
  const num = (text) => (text === '正' ? 1 : chineseNumber(text));
  if (rest === '閏月') return { leap: true, month: 0, label, season };
  const mm = rest.match(/^閏(正|[一二三四五六七八九十]{1,2})月$/);
  const m = rest.match(/^(正|[一二三四五六七八九十]{1,2})月$/);
  if (mm) return { leap: true, month: num(mm[1]), label, season };
  if (m) return { leap: false, month: num(m[1]), label, season };
  return null;
}

/* ---------- volume parsing ---------- */
const volumes = [];
for (let i = 1; i <= 294; i += 1) {
  const f = path.join(zztjDir, 'vol' + String(i).padStart(3, '0') + '.txt');
  if (!fs.existsSync(f)) continue;
  const raw = fs.readFileSync(f, 'utf8');
  const sectionMatch = raw.match(/\|\s*section\s*=\s*([^\n|]+)/);
  const jiMatch = raw.match(/【([^】]{2,12}紀[一二三四五六七八九十百]+)】/);
  let volTitle = sectionMatch ? sectionMatch[1].trim() : '';
  volTitle = volTitle.replace(/[巻卷]\s*/g, '卷'); // 巻 variant
  if (!/紀/.test(volTitle) && jiMatch) volTitle = jiMatch[1];
  volumes.push({ i, title: volTitle || '卷' + i, raw });
}

let events = [];
let stats = { yearHeaders: 0, volNoYear: 0, shuoChecks: 0, shuoMatch: 0, shuoMiss: [], leapMismatch: 0, approxEvents: 0 };
const seenTexts = new Set();

for (const vol of volumes) {
  const lines = vol.raw.split('\n');
  let ctx = null; // { yearAstro, era, ganzhi, yearLabel, emperor, monthCtx }
  let emperor = '';
  let volHeaderCount = 0;

  for (let li = 0; li < lines.length; li += 1) {
    let line = lines[li];
    // skip multi-line header2 template
    if (/^\s*\{\{header2/i.test(line)) {
      while (li < lines.length && !lines[li].includes('}}')) li += 1;
      continue;
    }
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (/^\{\{|^\}\}|^\|/.test(trimmed)) continue;
    if (/^__TOC__$/.test(trimmed)) continue;
    if (/^<references|^<\/?div|^<\/?noinclude/i.test(trimmed)) continue;
    if (/^\[\[(資治通鑑|Category:|分類:)/.test(trimmed)) continue;
    if (/^\{\{DEFAULTSORT/i.test(trimmed)) continue;
    if (/^第[一二三四五六七八九十百零〇0-9]+[巻卷]/.test(trimmed)) continue;
    if (/^={1}[^=]/.test(trimmed) && !/^={2}/.test(trimmed)) continue; // level-1 series header e.g. =周紀三=
    if (/^【[^】]*紀[一二三四五六七八九十百]+】/.test(trimmed)) continue;
    if (/^'''?起.*盡.*凡/.test(trimmed) || /^起.*盡.*凡[^。]*。$/.test(trimmed)) continue;

    // year header detection (strip = signs, ◎, inline templates first)
    const headerProbe = stripInline(trimmed).replace(/^=+|=+$/g, '').replace(/^◎\s*/, '').trim();
    const ym = headerProbe.match(YEAR_RE);
    if (ym && headerProbe.length < 90 && !/^'''\d/.test(trimmed)) {
      const gz = ym[1];
      const prefix = ym[2] || '';
      const num = chineseNumber(ym[3]);
      if (!Number.isNaN(num)) {
        const bce = prefix.includes('前');
        const westYear = bce ? 1 - num : num; // astronomical year: 前109 -> -108
        let era = headerProbe.slice(0, ym.index).replace(/[（(〔\[「『\s]+$/g, '').trim();
        if (!era) era = headerProbe.slice(0, ym.index).trim();
        // emperor context: level-2 header without year info
        ctx = { yearAstro: westYear, era, ganzhi: gz, yearLabel: headerProbe, monthCtx: null };
        volHeaderCount += 1;
        stats.yearHeaders += 1;
        continue;
      }
    }
    // emperor/context header e.g. ==世宗孝武皇帝下之上==
    const em = trimmed.match(/^==\s*([^=（(]{2,40})\s*==$/);
    if (em) { emperor = em[1].trim(); continue; }
    if (ctx && emperor) ctx.emperor = emperor;

    if (!ctx) continue;

    // clean the content line
    let content = stripInline(trimmed)
      .replace(/^'''\d+'''\s*[　\s]*/g, '')
      .replace(/^\d+[　\s]+(?=[^\d])/, '')
      .replace(/^[:：]+\s*/, '')
      .replace(/^[◆◎]\s*/g, '')
      .trim();
    if (!content || content.length < 2) continue;

    // split by month markers: marker pieces own the text that follows until the next marker.
    // A marker only counts at line start or after sentence punctuation, so quotes like
    // 「其以十月為歲首」 do not hijack the month context.
    let lastIndex = 0;
    let m;
    MONTH_SPLIT.lastIndex = 0;
    const pieces = [];
    const BOUNDARY = '。！？；：」』）)…';
    while ((m = MONTH_SPLIT.exec(content)) !== null) {
      if (m.index > 0 && !BOUNDARY.includes(content[m.index - 1])) continue;
      if (m.index > lastIndex) pieces.push({ text: content.slice(lastIndex, m.index).trim(), marker: null });
      pieces.push({ text: '', marker: m[1] });
      lastIndex = m.index + m[1].length;
    }
    if (lastIndex < content.length) pieces.push({ text: content.slice(lastIndex).trim(), marker: null });
    for (let p = pieces.length - 2; p >= 0; p -= 1) {
      if (pieces[p].marker && !pieces[p + 1].marker) {
        pieces[p].text = (pieces[p].text + pieces[p + 1].text).trim();
        pieces.splice(p + 1, 1);
      }
    }
    const chunks = [];
    for (const piece of pieces) {
      let monthCtx = ctx.monthCtx;
      if (piece.marker) {
        const pm = parseMonthLabel(piece.marker);
        if (pm) { monthCtx = pm; ctx.monthCtx = pm; }
      }
      const text = piece.text.replace(/^[，,、。；：]+/, '').trim();
      if (!text || text.length < 2) continue;
      if (/^(CATEGORY|Category):/i.test(text)) continue;
      if (/^[（(〔\[]?見上[）)〕\]]?。?$/.test(text)) continue;
      chunks.push({ text, monthCtx });
    }

    for (const chunk of chunks) {
      const { text, monthCtx } = chunk;
      const key = ctx.yearAstro + '\u0000' + (monthCtx ? monthCtx.label : '') + '\u0000' + text;
      if (seenTexts.has(key)) continue;
      seenTexts.add(key);
      let s = 0, e = 0, approx = 0;
      const months = yearMonths(ctx.yearAstro);
      if (months) {
        if (monthCtx && monthCtx.month > 0) {
          let entry = months.find((it) => it.m === monthCtx.month && it.leap === monthCtx.leap);
          if (!entry) entry = months.find((it) => it.m === monthCtx.month && !it.leap);
          if (!entry) entry = months.find((it) => it.leap);
          if (entry && monthCtx.leap && !entry.leap) stats.leapMismatch += 1;
          if (entry) { s = entry.start; e = entry.start + entry.days - 1; }
        } else if (monthCtx && monthCtx.season) {
          const startM = months.find((it) => it.m === SEASON_OF[monthCtx.season] && !it.leap) || months[0];
          const endM = months.filter((it) => !it.leap && it.m >= SEASON_OF[monthCtx.season] && it.m < SEASON_OF[monthCtx.season] + 3).slice(-1)[0] || months[months.length - 1];
          s = startM.start;
          e = endM.start + endM.days - 1;
        } else {
          s = months[0].start;
          e = months[months.length - 1].start + months[months.length - 1].days - 1;
        }
        // shuo ganzhi validation: "X朔" in text near marker
        const shuo = text.match(new RegExp('(' + GZ + ')朔'));
        if (shuo && monthCtx && monthCtx.month > 0) {
          const entry = months.find((it) => it.m === monthCtx.month && (!monthCtx.leap || it.leap));
          if (entry) {
            stats.shuoChecks += 1;
            const idx = ((entry.start + GANZHI_OFFSET) % 60 + 60) % 60;
            const label = '甲乙丙丁戊己庚辛壬癸'[idx % 10] + '子丑寅卯辰巳午未申酉戌亥'[idx % 12];
            if (label === shuo[1]) stats.shuoMatch += 1;
            else if (stats.shuoMiss.length < 12) stats.shuoMiss.push(`${ctx.ganzhi} ${ctx.era} ${monthCtx.label}: text says ${shuo[1]}朔, table says ${label}`);
          }
        }
      } else {
        // before table coverage (前106年以前): approximate to the whole Julian year
        s = jdnJulian(ctx.yearAstro, 1, 1);
        e = jdnJulian(ctx.yearAstro, 12, 31);
        approx = 1;
        stats.approxEvents += 1;
      }
      events.push({
        s, e,
        v: vol.i,
        era: ctx.era,
        y: ctx.yearAstro > 0 ? String(ctx.yearAstro) : '前' + (1 - ctx.yearAstro),
        gz: ctx.ganzhi,
        ml: monthCtx && monthCtx.label ? monthCtx.label.replace(/^[，,]/, '') : '',
        a: approx ? 1 : 0,
        t: text,
      });
    }
  }
  if (volHeaderCount === 0) { stats.volNoYear += 1; console.log('NO_YEAR_HEADERS vol' + vol.i, vol.title); }
}

console.log('events:', events.length, JSON.stringify({ ...stats, shuoMiss: undefined }));
console.log('shuo anchor checks:', stats.shuoChecks, 'match:', stats.shuoMatch, 'miss:', stats.shuoMiss.length);
for (const miss of stats.shuoMiss) console.log('  MISS', miss);

/* ---------- write shuorun table ---------- */
const outDataDir = path.join(repoRoot, 'src', 'data');
fs.mkdirSync(outDataDir, { recursive: true });
fs.writeFileSync(path.join(outDataDir, 'shuorun.json'), JSON.stringify(rows));

/* ---------- write event buckets ---------- */
const MIN_JDN = Math.min(...events.map((ev) => ev.s));
const MAX_JDN = Math.max(...events.map((ev) => ev.e));
const SPAN = 3653; // ~10 Julian years per bucket
const bucketOf = (jdn) => Math.floor((jdn - MIN_JDN) / SPAN);
const buckets = new Map();
for (const ev of events) {
  const b = bucketOf(ev.s);
  if (!buckets.has(b)) buckets.set(b, []);
  buckets.get(b).push(ev);
}
const outCorpus = path.join(repoRoot, 'public', 'data', 'zztj');
fs.mkdirSync(outCorpus, { recursive: true });
for (const [b, list] of buckets) {
  list.sort((x, y2) => x.s - y2.s);
  fs.writeFileSync(path.join(outCorpus, 'b' + b + '.json'), JSON.stringify(list));
}
const vols = Object.fromEntries(volumes.map((v) => [v.i, v.title]));
fs.writeFileSync(path.join(outCorpus, 'meta.json'), JSON.stringify({ min: MIN_JDN, span: SPAN, buckets: buckets.size, vols }));
fs.writeFileSync(path.join(outCorpus, 'NOTICE.txt'), [
  '資治通鑑史事文本：維基文庫（zh.wikisource.org），CC BY-SA 4.0；原文為公有領域。',
  '朔閏曆表：整理自 ytliu0/ChineseCalendar（GitHub，GPL-3.0），其資料源於張培瑜《三千五百年曆日天象》、陳垣《二十史朔閏表》等研究著作。',
  '本目錄 JSON 為建置產物，由 scripts/build_history_data.mjs 生成。',
].join('\n'));

console.log('buckets:', buckets.size, 'jdn range:', MIN_JDN, MAX_JDN);
let totalBytes = 0;
for (const [b, list] of buckets) {
  totalBytes += fs.statSync(path.join(outCorpus, 'b' + b + '.json')).size;
}
console.log('bucket bytes total:', (totalBytes / 1024).toFixed(0) + 'KB', 'avg', (totalBytes / buckets.size / 1024).toFixed(1) + 'KB');
console.log('shuorun.json bytes:', (fs.statSync(path.join(outDataDir, 'shuorun.json')).size / 1024).toFixed(0) + 'KB');
