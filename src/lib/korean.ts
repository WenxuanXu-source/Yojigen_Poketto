import raw from '../data/korean_reigns.json';

interface ReignEntry {
  name: string;
  start: number;
  end: number;
}

const data = raw as {
  note: string;
  goryeo: ReignEntry[];
  joseon: ReignEntry[];
  empireFrom: number;
};

export const KOREAN_REIGN_NOTE = data.note;

export interface KoreanKingYear {
  state: string;
  name: string;
  ordinal: number;
}

function hits(list: ReignEntry[], year: number): { name: string; ordinal: number }[] {
  return list
    .filter((entry) => year >= entry.start && year <= entry.end)
    .map((entry) => ({ name: entry.name, ordinal: year - entry.start + 1 }));
}

export function koreanKingYears(year: number): KoreanKingYear[] {
  const result: KoreanKingYear[] = [];
  for (const hit of hits(data.goryeo, year)) result.push({ state: '高麗', ...hit });
  const joseonState = year >= data.empireFrom ? '大韓帝國' : '朝鮮';
  for (const hit of hits(data.joseon, year)) result.push({ state: joseonState, ...hit });
  return result;
}
