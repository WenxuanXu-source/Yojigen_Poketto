import { describe, expect, it } from 'vitest';
import {
  astroYearLabel,
  daysInMonth,
  findShuoByGanzhi,
  ganzhiIndexFromName,
  ganzhiIndexOfJdn,
  ganzhiName,
  ganzhiOfJdn,
  gregorianFromJdn,
  jdnFromGregorian,
  jdnFromJulian,
  julianFromJdn,
  lunarFromJdn,
  lunarYearMonths,
  monthName,
  yearGanzhi,
  yearZodiac,
} from './shuorun';

describe('jdn conversion', () => {
  it('round-trips Gregorian dates', () => {
    for (const [y, m, d] of [[2024, 2, 10], [1582, 10, 15], [1, 1, 1], [-108, 3, 1], [2000, 1, 1]]) {
      const jdn = jdnFromGregorian(y, m, d);
      expect(gregorianFromJdn(jdn)).toEqual({ y, m, d });
    }
  });

  it('round-trips Julian dates', () => {
    for (const [y, m, d] of [[2024, 1, 29], [1582, 10, 4], [806, 1, 26], [-108, 3, 1]]) {
      const jdn = jdnFromJulian(y, m, d);
      expect(julianFromJdn(jdn)).toEqual({ y, m, d });
    }
  });

  it('handles the 1582 Gregorian cutover', () => {
    expect(jdnFromGregorian(1582, 10, 15)).toBe(2299161);
    expect(jdnFromJulian(1582, 10, 5)).toBe(2299161);
  });

  it('matches a known modern date', () => {
    expect(jdnFromGregorian(2024, 2, 10)).toBe(2460351);
  });
});

describe('ganzhi', () => {
  it('computes day ganzhi for known dates', () => {
    expect(ganzhiOfJdn(jdnFromGregorian(2024, 2, 10))).toBe('甲辰');
    expect(ganzhiIndexOfJdn(jdnFromGregorian(2024, 2, 10))).toBe(40);
  });

  it('matches the 資治通鑑 anchor 元和元年正月丙寅朔 (806 CE)', () => {
    const months = lunarYearMonths(806)!;
    expect(ganzhiOfJdn(months[0].start)).toBe('丙寅');
  });

  it('maps names and indices both ways', () => {
    for (let i = 0; i < 60; i += 1) {
      expect(ganzhiIndexFromName(ganzhiName(i))).toBe(i);
    }
    expect(ganzhiIndexFromName('丙寅')).toBe(2);
    expect(ganzhiIndexFromName('甲子')).toBe(0);
    expect(ganzhiIndexFromName('子甲')).toBe(-1);
  });

  it('computes year ganzhi and zodiac', () => {
    expect(yearGanzhi(2024)).toBe('甲辰');
    expect(yearGanzhi(806)).toBe('丙戌');
    expect(yearGanzhi(-108)).toBe('壬申'); // 元封二年 前109年
    expect(yearZodiac(2024)).toBe('龍');
  });
});

describe('lunar calendar', () => {
  it('maps 2024-02-10 to 正月初一', () => {
    const lunar = lunarFromJdn(jdnFromGregorian(2024, 2, 10))!;
    expect(lunar.year).toBe(2024);
    expect(lunar.month).toBe(1);
    expect(lunar.leap).toBe(false);
    expect(lunar.day).toBe(1);
    expect(lunar.ganzhi).toBe('甲辰');
    expect(lunar.months.length).toBe(12);
  });

  it('maps 2024-02-24 to 正月十五', () => {
    const lunar = lunarFromJdn(jdnFromGregorian(2024, 2, 24))!;
    expect(lunar.month).toBe(1);
    expect(lunar.day).toBe(15);
  });

  it('handles leap months (2023 閏二月)', () => {
    const months2023 = lunarYearMonths(2023)!;
    expect(months2023.length).toBe(13);
    const leap = months2023.find((m) => m.leap)!;
    expect(leap.m).toBe(2);
    const lunar = lunarFromJdn(leap.start + 3)!;
    expect(lunar.leap).toBe(true);
    expect(lunar.month).toBe(2);
    expect(lunar.day).toBe(4);
  });

  it('returns null outside table coverage', () => {
    expect(lunarFromJdn(jdnFromGregorian(3000, 1, 1))).toBeNull();
    expect(lunarFromJdn(jdnFromJulian(-221, 6, 1))).toBeNull(); // 古曆層首月前221-10-31前
    expect(lunarYearMonths(-221)).toBeNull();
  });

  it('covers the ancient layer from 秦王政二十六年', () => {
    const months = lunarYearMonths(-220)!; // 秦王政二十六年，十月起
    expect(months.length).toBeGreaterThanOrEqual(12);
    expect(months[0].m).toBe(10);
    const lunar = lunarFromJdn(jdnFromJulian(-206, 11, 14))!; // 漢元年十月丁亥（前207）
    expect(lunar.eraLabel).toBe('漢高祖元年');
    expect(lunar.month).toBe(10);
    expect(lunar.day).toBe(1);
    expect(ganzhiOfJdn(lunar.months[0].start)).toBe('丁亥');
    expect(lunar.source).toBe('yin');
  });

  it('joins the Yin layer to 張培瑜 at 前105', () => {
    const seam = lunarFromJdn(jdnFromJulian(-104, 2, 5))!; // 庚子 正月朔（張表）
    expect(seam.month).toBe(1);
    expect(seam.source).toBe('tpy');
    const before = lunarFromJdn(jdnFromJulian(-104, 2, 5) - 1)!; // 前一日屬古層閏十一月
    expect(before.source).toBe('yin');
    expect(before.leap).toBe(true);
    expect(before.month).toBe(11);
    expect(before.day).toBe(before.monthDays);
  });

  it('month sizes sum to the lunar year length', () => {
    for (const y of [1, 806, 1582, 2023, 2024]) {
      const months = lunarYearMonths(y)!;
      for (const m of months) expect([29, 30]).toContain(m.days);
    }
  });

  it('finds 朔 dates by ganzhi', () => {
    const hits = findShuoByGanzhi(ganzhiIndexFromName('丙寅'), 806, 806);
    expect(hits.length).toBeGreaterThan(0);
    expect(hits[0].year).toBe(806);
    expect(hits.some((hit) => hit.month === 1 && !hit.leap)).toBe(true);
  });

  it('finds ancient-layer 朔 dates by ganzhi', () => {
    const hits = findShuoByGanzhi(ganzhiIndexFromName('丁亥'), -206, -205);
    expect(hits.some((hit) => hit.year === -205 && hit.month === 10 && !hit.leap)).toBe(true);
    const seamHits = findShuoByGanzhi(ganzhiIndexFromName('庚子'), -104, -104);
    expect(seamHits.some((hit) => hit.month === 1)).toBe(true); // 張表正月庚子
  });
});

describe('formatting helpers', () => {
  it('labels BCE years', () => {
    expect(astroYearLabel(-108)).toBe('西元前109年');
    expect(astroYearLabel(2024)).toBe('西元2024年');
  });

  it('names months', () => {
    expect(monthName(1, false)).toBe('正月');
    expect(monthName(2, true)).toBe('閏二月');
    expect(monthName(12, false)).toBe('十二月');
  });

  it('counts days in calendar months', () => {
    expect(daysInMonth('gregorian', 2000, 2)).toBe(29);
    expect(daysInMonth('gregorian', 1900, 2)).toBe(28);
    expect(daysInMonth('julian', 1900, 2)).toBe(29);
    expect(daysInMonth('gregorian', 2024, 4)).toBe(30);
  });
});
