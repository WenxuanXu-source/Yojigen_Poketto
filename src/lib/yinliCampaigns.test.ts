import { describe, expect, it } from 'vitest';
import data from '../data/yinli_campaigns.json';

const campaigns = data.campaigns;
const renfang = campaigns.find((item) => item.id === 'renfang10');
const rows = renfang?.table ?? [];

describe('yinli campaign data', () => {
  it('keeps the five campaign dossiers', () => {
    expect(campaigns.map((item) => item.id)).toEqual(['renfang10', 'renfang15', 'jingfang', 'yufang', 'tufang']);
    for (const campaign of campaigns) {
      expect(campaign.sources.length).toBeGreaterThan(0);
      expect(campaign.views.length).toBeGreaterThan(0);
    }
  });

  it('has all 141 rows numbered without gaps', () => {
    expect(rows).toHaveLength(141);
    expect(rows.map((row) => row.no)).toEqual(Array.from({ length: 141 }, (_, index) => index + 1));
  });

  it('assigns each row to a declared stage and a valid month', () => {
    const stageIds = new Set((renfang?.stages ?? []).map((stage) => stage.id));
    expect(stageIds.size).toBe(9);
    for (const row of rows) {
      expect(row.month).toBeGreaterThanOrEqual(1);
      expect(row.month).toBeLessThanOrEqual(12);
      expect(stageIds.has(row.stage)).toBe(true);
      expect(row.text.length).toBeGreaterThan(0);
      expect(row.ref.length).toBeGreaterThan(0);
    }
    const used = new Set(rows.map((row) => row.stage));
    expect([...stageIds].every((id) => used.has(id))).toBe(true);
  });

  it('keeps inscription texts free of scrape residue', () => {
    for (const row of rows) {
      expect(row.text).not.toContain('⍁');
      expect(row.text).not.toContain('![[');
      expect(row.text).not.toContain('\\');
      expect(row.text).not.toContain('opencc');
      expect(row.ref).not.toMatch(/_/);
    }
  });

  it('records the documented month and ganzhi corrections', () => {
    const byNo = new Map(rows.map((row) => [row.no, row]));
    expect(byNo.get(9)?.month).toBe(10);
    expect(byNo.get(68)?.month).toBe(12);
    expect(byNo.get(73)?.month).toBe(1);
    expect(byNo.get(75)?.month).toBe(1);
    expect(byNo.get(106)?.ganzhi).toBe('戊寅');
    expect(byNo.get(137)?.ganzhi).toBe('庚申');
    expect(byNo.get(139)?.ganzhi).toBeNull();
    expect(byNo.get(141)?.ganzhi).toBeNull();
    expect(byNo.get(1)?.wangnian).toBe(9);
    expect(byNo.get(4)?.wangnian).toBe(10);
    expect(byNo.get(75)?.wangnian).toBe(11);
  });

  it('keeps the campaign years to the nine, ten and eleven sacrifice years', () => {
    for (const row of rows) {
      expect([9, 10, 11]).toContain(row.wangnian);
    }
  });
});
