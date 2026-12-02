// 先秦兩漢歷史地名庫建置：
//   gaz     骨幹辭典（漢書地理志／續漢書郡國志）
//   mining  注疏模式挖掘（十三經注疏、史記三家注、漢書補注、水經注系、楚辭補注）
//   scan    文獻落點掃描（renwu 語料分段）
//   emit    索引與條目輸出（public/data/diming/）
// 用法：ELECTRON_RUN_AS_NODE=1 Qoder.exe scripts/build_diming_index.mjs --only=gaz
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CORPUS = process.env.DIMING_CORPUS || path.join(REPO, '..', '_corpus');
const DERIVED = path.join(CORPUS, 'derived');
const OUT = path.join(REPO, 'public/data/diming');
const T = (w) => path.join(REPO, 'public/data/renwu/t', w);
const OC = path.join(REPO, 'scripts/cache/opencc');

const args = process.argv.slice(2);
const onlyArg = args.find((a) => a.startsWith('--only='));
const ONLY = onlyArg ? new Set(onlyArg.slice(7).split(',')) : new Set(['gaz', 'mining', 'scan', 'emit']);
const want = (k) => ONLY.has(k);

// ── OpenCC 簡→繁（取首選字，與 build_worddata 一致）──
let _oc = null;
function oc() {
  if (_oc) return _oc;
  const chars = new Map();
  for (const l of fs.readFileSync(path.join(OC, 'STCharacters.txt'), 'utf8').split('\n')) {
    if (!l.trim() || l.startsWith('#')) continue;
    const [k, v] = l.split('\t');
    if (k && v) chars.set(k, v.split(' ')[0]);
  }
  const trie = new Map();
  for (const l of fs.readFileSync(path.join(OC, 'STPhrases.txt'), 'utf8').split('\n')) {
    if (!l.trim() || l.startsWith('#')) continue;
    const [k, v] = l.split('\t');
    if (!k || !v) continue;
    let d = trie;
    for (const c of k) { if (!d.has(c)) d.set(c, new Map()); d = d.get(c); }
    d.set('', v.split(' ')[0]);
  }
  _oc = { trie, chars };
  return _oc;
}
const GB_NORM = { 爲: '為', 裡: '裏', 啓: '啟', 靑: '青', 敎: '教', 卽: '即', 旣: '既', 兪: '俞', 尙: '尚', 凖: '準', 鹹: '咸' };
function s2t(text) {
  if (!text) return text;
  const { trie, chars } = oc();
  const out = [];
  let i = 0;
  while (i < text.length) {
    let d = trie, j = i, best = null;
    while (j < text.length && d.has(text[j])) {
      d = d.get(text[j]); j++;
      if (d.has('')) best = [j, d.get('')];
    }
    if (best && best[0] > i + 1) { out.push(best[1]); i = best[0]; }
    else { const c0 = chars.get(text[i]) || text[i]; out.push(GB_NORM[c0] || c0); i++; }
  }
  return out.join('');
}
// 底本簡繁判定：古典語料多為繁體，對繁體文本再跑簡→繁會製造 干→幹、里→裏、范→範、台→臺 等污染
const SIMP_PROBE = /[为这说国将时会个们对开关见东车马鸟鱼龙风飞习亲爱军农产众从优伤体价请读论议让认识语谢证评词译试诗课谁调谈败货质贵费资赛赞边过还进远运达迁选适递]/g;
const isTradText = (text) => {
  const s = text.length > 30000 ? text.slice(0, 30000) : text;
  const m = s.match(SIMP_PROBE);
  const min = s.length < 8000 ? 1 : 5;
  return !m || m.length < min;
};
const gbOnly = (text) => {
  if (!text) return text;
  let o = '';
  for (const ch of text) o += GB_NORM[ch] || ch;
  return o;
};
// 簡體/混合底本顯示用：詞組優先；單字歧義（里干台范筑余谷云…本身即繁體）保留原字，避免 里→裏、干→幹 之誤
function s2tText(text) {
  if (!text) return text;
  const { trie, chars } = oc();
  const out = [];
  let i = 0;
  while (i < text.length) {
    let d = trie, j = i, best = null;
    while (j < text.length && d.has(text[j])) {
      d = d.get(text[j]); j++;
      if (d.has('')) best = [j, d.get('')];
    }
    if (best && best[0] > i + 1) { out.push(best[1]); i = best[0]; }
    else { const ch = text[i]; const c0 = NAME_KEEP.has(ch) ? ch : (chars.get(ch) || ch); out.push(GB_NORM[c0] || c0); i++; }
  }
  return out.join('');
}

// 異體字歸一（與 renwu 一致）＋地名用常見異寫
const VAR_MAP = new Map(Object.entries({
  説: '說', 爲: '為', 强: '強', 晋: '晉', 衞: '衛', 啓: '啟', 羣: '群', 眞: '真', 敎: '教',
  卽: '即', 旣: '既', 衆: '眾', 吴: '吳', 内: '內', 册: '冊', 却: '卻', 彊: '強',
  歎: '嘆', 麤: '粗', 僞: '偽', 敍: '敘', 冑: '胄', 峯: '峰', 牀: '床', 擧: '舉', 隣: '鄰',
  寳: '寶', 劒: '劍', 鷄: '雞', 兎: '兔', 牠: '他', 恆: '恒', 瞶: '聵', 雒: '洛',
  呉: '吳', 牁: '柯', 巂: '嶲', 鴈: '雁',
}));
const normName = (s) => {
  let out = '';
  for (const ch of s) out += VAR_MAP.get(ch) || ch;
  return out
    .replaceAll('邾婁', '邾')
    .replaceAll('淳於', '淳于')
    .replaceAll('西於', '西于')
    .replaceAll('於鄉', '于鄉')
    .replaceAll('於離', '于離')
    .replaceAll('盱台', '盱眙')
    .replaceAll('於朁', '於潛');
};
const PUA_RE = /[\ue000-\uf8ff]/g;

