// 先秦兩漢文獻語料抓取（維基文庫 API，帶快取與退避重試）
// 用法：ELECTRON_RUN_AS_NODE=1 Qoder.exe scripts/fetch_renwu_corpus.mjs [--force] [--only=id1,id2]
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { WORKS } from './renwu_works.mjs';

const PROXY = 'http://127.0.0.1:6789';
const UA = 'BnKnSystem-renwu-index/1.0 (personal scholarly tool; https://tools.wenxuanxu.uk)';
const API = 'https://zh.wikisource.org/w/api.php';
const CACHE = process.env.RENWU_CACHE || path.join(os.tmpdir(), 'renwu_cache');
const BLACKLIST = ['註', '注疏', '疏證', '正義', '集解', '集註', '集注', '全覽', '目錄', '導讀', '白話', '新譯', '譯註', '評註', '考證', '彙校', '匯校', '校注', '校釋', '譯本', '序說', '封神', '演義'];

const args = process.argv.slice(2);
const FORCE = args.includes('--force');
const onlyArg = args.find((a) => a.startsWith('--only='));
const ONLY = onlyArg ? new Set(onlyArg.slice(7).split(',')) : null;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const jitter = () => 1800 + Math.floor(Math.random() * 700);

function curl(url, extra = []) {
  const res = spawnSync('curl', ['-sS', '--proxy', PROXY, '--max-time', '150', '-A', UA, ...extra, url], {
    encoding: 'buffer',
    maxBuffer: 256 * 1024 * 1024,
  });
  if (res.status !== 0) throw new Error(`curl exit ${res.status}: ${(res.stderr || '').toString('utf8').slice(0, 300)}`);
  return res.stdout.toString('utf8');
}

async function withRetry(label, fn, attempts = 4) {
  const waits = [3000, 10000, 25000, 60000];
  let lastErr;
  for (let i = 0; i < attempts; i++) {
    try {
      return fn();
    } catch (err) {
      lastErr = err;
      console.error(`  ! retry ${i + 1}/${attempts} ${label}: ${String(err.message || err).slice(0, 200)}`);
      await sleep(waits[Math.min(i, waits.length - 1)]);
    }
  }
  throw lastErr;
}

function toForm(params) {
  return Object.entries(params)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
    .join('&');
}

function apiGet(params) {
  const url = `${API}?${toForm({ ...params, format: 'json' })}`;
  return JSON.parse(curl(url));
}

function apiQueryPost(params) {
  const body = toForm({ ...params, format: 'json', formatversion: '2' });
  const bodyFile = path.join(CACHE, '_last_post.txt');
  fs.writeFileSync(bodyFile, body, 'utf8');
  const raw = curl(API, ['--data-binary', `@${bodyFile}`]);
  return JSON.parse(raw);
}

