import { describe, expect, it } from 'vitest';
import { searchYearNames } from './yearNames';

describe('年號與王年搜索', () => {
  it('以年號紀年定位', () => {
    const result = searchYearNames('貞觀元年');
    expect(result.hits).toHaveLength(1);
    expect(result.hits[0].year).toBe(627);
    expect(result.hits[0].label).toContain('貞觀元年');
  });

  it('年號單稱定位到元年並給出年數', () => {
    const result = searchYearNames('貞觀');
    expect(result.hits).toHaveLength(1);
    expect(result.hits[0].year).toBe(627);
    expect(result.hits[0].label).toBe('唐太宗貞觀（627–649）');
    expect(result.hits[0].note).toBe('凡 23 年');
  });

  it('以載紀年與阿拉伯數字年序', () => {
    expect(searchYearNames('天寶十四載').hits[0].year).toBe(755);
    expect(searchYearNames('貞觀23年').hits[0].year).toBe(649);
  });

  it('同名年號列出候選而不自動定位', () => {
    const result = searchYearNames('建元元年');
    expect(result.hits.map((hit) => hit.year)).toEqual([-139, 343, 479]);
    expect(result.requiresPick).toBe(true);
    expect(result.note).toContain('3 個年號');
  });

  it('並立年號取所屬 segment', () => {
    const result = searchYearNames('建隆元年');
    expect(result.hits).toHaveLength(1);
    expect(result.hits[0].year).toBe(960);
    expect(result.hits[0].label).toBe('宋太祖建隆元年');
  });

  it('魯國王年換算為天文年', () => {
    const first = searchYearNames('魯昭公元年');
    expect(first.hits[0].year).toBe(-540);
    expect(first.hits[0].label).toBe('魯昭公元年');
    expect(first.requiresPick).toBe(false);
    expect(searchYearNames('魯昭公二年').hits[0].year).toBe(-539);
  });

  it('未繫國名的王年要求確認', () => {
    const result = searchYearNames('昭公二年');
    expect(result.hits[0].year).toBe(-539);
    expect(result.requiresPick).toBe(true);
    expect(result.note).toContain('魯國');
  });

  it('王年超出在位年數時不強斷', () => {
    const result = searchYearNames('魯昭公三十三年');
    expect(result.hits).toHaveLength(0);
    expect(result.note).toContain('三十二年');
  });

  it('帝號亦可定位其年號', () => {
    const result = searchYearNames('唐太宗');
    expect(result.hits[0].year).toBe(627);
    expect(result.hits[0].label).toBe('唐太宗貞觀（627–649）');
  });

  it('查無此年號時回報', () => {
    expect(searchYearNames('不存在').hits).toHaveLength(0);
    expect(searchYearNames('').note).toContain('請輸入');
  });
});
