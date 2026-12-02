// 生成前221–前105年朔閏表（秦漢古曆復原層；首月為秦王政廿六年十月＝前222年10月31日）
// 秦（前222.10–前207.9，秦王政廿六年十月起）：李忠林 2012 復原法（HanZhuanXu，顓頊曆系）
// 漢（前206–前105）：陳垣《二十史朔閏表》所據殷曆（古六曆 Yin 算法）
// 前105 起沿用張培瑜表（src/data/shuorun.json，由 ytliu0/ChineseCalendar 整理）
// 用法：ELECTRON_RUN_AS_NODE=1 Qoder.exe scripts/build_calendar_ext.mjs
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CAL_DIR = path.join(REPO, 'scripts/cache/calendar');
const OUT = path.join(REPO, 'src/data/shuorun_ancient.json');

const ctx = { console };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(CAL_DIR, 'ancientCalendars.js'), 'utf8'), ctx);

function jdnFromJulian(y, m, d) {
  const a = Math.floor((14 - m) / 12);
  const yy = y + 4800 - a;
  const mm = m + 12 * a - 3;
  return d + Math.floor((153 * mm + 2) / 5) + 365 * yy + Math.floor(yy / 4) - 32083;
}
const GAN = '甲乙丙丁戊己庚辛壬癸';
const ZHI = '子丑寅卯辰巳午未申酉戌亥';
const gz = (jdn) => { const i = ((jdn + 49) % 60 + 60) % 60; return GAN[i % 10] + ZHI[i % 12]; };
function julianFromJdn(jdn) {
  const b = Math.floor((4 * (jdn + 32082) + 3) / 1461);
  const c = jdn + 32082 - Math.floor(1461 * b / 4);
  const d = Math.floor((5 * c + 2) / 153);
  return { y: b - 4800 + Math.floor(d / 10), m: d + 3 - 12 * Math.floor(d / 10), d: c - Math.floor((153 * d + 2) / 5) + 1 };
}
const jl = (jdn) => { const t = julianFromJdn(jdn); return `${t.y}/${t.m}/${t.d}`; };

