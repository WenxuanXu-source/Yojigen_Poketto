import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CHANGBIAN_MAX, CHANGBIAN_MIN, type ChangbianMeta, type ChangbianYear } from './changbian';

const dir = new URL('../../public/data/changbian/', import.meta.url);
const meta = JSON.parse(fs.readFileSync(new URL('meta.json', dir), 'utf8')) as ChangbianMeta;
const years = meta.years.map((y) => JSON.parse(fs.readFileSync(new URL(`y${y}.json`, dir), 'utf8')) as ChangbianYear);

describe('changbian index', () => {
  it('covers 960–1100 with 136 year files and five empty years', () => {
    expect(meta.min).toBe(CHANGBIAN_MIN);
    expect(meta.max).toBe(CHANGBIAN_MAX);
    expect(meta.years.length).toBe(136);
    expect(meta.years[0]).toBe(960);
    expect(meta.years[meta.years.length - 1]).toBe(1100);
    expect(meta.empty).toEqual([1068, 1069, 1094, 1095, 1096]);
    for (const y of meta.empty) {
      expect(meta.years).not.toContain(y);
      expect(fs.existsSync(new URL(`y${y}.json`, dir))).toBe(false);
    }
  });

  it('records the six missing volumes and both lacunae', () => {
    expect(meta.missing).toEqual([141, 180, 302, 359, 366, 383]);
    expect(meta.missingByYear['1043']).toEqual([141]);
    expect(meta.missingByYear['1086']).toEqual([366, 383]);
    expect(meta.gaps).toHaveLength(2);
    expect(meta.gaps[0].text).toContain('治平四年四月至熙寧三年三月');
    expect(meta.gaps[1].text).toContain('元祐八年七月至紹聖四年三月');
  });

  it('has consistent year records without wiki residue', () => {
    let lines = 0;
    for (const rec of years) {
      expect(rec.y, 'year key').toBeGreaterThanOrEqual(960);
      expect(rec.s.length, `${rec.y} segments`).toBeGreaterThan(0);
      for (const seg of rec.s) {
        expect(seg.v).toBeGreaterThanOrEqual(1);
        expect(seg.v).toBeLessThanOrEqual(520);
        expect(seg.e.length, `y${rec.y} v${seg.v} era`).toBeGreaterThan(0);
        expect(seg.a.length, `y${rec.y} v${seg.v} lines`).toBeGreaterThan(0);
        for (const line of seg.a) {
          expect(line).not.toMatch(/\{\{|\[\[|<ref|SKchar|SK notes|YL\||校勘記/i);
        }
        lines += seg.a.length;
      }
    }
    expect(lines).toBe(meta.count.lines);
  });

  it('anchors the opening, 澶淵, the lacuna edges and the ending', () => {
    const get = (y: number) => years.find((rec) => rec.y === y)!.s.map((seg) => seg.a.join('\n')).join('\n');
    expect(get(960)).toContain('陳橋');
    expect(get(960)).toContain('黃袍加太祖身');
    expect(get(1004)).toContain('澶');
    expect(get(1067)).toContain('尊號');
    expect(get(1070)).toContain('熙寧三年');
    expect(get(1093)).toContain('元祐八年');
    expect(get(1097)).toContain('紹聖四年');
    expect(get(1100)).toContain('元符三年');
  });

  it('notes missing volumes inside the affected years', () => {
    const get = (y: number) => years.find((rec) => rec.y === y)!;
    expect(get(1043).n).toContain('卷141原缺');
    expect(get(1067).n).toContain('四月起至熙寧三年三月');
    expect(get(1086).n).toContain('卷366、383原缺');
    expect(get(1100).n).toBe('');
  });

  it('keeps punctuated 卷一 and the 開寶九年 assignment', () => {
    expect(years.find((rec) => rec.y === 960)!.s[0].v).toBe(1);
    const k9 = years.find((rec) => rec.y === 976)!;
    expect(k9.s.map((seg) => seg.v)).toEqual([17]);
    expect(k9.e).toContain('開寶九年');
  });
});
