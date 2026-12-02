import { describe, expect, it } from 'vitest';
import { SAMGUK_MAX, SAMGUK_MIN, samgukForYear, samgukKingTitle, samgukReignYear, samgukReigns } from './samguk';

describe('samguk nianbiao', () => {
  it('covers 前57 (astro -56) through 936', () => {
    expect(SAMGUK_MIN).toBe(-56);
    expect(SAMGUK_MAX).toBe(936);
    expect(samgukForYear(-57)).toBeNull();
    expect(samgukForYear(937)).toBeNull();
  });

  it('首行甲子五鳳元年 新羅赫居世即位', () => {
    const year = samgukForYear(-56);
    expect(year).not.toBeNull();
    expect(year!.gz).toBe('甲子');
    expect(year!.china).toContain('五鳳元年');
    const silla = year!.states.find((s) => s.state === '新羅')!;
    expect(silla.king).toBe('朴赫居世居西干');
    expect(silla.cell).toContain('元年');
  });

  it('前37 高句麗東明聖王即位', () => {
    const year = samgukForYear(-36);
    const gg = year!.states.find((s) => s.state === '高句麗')!;
    expect(gg.cell.join('')).toContain('東明聖王');
    expect(gg.king).toBe('東明聖王姓高氏諱朱蒙');
  });

  it('前18 百濟溫祚王即位', () => {
    const year = samgukForYear(-17);
    const bj = year!.states.find((s) => s.state === '百濟')!;
    expect(bj.king).toBe('溫祚王');
  });

  it('661 新羅文武王即位（格中無即位二字依元年推定）', () => {
    const year = samgukForYear(661);
    const silla = year!.states.find((s) => s.state === '新羅')!;
    expect(silla.cell).toContain('文武王武');
    expect(silla.king).toBe('文武王武');
  });

  it('839 閔哀薨神武文聖同年即位 取文聖為當年之王', () => {
    const year = samgukForYear(839);
    const silla = year!.states.find((s) => s.state === '新羅')!;
    expect(silla.cell.join('')).toContain('神武王');
    expect(silla.king).toBe('文聖王慶膺');
  });

  it('668 高句麗亡國之年仍記寶藏王 次年無王', () => {
    expect(samgukForYear(668)!.states.find((s) => s.state === '高句麗')!.king).toBe('寳藏王');
    expect(samgukForYear(669)!.states.find((s) => s.state === '高句麗')!.king).toBeNull();
  });

  it('660 百濟義慈王 次年無王', () => {
    expect(samgukForYear(660)!.states.find((s) => s.state === '百濟')!.king).toBe('義慈王');
    expect(samgukForYear(661)!.states.find((s) => s.state === '百濟')!.king).toBeNull();
  });

  it('935 新羅敬順王 次年亡國無王', () => {
    expect(samgukForYear(935)!.states.find((s) => s.state === '新羅')!.king).toBe('敬順王傅');
    expect(samgukForYear(936)!.states.find((s) => s.state === '新羅')!.king).toBeNull();
  });

  it('王數：新羅五十六 高句麗二十八 百濟三十（表內）', () => {
    expect(samgukReigns['新羅']).toHaveLength(56);
    expect(samgukReigns['高句麗']).toHaveLength(28);
    expect(samgukReigns['百濟']).toHaveLength(30);
  });

  it('918 弓裔推戴敘事不被誤認為即位', () => {
    expect(samgukForYear(918)!.states.find((s) => s.state === '高句麗')!.king).toBeNull();
    expect(samgukReigns['高句麗'].some((r) => r.king.includes('弓裔'))).toBe(false);
  });
});

describe('三韓王年', () => {
  it('前57 新羅赫居世元年；唐元年以前不列中國', () => {
    const rows = samgukReignYear(-56);
    expect(rows).toEqual([{ state: '新羅', king: '朴赫居世居西干', ordinal: 1 }]);
  });

  it('668 新羅文武王八年、高句麗寶藏王二十七年', () => {
    const rows = samgukReignYear(668);
    expect(rows).toContainEqual({ state: '新羅', king: '文武王武', ordinal: 8 });
    expect(rows).toContainEqual({ state: '高句麗', king: '寳藏王', ordinal: 27 });
  });

  it('亡國次年不再列王：660 百濟、661 無百濟，668 高句麗、669 無高句麗', () => {
    expect(samgukReignYear(660).some((row) => row.state === '百濟')).toBe(true);
    expect(samgukReignYear(661).some((row) => row.state === '百濟')).toBe(false);
    expect(samgukReignYear(668).some((row) => row.state === '高句麗')).toBe(true);
    expect(samgukReignYear(669).some((row) => row.state === '高句麗')).toBe(false);
  });

  it('935 新羅敬順王九年，936 表終無王', () => {
    expect(samgukReignYear(935)).toEqual([{ state: '新羅', king: '敬順王傅', ordinal: 9 }]);
    expect(samgukReignYear(936)).toEqual([]);
  });

  it('500 新羅昭知薨智證即位，兩王並書，王年依表文', () => {
    expect(samgukReignYear(500)).toEqual([
      { state: '高句麗', king: '文咨明王羅', ordinal: 9 },
      { state: '百濟', king: '東城王牟大', ordinal: 22 },
      { state: '新羅', king: '炤知麻立干', ordinal: 22 },
      { state: '新羅', king: '智證麻立干王', ordinal: 1 },
    ]);
  });

  it('諡號去名諱與即位敘述', () => {
    expect(samgukKingTitle('敬順王傅')).toBe('敬順王');
    expect(samgukKingTitle('智證麻立干王')).toBe('智證麻立干');
    expect(samgukKingTitle('文武王武')).toBe('文武王');
    expect(samgukKingTitle('東明聖王姓高氏諱朱蒙')).toBe('東明聖王');
  });
});
