import raw from '../data/zh_secondary_eras.json';

interface SecondaryRow {
  y: number;
  items: string[];
}

const data = raw as {
  note: string;
  min: number;
  max: number;
  rows: SecondaryRow[];
};

const byYear = new Map<number, string[]>(data.rows.map((row) => [row.y, row.items]));

export function secondaryChineseEras(year: number): string[] {
  return byYear.get(year) ?? [];
}