// ── 文字清理 ──
function stripTemplates(t) {
  // {{*|…}}（劉昭注等）整段剔除；其餘殘留模板剔除
  let s = t.replace(/\{\{\*\|/g, '\u0001');
  while (s.includes('\u0001')) {
    const i = s.indexOf('\u0001');
    const j = s.indexOf('}}', i);
    if (j < 0) { s = s.slice(0, i); break; }
    s = s.slice(0, i) + s.slice(j + 2);
  }
  s = s.replace(/\{\{[^{}]*\}\}/g, '');
  s = s.replace(/<[^>]+>/g, '');
  s = s.replace(/&[a-z]+;/g, '');
  s = s.replace(/\[([0-9A-Fa-f]{4})\]/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
  return s.replace(PUA_RE, '〓').replace(/\s+/g, ' ').trim();
}

// ── 續漢書郡國志（原始 wikitext：===郡名=== 小節、◎ 內聯、〖縣名〗、{{*|注}}）──
const XHZ_CHAPTERS = [119, 120, 121, 122, 123];

// 維基文庫合字標記〈糸言糸〉等 → 對應漢字
const COMPOSE_MAP = [
  ['〈糸言糸〉', '䜌'],
];
// 漢籍電子文獻舊版 PUA 碼位（[B459] 等）對應正字，據四庫全書本／水經注／前志比定
const PUA_NAME_MAP = [
  [/[參参]\[(?:\uFFFD|[0-9A-Fa-f]{4})\]/g, '參䜌'],
  [/[樸朴]\[(?:\uFFFD|[0-9A-Fa-f]{4})\]/g, '樸𠟼'],
  [/朱\[(?:\uFFFD|[0-9A-Fa-f]{4})\]/g, '朱䳒'],
];

function prepWikitext(text) {
  let t = text;
  const mCut = /^={2,4}\s*校勘記\s*={2,4}\s*$/m.exec(t);
  if (mCut) t = t.slice(0, mCut.index);
  t = t.replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, '$2').replace(/\[\[([^\]]+)\]\]/g, '$1');
  for (const [pat, ch] of COMPOSE_MAP) t = t.split(pat).join(ch);
  for (const [pat, ch] of PUA_NAME_MAP) t = t.replace(pat, ch);
  // -{…}- 可能嵌套（-{-{於}-}-），循環剝離至穩定
  for (let prev = null; prev !== t; ) {
    prev = t;
    t = t.replace(/-{([^{}]*)}-/g, '$1');
  }
  t = t.replace(/\[([0-9A-Fa-f]{4})\]/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
  // {{*|注}} → 原文標記，供引文抽取
  t = t.replace(/\{\{\*\|([\s\S]*?)\}\}/g, (_, c) => '\u0002' + c.replace(/[{}]/g, '') + '\u0003');
  t = t.replace(/\{\{[^{}]*\}\}/g, '');
  t = t.replace(/<[^>]+>/g, '').replace(/&[a-z]+;/g, '');
  t = t.replace(/'''?/g, '');
  return PUA_RE.test(t) ? t.replace(PUA_RE, '〓') : t;
}

function splitEntry(inner, tail) {
  const quotes = [];
  const name = inner.replace(/\u0002([^\u0003]*)\u0003/g, (_, q) => { quotes.push(q.trim()); return ''; }).trim();
  const tailQuotes = tail.replace(/\u0002([^\u0003]*)\u0003/g, (_, q) => { quotes.push(q.trim()); return ''; });
  return { nameRaw: name, note: tailQuotes.replace(/\s+/g, ' ').trim(), quotes };
}

const ENTRY_NAME_OK = /^[\p{Script=Han}〓]{1,6}$/u;
const STATE_HEADING = /^(?:司隸|司隶|.+州)$/;
const stripJunSuffix = (s) => s.replace(/(?:郡|國|尹|屬國|属国|翊|風)$/, '');
// 原書本身闕文：志文城數與所列縣名不符（諸本皆同，非解析錯漏）
const TEXT_LACUNA = {
  安平國: '志云十三城而諸本僅列十二縣名，蓋原書闕一',
};

let CONV = s2t; // 當前底本的轉換器：繁體底本只做 GB 歸一，簡體底本才走簡→繁
let CONV_SIMP = false;
// 簡體郡國志底本的過度轉換訂正（s2t 首候選誤升：里→裏、范→範、云→雲…）
const repairSimp = (s) => s
  .replace(/裏/g, '里')
  .replace(/範/g, '范')
  .replace(/築陽/g, '筑陽')
  .replace(/上殷臺/g, '上殷台')
  .replace(/子幹/g, '子干').replace(/幹吉/g, '干吉').replace(/幹寶/g, '干寶')
  .replace(/蘭幹/g, '蘭干').replace(/發幹/g, '發干')
  .replace(/(揖|傳|詩|記|圖|書|語|譜|論|說|頌|讚)雲/g, '$1云')
  .replace(/雲(?=[「『：:，。；])/g, '云');
function parseXuHanZhi() {
  const junList = [];
  const zhouStats = [];
  let cur = null;
  let curZhou = '';
  let zhouMark = 0;
  for (const c of XHZ_CHAPTERS) {
    const file = path.join(CORPUS, 'base/houhanshu', `${c}.txt`);
    const rawText = fs.readFileSync(file, 'utf8');
    const text = prepWikitext(rawText);
    CONV_SIMP = !isTradText(text);
    CONV = CONV_SIMP ? s2t : gbOnly;
    const chapLabel = s2tText(scanChapterLabel(rawText, XHZ_CHAPTERS.indexOf(c)))
      .replace(/'{2,}/g, '').trim();
    // 卷首州郡目錄行（如「汉中　巴郡　…—益州」），用於校正 ◎ 式郡名
    const expected = [];
    for (const ln of text.split('\n')) {
      const mT = /^(.{2,200})—(\S{1,6})$/.exec(ln.trim());
      if (mT && mT[1].includes('　')) {
        for (const n of mT[1].split('　').map((x) => x.trim()).filter(Boolean)) expected.push({ name: n, zhou: mT[2] });
      }
    }
    let expIdx = 0;
    for (const rawLine of text.split('\n')) {
      const line = rawLine.trim();
      if (!line) continue;
      if (line.startsWith('|') || line.startsWith('{{') || line.startsWith('}}')) continue;
      if (/^志第/.test(line)) continue;
      // 州郡目錄行本身不參與正文解析
      if (/^.{2,200}—\S{1,6}$/.test(line) && line.includes('　')) continue;
      // 州統計行：右X州刺史部／校尉部，郡…N，縣…M
      const mZS = /^右(.{1,5}?)(?:刺[史吏]部|校尉部)[，,]\s*郡[、，,]?[国國]?[^\d一二三四五六七八九十百]*([一二三四五六七八九十百\d]+)[^。]*?[县縣][^\d一二三四五六七八九十百]*([一二三四五六七八九十百\d]+)/.exec(line);
      if (mZS) {
        const zs = { zhou: CONV(mZS[1]), jun: cnNum(mZS[2]), xian: cnNum(mZS[3]) };
        zhouStats.push(zs);
        // 回溯：自上個統計行以来的郡都歸本州
        for (let k = zhouMark; k < junList.length; k++) junList[k].zhou = zs.zhou;
        zhouMark = junList.length;
        continue;
      }
      if (/^右.{0,12}[州部]/.test(line)) continue;
      const mH = /^(={2,4})\s*(.+?)\s*\1$/.exec(line);
      if (mH) {
        const name = mH[2];
        if (/^(?:史論|序|贊|評|目録|目錄|凡例)$/.test(name)) continue;
        if (mH[1].length === 2 && STATE_HEADING.test(name)) { curZhou = CONV(name); continue; } // == 司隸 == / == 交州 ==
        cur = { nameRaw: name, note: '', counties: [], zhou: curZhou, convSimp: CONV_SIMP, chap: chapLabel };
        junList.push(cur);
        continue;
      }
      const mD = /^◎\s*(.+)$/.exec(line);
      if (mD) {
        const body = mD[1];
        const mN = /^([\p{Script=Han}]{2,10}?(?:郡|國|尹|屬國|属国|翊|風))(.+)$/u.exec(body);
        let name = mN ? mN[1] : '';
        let note = mN ? mN[2] : body;
        const exp = expected[expIdx] || null;
        expIdx++;
        if (exp) {
          const okParsed = name && stripJunSuffix(name) === stripJunSuffix(exp.name);
          if (!okParsed) {
            name = exp.name;
            const mR = /^[\p{Script=Han}]{1,8}?(秦|置|故|本|武|高|明|順|和|安|世|建|因)/u.exec(body);
            note = mR ? body.slice(mR.index + mR[1].length) : body;
          }
          curZhou = CONV(exp.zhou);
        }
        if (!name) continue;
        cur = { nameRaw: name, note: note.replace(/\u0002([^\u0003]*)\u0003/g, ''), counties: [], zhou: curZhou, convSimp: CONV_SIMP, chap: chapLabel };
        junList.push(cur);
        continue;
      }
      if (!cur) continue;
      // 〖縣名〗條目（可能一行多條）
      const reE = /〖([^〖〗]*(?:\u0002[^\u0003]*\u0003[^〖〗]*)*)〗([^\u0002〖〗]*(?:\u0002[^\u0003]*\u0003[^\u0002〖〗]*)*)/g;
      let m;
      let found = false;
      while ((m = reE.exec(line))) {
        found = true;
        const e = splitEntry(m[1], m[2]);
        if (ENTRY_NAME_OK.test(e.nameRaw)) { e.chap = cur.chap; cur.counties.push(e); }
      }
      if (found) continue;
      // 郡頭注（首行）：先嘗試補全郡名，再剝離郡名
      if (!cur.note && line.length < 400) {
        let n = line.replace(/\u0002([^\u0003]*)\u0003/g, '');
        const mFull = /^([\p{Script=Han}]{1,8}?(?:郡|國|尹))[，,。]/u.exec(n);
        if (mFull && cur.nameRaw.length <= 4 && mFull[1].startsWith(cur.nameRaw)) {
          n = n.slice(mFull[1].length).replace(/^[，,。]/, '');
          cur.nameRaw = mFull[1];
        } else if (n.startsWith(cur.nameRaw)) {
          n = n.slice(cur.nameRaw.length).replace(/^[，,。]/, '');
        }
        cur.note = n;
        continue;
      }
      // 普通式縣條目：名，注
      const mE = /^([\p{Script=Han}〓]{1,6})[，,](.*)$/u.exec(line);
      if (mE) { const e = splitEntry(mE[1], mE[2]); e.chap = cur.chap; cur.counties.push(e); continue; }
      if (ENTRY_NAME_OK.test(line)) { cur.counties.push({ nameRaw: line, note: '', quotes: [], chap: cur.chap }); continue; }
      if (process.env.DEBUG_UNPARSED) console.error('DROP [' + (cur?.nameRaw || '?') + ']', JSON.stringify(line.slice(0, 90)));
    }
  }
  return { junList, zhouStats };
}

// 郡國志條目內的小地名與沿革
const SUBPLACE_RE = /有([^\s，。；]{1,6}?)(亭|城|鄉|聚|關|山|水|陂|澤|津|倉|苑|園|臺|觀|陵)/g;
const OLDSTATE_RE = /(?:故|古)([^\s，。；]{1,4}?)(?:國|侯國)/g;
const RENAME_RES = [
  /(?:春秋時|春秋)[曰為]([^\s，。；]{1,6})/g,
  /(?:王莽|莽)曰([^\s，。；]{1,6})/g,
  /(?:後|魏|晉)改(?:曰|為)([^\s，。；]{1,6})/g,
];

function splitCounty(c, cf) {
  const full = cf(c.nameRaw).replace(/\s+/g, '');
  const kind = /道$/.test(full) ? '道' : /侯國$/.test(full) ? '侯國' : /邑$/.test(full) ? '邑' : '縣';
  const name = full.replace(/(?:侯國|邑)$/, '');
  const note = cf(c.note || '');
  const sub = [];
  let m;
  const re = new RegExp(SUBPLACE_RE.source, 'g');
  while ((m = re.exec(note))) sub.push({ name: m[1], type: m[2] });
  const old = [];
  const re2 = new RegExp(OLDSTATE_RE.source, 'g');
  while ((m = re2.exec(note))) old.push(m[1]);
  const ren = [];
  for (const r of RENAME_RES) {
    const re3 = new RegExp(r.source, 'g');
    while ((m = re3.exec(note))) ren.push(m[1]);
  }
  return { name, kind, note, sub, old, ren, chap: c.chap || '', quotes: (c.quotes || []).map(cf) };
}

const CN_DIGIT = { 〇: 0, 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// 漢志對齊用異體折疊（028 字形 ↔ 顏注本字形），全為等寬替換，索引不變
const FOLD_MATCH = (s) => s
  .replace(/鴈/g, '雁').replace(/嶲/g, '巂').replace(/淩/g, '凌').replace(/爲/g, '為')
  .replace(/彊/g, '強').replace(/强/g, '強').replace(/於/g, '于').replace(/䍧/g, '牂')
  .replace(/皐/g, '皋').replace(/衆/g, '眾').replace(/壄/g, '野').replace(/雒/g, '洛')
  .replace(/緜/g, '綿').replace(/虗/g, '虛').replace(/叚/g, '段').replace(/乆/g, '久')
  .replace(/竝/g, '並').replace(/卧/g, '臥').replace(/稾/g, '稿').replace(/賔/g, '賓')
  .replace(/卭/g, '邛').replace(/兾/g, '冀').replace(/惪/g, '德').replace(/悳/g, '德')
  .replace(/襃/g, '褒').replace(/厈/g, '斥').replace(/脩/g, '修').replace(/柗/g, '松')
  .replace(/崈/g, '崇').replace(/椉/g, '乘').replace(/鹹/g, '咸')
  .replace(/牁/g, '柯').replace(/呉/g, '吳')
  .replace(/裏/g, '里').replace(/幹/g, '干').replace(/鬱/g, '郁').replace(/闢/g, '辟')
  .replace(/臺/g, '台').replace(/範/g, '范').replace(/築/g, '筑').replace(/餘/g, '余')
  .replace(/櫃/g, '柜').replace(/穀/g, '谷').replace(/雲/g, '云').replace(/豐/g, '丰')
  .replace(/寧/g, '宁').replace(/鬆/g, '松').replace(/迴/g, '回').replace(/捲/g, '卷')
  .replace(/閒/g, '間');
// 028（維基文庫）縣名訛字訂正（皆同長替換），以點校本字形為準
const HAN_NAME_FIX = {
  郦強: '㶏強', 踬: '邔', 東嬢: '東緡', 颛: '虹', 南讀: '南䜌', 迺: '逎',
  龍哣: '龍頟', 脏: '㡉', 於骄: '於朁', 瘾癣: '𨚲䣕', 绀街: '灊街',
  談稿: '談稾', 撲峦: '樸𠟼', 蒼巅: '蒼松', 天孪: '天䧇', 參讀: '參䜌',
  月支道: '月氏道', 大呓: '大𦥼', 莫庞: '莫䵣', 鬓陶: '𪶁陶',
  俨邯: '䛁邯', 東傥: '東暆', 稿城: '稾城', 收: '攸', 茬平: '茌平', 衬題: '𢘿題',
  羸啮: '羸𨻻', 苟龈: '苟屚', 北帶: '比帶', 朱觏: '朱䳒', 蓍: '著', 曰勒: '日勒',
};
// 僅限個別郡的訛字訂正
const HAN_JUN_ONLY_FIX = { 定襄郡: { 定陶: '安陶' } };
// 顏注本自身的訛形（僅用於匹配定位，不改顯示）
const HAN_MATCH_ALIAS = {
  范: '笵', 鸞鳥: '鸞烏', 令居: '令皇', 埒: '垀', 都龐: '都寵',
  新昌: '親昌', 茌平: '荰平', 東緡: '東緍', 樸𠟼: '撲𠟼', 冶: '治',
  樓鄉: '橋鄉', 虹: '𧈬',
};
// 顏注本正文的斷句／吞字修正
const HAN_SEG_FIX = {
  濟南郡: [['鄒，平臺', '鄒平，臺']],
  北地郡: [['鶉孤，歸，洛水', '鶉孤，歸德，洛水']],
  沛郡: [['𧈬莽曰貢', '𧈬，莽曰貢']],
};
const HAN_YAN_JUN_ALIAS = { 交止郡: '交趾郡' };
// 028 漏列的縣（以顏注本為準補回）：左馮翊脫「鄜」
const HAN_JUN_INSERT = { 左馮翊: { after: '蓮勺', names: ['鄜'] } };
function stripDanglingQuote(s) {
  let t = s;
  for (;;) {
    const last = t.slice(-1);
    if (last === '」' && (t.match(/」/g) || []).length > (t.match(/「/g) || []).length) t = t.slice(0, -1);
    else if (last === '』' && (t.match(/』/g) || []).length > (t.match(/『/g) || []).length) t = t.slice(0, -1);
    else break;
  }
  return t;
}
function cnNum(s) {
  if (/^\d+$/.test(s)) return Number(s);
  let total = 0, cur = 0;
  for (const ch of s) {
    if (CN_DIGIT[ch] != null) cur = CN_DIGIT[ch];
    else if (ch === '十') { total += (cur || 1) * 10; cur = 0; }
    else if (ch === '百') { total += (cur || 1) * 100; cur = 0; }
    else return 0;
  }
  return total + cur;
}

// 續漢志底本的過度轉換／亂碼訂正（以點校本與傳世寫法為準）
const HOU_NAME_FIX = { 봹裏: '羑里', 봹里: '羑里', 봥: '祊', 巨裏: '巨里', 巨里: '巨里', 棘裏: '棘里', 棘里: '棘里', 瓜裏: '瓜里', 瓜里: '瓜里', 盱臺: '盱眙' };
const HOU_NOTE_FIX = [['봹裏', '羑里'], ['봹里', '羑里'], ['봥', '祊'], ['蘧丘裏', '蘧丘里'], ['巨裏', '巨里'], ['築陽', '筑陽'], ['上殷臺', '上殷台']];
function fixHouhanPlace(c) {
  if (HOU_NAME_FIX[c.name]) c.name = HOU_NAME_FIX[c.name];
  for (const s of c.sub) if (HOU_NAME_FIX[s.name]) s.name = HOU_NAME_FIX[s.name];
  for (const [a, b] of HOU_NOTE_FIX) {
    c.note = c.note.split(a).join(b);
    c.quotes = c.quotes.map((q) => q.split(a).join(b));
    c.sub = c.sub.map((s) => ({ ...s, name: s.name.split(a).join(b) }));
  }
  return c;
}
function cmdGaz() {
  fs.mkdirSync(DERIVED, { recursive: true });
  const { junList, zhouStats } = parseXuHanZhi();
  const jun = junList.map((j) => {
    const cf = j.convSimp ? (s) => repairSimp(s2t(s)) : gbOnly;
    return {
      name: cf(j.nameRaw).replace(/\s+/g, ''),
      zhou: j.zhou,
      note: cf(j.note || ''),
      counties: j.counties
        .filter((c) => c.nameRaw && c.nameRaw.length <= 8)
        .map((c) => splitCounty(c, cf))
        .map(fixHouhanPlace)
        .filter((c) => c.name && /^[\p{Script=Han}〓]{1,8}$/u.test(c.name)),
    };
  });
  const stats = {
    jun: jun.length,
    counties: jun.reduce((a, j) => a + j.counties.length, 0),
    subplaces: jun.reduce((a, j) => a + j.counties.reduce((b, c) => b + c.sub.length, 0), 0),
    oldStates: jun.reduce((a, j) => a + j.counties.reduce((b, c) => b + c.old.length, 0), 0),
    quotes: jun.reduce((a, j) => a + j.counties.reduce((b, c) => b + c.quotes.length, 0), 0),
  };
  fs.writeFileSync(path.join(DERIVED, 'gaz_houhan.json'), JSON.stringify({ v: 1, stats, zhouStats, jun }, null, 1));
  console.log('gaz_houhan', JSON.stringify(stats));
  // QA1：郡頭所記城數 vs 實析縣數
  const bad = [];
  const lac = [];
  for (const j of jun) {
    const m = /([一二三四五六七八九十百]+|\d+)城/.exec(j.note);
    if (!m) continue;
    const exp = cnNum(m[1]);
    const got = j.counties.filter((c) => c.name !== '〓').length;
    if (exp !== got) {
      if (TEXT_LACUNA[j.name]) { lac.push(`${j.name}: 記${exp}城 實${got}（${TEXT_LACUNA[j.name]}）`); continue; }
      bad.push(`${j.name}: 記${exp}城 實${got}`);
    }
  }
  console.log(`城數不符 ${bad.length}/${jun.length}`);
  for (const b of bad) console.log('  ✗', b);
  for (const b of lac) console.log('  △', b);
  // QA2：州統計行 vs 實析
  if (zhouStats.length) {
    console.log('州統計核對：');
    for (const zs of zhouStats) {
      const zj = jun.filter((j) => j.zhou === zs.zhou || FOLD_MATCH(j.zhou) === FOLD_MATCH(zs.zhou));
      const xian = zj.reduce((a, j) => a + j.counties.length, 0);
      const mark = zj.length === zs.jun && xian === zs.xian ? '✓' : '✗';
      const lacNote = zj.some((j) => TEXT_LACUNA[j.name]) && xian < zs.xian ? ' △含原書闕文' : '';
      console.log(`  ${mark} ${zs.zhou}: 記${zs.jun}郡${zs.xian}縣，實${zj.length}郡${xian}縣${lacNote}`);
    }
  }
}

// ── 漢書地理志：維基文庫 028 卷（白文結構、郡縣目錄）＋殆知閣漢書白文（班固原注）對齊合成 ──
function parseHanshuWikitext() {
  const text = fs.readFileSync(path.join(CORPUS, 'wikisource/hanshu_geo/028.txt'), 'utf8');
  const t = text
    .replace(/<ref[^>]*\/>/g, '')
    .replace(/<ref[^>]*>[\s\S]*?<\/ref>/g, '')
    .replace(/\{\{-?\|?[^}]*\}\}/g, '')
    .replace(/\{\{[^{}]*\}\}/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, '$2')
    .replace(/\[\[([^\]]+)\]\]/g, '$1');
  const junList = [];
  const lines = t.split('\n');
  let section = '';
  for (let li = 0; li < lines.length; li++) {
    const line = lines[li].trim();
    const mS = /^==([^=].*?)==$/.exec(line);
    if (mS) { section = mS[1]; continue; }
    if (!/^各[郡國]/.test(section)) continue;
    const mJ = /^'''([\p{Script=Han}]{1,5}(?:郡|國|尹|翊|風|屬國))'''，(.*)$/u.exec(line);
    if (!mJ) continue;
    if (junList.some((j) => j.nameRaw === mJ[1])) continue;
    let body = mJ[2];
    // 縣目跨行：縣N 後未見句號則續併下行
    const needMore = () => {
      const q = /縣([一二三四五六七八九十百]+|\d+)\s*[：:，。]/u.exec(body);
      return !q || !body.slice(q.index).includes('。');
    };
    while (needMore() && li + 1 < lines.length) {
      const nx = lines[li + 1].trim();
      if (/^==/.test(nx) || /^#/.test(nx)) break;
      // 僅當 next 行是郡條（'''郡名'''，）時中止；縣目續行可能以 '''縣名''' 開頭
      if (/^'''[\p{Script=Han}]{1,5}(?:郡|國|尹|翊|風|屬國)'''，/u.test(nx)) break;
      li++;
      if (!nx) continue;
      body += nx.replace(/'''/g, '');
    }
    const mQ = /縣([一二三四五六七八九十百]+|\d+)\s*[：:，。]([^。]*)。?/u.exec(body);
    if (!mQ) { console.error('HN 028 no county list:', mJ[1]); continue; }
    const note = body.slice(0, mQ.index).replace(/。$/, '');
    const names = mQ[2].split(/[，、]/).map((x) => x.trim()).filter(Boolean);
    junList.push({ nameRaw: mJ[1], note, xianCount: cnNum(mQ[1]), names });
  }
  return junList;
}

