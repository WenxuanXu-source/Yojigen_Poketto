#!/usr/bin/env node
// 從維基百科（中文版）日本年號列表、越南年號列表 wikitext 解析年號表。
// 產出 src/data/era_lists.json { note, jp: [{n,m,s,e}], vn: [...] }，年級粒度。
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as OpenCC from 'opencc-js';

const s2t = OpenCC.Converter({ from: 'cn', to: 'tw' });
const here = dirname(fileURLToPath(import.meta.url));
const cacheDir = join(here, 'cache', 'era_lists');
const outFile = join(here, '..', 'src', 'data', 'era_lists.json');

function stripTemplates(text) {
  let out = '';
  let depth = 0;
  for (let i = 0; i < text.length; i += 1) {
    if (text[i] === '{' && text[i + 1] === '{') { depth += 1; i += 1; continue; }
    if (text[i] === '}' && text[i + 1] === '}' && depth > 0) { depth -= 1; i += 1; continue; }
    if (depth === 0) out += text[i];
  }
  return out;
}

// {{僻字|X|...}} 先展開再走通式去模板
function expandRareChars(text) {
  return text.replace(/\{\{僻字\|([^|}]+)\|[^}]*\}\}/g, '$1');
}

function stripTags(text) {
  return text.replace(/<ref[^>]*\/>/g, '').replace(/<ref[^>]*>[\s\S]*?<\/ref>/g, '').replace(/<[^>]+>/g, '');
}

function stripLinks(text) {
  return text.replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, '$2').replace(/\[\[([^\]]+)\]\]/g, '$1');
}

function cleanCell(text) {
  let s = expandRareChars(text);
  s = stripTemplates(s);
  s = stripTags(s);
  s = stripLinks(s);
  s = s.replace(/'''/g, '').replace(/&nbsp;/g, ' ');
  return s.replace(/\s+/g, ' ').trim();
}

function parseYearRange(rangeText) {
  const clean = cleanCell(rangeText.replace(/<br\s*\/?>/gi, ' '));
  const toPresent = /至今/.test(clean);
  const years = [];
  for (const match of clean.matchAll(/(前)?(\d{1,4})年/g)) {
    years.push(match[1] ? 1 - Number.parseInt(match[2], 10) : Number.parseInt(match[2], 10));
  }
  if (!years.length) return null;
  const start = Math.min(...years);
  const end = toPresent ? null : Math.max(...years);
  if (end !== null && end < start) return null;
  return { start, end };
}

function splitCells(rowBody) {
  const lines = rowBody.split('\n').filter((line) => line.trim() !== '');
  const cells = [];
  for (const line of lines) {
    const trimmed = line.trimStart();
    if (trimmed.startsWith('!')) {
      cells.push({ monarch: true, text: trimmed.replace(/^!\s*(colspan\s*=\s*"?\d+"?\s*\|)?/i, '') });
    } else if (trimmed.startsWith('|')) {
      const inner = trimmed.replace(/^\|\s*/, '');
      if (inner.includes('||')) {
        for (const part of inner.split('||')) cells.push({ monarch: false, text: part });
      } else {
        cells.push({ monarch: false, text: inner });
      }
    }
  }
  return cells;
}

function parseTable(tableText, kind) {
  const captionMatch = tableText.match(/\|\+(.*)/);
  const caption = captionMatch ? cleanCell(captionMatch[1]) : '';
  if (/古代年號|私年號/.test(caption)) return [];
  const header = tableText.slice(0, Math.min(tableText.length, 800));
  if (/所屬天皇/.test(header)) return [];

  const rows = tableText.split(/^\|-{1,2}[^\n]*$/m);
  const entries = [];
  let monarch = '';
  let skipGrey = false;
  const rowMarks = tableText.match(/^\|-{1,2}[^\n]*$/gm) ?? [];

  for (let index = 1; index < rows.length; index += 1) {
    const mark = rowMarks[index - 1] ?? '';
    skipGrey = /bgcolor\s*=\s*#C0C0C0/i.test(mark);
    const body = rows[index].replace(/^\n+/, '');
    const cells = splitCells(body);
    if (!cells.length) continue;
    if (cells[0].monarch) {
      let name = cleanCell(cells[0].text).replace(/（在位[^）]*）\s*$/, '').trim();
      if (name) monarch = name;
      continue;
    }
    if (skipGrey) continue;
    if (cells.length < 2) continue;
    const name = cleanCell(cells[0].text);
    if (!name || name === '-' || /^年號|^年号/.test(name)) continue;
    const rangeRaw = cells[1].text;
    if (/colspan\s*=/i.test(rangeRaw)) continue;
    const range = parseYearRange(rangeRaw);
    if (!range) continue;
    entries.push({ n: s2t(name), m: monarch ? s2t(monarch) : '', s: range.start, e: range.end });
  }
  void kind;
  return entries;
}

function parsePage(file, kind) {
  const text = readFileSync(join(cacheDir, file), 'utf8');
  const tables = text.match(/^\{\|[\s\S]*?^\|\}/gm) ?? [];
  const all = [];
  for (const table of tables) all.push(...parseTable(table, kind));
  // 去重：同名同年起（防止同一表被重複匹配）
  const seen = new Set();
  const deduped = [];
  for (const entry of all) {
    const key = `${entry.n}|${entry.s}|${entry.e}`;
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push(entry);
  }
  deduped.sort((a, b) => a.s - b.s || (a.e ?? 9999) - (b.e ?? 9999));
  return deduped;
}

const jp = parsePage('japan_zh.wikitext', 'jp');
const vn = parsePage('vietnam_zh.wikitext', 'vn');

function verify(list, label, anchors) {
  console.log(`${label}: ${list.length} 條`);
  let prev = -Infinity;
  let bad = 0;
  for (const entry of list) {
    if (entry.s < prev - 0 && entry.s < 0) bad += 1;
    prev = Math.max(prev, entry.s);
    if (entry.e !== null && entry.e < entry.s) {
      console.log(`  ! ${entry.n} ${entry.s}-${entry.e} 終年早於始年`);
      bad += 1;
    }
  }
  for (const [name, year] of anchors) {
    const hit = list.find((entry) => entry.n === name && entry.s === year);
    console.log(`  ${hit ? 'OK ' : 'MISS'} ${name} ${year}${hit ? `（${hit.s}-${hit.e ?? '今'}，${hit.m}）` : ''}`);
    if (!hit) bad += 1;
  }
  console.log(`  ${list.slice(0, 3).map((entry) => `${entry.n}${entry.s}`).join('、')} … ${list.slice(-3).map((entry) => `${entry.n}${entry.s}`).join('、')}`);
  return bad;
}

let failures = 0;
failures += verify(jp, '日本年號', [['大化', 645], ['天平', 729], ['應永', 1394], ['明治', 1868], ['令和', 2019]]);
failures += verify(vn, '越南年號', [['太平', 970], ['順天', 1010], ['嘉隆', 1802], ['明命', 1820], ['保大', 1926]]);

if (failures) {
  console.error(`驗證失敗 ${failures} 項`);
  process.exitCode = 1;
} else {
  const payload = {
    note: '日本（大化645年起，含南朝並立年號）與越南（天德544年起）歷代年號，自 zh.wikipedia「日本年號列表」「越南年號列表」解析，年級對齊；分裂時期並立年號存並列示。',
    jp,
    vn,
  };
  writeFileSync(outFile, JSON.stringify(payload));
  const bytes = readFileSync(outFile).length;
  console.log(`寫入 ${outFile}（${(bytes / 1024).toFixed(1)}KB）`);
}
