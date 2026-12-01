import type { DiffSegment } from './textDiff';

export interface ChangedWordPart {
  text: string;
  changed: boolean;
}

export interface ChangedWord {
  text: string;
  original?: string;
  parts: ChangedWordPart[];
  count: number;
}

interface CharMeta {
  text: string;
  changed: boolean;
  original?: string;
}

export function extractChangedWords(segments: DiffSegment[]): ChangedWord[] {
  const chars: CharMeta[] = [];
  for (const segment of segments) {
    const codePoints = Array.from(segment.text);
    const originals = segment.original === undefined ? null : Array.from(segment.original);
    const paired = originals && originals.length === codePoints.length ? originals : null;
    for (let index = 0; index < codePoints.length; index++) {
      chars.push({ text: codePoints[index], changed: segment.changed, original: paired ? paired[index] : undefined });
    }
  }
  if (!chars.some((char) => char.changed)) return [];

  const boundaryToIndex = new Map<number, number>();
  let utf16 = 0;
  for (let index = 0; index < chars.length; index++) {
    boundaryToIndex.set(utf16, index);
    utf16 += chars[index].text.length;
  }
  boundaryToIndex.set(utf16, chars.length);

  const text = chars.map((char) => char.text).join('');
  const words = new Map<string, ChangedWord>();

  for (const item of new Intl.Segmenter('zh', { granularity: 'word' }).segment(text)) {
    if (!item.isWordLike) continue;
    const start = boundaryToIndex.get(item.index);
    const end = boundaryToIndex.get(item.index + item.segment.length);
    if (start === undefined || end === undefined) continue;

    const slice = chars.slice(start, end);
    if (!slice.some((char) => char.changed)) continue;

    const parts: ChangedWordPart[] = [];
    let originalText = '';
    let originalComplete = true;
    for (const char of slice) {
      const last = parts[parts.length - 1];
      if (last && last.changed === char.changed) last.text += char.text;
      else parts.push({ text: char.text, changed: char.changed });

      if (char.changed) {
        if (char.original === undefined) originalComplete = false;
        else originalText += char.original;
      } else {
        originalText += char.text;
      }
    }

    const wordText = parts.map((part) => part.text).join('');
    const original = originalComplete && originalText !== wordText ? originalText : undefined;
    const key = `${wordText}\u0000${original ?? ''}`;
    const existing = words.get(key);
    if (existing) existing.count += 1;
    else words.set(key, { text: wordText, original, parts, count: 1 });
  }

  return [...words.values()];
}
