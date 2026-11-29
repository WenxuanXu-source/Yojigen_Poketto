import { describe, expect, it } from 'vitest';
import { getTextStats, stripMarkdown } from './textStats';

describe('getTextStats', () => {
  it('counts Chinese characters and Latin words separately', () => {
    const stats = getTextStats('學而不思則罔，think before you act。共 2 段。');
    expect(stats.cjkCharacters).toBe(8);
    expect(stats.latinWords).toBe(4);
    expect(stats.numbers).toBe(1);
  });

  it('handles empty input', () => {
    expect(getTextStats('')).toMatchObject({ totalWords: 0, characters: 0, paragraphs: 0, lines: 0 });
  });
});

describe('stripMarkdown', () => {
  it('keeps readable content', () => {
    expect(stripMarkdown('# 標題\n**粗體** [連結](https://example.com)')).toContain('標題');
    expect(stripMarkdown('# 標題\n**粗體** [連結](https://example.com)')).toContain('連結');
  });
});
