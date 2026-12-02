import raw from '../data/shiji_nianbiao.json';

interface ShijiRow {
  y: number;
  gz: string;
  states: string[];
}

interface ShijiTable {
  name: string;
  cols: string[];
  rows: ShijiRow[];
}

interface QinchuMonth {
  y: number;
  era?: string;
  m: string;
  mIdx: number | null;
  leap?: boolean;
  astro: number;
  cells: string[];
}

interface QinchuGroup {
  label: string;
  span: number;
}

interface QinchuSection {
  name: string;
  cols?: string[];
  groups?: QinchuGroup[];
  months: QinchuMonth[];
}

interface NianbiaoFile {
  note: string;
  tables: {
    zhuhou: ShijiTable;
    liuguo: ShijiTable;
    qinchu: { name: string; sections: QinchuSection[] };
  };
}

const DATA = raw as unknown as NianbiaoFile;

export const ZHUIHOU_MIN = DATA.tables.zhuhou.rows[0].y;
export const LIUGUO_MIN = DATA.tables.liuguo.rows[0].y;
export const LIUGUO_MAX = DATA.tables.liuguo.rows[DATA.tables.liuguo.rows.length - 1].y;

export interface AnnalsEntry {
  state: string;
  text: string;
}

export interface AnnalsYear {
  table: 'zhuhou' | 'liuguo';
  tableName: string;
  y: number;
  gz: string;
  entries: AnnalsEntry[];
}

const byYear = new Map<number, AnnalsYear>();
for (const [key, table] of [['zhuhou', DATA.tables.zhuhou], ['liuguo', DATA.tables.liuguo]] as const) {
  const tableName = table.name === '十二諸侯年表' ? '十二諸侯年表' : '六國年表';
  for (const row of table.rows) {
    byYear.set(row.y, {
      table: key,
      tableName,
      y: row.y,
      gz: row.gz,
      entries: table.cols
        .map((state, index) => ({ state, text: (row.states[index] ?? '').trim() }))
        .filter((entry) => entry.text.length > 0),
    });
  }
}

export function annalsForYear(astroYear: number): AnnalsYear | null {
  return byYear.get(astroYear) ?? null;
}

export interface ReignEntry {
  state: string;
  label: string;
  ruler: string | null;
}

const STATE_NAMES = ['周', '魯', '齊', '晉', '秦', '楚', '宋', '衛', '陳', '蔡', '曹', '鄭', '燕', '吳', '魏', '韓', '趙'];
const STATE_RE = new RegExp(`^(${STATE_NAMES.join('|')})`);
const CN_DIGITS: Record<string, number> = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
const NUMERAL_RE = /^[一二三四五六七八九十百]+$/;

function cnNumber(text: string): number | null {
  if (text === '元') return 1;
  if (/^\d+$/.test(text)) return Number(text);
  let s = text.replace(/有/g, '');
  let total = 0;
  const hundred = s.match(/^([一二三四五六七八九]?)百(.*)$/);
  if (hundred) {
    total += (hundred[1] ? CN_DIGITS[hundred[1]] : 1) * 100;
    s = hundred[2];
    if (s.startsWith('零')) s = s.slice(1);
  }
  const ten = s.match(/^([一二三四五六七八九]?)十(.*)$/);
  if (ten) {
    total += (ten[1] ? CN_DIGITS[ten[1]] : 1) * 10;
    s = ten[2];
  }
  if (s) {
    if (!(s in CN_DIGITS)) return null;
    total += CN_DIGITS[s];
  }
  return total || null;
}

function foreignState(name: string, state: string): boolean {
  const match = name.match(STATE_RE);
  return Boolean(match && match[1] !== state);
}

function stripStatePrefix(name: string, state: string): string {
  if (name.startsWith(state) && name.length - state.length >= 2) return name.slice(state.length);
  return name;
}

interface ReignState {
  ruler: string | null;
  lastOrdinal: number | null;
}

interface ParsedReign {
  label: string;
  ruler: string | null;
  ordinal: number | null;
}

function bareOrdinal(numeral: string, prev: ReignState): ParsedReign | null {
  const ordinal = cnNumber(numeral);
  if (!ordinal) return null;
  const ruler = prev.ruler && (prev.lastOrdinal === null || ordinal > prev.lastOrdinal) ? prev.ruler : null;
  return { label: ruler ? `${ruler}${numeral}年` : `${numeral}年`, ruler, ordinal };
}

const STRONG_VERBS = '殺弒卒奔伐敗會盟滅侵救取獲降';

function looksNarrative(name: string): boolean {
  if (/[，,]/.test(name)) return true;
  for (let index = 0; index < name.length; index += 1) {
    if (!STRONG_VERBS.includes(name[index])) continue;
    if (index === name.length - 1 && name.length <= 5) continue;
    return true;
  }
  return false;
}

function normalizeRuler(raw: string, state: string): string | null {
  const name = raw
    .replace(/^[（(〔\[]+/, '')
    .replace(/[）)〕\]]+$/, '')
    .replace(/(?:即位|立)$/u, '')
    .trim();
  if (!name || foreignState(name, state) || cnNumber(name) !== null) return null;
  if (looksNarrative(name)) return null;
  return stripStatePrefix(name, state);
}

