import { describe, expect, it } from 'vitest';
import { annalsForYear, qinchuForMonth, LIUGUO_MAX, LIUGUO_MIN, ZHUIHOU_MIN } from './nianbiao';

describe('annals year tables', () => {
  it('covers 841–207 BCE contiguously', () => {
    expect(ZHUIHOU_MIN).toBe(-840); // 前841
    expect(LIUGUO_MIN).toBe(-475); // 前476
    expect(LIUGUO_MAX).toBe(-206); // 前207
    expect(annalsForYear(-840)).not.toBeNull();
    expect(annalsForYear(-841)).toBeNull();
    expect(annalsForYear(-205)).toBeNull(); // 秦亡後由月表接續
  });

  it('parses the 841 BCE opening row', () => {
    const row = annalsForYear(-840)!;
    expect(row.gz).toBe('庚申');
    expect(row.entries[0]).toEqual({ state: '周', text: expect.stringContaining('共和元年') });
    expect(row.entries.some((e) => e.state === '晉' && e.text.includes('靖侯'))).toBe(true);
  });

  it('parses the 476 BCE opening row of 六國年表', () => {
    const row = annalsForYear(-475)!;
    expect(row.table).toBe('liuguo');
    expect(row.entries[0]).toEqual({ state: '周', text: '元王元年。' });
    expect(row.entries.some((e) => e.state === '秦' && e.text.startsWith('厲共公'))).toBe(true);
  });

  it('captures colspanned rows like 246 BCE (秦 takes merged cell)', () => {
    const row = annalsForYear(-245)!; // 前246，始皇帝元年
    expect(row.entries[0]).toEqual({ state: '秦', text: expect.stringContaining('始皇帝元年') });
  });

  it('captures post-unification whole-row entries as 秦', () => {
    const row = annalsForYear(-208)!; // 前209 二世元年
    expect(row.entries[0]).toEqual({ state: '秦', text: expect.stringContaining('二世元年') });
  });
});

describe('秦楚之際月表', () => {
  it('finds 二世元年七月 陳涉起兵', () => {
    const hit = qinchuForMonth(-208, 7, false)!;
    expect(hit.sectionName).toBe('秦二世期間');
    expect(hit.era).toBe('二世元年');
    expect(hit.entries[0]).toEqual({ state: '楚', text: expect.stringContaining('楚隱王陳涉起兵') });
  });

  it('finds 漢元年十月 子嬰降', () => {
    const hit = qinchuForMonth(-206, 10, false)!;
    expect(hit.entries.some((e) => e.state === '漢' && e.text.includes('子嬰降'))).toBe(true);
    // 十二月 分封天下
    const dec = qinchuForMonth(-206, 12, false)!;
    expect(dec.entries.some((e) => e.text.includes('分天下'))).toBe(true);
  });

  it('finds 滅秦以後 months with group columns', () => {
    const hit = qinchuForMonth(-205, 1, false)!; // 前206 正月，義帝元年
    expect(hit.sectionName).toBe('滅秦以後');
    expect(hit.entries[0]).toEqual({ state: '楚', text: expect.stringContaining('義帝元年') });
    expect(hit.entries.some((e) => e.text.includes('西楚霸王'))).toBe(true);
  });

  it('finds 漢二年後九月', () => {
    const hit = qinchuForMonth(-204, 9, true)!;
    expect(hit.sectionName).toBe('滅秦以後');
    expect(hit.entries.length).toBeGreaterThan(0);
  });

  it('finds 項籍之誅 in 漢五年十二月', () => {
    const hit = qinchuForMonth(-202, 12, false)!;
    expect(hit.entries.some((e) => e.text.includes('誅籍'))).toBe(true);
  });

  it('returns null outside the 月表 window', () => {
    expect(qinchuForMonth(-200, 1, false)).toBeNull();
    expect(qinchuForMonth(-208, 1, false)).toBeNull(); // 元年以七月始
  });
});
