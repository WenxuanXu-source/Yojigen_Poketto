// 編年史料語料落地：宋元明清正史/編年、朝鮮三國、日本、越南典籍 → BnKnSystem/_corpus/annals/<id>
// 用法：ELECTRON_RUN_AS_NODE=1 Qoder.exe scripts/fetch_annals_corpus.mjs [--only=id1,id2] [--force] [--probe]
// 來源：維基文庫 zh.wikisource（CC BY-SA 4.0），帶快取、限速與退避重試
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CORPUS = process.env.DIMING_CORPUS || path.join(REPO, '..', '_corpus');
const OUT_ROOT = path.join(CORPUS, 'annals');
const PROXY = 'http://127.0.0.1:6789';
const UA = 'BnKnSystem-annals-corpus/1.0 (personal scholarly tool; https://tools.wenxuanxu.uk)';
const API = 'https://zh.wikisource.org/w/api.php';
const BLACKLIST = ['/目錄', '/序', '導讀', '白話', '譯註', '解題', '影印', '縮印', '四庫全書總目'];

export const WORKS = [
  // 朝鮮半島
  { id: 'samguksagi', name: '三國史記', ws: '三國史記', era: [-57, 936] },
  { id: 'samgukyusa', name: '三國遺事', ws: '三國遺事', era: [-2333, 1289], skip: ['卷第1'] }, // 數字卷名為重出殘頁，保留漢字卷名
  // 編年（宋代框架）
  { id: 'changbian', name: '續資治通鑑長編', ws: '續資治通鑑長編', era: [960, 1126] },
  { id: 'yaolu', name: '建炎以來繫年要錄', ws: '建炎以來繫年要錄', era: [1127, 1162] },
  // 正史
  { id: 'songshi', name: '宋史', ws: '宋史', era: [960, 1279] },
  { id: 'yuanshi', name: '元史', ws: '元史', era: [1206, 1368] },
  { id: 'mingshi', name: '明史', ws: '明史', era: [1368, 1644] },
  { id: 'qingshigao', name: '清史稿', ws: '清史稿', era: [1616, 1912] },
  // 實錄與蒙古史料
  { id: 'mingshilu', name: '明實錄', ws: '明實錄', era: [1368, 1644] },
  { id: 'qingshilu', name: '清實錄', ws: '清實錄', era: [1616, 1912] },
  { id: 'shengwu', name: '聖武親征錄', ws: '聖武親征錄', era: [1206, 1228] },
  { id: 'mengwuer', name: '元朝秘史', ws: '元朝秘史', era: [1206, 1240] },
  // 日本
  { id: 'rihonshoki', name: '日本書紀', ws: '日本書紀', era: [-660, 697] },
  { id: 'kojiki', name: '古事記', ws: '古事記', era: [-660, 641] },
  { id: 'dainihonshi', name: '大日本史', ws: '大日本史', era: [-660, 1392] },
  // 越南
  { id: 'davyetsu', name: '大越史記全書', ws: '大越史記全書', era: [-2879, 1675] },
];

const args = process.argv.slice(2);
const FORCE = args.includes('--force');
const PROBE = args.includes('--probe');
const onlyArg = args.find((a) => a.startsWith('--only='));
const ONLY = onlyArg ? new Set(onlyArg.slice(7).split(',')) : null;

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
function tryCurl(url, extra = []) {
  const direct = spawnSync('curl', ['-sS', '--noproxy', '*', '--max-time', '120', '-A', UA, ...extra, url], { encoding: 'buffer', maxBuffer: 512 * 1024 * 1024 });
  if (direct.status === 0 && direct.stdout.length > 0) return direct.stdout.toString('utf8');
  return curl(url, ['--proxy', PROXY, ...extra]);
}

function parseJson(raw, label) {
  if (raw.trimStart().startsWith('You are making too many requests')) throw new RateLimited(`rate limited @${label}`);
  try {
    return JSON.parse(raw);
  } catch {
    throw new Error(`bad json @${label}: ${raw.slice(0, 160)}`);
  }
}

