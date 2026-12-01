import { describe, expect, it } from 'vitest';
import { countChangedCharacters, diffText, type DiffSegment } from './textDiff';

const join = (segments: DiffSegment[]) => segments.map((segment) => segment.text).join('');

describe('diffText', () => {
  it('returns a single unchanged segment for identical text', () => {
    expect(diffText('學而時習之', '學而時習之')).toEqual([{ text: '學而時習之', changed: false }]);
    expect(diffText('', '')).toEqual([]);
  });

  it('marks substituted characters as changed and keeps their originals', () => {
    const segments = diffText('我爱学习', '我愛學習');
    expect(join(segments)).toBe('我愛學習');
    expect(segments).toEqual([
      { text: '我', changed: false },
      { text: '愛學習', changed: true, original: '爱学习' },
    ]);
    expect(countChangedCharacters(segments)).toBe(3);
  });

  it('handles inserted and deleted characters without breaking the result text', () => {
    const inserted = diffText('中文abc', '中文abc！');
    expect(join(inserted)).toBe('中文abc！');
    expect(countChangedCharacters(inserted)).toBe(1);

    const deleted = diffText('中文。。', '中文。');
    expect(join(deleted)).toBe('中文。');
    expect(countChangedCharacters(deleted)).toBe(0);
  });

  it('does not emit adjacent segments with the same state', () => {
    const segments = diffText('發展乾麵線與乾隆', '发展干面线与干隆');
    expect(join(segments)).toBe('发展干面线与干隆');
    for (let index = 1; index < segments.length; index++) {
      expect(segments[index].changed).not.toBe(segments[index - 1].changed);
    }
  });

  it('counts code points rather than UTF-16 units', () => {
    const segments = diffText('x😀', 'x😁');
    expect(join(segments)).toBe('x😁');
    expect(countChangedCharacters(segments)).toBe(1);
    expect(segments[1]).toEqual({ text: '😁', changed: true, original: '😀' });
  });

  it('reconstructs the converted text for varied inputs', () => {
    const alphabet = ['學', '学', '國', '国', '的', '之', '，', '。', 'a', ' '];
    let seed = 42;
    const random = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    };
    const makeText = () => Array.from({ length: Math.floor(random() * 26) }, () => alphabet[Math.floor(random() * alphabet.length)]).join('');

    for (let round = 0; round < 300; round++) {
      const before = makeText();
      const after = makeText();
      const segments = diffText(before, after);
      expect(join(segments)).toBe(after);
      for (let index = 1; index < segments.length; index++) {
        expect(segments[index].changed).not.toBe(segments[index - 1].changed);
      }
    }
  });

  it('falls back gracefully for large heavily rewritten text', () => {
    const before = '學'.repeat(4000) + '國'.repeat(4000);
    const after = '国'.repeat(4000) + '学'.repeat(4000);
    const segments = diffText(before, after);
    expect(join(segments)).toBe(after);
    expect(countChangedCharacters(segments)).toBe(8000);
  });
});
