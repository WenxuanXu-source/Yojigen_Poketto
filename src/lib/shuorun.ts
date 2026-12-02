import rowsJson from '../data/shuorun.json';
import ancientJson from '../data/shuorun_ancient.json';

export const CAL_MIN_YEAR = -220; // 秦王政二十六年（前221），古曆層起始
export const CAL_MAX_YEAR = 2200;

export type CalSource = 'hzx' | 'yin' | 'tpy';

interface AncientFile {
  note: string;
  sources: Record<string, string>;
  months: [number, number, number, number, number, number, string][];
}

const ancient = ancientJson as unknown as AncientFile;
export const ANCIENT_NOTE = ancient.note;
export const ANCIENT_SOURCES = ancient.sources;

// [startJdn, days, rowYear, month, leap, src(0=hzx 秦 1=yin 漢), eraLabel]
const ANCIENT: AncientFile['months'] = ancient.months;
const ANCIENT_BY_YEAR = new Map<number, AncientFile['months']>();
for (const m of ANCIENT) {
  let list = ANCIENT_BY_YEAR.get(m[2]);
  if (!list) {
    list = [];
    ANCIENT_BY_YEAR.set(m[2], list);
  }
  list.push(m);
}

const GAN = '甲乙丙丁戊己庚辛壬癸';
const ZHI = '子丑寅卯辰巳午未申酉戌亥';
const MONTH_NAMES = ['正', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二'];
const GANZHI_OFFSET = 49; // ganzhiIndex(jdn) = (jdn + 49) % 60, 0 = 甲子

export function jdnFromJulian(y: number, m: number, d: number): number {
  const a = Math.floor((14 - m) / 12);
  const yy = y + 4800 - a;
  const mm = m + 12 * a - 3;
  return d + Math.floor((153 * mm + 2) / 5) + 365 * yy + Math.floor(yy / 4) - 32083;
}

export function jdnFromGregorian(y: number, m: number, d: number): number {
  const a = Math.floor((14 - m) / 12);
  const yy = y + 4800 - a;
  const mm = m + 12 * a - 3;
  return d + Math.floor((153 * mm + 2) / 5) + 365 * yy + Math.floor(yy / 4) - Math.floor(yy / 100) + Math.floor(yy / 400) - 32045;
}

export interface CalendarDate { y: number; m: number; d: number }

export function julianFromJdn(jdn: number): CalendarDate {
  const b = Math.floor((4 * (jdn + 32082) + 3) / 1461);
  const c = jdn + 32082 - Math.floor(1461 * b / 4);
  const d = Math.floor((5 * c + 2) / 153);
  return {
    y: b - 4800 + Math.floor(d / 10),
    m: d + 3 - 12 * Math.floor(d / 10),
    d: c - Math.floor((153 * d + 2) / 5) + 1,
  };
}

export function gregorianFromJdn(jdn: number): CalendarDate {
  const a = jdn + 32044;
  const b = Math.floor((4 * a + 3) / 146097);
  const c = a - Math.floor(146097 * b / 4);
  const d = Math.floor((4 * c + 3) / 1461);
  const e = c - Math.floor(1461 * d / 4);
  const m = Math.floor((5 * e + 2) / 153);
  return {
    y: 100 * b + d - 4800 + Math.floor(m / 10),
    m: m + 3 - 12 * Math.floor(m / 10),
    d: e - Math.floor((153 * m + 2) / 5) + 1,
  };
}

export const GREGORIAN_SWITCH_JDN = 2299161; // 1582-10-15

export function ganzhiOfJdn(jdn: number): string {
  const i = ((jdn + GANZHI_OFFSET) % 60 + 60) % 60;
  return GAN[i % 10] + ZHI[i % 12];
}

export function ganzhiIndexOfJdn(jdn: number): number {
  return ((jdn + GANZHI_OFFSET) % 60 + 60) % 60;
}

export function ganzhiName(index: number): string {
  const i = ((index % 60) + 60) % 60;
  return GAN[i % 10] + ZHI[i % 12];
}

export function ganzhiIndexFromName(name: string): number {
  if (name.length !== 2) return -1;
  const g = GAN.indexOf(name[0]);
  const z = ZHI.indexOf(name[1]);
  if (g < 0 || z < 0) return -1;
  for (let i = 0; i < 60; i += 1) {
    if (i % 10 === g && i % 12 === z) return i;
  }
  return -1;
}

export function yearGanzhi(astroYear: number): string {
  return ganzhiName(((astroYear - 4) % 60 + 60) % 60);
}

export function yearZodiac(astroYear: number): string {
  const branch = ((astroYear - 4) % 12 + 12) % 12;
  return '鼠牛虎兔龍蛇馬羊猴雞狗豬'[branch];
}

export function astroYearLabel(y: number): string {
  return y > 0 ? `西元${y}年` : `西元前${1 - y}年`;
}

export function monthName(m: number, leap: boolean): string {
  return (leap ? '閏' : '') + MONTH_NAMES[m - 1] + '月';
}

export interface LunarMonth { m: number; leap: boolean; start: number; days: number; source?: CalSource }

const rows = rowsJson as number[][];

function hybdridJdnOfDec31(y: number): number {
  return y >= 1582 ? jdnFromGregorian(y, 12, 31) : jdnFromJulian(y, 12, 31);
}

function buildYearMonths(row: number[]): LunarMonth[] {
  const jdn0 = hybdridJdnOfDec31(row[0] - 1);
  const list: LunarMonth[] = [];
  for (let m = 1; m <= 12; m += 1) list.push({ m, leap: false, start: jdn0 + row[m], days: 0 });
  if (row[13]) list.push({ m: row[14], leap: true, start: jdn0 + row[13], days: 0 });
  list.sort((a, b) => a.start - b.start);
  const yearDays = row[15];
  for (let i = 0; i < list.length; i += 1) {
    list[i].days = (i < list.length - 1 ? list[i + 1].start : list[0].start + yearDays) - list[i].start;
  }
  return list;
}

let cachedMonths: LunarMonth[][] | null = null;
function allMonths(): LunarMonth[][] {
  if (!cachedMonths) cachedMonths = rows.map(buildYearMonths);
  return cachedMonths;
}

function tpyFirstJdn(): number {
  return hybdridJdnOfDec31(rows[0][0] - 1) + rows[0][1];
}

function ancientYearMonths(astroYear: number): LunarMonth[] | null {
  if (astroYear === rows[0][0]) {
    // 接縫年（前105 元封六年）：古層十月..閏十一月 + 張表正月..十二月，並列
    const yinPart = (ANCIENT_BY_YEAR.get(astroYear) || []).map<LunarMonth>((m) => ({
      m: m[3], leap: !!m[4], start: m[0], days: m[1], source: m[5] === 0 ? 'hzx' : 'yin',
    }));
    const tpyPart = buildYearMonths(rows[0]).map<LunarMonth>((mm) => ({ ...mm, source: 'tpy' }));
    return [...yinPart, ...tpyPart].sort((a, b) => a.start - b.start);
  }
  const list = ANCIENT_BY_YEAR.get(astroYear);
  if (!list) return null;
  return list.map<LunarMonth>((m) => ({
    m: m[3], leap: !!m[4], start: m[0], days: m[1], source: m[5] === 0 ? 'hzx' : 'yin',
  }));
}

export function lunarYearMonths(astroYear: number): LunarMonth[] | null {
  if (astroYear < CAL_MIN_YEAR) return null;
  if (astroYear <= rows[0][0]) return ancientYearMonths(astroYear);
  const idx = astroYear - rows[0][0];
  if (idx >= rows.length) return null;
  return allMonths()[idx];
}

export interface LunarDate {
  year: number;
  ganzhi: string;
  zodiac: string;
  month: number;
  leap: boolean;
  day: number;
  monthDays: number;
  months: LunarMonth[];
  eraLabel?: string;
  source?: CalSource;
}

function ancientFromJdn(jdn: number): LunarDate | null {
  let lo = 0;
  let hi = ANCIENT.length - 1;
  if (jdn < ANCIENT[0][0] || jdn >= tpyFirstJdn()) return null;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (ANCIENT[mid][0] <= jdn) lo = mid;
    else hi = mid - 1;
  }
  const [start, days, year, month, leap, src, label] = ANCIENT[lo];
  const months = ancientYearMonths(year) || [];
  return {
    year,
    ganzhi: yearGanzhi(year),
    zodiac: yearZodiac(year),
    month,
    leap: !!leap,
    day: jdn - start + 1,
    monthDays: days,
    months,
    eraLabel: label || undefined,
    source: src === 0 ? 'hzx' : 'yin',
  };
}

