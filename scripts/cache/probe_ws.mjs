// 維基文庫標題結構探測（UTF-8 安全）
import { spawnSync } from 'node:child_process';

const Q = 'https://zh.wikisource.org/w/api.php';
const UA = 'BnKnSystem-diming-corpus/1.0';
const PROXY = 'http://127.0.0.1:6789';

function api(params) {
  const qs = new URLSearchParams(params).toString();
  const r = spawnSync('curl', ['-sS', '--proxy', PROXY, '--max-time', '60', '-A', UA, `${Q}?${qs}`], { encoding: 'utf8', maxBuffer: 1 << 26 });
  if (r.status !== 0) throw new Error(String(r.stderr).slice(0, 200));
  return JSON.parse(r.stdout);
}

const probe = process.argv[2] || 'titles';
if (probe === 'titles') {
  const titles = process.argv.slice(3);
  const j = api({ action: 'query', titles: titles.join('|'), prop: 'info', format: 'json', formatversion: '2' });
  for (const p of j.query.pages) console.log(p.title, p.missing ? 'MISSING' : `pageid=${p.pageid} len?`);
} else if (probe === 'prefix') {
  const j = api({ action: 'query', list: 'allpages', apprefix: process.argv[3] || '', aplimit: '500', format: 'json', formatversion: '2' });
  const ps = j.query.allpages.map((p) => p.title);
  console.log(ps.length, 'pages');
  for (const t of ps.slice(0, 80)) console.log(' ', t);
  if (j.continue) console.log('continue:', j.continue.apcontinue);
} else if (probe === 'wt') {
  // 查看頁面 wikitext 開頭
  const j = api({ action: 'parse', page: process.argv[3], prop: 'wikitext', format: 'json', formatversion: '2' });
  if (j.error) { console.log('ERROR', JSON.stringify(j.error).slice(0, 200)); process.exit(0); }
  const wt = j.parse.wikitext || '';
  console.log('len', wt.length);
  console.log(JSON.stringify(wt.slice(0, 600)));
}
