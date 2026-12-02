// 先秦兩漢注疏語料落地腳本：全部存入 BnKnSystem/_corpus（本機長期保存，不進 git 庫）
// 用法：ELECTRON_RUN_AS_NODE=1 Qoder.exe scripts/fetch_diming_corpus.mjs [--stage=base,dzg,wikisource] [--force]
// 來源：維基文庫（zh.wikisource，CC BY-SA 4.0）；殆知閣 daizhigev20（公有領域古籍文本）
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CORPUS = process.env.DIMING_CORPUS || path.join(REPO, '..', '_corpus');
const RENWU_CACHE = process.env.RENWU_CACHE || path.join(os.tmpdir(), 'renwu_cache');
const PROXY = 'http://127.0.0.1:6789';
const UA = 'BnKnSystem-diming-corpus/1.0 (personal scholarly tool; https://tools.wenxuanxu.uk)';
const WIKISOURCE_API = 'https://zh.wikisource.org/w/api.php';
const DZG_RAW = 'https://raw.githubusercontent.com/garychowcmu/daizhigev20/master/';

const args = process.argv.slice(2);
const FORCE = args.includes('--force');
const stageArg = args.find((a) => a.startsWith('--stage='));
const STAGES = stageArg ? new Set(stageArg.slice(8).split(',')) : new Set(['base', 'dzg', 'wikisource']);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const jitter = (a, b) => a + Math.floor(Math.random() * (b - a));

class RateLimited extends Error {}

function curl(url, extra = []) {
  const res = spawnSync('curl', ['-sS', '--max-time', '180', '-A', UA, ...extra, url], {
    encoding: 'buffer',
    maxBuffer: 512 * 1024 * 1024,
  });
  if (res.status !== 0) throw new Error(`curl exit ${res.status}: ${(res.stderr || '').toString('utf8').slice(0, 200)}`);
  return res.stdout.toString('utf8');
}
function tryCurl(url) {
  const direct = spawnSync('curl', ['-sS', '--noproxy', '*', '--max-time', '180', '-A', UA, url], { encoding: 'buffer', maxBuffer: 512 * 1024 * 1024 });
  if (direct.status === 0 && direct.stdout.length > 0) return direct.stdout.toString('utf8');
  return curl(url, ['--proxy', PROXY]);
}

async function withRateBackoff(label, fn) {
  const waits = [20000, 60000, 180000, 420000, 600000];
  for (let attempt = 0; ; attempt++) {
    try {
      return fn();
    } catch (err) {
      const msg = String(err.message || err);
      const rate = err instanceof RateLimited || /too many requests|ratelimit|rate limit|429/i.test(msg);
      if (attempt >= waits.length) throw err;
      const wait = rate ? waits[attempt] : [5000, 15000, 45000][Math.min(attempt, 2)];
      console.error(`  ! ${rate ? 'RATE-LIMIT' : 'retry'} ${label} (${attempt + 1}/${waits.length}), wait ${Math.round(wait / 1000)}s: ${msg.slice(0, 120)}`);
      await sleep(wait);
    }
  }
}

