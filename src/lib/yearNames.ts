import zhEraTable from '../data/zh_eras.json';

interface ZhEraTable {
  min: number;
  max: number;
  eras: string[];
}

const ZH_ERAS = zhEraTable as ZhEraTable;

export interface YearNameHit {
  year: number;
  label: string;
  note?: string;
}

export interface YearNameResult {
  hits: YearNameHit[];
  note: string;
  requiresPick: boolean;
}

const VARIANT: Record<string, string> = {
  寳: '寶',
  厯: '曆',
  厤: '曆',
  歴: '曆',
  歷: '曆',
  徳: '德',
  寜: '寧',
  寕: '寧',
  熈: '熙',
  煕: '熙',
  佑: '祐',
  湻: '淳',
  豊: '豐',
  載: '年',
};

const DIGITS = '〇一二三四五六七八九';

function normalize(text: string): string {
  return text
    .replace(/[０-９]/g, (c) => String('０１２３４５６７８９'.indexOf(c)))
    .replace(/\s+/g, '')
    .replace(/[寳厯厤歴歷徳寜寕熈煕佑湻豊載]/g, (c) => VARIANT[c] ?? c);
}

function cnOrdinal(value: number): string {
  if (value === 1) return '元';
  if (value < 10) return DIGITS[value];
  if (value === 10) return '十';
  if (value < 20) return `十${DIGITS[value - 10]}`;
  const tens = Math.floor(value / 10);
  const ones = value % 10;
  return `${DIGITS[tens]}十${ones ? DIGITS[ones] : ''}`;
}

function cnOrdinalValue(text: string): number | null {
  if (text === '元') return 1;
  if (/^[一二三四五六七八九]$/.test(text)) return DIGITS.indexOf(text);
  if (text === '十') return 10;
  const match = text.match(/^([一二三四五六七八九])?十([一二三四五六七八九])?$/);
  if (!match) return null;
  return (match[1] ? DIGITS.indexOf(match[1]) : 1) * 10 + (match[2] ? DIGITS.indexOf(match[2]) : 0);
}

function replaceArabicOrdinal(text: string): string {
  let out = text.replace(/(\d+)(?=年)/g, (_, digits: string) => cnOrdinal(Number(digits)));
  out = out.replace(/(\d+)$/, (_, digits: string) => `${cnOrdinal(Number(digits))}年`);
  return out;
}

interface SuffixHit {
  year: number;
  segment: string;
}

const SUFFIX_HITS = new Map<string, SuffixHit[]>();
const ORDINAL_ONLY = /^(?:元|[一二三四五六七八九十]+)年$/;
const ORDINAL_TAIL = /(?:元|[一二三四五六七八九十]+)年$/;

function addHit(key: string, year: number, segment: string): void {
  const list = SUFFIX_HITS.get(key) ?? [];
  if (!list.some((item) => item.year === year && item.segment === segment)) list.push({ year, segment });
  SUFFIX_HITS.set(key, list);
}

for (let index = 0; index < ZH_ERAS.eras.length; index += 1) {
  const year = ZH_ERAS.min + index;
  const label = ZH_ERAS.eras[index];
  if (!label) continue;
  for (const segment of label.split('/')) {
    const normalized = normalize(segment);
    for (let start = 0; start < normalized.length - 1; start += 1) {
      const suffix = normalized.slice(start);
      if (suffix.length < 2 || ORDINAL_ONLY.test(suffix)) continue;
      addHit(suffix, year, segment);
    }
    const base = normalized.replace(ORDINAL_TAIL, '');
    for (let start = 0; start < base.length - 1; start += 1) {
      for (let end = start + 2; end <= base.length; end += 1) addHit(base.slice(start, end), year, segment);
    }
  }
}

function stripOrdinal(label: string): string {
  return label.replace(/(?:元|[一二三四五六七八九十]+)年$/, '');
}

function shortYear(year: number): string {
  return year < 1 ? `前${1 - year}` : String(year);
}

function rangeText(start: number, end: number): string {
  if (start === end) return shortYear(start);
  return `${shortYear(start)}–${shortYear(end)}`;
}

function eraHitsWithOrdinal(query: string): YearNameHit[] {
  const list = SUFFIX_HITS.get(query);
  if (!list) return [];
  const byYear = new Map<number, string>();
  for (const hit of list) if (!byYear.has(hit.year)) byYear.set(hit.year, hit.segment);
  return [...byYear.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([year, label]) => ({ year, label }));
}

