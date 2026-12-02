import raw from '../data/samguk_nianbiao.json';

export interface SamgukRow {
  y: number;
  gz: string;
  c: string[][];
}

export interface SamgukReign {
  state: string;
  king: string;
  start: number;
  end: number;
}

export interface SamgukStateYear {
  state: string;
  king: string | null;
  cell: string[];
}

export interface SamgukYear {
  y: number;
  gz: string;
  china: string[];
  states: SamgukStateYear[];
}

const data = raw as unknown as {
  note: string;
  cols: string[];
  startYear: number;
  endYear: number;
  rows: SamgukRow[];
};

export const SAMGUK_MIN = data.startYear;
export const SAMGUK_MAX = data.endYear;
export const SAMGUK_NOTE = data.note;

const STATE_END: Record<string, number> = { 新羅: 935, 高句麗: 668, 百濟: 660 };

const byYear = new Map<number, SamgukRow>(data.rows.map((r) => [r.y, r]));

const ACCESSION_RE = /^(推戴|麾下)/;
const NUMERAL_RE = /^[一二三四五六七八九十百〇]+$/;

function accessionName(line: string): string | null {
  if (ACCESSION_RE.test(line)) return null;
  const m = line.match(/^(.{1,20}?)(?:即位|卽位)/);
  if (!m) return null;
  return m[1].replace(/^始祖/, '').trim();
}

function deriveReigns(state: string, si: number): SamgukReign[] {
  const list: SamgukReign[] = [];
  for (const row of data.rows) {
    const cell = row.c[si] ?? [];
    const found: string[] = [];
    for (const line of cell) {
      const name = accessionName(line);
      if (name) found.push(name);
    }
    if (!found.length && cell.includes('元年')) {
      for (let i = cell.indexOf('元年') - 1; i >= 0; i--) {
        const line = cell[i];
        if (line === '元年' || NUMERAL_RE.test(line)) continue;
        if (line.length <= 12) found.push(line.replace(/^始祖/, '').trim());
        break;
      }
    }
    for (const king of found) list.push({ state, king, start: row.y, end: data.endYear });
  }
  for (let i = 0; i < list.length - 1; i++) list[i].end = list[i + 1].start - 1;
  return list;
}

export const samgukReigns: Record<string, SamgukReign[]> = Object.fromEntries(
  data.cols
    .map((state, si) => [state, si === 0 ? [] : deriveReigns(state, si)] as const)
    .filter(([state]) => state !== '中國'),
);

export interface SamgukReignYear {
  state: string;
  king: string;
  ordinal: number;
}

export function samgukReignYear(astroYear: number): SamgukReignYear[] {
  const result: SamgukReignYear[] = [];
  for (const state of data.cols.slice(1)) {
    if (state === '中國') continue;
    const cap = STATE_END[state];
    if (cap !== undefined && astroYear > cap) continue;
    const reigns = samgukReigns[state];
    if (!reigns?.length) continue;
    let hit: SamgukReign | null = null;
    for (const reign of reigns) {
      if (reign.start <= astroYear) hit = reign;
      else break;
    }
    if (!hit) continue;
    result.push({ state, king: hit.king, ordinal: astroYear - hit.start + 1 });
  }
  return result;
}

function kingForYear(state: string, y: number): string | null {
  const cap = STATE_END[state];
  if (cap !== undefined && y > cap) return null;
  const reigns = samgukReigns[state];
  if (!reigns || !reigns.length) return null;
  let lo = 0;
  let hi = reigns.length - 1;
  let hit: SamgukReign | null = null;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (reigns[mid].start <= y) {
      hit = reigns[mid];
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return hit ? hit.king : null;
}

export function samgukForYear(astroYear: number): SamgukYear | null {
  const row = byYear.get(astroYear);
  if (!row) return null;
  const states = data.cols.slice(1).map((state, idx) => ({
    state,
    king: kingForYear(state, astroYear),
    cell: row.c[idx + 1] ?? [],
  }));
  return { y: row.y, gz: row.gz, china: row.c[0] ?? [], states };
}