function accessionFrom(segment: string, state: string): ParsedReign | null {
  const match = segment.match(/^(.{1,16}?)(元|[一二三四五六七八九十百]+)年/);
  if (!match) return null;
  const ruler = normalizeRuler(match[1], state);
  if (!ruler) return null;
  const ordinal = cnNumber(match[2]);
  if (!ordinal) return null;
  return { label: `${ruler}${match[2] === '元' ? '元年' : `${match[2]}年`}`, ruler, ordinal };
}

function parseReignCell(raw: string, state: string, prev: ReignState): ParsedReign | null {
  const text = raw.trim();
  if (!text) return null;
  const segments = text.split(/[。；;]/).map((part) => part.trim()).filter(Boolean);
  const first = segments[0];
  if (!first) return null;
  if (/^(一云|或曰|一本|案)/.test(first)) return null;
  if (first === '元年' || first === '元') return bareOrdinal('元', prev);

  const headAccession = accessionFrom(first, state);
  if (headAccession) return headAccession;

  const leading = first.match(/^([一二三四五六七八九十百]+)/);
  if (leading) {
    if (prev.lastOrdinal !== null) {
      for (let length = 1; length <= leading[1].length; length += 1) {
        const prefix = leading[1].slice(0, length);
        if (cnNumber(prefix) === prev.lastOrdinal + 1) return bareOrdinal(prefix, prev);
      }
    }
    const full = cnNumber(leading[1]);
    if (full) return bareOrdinal(leading[1], prev);
  }

  for (let index = segments.length - 1; index >= 1; index -= 1) {
    const accession = accessionFrom(segments[index], state);
    if (accession) return accession;
  }

  if (!/[，,]/.test(first) && first.length <= 12 && !NUMERAL_RE.test(first)) {
    const ruler = normalizeRuler(first, state);
    if (ruler) {
      const second = segments[1];
      if (second?.startsWith('元年')) return { label: `${ruler}元年`, ruler, ordinal: 1 };
      if (second && NUMERAL_RE.test(second)) {
        const ordinal = cnNumber(second);
        if (ordinal) return { label: `${ruler}${second}年`, ruler, ordinal };
      }
      return { label: ruler, ruler, ordinal: null };
    }
  }

  for (let index = 1; index < segments.length; index += 1) {
    if (!NUMERAL_RE.test(segments[index])) continue;
    const parsed = bareOrdinal(segments[index], prev);
    if (parsed) return parsed;
  }

  const installed = text.match(/是為([\u4e00-\u9fff]{1,6})/);
  if (installed) {
    const ruler = normalizeRuler(installed[1], state);
    if (ruler) return { label: ruler, ruler, ordinal: null };
  }
  return null;
}

const reignIndex = new Map<number, ReignEntry[]>();
for (const table of [DATA.tables.zhuhou, DATA.tables.liuguo]) {
  const previous: ReignState[] = table.cols.map(() => ({ ruler: null, lastOrdinal: null }));
  for (const row of table.rows) {
    const entries: ReignEntry[] = [];
    table.cols.forEach((state, index) => {
      const parsed = parseReignCell(row.states[index] ?? '', state, previous[index]);
      if (!parsed) return;
      entries.push({ state, label: parsed.label, ruler: parsed.ruler });
      previous[index] = { ruler: parsed.ruler, lastOrdinal: parsed.ordinal };
    });
    reignIndex.set(row.y, entries);
  }
}

export function reignsForYear(astroYear: number): ReignEntry[] | null {
  return reignIndex.get(astroYear) ?? null;
}

// 月表：按天文年+月序（含閏）索引
const qinchuIndex = new Map<string, { section: QinchuSection; month: QinchuMonth }>();
for (const section of DATA.tables.qinchu.sections) {
  for (const month of section.months) {
    if (month.mIdx === null) continue;
    qinchuIndex.set(`${month.astro}/${month.mIdx}/${month.leap ? 1 : 0}`, { section, month });
  }
}

export interface QinchuMonthHit {
  sectionName: string;
  groups: QinchuGroup[] | null;
  cols: string[] | null;
  era?: string;
  y: number;
  mIdx: number;
  leap: boolean;
  entries: AnnalsEntry[];
}

export function qinchuForMonth(astroYear: number, month: number, leap: boolean): QinchuMonthHit | null {
  const hit = qinchuIndex.get(`${astroYear}/${month}/${leap ? 1 : 0}`);
  if (!hit) return null;
  const { section, month: row } = hit;
  let entries: AnnalsEntry[];
  if (section.cols) {
    entries = section.cols
      .map((state, index) => ({ state, text: (row.cells[index] ?? '').trim() }))
      .filter((entry) => entry.text.length > 0);
  } else {
    const groups = section.groups ?? [];
    const flat: string[] = [];
    for (const group of groups) for (let i = 0; i < group.span; i += 1) flat.push(group.label);
    entries = row.cells
      .map((text, index) => ({ state: flat[index] ?? `${index + 1}`, text: (text ?? '').trim() }))
      .filter((entry) => entry.text.length > 0);
  }
  return {
    sectionName: section.name,
    groups: section.groups ?? null,
    cols: section.cols ?? null,
    era: row.era || undefined,
    y: row.y,
    mIdx: row.mIdx!,
    leap: Boolean(row.leap),
    entries,
  };
}

export const QINCHU_NOTE = DATA.tables.qinchu.sections.map((s) => ({
  name: s.name,
  months: s.months.length,
}));
