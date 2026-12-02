import { describe, expect, it } from 'vitest';
import { chineseNumeral, reignYearLabel } from './numeral';

describe('中文數字與紀年', () => {
  it('個位至十九', () => {
    expect(chineseNumeral(1)).toBe('一');
    expect(chineseNumeral(9)).toBe('九');
    expect(chineseNumeral(10)).toBe('十');
    expect(chineseNumeral(11)).toBe('十一');
    expect(chineseNumeral(19)).toBe('十九');
  });

  it('二十以上用廿、卅', () => {
    expect(chineseNumeral(20)).toBe('廿');
    expect(chineseNumeral(22)).toBe('廿二');
    expect(chineseNumeral(30)).toBe('三十');
    expect(chineseNumeral(44)).toBe('四十四');
    expect(chineseNumeral(79)).toBe('七十九');
  });

  it('百位', () => {
    expect(chineseNumeral(100)).toBe('一百');
    expect(chineseNumeral(101)).toBe('一百〇一');
    expect(chineseNumeral(110)).toBe('一百一十');
  });

  it('元年與其後', () => {
    expect(reignYearLabel(1)).toBe('元年');
    expect(reignYearLabel(2)).toBe('二年');
    expect(reignYearLabel(22)).toBe('廿二年');
  });
});