// 漢川草廬／Ancient-China-Books 顏師古注本 028 卷（HTML，注文在 span.style7）
function yanParaText(html) {
  let s = html.replace(/<a [^>]*><\/a>/g, '');
  s = s.replace(/<span class="style7">[\s\S]*?<\/span>/g, (m) => m.replace(/<[^>]+>/g, ''));
  return s.replace(/<[^>]+>/g, '');
}

function parseYanzhu(junNames) {
  const out = [];
  for (const file of ['028a.htm', '028b.htm']) {
    const html = fs.readFileSync(path.join(CORPUS, 'yanzhu', file), 'utf8');
    const paras = [...html.matchAll(/<p id="p\d+">([\s\S]*?)<\/p>/g)].map((m) => m[1]);
    let cur = null;
    for (const ph of paras) {
      const full = yanParaText(ph);
      const mHead = /^([^，。]{1,7}?)，/.exec(full);
      if (mHead && junNames.has(FOLD_MATCH(mHead[1]))) {
        const mQ = /縣([一二三四五六七八九十百]+|\d+)[：:，。]?/u.exec(full);
        if (!mQ) { console.error('YAN 無縣目:', mHead[1]); continue; }
        cur = { name: mHead[1], body: full.slice(mQ.index + mQ[0].length) };
        out.push(cur);
        continue;
      }
      if (cur && /^凡郡國/.test(full)) { cur = null; continue; }
      if (cur) cur.body += full;
    }
  }
  return out;
}

