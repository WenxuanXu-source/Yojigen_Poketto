import { describe, expect, it } from 'vitest';
import { ganzhiOfJdn, jdnFromJulian, julianFromJdn } from './shuorun';
import {
  DONG_REIGNS,
  YINLI_EPOCH_JDN,
  dahanJdn,
  dayForGanzhi,
  findGanzhiInReign,
  findShuoByGanzhi,
  reignForBce,
  resolveInscriptionDate,
  wangnianMonths,
  yinliFromJdn,
  yinliYearMonths,
} from './yinli';

describe('四分術曆元', () => {
  it('前1567年冬至為甲子朔旦', () => {
    expect(YINLI_EPOCH_JDN).toBe(1149431);
    expect(ganzhiOfJdn(YINLI_EPOCH_JDN)).toBe('甲子');
    expect(julianFromJdn(YINLI_EPOCH_JDN)).toEqual({ y: -1566, m: 12, d: 21 });
  });

  it('十五蔀後前427年首日己酉', () => {
    expect(ganzhiOfJdn(YINLI_EPOCH_JDN + 15 * 27759)).toBe('己酉');
  });
});

describe('建丑月序', () => {
  it('武丁二十九年（前1311）正月含大寒、十二月含冬至', () => {
    expect(julianFromJdn(dahanJdn(1311))).toEqual({ y: -1310, m: 1, d: 20 });
    const months = yinliYearMonths(1311);
    expect(months.length).toBe(12);
    expect(months[0].m).toBe(1);
    expect(months[0].start).toBe(1242600);
    expect(months[0].ganzhi).toBe('癸丑');
    expect(months[0].zhongqi).toBe('大寒');
    expect(months[11].m).toBe(12);
    expect(months[11].zhongqi).toBe('冬至');
    expect(months[11].start).toBe(1242925);
    expect(months[11].ganzhi).toBe('戊寅');
  });

  it('日期反查月日', () => {
    const d = yinliFromJdn(1242600)!;
    expect(d.bce).toBe(1311);
    expect(d.month.m).toBe(1);
    expect(d.day).toBe(1);
    expect(d.ganzhi).toBe('癸丑');
    const e = yinliFromJdn(jdnFromJulian(-1310, 11, 24))!;
    expect(e.bce).toBe(1311);
    expect(e.month.m).toBe(11);
    expect(e.day).toBe(13);
    expect(e.ganzhi).toBe('辛酉');
  });

  it('十九年七閏，每歲十二或十三月', () => {
    let leap = 0;
    for (let bce = 1250; bce >= 1231; bce -= 1) {
      const months = yinliYearMonths(bce);
      expect([12, 13]).toContain(months.length);
      if (months.length === 13) {
        leap += 1;
        expect(months[12].leap).toBe(true);
        expect(months[12].m).toBe(13);
        expect(months[12].zhongqi).toBeUndefined();
      }
      for (const m of months) expect([29, 30]).toContain(m.days);
    }
    expect(leap).toBe(7);
  });
});

describe('董譜王年', () => {
  it('王年與西曆互校', () => {
    expect(DONG_REIGNS[0].start).toBe(1398);
    expect(DONG_REIGNS[11].end).toBe(1111);
    const w = reignForBce('dong', 1311)!;
    expect(w.reign.id).toBe('wuding');
    expect(w.wangnian).toBe(29);
    const m = wangnianMonths('dong', 'dixin', 10)!;
    expect(m.bce).toBe(1165);
    const d = wangnianMonths('dong', 'dixin', 2)!;
    expect(d.bce).toBe(1173);
  });

  it('干支查朔', () => {
    const hits = findShuoByGanzhi(0, 1311, 1311);
    expect(hits.every((hit) => hit.month.ganzhi === '甲子')).toBe(true);
    expect(hits.some((hit) => hit.month.m === 1)).toBe(false); // 正月癸丑
    const w = wangnianMonths('dong', 'wuding', 29)!;
    const first = w.months[0];
    expect(dayForGanzhi(first, '癸丑')).toBe(1);
    expect(dayForGanzhi(first, '甲子')).toBe(12);
  });
});

describe('金文曆日', () => {
  it('二祀邲其卣：帝辛二祀正月丙辰', () => {
    const r = resolveInscriptionDate('dong', 'dixin', 2, 1, '丙辰')!;
    expect(r.bce).toBe(1173);
    expect(r.day).toBe(24);
    expect(r.jdn).toBe(jdnFromJulian(-1172, 1, 19));
    expect(r.note).toBeUndefined();
  });

  it('斷代工程帝辛十祀為前1066', () => {
    const r = resolveInscriptionDate('duandai', 'dixin', 10, 9, '甲午')!;
    expect(r.bce).toBe(1066);
    expect(r.month?.m).toBe(9);
  });

  it('武丁期庚申日候選年', () => {
    const hits = findGanzhiInReign('duandai', 'wuding', undefined, '庚申');
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.some((hit) => hit.bce === 1239)).toBe(true);
  });

  it('月序與董說不合時給出說明', () => {
    const r = resolveInscriptionDate('dong', 'dixin', 4, 4, '乙巳')!;
    expect(r.bce).toBe(1171);
    if (r.day === null) expect(r.note).toBeTruthy();
  });
});
