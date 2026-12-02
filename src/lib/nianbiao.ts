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
