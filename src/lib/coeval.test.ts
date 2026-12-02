import { describe, expect, it } from 'vitest';
import { coevalForYear } from './coeval';

const labels = (year: number) => coevalForYear(year).secondary.map((item) => item.label);

describe('並立紀年', () => {
  it('前722 以周王為主，十二諸侯並列，君主止書諡號', () => {
    const coeval = coevalForYear(-721);
    expect(coeval.primary?.label).toBe('周 平王四十九年');
    expect(coeval.secondary).toHaveLength(12);
    expect(labels(-721)).toContain('魯 隱公元年');
    expect(labels(-721)).toContain('秦 文公四十四年');
    expect(labels(-721)).toContain('鄭 莊公二十二年');
    expect(labels(-721).some((label) => label.startsWith('周 '))).toBe(false);
  });

  it('前403 周威烈王二十三年，列國不重出周', () => {
    expect(coevalForYear(-402).primary?.label).toBe('周 威烈王二十三年');
    expect(labels(-402)).toContain('齊 康公二年');
    expect(labels(-402).some((label) => label.startsWith('周 '))).toBe(false);
  });

  it('周亡後主紀年歸秦，秦不重列；前221 仍列齊王建', () => {
    const coeval = coevalForYear(-254);
    expect(coeval.primary?.label).toBe('秦 昭襄王五十二年');
    expect(labels(-254).some((label) => label.startsWith('秦 '))).toBe(false);
    expect(labels(-254).some((label) => label.startsWith('周 '))).toBe(false);
    expect(labels(-220)).toEqual(['齊 王建四十四年']);
  });

  it('500 年：北魏、大和、三韓依序並列，新羅轉年兩王並書', () => {
    const coeval = coevalForYear(500);
    expect(coeval.primary?.label).toBe('齊永元二年');
    expect(labels(500)).toEqual([
      '北魏宣武帝景明元年',
      '大和武烈大王三年',
      '高句麗文咨明王九年',
      '百濟東城王廿二年',
      '新羅炤知麻立干廿二年，智證麻立干元年',
    ]);
  });

  it('668 唐年號為主，日本大和、高句麗與統一新羅並列，百濟已亡', () => {
    const coeval = coevalForYear(668);
    expect(coeval.primary?.label).toBe('唐高宗乾封三年/總章元年');
    expect(labels(668)).toEqual([
      '大和天智大王元年',
      '高句麗寳藏王廿七年',
      '統一新羅文武王八年',
    ]);
  });

  it('935 後唐年號與日本、統一新羅、高麗並列', () => {
    const coeval = coevalForYear(935);
    expect(coeval.primary?.label).toBe('後唐清泰二年');
    expect(labels(935)).toEqual(['日本 承平五年', '統一新羅敬順王九年', '高麗太祖十八年']);
    expect(labels(935).some((label) => label.startsWith('高句麗 '))).toBe(false);
  });

  it('1141 宋年號為主，日本並立年號、越南年號、高麗王年依序', () => {
    const coeval = coevalForYear(1141);
    expect(coeval.primary?.label).toBe('宋高宗紹興十一年');
    expect(labels(1141)).toEqual([
      '金熙宗皇統元年',
      '日本 保延七年／永治元年',
      '越南 大定二年',
      '高麗仁宗十九年',
    ]);
  });

  it('1897 建陽、光武並見於大韓帝國高宗年下，1908 隆熙，1911 無朝鮮紀年', () => {
    expect(labels(1897)).toEqual([
      '日本 明治三十年',
      '越南 成泰九年',
      '大韓帝國高宗三十四年（建陽二年／光武元年）',
    ]);
    expect(labels(1908)).toContain('大韓帝國純宗二年（隆熙二年）');
    expect(labels(1911).some((label) => label.startsWith('朝鮮') || label.startsWith('大韓帝國'))).toBe(false);
  });

  it('2024 無中國年號，仍列日本年號', () => {
    const coeval = coevalForYear(2024);
    expect(coeval.primary).toBeNull();
    expect(labels(2024)).toEqual(['日本 令和六年']);
  });
});