export function lunarFromJdn(jdn: number): LunarDate | null {
  if (jdn < tpyFirstJdn()) return ancientFromJdn(jdn);
  const table = allMonths();
  let lo = 0;
  let hi = table.length - 1;
  if (jdn < table[0][0].start || jdn >= table[hi][0].start + rows[hi][15]) {
    if (jdn < table[0][0].start) return ancientFromJdn(jdn);
    return null;
  }
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (table[mid][0].start <= jdn) lo = mid;
    else hi = mid - 1;
  }
  const months = table[lo];
  const year = rows[lo][0];
  const month = months.find((it) => jdn >= it.start && jdn < it.start + it.days);
  if (!month) return null;
  return {
    year,
    ganzhi: yearGanzhi(year),
    zodiac: yearZodiac(year),
    month: month.m,
    leap: month.leap,
    day: jdn - month.start + 1,
    monthDays: month.days,
    months: year === rows[0][0] ? ancientYearMonths(year) || months : months,
    source: 'tpy',
  };
}

export interface ShuoHit { jdn: number; year: number; month: number; leap: boolean; days: number }

export function findShuoByGanzhi(ganzhiIdx: number, fromYear: number, toYear: number): ShuoHit[] {
  const hits: ShuoHit[] = [];
  const a = Math.max(fromYear, CAL_MIN_YEAR);
  const b = Math.min(toYear, CAL_MAX_YEAR);
  for (const m of ANCIENT) {
    const [start, days, year, month, leap] = m;
    if (year < a || year > b) continue;
    if (ganzhiIndexOfJdn(start) === ganzhiIdx) {
      hits.push({ jdn: start, year, month, leap: !!leap, days });
    }
  }
  const c = Math.max(a, rows[0][0]);
  for (let y = c; y <= b; y += 1) {
    const months = lunarYearMonths(y);
    if (!months) continue;
    for (const month of months) {
      if (y === rows[0][0] && month.source !== 'tpy') continue; // 古層部分已在上方計入
      if (ganzhiIndexOfJdn(month.start) === ganzhiIdx) {
        hits.push({ jdn: month.start, year: y, month: month.m, leap: month.leap, days: month.days });
      }
    }
  }
  hits.sort((p, q) => p.jdn - q.jdn);
  return hits;
}

export function daysInMonth(calendar: 'julian' | 'gregorian', y: number, m: number): number {
  if (m === 2) {
    const leap = calendar === 'julian'
      ? (y % 4 === 0)
      : (y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0));
    return leap ? 29 : 28;
  }
  return [4, 6, 9, 11].includes(m) ? 30 : 31;
}

export function formatDate(date: CalendarDate): string {
  const label = date.y > 0 ? `${date.y}` : `前${1 - date.y}`;
  return `${label}年${date.m}月${date.d}日`;
}
