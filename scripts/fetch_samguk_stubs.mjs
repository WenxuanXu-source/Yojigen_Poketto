// Fill the ProofreadPage-transcluded stubs in _corpus/annals/samguksagi
// Stubs contain only <pages index="…"/>; fetch the rendered text via action=parse
// and replace the placeholder file contents, then refresh manifest chars.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = path.join(REPO, '..', '_corpus', 'annals', 'samguksagi');
const CACHE = path.join(REPO, 'scripts', 'cache', 'samguk_stubs');
const PROXY = 'http://127.0.0.1:6789';
const UA = 'BnKnSystem-annals-corpus/1.0 (personal scholarly tool; https://tools.wenxuanxu.uk)';
const API = 'https://zh.wikisource.org/w/api.php';

const TARGETS = [
  { file: '000.txt', title: '三國史記/卷01' },
  { file: '001.txt', title: '三國史記/新羅本紀/卷1' },
  { file: '002.txt', title: '三國史記/新羅本紀/卷1/赫居世 居西干' },
  { file: '003.txt', title: '三國史記/高句麗本紀/卷1' },
  { file: '004.txt', title: '三國史記/卷02' },
  { file: '005.txt', title: '三國史記/新羅本紀/卷2' },
  { file: '033.txt', title: '三國史記/卷13' },
  { file: '048.txt', title: '三國史記/卷28' },
  { file: '054.txt', title: '三國史記/卷34' },
  { file: '071.txt', title: '三國史記/新羅本紀' },
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function curlJson(url) {
  const res = spawnSync('curl', ['-sS', '--proxy', PROXY, '--max-time', '120', '-A', UA, url], {
    encoding: 'buffer',
    maxBuffer: 64 * 1024 * 1024,
  });
  if (res.status !== 0) throw new Error(`curl exit ${res.status}: ${(res.stderr || '').toString('utf8').slice(0, 200)}`);
  const text = res.stdout.toString('utf8');
  if (text.trimStart().startsWith('You are making too many requests')) throw new Error('rate limited');
  return JSON.parse(text);
}

export function htmlToText(html) {
  const start = html.indexOf('prp-pages-output');
  let body = start >= 0 ? html.slice(html.indexOf('>', start) + 1) : html;
  const cut = body.indexOf('<!--');
  if (cut >= 0) body = body.slice(0, cut);
  body = body
    .replace(/<span class="mw-editsection">[\s\S]*?<\/span>\s*<\/span>/g, '')
    .replace(/<style[\s\S]*?<\/style>/g, '')
    .replace(/<script[\s\S]*?<\/script>/g, '')
    .replace(/<\/?span[^>]*>/g, '')
    .replace(/<\/p>|<br\s*\/?>|<\/h[1-6]>|<\/div>|<\/li>|<\/tr>|<\/table>/g, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&#8203;/g, '')
    .replace(/&#95;/g, '_')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)));
  const lines = body
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  return lines.join('\n');
}

fs.mkdirSync(CACHE, { recursive: true });
const manifestPath = path.join(DIR, 'manifest.json');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

for (const target of TARGETS) {
  const slug = target.title.replace(/[\/\s]/g, '_');
  const cacheFile = path.join(CACHE, `${slug}.json`);
  let json;
  if (fs.existsSync(cacheFile)) {
    json = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
  } else {
    const url = `${API}?action=parse&page=${encodeURIComponent(target.title)}&prop=text&format=json&formatversion=2&redirects=1&disableeditsection=1`;
    json = curlJson(url);
    fs.writeFileSync(cacheFile, JSON.stringify(json));
    await sleep(1200);
  }
  if (!json.parse || !json.parse.text) {
    console.log(`${target.file} ${target.title}: PARSE FAIL`);
    continue;
  }
  const text = htmlToText(json.parse.text);
  fs.writeFileSync(path.join(DIR, target.file), `${text}\n`, 'utf8');
  const entry = manifest.chapters.find((c) => c.file === target.file);
  if (entry) entry.chars = text.length;
  console.log(`${target.file} ${target.title}: ${text.length} chars (resolved ${json.parse.title})`);
}

fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
console.log('manifest updated');