function cmdGazHan() {
  fs.mkdirSync(DERIVED, { recursive: true });
  const { jun: houhanJun } = JSON.parse(fs.readFileSync(path.join(DERIVED, 'gaz_houhan.json'), 'utf8'));
  const zhouOf = new Map();
  for (const j of houhanJun) zhouOf.set(FOLD_MATCH(stripJunSuffix(normName(j.name))), j.zhou);
  const meta = parseHanshuWikitext();
  const junNames = new Set(meta.map((j) => FOLD_MATCH(j.nameRaw)));
  junNames.add('交止郡');
  const yanJuns = parseYanzhu(junNames);
  const yanByName = new Map();
  for (const y of yanJuns) yanByName.set(FOLD_MATCH(y.name), y);
  const jun = [];
  const unanchored = [];
  const missingJun = [];
  for (const meta1 of meta) {
    const key = FOLD_MATCH(stripJunSuffix(meta1.nameRaw));
    const yanAlias = Object.keys(HAN_YAN_JUN_ALIAS).find((k) => HAN_YAN_JUN_ALIAS[k] === meta1.nameRaw);
    const yj = yanByName.get(FOLD_MATCH(meta1.nameRaw))
      || yanByName.get(FOLD_MATCH(yanAlias || ''));
    if (!yj) { missingJun.push(meta1.nameRaw); continue; }
    let rawBody = yj.body;
    for (const [a, b] of HAN_SEG_FIX[meta1.nameRaw] || []) rawBody = rawBody.split(a).join(b);
    const B = FOLD_MATCH(rawBody);
    const E = meta1.names.map((raw) => {
      const full = normName(raw);
      const fixed = (HAN_JUN_ONLY_FIX[meta1.nameRaw] || {})[full] || HAN_NAME_FIX[full] || full;
      const kind = /道$/.test(fixed) ? '道' : /侯國$/.test(fixed) ? '侯國' : /邑$/.test(fixed) ? '邑' : '縣';
      return { disp: fixed, kind };
    });
    // 以 028 縣名序列在顏注本全文上按序定位（FOLD 等寬，索引與原文一致）
    const ins = HAN_JUN_INSERT[meta1.nameRaw];
    if (ins && !E.some((e) => e.disp === ins.names[0])) {
      const at = E.findIndex((e) => e.disp === ins.after);
      if (at >= 0) E.splice(at + 1, 0, ...ins.names.map((n) => ({ disp: n, kind: '縣' })));
    }
    let cursor = 0;
    const anchors = [];
    for (const e of E) {
      const cands = [e.disp, ...(HAN_MATCH_ALIAS[e.disp] ? [HAN_MATCH_ALIAS[e.disp]] : [])];
      let hit = null;
      for (const c of cands) {
        const ef = FOLD_MATCH(c);
        let p = B.indexOf(ef, cursor);
        while (p >= 0 && p - cursor < 900) {
          if (/[，。；]/.test(B[p + ef.length] || '，')) break;
          p = B.indexOf(ef, p + 1);
        }
        if (p >= 0 && p - cursor < 900) { hit = { start: p, nameEnd: p + ef.length }; break; }
      }
      if (hit) { anchors.push(hit); cursor = hit.nameEnd; }
      else { anchors.push(null); unanchored.push(`${meta1.nameRaw}/${e.disp}`); }
    }
    const counties = [];
    for (let k = 0; k < E.length; k++) {
      const a = anchors[k];
      const b = anchors[k + 1];
      let cnote = '';
      if (a) {
        if (b && b.start >= a.nameEnd) cnote = rawBody.slice(a.nameEnd, b.start);
        else if (!b && k === E.length - 1) cnote = rawBody.slice(a.nameEnd);
        cnote = cnote.replace(/^[，。：、\s]+/, '').replace(/[。\s]+$/, '');
        cnote = stripDanglingQuote(cnote);
      }
      const mM = /(?:王莽|莽)曰([\p{Script=Han}]{2,5})/u.exec(cnote);
      const mO = /故([\p{Script=Han}]{1,4})國/.exec(cnote);
      const mR = /(?:更名|改曰|更曰|改名)([\p{Script=Han}]{2,5})/u.exec(cnote);
      const sub = [];
      let m4;
      const re4 = new RegExp(SUBPLACE_RE.source, 'g');
      while ((m4 = re4.exec(cnote))) sub.push({ name: m4[1], type: m4[2] });
      counties.push({
        name: E[k].disp.replace(/(?:侯國|邑)$/, ''),
        kind: E[k].kind,
        note: cnote,
        mang: mM ? normName(mM[1]).replace(/也$/, '') : '',
        old: mO ? normName(mO[1]) : '',
        ren: mR ? normName(mR[1]).replace(/也$/, '') : '',
        sub,
      });
    }
    jun.push({
      name: normName(meta1.nameRaw),
      zhou: zhouOf.get(key) || '',
      note: repairSimp(s2t(meta1.note || '')),
      counties,
      xianCount: meta1.xianCount,
      anchoredN: anchors.filter(Boolean).length,
    });
  }
  const stats = {
    jun: jun.length,
    counties: jun.reduce((a, j) => a + j.counties.length, 0),
    anchored: jun.reduce((a, j) => a + j.anchoredN, 0),
    mang: jun.reduce((a, j) => a + j.counties.filter((c) => c.mang).length, 0),
    old: jun.reduce((a, j) => a + j.counties.filter((c) => c.old).length, 0),
    subplaces: jun.reduce((a, j) => a + j.counties.reduce((b, c) => b + c.sub.length, 0), 0),
  };
  fs.writeFileSync(path.join(DERIVED, 'gaz_han.json'), JSON.stringify({ v: 1, stats, jun }, null, 1));
  console.log('gaz_han', JSON.stringify(stats));
  if (missingJun.length) console.log('gaz_han 顏注本未配郡:', missingJun.join(' '));
  if (unanchored.length) console.log(`gaz_han 縣未錨定 ${unanchored.length}：`, unanchored.join(' '));
  const bad = [];
  for (const j of jun) {
    if (j.xianCount && j.xianCount !== j.counties.length) bad.push(`${j.name}: 記${j.xianCount}縣 列${j.counties.length}名`);
  }
  console.log(`gaz_han 028記數與縣名數不符 ${bad.length}/${jun.length}`);
  for (const b of bad.slice(0, 40)) console.log('  ✗', b);
}
const MINING_SOURCES = [
  ['周易注疏', '周易注疏.txt'],
  ['尚書注疏', '尚书注疏.txt'],
  ['毛詩注疏', '毛诗注疏.txt'],
  ['周禮注疏', '周礼注疏.txt'],
  ['儀禮注疏', '仪礼注疏.txt'],
  ['禮記注疏', '礼记注疏.txt'],
  ['春秋左傳注疏', '春秋左传注疏.txt'],
  ['春秋公羊傳注疏', '春秋公羊传注疏.txt'],
  ['春秋穀梁傳注疏', '春秋穀梁传注疏.txt'],
  ['論語注疏', '论语注疏.txt'],
  ['孝經注疏', '孝经注疏.txt'],
  ['爾雅注疏', '尔雅注疏.txt'],
  ['孟子注疏', '孟子注疏.txt'],
  ['史記三家注', '史记集解三家注索隐正义.txt'],
  ['史記集解', '史记集解.txt'],
  ['史記索隱', '史记索隐.txt'],
  ['史記正義', '史记正义.txt'],
  ['水經注', '水经注.txt'],
  ['水經注疏', '水经注疏.txt'],
  ['水經注釋', '水经注释.txt'],
  ['楚辭補注', '楚辞补注.txt'],
];
const MINE_TYPE = { 地名: '地', 邑名: '邑', 縣名: '縣', 國名: '國', 山名: '山', 水名: '水', 亭名: '亭', 鄉名: '鄉', 聚名: '聚', 關名: '關', 澤名: '澤', 陂名: '陂', 臺名: '臺', 觀名: '觀', 陵名: '陵', 道名: '道', 郡名: '郡', 州名: '州' };
const MINE_STOP = new Set('天下 中國 四海 諸侯 九州 京師 中原 山東 山西 關中 河東 河西 江南 河北 海內 四方 萬國 孔安 安國 其地 故城 二水 尚書 周禮 春秋 論語 孟子 毛詩 周易 爾雅 儀禮'.split(' '));
const MINE_BAD_CHAR = /[反音讀曰云雲者其之乎也而則乃皆所不無亦復疑當與建爾矣焉為爲故古今將伐雖軍篇卷傳註疏謂若何誰此是有界接裏里逕徑磧治尉屬縣郡一二三四五六七八九十百千萬度司本又作在跨岸祖墓出徳呉切屋按奴言莽時]/;
const MINE_BAD_LEAD = /^[故古不亦其與建爾而則乃皆所有無曰云雲以於為爲復今將此是若如自至]/;
const MINE_STRIP = /^(?:索隱|隱|正義|集解|案|又|地理志|漢書地理志|晏子書|本又作|一作|作)/;
// 簡體底本經 s2t 後在注疏地名上的過度轉換（干遂≠幹遂、范魁≠範魁、筑陽≠築陽…）
const NAME_DOWN = { 裏: '里', 幹: '干', 築: '筑', 闢: '辟', 範: '范' };
const downName = (s) => { let o = ''; for (const ch of s) o += NAME_DOWN[ch] || ch; return o; };
function stripMinePrefix(name) {
  let prev;
  do {
    prev = name;
    name = name.replace(MINE_STRIP, '');
  } while (name !== prev && name.length >= 2);
  return name;
}
const MINE_RES = [
  { re: /([\p{Script=Han}]{2,6})[，,](地名|邑名|縣名|國名|山名|水名|亭名|鄉名|聚名|關名|澤名|陂名|臺名|觀名|陵名|道名|郡名|州名)/gu, kind: 'type' },
  { re: /(?:王莽|莽)(?:改|更)(?:曰|為)([\p{Script=Han}]{2,6})/gu, kind: 'ren' },
];

