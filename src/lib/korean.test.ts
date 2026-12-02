import { describe, expect, it } from 'vitest';
import { koreanKingYears } from './korean';

describe('高麗朝鮮王年', () => {
  it('918 高麗太祖元年，935 十八年', () => {
    expect(koreanKingYears(918)).toEqual([{ state: '高麗', name: '太祖', ordinal: 1 }]);
    expect(koreanKingYears(935)).toContainEqual({ state: '高麗', name: '太祖', ordinal: 18 });
  });

  it('1392 高麗恭讓王與朝鮮太祖並見', () => {
    expect(koreanKingYears(1392)).toEqual([
      { state: '高麗', name: '恭讓王', ordinal: 4 },
      { state: '朝鮮', name: '太祖', ordinal: 1 },
    ]);
  });

  it('1896 朝鮮高宗，1897 改稱大韓帝國', () => {
    expect(koreanKingYears(1896)).toEqual([{ state: '朝鮮', name: '高宗', ordinal: 33 }]);
    expect(koreanKingYears(1897)).toEqual([{ state: '大韓帝國', name: '高宗', ordinal: 34 }]);
    expect(koreanKingYears(1910)).toEqual([{ state: '大韓帝國', name: '純宗', ordinal: 4 }]);
    expect(koreanKingYears(1911)).toEqual([]);
  });
});