function saveManifest(patch) {
  const file = path.join(CORPUS, 'manifest.json');
  let m = {};
  try { m = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { /* new */ }
  const src = patch.source;
  delete patch.source;
  m.v = 1;
  m.updatedAt = new Date().toISOString();
  m[patch.key] = { ...(m[patch.key] || {}), ...patch };
  (m.sources ||= {})[src || patch.key] = rawSourceNote(src || patch.key);
  fs.writeFileSync(file, JSON.stringify(m, null, 1));
}
function rawSourceNote(k) {
  if (k === 'base') return '維基文庫各典籍原頁（經 renwu 管線快取），CC BY-SA 4.0';
  if (k === 'dzg') return '殆知閣 daizhigev20 文本庫（公有領域古籍），https://github.com/garychowcmu/daizhigev20';
  if (k.startsWith('wikisource')) return '維基文庫 zh.wikisource，CC BY-SA 4.0';
  return k;
}

// ── 階段一：遷移 renwu 典籍原始快取 ──
function stageBase() {
  const dest = path.join(CORPUS, 'base');
  fs.mkdirSync(dest, { recursive: true });
  const works = fs.readdirSync(RENWU_CACHE).filter((d) => fs.statSync(path.join(RENWU_CACHE, d)).isDirectory());
  let copied = 0;
  for (const w of works) {
    const src = path.join(RENWU_CACHE, w);
    const dst = path.join(dest, w);
    fs.mkdirSync(dst, { recursive: true });
    for (const f of fs.readdirSync(src)) {
      if (!f.endsWith('.txt')) continue;
      const df = path.join(dst, f);
      if (!FORCE && fs.existsSync(df) && fs.statSync(df).size > 0) continue;
      fs.copyFileSync(path.join(src, f), df);
      copied++;
    }
  }
  const man = path.join(RENWU_CACHE, '_manifest.json');
  if (fs.existsSync(man)) fs.copyFileSync(man, path.join(dest, '_manifest.json'));
  console.log(`base: ${works.length} works, ${copied} files copied → ${dest}`);
  saveManifest({ key: 'base', works: works.length });
}

// ── 階段二：殆知閣注疏、水經注系、三家注、楚辭補注 ──
const DZG_FILES = [
  '易藏/易经/周易注疏.txt',
  '儒藏/尚书/尚书注疏.txt',
  '儒藏/诗经/毛诗注疏.txt',
  '儒藏/礼经/周礼注疏.txt',
  '儒藏/礼经/仪礼注疏.txt',
  '儒藏/礼经/礼记注疏.txt',
  '儒藏/春秋/春秋左传注疏.txt',
  '儒藏/春秋/春秋公羊传注疏.txt',
  '儒藏/春秋/春秋穀梁传注疏.txt',
  '儒藏/四书/论语注疏.txt',
  '儒藏/孝经/孝经注疏.txt',
  '儒藏/小学/尔雅注疏.txt',
  '儒藏/四书/孟子注疏.txt',
  '史藏/地理/水经注.txt',
  '史藏/地理/水经注疏.txt',
  '史藏/地理/水经注释.txt',
  '史藏/正史/史记集解三家注索隐正义.txt',
  '史藏/正史/史记集解.txt',
  '史藏/正史/史记索隐.txt',
  '史藏/正史/史记正义.txt',
  '史藏/正史/汉书.txt',
  '史藏/正史/前汉书.txt',
  '诗藏/楚辞/楚辞补注.txt',
];
async function stageDzg() {
  const dest = path.join(CORPUS, 'daizhige');
  fs.mkdirSync(dest, { recursive: true });
  const files = [];
  for (const rel of DZG_FILES) {
    const name = rel.split('/').pop();
    const df = path.join(dest, name);
    if (!FORCE && fs.existsSync(df) && fs.statSync(df).size > 0) {
      files.push({ path: rel, file: name, bytes: fs.statSync(df).size, cached: true });
      console.log('dzg skip', name, fs.statSync(df).size);
      continue;
    }
    const url = DZG_RAW + rel.split('/').map(encodeURIComponent).join('/');
    await withRateBackoff(`dzg ${name}`, () => {
      const body = tryCurl(url);
      if (!body || body.length < 500) throw new Error(`too small: ${body.length}`);
      fs.writeFileSync(df, body);
      files.push({ path: rel, file: name, bytes: body.length });
      console.log('dzg ok', name, body.length);
    });
    await sleep(jitter(600, 1400));
  }
  saveManifest({ key: 'dzg', source: 'dzg', files });
}

// ── 階段三：維基文庫《史記會注考證》《漢書補注》分卷 ──
function wsApi(params) {
  const qs = new URLSearchParams({ format: 'json', formatversion: '2', ...params }).toString();
  const body = curl(`${WIKISOURCE_API}?${qs}`, ['--proxy', PROXY]);
  if (/too many requests/i.test(body.slice(0, 200))) throw new RateLimited(body.slice(0, 200));
  return JSON.parse(body);
}

function htmlToText(html) {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<sup[^>]*class="[^"]*reference[^"]*"[\s\S]*?<\/sup>/gi, '')
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
    .replace(/&#0*160;|&nbsp;/g, ' ').replace(/&amp;/g, '&');
}

function fetchWsPage(title) {
  const j = wsApi({ action: 'parse', page: title, prop: 'wikitext' });
  if (j.error) throw new Error(`api error ${JSON.stringify(j.error).slice(0, 160)}`);
  const wt = j.parse?.wikitext ?? '';
  // 校對頁轉錄（<pages …/>）在 wikitext 中無正文，改取渲染文本
  if (/<pages\s/i.test(wt) && wt.replace(/<pages[^>]*\/>/gi, '').trim().length < 400) {
    const j2 = wsApi({ action: 'parse', page: title, prop: 'text' });
    if (j2.error) throw new Error(`api error ${JSON.stringify(j2.error).slice(0, 160)}`);
    return htmlToText(j2.parse?.text ?? '');
  }
  return wt;
}

function discoverSubpages(prefix) {
  const titles = [];
  let cont = null;
  for (;;) {
    const params = { action: 'query', list: 'allpages', apprefix: prefix, aplimit: '500' };
    if (cont) params.apcontinue = cont;
    const j = wsApi(params);
    for (const p of j.query?.allpages || []) titles.push(p.title);
    if (j.continue?.apcontinue) cont = j.continue.apcontinue;
    else break;
  }
  return titles;
}

function slugFor(title, prefix) {
  const rest = title.slice(prefix.length + 1); // 去掉「前缀/」
  const m = /^卷0*(\d+)([上下]?)$/.exec(rest);
  if (m) return String(Number(m[1])).padStart(3, '0') + (m[2] === '上' ? 'a' : m[2] === '下' ? 'b' : '');
  return rest.replace(/[\\/:*?"<>|]/g, '_');
}

async function fetchCollection(key, prefix, name, explicit = null) {
  const dest = path.join(CORPUS, 'wikisource', key);
  fs.mkdirSync(dest, { recursive: true });
  let titles;
  if (explicit) {
    titles = explicit;
  } else {
    try {
      titles = discoverSubpages(`${prefix}/`);
    } catch (err) {
      console.log(`${key}: discover failed (${String(err.message).slice(0, 100)}), will rely on cache`);
      titles = [];
    }
  }
  const pages = [];
  const seen = new Set();
  const all = [...titles];
  all.sort((a, b) => slugFor(a, prefix).localeCompare(slugFor(b, prefix), 'zh'));
  for (const title of all) {
    const slug = slugFor(title, prefix);
    if (seen.has(slug)) continue;
    seen.add(slug);
    const df = path.join(dest, `${slug}.txt`);
    if (!FORCE && fs.existsSync(df) && fs.statSync(df).size > 200) {
      pages.push({ slug, title, bytes: fs.statSync(df).size, cached: true });
      continue;
    }
    try {
      await withRateBackoff(`ws ${title}`, async () => {
        const body = await fetchWsPageAsync(title);
        if (!body || body.length < 100) throw new Error(`too small: ${body.length}`);
        fs.writeFileSync(df, body);
        pages.push({ slug, title, bytes: body.length });
        console.log(`${key} ok`, slug, body.length);
      });
    } catch (err) {
      pages.push({ slug, title, error: String(err.message).slice(0, 200) });
      console.log(`${key} FAIL`, slug, String(err.message).slice(0, 120));
      if (err instanceof RateLimited) throw err; // 長封禁：中止，允許日後續抓
    }
    await sleep(jitter(3000, 4600));
  }
  const ok = pages.filter((p) => !p.error).length;
  console.log(`${key}: ${ok}/${all.length} pages → ${dest}`);
  saveManifest({ key: `wikisource_${key}`, source: 'wikisource', name, prefix, pages });
  return pages;
}

async function fetchWsPageAsync(title) {
  return fetchWsPage(title);
}

async function stageWikisource() {
  const order = [
    ['hanshu_geo', '漢書', '漢書地理志（卷二十八全卷，溝洫志）', ['漢書/卷028', '漢書/卷029']],
    ['hanshu_buzhu', '漢書補注', '漢書補注', null],
  ];
  for (const [key, prefix, name, explicit] of order) {
    if (!STAGES.has('wikisource') && !STAGES.has(key)) continue;
    try {
      await fetchCollection(key, prefix, name, explicit);
    } catch (err) {
      console.log(`${key}: aborted (${String(err.message).slice(0, 120)}); resume later with same command`);
    }
  }
}

(async () => {
  fs.mkdirSync(CORPUS, { recursive: true });
  if (!fs.existsSync(path.join(CORPUS, 'NOTICE.txt'))) {
    fs.writeFileSync(path.join(CORPUS, 'NOTICE.txt'),
      '本目錄為個人學術用語料庫。\n維基文庫（zh.wikisource.org）文本依 CC BY-SA 4.0 使用；\n殆知閣（github.com/garychowcmu/daizhigev20）文本為公有領域古籍數字化。\n');
  }
  if (STAGES.has('base')) stageBase();
  if (STAGES.has('dzg')) await stageDzg();
  if (STAGES.has('wikisource')) await stageWikisource();
  console.log('done.');
})();