// ── 紀年表（label 年 = 正月所在儒略年）──
const ERAS = [
  // [起始label前年數（負=前）, 結束, 朝代/帝, 年號, 元年年數…]
];
function eraLabel(y) {
  // y: astronomical; L = 1-y = 正月所在 BCE 年；本行十月 = L+1 年十月
  // 史記月表互證：陳涉起兵二世元年七月（前209.7）落於 L=209 歲年；趙高弒二世三年八月（前207.8）落於 L=207 歲年
  const L = 1 - y;
  const qin = [
    [221, 210, '秦王政', (L) => 246 - L + 1], // L=221 廿六年（前222.10起），L=210 卅七年
    [209, 207, '秦二世', (L) => 209 - L + 1], // L=209 元年，L=207 三年（前207.9止）
  ];
  for (const [a, b, name, fn] of qin) if (L <= a && L >= b) return { ruler: name, n: fn(L) };
  if (L <= 206 && L >= 195) return { ruler: '漢高祖', n: 206 - L + 1 };
  if (L <= 194 && L >= 188) return { ruler: '漢惠帝', n: 194 - L + 1 };
  if (L <= 187 && L >= 180) return { ruler: '漢高后', n: 187 - L + 1 };
  if (L <= 179 && L >= 164) return { ruler: '漢文帝前元', n: 179 - L + 1 };
  if (L <= 163 && L >= 157) return { ruler: '漢文帝後元', n: 163 - L + 1 };
  if (L <= 156 && L >= 150) return { ruler: '漢景帝前元', n: 156 - L + 1 };
  if (L <= 149 && L >= 144) return { ruler: '漢景帝中元', n: 149 - L + 1 };
  if (L <= 143 && L >= 141) return { ruler: '漢景帝後元', n: 143 - L + 1 };
  const wudi = [
    [140, 135, '建元'], [134, 129, '元光'], [128, 123, '元朔'],
    [122, 117, '元狩'], [116, 111, '元鼎'], [110, 105, '元封'], [104, 101, '太初'],
  ];
  for (const [a, b, name] of wudi) if (L <= a && L >= b) return { ruler: `漢武帝${name}`, n: a - L + 1 };
  return null;
}
const CN_NUM = ['元', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二', '十三', '十四', '十五', '十六', '十七', '十八', '十九', '二十', '二十一', '二十二', '二十三', '二十四', '二十五', '二十六', '二十七', '二十八', '二十九', '三十', '三十一', '三十二', '三十三', '三十四', '三十五', '三十六', '三十七'];
const cn = (n) => CN_NUM[n - 1] || String(n);
const MONTH_LABEL = { 10: '十月', 11: '十一月', 12: '十二月' };
const monthLabel = (m, leap) => (leap ? '閏' : '') + (MONTH_LABEL[m] || `${['正', '二', '三', '四', '五', '六', '七', '八', '九'][m - 1]}月`);

// ── 秦層：HanZhuanXu，row y = 十月..九月(+後九月)，月序 10,11,12,1..9[,後9] ──
function qinRow(y) {
  const r = ctx.HanZhuanXu(y, 0);
  const n = 12 + (r.cmonthDate[12] === 0 ? 0 : 1); // 返回固定13元素，無閏時[12]=0
  const months = [];
  for (let i = 0; i < n; i += 1) {
    const start = r.cmonthDate[i];
    let m, leap;
    if (i < 3) { m = 10 + i; leap = false; }
    else if (i < 12) { m = i - 2; leap = false; }
    else { m = 9; leap = true; } // 後九月
    months.push([start, 0, m, leap ? 1 : 0]);
  }
  // 末月（九月/後九月）日數取下一行首月之朔，避免 1 日之隙
  const nextFirst = ctx.HanZhuanXu(y + 1, 0).cmonthDate[0];
  for (let i = 0; i < months.length; i += 1) {
    months[i][1] = (i < months.length - 1 ? months[i + 1][0] : nextFirst) - months[i][0];
  }
  return months;
}

// ── 漢層：殷曆 Yin，row y = 十月..九月(+閏十一月 等)，由 Yin(y+1) m11,m12[,m13] + Yin(y) m1..m10 ──
function yinRow(y) {
  const a = ctx.guliuli_calendar_cmonth('Yin', y - 1, 0); // 十月=亥月，起於 astro y-1 之秋
  const b = ctx.guliuli_calendar_cmonth('Yin', y, 0);
  const months = [];
  months.push([a.cmonthDate[10], 0, 10, 0]); // 亥月 = 十月
  months.push([a.cmonthDate[11], 0, 11, 0]); // 子月 = 十一月
  if (a.cmonthDate.length === 13) months.push([a.cmonthDate[12], 0, 11, 1]); // 殷曆閏在歲末（子月後）
  for (let i = 0; i < 10; i += 1) {
    const m = i === 0 ? 12 : i; // 丑=十二月, 寅=正月, ..., 戌=九月
    months.push([b.cmonthDate[i], 0, m, 0]);
  }
  months.sort((p, q) => p[0] - q[0]);
  // 末月（九月）日數取 Yin(y) m11（十月）之朔，與下一行首月相接
  const nextFirst = b.cmonthDate[10];
  for (let i = 0; i < months.length; i += 1) {
    months[i][1] = (i < months.length - 1 ? months[i + 1][0] : nextFirst) - months[i][0];
  }
  return months;
}

// ── 組裝 ──
const rows = [];
for (let y = -220; y <= -206; y += 1) rows.push({ y, src: 'hzx', months: qinRow(y) });
for (let y = -205; y <= -104; y += 1) rows.push({ y, src: 'yin', months: yinRow(y) });

// 接縫一：秦→漢。漢元年十月 = Yin(-206) m11（應與 HZX(-205) 首月相同）
const hanStart = ctx.guliuli_calendar_cmonth('Yin', -206, 0).cmonthDate[10];
// 接縫二：漢→張培瑜。TPY 首行 -104 首月
const tpyRows = JSON.parse(fs.readFileSync(path.join(REPO, 'src/data/shuorun.json'), 'utf8'));
function hybdridJdnOfDec31(y) { return jdnFromJulian(y, 12, 31); }
const tpyFirst = hybdridJdnOfDec31(tpyRows[0][0] - 1) + tpyRows[0][1];

const flat = [];
for (const row of rows) {
  const e = eraLabel(row.y);
  const label = e ? `${e.ruler}${cn(e.n)}年` : '';
  for (const [start, days, m, leap] of row.months) {
    if (start >= tpyFirst) continue;
    if (row.src === 'hzx' && start >= hanStart) continue; // 秦曆尾越入漢層者剔
    let d = days;
    if (start < tpyFirst && start + d > tpyFirst) d = tpyFirst - start;
    if (start < hanStart && start + d > hanStart) d = hanStart - start; // 秦層尾月截斷
    if (d <= 0) continue;
    flat.push({ start, days: d, y: row.y, label, src: row.src, m, leap });
  }
}
flat.sort((a, b) => a.start - b.start);
// 去重：若同一起點保留先出現（秦層優先於漢層重疊區）
const seen = new Set();
const months = [];
for (const it of flat) {
  if (seen.has(it.start)) continue;
  seen.add(it.start);
  months.push(it);
}
// 首月與次月間若重疊（不同層月界差幾日），把前月截短至後月開始
for (let i = 0; i < months.length - 1; i += 1) {
  const end = months[i].start + months[i].days;
  if (end > months[i + 1].start) months[i].days = months[i + 1].start - months[i].start;
}
// 接縫殘月（<10 日）併入前月，避免出現「一日之月」
const tail = months[months.length - 1];
if (tail && tail.days < 10 && months.length > 1 && tail.start + tail.days === tpyFirst) {
  months.pop();
  months[months.length - 1].days = tpyFirst - months[months.length - 1].start;
}
// 完整性核查：月長 28–31 日、無縫無疊
for (let i = 0; i < months.length; i += 1) {
  const it = months[i];
  if (it.days < 28 || it.days > 31) console.log(`  ! 異常月長 ${jl(it.start)} ${monthLabel(it.m, it.leap)} ${it.days}日 (${it.label})`);
  if (i < months.length - 1 && it.start + it.days !== months[i + 1].start) console.log(`  ! 月隙 ${jl(it.start + it.days)} → ${jl(months[i + 1].start)}`);
}

// ── 校驗：出土簡牘復原對照（漢初月朔考索，前206–前202 十月起）──
const EXPECT = {
  '-205': [['丁亥', '大'], ['丁巳', '小'], ['丙戌', '大'], ['丙辰', '小'], ['乙酉', '大'], ['乙卯', '小'], ['甲申', '大'], ['甲寅', '小'], ['癸未', '大'], ['癸丑', '小'], ['壬午', '大'], ['壬子', '大']],
  '-204': [['壬午', '小'], ['辛亥', '大'], ['辛巳', '小'], ['庚戌', '大'], ['庚辰', '小'], ['己酉', '大'], ['己卯', '小'], ['戊申', '大'], ['戊寅', '小'], ['丁未', '大'], ['丁丑', '小'], ['丙午', '大'], ['丙子', '小']],
  '-203': [['乙巳', '大'], ['乙亥', '小'], ['甲辰', '大'], ['甲戌', '大'], ['甲辰', '小'], ['癸酉', '大'], ['癸卯', '小'], ['壬申', '大'], ['壬寅', '小'], ['辛未', '大'], ['辛丑', '小'], ['庚午', '大']],
  '-202': [['庚子', '小'], ['己巳', '大'], ['己亥', '小'], ['戊辰', '大'], ['戊戌', '小'], ['丁卯', '大'], ['丁酉', '大'], ['丙寅', '小'], ['乙未', '大'], ['乙丑', '小'], ['甲午', '大'], ['甲子', '小'], ['癸巳', '大']],
  '-201': [['甲午', '大'], ['甲子', '小'], ['癸巳', '大'], ['癸亥', '小'], ['壬辰', '大'], ['壬戌', '小'], ['辛卯', '大'], ['辛酉', '小'], ['庚寅', '大'], ['庚申', '小'], ['己丑', '大'], ['己未', '大'], ['戊子', '小']],
};
let hit = 0, tot = 0;
for (const [ys, exp] of Object.entries(EXPECT)) {
  const row = rows.find((r) => r.y === Number(ys));
  exp.forEach(([eg, esz], i) => {
    const mm = row.months[i];
    if (!mm) return;
    tot += 1;
    const okGz = gz(mm[0]) === eg;
    const okSz = (mm[1] >= 30) === (esz === '大');
    if (okGz) hit += 1;
    if (i < 3) console.log(`  cmp y=${ys} m${i + 1} ${monthLabel(mm[2], mm[3])} 古曆=${gz(mm[0])}${mm[1] >= 30 ? '大' : '小'} 簡牘=${eg}${esz} ${okGz ? '✓' : '✗干支'}${okSz ? '' : '✗大小'}`);
  });
}
console.log(`\n簡牘對照：干支合 ${hit}/${tot}`);

const out = {
  note: '秦漢古曆朔閏復原層（秦王政廿六年十月＝前222年10月31日起，至前105）。秦：李忠林2012三分段四分術復原（HanZhuanXu，顓頊曆系）；漢高帝元年至元封六年：陳垣《二十史朔閏表》所據殷曆推算（歲首十月，閏在歲末）。存疑：1972年銀雀山漢簡出土後，學界認為漢初實曆近顓頊而非殷曆；本層與出土簡牘復原表（《漢初月朔考索》）逐月比對，干支合42/62，不合者多差一日，閏月位置亦異（殷曆閏十一月 vs 實曆後九月），故漢初朔閏二說並存，覽者自行斟酌。前105年正月（庚子）起銜接張培瑜表（shuorun.json）：該處殷曆十二月（己亥2/4）與張表正月（庚子2/5）月界僅差一日，殘月併入前月。',
  sources: {
    hzx: '李忠林《秦至漢初(前246至前104)曆法研究》(2012) 復原；與里耶、周家台等秦簡曆日相合；存疑',
    yin: '陳垣《二十史朔閏表》漢未改曆前所用殷曆（古六曆）推算；與出土簡牘有±1日及閏位之差，存疑',
    tpy: '張培瑜《三千五百年曆日天象》復原表，經 ytliu0/ChineseCalendar (GPL-3.0) 整理',
  },
  months: months.map((it) => [it.start, it.days, it.y, it.m, it.leap, it.src === 'hzx' ? 0 : 1, it.label]),
};
fs.writeFileSync(OUT, JSON.stringify(out));
console.log(`\nwrote ${OUT}: ${months.length} months, ${(fs.statSync(OUT).size / 1024).toFixed(0)} KB`);
console.log('first', jl(months[0].start), months[0].label, monthLabel(months[0].m, months[0].leap), gz(months[0].start));
const last = months[months.length - 1];
console.log('last ', jl(last.start), last.label, monthLabel(last.m, last.leap), 'days', last.days, '| tpyFirst', jl(tpyFirst));
// 抽樣
for (const probe of ['-205-10', '-104-2']) {}
const p1 = months.find((m) => m.y === -205 && m.m === 10 && !m.leap);
console.log('漢元年十月', gz(p1.start), jl(p1.start));
const p2 = tpyRows[0];
console.log('TPY row-104 first', jl(tpyFirst), gz(tpyFirst), 'months', tpyRows[0].length - 3);
