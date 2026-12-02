import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { YAOLU_MAX, YAOLU_MIN, type YaoluMeta, type YaoluYear } from './yaolu';

const dir = new URL('../../public/data/yaolu/', import.meta.url);
const meta = JSON.parse(fs.readFileSync(new URL('meta.json', dir), 'utf8')) as YaoluMeta;
const years = meta.years.map((y) => JSON.parse(fs.readFileSync(new URL(`y${y}.json`, dir), 'utf8')) as YaoluYear);

describe('yaolu index', () => {
  it('covers 1127–1162 with 36 contiguous year files', () => {
    expect(meta.min).toBe(YAOLU_MIN);
    expect(meta.max).toBe(YAOLU_MAX);
    expect(meta.years.length).toBe(36);
    expect(meta.years[0]).toBe(1127);
    expect(meta.years[meta.years.length - 1]).toBe(1162);
    expect(meta.empty).toEqual([]);
    expect(meta.gaps).toEqual([]);
    expect(meta.years).toEqual(Array.from({ length: 36 }, (_, i) => 1127 + i));
  });

  it('keeps every one of the 200 volumes exactly once', () => {
    const seen = new Map<number, number>();
    for (const rec of years) {
      for (const seg of rec.s) {
        expect(seen.has(seg.v), `volume ${seg.v} repeated in ${rec.y}`).toBe(false);
        seen.set(seg.v, rec.y);
      }
    }
    expect(seen.size).toBe(200);
    expect([...seen.keys()].sort((a, b) => a - b)).toEqual(Array.from({ length: 200 }, (_, i) => i + 1));
  });

  it('has consistent year records without wiki residue', () => {
    let lines = 0;
    for (const rec of years) {
      expect(rec.y, 'year key').toBeGreaterThanOrEqual(1127);
      expect(rec.s.length, `${rec.y} segments`).toBeGreaterThan(0);
      for (const seg of rec.s) {
        expect(seg.e.length, `y${rec.y} v${seg.v} era`).toBeGreaterThan(0);
        expect(seg.a.length, `y${rec.y} v${seg.v} lines`).toBeGreaterThan(0);
        for (const line of seg.a) {
          expect(line).not.toMatch(/\{\{|\[\[|<ref|SKchar|SK notes|YL\||color\||校勘記|⿰|⿱/);
        }
        lines += seg.a.length;
      }
    }
    expect(lines).toBe(meta.count.lines);
    expect(meta.count).toEqual({ years: 36, lines: 19601, vols: 200, punctVols: 165 });
  });

  it('labels each year from its opening heading', () => {
    for (const rec of years) {
      expect(rec.e, `y${rec.y}`).toMatch(/^(建炎|紹興)(?:元|[0-9一二三四五六七八九十百有]+)年(?:春正月)?$/);
    }
    expect(years.find((rec) => rec.y === 1127)!.e).toBe('建炎元年春正月');
    expect(years.find((rec) => rec.y === 1141)!.e).toBe('紹興十一年');
  });

  it('anchors the opening, 苗劉, 秦檜, 岳飛, 采石 and the abdication', () => {
    const get = (y: number) => years.find((rec) => rec.y === y)!.s.map((seg) => seg.a.join('\n')).join('\n');
    expect(get(1127)).toContain('建炎元年');
    expect(get(1129)).toContain('苗傅');
    expect(get(1138)).toContain('秦檜');
    expect(get(1141)).toContain('岳飛');
    expect(get(1161)).toContain('采石');
    expect(get(1162)).toContain('内禪');
  });

  it('assigns 卷一百三十九 to 紹興十一年, not the upstream typo 十三年', () => {
    const y1141 = years.find((rec) => rec.y === 1141)!;
    expect(y1141.e).toContain('紹興十一年');
    expect(y1141.s[0].v).toBe(139);
    expect(y1141.s[0].a[0]).toContain('紹興十一年');
    expect(y1141.s[0].a[0]).toContain('辛酉');
    expect(y1141.s.map((seg) => seg.v)).toEqual([139, 140, 141, 142, 143]);
    const y1143 = years.find((rec) => rec.y === 1143)!;
    expect(y1143.s.map((seg) => seg.v)).toEqual([148, 149, 150]);
  });
});