function eraHitsWithoutOrdinal(query: string): YearNameHit[] {
  const list = SUFFIX_HITS.get(query);
  if (!list) return [];
  const byYear = new Map<number, string>();
  for (const hit of list) if (!byYear.has(hit.year)) byYear.set(hit.year, hit.segment);
  const years = [...byYear.keys()].sort((a, b) => a - b);
  const runs: Array<{ start: number; end: number; segment: string; count: number }> = [];
  for (const year of years) {
    const segment = byYear.get(year)!;
    const last = runs[runs.length - 1];
    if (last && year === last.end + 1) {
      last.end = year;
      last.count += 1;
    } else {
      runs.push({ start: year, end: year, segment, count: 1 });
    }
  }
  return runs.map((run) => {
    const base = stripOrdinal(run.segment);
    const label = run.count === 1 ? run.segment : `${base}（${rangeText(run.start, run.end)}）`;
    return { year: run.start, label, note: `凡 ${run.count} 年` };
  });
}

const LU_RULERS: Array<{ name: string; start: number; end: number }> = [
  { name: '隱', start: -721, end: -711 },
  { name: '桓', start: -710, end: -693 },
  { name: '莊', start: -692, end: -661 },
  { name: '閔', start: -660, end: -659 },
  { name: '僖', start: -658, end: -626 },
  { name: '文', start: -625, end: -608 },
  { name: '宣', start: -607, end: -590 },
  { name: '成', start: -589, end: -572 },
  { name: '襄', start: -571, end: -541 },
  { name: '昭', start: -540, end: -509 },
  { name: '定', start: -508, end: -494 },
  { name: '哀', start: -493, end: -467 },
];

function luYear(query: string): YearNameResult | null {
  const match = query.match(/^(魯)?([隱桓莊閔僖文宣成襄昭定哀])公(元|[一二三四五六七八九十]+)?年?$/);
  if (!match) return null;
  const [, state, rulerName, ordinalText] = match;
  const ruler = LU_RULERS.find((item) => item.name === rulerName)!;
  const ordinal = ordinalText ? cnOrdinalValue(ordinalText) : 1;
  if (ordinal === null) {
    return { hits: [], note: `未能辨識「${ordinalText}」這個年序。`, requiresPick: false };
  }
  const years = ruler.end - ruler.start + 1;
  if (ordinal < 1 || ordinal > years) {
    return {
      hits: [],
      note: `魯${ruler.name}公止於${cnOrdinal(years)}年（${shortYear(ruler.end)}），無${ordinalText}年。`,
      requiresPick: false,
    };
  }
  const year = ruler.start + ordinal - 1;
  return {
    hits: [{
      year,
      label: `魯${ruler.name}公${cnOrdinal(ordinal)}年`,
      note: `魯${ruler.name}公在位 ${years} 年`,
    }],
    note: state ? '王年按《春秋》魯國紀年換算。' : '未繫國名，暫按魯國紀年；若指他國，請加國名。',
    requiresPick: state == null,
  };
}

export function searchYearNames(input: string): YearNameResult {
  const query = replaceArabicOrdinal(normalize(input));
  if (!query) {
    return { hits: [], note: '請輸入年號或王年，如「貞觀元年」「魯昭公元年」。', requiresPick: false };
  }
  const king = luYear(query);
  if (king) return king;

  const ordinalMatch = query.match(/^(.*?)(元|[一二三四五六七八九十]+)年$/);
  if (ordinalMatch) {
    const hits = eraHitsWithOrdinal(query);
    if (hits.length) {
      return {
        hits,
        note: hits.length > 1 ? `「${query}」見於 ${hits.length} 個年號，請選擇。` : '',
        requiresPick: hits.length > 1,
      };
    }
    const baseYears = eraHitsWithoutOrdinal(ordinalMatch[1]);
    if (baseYears.length) {
      return { hits: [], note: `「${ordinalMatch[1]}」無此年序；該年號見於 ${baseYears.map((hit) => shortYear(hit.year)).join('、')}。`, requiresPick: false };
    }
    return { hits: [], note: `未找到「${query}」。請檢查年號與年序。`, requiresPick: false };
  }

  const hits = eraHitsWithoutOrdinal(query);
  if (hits.length) {
    return {
      hits,
      note: hits.length > 1 ? `「${query}」見於 ${hits.length} 段年號，請選擇。` : '',
      requiresPick: hits.length > 1,
    };
  }
  return { hits: [], note: `未找到「${query}」。可輸入年號（貞觀）、年號紀年（貞觀元年）或魯國王年（魯昭公元年）。`, requiresPick: false };
}