function mineSentenceAt(text, idx) {
  const a = Math.max(text.lastIndexOf('。', idx), text.lastIndexOf('；', idx), idx - 60);
  const ends = [text.indexOf('。', idx), text.indexOf('；', idx)].filter((x) => x >= 0);
  const b = ends.length ? Math.min(...ends) + 1 : Math.min(text.length, idx + 60);
  return text.slice(a < 0 ? 0 : a + 1, b).replace(/\s+/g, ' ').trim().slice(0, 140);
}

function cmdMining() {
  fs.mkdirSync(DERIVED, { recursive: true });
  const entries = [];
  const byName = new Map();
  const srcStats = [];
  for (const [work, file] of MINING_SOURCES) {
    const fp = path.join(CORPUS, 'daizhige', file);
    if (!fs.existsSync(fp)) { console.log('mining skip', work); continue; }
    const raw = fs.readFileSync(fp, 'utf8').replace(/【[^】]{0,12}】/g, '');
    const text = isTradText(raw) ? gbOnly(raw) : s2tText(raw);
    let hits = 0;
    for (const { re, kind } of MINE_RES) {
      const r = new RegExp(re.source, 'gu');
      let m;
      while ((m = r.exec(text))) {
        let name = stripMinePrefix(downName(normName(m[1])).replace(/[矣也者乎焉]+$/, ''));
        if (/正[東南西北]$/.test(name)) continue;
        let type;
        if (kind === 'type') type = MINE_TYPE[m[2]] || '地';
        else type = '改';
        if (name.length < 2 || name.length > 6) continue;
        if (MINE_STOP.has(name) || MINE_BAD_CHAR.test(name) || MINE_BAD_LEAD.test(name)) continue;
        let bad = false;
        for (const ch of name) {
          if (!/\p{Script=Han}/u.test(ch)) { bad = true; break; }
        }
        if (bad) continue;
        const key = `${name}\u0001${type}`;
        let e = byName.get(key);
        if (!e) {
          let q = mineSentenceAt(text, m.index);
          if (name !== m[1] && q.includes(m[1])) q = q.split(m[1]).join(name);
          e = { n: name, t: type, w: work, q, c: 0 };
          byName.set(key, e);
          entries.push(e);
        }
        e.c++;
        hits++;
      }
    }
    srcStats.push({ w: work, bytes: raw.length, hits });
    console.log('mining', work, (raw.length / 1e4).toFixed(0) + '万', hits, 'hits');
  }
  // 僅保留多源或高頻雙字以上名稱，剔除一次性三字以下低置信
  const kept = entries.filter((e) => e.c >= 1 && e.n.length >= 2);
  fs.writeFileSync(path.join(DERIVED, 'mining_places.json'), JSON.stringify({ v: 1, sources: srcStats, entries: kept }, null, 0));
  console.log('mining_places', kept.length, 'unique name-type pairs');
}

