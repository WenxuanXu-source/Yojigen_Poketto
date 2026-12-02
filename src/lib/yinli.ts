import {
  ganzhiIndexOfJdn,
  ganzhiName,
  gregorianFromJdn,
  julianFromJdn,
  yearGanzhi,
  yearZodiac,
  type CalendarDate,
} from './shuorun';

// 古四分術（殷曆）常數。曆元：前1567年12月21日儒略曆，甲子朔旦冬至。
// 朔策 29+499/940、歲實 365¼，與《史記·歷術甲子篇》及前427年己酉首日相校。
export const YINLI_EPOCH_BCE = 1567;
export const YINLI_EPOCH_JDN = 1149431;
const EPOCH_ASTRO = 1 - YINLI_EPOCH_BCE;
const SOLAR_YEAR = 365.25;
const SYNODIC_MONTH = 29 + 499 / 940;
const ZHONGQI_GAP = SOLAR_YEAR / 12;

export const YINLI_EARLIEST_BCE = 1400;
export const YINLI_LATEST_BCE = 1000;

const MONTH_NAMES = ['正', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二'];
const MONTH_BUILDS = ['丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥', '子'];
const ZHONGQI_NAMES = ['冬至', '大寒', '雨水', '春分', '穀雨', '小滿', '夏至', '大暑', '處暑', '秋分', '霜降', '小雪'];

const CN_DIGITS = '〇一二三四五六七八九';

export function cnNumber(n: number): string {
  if (n <= 0) return String(n);
  if (n < 10) return CN_DIGITS[n];
  if (n < 20) return `十${n % 10 ? CN_DIGITS[n % 10] : ''}`;
  if (n < 100) return `${CN_DIGITS[Math.floor(n / 10)]}十${n % 10 ? CN_DIGITS[n % 10] : ''}`;
  return String(n);
}

export function reignYearLabel(n: number): string {
  return n === 1 ? '元年' : `${cnNumber(n)}年`;
}

export function sacrificeYearLabel(n: number): string {
  return n === 1 ? '元祀' : `${cnNumber(n)}祀`;
}

export function bceLabel(bce: number): string {
  return `前${bce}年`;
}

export function monthName(m: number, leap: boolean): string {
  if (m === 13) return '十三月';
  return (leap ? '閏' : '') + MONTH_NAMES[m - 1] + '月';
}

// 朔日（第 n 個平朔，n=0 即曆元）所在的儒略日。曆元在夜半，故取 floor。
export function shuoJdn(n: number): number {
  return YINLI_EPOCH_JDN + Math.floor(n * SYNODIC_MONTH + 1e-7);
}

export function shuoIndex(jdn: number): number {
  let n = Math.floor((jdn - YINLI_EPOCH_JDN) / SYNODIC_MONTH);
  while (shuoJdn(n + 1) <= jdn) n += 1;
  while (shuoJdn(n) > jdn) n -= 1;
  return n;
}

// 殷曆年（以正月建丑、十二月含冬至為序）正月所在的大寒日。
export function dahanJdn(bce: number): number {
  const astro = 1 - bce;
  const years = astro - 1 - EPOCH_ASTRO;
  return YINLI_EPOCH_JDN + Math.floor(years * SOLAR_YEAR + ZHONGQI_GAP + 1e-7);
}

export interface YinliMonth {
  bce: number;
  m: number;
  leap: boolean;
  start: number;
  days: number;
  monthBuild: string;
  zhongqi?: string;
  ganzhi: string;
  julian: CalendarDate;
  gregorian: CalendarDate;
}

export function yinliYearMonths(bce: number): YinliMonth[] {
  const n0 = shuoIndex(dahanJdn(bce));
  const n1 = shuoIndex(dahanJdn(bce - 1));
  const count = n1 - n0;
  const months: YinliMonth[] = [];
  for (let i = 0; i < count; i += 1) {
    const leap = i === 12;
    const m = leap ? 13 : i + 1;
    const start = shuoJdn(n0 + i);
    const end = shuoJdn(n0 + i + 1);
    const zhongqi = leap ? undefined : i < 11 ? ZHONGQI_NAMES[i + 1] : '冬至';
    months.push({
      bce,
      m,
      leap,
      start,
      days: end - start,
      monthBuild: leap ? '子' : MONTH_BUILDS[i],
      zhongqi,
      ganzhi: ganzhiName(ganzhiIndexOfJdn(start)),
      julian: julianFromJdn(start),
      gregorian: gregorianFromJdn(start),
    });
  }
  return months;
}

export interface YinliDate {
  bce: number;
  month: YinliMonth;
  months: YinliMonth[];
  day: number;
  ganzhi: string;
  julian: CalendarDate;
  gregorian: CalendarDate;
}

export function yinliFromJdn(jdn: number): YinliDate | null {
  const guess = julianFromJdn(jdn).y;
  const candidates = [1 - guess, 2 - guess, -guess];
  for (const bce of candidates) {
    if (bce > YINLI_EARLIEST_BCE + 1 || bce < YINLI_LATEST_BCE - 1) continue;
    const months = yinliYearMonths(bce);
    const month = months.find((item) => jdn >= item.start && jdn < item.start + item.days);
    if (month) {
      return {
        bce,
        month,
        months,
        day: jdn - month.start + 1,
        ganzhi: ganzhiName(ganzhiIndexOfJdn(jdn)),
        julian: julianFromJdn(jdn),
        gregorian: gregorianFromJdn(jdn),
      };
    }
  }
  return null;
}

export type Chronology = 'dong' | 'duandai';

export interface Reign {
  id: string;
  name: string;
  start: number;
  end: number;
  years: number;
  note?: string;
  block?: boolean;
}

export const DONG_REIGNS: Reign[] = [
  { id: 'pangeng', name: '盤庚', start: 1398, end: 1371, years: 28, note: '十四年遷殷（前1385）；《殷曆譜》年曆譜自遷殷起' },
  { id: 'xiaoxin', name: '小辛', start: 1370, end: 1350, years: 21 },
  { id: 'xiaoyi', name: '小乙', start: 1349, end: 1340, years: 10 },
  { id: 'wuding', name: '武丁', start: 1339, end: 1281, years: 59 },
  { id: 'zugeng', name: '祖庚', start: 1280, end: 1274, years: 7 },
  { id: 'zujia', name: '祖甲', start: 1273, end: 1241, years: 33 },
  { id: 'linxin', name: '廩辛', start: 1240, end: 1235, years: 6 },
  { id: 'kangding', name: '康丁', start: 1234, end: 1227, years: 8 },
  { id: 'wuyi', name: '武乙', start: 1226, end: 1223, years: 4, note: '《殷曆譜》定武乙僅四年，與《竹書紀年》三十五年異' },
  { id: 'wending', name: '文丁', start: 1222, end: 1210, years: 13 },
  { id: 'diyi', name: '帝乙', start: 1209, end: 1175, years: 35 },
  { id: 'dixin', name: '帝辛', start: 1174, end: 1111, years: 64, note: '帝辛六十四祀訖前1111；一說六十三祀' },
];

export const DUANDAI_REIGNS: Reign[] = [
  { id: 'pangeng', name: '盤庚（遷殷後）至小乙', start: 1300, end: 1251, years: 50, block: true, note: '斷代工程合為五十年，未細分諸王' },
  { id: 'wuding', name: '武丁', start: 1250, end: 1192, years: 59 },
  { id: 'zugeng', name: '祖庚至康丁', start: 1191, end: 1148, years: 44, block: true, note: '斷代工程合為四十四年，未細分諸王' },
  { id: 'wuyi', name: '武乙', start: 1147, end: 1113, years: 35 },
  { id: 'wending', name: '文丁', start: 1112, end: 1102, years: 11 },
  { id: 'diyi', name: '帝乙', start: 1101, end: 1076, years: 26 },
  { id: 'dixin', name: '帝辛', start: 1075, end: 1046, years: 30 },
];

export function reignsOf(chronology: Chronology): Reign[] {
  return chronology === 'dong' ? DONG_REIGNS : DUANDAI_REIGNS;
}

export function reignById(chronology: Chronology, id: string): Reign | null {
  return reignsOf(chronology).find((item) => item.id === id) ?? null;
}

export function reignForBce(chronology: Chronology, bce: number): { reign: Reign; wangnian: number | null } | null {
  const reign = reignsOf(chronology).find((item) => bce <= item.start && bce >= item.end);
  if (!reign) return null;
  return { reign, wangnian: reign.block ? null : reign.start - bce + 1 };
}

export function monthsForWangnian(chronology: Chronology, reignId: string, wangnian: number): YinliMonth[] | null {
  const reign = reignById(chronology, reignId);
  if (!reign || reign.block || wangnian < 1 || wangnian > reign.years) return null;
  return yinliYearMonths(reign.start - (wangnian - 1));
}

export interface ShuoHit {
  bce: number;
  month: YinliMonth;
}

export function findShuoByGanzhi(ganzhiIdx: number, fromBce: number, toBce: number): ShuoHit[] {
  const earlier = Math.max(fromBce, toBce);
  const later = Math.min(fromBce, toBce);
  const from = Math.min(earlier, YINLI_EARLIEST_BCE);
  const to = Math.max(later, YINLI_LATEST_BCE);
  const hits: ShuoHit[] = [];
  if (from < to) return hits;
  for (let bce = from; bce >= to; bce -= 1) {
    for (const month of yinliYearMonths(bce)) {
      if (ganzhiIndexOfJdn(month.start) === ganzhiIdx) hits.push({ bce, month });
    }
  }
  return hits.sort((a, b) => a.month.start - b.month.start);
}

export function dayForGanzhi(month: YinliMonth, ganzhi: string): number | null {
  let idx = -1;
  for (let i = 0; i < 60; i += 1) {
    if (ganzhiName(i) === ganzhi) {
      idx = i;
      break;
    }
  }
  if (idx < 0) return null;
  for (let day = 1; day <= month.days; day += 1) {
    if (ganzhiIndexOfJdn(month.start + day - 1) === idx) return day;
  }
  return null;
}

export function monthForDay(months: YinliMonth[], day: number): YinliMonth | null {
  return months.find((item) => day >= item.start && day < item.start + item.days) ?? null;
}

export interface WangnianResult {
  bce: number;
  reign: Reign;
  wangnian: number;
  months: YinliMonth[];
}

export function wangnianMonths(chronology: Chronology, reignId: string, wangnian: number): WangnianResult | null {
  const reign = reignById(chronology, reignId);
  if (!reign || reign.block || wangnian < 1 || wangnian > reign.years) return null;
  const bce = reign.start - (wangnian - 1);
  return { bce, reign, wangnian, months: yinliYearMonths(bce) };
}

export interface GanzhiCandidate {
  bce: number;
  wangnian: number;
  month: YinliMonth;
  day: number;
  jdn: number;
  julian: CalendarDate;
  gregorian: CalendarDate;
  ganzhi: string;
}

export function findGanzhiInReign(
  chronology: Chronology,
  reignId: string,
  month: number | undefined,
  ganzhi: string,
  leap = false,
): GanzhiCandidate[] {
  const reign = reignById(chronology, reignId);
  if (!reign || reign.block) return [];
  const hits: GanzhiCandidate[] = [];
  for (let wangnian = 1; wangnian <= reign.years; wangnian += 1) {
    const bce = reign.start - (wangnian - 1);
    const months = yinliYearMonths(bce);
    const pool = month == null ? months : months.filter((item) => item.m === month && item.leap === leap);
    for (const target of pool) {
      const day = dayForGanzhi(target, ganzhi);
      if (day === null) continue;
      const jdn = target.start + day - 1;
      hits.push({
        bce,
        wangnian,
        month: target,
        day,
        jdn,
        julian: julianFromJdn(jdn),
        gregorian: gregorianFromJdn(jdn),
        ganzhi,
      });
    }
  }
  return hits;
}

export function yinliYearLabel(bce: number): string {
  return `${bceLabel(bce)}（${yearGanzhi(1 - bce)}年·${yearZodiac(1 - bce)}）`;
}

export interface InscriptionDate {
  chronology: Chronology;
  bce: number;
  reign: Reign;
  wangnian: number | null;
  month: YinliMonth | null;
  day: number | null;
  jdn: number | null;
  julian: CalendarDate | null;
  gregorian: CalendarDate | null;
  ganzhi: string | null;
  note?: string;
}

// 金文／卜辭曆日：王年、月、日干支 → 四分術復原日期。月或干支不合時仍回報可定位的部分。
export function resolveInscriptionDate(
  chronology: Chronology,
  reignId: string,
  wangnian: number,
  month?: number,
  ganzhi?: string,
  leap = false,
): InscriptionDate | null {
  const reign = reignById(chronology, reignId);
  if (!reign || reign.block || wangnian < 1 || wangnian > reign.years) return null;
  const bce = reign.start - (wangnian - 1);
  const months = yinliYearMonths(bce);
  const target = month == null ? null : months.find((item) => item.m === month && item.leap === leap) ?? null;
  const day = target && ganzhi ? dayForGanzhi(target, ganzhi) : null;
  const jdn = target && day !== null ? target.start + day - 1 : null;
  let note: string | undefined;
  if (month != null && !target) note = `四分術此年無${leap ? '閏' : ''}${month}月`;
  else if (target && ganzhi && day === null) note = `此月（${target.ganzhi}朔，${target.days}日）無${ganzhi}日`;
  return {
    chronology,
    bce,
    reign,
    wangnian,
    month: target,
    day,
    jdn,
    julian: jdn === null ? null : julianFromJdn(jdn),
    gregorian: jdn === null ? null : gregorianFromJdn(jdn),
    ganzhi: jdn === null ? null : ganzhiName(ganzhiIndexOfJdn(jdn)),
    note,
  };
}

export function dateRangeLabel(chronology: Chronology, reignId: string): string {
  const reign = reignById(chronology, reignId);
  if (!reign) return '';
  if (reign.block) return `${bceLabel(reign.start)}—${bceLabel(reign.end)}`;
  return `${bceLabel(reign.start)}—${bceLabel(reign.end)}`;
}
