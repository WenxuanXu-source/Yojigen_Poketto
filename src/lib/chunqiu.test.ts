import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CHUNQIU_MAX, CHUNQIU_MIN, chunqiuForYear, chunqiuYearLabel, type ChunqiuData } from './chunqiu';

const data = JSON.parse(fs.readFileSync(new URL('../../public/data/chunqiu.json', import.meta.url), 'utf8')) as ChunqiuData;
const years = Object.values(data.years);

describe('chunqiu index', () => {
  it('indexes 256 years from 隱公元年 to 悼公四年', () => {
    expect(years.length).toBe(256);
    expect(data.min).toBe(CHUNQIU_MIN);
    expect(data.max).toBe(CHUNQIU_MAX);
    expect(chunqiuForYear(data, -721)?.g).toBe('隱');
    expect(chunqiuForYear(data, -463)?.g).toBe('悼');
    expect(chunqiuForYear(data, -466)).toBeNull();
  });

  it('has jing, gongyang and guliang for all 242 canonical years', () => {
    const canonical = years.filter((rec) => !(rec.g === '哀' && rec.n > 14) && rec.g !== '悼');
    expect(canonical.length).toBe(242);
    for (const rec of canonical) {
      expect(rec.jing.length, `${rec.g}${rec.n} jing`).toBeGreaterThan(0);
      expect(rec.gy.length, `${rec.g}${rec.n} gy`).toBeGreaterThan(0);
      expect(rec.gl.length, `${rec.g}${rec.n} gl`).toBeGreaterThan(0);
    }
  });

  it('has zuozhuan text for every year and no template residue', () => {
    for (const rec of years) {
      expect(rec.zuo.length, `${rec.g}${rec.n} zuo`).toBeGreaterThan(0);
      for (const text of [rec.jing, rec.zuo, rec.gy, rec.gl]) {
        expect(text).not.toMatch(/[{}]|\[\[|<ref/i);
      }
    }
  });

  it('anchors 隱公元年 texts', () => {
    const rec = chunqiuForYear(data, -721)!;
    expect(rec.jing).toContain('王正月');
    expect(rec.zuo).toContain('惠公元妃孟子');
    expect(rec.zuo).toContain('鄭伯克段于鄢');
    expect(rec.gy).toContain('大一統');
    expect(rec.gl).toContain('謹始');
  });

  it('anchors 哀公十四年 獲麟 and the 悼公 appendix', () => {
    expect(chunqiuForYear(data, -480)!.jing).toContain('西狩獲麟');
    const dao = chunqiuForYear(data, -463)!;
    expect(dao.zuo).toContain('知伯');
    expect(dao.jing).toBe('');
    expect(dao).toMatchObject({ g: '悼', n: 4 });
  });

  it('fills the fragment-sourced 莊18 and 襄25 years', () => {
    const zhuang = chunqiuForYear(data, -675)!;
    expect(zhuang.jing).toContain('日有食之');
    expect(zhuang.zuo).toContain('虢公、晉侯朝王');
    const xiang = chunqiuForYear(data, -547)!;
    expect(xiang.jing).toContain('崔杼弒其君光');
    expect(xiang.zuo).toContain('棠公');
  });

  it('labels years with 元年 for the first year', () => {
    expect(chunqiuYearLabel({ g: '隱', n: 1 })).toBe('隱公元年');
    expect(chunqiuYearLabel({ g: '哀', n: 27 })).toBe('哀公27年');
    expect(chunqiuYearLabel({ g: '悼', n: 4 })).toBe('悼公4年');
  });
});