async function withBackoff(label, fn) {
  const waits = [30000, 90000, 180000, 420000, 600000];
  for (let attempt = 0; ; attempt++) {
    try {
      return fn();
    } catch (err) {
      const rate = err instanceof RateLimited || /too many requests|429|ratelimit/i.test(String(err.message || err));
      if (attempt >= waits.length) throw err;
      const wait = rate ? waits[attempt] : [5000, 15000, 45000][Math.min(attempt, 2)];
      console.error(`  ! ${rate ? 'RATE-LIMIT' : 'retry'} ${label} (${attempt + 1}/${waits.length}), wait ${Math.round(wait / 1000)}s`);
      await sleep(wait);
    }
  }
}

function toForm(params) {
  return Object.entries(params).map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`).join('&');
}
function apiGet(params) {
  return parseJson(tryCurl(`${API}?${toForm({ ...params, format: 'json' })}`), JSON.stringify(params).slice(0, 120));
}
function apiPost(params) {
  const body = toForm({ ...params, format: 'json', formatversion: '2' });
  const bodyFile = path.join(OUT_ROOT, '_last_post.txt');
  fs.mkdirSync(OUT_ROOT, { recursive: true });
  fs.writeFileSync(bodyFile, body, 'utf8');
  return parseJson(tryCurl(API, ['--data-binary', `@${bodyFile}`]), 'POST');
}

function chineseNum(s) {
  if (/^\d+$/.test(s)) return parseInt(s, 10);
  const dmap = { 〇: 0, 零: 0, 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 兩: 2 };
  let total = 0;
  let cur = 0;
  for (const ch of s) {
    if (ch in dmap) cur = cur * 10 + dmap[ch];
    else if (ch === '十') { total += (cur || 1) * 10; cur = 0; }
    else if (ch === '百') { total += (cur || 1) * 100; cur = 0; }
    else if (ch === '千') { total += (cur || 1) * 1000; cur = 0; }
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
    const params = { action: 'query', list: 'allpages', apprefix: `${prefix}`, apnamespace: '0', aplimit: 'max' };
    if (cont) params.apcontinue = cont;
    const data = await withBackoff(`allpages ${prefix}`, () => apiGet(params));
    for (const p of data?.query?.allpages || []) titles.push(p.title);
    await sleep(jitter(2500, 3500));
    if (data?.continue?.apcontinue) cont = data.continue.apcontinue;
    else break;
  }
  return titles.filter(
    (t) => t !== prefix && (t.startsWith(`${prefix}/`) || t.startsWith(`${prefix} `)) && !BLACKLIST.some((b) => t.includes(b)) && !skip.some((s) => t.endsWith(s)),
  );
}

async function fetchBatch(titles) {
  const data = await withBackoff(`content x${titles.length}`, () =>
    apiPost({ action: 'query', prop: 'revisions', rvprop: 'content', rvslots: 'main', titles: titles.join('|'), redirects: '1' }),
  );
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
  try {
    const data = await withBackoff(`root ${prefix}`, () =>
      apiPost({ action: 'query', prop: 'revisions', rvprop: 'content', rvslots: 'main', titles: prefix, redirects: '1' }),
    );
    const page = (data?.query?.pages || [])[0];
    return { text: page?.revisions?.[0]?.slots?.main?.content || '', missing: !!page?.missing };
  } catch (err) {
    return { text: '', missing: true, err: String(err.message || err) };
  }
}

function orderByToc(rootText, titles, prefix) {
  const ordered = [];
  const seen = new Set();
  if (rootText) {
    const linkRe = /\[\[([^\]|#]+)(?:[|#][^\]]*)?\]\]/g;
    let m;
    while ((m = linkRe.exec(rootText))) {
      const target = m[1].trim();
      if (titles.includes(target) && !seen.has(target)) { seen.add(target); ordered.push(target); }
    }
  }
  const rest = titles.filter((t) => !seen.has(t));
  rest.sort((a, b) => sortKey(a, prefix) - sortKey(b, prefix) || (a < b ? -1 : a > b ? 1 : 0));
  return [...ordered, ...rest];
}

function saveCorpusManifest(entry) {
  const file = path.join(CORPUS, 'manifest.json');
  let m = {};
  try { m = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { /* new */ }
  m.v = 1;
  m.updatedAt = new Date().toISOString();
  (m.annals ||= {})[entry.id] = entry;
  (m.sources ||= {})['annals'] = '維基文庫 zh.wikisource 史部/編年類原頁，CC BY-SA 4.0';
  fs.writeFileSync(file, JSON.stringify(m, null, 1));
}

async function fetchWork(work) {
  const dir = path.join(OUT_ROOT, work.id);
  const manifestPath = path.join(dir, 'manifest.json');
  if (!FORCE && fs.existsSync(manifestPath)) {
    const m = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    const complete = m.failed ? false : m.chapters.every((c) => fs.existsSync(path.join(dir, c.file)));
    if (complete && m.chapters.length > 0) {
      console.log(`[skip] ${work.id} (${m.chapters.length} chapters, ${m.chars} chars)`);
      saveCorpusManifest({ id: work.id, name: work.name, ws: work.ws, chapters: m.chapters.length, chars: m.chars, fetchedAt: m.fetchedAt });
      return m;
    }
  }

  const root = await fetchRoot(work.ws);
  await sleep(jitter(2500, 3500));
  let titles = await discover(work.ws, work.skip || []);
  if (titles.length === 0 && root.missing) {
    console.log(`[absent] ${work.id} (${work.ws})`);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(manifestPath, JSON.stringify({ id: work.id, ws: work.ws, absent: true, failed: true, checkedAt: new Date().toISOString() }, null, 2));
    return { id: work.id, absent: true };
  }
  if (PROBE) {
    console.log(`[probe] ${work.id}: ${titles.length} subpages${root.missing ? ' (root missing)' : ''}`);
    return { id: work.id, probe: titles.length };
  }
  if (titles.length === 0) titles = [work.ws];
  else titles = orderByToc(root.text, titles, work.ws);

  fs.mkdirSync(dir, { recursive: true });
  const chapters = [];
  const batchSize = 10;
  for (let i = 0; i < titles.length; i += batchSize) {
    const batch = titles.slice(i, i + batchSize);
    let byTitle = new Map();
    try {
      byTitle = await fetchBatch(batch);
    } catch (err) {
      console.error(`  ! batch fail ${work.id} @${i}: ${String(err.message || err).slice(0, 160)}`);
    }
    for (const t of batch) {
      const content = byTitle.get(t);
      if (content == null) { console.error(`  ! missing ${t}`); continue; }
      const idx = String(chapters.length).padStart(3, '0');
      const file = `${idx}.txt`;
      fs.writeFileSync(path.join(dir, file), content);
      chapters.push({ title: t, file, chars: content.length });
    }
    console.log(`[${work.id}] ${Math.min(i + batchSize, titles.length)}/${titles.length}`);
    await sleep(jitter(2600, 4200));
  }

  const failed = chapters.length < titles.length;
  const manifest = {
    id: work.id, name: work.name, root: work.ws, chapters,
    chars: chapters.reduce((s, c) => s + c.chars, 0),
    fetchedAt: new Date().toISOString(), failed,
  };
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
  saveCorpusManifest({ id: work.id, name: work.name, ws: work.ws, chapters: chapters.length, chars: manifest.chars, fetchedAt: manifest.fetchedAt, failed });
  console.log(`[done] ${work.id}: ${chapters.length} chapters, ${manifest.chars} chars${failed ? ' (INCOMPLETE)' : ''}`);
  return manifest;
}

(async () => {
  fs.mkdirSync(OUT_ROOT, { recursive: true });
  const list = WORKS.filter((w) => !ONLY || ONLY.has(w.id));
  console.log(`out: ${OUT_ROOT} | works: ${list.length}${PROBE ? ' | PROBE' : ''}`);
  for (const work of list) {
    try {
      await fetchWork(work);
    } catch (err) {
      console.error(`[FAIL] ${work.id}: ${String(err.message || err).slice(0, 300)}`);
    }
    await sleep(jitter(1500, 2600));
  }
  console.log('all done');
})();
