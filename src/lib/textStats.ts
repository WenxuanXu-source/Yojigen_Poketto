export interface TextStats {
  characters: number;
  charactersNoSpaces: number;
  cjkCharacters: number;
  latinWords: number;
  numbers: number;
  totalWords: number;
  paragraphs: number;
  sentences: number;
  lines: number;
  readingMinutes: number;
}

export function getTextStats(text: string): TextStats {
  const cjkCharacters = text.match(/\p{Script=Han}/gu)?.length ?? 0;
  const latinWords = text.match(/[A-Za-z]+(?:[’'-][A-Za-z]+)*/g)?.length ?? 0;
  const numbers = text.match(/(?<![A-Za-z])\d+(?:[.,]\d+)*/g)?.length ?? 0;
  const clean = text.trim();
  const paragraphs = clean ? clean.split(/\n\s*\n/).filter((part) => part.trim()).length : 0;
  const sentences = clean ? clean.split(/[.!?。！？；\n]+/).filter((part) => part.trim()).length : 0;
  const readingMinutes = cjkCharacters / 400 + (latinWords + numbers) / 200;

  return {
    characters: Array.from(text).length,
    charactersNoSpaces: Array.from(text.replace(/\s/g, '')).length,
    cjkCharacters,
    latinWords,
    numbers,
    totalWords: cjkCharacters + latinWords + numbers,
    paragraphs,
    sentences,
    lines: text ? text.split('\n').length : 0,
    readingMinutes,
  };
}

export function stripMarkdown(text: string) {
  return text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^\s{0,3}#{1,6}\s+/gm, '')
    .replace(/^\s*>\s?/gm, '')
    .replace(/^\s*[-+*]\s+/gm, '')
    .replace(/^\s*\d+[.)]\s+/gm, '')
    .replace(/[*_~|]/g, '');
}
