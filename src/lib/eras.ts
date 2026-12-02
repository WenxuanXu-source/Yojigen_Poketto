import eraLists from '../data/era_lists.json';
import japanTenno from '../data/japan_tenno.json';
import zhEraTable from '../data/zh_eras.json';
import { reignYearLabel } from './numeral';

interface ZhEraTable {
  min: number;
  max: number;
  note: string;
  eras: string[];
}

const ZH_ERAS = zhEraTable as ZhEraTable;

export const ZH_ERA_NOTE = ZH_ERAS.note;

export function zhEraForYear(year: number): string | null {
  if (year < ZH_ERAS.min || year > ZH_ERAS.max) return null;
  return ZH_ERAS.eras[year - ZH_ERAS.min] || null;
}

export const buddhistYear = (astro: number): number => astro + 543;

interface SovereignEntry {
  name: string;
  start: number;
  end: number;
}

const TENNO = japanTenno as { note: string; realmSwitch: number; sovereigns: SovereignEntry[] };

export const JAPAN_REALM_SWITCH = TENNO.realmSwitch;

export interface JapanSovereignYear {
  name: string;
  ordinal: number;
}

export function japanSovereigns(year: number): JapanSovereignYear[] {
  return TENNO.sovereigns
    .filter((entry) => year >= entry.start && year <= entry.end)
    .map((entry) => ({ name: entry.name, ordinal: year - entry.start + 1 }));
}

export const japanPolity = (year: number): string => (year < TENNO.realmSwitch ? '大和' : '日本');
export const japanSovereignTitle = (year: number): string => (year < TENNO.realmSwitch ? '大王' : '天皇');

export interface EraHit {
  name: string;
  ordinal: number;
  monarch: string;
  start: number;
  end: number | null;
}

interface EraEntry {
  n: string;
  m: string;
  s: number;
  e: number | null;
}

const JP = (eraLists as { jp: EraEntry[] }).jp;
const VN = (eraLists as { vn: EraEntry[] }).vn;
const KR: EraEntry[] = [
  { n: '建陽', m: '朝鮮高宗', s: 1896, e: 1897 },
  { n: '光武', m: '大韓帝國高宗', s: 1897, e: 1907 },
  { n: '隆熙', m: '大韓帝國純宗', s: 1907, e: 1910 },
];

function findEras(list: EraEntry[], year: number): EraHit[] {
  const hits: EraHit[] = [];
  for (const entry of list) {
    if (year < entry.s) continue;
    if (entry.e !== null && year > entry.e) continue;
    hits.push({ name: entry.n, ordinal: year - entry.s + 1, monarch: entry.m, start: entry.s, end: entry.e });
  }
  return hits;
}

export const japanEras = (year: number): EraHit[] => findEras(JP, year);
export const vietnamEras = (year: number): EraHit[] => findEras(VN, year);
export const koreanEras = (year: number): EraHit[] => findEras(KR, year);

export function eraLabel(hit: EraHit): string {
  return `${hit.name}${reignYearLabel(hit.ordinal)}`;
}

export const HIJRI_MONTHS = [
  '穆哈蘭姆月', '色法爾月', '賴比月一', '賴比月二', '主馬達月一', '主馬達月二',
  '賴哲卜月', '舍爾邦月', '賴買丹月', '閃瓦魯月', '都爾喀爾德月', '都爾黑哲月',
];

const ISLAMIC_EPOCH = 1948439.5;

function islamicToJd(y: number, m: number, d: number): number {
  return d + Math.ceil(29.5 * (m - 1)) + (y - 1) * 354 + Math.floor((3 + 11 * y) / 30) + ISLAMIC_EPOCH - 1;
}

export interface HijriDate {
  y: number;
  m: number;
  d: number;
}

export function hijriFromJdn(jdn: number): HijriDate | null {
  const jd = Math.floor(jdn - 0.5) + 0.5;
  const year = Math.floor((30 * (jd - ISLAMIC_EPOCH) + 10646) / 10631);
  if (year < 1) return null;
  const month = Math.max(1, Math.min(12, Math.ceil((jd - 29 - islamicToJd(year, 1, 1)) / 29.5) + 1));
  const day = Math.round(jd - islamicToJd(year, month, 1) + 1);
  return { y: year, m: month, d: day };
}
