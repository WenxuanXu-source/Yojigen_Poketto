import { describe, expect, it } from 'vitest';
import { extractChangedWords } from './changedWords';
import { diffText } from './textDiff';

describe('extractChangedWords', () => {
  it('returns nothing when there are no changed characters', () => {
    expect(extractChangedWords([])).toEqual([]);
    expect(extractChangedWords([{ text: '沒有改動', changed: false }])).toEqual([]);
  });

  it('lists words containing changed characters with parts and originals', () => {
    const words = extractChangedWords([
      { text: '這個', changed: true, original: '这个' },
      { text: '軟件', changed: true, original: '软件' },
      { text: '很好', changed: false },
    ]);
    expect(words.map((word) => word.text)).toEqual(['這個', '軟件']);
    expect(words[0]).toEqual({ text: '這個', original: '这个', parts: [{ text: '這個', changed: true }], count: 1 });
  });

  it('splits words into changed and unchanged parts', () => {
    const words = extractChangedWords([
      { text: '學', changed: true, original: '学' },
      { text: '生', changed: false },
    ]);
    expect(words).toEqual([
      { text: '學生', original: '学生', parts: [{ text: '學', changed: true }, { text: '生', changed: false }], count: 1 },
    ]);
  });

  it('ignores changed punctuation and unchanged words', () => {
    expect(extractChangedWords([{ text: '。', changed: true, original: '．' }])).toEqual([]);
  });

  it('deduplicates repeated words and counts occurrences', () => {
    const words = extractChangedWords([
      { text: '國', changed: true, original: '国' },
      { text: '，', changed: false },
      { text: '國', changed: true, original: '国' },
    ]);
    expect(words).toEqual([{ text: '國', original: '国', parts: [{ text: '國', changed: true }], count: 2 }]);
  });

  it('omits the original when characters cannot be paired one to one', () => {
    const words = extractChangedWords([{ text: '資訊', changed: true, original: '信息信息' }]);
    expect(words).toHaveLength(1);
    expect(words[0].text).toBe('資訊');
    expect(words[0].original).toBeUndefined();
  });

  it('works on a real diff of converted text', () => {
    const words = extractChangedWords(diffText('学而时习之，不亦说乎？', '學而時習之，不亦說乎？'));
    const texts = words.map((word) => word.text);
    expect(texts).toContain('學');
    expect(texts).toContain('說');
    expect(words.every((word) => word.parts.some((part) => part.changed))).toBe(true);
  });
});
