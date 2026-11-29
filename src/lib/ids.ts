export interface IdsRecord {
  codepoint: string;
  character: string;
  ids: string;
  regions: string;
}

export interface IdsNode {
  operator?: string;
  value?: string;
  children?: IdsNode[];
}

export const idcArity: Record<string, number> = {
  '⿰': 2, '⿱': 2, '⿲': 3, '⿳': 3, '⿴': 2, '⿵': 2,
  '⿶': 2, '⿷': 2, '⿸': 2, '⿹': 2, '⿺': 2, '⿻': 2,
};

export function parseIdsData(text: string): IdsRecord[] {
  const records: IdsRecord[] = [];
  for (const line of text.split('\n')) {
    if (!line || line.startsWith('#')) continue;
    const [codepoint, character, ...sequences] = line.trim().split('\t');
    if (!codepoint || !character) continue;
    for (const sequence of sequences) {
      const regions = sequence.match(/\[[^\]]+\]/g)?.join('') ?? '';
      const ids = sequence.replace(/\[[^\]]+\]/g, '').trim();
      if (ids) records.push({ codepoint, character, ids, regions });
    }
  }
  return records;
}

export function stripIdc(sequence: string) {
  return sequence.replace(/[\u2FF0-\u2FFB〾↔\s]/g, '');
}

export function searchIds(records: IdsRecord[], rawQuery: string, limit = 80) {
  const query = rawQuery.trim();
  if (!query) return [];
  const isSingleCharacter = Array.from(query).length === 1 && !idcArity[query];
  if (isSingleCharacter) return records.filter((record) => record.character === query).slice(0, limit);
  if (/[\u2FF0-\u2FFB]/.test(query)) {
    const exact = records.filter((record) => record.ids === query);
    const partial = exact.length ? [] : records.filter((record) => record.ids.includes(query));
    return [...exact, ...partial].slice(0, limit);
  }
  const compact = query.replace(/\s/g, '');
  return records.filter((record) => stripIdc(record.ids).includes(compact)).slice(0, limit);
}

export function parseIds(sequence: string): IdsNode {
  const characters = Array.from(sequence.trim());
  let position = 0;

  const read = (): IdsNode => {
    const character = characters[position++];
    if (!character) throw new Error('IDS 序列不完整');
    const arity = idcArity[character];
    if (arity) return { operator: character, children: Array.from({ length: arity }, read) };
    if (character === '〾' || character === '↔') return read();
    return { value: character };
  };

  const root = read();
  if (position !== characters.length) throw new Error('IDS 序列末尾有多餘部件');
  return root;
}