// ── scan：文獻落點掃描 ──
const BASE = path.join(CORPUS, 'base');
const SCAN_WORKS = [
  ['shiji', '史記'], ['hanshu', '漢書'], ['houhanshu', '後漢書'], ['zuozhuan', '春秋左氏傳'],
  ['guoyu', '國語'], ['zhanguoce', '戰國策'], ['shangshu', '尚書'], ['shijing', '詩經'],
  ['zhouli', '周禮'], ['yili', '儀禮'], ['liji', '禮記'], ['shanhaijing', '山海經'],
  ['gongyang', '春秋公羊傳'], ['guliang', '春秋穀梁傳'], ['erya', '爾雅'], ['lunyu', '論語'],
  ['mengzi', '孟子'], ['xunzi', '荀子'], ['xiaojing', '孝經'], ['jiayu', '孔子家語'],
  ['yanzi', '晏子春秋'], ['xinshu', '新書'], ['xinxu', '新序'], ['shuoyuan', '說苑'],
  ['fanlu', '春秋繁露'], ['yantielun', '鹽鐵論'], ['fayan', '法言'], ['qianfulun', '潛夫論'],
  ['shenjian', '申鑒'], ['zhonglun', '中論'], ['lunheng', '論衡'], ['baihutong', '白虎通義'],
  ['zhouyi', '周易'], ['laozi', '老子'], ['zhuangzi', '莊子'], ['liezi', '列子'],
  ['mozi', '墨子'], ['hanfeizi', '韓非子'], ['shangjunshu', '商君書'], ['guanzi', '管子'],
  ['shenzi', '慎子'], ['dengxizi', '鄧析子'], ['gongsunlongzi', '公孫龍子'], ['yinwenzi', '尹文子'],
  ['sunzi', '孫子兵法'], ['wuzi', '吳子'], ['simafa', '司馬法'], ['liutao', '六韜'],
  ['weiliaozi', '尉繚子'], ['sanlue', '三略'], ['sunbin', '孫臏兵法'], ['guiguzi', '鬼谷子'],
  ['lvshi', '呂氏春秋'], ['huainanzi', '淮南子'], ['yizhoushu', '逸周書'], ['wuyue', '吳越春秋'],
  ['yuejue', '越絕書'], ['chuci', '楚辭'], ['mutianzi', '穆天子傳'],
];
// scan 用 1:1 映射（保證索引對齊）：僅採用單字對應
let _s2tCharMap = null;
function ensureS2tCharMap() {
  if (!_s2tCharMap) {
    const { chars } = oc();
    _s2tCharMap = new Map();
    for (const [k, v] of chars) if (v.length === 1 && k !== v) _s2tCharMap.set(k, v);
  }
  return _s2tCharMap;
}
function s2tChar(text) {
  if (!text) return text;
  ensureS2tCharMap();
  let out = '';
  for (const ch of text) {
    const c0 = _s2tCharMap.get(ch) || ch;
    out += GB_NORM[c0] || c0;
  }
  return out;
}
// 地名用簡→繁：這些字本身即是標準繁體，OpenCC 首選（于→於、里→裏、干→幹…）會誤改地名
const NAME_KEEP = new Set('于里干郁辟台范筑余柜咸谷云丰宁松回卷');
function s2tName(text) {
  if (!text) return text;
  ensureS2tCharMap();
  let out = '';
  for (const ch of text) {
    const c0 = NAME_KEEP.has(ch) ? ch : (_s2tCharMap.get(ch) || ch);
    out += GB_NORM[c0] || c0;
  }
  return out;
}
const normPlace = (name) => {
  const n = normName(s2tName(name));
  return n && /^[\p{Script=Han}〇]+$/u.test(n) ? n : '';
};
function cleanScanText(raw) {
  let t = raw.replace(/\r\n?/g, '\n');
  t = t.replace(/<!--[\s\S]*?-->/g, '');
  t = t.replace(/<ref[^>]*\/>/g, '').replace(/<ref[^>]*>[\s\S]*?<\/ref>/g, '');
  t = t.replace(/<\/?noinclude>|<\/?includeonly>|<\/?onlyinclude>/g, '');
  t = t.replace(/<br\s*\/?>/gi, '\n');
  t = t.replace(/<\/?[a-zA-Z][^>]*>/g, '');
  for (let i = 0; i < 8; i++) {
    const next = t.replace(/\{\{[^{}]*\}\}/g, '');
    if (next === t) break;
    t = next;
  }
  t = t.replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, '$2').replace(/\[\[([^\]|#]+)(?:#[^\]]*)?\]\]/g, '$1');
  t = t.replace(/\[https?:\/\/\S+\s+([^\]]+)\]/g, '$1').replace(/\[https?:\/\/\S+\]/g, '');
  t = t.replace(/'''?/g, '');
  t = t.split('\n').filter((line) => {
    const l = line.trim();
    if (/^\{\||^\|\}|^\|-|^!|^\|/.test(l)) return false;
    if (/^(Category|分類|CATEGORY)\s*:/i.test(l)) return false;
    return true;
  }).join('\n');
  t = t.replace(/^(={1,6})\s*(.+?)\s*\1\s*$/gm, (_m, _e, title) => `\n§§§${title.trim()}\n`);
  t = t.replace(/[ \t\u00a0\u3000]+/g, ' ');
  t = t.replace(/\n{3,}/g, '\n\n');
  return t;
}
function scanChapterLabel(raw, idx) {
  const m = /^\s*\|\s*section\s*=\s*(.+)$/m.exec(raw)
    || /\{\{[^{}]*?\|\s*section\s*=\s*([^|}\n]+)/.exec(raw);
  if (m) {
    let s = m[1]
      .replace(/<ref[^>]*\/>/g, '').replace(/<ref[^>]*>[\s\S]*?<\/ref>/g, '')
      .replace(/\{\{[^{}]*\}\}/g, '').replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, '$2').replace(/\[\[([^\]]+)\]\]/g, '$1')
      .split('|')[0].trim();
    if (s) return s;
  }
  return `卷${idx + 1}`;
}
function buildRegistry() {
  const { jun: hanJun } = JSON.parse(fs.readFileSync(path.join(DERIVED, 'gaz_han.json'), 'utf8'));
  const { jun: houhanJun } = JSON.parse(fs.readFileSync(path.join(DERIVED, 'gaz_houhan.json'), 'utf8'));
  const mined = JSON.parse(fs.readFileSync(path.join(DERIVED, 'mining_places.json'), 'utf8')).entries;
  const reg = new Map(); // name(norm) -> {types:Set}
  const foldMap = new Map(); // 折叠名 -> 規範名（null = 歧義）
  const DEAD = { types: new Set() }; // 被 Han 守衛拒絕的名字：吞掉不進注冊表
  const add = (name) => {
    let n = normPlace(name);
    if (!n) return DEAD;
    const f = FOLD_MATCH(n);
    const owner = foldMap.get(f);
    if (!reg.has(n) && owner) n = owner;
    let e = reg.get(n);
    if (!e) {
      e = { types: new Set() };
      reg.set(n, e);
      if (!foldMap.has(f)) foldMap.set(f, n);
      else if (foldMap.get(f) !== n) foldMap.set(f, null);
    }
    return e;
  };
  for (const j of hanJun) add(j.name).types.add('郡');
  for (const j of hanJun) for (const c of j.counties) add(c.name).types.add(c.kind);
  for (const j of houhanJun) add(j.name).types.add('郡');
  for (const j of houhanJun) for (const c of j.counties) {
    add(c.name).types.add(c.kind);
    for (const s of c.sub || []) add(s.name).types.add(s.type);
  }
  for (const e of mined) add(e.n).types.add(e.t || '地');
  for (const [n, t] of CURATED_PLACES) add(n).types.add(t);
  return reg;
}
const SCAN_SUF = new Set('縣郡邑城鄉亭關津道國州澤陂臺觀陵聚苑倉庫邸障塞');
const SCAN_VERB = new Set('於于在至入出過攻伐圍破敗滅遷封都會盟戍守屯次軍奔救降拔取克定之擊戰屠略侵襲討誅走遁還進退經涉渡濟絕逾距當薄傅近逼臨登困禽獲虜囚保據衛適往來歸反叛畔亡匿隱居處帥將率從踐奄有治蒞就舍宿壁度居徙如之封襲克');
const SCAN_BOUND = /[，。、；：！？」』）)\s·\n]/;
const HAN_RE = /\p{Script=Han}/u;
// 兩漢志未收的先秦要邑（人工校定，注疏皆常見）
const CURATED_PLACES = [
  ['咸陽', '都', '秦孝公十二年自櫟陽徙都咸陽，歷秦為都；漢改渭城縣。另有雲中郡咸陽縣（莽曰賁武），同名異地。'],
  ['郢', '都', '楚國都，屢見春秋戰國「入郢」之役；漢屬南郡。'],
  ['大梁', '都', '魏惠王自安邑徙都大梁；秦王賁灌大梁，魏亡。'],
  ['洛邑', '都', '周公營成周，平王東遷居王城，戰國為西周君所居。'],
  ['鎬京', '都', '武王都鎬，與豐京並稱豐鎬，為西周宗周。'],
  ['豐京', '都', '文王作豐邑，武王遷鎬，豐為宗廟所在。'],
  ['營丘', '都', '太公封齊，都營丘；後齊徙臨淄。'],
  ['姑蘇', '都', '吳國後期都城，有姑蘇臺；越滅吳而城毀。'],
  ['殷', '都', '盤庚遷殷，為商後期都城；紂亡而為殷墟。'],
  ['亳', '都', '湯所都，有南亳、西亳諸說；漢山陽郡薄縣當其地。'],
  ['牧野', '地', '武王伐紂，戰於牧野，在商郊朝歌南。'],
  ['岐山', '山', '周人自豳遷岐，邑於周原；漢屬右扶風美陽縣。'],
  ['商丘', '地', '宋國都商丘；漢置睢陽縣，為梁國治。'],
  ['邢', '地', '邢國都邑，春秋為衛所滅；漢襄國縣當其地。'],
  ['霸上', '地', '秦漢之際軍事要地，沛公軍霸上受子嬰降；在長安東。'],
  ['鴻門', '地', '項羽軍鴻門，劉邦赴宴處；在新豐東。'],
  ['戲下', '地', '戲水之濱，項羽入關至戲，諸侯罷戲下。'],
  ['白登', '地', '漢高祖北征匈奴，被圍白登七日；在平城東。'],
  ['閼與', '地', '趙奢大破秦軍於閼與（前270年）。'],
  ['長平', '地', '秦白起大破趙軍於長平（前260年，上黨長平）；另有汝南郡長平縣，同名異地。'],
  ['伊闕', '關', '秦白起破韓魏聯軍於伊闕（前293年）；在洛陽南。'],
  ['函谷關', '關', '秦置關，扼崤函之險，為關中東面門戶。'],
  ['武關', '關', '關中東南關隘，劉邦由此入秦。'],
  ['蕭關', '關', '關中北面關隘，文帝十四年匈奴入蕭關。'],
  ['井陘', '關', '太行八陘之一，韓信破趙於井陘口。'],
  ['陰山', '山', '匈奴依阻陰山，武帝北征屢出陰山。'],
  ['燕然山', '山', '東漢竇憲破北匈奴，登燕然山刻石勒功。'],
  ['狼居胥山', '山', '霍去病北擊匈奴，封狼居胥山。'],
  ['蔥嶺', '山', '西域南北道分界，漢通西域越蔥嶺。'],
  ['玉門關', '關', '漢武帝置，西域通道門戶。'],
  ['陽關', '關', '漢置，出西域南道之門。'],
];
function cmdScan() {
  fs.mkdirSync(DERIVED, { recursive: true });
  // 1) 載入全部章節（D 顯示文／S 檢索文，逐字對齊）
  const chapters = [];
  for (const [wid, wname] of SCAN_WORKS) {
    const dir = path.join(BASE, wid);
    if (!fs.existsSync(dir)) { console.log('scan skip', wname); continue; }
    const files = fs.readdirSync(dir).filter((f) => f.endsWith('.txt')).sort((a, b) => parseInt(a, 10) - parseInt(b, 10) || a.localeCompare(b));
    for (let fi = 0; fi < files.length; fi++) {
      const raw = fs.readFileSync(path.join(dir, files[fi]), 'utf8');
      const cleaned = cleanScanText(raw);
      if (!cleaned.trim()) continue;
      const conv = isTradText(cleaned) ? gbOnly : s2tText;
      const D = normName(conv(cleaned));
      chapters.push({ w: wname, h: s2tText(scanChapterLabel(raw, fi)).replace(/'{2,}/g, ''), D, S: FOLD_MATCH(D) });
    }
  }
  // 2) 併入註冊表（buildRegistry 已含人工校定先秦要邑）
  const reg = buildRegistry();
  const names = [...reg.keys()].filter((n) => n.length <= 6);
  names.sort((a, b) => b.length - a.length);
  const foldOf = new Map(names.map((n) => [n, FOLD_MATCH(n)]));
  const firstChar = new Map();
  for (const n of names) {
    const nf = foldOf.get(n);
    if (!firstChar.has(nf[0])) firstChar.set(nf[0], []);
    firstChar.get(nf[0]).push([n, nf]);
  }
  // 4) 落點匹配
  const out = {};
  const CAP_WORK = 4, CAP_TOTAL = 16;
  const workStats = [];
  let curWork = '', perWork = new Map(), hits = 0;
  for (const ch of chapters) {
    if (ch.w !== curWork) {
      if (curWork) { workStats.push({ w: curWork, hits }); console.log('scan', curWork, hits, 'hits'); }
      curWork = ch.w; perWork = new Map(); hits = 0;
    }
    const S = ch.S, D = ch.D;
    for (let i = 0; i < S.length; i++) {
      const bucket = firstChar.get(S[i]);
      if (!bucket) continue;
      for (const [nm, nf] of bucket) {
        if (!S.startsWith(nf, i)) continue;
        const len = nf.length;
        const next = S[i + len] ?? '，';
        const prev = i > 0 ? S[i - 1] : '，';
        let ok;
        if (len === 1) ok = SCAN_SUF.has(next) || (SCAN_VERB.has(prev) && (SCAN_SUF.has(next) || SCAN_BOUND.test(next)));
        else ok = SCAN_SUF.has(next) || SCAN_VERB.has(prev) || (SCAN_BOUND.test(next) && !HAN_RE.test(prev));
        if (!ok) continue;
        const cw = perWork.get(nm) || 0;
        if (cw >= CAP_WORK || (out[nm] || []).length >= CAP_TOTAL) break;
        let a = i, b = i + len;
        for (let k = 0; k < 80 && a > 0 && !/[。！？；\n]/.test(S[a - 1]); k++) a--;
        for (let k = 0; k < 120 && b < S.length && !/[。！？；\n]/.test(S[b]); k++) b++;
        let sent = D.slice(a, b).replace(/\s+/g, '').trim();
        if (sent.length > 160) sent = D.slice(Math.max(a, i - 40), Math.min(D.length, i + len + 80)).replace(/\s+/g, '').trim();
        if (len > 1) {
          const tf = s2tChar(nm);
          if (tf !== nm) sent = sent.split(tf).join(nm);
        }
        if (!sent) continue;
        if (!out[nm]) out[nm] = [];
        if (out[nm].some((q) => q.t === sent)) break;
        out[nm].push({ w: ch.w, h: ch.h, t: sent });
        perWork.set(nm, cw + 1);
        hits++;
        break;
      }
    }
  }
  if (curWork) { workStats.push({ w: curWork, hits }); console.log('scan', curWork, hits, 'hits'); }
  const kept = {};
  let totalQ = 0;
  for (const [n, qs] of Object.entries(out)) { kept[n] = qs; totalQ += qs.length; }
  fs.writeFileSync(path.join(DERIVED, 'diming_scan.json'), JSON.stringify({ v: 1, stats: { names: Object.keys(kept).length, quotes: totalQ }, works: workStats, q: kept }, null, 0));
  console.log('diming_scan', Object.keys(kept).length, 'names', totalQ, 'quotes');
}

// ── emit：索引與條目輸出 ──
const ENT_RANK = (types) => (types.has('郡') ? 0 : (types.has('縣') || types.has('道') || types.has('邑') || types.has('侯國')) ? 1 : 2);
function cmdEmit() {
  fs.mkdirSync(OUT, { recursive: true });
  const { jun: hanJun } = JSON.parse(fs.readFileSync(path.join(DERIVED, 'gaz_han.json'), 'utf8'));
  const { jun: houhanJun } = JSON.parse(fs.readFileSync(path.join(DERIVED, 'gaz_houhan.json'), 'utf8'));
  const mined = JSON.parse(fs.readFileSync(path.join(DERIVED, 'mining_places.json'), 'utf8')).entries;
  const scanPath = path.join(DERIVED, 'diming_scan.json');
  const scan = fs.existsSync(scanPath) ? JSON.parse(fs.readFileSync(scanPath, 'utf8')).q : {};
  const cleanJunNote = (s) => s
    .replace(/，?戶[^。]*。?/g, '')
    .replace(/[一二三四五六七八九十百\d]+城[，。]?/g, '')
    .replace(/^[，。]+|[，。]+$/g, '');
  const ents = new Map();
  const foldOwner = new Map(); // 折叠名 -> 實體名（null = 歧義）
  const get = (name) => {
    const n = normPlace(name);
    if (!n) return null;
    let e = ents.get(n);
    if (!e) {
      const owner = foldOwner.get(FOLD_MATCH(n));
      if (owner && ents.has(owner)) e = ents.get(owner);
    }
    if (!e) {
      e = { name: n, types: new Set(), recs: [], aliases: new Set(), quotes: [], mined: [] };
      ents.set(n, e);
      const f = FOLD_MATCH(n);
      if (!foldOwner.has(f)) foldOwner.set(f, n);
      else if (foldOwner.get(f) !== n) foldOwner.set(f, null);
    }
    return e;
  };
  const resolveName = (name) => {
    const n = normPlace(name);
    if (!n) return '';
    if (ents.has(n)) return n;
    const owner = foldOwner.get(FOLD_MATCH(n));
    return owner || n;
  };
  for (const [n, t, note] of CURATED_PLACES) {
    const e = get(n);
    e.types.add(t);
    if (note) e.recs.push({ era: '先秦', lvl: '', jun: '', zhou: '', note });
  }
  // 前後漢郡名併合（郡國互改、更名；續漢志注文明載者）
  const HAN_JUN_MERGE = { 丹揚郡: '丹陽郡' };
  const HOU_JUN_MERGE = {
    河南尹: '河南郡', 沛國: '沛郡', 常山國: '常山郡', 清河國: '清河郡', 琅邪國: '琅邪郡',
    廣陵郡: '廣陵國', 濟南國: '濟南郡', 北海國: '北海郡', 齊國: '齊郡', 長沙郡: '長沙國',
    廣陽郡: '廣陽國', 漢陽郡: '天水郡', 陳國: '淮陽國', 彭城國: '楚國', 樂安國: '千乘郡',
  };
  for (const j of hanJun) {
    const orig = normName(j.name);
    const jn = HAN_JUN_MERGE[orig] || orig;
    const e = get(jn);
    if (!e) continue;
    e.types.add('郡');
    if (jn !== orig) e.aliases.add(orig);
    { const jt = s2tName(j.name); if (normName(jt) !== jt) e.aliases.add(jt); }
    e.recs.push({ era: '前漢', lvl: '郡', jun: orig, zhou: j.zhou || '', note: cleanJunNote(j.note || ''), counties: j.counties.map((c) => ({ n: normPlace(c.name), k: c.kind, mang: c.mang || '' })) });
    for (const c of j.counties) {
      const ce = get(c.name);
      if (!ce) continue;
      ce.types.add(c.kind);
      ce.recs.push({ era: '前漢', lvl: c.kind, jun: normName(j.name), zhou: j.zhou || '', note: c.note || '', mang: c.mang || '', ren: c.ren || '', old: c.old || '' });
      { const ct = s2tName(c.name); if (normName(ct) !== ct) ce.aliases.add(ct); }
      if (c.mang) ce.aliases.add(c.mang);
      if (c.ren) ce.aliases.add(c.ren);
      for (const s of c.sub || []) {
        const se = get(s.name);
        if (!se) continue;
        se.types.add(s.type);
        se.recs.push({ era: '前漢', lvl: s.type, jun: normName(j.name), parent: normPlace(c.name), zhou: j.zhou || '', note: '' });
      }
    }
  }
  for (const j of houhanJun) {
    const orig = normName(j.name);
    const jn = HOU_JUN_MERGE[orig] || orig;
    const e = get(jn);
    if (!e) continue;
    e.types.add('郡');
    if (jn !== orig) e.aliases.add(orig);
    { const jt = s2tName(j.name); if (normName(jt) !== jt) e.aliases.add(jt); }
    e.recs.push({ era: '後漢', lvl: '郡', jun: orig, zhou: j.zhou || '', note: cleanJunNote(j.note || ''), counties: j.counties.map((c) => ({ n: normPlace(c.name), k: c.kind, mang: '' })) });
    for (const c of j.counties) {
      const ce = get(c.name);
      if (!ce) continue;
      ce.types.add(c.kind);
      ce.recs.push({ era: '後漢', lvl: c.kind, jun: normName(j.name), zhou: j.zhou || '', note: c.note || '', mang: '', ren: '', old: Array.isArray(c.old) && c.old.length ? c.old.map((x) => (typeof x === 'string' ? x : x.name)).join('|') : '' });
      { const ct = s2tName(c.name); if (normName(ct) !== ct) ce.aliases.add(ct); }
      for (const q of c.quotes || []) ce.quotes.push({ w: '續漢志劉昭注', h: c.chap || '', t: q });
      for (const s of c.sub || []) {
        const se = get(s.name);
        if (!se) continue;
        se.types.add(s.type);
        se.recs.push({ era: '後漢', lvl: s.type, jun: normName(j.name), parent: normPlace(c.name), zhou: j.zhou || '', note: '' });
      }
    }
  }
  for (const m of mined) {
    const e = get(m.n);
    if (!e) continue;
    e.types.add(m.t || '地');
    e.mined.push({ t: m.t || '地', w: m.w, q: m.q || '' });
  }
  for (const [n, qs] of Object.entries(scan)) {
    const e = ents.get(n) || (foldOwner.get(FOLD_MATCH(n)) ? ents.get(foldOwner.get(FOLD_MATCH(n))) : null);
    if (!e) continue;
    for (const q of qs) e.quotes.push({ ...q, h: (q.h || '').replace(/'{2,}/g, '') });
  }
  // 排序與 ID
  const arr = [...ents.values()].map((e) => {
    const hasHan = e.recs.some((r) => r.era === '前漢');
    const hasHou = e.recs.some((r) => r.era === '後漢');
    const era = hasHan && hasHou ? '兩漢' : hasHan ? '前漢' : hasHou ? '後漢' : '先秦';
    return { ...e, era };
  });
  arr.sort((x, y) => ENT_RANK(x.types) - ENT_RANK(y.types) || (x.name < y.name ? -1 : x.name > y.name ? 1 : 0));
  const idOf = new Map();
  arr.forEach((e, i) => idOf.set(e.name, i));
  const rowOf = (e) => {
    const hanRec = e.recs.find((r) => r.era === '前漢' && r.lvl !== '郡');
    const hanJunRec = e.recs.find((r) => r.era === '前漢' && r.lvl === '郡');
    const houRec = e.recs.find((r) => r.era === '後漢' && r.lvl !== '郡');
    const houJunRec = e.recs.find((r) => r.era === '後漢' && r.lvl === '郡');
    const zhou = e.recs.map((r) => r.zhou).find(Boolean) || '';
    return [
      idOf.get(e.name),
      e.name,
      [...e.types].join('|'),
      hanRec ? hanRec.jun : '',
      houRec ? houRec.jun : '',
      zhou || (houJunRec ? houJunRec.zhou : '') || (hanJunRec ? hanJunRec.zhou : ''),
      e.era,
      [...e.aliases].slice(0, 6).join('|'),
      e.quotes.length + e.mined.length,
    ];
  };
  const rows = arr.map(rowOf);
  // 清理並輸出條目
  const gDir = path.join(OUT, 'g');
  fs.rmSync(gDir, { recursive: true, force: true });
  fs.mkdirSync(gDir, { recursive: true });
  let qTotal = 0;
  for (const e of arr) {
    const id = idOf.get(e.name);
    const recs = e.recs.map((r) => {
      const o = { era: r.era, lvl: r.lvl, jun: r.jun, zhou: r.zhou };
      if (r.note) o.note = r.note;
      if (r.mang) o.mang = r.mang;
      if (r.ren) o.ren = r.ren;
      if (r.old) o.old = r.old;
      if (r.parent) o.parent = r.parent;
      if (r.counties) o.counties = r.counties.map((c) => { const cn = resolveName(c.n) || c.n; return { n: cn, k: c.k, mang: c.mang, id: idOf.get(cn) ?? -1 }; });
      return o;
    });
    qTotal += e.quotes.length;
    fs.writeFileSync(path.join(gDir, `${id}.json`), JSON.stringify({
      v: 1, n: e.name, t: [...e.types], era: e.era,
      recs,
      aliases: [...e.aliases],
      quotes: e.quotes,
      mined: e.mined,
    }));
  }
  fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify({ v: 1, total: rows.length, p: rows }));
  fs.writeFileSync(path.join(OUT, 'meta.json'), JSON.stringify({
    v: 1,
    stats: {
      places: rows.length,
      jun: arr.filter((e) => e.types.has('郡')).length,
      counties: arr.filter((e) => e.types.has('縣') || e.types.has('道') || e.types.has('邑') || e.types.has('侯國')).length,
      quotes: qTotal,
      mined: arr.reduce((a, e) => a + e.mined.length, 0),
      han: { jun: hanJun.length, counties: hanJun.reduce((a, j) => a + j.counties.length, 0) },
      houhan: { jun: houhanJun.length, counties: houhanJun.reduce((a, j) => a + j.counties.length, 0) },
      builtAt: new Date().toISOString(),
    },
    zhou: [...new Set(arr.flatMap((e) => e.recs.map((r) => r.zhou)).filter(Boolean))],
    works: [...new Set(arr.flatMap((e) => e.quotes.map((q) => q.w)))],
  }));
  console.log('emit', rows.length, 'places', qTotal, 'quotes ->', OUT);
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  if (want('gaz')) { cmdGaz(); cmdGazHan(); }
  if (want('mining')) cmdMining();
  if (want('scan')) cmdScan();
  if (want('emit')) cmdEmit();
  console.log('done.');
})();
