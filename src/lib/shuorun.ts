import rowsJson from '../data/shuorun.json';

export const CAL_MIN_YEAR = -104; // astronomical year, = 前105年
export const CAL_MAX_YEAR = 2200;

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

export interface LunarMonth { m: number; leap: boolean; start: number; days: number }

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

export function lunarYearMonths(astroYear: number): LunarMonth[] | null {
  const idx = astroYear - CAL_MIN_YEAR;
  if (idx < 0 || idx >= rows.length) return null;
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
}

export function lunarFromJdn(jdn: number): LunarDate | null {
  const table = allMonths();
  let lo = 0;
  let hi = table.length - 1;
  if (jdn < table[0][0].start || jdn >= table[hi][0].start + rows[hi][15]) return null;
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
    months,
  };
}

export interface ShuoHit { jdn: number; year: number; month: number; leap: boolean; days: number }

export function findShuoByGanzhi(ganzhiIdx: number, fromYear: number, toYear: number): ShuoHit[] {
  const hits: ShuoHit[] = [];
  const a = Math.max(fromYear, CAL_MIN_YEAR);
  const b = Math.min(toYear, CAL_MAX_YEAR);
  for (let y = a; y <= b; y += 1) {
    const months = lunarYearMonths(y);
    if (!months) continue;
    for (const month of months) {
      if (ganzhiIndexOfJdn(month.start) === ganzhiIdx) {
        hits.push({ jdn: month.start, year: y, month: month.m, leap: month.leap, days: month.days });
      }
    }
  }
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
