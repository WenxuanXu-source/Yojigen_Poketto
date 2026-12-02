import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  GUOYU_MAX,
  GUOYU_MIN,
  ZHANGUOCE_MAX,
  ZHANGUOCE_MIN,
  xianshuoForYear,
  type XianshuoData,
} from './xianshuo';

const guoyu = JSON.parse(fs.readFileSync(new URL('../../public/data/guoyu_years.json', import.meta.url), 'utf8')) as XianshuoData;
const zhanguoce = JSON.parse(fs.readFileSync(new URL('../../public/data/zhanguoce_years.json', import.meta.url), 'utf8')) as XianshuoData;

function allEntries(data: XianshuoData) {
  return Object.values(data.years).flat();
}

describe('guoyu year index', () => {
  it('covers 71 years from 幽王二年 to 越滅吳', () => {
    expect(Object.keys(guoyu.years).length).toBe(71);
    expect(guoyu.min).toBe(GUOYU_MIN);
    expect(guoyu.max).toBe(GUOYU_MAX);
    expect(xianshuoForYear(guoyu, -779)?.[0].t).toContain('三川皆震');
    expect(xianshuoForYear(guoyu, -471)).toBeNull();
  });

  it('anchors dated chapters', () => {
    expect(xianshuoForYear(guoyu, -674)?.[0].t).toContain('鄭厲公');
    expect(xianshuoForYear(guoyu, -548)?.map((entry) => entry.t)).toContain('太子晉諫靈王壅穀水');
    expect(xianshuoForYear(guoyu, -631)?.map((entry) => entry.t)).toContain('文公救宋敗楚於城濮');
    expect(xianshuoForYear(guoyu, -493)?.map((entry) => entry.t)).toContain('勾踐滅吳');
    expect(xianshuoForYear(guoyu, -472)?.map((entry) => entry.t)).toContain('句踐滅吳夫差自殺');
  });

  it('keeps every entry clean and complete', () => {
    for (const entry of allEntries(guoyu)) {
      expect(entry.v, entry.t).toBeTruthy();
      expect(entry.d, entry.t).toBeTruthy();
      expect(entry.x.length, entry.t).toBeGreaterThan(20);
      expect(entry.x, entry.t).not.toMatch(/[{}]|\[\[|<ref/i);
    }
  });

  it('does not repeat the same chapter', () => {
    const keys = allEntries(guoyu).map((entry) => `${entry.v}#${entry.t}`);
    expect(new Set(keys).size).toBe(keys.length);
  });
});

describe('zhanguoce year index', () => {
  it('covers 29 years from 三家滅智 to 燕王喜四年', () => {
    expect(Object.keys(zhanguoce.years).length).toBe(29);
    expect(zhanguoce.min).toBe(ZHANGUOCE_MIN);
    expect(zhanguoce.max).toBe(ZHANGUOCE_MAX);
    expect(xianshuoForYear(zhanguoce, -452)?.[0].t).toBe('三晉已破智氏');
    expect(xianshuoForYear(zhanguoce, -249)).toBeNull();
  });

  it('anchors dated chapters', () => {
    expect(xianshuoForYear(zhanguoce, -340)?.[0].t).toBe('齊魏戰於馬陵');
    expect(xianshuoForYear(zhanguoce, -299)?.map((entry) => entry.t)).toContain('雍氏之役');
    expect(xianshuoForYear(zhanguoce, -283)?.map((entry) => entry.t)).toContain('昌國君樂毅為燕昭王合五國之兵而攻齊');
    expect(xianshuoForYear(zhanguoce, -264)?.map((entry) => entry.t)).toContain('趙太后新用事');
    expect(xianshuoForYear(zhanguoce, -259)?.map((entry) => entry.t)).toEqual(['秦攻趙長平', '秦攻趙於長平', '秦趙戰於長平']);
    expect(xianshuoForYear(zhanguoce, -256)?.[0].t).toContain('平原君');
  });

  it('keeps every entry clean and complete', () => {
    for (const entry of allEntries(zhanguoce)) {
      expect(entry.v, entry.t).toBeTruthy();
      expect(entry.d, entry.t).toBeTruthy();
      expect(entry.x.length, entry.t).toBeGreaterThan(20);
      expect(entry.x, entry.t).not.toMatch(/[{}]|\[\[|<ref/i);
    }
  });
});
