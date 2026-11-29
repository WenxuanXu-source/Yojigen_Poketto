import { describe, expect, it } from 'vitest';
import { parseIds, parseIdsData, searchIds, stripIdc } from './ids';

describe('IDS tools', () => {
  it('parses CJKVI records', () => {
    const records = parseIdsData('U+660E\t明\t⿰日月\n');
    expect(records[0]).toMatchObject({ character: '明', ids: '⿰日月' });
  });

  it('finds characters by components', () => {
    const records = parseIdsData('U+660E\t明\t⿰日月\nU+6797\t林\t⿰木木\n');
    expect(searchIds(records, '日月')[0].character).toBe('明');
    expect(stripIdc('⿰日月')).toBe('日月');
  });

  it('parses nested sequences and rejects trailing input', () => {
    expect(parseIds('⿱⿰日月木').children).toHaveLength(2);
    expect(() => parseIds('⿰日月木')).toThrow();
  });
});
