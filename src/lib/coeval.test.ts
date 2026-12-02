import { describe, expect, it } from 'vitest';
import { coevalForYear } from './coeval';

const labels = (year: number) => coevalForYear(year).secondary.map((item) => item.label);

describe('並立紀年', () => {
  it('前722 以周王為主，十二諸侯並列', () => {
    const coeval = coevalForYear(-721);
    expect(coeval.primary?.label).toBe('周 平王四十九年');
    expect(coeval.secondary).toHaveLength(12);
    expect(labels(-721)).toContain('魯 隱公息姑元年');
    expect(labels(-721)).toContain('秦 文公四十四年');
    expect(labels(-721).some((label) => label.startsWith('周 '))).toBe(false);
  });

  it('前403 周威烈王二十三年，列國不重出周', () => {
    expect(coevalForYear(-402).primary?.label).toBe('周 威烈王二十三年');
    expect(labels(-402)).toContain('齊 康公貸二年');
    expect(labels(-402).some((label) => label.startsWith('周 '))).toBe(false);
  });

  it('周亡後主紀年歸秦，秦不重列；前221 仍列齊王建', () => {
    const coeval = coevalForYear(-254);
    expect(coeval.primary?.label).toBe('秦 昭襄王五十二年');
    expect(labels(-254).some((label) => label.startsWith('秦 '))).toBe(false);
    expect(labels(-254).some((label) => label.startsWith('周 '))).toBe(false);
    expect(labels(-220)).toEqual(['齊 王建四十四年']);
  });

  it('668 唐年號為主，三韓並列且百濟已亡', () => {
    const coeval = coevalForYear(668);
    expect(coeval.primary?.label).toBe('唐高宗乾封三年/總章元年');
    expect(labels(668)).toContain('新羅 文武王武8年');
    expect(labels(668)).toContain('高句麗 寳藏王27年');
    expect(labels(668).some((label) => label.startsWith('百濟 '))).toBe(false);
  });

  it('935 後唐年號與新羅、日本並列，三國史記次年終', () => {
    const coeval = coevalForYear(935);
    expect(coeval.primary?.label).toBe('後唐清泰二年');
    expect(labels(935)).toContain('新羅 敬順王傅9年');
    expect(labels(935).some((label) => label.startsWith('日本 '))).toBe(true);
    expect(labels(935).some((label) => label.startsWith('高句麗 '))).toBe(false);
  });

  it('1141 宋年號為主，日本並立年號與越南年號並列', () => {
    const coeval = coevalForYear(1141);
    expect(coeval.primary?.label).toBe('宋高宗紹興十一年');
    expect(labels(1141)).toContain('日本 保延7年');
    expect(labels(1141)).toContain('日本 永治元年');
    expect(labels(1141)).toContain('越南 大定2年');
  });

  it('1897 建陽、光武並見，1908 隆熙，1911 無朝鮮年號', () => {
    expect(labels(1897)).toContain('朝鮮 建陽2年');
    expect(labels(1897)).toContain('朝鮮 光武元年');
    expect(labels(1908)).toContain('朝鮮 隆熙2年');
    expect(labels(1911).some((label) => label.startsWith('朝鮮 '))).toBe(false);
  });

  it('2024 無中國年號，仍列日本年號', () => {
    const coeval = coevalForYear(2024);
    expect(coeval.primary).toBeNull();
    expect(labels(2024)).toContain('日本 令和6年');
  });
});
