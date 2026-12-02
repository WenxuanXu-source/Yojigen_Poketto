// 生成中國年號逐年表 src/data/zh_eras.json（前221–1911）
// 來源：scripts/cache/calendar/eras.js（ytliu0/ChineseCalendar, GPL-3.0）
// 用法：ELECTRON_RUN_AS_NODE=1 Qoder.exe scripts/build_zh_eras.mjs
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(REPO, 'scripts/cache/calendar/eras.js');
const OUT = path.join(REPO, 'src/data/zh_eras.json');

const MIN = -220; // 秦王政二十六年（前221）
const MAX = 1911; // 清宣統三年

const ctx = { console };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(SRC, 'utf8'), ctx);

const eras = [];
for (let y = MIN; y <= MAX; y += 1) {
  let raw = ctx.eraName(y, 'default', y === MIN ? 'Zhuanxu' : null);
  if (raw.startsWith('(') && raw.endsWith(')')) raw = raw.slice(1, -1);
  raw = raw.replace(/\[(?:南北朝|五代)\]/g, '').replace(/晋/g, '晉').trim();
  eras.push(raw);
}

const at = (y) => eras[y - MIN];
const CHECKS = [
  [-220, '秦始皇二十六年'],
  [-208, '秦二世元年'],
  [-205, '漢高祖元年'],
  [-139, '漢武帝建元元年'],
  [-104, '漢武帝元封六年'],
  [220, '漢獻帝建安二十五年'],
  [627, '唐太宗貞觀元年'],
  [755, '唐玄宗天寶十四載'],
  [960, '宋太祖建隆元年'],
  [1127, '宋高宗建炎元年'],
  [1644, '清世祖順治元年'],
  [1736, '清高宗乾隆元年'],
  [1911, '清宣統三年'],
];
let bad = 0;
for (const [y, want] of CHECKS) {
  const got = at(y);
  if (!got.includes(want)) {
    bad += 1;
    console.log(` ! ${y}: 期望含「${want}」，實得「${got}」`);
  }
}
const empties = eras.map((v, i) => (v ? null : i + MIN)).filter((v) => v !== null);
if (empties.length) console.log(' ! 空缺年份', empties);
if (bad || empties.length) {
  console.log(`\n校驗失敗：${bad} 處不符、${empties.length} 年空缺`);
  process.exit(1);
}

const out = {
  min: MIN,
  max: MAX,
  note: '中國年號（前221–1911）逐年對照，整理自 ytliu0/ChineseCalendar（GPL-3.0）。分裂時期取南朝、五代取中原王朝；改元之年並立年號以「/」並列。年號僅繫年，不繫月日。',
  eras,
};
fs.writeFileSync(OUT, JSON.stringify(out));
console.log(`wrote ${OUT}: ${eras.length} 年, ${(fs.statSync(OUT).size / 1024).toFixed(0)} KB`);
console.log('-220', at(-220), '| 755', at(755), '| 1644', at(1644), '| 1911', at(1911));