function chineseNum(s) {
  if (/^\d+$/.test(s)) return parseInt(s, 10);
  const dmap = { 〇: 0, 零: 0, 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
  let total = 0;
  let cur = 0;
  for (const ch of s) {
    if (ch in dmap) cur = cur * 10 + dmap[ch];
    else if (ch === '十') { total += (cur || 1) * 10; cur = 0; }
    else if (ch === '百') { total += (cur || 1) * 100; cur = 0; }
    else if (ch === '千') { total += (cur || 1) * 1000; cur = 0; }
    else { cur = 0; }
  }
  return total + cur;
}

function sortKey(title, prefix) {
  const rest = title.slice(prefix.length);
  const m1 = rest.match(/第([一二三四五六七八九十百零〇\d]+)/);
  if (m1) return chineseNum(m1[1]);
  const m2 = rest.match(/[卷回]([一二三四五六七八九十百零〇\d]+)/);
  if (m2) return chineseNum(m2[1]);
  const m3 = rest.match(/(\d+)/);
  if (m3) return parseInt(m3[1], 10);
  return Number.MAX_SAFE_INTEGER - 1000;
}

async function discover(prefix, skip = []) {
  const titles = [];
  let cont = null;
  for (;;) {
    const params = { action: 'query', list: 'allpages', apprefix: `${prefix}/`, apnamespace: '0', aplimit: 'max' };
    if (cont) params.apcontinue = cont;
    const data = await withRetry(`allpages ${prefix}`, () => apiGet(params));
    for (const p of data?.query?.allpages || []) titles.push(p.title);
    await sleep(jitter());
    if (data?.continue?.apcontinue) cont = data.continue.apcontinue;
    else break;
  }
  const filtered = titles.filter(
    (t) =>
      t.startsWith(`${prefix}/`) &&
      !BLACKLIST.some((b) => t.includes(b)) &&
      !skip.some((s) => t.includes(s)),
  );
  return filtered;
}

async function fetchWikitextBatch(titles) {
  const params = {
    action: 'query',
    prop: 'revisions',
    rvprop: 'content',
    rvslots: 'main',
    titles: titles.join('|'),
    redirects: '1',
  };
  const data = await withRetry(`content x${titles.length}`, () => apiQueryPost(params));
  const byTitle = new Map();
  for (const p of data?.query?.pages || []) {
    if (p.missing) continue;
    const content = p?.revisions?.[0]?.slots?.main?.content;
    if (typeof content === 'string') byTitle.set(p.title, content);
  }
  for (const r of data?.query?.redirects || []) {
    const c = byTitle.get(r.to);
    if (c != null) byTitle.set(r.from, c);
  }
  return byTitle;
}

async function fetchRoot(prefix) {
  const data = await withRetry(`root ${prefix}`, () =>
    apiQueryPost({ action: 'query', prop: 'revisions', rvprop: 'content', rvslots: 'main', titles: prefix, redirects: '1' }),
  );
  const page = (data?.query?.pages || [])[0];
  return page?.revisions?.[0]?.slots?.main?.content || '';
}

function orderByToc(rootText, titles, prefix) {
  const ordered = [];
  const seen = new Set();
  if (rootText) {
    const linkRe = /\[\[([^\]|#]+)(?:[|#][^\]]*)?\]\]/g;
    let m;
    while ((m = linkRe.exec(rootText))) {
      const target = m[1].trim();
      if (titles.includes(target) && !seen.has(target)) {
        seen.add(target);
        ordered.push(target);
      }
    }
  }
  const rest = titles.filter((t) => !seen.has(t));
  rest.sort((a, b) => sortKey(a, prefix) - sortKey(b, prefix) || (a < b ? -1 : a > b ? 1 : 0));
  return [...ordered, ...rest];
}

async function fetchWork(work) {
  const dir = path.join(CACHE, work.id);
  const manifestPath = path.join(dir, 'manifest.json');
  if (!FORCE && fs.existsSync(manifestPath)) {
    const m = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    const complete = m.chapters.every((c) => fs.existsSync(path.join(dir, c.file)));
    if (complete && m.chapters.length > 0) {
      console.log(`[skip] ${work.id} (${m.chapters.length} chapters, ${m.chars} chars)`);
      return m;
    }
  }
  fs.mkdirSync(dir, { recursive: true });

  let titles = await discover(work.ws, work.skip || []);
  let rootText = '';
  try {
    rootText = await fetchRoot(work.ws);
    await sleep(jitter());
  } catch (err) {
    console.error(`  ! root fetch failed ${work.id}: ${String(err.message || err).slice(0, 120)}`);
  }

  if (titles.length === 0) {
    titles = [work.ws]; // 單頁文獻
  } else {
    titles = orderByToc(rootText, titles, work.ws);
  }

  const chapters = [];
  const batchSize = 15;
  for (let i = 0; i < titles.length; i += batchSize) {
    const batch = titles.slice(i, i + batchSize);
    let byTitle;
    try {
      byTitle = await fetchWikitextBatch(batch);
    } catch (err) {
      console.error(`  ! batch fail ${work.id} @${i}: ${String(err.message || err).slice(0, 160)}`);
      byTitle = new Map();
    }
    for (const t of batch) {
      const content = byTitle.get(t);
      if (content == null) {
        console.error(`  ! missing ${t}`);
        continue;
      }
      const idx = String(chapters.length).padStart(3, '0');
      const file = `${idx}.txt`;
      fs.writeFileSync(path.join(dir, file), content);
      chapters.push({ title: t, file, chars: content.length });
    }
    await sleep(jitter());
    console.log(`[${work.id}] ${Math.min(i + batchSize, titles.length)}/${titles.length}`);
  }

  const manifest = {
    id: work.id,
    root: work.ws,
    chapters,
    chars: chapters.reduce((s, c) => s + c.chars, 0),
    fetchedAt: new Date().toISOString(),
  };
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
  console.log(`[done] ${work.id}: ${chapters.length} chapters, ${manifest.chars} chars`);
  return manifest;
}

(async () => {
  fs.mkdirSync(CACHE, { recursive: true });
  const list = WORKS.filter((w) => !ONLY || ONLY.has(w.id));
  console.log(`cache: ${CACHE} | works: ${list.length}`);
  const results = [];
  for (const work of list) {
    try {
      results.push(await fetchWork(work));
    } catch (err) {
      console.error(`[FAIL] ${work.id}: ${String(err.message || err).slice(0, 300)}`);
      results.push({ id: work.id, failed: true });
    }
  }
  const ok = results.filter((r) => !r.failed);
  console.log(
    `\nsummary: ${ok.length}/${list.length} works, ${ok.reduce((s, m) => s + (m.chapters?.length || 0), 0)} pages, ${ok.reduce((s, m) => s + (m.chars || 0), 0)} chars`,
  );
  const failed = results.filter((r) => r.failed).map((r) => r.id);
  if (failed.length) console.log(`failed: ${failed.join(', ')}`);
})();
