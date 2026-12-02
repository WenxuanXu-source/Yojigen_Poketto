import { describe, expect, it } from 'vitest';
import { buddhistYear, eraLabel, hijriFromJdn, japanEras, japanPolity, japanSovereigns, japanSovereignTitle, vietnamEras, zhEraForYear } from './eras';
import { jdnFromGregorian, jdnFromJulian } from './shuorun';

describe('佛曆', () => {
  it('佛曆＝西曆＋543', () => {
    expect(buddhistYear(2026)).toBe(2569);
    expect(buddhistYear(1)).toBe(544);
    expect(buddhistYear(-542)).toBe(1);
    expect(buddhistYear(-220)).toBe(323);
  });
});

describe('回曆（表曆）', () => {
  it('紀元元日：622-07-16 儒略曆＝1年1月1日', () => {
    expect(hijriFromJdn(jdnFromJulian(622, 7, 16))).toEqual({ y: 1, m: 1, d: 1 });
  });

  it('2000-04-06＝1421年1月1日', () => {
    expect(hijriFromJdn(jdnFromGregorian(2000, 4, 6))).toEqual({ y: 1421, m: 1, d: 1 });
  });

  it('2026-12-02＝1448年6月21日', () => {
    expect(hijriFromJdn(jdnFromGregorian(2026, 12, 2))).toEqual({ y: 1448, m: 6, d: 21 });
  });

  it('紀元前無回曆', () => {
    expect(hijriFromJdn(jdnFromGregorian(600, 1, 1))).toBeNull();
    expect(hijriFromJdn(jdnFromGregorian(-220, 1, 1))).toBeNull();
  });
});

describe('日本年號', () => {
  it('大化元年（645）', () => {
    const hits = japanEras(645);
    expect(hits.map((hit) => eraLabel(hit))).toContain('大化元年');
  });

  it('2020＝令和二年，天皇德仁', () => {
    const hits = japanEras(2020);
    expect(hits).toHaveLength(1);
    expect(eraLabel(hits[0])).toBe('令和二年');
    expect(hits[0].monarch).toContain('德仁');
  });

  it('2019＝平成三十一年與令和元年並見', () => {
    const labels = japanEras(2019).map((hit) => eraLabel(hit));
    expect(labels).toContain('平成三十一年');
    expect(labels).toContain('令和元年');
  });

  it('南北朝並立：1336＝建武三年與延元元年', () => {
    const labels = japanEras(1336).map((hit) => eraLabel(hit));
    expect(labels).toContain('建武三年');
    expect(labels).toContain('延元元年');
  });

  it('範圍外與年號中斷期無結果', () => {
    expect(japanEras(644)).toEqual([]);
    expect(japanEras(660)).toEqual([]);
  });

  it('無年號時以大王、天皇在位年計，701 改稱日本', () => {
    expect(japanSovereigns(500)).toEqual([{ name: '武烈', ordinal: 3 }]);
    expect(japanPolity(500)).toBe('大和');
    expect(japanSovereignTitle(500)).toBe('大王');
    expect(japanSovereigns(700)).toEqual([{ name: '文武', ordinal: 4 }]);
    expect(japanPolity(700)).toBe('大和');
    expect(japanPolity(701)).toBe('日本');
    expect(japanSovereignTitle(701)).toBe('天皇');
  });
});

describe('中國年號', () => {
  it('秦漢紀年與歲首', () => {
    expect(zhEraForYear(-220)).toBe('秦始皇二十六年');
    expect(zhEraForYear(-205)).toBe('漢高祖元年');
    expect(zhEraForYear(-139)).toBe('漢武帝建元元年');
    expect(zhEraForYear(-104)).toBe('漢武帝元封六年');
  });

  it('唐宋明清抽樣', () => {
    expect(zhEraForYear(627)).toBe('唐太宗貞觀元年');
    expect(zhEraForYear(755)).toBe('唐玄宗天寶十四載');
    expect(zhEraForYear(1644)).toBe('明思宗崇禎十七年/清世祖順治元年');
    expect(zhEraForYear(1911)).toBe('清宣統三年');
  });

  it('改元並列與範圍', () => {
    expect(zhEraForYear(960)).toContain('宋太祖建隆元年');
    expect(zhEraForYear(1912)).toBeNull();
    expect(zhEraForYear(-221)).toBeNull();
    expect(zhEraForYear(2201)).toBeNull();
  });
});

describe('越南年號', () => {
  it('丁朝太平元年（970）', () => {
    const hits = vietnamEras(970);
    expect(hits).toHaveLength(1);
    expect(eraLabel(hits[0])).toBe('太平元年');
    expect(hits[0].monarch).toContain('丁部領');
  });

  it('嘉隆元年（1802）', () => {
    expect(vietnamEras(1802).map((hit) => eraLabel(hit))).toContain('嘉隆元年');
  });

  it('保大末年（1944）與阮朝之後', () => {
    expect(vietnamEras(1944).map((hit) => eraLabel(hit))).toContain('保大十九年');
    expect(vietnamEras(1946)).toEqual([]);
  });

  it('制度之前無年號', () => {
    expect(vietnamEras(543)).toEqual([]);
  });
});
