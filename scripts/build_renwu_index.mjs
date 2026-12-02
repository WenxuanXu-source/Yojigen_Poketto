// 先秦兩漢歷史人物索引 — 資料建置管線
// 讀取維基文庫快取 → 清理 → 事件級分段 → 人名匹配／消歧 → 輸出分片 JSON
// 用法：ELECTRON_RUN_AS_NODE=1 Qoder.exe scripts/build_renwu_index.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as OpenCC from 'opencc-js';
import { WORKS, CATEGORY_ORDER } from './renwu_works.mjs';
import { CURATED, SURNAMES, COMPOUND_SURNAMES, SINGLE_OK, STATES, FUNCTION_TAIL, COURTESY_STRICT, GENITIVE_SKIP, NEXT_DENY, NAME_BLACKLIST } from './renwu_dict.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(__dirname, '..');
const CACHE = process.env.RENWU_CACHE || path.join(os.tmpdir(), 'renwu_cache');
const OUT = path.join(REPO, 'public', 'data', 'renwu');
const MAX_PASSAGE = 170;

// ── 異體字歸一（等長替換，僅供匹配，不影響顯示）──
const VAR_MAP = new Map(
  Object.entries({
    説: '說', 爲: '為', 强: '強', 晋: '晉', 衞: '衛', 啓: '啟', 羣: '群', 眞: '真', 敎: '教',
    卽: '即', 旣: '既', 衆: '眾', 吴: '吳', 内: '內', 册: '冊', 却: '卻', 彊: '強',
    歎: '嘆', 麤: '粗', 僞: '偽', 敍: '敘', 冑: '胄', 峯: '峰', 牀: '床', 擧: '舉', 隣: '鄰',
    寳: '寶', 劒: '劍', 鷄: '雞', 兎: '兔', 牠: '他', 恆: '恒', 瞶: '聵',
  }),
);
const norm = (s) => {
  let out = '';
  for (const ch of s) out += VAR_MAP.get(ch) || ch;
  return out.replaceAll('邾婁', '邾');
};

// ── 維基語法清理 ──
function cleanWikitext(raw) {
  let t = raw.replace(/\r\n?/g, '\n');
  t = t.replace(/<!--[\s\S]*?-->/g, '');
  t = t.replace(/<ref[^>]*\/>/g, '');
  t = t.replace(/<ref[^>]*>[\s\S]*?<\/ref>/g, '');
  t = t.replace(/<\/?noinclude>|<\/?includeonly>|<\/?onlyinclude>/g, '');
  t = t.replace(/<br\s*\/?>/gi, '\n');
  t = t.replace(/<\/?[a-zA-Z][^>]*>/g, '');
  // 模板：迭代剝除（含跨行）
  for (let i = 0; i < 8; i++) {
    const next = t.replace(/\{\{[^{}]*\}\}/g, '');
    if (next === t) break;
    t = next;
  }
  t = t.replace(/-\{([^{}]*)\}-/g, (_m, inner) => {
    const parts = inner.split(';');
    for (const label of ['zh-hant:', 'zh-tw:', 'zh-hk:']) {
      const hit = parts.find((p) => p.startsWith(label));
      if (hit) return hit.slice(label.length);
    }
    const first = parts[0] || '';
    return first.includes(':') ? first.slice(first.indexOf(':') + 1) : first;
  });
  t = t.replace(/\[\[(?:File|Image|檔案|文件|File|圖像)[^\]|]*(\|[^\]]*)?\]\]/gi, '');
  t = t.replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, '$2');
  t = t.replace(/\[\[([^\]|#]+)(?:#[^\]]*)?\]\]/g, '$1');
  t = t.replace(/\[https?:\/\/\S+\s+([^\]]+)\]/g, '$1');
  t = t.replace(/\[https?:\/\/\S+\]/g, '');
  t = t.replace(/'''?/g, '');
  t = t.replace(/__NOTOC__|__TOC__/g, '');
  t = t.replace(/^\s*\{\|[\s\S]*?^\s*\|\}\s*$/gm, '');
  t = t.split('\n').filter((line) => {
    const l = line.trim();
    if (/^\{\||^\|\}|^\|-|^!|^\|/.test(l)) return false;
    if (/^(Category|分類|CATEGORY)\s*:/i.test(l)) return false;
    return true;
  }).join('\n');
  // 標題行 → 段落標記
  t = t.replace(/^(={1,6})\s*(.+?)\s*\1\s*$/gm, (_m, _e, title) => `\n§§§${title.trim()}\n`);
  t = t.replace(/[ \t\u00a0\u3000]+/g, ' ');
  t = t.replace(/\n{3,}/g, '\n\n');
  return t;
}

function blocksWithHeadings(cleaned) {
  const blocks = []; // {h, text}
  let curH = '';
  let buf = [];
  const flush = () => {
    const text = buf.join('\n').trim();
    if (text) blocks.push({ h: curH, text });
    buf = [];
  };
  for (const line of cleaned.split('\n')) {
    const m = line.match(/^§§§(.*)$/);
    if (m) {
      flush();
      curH = m[1];
      continue;
    }
    if (line.trim() === '') {
      flush();
    } else {
      buf.push(line);
    }
  }
  flush();
  return blocks;
}

// ── 事件級分段 ──
const CUE_RE = /^(其後|其明年|明年|是歲|是時|當是時|當其時|於是|已而|既而|久之|頃之|居無何|居有頃|後[一二三四五六七八九十百\d]+年|後世|初[，,]|及[^。]{0,6}[，,].*[曰為殺立]|元[年月]|[一二三四五六七八九十]+年[，,]?[春夏秋冬]?)/;
const SENT_RE = /[^。！？]*(?:[。！？]+|$)/g;

function segmentBlock(text) {
  const t = text.replace(/\s*\n\s*/g, '').trim();
  if (!t) return [];
  if (t.length <= MAX_PASSAGE) return [t];
  const sentences = [];
  let m;
  SENT_RE.lastIndex = 0;
  while ((m = SENT_RE.exec(t))) {
    const s = m[0];
    if (!s) break;
    sentences.push(s);
    if (m.index + s.length >= t.length) break;
  }
  const out = [];
  let cur = '';
  for (const s of sentences) {
    if (cur && (cur.length + s.length > MAX_PASSAGE || (cur.length >= 70 && CUE_RE.test(s)))) {
      out.push(cur);
      cur = '';
    }
    cur += s;
    while (cur.length > MAX_PASSAGE * 1.6) {
      out.push(cur.slice(0, MAX_PASSAGE));
      cur = cur.slice(MAX_PASSAGE);
    }
  }
  if (cur) {
    if (out.length && cur.length < 12) out[out.length - 1] += cur;
    else out.push(cur);
  }
  return out.map((s) => s.trim()).filter((s) => s.length >= 5 && /[\u4e00-\u9fff]/.test(s));
}

// ── 載入語料 ──
function loadCorpus() {
  const docs = [];
  for (const work of WORKS) {
    const dir = path.join(CACHE, work.id);
    const manifestPath = path.join(dir, 'manifest.json');
    if (!fs.existsSync(manifestPath)) {
      console.error(`[missing work] ${work.id}`);
      continue;
    }
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    const chapters = [];
    for (let ci = 0; ci < manifest.chapters.length; ci++) {
      const c = manifest.chapters[ci];
      const raw = fs.readFileSync(path.join(dir, c.file), 'utf8');
      const cleaned = cleanWikitext(raw);
      const blocks = blocksWithHeadings(cleaned);
      if (!blocks.length) continue;
      let label = c.title.slice(work.ws.length + 1) || c.title;
      const firstH = blocks.find((b) => b.h)?.h;
      if ((/^卷?\s*\d+/.test(label) || label.length <= 2) && firstH && firstH.length <= 30) label = firstH;
      const passages = [];
      for (const b of blocks) for (const s of segmentBlock(b.text)) passages.push(s);
      if (passages.length) chapters.push({ title: label, passages });
    }
    docs.push({ work, chapters });
  }
  return docs;
}

// ── 辭典 ──
const SURNAME_SET = new Set(SURNAMES);
const COMPOUND = [...COMPOUND_SURNAMES].sort((a, b) => b.length - a.length);
const COMPOUND_SET = new Set(COMPOUND);

function buildPersons() {
  const persons = [];
  const byName = new Map(); // display name → person
  const aliasMap = new Map(); // alias → Set(personIdx)

  const addAlias = (alias, idx) => {
    const key = norm(alias);
    if (!aliasMap.has(key)) aliasMap.set(key, new Set());
    aliasMap.get(key).add(idx);
  };

  for (const c of CURATED) {
    let p = byName.get(c.n);
    // 同名而時代不相交 → 判為異人（重名），另立條目
    if (p && p.era && c.era && !eraOverlap(p.era, c.era)) p = null;
    if (!p) {
      p = {
        n: c.n,
        a: new Set(),
        era: c.era || null,
        post: c.post || null,
        state: c.state || null,
        ctx: (c.ctx || []).map((k) => norm(k)),
        sid: (c.sid || []).map((k) => norm(k)),
        src: 'c',
        mentions: 0,
        refs: [],
      };
      persons.push(p);
      if (!byName.has(c.n)) byName.set(c.n, p);
    }
    for (const alias of c.a || []) p.a.add(alias);
    if (c.state) p.state = c.state;
    if (c.post) p.post = c.post;
    if (c.era) p.era = c.era;
    if (c.ctx) p.ctx = [...(p.ctx || []), ...c.ctx.map((k) => norm(k))];
    if (c.sid) p.sid = [...(p.sid || []), ...c.sid.map((k) => norm(k))];
  }

  // 索引別名（含謚號與國別前綴形式）
  persons.forEach((p, idx) => {
    for (const alias of [p.n, ...p.a]) {
      const usable = [...alias].length >= 2 || SINGLE_OK.has(alias);
      if (usable) addAlias(alias, idx);
    }
    if (p.post && p.state) addAlias(p.state + p.post, idx);
    if (p.post) addAlias(p.post, idx);
  });
  return { persons, aliasMap, byName };
}

// ── 文脈抽取（姓氏框架法）──
const SUFFIX_CTX = new Set(['曰', '對', '謂', '問', '死', '卒', '薨', '奔', '弑', '怒', '笑', '泣', '歎', '諫', '辭', '恐', '喜', '懼', '諾', '許', '從', '行']);
const PREFIX_CTX = new Set(['殺', '弑', '誅', '囚', '召', '遣', '使', '令', '立', '拜', '封', '用', '問', '謂', '從', '與', '為', '廢', '逐']);
const GIVEN2_BLACK = new Set('王公侯伯子男君后妃帝師傅相將軍民人生死卒薨士大夫史氏邑城門丘父兄子弟臣妾子女日月年時春夏秋冬東西南北中上下內外遠近大小老少前後今昔古往來從與及對問謂曰為以於乎哉者之其而則不也矣焉能以與等輩屬徒黨眾皆盡笑言制怒喜懼請讓諫戰伐攻圍逃亡走坐起見視聽聞知欲誅封賜卿甫璧太孫于書兮何必'.split(''));
const ROLE_BLACK = new Set(['文學', '大夫', '御史', '丞相', '將軍', '君子', '小人', '先生', '夫子', '寡人', '庶人', '諸侯', '天子', '黔首', '百姓', '君王', '人主', '明君', '賢人', '聖人', '童子', '女子', '有司', '執政', '大將軍', '左右', '群臣', '羣臣', '老者', '壯士', '勇士', '賓客', '門下', '侍中', '尚書', '博士', '太史', '令尹', '文言', '南方', '北方', '東方', '西方', '單于', '康誥', '萬物', '周諺', '黃熊', '文吏', '南面', '夏諺', '黃口', '王赫斯', '魏卑', '秦降', '史定功', '侯許', '慶稽首', '孫襲', '公孫襲', '龍逢進', '李談', '田卑', '田詘', '田過', '易甲', '華舟', '尹池', '常騫', '史進', '王鮒', '于房', '于叔尚', '于賔', '于叔向', '于白圭', '于屈廬', '魯衛', '周禮', '周頌', '秦誓', '司馬法', '夏祭', '季世', '常事', '文學高', '慶刑威', '華向', '梁華舟', '榮鴐鵝', '薛宰', '金正', '蘇賢良', '韓皙', '孟鍾', '申他', '申須', '公孫皙', '石首', '曾阜', '王泣', '叔孫指楹', '朱鉏謚', '司馬嘆', '公孫鉏', '史叟', '任增', '馬法', '孫皙', '申俞', '鄭賈', '孫指楹', '馬嘆', '孫鉏', '易傳', '史記', '王先謙', '穀梁傳', '張揖', '南陽', '魏志', '孟康', '徐廣', '杜預注', '文成', '章句', '萬世', '王世記', '洪範', '李慈銘', '陳留志', '易占', '南郡', '袁宏紀', '王許', '常稱', '常跪', '秦吏', '顧左右', '常嘆', '安定', '白馬', '蘇林', '安樂', '文右', '楊宣', '陳事', '湯沐', '孫雒', '常侍', '金沴木', '郭璞注', '王跽', '任俠', '史服', '王紀', '王弗', '文武', '徐州', '馬多', '周紹', '韓詩', '鮑本補', '周苛罵', '公孫慶', '司馬進', '陳景雲', '安得', '史用', '王約', '王謝', '王烏', '文穎', '安平', '王信', '鄭國', '鄭滅', '魯國', '湯武', '葛呼', '甘露', '方正', '萬全', '萬騎', '胡騎', '牛多', '何跪', '常茲', '嚴茲', '杜注', '林賦', '王猛既', '秦破', '秦計', '趙合', '王毋', '馬肝', '金錢', '萬里', '鄭客', '王成', '呂覽', '楊干亂', '韋昭', '赧王已', '謝安國', '李慈銘', '沈家本', '沈欽韓', '王會汾', '盧校', '鮑本正', '毛萇注', '安國注', '易系詞', '易系辭', '文耀鈎', '文曜鉤', '白虎通', '周易', '毛詩', '魯頌', '周詩', '周官', '顧命', '武成篇', '金匱', '韓詩外傳', '杜注', '郭璞注', '杜預', '梁傳', '郭璞', '武安', '陳留', '南水', '馬進', '安國']);
const isHan = (s) => /^[\u4e00-\u9fff]+$/.test(s);

function mineCandidates(docs, aliasMap) {
  const stats = new Map(); // cand → {count, docs:Set, suffix}
  const knownTrie = buildTrie(aliasMap);
  const bump = (cand, w, isSuffix) => {
    if (!stats.has(cand)) stats.set(cand, { count: 0, docs: new Set(), suffix: 0 });
    const s = stats.get(cand);
    s.count += w;
    if (isSuffix) s.suffix += 1;
  };
  for (const doc of docs) {
    for (const ch of doc.chapters) {
      for (const text of ch.passages) {
        const t = norm(text);
        for (let i = 0; i < t.length; i++) {
          // 已識別人物別名：跳過整個跨度，避免「淳于髡」再抽出「于髡」
          let kn = knownTrie;
          let kj = i;
          let knownEnd = 0;
          while (kj < t.length && kn.next.has(t[kj])) {
            kn = kn.next.get(t[kj]);
            kj++;
            if (kn.out) knownEnd = kj;
          }
          if (knownEnd > i + 1) {
            i = knownEnd - 1;
            continue;
          }
          let cands = null;
          // 複姓
          for (const cs of COMPOUND) {
            if (t.startsWith(cs, i)) {
              const rest1 = t[i + cs.length];
              if (rest1 && !FUNCTION_TAIL.has(rest1) && !GIVEN2_BLACK.has(rest1)) {
                cands = [cs + rest1];
                const rest2 = t[i + cs.length + 1];
                if (rest2 && !FUNCTION_TAIL.has(rest2) && !GIVEN2_BLACK.has(rest2)) cands.push(cs + rest1 + rest2);
              }
              break;
            }
          }
          if (!cands) {
            const c0 = t[i];
            if (!SURNAME_SET.has(c0)) continue;
            const g1 = t[i + 1];
            if (!g1 || FUNCTION_TAIL.has(g1) || GIVEN2_BLACK.has(g1)) continue;
            cands = [c0 + g1];
            const g2 = t[i + 2];
            if (g2 && !FUNCTION_TAIL.has(g2) && !GIVEN2_BLACK.has(g2)) cands.push(c0 + g1 + g2);
          }
          for (const cand of cands) {
            if (!isHan(cand) || ROLE_BLACK.has(cand)) continue;
            if (aliasMap.has(cand)) continue; // 已為辭典人物
            const after = t[i + cand.length] || '';
            const before = t[i - 1] || '';
            let hit = false;
            if (after === '曰' || (after === '對' && t[i + cand.length + 1] === '曰') || (after === '諫' && t[i + cand.length + 1] === '曰')) {
              bump(cand, 2, true);
              hit = true;
            } else if (SUFFIX_CTX.has(after)) {
              bump(cand, 1, true);
              hit = true;
            } else if (PREFIX_CTX.has(before)) {
              bump(cand, 1, false);
              hit = true;
            }
            if (hit) stats.get(cand).docs.add(doc.work.id);
          }
        }
      }
    }
  }
  const accepted = [];
  for (const [cand, s] of stats) {
    if (s.count >= 8 && s.suffix >= 1) accepted.push({ n: cand, count: s.count, docs: s.docs.size });
  }
  // 去除前後綴重複片段（如「尹戌」之於「沈尹戌」）
  accepted.sort((a, b) => b.n.length - a.n.length || b.count - a.count);
  const deduped = [];
  for (const c of accepted) {
    if (deduped.some((k) => k.n.endsWith(c.n) || k.n.startsWith(c.n))) continue;
    deduped.push(c);
  }
  deduped.sort((a, b) => b.count - a.count);
  return deduped;
}

// ── 匹配 ──
function buildTrie(aliasMap) {
  const root = { next: new Map(), out: null };
  for (const [alias, ids] of aliasMap) {
    let node = root;
    for (const ch of alias) {
      if (!node.next.has(ch)) node.next.set(ch, { next: new Map(), out: null });
      node = node.next.get(ch);
    }
    node.out = { alias, ids: [...ids] };
  }
  return root;
}

function eraOverlap(a, b) {
  if (!a || !b) return null;
  return a[0] <= b[1] && b[0] <= a[1];
}

// ── 諡爵稱謂（昭公、文王一類裸稱）與國名消歧 ──
const POST_HEAD = new Set('文武成康昭穆共懿孝惠襄頃匡定簡靈景悼敬元哀幽厲宣平桓莊閔僖釐聲隱懷殤煬戴考烈顯安慎靖肅愍衝出捷荒豫繆獻恭湣威思憲節質'.split(''));
const DUKE_TAIL = '王公侯伯男君';
// 諡號異體：繆/穆、釐/僖、閔/湣/愍、恭/共 同謚異寫
const POST_CANON = new Map([['繆', '穆'], ['釐', '僖'], ['湣', '閔'], ['愍', '閔'], ['恭', '共']]);
const canonPost = (s) => [...s].map((c) => POST_CANON.get(c) || c).join('');
const SCAN_STATES = [...STATES, '周', '魏', '韓', '趙'];
const SCAN_STATE_SET = new Set(SCAN_STATES);
// 荊即楚：國名異寫統一按楚計（「荊文王」「荊人」）
const STATE_ALIAS_CHAR = { 荊: '楚' };
const stateChar = (c) => STATE_ALIAS_CHAR[c] || c;
// 漢代兩字王國：與單字國名同樣構成「國名＋諡爵」稱謂（長沙定王、河間文王）
const PRINC_LIST = ['長沙', '河間', '河閒', '廣川', '濟北', '濟南', '菑川', '淄川', '膠東', '膠西', '城陽', '衡山', '淮南', '淮陽', '廬江', '盧江', '中山', '常山', '清河', '真定', '廣陵', '高密', '六安', '東海', '琅邪', '琅琊', '東平', '昌邑', '山陽', '濟陰', '定陶', '江都', '泗水', '廣陽', '信都', '河南', '汝南', '廣平', '東光'];
const PRINC_SET = new Set(PRINC_LIST);
const PRINC_NORM = { 河閒: '河間', 淄川: '菑川', 盧江: '廬江', 琅琊: '琅邪' };
const normPrinc = (p) => PRINC_NORM[p] || p;
const PRINC_BY_HEAD = new Map();
for (const p of PRINC_LIST) {
  if (!PRINC_BY_HEAD.has(p[0])) PRINC_BY_HEAD.set(p[0], []);
  PRINC_BY_HEAD.get(p[0]).push(p);
}
// 劉召甘單：漢代文獻中多為姓氏（劉氏、召公、甘茂、單襄公），且皆為畿內小邦，不計入篇章國名頻次
const STATE_COUNT_EXCLUDE = new Set(['劉', '召', '甘', '單']);
const VERB_STATES = new Set(['召', '越', '衛']);
// 漢代王國名中含諡爵字樣者（廣平王、東平王），不得拆讀為「平王」；
// 「邢蒯瞶」為齊大夫，非衛世子蒯聵；
// 引號/「稱」前之「太上皇」為名號或僭號（妖賊龍尚自稱太上皇），非高祖之父
const PREV_DENY = { 懷王: '淮', 平王: '東廣孝', 越武王: '亦', 蒯聵: '邢', 太上皇: '『「“稱', 昭公: '功', 簡公: '趙', 閔公: '竊', 元王: '魯秦', 安王: '六樂武扶', 成王: '樂', 成侯: '武', 莊子: '智知甯寧卞孟魏鍼鮑士趙孫管御語' };

// 秦漢史事中裸稱「太公」者為高祖之父劉太公：有高祖家事語境標記時不改屬（齊太公望）
const HAN_TAIGONG_MARKERS = ['高祖', '沛公', '呂后', '太上皇', '項羽', '家令', '漢王', '櫟陽', '豐邑', '劉氏'];

// 漢代文獻中裸稱之王號，多為稱引周王（「文王，畢；孔子，魯城之北」），
// 楚莊王、燕昭王等他國之王號則不在默認之列
const ZHOU_WANG_DEFAULT = new Set(['文王', '武王', '成王', '康王', '穆王', '共王', '懿王', '孝王', '夷王', '厲王', '宣王', '幽王', '平王', '桓王', '景王', '悼王', '敬王', '元王', '哀王', '考王', '安王', '烈王', '顯王', '頃王', '匡王']);

function isBareTitle(alias) {
  if (alias.length < 2 || alias.length > 3) return false;
  const head = alias.slice(0, -1);
  return DUKE_TAIL.includes(alias[alias.length - 1]) && [...head].every((c) => POST_HEAD.has(c));
}

function nearestStateBefore(t, i, spans) {
  for (let k = i - 1; k >= Math.max(0, i - 8); k--) {
    if (spans && spans.some((sp) => k >= sp.s && k < sp.e)) continue;
    // 兩字王國（「長沙定王」之長沙）優先於單字國名
    if (k >= 1 && PRINC_SET.has(t.slice(k - 1, k + 1))) return { st: normPrinc(t.slice(k - 1, k + 1)), k: k - 1 };
    const ch = t[k];
    if (SCAN_STATE_SET.has(ch) || STATE_ALIAS_CHAR[ch]) return { st: stateChar(ch), k };
    if ('，。；：？！、地之於'.includes(ch)) break;
  }
  return null;
}

// 從語料自動補全辭典缺失的「國名＋諡爵」國君（宋昭公、蔡景侯之類），
// 同國同爵而諡首字互為前綴者（秦昭王／秦昭襄王）併為一人。
const registerAlias = (aliasMap, alias, idx) => {
  if (!aliasMap.has(alias)) aliasMap.set(alias, new Set());
  aliasMap.get(alias).add(idx);
};
function autoComposeRulers(docs, persons, aliasMap) {
  const counts = new Map();
  for (const doc of docs) {
    for (const ch of doc.chapters) {
      for (const raw of ch.passages) {
        const t = norm(raw);
        for (let i = 0; i < t.length; i++) {
          // 單字國名與兩字王國分開掃描：兩字王國之首字（中、汝、定）非國名，
          // 不得以「中山」「汝南」「定陶」之首字誤切出「中共王」「汝平王」「定懿公」
          if (SCAN_STATE_SET.has(t[i]) || STATE_ALIAS_CHAR[t[i]]) {
            for (const pl of [1, 2]) {
            const post = t.slice(i + 1, i + 1 + pl);
            if ([...post].length < pl) continue;
            if (![...post].every((c) => POST_HEAD.has(c))) continue;
            const duke = t[i + 1 + pl];
            if (!duke || !DUKE_TAIL.includes(duke)) continue;
            const full = t.slice(i, i + 2 + pl);
            if (aliasMap.has(full) || NAME_BLACKLIST.has(full)) continue;
            // 「平周懷侯」「安成侯」類漢代封號：前字亦是國名者非國君
            if (i > 0 && SCAN_STATE_SET.has(t[i - 1])) continue;
            // 動詞性/語詞性國名：召（召喚）、越（語詞「亦越」）之屬，
            // 前一見爵尾或副詞者非國君稱謂（「晉文公召襄王」「吳復召懷公」「亦越文王」）
            if (VERB_STATES.has(t[i]) && i > 0 && '王公侯伯男君亦復乃又再更遂故竟遽以保屏於為'.includes(t[i - 1])) continue;
            // 「執劍以衛武王」：衛為動詞，切出之「衛武王」不存在
            if (full === '衛武王') continue;
            counts.set(full, (counts.get(full) || 0) + 1);
            }
          }
          // 兩字王國（長沙定王、河間文王、膠東康王）
          const heads = PRINC_BY_HEAD.get(t[i]);
          if (heads) {
            for (const P of heads) {
              if (!t.startsWith(P, i)) continue;
              if (i > 0 && SCAN_STATE_SET.has(t[i - 1])) continue;
              for (const pl of [1, 2]) {
                const post = t.slice(i + P.length, i + P.length + pl);
                if ([...post].length < pl) continue;
                if (![...post].every((c) => POST_HEAD.has(c))) continue;
                const duke = t[i + P.length + pl];
                if (!duke || !DUKE_TAIL.includes(duke)) continue;
                const full = t.slice(i, i + P.length + pl + 1);
                if (aliasMap.has(full) || NAME_BLACKLIST.has(full)) continue;
                counts.set(full, (counts.get(full) || 0) + 1);
              }
            }
          }
        }
      }
    }
  }
  const created = [];
  // 戰國梁即魏：梁X王與既有魏X王諡同者視為一人
  const STATE_EQUIV = { 梁: '魏' };
  for (const [full] of counts) {
    if (aliasMap.has(full)) continue;
    const P = PRINC_LIST.find((p) => full.startsWith(p));
    const Sraw = P || full[0];
    const S = P ? normPrinc(P) : stateChar(Sraw);
    const rest = full.slice(Sraw.length);
    const duke = rest[rest.length - 1];
    const yhi = rest.slice(0, -1);
    let merged = null;
    for (let ix = 0; ix < persons.length; ix++) {
      const p = persons[ix];
      if ((p.state !== S && p.state !== STATE_EQUIV[S]) || !p.post) continue;
      if (p.post[p.post.length - 1] !== duke) continue;
      const qhi = canonPost(p.post.slice(0, -1));
      const cyhi = canonPost(yhi);
      if (qhi === cyhi || qhi.startsWith(cyhi) || cyhi.startsWith(qhi) || qhi.endsWith(cyhi) || cyhi.endsWith(qhi)) { merged = ix; break; }
    }
    if (merged != null) {
      registerAlias(aliasMap, full, merged);
      continue;
    }
    const idx = persons.length;
    persons.push({ n: S + rest, a: new Set(), era: null, post: rest, state: S, ctx: [], src: 'c', mentions: 0, refs: [] });
    registerAlias(aliasMap, full, idx);
    if (S + rest !== full) registerAlias(aliasMap, S + rest, idx);
    // 裸諡爵不註冊：避免「武王」「孝王」等泛稱被吸向新造國君（國名前綴查詢仍可達）
    created.push(S + rest);
  }
  return created;
}

// ── Wikidata 補充資料與文脈關係挖掘 ──
const s2t = OpenCC.Converter({ from: 'cn', to: 'tw' });
let WIKI_DATA = {};
let OCC_LABELS = {};
let ENT_LABELS = {};
try {
  const wiki = JSON.parse(fs.readFileSync(path.join(REPO, 'scripts', 'renwu_wikidata.json'), 'utf8'));
  WIKI_DATA = wiki.data || {};
  OCC_LABELS = wiki.occLabels || {};
  ENT_LABELS = wiki.entLabels || {};
  console.log(`wikidata records: ${Object.keys(WIKI_DATA).length}`);
} catch {
  console.log('wikidata records: none (run fetch_renwu_wikidata.mjs first)');
}

const OCC_BUCKET_QID = new Map([
  ['Q116', '君主'], ['Q12097', '君主'], ['Q39018', '君主'],
  ['Q82955', '政治家'],
  ['Q47064', '軍事'], ['Q4991371', '軍事'],
  ['Q4964182', '思想學術'], ['Q201788', '思想學術'], ['Q901', '思想學術'], ['Q1622272', '思想學術'],
  ['Q6625963', '文學'], ['Q49757', '文學'], ['Q36180', '文學'],
  ['Q1234713', '宗教'],
]);
function occBucket(qid, rawLabel) {
  if (OCC_BUCKET_QID.has(qid)) return OCC_BUCKET_QID.get(qid);
  const l = rawLabel ? s2t(rawLabel) : '';
  if (/君主|皇帝|國王|諸侯|王后|公爵|monarch|sovereign|king|emperor/i.test(l)) return '君主';
  if (/政治家|政治人物|官員|大臣|宰相|politician|statesperson/i.test(l)) return '政治家';
  if (/軍事|軍人|將軍|將領|軍官|士兵|武士|military|general|soldier|warrior/i.test(l)) return '軍事';
  if (/哲學|思想|學者|儒家|道家|法家|史學|歷史學|科學|教育家|philosopher|scholar|scientist|historian|educator/i.test(l)) return '思想學術';
  if (/詩人|作家|文學|詞人|散文|辭賦|poet|writer|novelist/i.test(l)) return '文學';
  if (/宗教|僧|道士|神職|神學|教宗|monk|priest|theologian|religious/i.test(l)) return '宗教';
  return '其他';
}

// 文脈關係（type|aOld|bOld → count）與同段共現（min|max → count）
const relCounts = new Map();
const pairCounts = new Map();
const REL_SOURCES = [];
let relCtx = null;
function bumpRel(type, a, b) {
  if (a === b) return;
  const key = `${type}|${a}|${b}`;
  relCounts.set(key, (relCounts.get(key) || 0) + 1);
  if (process.env.RENWU_REL_DEBUG && relCtx) {
    REL_SOURCES.push({ type, a: persons[relCtx.a].n, b: persons[relCtx.b].n, doc: relCtx.doc, ch: relCtx.ch, atext: relCtx.atext, btext: relCtx.btext, strict: relCtx.strict, after4: relCtx.after4, text: relCtx.text.slice(0, 200) });
  }
}
function mineRelations(t, spans, meta) {
  for (let k = 0; k + 1 < spans.length; k++) {
    const a = spans[k];
    const b = spans[k + 1];
    if (a.x === b.x) continue;
    const rawGap = t.slice(a.e, b.s);
    if (rawGap.length > 8) continue;
    if (/[。；！？：]/.test(rawGap)) continue; // 不跨句讀
    const strict = rawGap.trim();
    const gap = rawGap.replace(/[，\s者也]/g, '');
    const after4 = t.slice(b.e, b.e + 4);
    const near = gap === '';
    relCtx = { a: a.x, b: b.x, doc: meta.doc, ch: meta.ch, atext: t.slice(a.s, a.e), btext: t.slice(b.s, b.e), strict, after4, text: t.slice(Math.max(0, a.s - 30), b.e + 60) };
    if (strict === '之子') { bumpRel('f', b.x, a.x); bumpRel('c', a.x, b.x); }
    else if (near && /^之子也/.test(after4)) { bumpRel('f', a.x, b.x); bumpRel('c', b.x, a.x); }
    else if (strict === '之父') { bumpRel('f', a.x, b.x); bumpRel('c', b.x, a.x); }
    else if (near && /^之父也/.test(after4)) { bumpRel('f', b.x, a.x); bumpRel('c', a.x, b.x); }
    else if (strict === '之母') { bumpRel('m', a.x, b.x); bumpRel('c', b.x, a.x); }
    else if (near && /^之母也/.test(after4)) { bumpRel('m', b.x, a.x); bumpRel('c', a.x, b.x); }
    else if (strict === '之妻' || strict === '之夫人') { bumpRel('sp', a.x, b.x); bumpRel('sp', b.x, a.x); }
    else if (near && /^之(妻|夫人)也/.test(after4)) { bumpRel('sp', a.x, b.x); bumpRel('sp', b.x, a.x); }
    else if (strict === '之女') { bumpRel('c', a.x, b.x); bumpRel('f', b.x, a.x); }
    else if (near && /^之女也/.test(after4)) { bumpRel('c', b.x, a.x); bumpRel('f', a.x, b.x); }
    else if (strict === '之孫') { bumpRel('g', a.x, b.x); }
    else if (near && /^之孫也/.test(after4)) { bumpRel('g', b.x, a.x); }
    else if (/^之[弟兄姊妹]$/.test(strict) || (near && /^之[弟兄姊妹]也/.test(after4))) { bumpRel('sib', a.x, b.x); bumpRel('sib', b.x, a.x); }
    else if (strict === '相' || strict === '事') { bumpRel('lord', a.x, b.x); bumpRel('sub', b.x, a.x); }
    else if (strict === '之臣') { bumpRel('lord', b.x, a.x); bumpRel('sub', a.x, b.x); }
    else if (strict === '傅') { bumpRel('t', b.x, a.x); bumpRel('st', a.x, b.x); }
    relCtx = null;
  }
}

let matchAudit = null;
let matchUncertain = null;

function matchDoc(docs, persons, aliasMap) {
  const trie = buildTrie(aliasMap);
  const liuTaigongIdx = persons.findIndex((p) => p.n === '劉太公');
  const tianHeIdx = persons.findIndex((p) => p.n === '田和');
  const tianQiHuanIdx = persons.findIndex((p) => p.n === '田齊桓公');
  // 語料補全之國君（秦宣公、陳穆公之類）僅註冊國名前綴，裸諡爵不入 trie：
  // 遇裸稱時按篇章主導國、句內國名信號動態加入候選，避免全語料泛引
  const postIdx = new Map();
  persons.forEach((p, ix) => {
    if (p.post && isBareTitle(p.post)) {
      if (!postIdx.has(p.post)) postIdx.set(p.post, []);
      postIdx.get(p.post).push(ix);
    }
  });
  const chapterCounts = new Map(); // per chapter: personIdx → count (pass1+current)
  const mentionTotals = new Map();
  const audit = { attributed: 0, courtesySkipped: 0, stateResolved: 0, genitive: 0, dropped: 0, uncertain: 0, dropSamples: [] };
  const uncertain = []; // 未能確定所指之稱謂：{ w, c, p, a, k, x }
  const debug = process.env.RENWU_DEBUG ? [] : null;
  let dbgLeft = process.env.RENWU_SCOREDBG ? 80 : 0;

  for (const doc of docs) {
    const docEra = doc.work.era;
    const luCentered = ['chunqiu', 'gongyang', 'guliang', 'zuozhuan'].includes(doc.work.id);
    let chSeq = 0;
    for (const ch of doc.chapters) {
      const chI = chSeq++;
      const chCounts = new Map();
      const chStates = new Map();
      for (const raw of ch.passages) {
        const tt = norm(raw);
        for (const c of tt) {
          const st = stateChar(c);
          if ((SCAN_STATE_SET.has(c) || STATE_ALIAS_CHAR[c]) && !STATE_COUNT_EXCLUDE.has(st)) chStates.set(st, (chStates.get(st) || 0) + 1);
        }
      }
      let chTopState = null;
      {
        let top = 0;
        let second = 0;
        for (const [st, n] of chStates) {
          if (n > top) { second = top; top = n; chTopState = st; }
          else if (n > second) second = n;
        }
        if (top < 3 || top < second * 1.25) chTopState = null;
      }
      // 篇題即國別（史記世家/列傳）：篇內國名比例未達主導時，以篇題之國補位
      if (!chTopState && doc.work.id === 'shiji') {
        const ts = [...new Set([...ch.title].filter((c) => SCAN_STATE_SET.has(c)))];
        let titleState = ts.length === 1 ? ts[0] : null;
        if (!titleState) {
          if (ch.title.includes('田敬仲')) titleState = '齊';
          else if (ch.title.includes('田單') || ch.title.includes('田儋')) titleState = '齊';
        }
        if (titleState && (chStates.get(titleState) || 0) >= 5) chTopState = titleState;
      }
      // 長故事被分段器切成多段時，鄰段仍是同一敘事：語境信號取前後各 120 字之窗
      const normedPass = ch.passages.map((p) => norm(p));
      const passCtx = normedPass.map((s, k) => (k > 0 ? normedPass[k - 1].slice(-120) : '') + s + (k + 1 < normedPass.length ? normedPass[k + 1].slice(0, 120) : ''));
      const chPostMap = new Map(); // post → [personIdx, 段序]：跨段承前
      ch.passages = ch.passages.map((text, pIdx) => {
        const t = norm(text);
        const tc = passCtx[pIdx];
        // 國名字信号须具备狀態語法角色：前字為介詞/動詞（伐宋、於宋）或後字為人物/行動（宋人、宋師），
        // 排除「宋父以驕」「公子宋立」「宋華子」等詩謠人名中的假信號
        const passStates = new Map();
        for (let k = 0; k < tc.length; k++) {
          const c = tc[k];
          const st = stateChar(c);
          if ((!SCAN_STATE_SET.has(c) && !STATE_ALIAS_CHAR[c]) || STATE_COUNT_EXCLUDE.has(st)) continue;
          const prev = tc[k - 1] || '';
          const next = tc[k + 1] || '';
          // 「荊文王」「楚莊王」：國名緊接諡爵亦是國君信號
          if ('於之如奔入至在與及自會伐圍侵敗滅平為從帥隨'.includes(prev) || '人公王侯伯子男氏師軍國城地伐敗破圍攻侵滅取'.includes(next) || (POST_HEAD.has(next) && DUKE_TAIL.includes(tc[k + 2] || ''))) {
            passStates.set(st, (passStates.get(st) || 0) + 1);
          }
        }
        // 引《春秋》經傳之語境（漢書引春秋、左氏傳曰）與《春秋》經文同以魯君紀年
        const luHint =
          luCentered ||
          tc.includes('春秋') ||
          tc.includes('左氏') ||
          tc.includes('公羊') ||
          tc.includes('穀梁') ||
          (doc.work.id === 'zuozhuan' && ch.title.includes('經'));
        // 裸諡爵按句內國名信號與篇章主導國擴充候選（秦本紀之「長子宣公」屬秦宣公）
        const expandCand = (ids, alias) => {
          if (!isBareTitle(alias)) return ids;
          const pool = postIdx.get(alias);
          if (!pool) return ids;
          const extra = pool.filter((ix) => !ids.includes(ix) && persons[ix].state && (persons[ix].state === chTopState || passStates.has(persons[ix].state)));
          return extra.length ? [...ids, ...extra] : ids;
        };
        // 「存疑」：matchDoc 判定不了了之的稱謂，逐段落記錄原位與可能指向（僅供覆核，不入正文繫聯）
        const uncertainSeen = new Set();
        const rankCands = (ids) => {
          const score = (ix) => {
            const q = persons[ix];
            let s = Math.min(2, Math.log1p(q.mentions) * 0.3);
            if (q.state) {
              if (chTopState && q.state === chTopState) s += 4;
              if (passStates.has(q.state)) s += 2;
            }
            if (eraOverlap(q.era, docEra) === true) s += 1.5;
            if (q.ctx && q.ctx.some((kw) => tc.includes(kw))) s += 3;
            return s;
          };
          return [...new Set(ids)].sort((a2, b2) => score(b2) - score(a2) || a2 - b2);
        };
        const recU = (kind, alias, cands) => {
          if ([...alias].length < 2 || uncertainSeen.has(alias)) return;
          uncertainSeen.add(alias);
          if (uncertain.length < 40000) uncertain.push({ w: doc.work.id, c: chI, p: pIdx, a: alias, k: kind, x: rankCands(cands) });
          audit.uncertain++;
        };
        const ps = [];
        const spans = [];
        let curBare = null;
        let curAnnalsLu = false;
        let curPostState = null;
        const pickBest = (list) => {
          const luBias = luHint || curAnnalsLu;
          // 兩字王國人物（長沙靖王、城陽共王）須有本國名或文脈關鍵詞為憑，否則不入候選：
          // 裸「靖王」「共王」不得泛歸王國世系；無憑時讓位於其他候選而非整體丟棄
          const eligible = list.filter((ix) => {
            const q = persons[ix];
            if (q.state && q.state.length === 2) {
              const hasCtx = q.ctx && q.ctx.some((kw) => tc.includes(kw));
              if (!hasCtx && !tc.includes(q.state)) return false;
            }
            return true;
          });
          // 唯一識別短語（sid）：文脈出現該人專屬短語（如「偃為平干王」「使者立昌」「賈君」）時具決定權，
          // 僅在命中者中考慮——避免承前雪花（同章多國世系並列時，裸諡爵被鄰國人物雪球式席捲）
          if (eligible.length > 1) {
            const sidHit = eligible.filter((ix) => persons[ix].sid && persons[ix].sid.some((kw) => tc.includes(kw)));
            if (sidHit.length) list = sidHit;
          }
          let best = -Infinity;
          let bestIdx = null;
          let tie = false;
          const dbg = process.env.RENWU_SCOREDBG && curBare === process.env.RENWU_SCOREDBG && dbgLeft > 0 ? [] : null;
          for (const idx of list) {
            const p = persons[idx];
            let score = 0;
            if (eraOverlap(p.era, docEra) === true) score += 3;
            if (luBias && p.state === '魯' && !(curBare && curBare.endsWith('王'))) score += 6;
            if (p.state) {
              score += Math.min(8, (passStates.get(p.state) || 0) * 3);
              score += Math.min(4, (chStates.get(p.state) || 0) * 0.2);
            }
            // 「穆公以秦顯名」：諡爵後接「以＋國名」，即該國之君
            if (curPostState && p.state === curPostState) score += 5;
            // 篇內主導國為裸稱諡號之最強信號（燕世家之「昭公卒」屬燕昭公）；
            // 王號除外——漢代文獻的裸王號徑歸周王，春秋經傳以「我君」為魯君
            if (chTopState && !luBias && p.state === chTopState && !(curBare && curBare.endsWith('王'))) score += 5;
            // 漢代引文之裸王號多指周王（「文王一怒」「武王伐紂」）；楚/齊等王號多有前綴或強國名信號可勝出
            if (curBare && p.state === '周' && (ZHOU_WANG_DEFAULT.has(curBare) || ZHOU_WANG_DEFAULT.has(canonPost(curBare)))) score += 4;
            // 文脈關鍵詞為人工校訂之高精度信號（鳧須→晉文公、敬嬴→魯宣公）
            if (p.ctx) {
              for (const kw of p.ctx) {
                if (tc.includes(kw)) { score += 10; break; }
              }
            }
            // 同段或鄰段已見同諡爵之君，裸稱承前（「魯穆公曰…穆公曰」）
            let lastSame = -1;
            for (let q = ps.length - 1; q >= 0; q--) {
              if (persons[ps[q]].post === curBare) { lastSame = ps[q]; break; }
            }
            if (lastSame < 0) {
              const rec = chPostMap.get(curBare);
              if (rec && pIdx - rec[1] <= 3) lastSame = rec[0];
            }
            if (idx === lastSame) score += 6;
            score += Math.min(3, (chCounts.get(idx) || 0) * 0.5);
            score += Math.min(2.5, Math.log1p(p.mentions + (p.src === 'c' ? 5 : 0)) * 0.45);
            if (dbg) dbg.push(`${p.n}[${idx}]${p.state || '-'}=${score.toFixed(2)}(era:${eraOverlap(p.era, docEra) === true ? 3 : 0},ps:${p.state ? Math.min(8, (passStates.get(p.state) || 0) * 3) : 0},ch:${p.state ? Math.min(4, (chStates.get(p.state) || 0) * 0.2) : 0},ls:${idx === lastSame ? 6 : 0},cnt:${Math.min(3, (chCounts.get(idx) || 0) * 0.5)},pop:${(Math.min(2.5, Math.log1p(p.mentions + (p.src === 'c' ? 5 : 0)) * 0.45)).toFixed(1)})`);
            if (score > best) { best = score; bestIdx = idx; tie = false; }
            else if (score === best) tie = true;
          }
          if (dbg) { dbgLeft--; console.log(`SCORE ${doc.work.id}|${ch.title}|bare=${curBare}|top=${chTopState || '-'}|ps=${[...passStates.keys()]}|era=${docEra}\n  ` + dbg.join('\n  ')); }
          if (bestIdx == null) return null;
          if (tie && best <= 0) return null;
          return bestIdx;
        };
        let i = 0;
        while (i < t.length) {
          let node = trie;
          let j = i;
          let found = null;
          while (j < t.length && node.next.has(t[j])) {
            node = node.next.get(t[j]);
            j++;
            if (node.out) found = { ...node.out, end: j };
          }
          if (!found) { i++; continue; }
          curBare = found.alias;
          // 漢書引《春秋》紀年式（「昭公十九年」）：經文紀年即魯君
          curAnnalsLu = (doc.work.id === 'hanshu' || doc.work.id === 'houhanshu') && isBareTitle(found.alias) && /^(元|[一二三四五六七八九十]+)年/.test(t.slice(found.end, found.end + 4));
          // 「穆公以秦顯名」：諡爵後接「以＋國名」，即該國之君
          curPostState = null;
          if (isBareTitle(found.alias)) {
            const ps2 = /^以([齊魯晉楚秦宋衛陳鄭吳越燕蔡曹滕莒邾薛虢虞許杞紀隨息梁鄧單甘召周魏韓趙])/.exec(t.slice(found.end, found.end + 2));
            if (ps2) curPostState = ps2[1];
          }
          // 防止「弟子有」「君子思」等複詞中的「子」被誤作字號開頭
          if (t[i] === '子' && i > 0 && '弟君夫'.includes(t[i - 1])) { i++; continue; }
          // 後字否決（「生子長大」中的「子長」、「魯元王。元王弱」中的「元王弱」）
          if (NEXT_DENY.has(found.alias) && NEXT_DENY.get(found.alias).includes(t[found.end] || '\u0000')) { i = found.end; continue; }
          // 「子文王晳嗣」：子文為令尹字號，此處應從「文」起重讀（文王晳＝魯文王），只前進一字
          if (found.alias === '子文' && (t[found.end] || '') === '王') { i++; continue; }
          // 周禮全書之「共王」皆為「供王」假借（共王之膳、共王后之春獻種、共王及後之六食）
          if (doc.work.id === 'zhouli' && found.alias === '共王') { i = found.end; continue; }
          // 「子懷王尊嗣」「康王昆侈嗣」：裸諡爵後接未入典之立名（1-2字）再「嗣」，承嗣者本人非此諡爵，
          // 寧缺勿錯不鏈接（入典者已由三字全名別名直接命中，不會走到這裡）。
          // 「子康王嗣」：緊接「嗣」且前字為子/弟等親屬詞，諡爵屬新君本人，亦不入典
          if (isBareTitle(found.alias)) {
            const n1 = t[found.end] || '';
            const n2 = t[found.end + 1] || '';
            const n3 = t[found.end + 2] || '';
            if (n1 !== '嗣' && n1 !== '為' && (n2 === '嗣' || n3 === '嗣')) { audit.courtesySkipped++; recU('succ', found.alias, expandCand(found.ids, found.alias)); i = found.end; continue; }
            if (n1 === '嗣' && '子弟父孫兄'.includes(t[i - 1] || '')) { audit.courtesySkipped++; recU('succ', found.alias, expandCand(found.ids, found.alias)); i = found.end; continue; }
          }
          // 「男子武仲」：泛稱「男子」之後的人名，非辭典中同名字號者
          if (i >= 2 && t[i - 1] === '子' && (t[i - 2] === '男' || t[i - 2] === '女')) { i = found.end; continue; }
          // 「X字Y」：Y 是 X 的表字，歸屬於語法上的 X，而非辭典中同名的字號主人；
          // 傳記句式「顏回，魯人，字子淵」字與主名隔以籍貫、身份（間隙 ≤4 實字），歸最近之已匹配者；
          // 間隙含子/名/女等提示字時其人另有主體（「蔡邕之女名琰字文姬」），不得越歸
          if (t[i - 1] === '字' && found.alias.length >= 2) {
            let ownerSpan = spans.find((sp) => sp.e === i - 1);
            if (!ownerSpan) {
              let nearest = null;
              for (const sp of spans) {
                if (sp.e < i - 1 && (nearest == null || sp.e > nearest.e)) nearest = sp;
              }
              if (nearest) {
                const gap = t.slice(nearest.e, i - 1);
                const gapOk = !/[子弟父孫兄母妻女名]/.test(gap) && gap.replace(/[，、。；：？！・\s「」『』〈〉（）]/gu, '').length <= 4;
                // 最近者本身即此字號的主人（「生孔子，故名丘，字仲尼」）：字義當屬其人，不受間隙限制
                if (gapOk || found.ids.includes(nearest.x)) ownerSpan = nearest;
              }
            }
            if (ownerSpan) {
              ps.push(ownerSpan.x);
              chCounts.set(ownerSpan.x, (chCounts.get(ownerSpan.x) || 0) + 1);
              spans.push({ s: i, e: found.end, x: ownerSpan.x });
              audit.attributed++;
              i = found.end;
              continue;
            }
            if (t[i - 3] !== '名') { audit.courtesySkipped++; recU('court', found.alias, found.ids); i = found.end; continue; }
          }
          // 高風險字號（子輿已證實兼指士蒍、成帝之子子輿、匈奴右賢王等）：裸稱不配
          if (COURTESY_STRICT.has(found.alias)) { audit.courtesySkipped++; recU('court', found.alias, found.ids); i = found.end; continue; }
          // 「P子Y」「生Y」屬格語境：Y 是 P 之子，不得徑歸辭典中同名字號者
          if ((t[i - 1] === '子' || t[i - 1] === '生') && GENITIVE_SKIP.has(found.alias)) { audit.courtesySkipped++; recU('gen', found.alias, found.ids); i = found.end; continue; }
          let chosen = null;
          // 「其子子胥」一類：P 之子與辭典人物同氏者，認作該人物
          if (found.alias[0] === '子' && t[i - 1] === '子') {
            const ownerSpan = spans.find((sp) => sp.e === i - 1);
            if (ownerSpan) {
              const P = persons[ownerSpan.x];
              const hit = found.ids.find((ix) => persons[ix].n[0] === P.n[0] && ix !== ownerSpan.x);
              if (hit == null) { audit.courtesySkipped++; recU('gen', found.alias, found.ids); i = found.end; continue; }
              chosen = hit;
              audit.genitive++;
            }
          }
          // 漢代王國名（廣平王、東平王）中的「平王」不得拆讀
          if (chosen == null && PREV_DENY[found.alias] && i > 0 && PREV_DENY[found.alias].includes(t[i - 1])) {
            audit.courtesySkipped++;
            i = found.end;
            continue;
          }
          // 「齊邴歜弒其君懿公」：弒其君前文所見之國即該君之國（衛世家行文記齊事）
          if (chosen == null && isBareTitle(found.alias) && i >= 2 && t[i - 1] === '君' && t[i - 2] === '其') {
            const ks = nearestStateBefore(t, i - 2, spans);
            if (ks) {
              const base = expandCand(found.ids, found.alias).filter((ix) => persons[ix].state === ks.st);
              if (base.length) { chosen = pickBest(base); if (chosen != null) audit.stateResolved++; }
            }
          }
          // 「葬我君桓公」：《春秋》經傳之「我君」即魯君，非他國同名之君
          if (chosen == null && i >= 2 && t[i - 1] === '君' && t[i - 2] === '我') {
            const lu = found.ids.filter((ix) => persons[ix].state === '魯');
            if (lu.length) { chosen = pickBest(lu); audit.stateResolved++; }
          }
          // 「追尊莊襄王為太上皇」：秦制追尊之名號，非高祖之父劉太公
          if (chosen == null && found.alias === '太上皇' && t.slice(Math.max(0, i - 12), i).includes('莊襄')) {
            audit.courtesySkipped++;
            i = found.end;
            continue;
          }
          // 論衡死偽篇「趙簡公殺其臣庄子義」係墨子燕簡公之誤文，文本自稱趙簡公而無其人：寧缺勿錯
          if (chosen == null && found.alias === '簡公' && (t.includes('庄子義') || t.includes('莊子義'))) {
            audit.courtesySkipped++;
            i = found.end;
            continue;
          }
          // 越絕書記地傳秦世系「秦元王…元王立二十年」乃脫誤之文：其承前裸稱亦不歸周元王
          if (chosen == null && found.alias === '元王' && tc.includes('秦元王')) {
            audit.courtesySkipped++;
            i = found.end;
            continue;
          }
          // 篇內承前指同：前文已匹配同諡爵之君（「辛櫟見魯穆公…穆公曰」），裸稱即指其人；
          // 鄰段（≤3 段）承前用於長故事被切斷之情形（新序「晉文公出獵…文公曰」）
          if (chosen == null && isBareTitle(found.alias)) {
            // 專屬短語優先於承前：本章並列多國世系（景十三王傳）時，chPostMap 可能已被鄰國人物佔據
            const cand0 = expandCand(found.ids, found.alias);
            const sidHit0 = cand0.filter((ix) => persons[ix].sid && persons[ix].sid.some((kw) => tc.includes(kw)));
            if (sidHit0.length && sidHit0.length < cand0.length) chosen = pickBest(sidHit0);
            if (chosen == null) {
              for (let q = ps.length - 1; q >= 0; q--) {
                if (persons[ps[q]].post === found.alias) { chosen = ps[q]; break; }
              }
            }
            if (chosen == null) {
              const rec = chPostMap.get(found.alias);
              if (rec && pIdx - rec[1] <= 3) chosen = rec[0];
            }
          }
          // 國名前綴消歧：緊鄰國名者按國別定人；別名自身已含國名者不重新定國。
          // 僅限裸諡爵——全名（張登、子路）本身已定人，「召張登」之召是動詞非國名
          const ns = chosen == null && isBareTitle(found.alias) && !SCAN_STATE_SET.has(found.alias[0]) ? nearestStateBefore(t, i, spans) : null;
          // 國名前綴須緊鄰諡爵：「鄭使人言繆公」之鄭為間接賓語，非「鄭繆公」之前綴
          const S = ns && i - ns.k - 1 <= 1 ? ns.st : null;
          if (chosen == null && S) {
            const composedName = S + found.alias;
            const composed = aliasMap.get(composedName);
            // 複合名亦受前綴否決約束：「亦越武王」退到「武王」後不得再經由 S 分支繞回趙佗
            const composedDeny = PREV_DENY[composedName];
            const denied = composedDeny && i > 1 && composedDeny.includes(t[i - 2]);
            if (composed && !denied) {
              const ids = [...composed];
              chosen = ids.find((ix) => persons[ix].state === S) ?? ids[0];
              audit.stateResolved++;
            } else {
              const base = expandCand(found.ids, found.alias);
              const same = base.filter((ix) => persons[ix].state === S);
              const stateless = base.filter((ix) => !persons[ix].state);
              if (same.length) { chosen = pickBest(same); audit.stateResolved++; }
              else if (stateless.length) chosen = pickBest(stateless);
              // 前綴國名與候選國別不合者不得退用唯一候選（「魯元王」之元王非周元王）
              if (chosen == null) {
                // 前文國名或屬姓氏動詞（陳恒、乃許）：改以篇內出現的候選國名擇人，
                // 復以全篇主導國名、或《春秋》語境之魯國為最後依據；
                // 單、甘、劉、召為周畿內世卿，其語境視同王朝
                const ctxStates = new Set(passStates.keys());
                if (S && '單甘劉召'.includes(S)) ctxStates.add('周');
                const byPass = base.filter((ix) => persons[ix].state && ctxStates.has(persons[ix].state));
                if (byPass.length) chosen = pickBest(byPass);
              }
              if (chosen == null && chTopState) {
                const byCh = base.filter((ix) => persons[ix].state === chTopState);
                if (byCh.length) chosen = pickBest(byCh);
              }
              // 文脈關鍵詞救援（「如周迎悼公」之悼公為晉悼公，周為京師非國別）
              if (chosen == null) {
                const hit = base.filter((ix) => persons[ix].ctx && persons[ix].ctx.some((kw) => t.includes(kw)));
                if (hit.length) chosen = pickBest(hit);
              }
              if (chosen == null && luHint) chosen = pickBest(base);
              if (chosen == null) {
                audit.dropped++;
                recU('drop', found.alias, base);
                if (audit.dropSamples.length < 80) audit.dropSamples.push(`${doc.work.id}|${ch.title}|${S}|${found.alias}|${t.slice(Math.max(0, i - 10), i + 12).replace(/\s+/g, '')}`);
                i = found.end; continue;
              }
            }
          }
          // 秦漢史事之裸稱「太公」為高祖之父劉太公，非齊太公望（「五日一朝太公」）；
          // 近處論及周殷齊事者仍屬太公望（「周取殷之時，太公陰謀之書」）
          if (chosen == null && found.alias === '太公' && liuTaigongIdx >= 0 && (i === 0 || !SCAN_STATE_SET.has(t[i - 1])) && HAN_TAIGONG_MARKERS.some((m) => t.includes(m))) {
            const win = t.slice(Math.max(0, i - 12), i + 14);
            if (!/[周殷齊]|牧野|陰謀|文王|武王|九府/.test(win)) chosen = liuTaigongIdx;
          }
          // 田完世家田齊太公田和之裸稱（「太公乃遷康公」「太公與魏文侯會濁澤」）
          if (chosen == null && found.alias === '太公' && tianHeIdx >= 0 && (t.includes('遷康公') || t.includes('會濁澤'))) {
            chosen = tianHeIdx;
            audit.stateResolved++;
          }
          // 田完世家「齊桓公召大臣」：同段已見「桓公午」，係田齊桓公而非小白
          if (chosen == null && found.alias === '齊桓公' && tianQiHuanIdx >= 0 && t.includes('桓公午')) {
            chosen = tianQiHuanIdx;
            audit.stateResolved++;
          }
          if (chosen == null) {
            const cand = expandCand(found.ids, found.alias);
            // 文脈關鍵詞救援（孔子世家「正考父佐戴、武、宣公」之宣公屬宋宣公）
            const kwHit = cand.filter((ix) => persons[ix].ctx && persons[ix].ctx.some((kw) => t.includes(kw)));
            if (kwHit.length) chosen = pickBest(kwHit);
          }
          // 原「表格『|』即棄」規則已撤：語料中「|」皆為模板殘留（{{*|注}}），
          // 正文與注文俱屬可解析語境，歧義者自然落入下方寧缺勿錯之分支
          if (chosen == null) {
            const cand = expandCand(found.ids, found.alias);
            if (cand.length === 1) {
              // 裸稱之唯一候選亦須過兩字王國憑證關（否則周本紀「是為思王」徑歸菑川思王）；
              // 三字以上全名別名（懷王忠嗣）自帶憑證，不在此限
              const q1 = persons[cand[0]];
              const gated1 = isBareTitle(found.alias) && q1.state && q1.state.length === 2 && !(q1.ctx && q1.ctx.some((kw) => tc.includes(kw))) && !tc.includes(q1.state);
              if (!gated1) chosen = cand[0];
              else recU('gated', found.alias, cand);
            } else {
              chosen = pickBest(cand);
              // 篇內主導國名為最後依據（宋世家之「昭公卒」屬宋昭公）
              if (chosen == null && chTopState) {
                const byCh = cand.filter((ix) => persons[ix].state === chTopState);
                if (byCh.length) chosen = pickBest(byCh);
              }
              if (chosen == null) {
                audit.dropped++;
                recU('drop', found.alias, cand);
                if (audit.dropSamples.length < 80) audit.dropSamples.push(`${doc.work.id}|${ch.title}|-|${found.alias}|${t.slice(Math.max(0, i - 10), i + 12).replace(/\s+/g, '')}`);
                i = found.end; continue;
              }
            }
          }
          if (chosen != null) {
            ps.push(chosen);
            chCounts.set(chosen, (chCounts.get(chosen) || 0) + 1);
            spans.push({ s: i, e: found.end, x: chosen });
            if (persons[chosen].post) chPostMap.set(persons[chosen].post, [chosen, pIdx]);
            if (debug && isBareTitle(found.alias)) debug.push([doc.work.id, ch.title, found.alias, persons[chosen].n, persons[chosen].state || '', S || '', chTopState || '', [...passStates.keys()].join(','), t.slice(Math.max(0, i - 8), found.end + 8).replace(/\s+/g, '')]);
          }
          i = found.end;
        }
        const uniq = [...new Set(ps)];
        if (spans.length >= 2) mineRelations(t, spans, { doc: doc.work.id, ch: ch.title });
        for (let x = 0; x < uniq.length; x++) {
          for (let y = x + 1; y < uniq.length; y++) {
            const lo = Math.min(uniq[x], uniq[y]);
            const hi = Math.max(uniq[x], uniq[y]);
            const key = `${lo}|${hi}`;
            pairCounts.set(key, (pairCounts.get(key) || 0) + 1);
          }
        }
        for (const idx of uniq) {
          persons[idx].mentions += 1;
          mentionTotals.set(idx, (mentionTotals.get(idx) || 0) + 1);
        }
        return { text, ps: uniq };
      });
    }
  }
  matchAudit = audit;
  matchUncertain = uncertain;
  if (debug) fs.writeFileSync(path.join(os.tmpdir(), 'renwu_debug.jsonl'), debug.map((r) => r.join('\t')).join('\n'));
  return mentionTotals;
}

// ── 主流程 ──
console.log('loading corpus…');
const docs = loadCorpus();
const totalChars = docs.reduce((s, d) => s + d.chapters.reduce((a, c) => a + c.passages.reduce((x, p) => x + p.length, 0), 0), 0);
console.log(`docs: ${docs.length}, passages: ${docs.reduce((s, d) => s + d.chapters.reduce((a, c) => a + c.passages.length, 0), 0)}, chars: ${totalChars}`);

console.log('building persons…');
const { persons, aliasMap } = buildPersons();
console.log(`curated persons: ${persons.length}, aliases: ${aliasMap.size}`);

console.log('composing state-title rulers…');
const autoRulers = autoComposeRulers(docs, persons, aliasMap);
console.log(`auto-composed rulers: ${autoRulers.length}${autoRulers.length ? ' e.g. ' + autoRulers.slice(0, 12).join(' ') : ''}`);
console.log(`persons after rulers: ${persons.length}, aliases: ${aliasMap.size}`);

// 以已抓取之 Wikidata 生卒補辭典缺載者（匹配期時代判定與最終標籤均受益）
{
  const wikiEras = new Map();
  for (const [k, rec] of Object.entries(WIKI_DATA)) {
    if (!rec || rec.b == null || rec.d == null) continue;
    const name = k.split('|')[0];
    if (!wikiEras.has(name)) wikiEras.set(name, []);
    wikiEras.get(name).push([rec.b, rec.d]);
  }
  let eraFilled = 0;
  for (const p of persons) {
    if (p.era) continue;
    const list = wikiEras.get(p.n);
    if (list && list.length === 1) { p.era = list[0]; eraFilled++; }
  }
  console.log(`era filled from wikidata: ${eraFilled}`);
}

console.log('mining contextual name candidates…');
const mined = mineCandidates(docs, aliasMap);
console.log(`mined candidates: ${mined.length}`);
fs.writeFileSync(path.join(CACHE, 'mined.json'), JSON.stringify(mined.slice(0, 3000), null, 0));

let added = 0;
for (const c of mined) {
  if (NAME_BLACKLIST.has(c.n) || aliasMap.has(c.n)) continue;
  const idx = persons.length;
  persons.push({ n: c.n, a: new Set(), era: null, post: null, state: null, src: 'n', mentions: 0, refs: [] });
  aliasMap.set(c.n, new Set([idx]));
  added++;
}
console.log(`persons after mining: ${persons.length} (+${added})`);

console.log('matching…');
matchDoc(docs, persons, aliasMap);
console.log('match audit:', JSON.stringify({ ...matchAudit, dropSamples: undefined }));
if (matchAudit.dropSamples.length) console.log('drop samples:\n' + matchAudit.dropSamples.slice(0, 40).join('\n'));

// ── 匯總輸出 ──
const docIndex = new Map(); // work.id → numeric idx
const metaDocs = [];
const orderedWorks = [...docs].sort(
  (a, b) => CATEGORY_ORDER.indexOf(a.work.cat) - CATEGORY_ORDER.indexOf(b.work.cat) || a.work.name.localeCompare(b.work.name, 'zh'),
);
for (const d of orderedWorks) {
  docIndex.set(d.work.id, metaDocs.length);
  metaDocs.push({
    id: d.work.id,
    name: d.work.name,
    cat: d.work.cat,
    chapters: d.chapters.map((c) => c.title),
    passages: d.chapters.reduce((s, c) => s + c.passages.length, 0),
    chars: d.chapters.reduce((s, c) => s + c.passages.reduce((x, p) => x + p.text.length, 0), 0),
    persons: 0,
  });
}

// 每位人物 → (doc, ch, idx) 引用
const personRefs = persons.map(() => new Map()); // personIdx → Map(docId → Map(ch → [passageIdx...]))
for (const d of docs) {
  const di = docIndex.get(d.work.id);
  d.chapters.forEach((ch, ci) => {
    ch.passages.forEach((p, pi) => {
      for (const personIdx of p.ps) {
        if (!personRefs[personIdx].has(di)) personRefs[personIdx].set(di, new Map());
        const m = personRefs[personIdx].get(di);
        if (!m.has(ci)) m.set(ci, []);
        m.get(ci).push(pi);
      }
    });
  });
}

// 文件內人物統計
const docPersonCounts = new Map(); // di → Map(personIdx → count)
docs.forEach((d) => {
  const di = docIndex.get(d.work.id);
  const m = new Map();
  d.chapters.forEach((ch) =>
    ch.passages.forEach((p) => p.ps.forEach((idx) => m.set(idx, (m.get(idx) || 0) + 1))),
  );
  docPersonCounts.set(di, m);
  metaDocs[di].persons = m.size;
});

// 指派最終 id（按事跡數排序，popular 在前）
const kept = [];
persons.forEach((p, idx) => {
  if (p.mentions > 0) kept.push(idx);
});
kept.sort((a, b) => persons[b].mentions - persons[a].mentions || (a < b ? -1 : 1));
const newId = new Map();
kept.forEach((oldIdx, i) => newId.set(oldIdx, i));

function eraLabel(p) {
  const mid = (p.era[0] + p.era[1]) / 2;
  if (mid < -771) return '上古';
  if (mid < -476) return '春秋';
  if (mid < -222) return '戰國';
  if (mid < -206) return '秦';
  if (mid < 9) return '西漢';
  if (mid <= 220) return '東漢';
  return '先秦兩漢';
}
// 無生卒者：以共現人物的生卒中位數推定活動時代（收錄文獻的成書時代衹作後備）
const eraNeighbors = new Map();
for (const [key, w] of pairCounts) {
  const [lo, hi] = key.split('|').map(Number);
  if (!eraNeighbors.has(lo)) eraNeighbors.set(lo, []);
  if (!eraNeighbors.has(hi)) eraNeighbors.set(hi, []);
  eraNeighbors.get(lo).push([hi, w]);
  eraNeighbors.get(hi).push([lo, w]);
}
function eraMidFromNeighbors(idx) {
  const pairs = eraNeighbors.get(idx);
  if (!pairs) return null;
  const samples = [];
  for (const [other, w] of pairs) {
    const o = persons[other];
    if (!o.era) continue;
    const mid = (o.era[0] + o.era[1]) / 2;
    for (let k = 0; k < Math.min(w, 4); k++) samples.push(mid);
  }
  if (samples.length < 8) return null;
  samples.sort((a, b) => a - b);
  const first = samples[Math.floor(samples.length / 2)];
  // 穩健二次取樣：剔除跨代共現（如《古今人表》混編）之離群鄰居
  const near = samples.filter((m) => Math.abs(m - first) <= 120);
  if (near.length < 5) return first;
  return near[Math.floor(near.length / 2)];
}
function eraLabelFromDocs(p, idx) {
  if (p.era) return eraLabel(p);
  if (process.env.RENWU_ERA_DEBUG && p.n === process.env.RENWU_ERA_DEBUG) {
    const pairs = (eraNeighbors.get(idx) || []).slice(0, 40).map(([o, w]) => [persons[o].n, persons[o].era || '?', w]);
    console.log('ERA DEBUG', p.n, 'mid=', eraMidFromNeighbors(idx), JSON.stringify(pairs));
  }
  const mid = eraMidFromNeighbors(idx);
  if (mid != null) return eraLabel({ era: [mid, mid] });
  let best = null;
  let bestCount = 0;
  for (const [di, chMap] of personRefs[idx]) {
    let count = 0;
    for (const arr of chMap.values()) count += arr.length;
    if (count > bestCount) {
      bestCount = count;
      best = di;
    }
  }
  if (best == null) return '先秦兩漢';
  const w = WORKS.find((work) => work.id === metaDocs[best].id);
  if (!w?.era) return '先秦兩漢';
  return eraLabel({ era: w.era });
}

// 原地清空子項而保留 OUT 本身：Windows 下該目錄可能被外殼作為工作目錄佔用，rmdir 會 EPERM
fs.mkdirSync(OUT, { recursive: true });
for (const entry of fs.readdirSync(OUT)) fs.rmSync(path.join(OUT, entry), { recursive: true, force: true });
fs.mkdirSync(path.join(OUT, 'p'), { recursive: true });
fs.mkdirSync(path.join(OUT, 'd'), { recursive: true });
fs.mkdirSync(path.join(OUT, 't'), { recursive: true });

const labelByOld = new Map();
for (const oldIdx of kept) labelByOld.set(oldIdx, eraLabelFromDocs(persons[oldIdx], oldIdx));

const wikiByOld = new Map();
for (const oldIdx of kept) {
  const rec = WIKI_DATA[`${persons[oldIdx].n}|${labelByOld.get(oldIdx)}`];
  if (rec) wikiByOld.set(oldIdx, rec);
}
const q2old = new Map();
for (const [oldIdx, rec] of wikiByOld) if (rec.q) q2old.set(rec.q, oldIdx);

function relSlot(map, key, sub) {
  let m = map.get(key);
  if (!m) { m = new Map(); map.set(key, m); }
  let t = m.get(sub);
  if (!t) { t = new Map(); m.set(sub, t); }
  return t;
}
function extSlot(map, key, sub) {
  let m = map.get(key);
  if (!m) { m = new Map(); map.set(key, m); }
  let t = m.get(sub);
  if (!t) { t = []; m.set(sub, t); }
  return t;
}

const relMaps = new Map(); // oldIdx → Map(type → Map(targetOld → count))
for (const [key, count] of relCounts) {
  const [type, aStr, bStr] = key.split('|');
  const a = Number(aStr);
  const b = Number(bStr);
  if (!newId.has(a) || !newId.has(b)) continue;
  const tm = relSlot(relMaps, a, type);
  tm.set(b, (tm.get(b) || 0) + count);
}

const extRels = new Map(); // oldIdx → Map(type → [[name, wikiTitle, qid]])
for (const [oldIdx, rec] of wikiByOld) {
  if (!rec.rel) continue;
  for (const [type, qs] of Object.entries(rec.rel)) {
    for (const q of qs) {
      const tOld = q2old.get(q);
      if (tOld != null) {
        if (tOld === oldIdx) continue;
        const tm = relSlot(relMaps, oldIdx, type);
        if (!tm.has(tOld)) tm.set(tOld, 0);
      } else {
        const ent = ENT_LABELS[q];
        if (!ent || !ent.n) continue;
        extSlot(extRels, oldIdx, type).push([ent.n, ent.w || null, q]);
      }
    }
  }
}

const coByOld = new Map();
for (const [key, count] of pairCounts) {
  const [a, b] = key.split('|').map(Number);
  if (!newId.has(a) || !newId.has(b)) continue;
  let la = coByOld.get(a);
  if (!la) { la = []; coByOld.set(a, la); }
  la.push([newId.get(b), persons[b].n, count]);
  let lb = coByOld.get(b);
  if (!lb) { lb = []; coByOld.set(b, lb); }
  lb.push([newId.get(a), persons[a].n, count]);
}

function relSection(oldIdx, type) {
  const out = [];
  const tm = relMaps.get(oldIdx)?.get(type);
  if (tm) {
    for (const [tOld, count] of tm) {
      out.push([newId.get(tOld), persons[tOld].n, count, wikiByOld.get(tOld)?.w || null, null]);
    }
    out.sort((x, y) => y[2] - x[2] || x[1].localeCompare(y[1], 'zh'));
  }
  const seen = new Set(out.map((e) => e[1]));
  for (const [name, w, q] of extRels.get(oldIdx)?.get(type) || []) {
    if (seen.has(name)) continue;
    seen.add(name);
    out.push([null, name, 0, w, q]);
  }
  return out;
}

const REL_SECTIONS = ['f', 'm', 'sp', 'c', 'sib', 't', 'st', 'g', 'lord', 'sub'];

// ── 存疑：未能確定所指之稱謂，按名立目；逐段列原文與可能指向（僅供覆核，不入正文繫聯）──
fs.mkdirSync(path.join(OUT, 'u'), { recursive: true });
const uncRows = [];
for (const row of matchUncertain || []) {
  const cands = row.x.map((ix) => newId.get(ix)).filter((x) => x != null);
  uncRows.push([row.w, row.c, row.p, cands, row.k, row.a]);
}
const uncByAlias = new Map();
for (const row of uncRows) {
  let list = uncByAlias.get(row[5]);
  if (!list) { list = []; uncByAlias.set(row[5], list); }
  list.push(row);
}
const uncEntries = [...uncByAlias.entries()].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0], 'zh'));
for (const [, list] of uncEntries) {
  list.sort((x, y) => docIndex.get(x[0]) - docIndex.get(y[0]) || x[1] - y[1] || x[2] - y[2]);
}
const uncIndex = [];
const uncByNew = new Map(); // newId → rows（供人物條目「存疑」欄目）
uncEntries.forEach(([name, list], uid) => {
  uncIndex.push([uid, name, list.length]);
  fs.writeFileSync(path.join(OUT, 'u', `${uid}.json`), JSON.stringify({ n: name, r: list }));
  for (const row of list) {
    for (const cid of row[3]) {
      let arr = uncByNew.get(cid);
      if (!arr) { arr = []; uncByNew.set(cid, arr); }
      arr.push(row);
    }
  }
});
fs.writeFileSync(path.join(OUT, 'uncertain.json'), JSON.stringify({ v: 1, total: uncRows.length, u: uncIndex }));
console.log(`uncertain: ${uncRows.length} mentions, ${uncEntries.length} names`);

const searchRows = [];
let totalMentions = 0;
kept.forEach((oldIdx) => {
  const p = persons[oldIdx];
  const id = newId.get(oldIdx);
  const refs = personRefs[oldIdx];
  const label = labelByOld.get(oldIdx);
  const rec = wikiByOld.get(oldIdx);
  const aliasList = [...p.a].filter((al) => al !== p.n && ([...al].length >= 2));
  const refObj = {};
  let docsCount = 0;
  let passCount = 0;
  for (const [di, chMap] of refs) {
    const docMeta = metaDocs[di];
    const entry = {};
    for (const [ci, pis] of chMap) entry[ci] = pis.length;
    refObj[docMeta.id] = entry;
    docsCount++;
    for (const pis of chMap.values()) passCount += pis.length;
  }
  totalMentions += passCount;

  const occList = [...new Set((rec?.occ || []).map((q) => (OCC_LABELS[q] ? s2t(OCC_LABELS[q]) : '')).filter(Boolean))].slice(0, 6);
  const tags = [...new Set((rec?.occ || []).map((q) => occBucket(q, OCC_LABELS[q])))].filter((x) => x !== '其他');
  if (!tags.length && rec?.occ?.length) tags.push('其他');
  const b = rec?.b ?? null;
  const d = rec?.d ?? null;

  searchRows.push([
    id, p.n, aliasList.join('|'), label, docsCount, passCount, p.src,
    b, d, occList.join('|'), tags.join('|'), rec?.w || null, rec?.g || '',
  ]);

  const detail = { i: id, n: p.n, a: aliasList, e: label, s: p.src, dc: docsCount, pc: passCount, r: refObj };
  if (b != null) detail.b = b;
  if (d != null) detail.d = d;
  if (rec?.g) detail.g = rec.g;
  if (rec?.w) detail.w = rec.w;
  if (occList.length) detail.oc = occList;
  if (tags.length) detail.tg = tags;
  const rel = {};
  for (const type of REL_SECTIONS) {
    const list = relSection(oldIdx, type);
    if (list.length) rel[type] = list;
  }
  if (Object.keys(rel).length) detail.rel = rel;
  const co = (coByOld.get(oldIdx) || []).filter((e) => e[2] >= 2).sort((x, y) => y[2] - x[2]).slice(0, 24);
  if (co.length) detail.co = co;
  const q = uncByNew.get(id);
  if (q?.length) detail.q = q;
  fs.writeFileSync(path.join(OUT, 'p', `${id}.json`), JSON.stringify(detail));
});

searchRows.sort((a, b) => a[0] - b[0]);
fs.writeFileSync(path.join(OUT, 'persons.json'), JSON.stringify({ v: 1, total: searchRows.length, p: searchRows }));

// 文獻人物列表
for (const [di, m] of docPersonCounts) {
  const rows = [...m.entries()]
    .map(([oldIdx, count]) => [newId.get(oldIdx), persons[oldIdx].n, count])
    .sort((a, b) => b[2] - a[2]);
  fs.writeFileSync(path.join(OUT, 'd', `${metaDocs[di].id}.json`), JSON.stringify({ n: metaDocs[di].name, cat: metaDocs[di].cat, p: rows }));
}

// 章節分段文本
for (const d of docs) {
  const di = docIndex.get(d.work.id);
  const dir = path.join(OUT, 't', d.work.id);
  fs.mkdirSync(dir, { recursive: true });
  d.chapters.forEach((ch, ci) => {
    const payload = {
      t: ch.title,
      p: ch.passages.map((p) => [p.text, p.ps.map((idx) => newId.get(idx)).filter((x) => x != null)]),
    };
    fs.writeFileSync(path.join(dir, `${ci}.json`), JSON.stringify(payload));
  });
}

const stats = {
  persons: searchRows.length,
  curated: searchRows.filter((r) => r[6] === 'c').length,
  mined: searchRows.filter((r) => r[6] === 'n').length,
  wiki: searchRows.filter((r) => r[11]).length,
  dated: searchRows.filter((r) => r[7] != null || r[8] != null).length,
  passages: metaDocs.reduce((s, d) => s + d.passages, 0),
  mentions: totalMentions,
  docs: metaDocs.length,
  chars: metaDocs.reduce((s, d) => s + d.chars, 0),
  uncertain: uncRows.length,
  uncertainNames: uncEntries.length,
  builtAt: new Date().toISOString(),
};
fs.writeFileSync(
  path.join(OUT, 'meta.json'),
  JSON.stringify({
    stats,
    cats: CATEGORY_ORDER.filter((c) => metaDocs.some((d) => d.cat === c)),
    docs: metaDocs,
  }),
);
fs.writeFileSync(
  path.join(OUT, 'NOTICE.txt'),
  [
    '先秦兩漢歷史人物索引 · 資料來源',
    '',
    '原文：維基文庫（zh.wikisource.org）《論語》《孟子》《荀子》《史記》《漢書》《後漢書》等先秦兩漢文獻整理本，',
    '依 Creative Commons 姓名標示-相同方式分享 4.0（CC BY-SA 4.0）授權使用。',
    '部類編次參考 ctext.org「先秦兩漢」分類（儒家、經傳、道家、墨家、法家、名家、兵家、縱橫家、雜家、史書、詩歌、小說家）。',
    '人物匹配以策展辭典為主、姓氏文脈規則為輔；異體字（説/說、爲/為、衞/衛等）於匹配時歸一，顯示仍從原文。',
    '謚爵稱謂（昭公、文王等）按國名前綴、篇內國名頻次與《春秋》語境消歧，並依語料自動補齊辭典所未收的國君；「字」號依「某字某」語法歸屬本人，不歸同名者。',
    '人物生卒年、職業身份與親屬補充自 Wikidata（CC0 1.0，www.wikidata.org）；中文維基百科條目連結依 CC BY-SA 4.0。',
    '親屬、師承、君臣等深層關係合併 Wikidata 聲明與原文句式抽取（之子／之弟／之父／相／事／傅等），並附同段共現統計。',
    '蓋同名異人、傳寫異文，舛誤難免，讀者引用時請覆核原書。',
  ].join('\n'),
);

console.log('done.');
if (process.env.RENWU_REL_DEBUG) {
  fs.writeFileSync(path.join(CACHE, 'rel_sources.json'), JSON.stringify(REL_SOURCES, null, 1));
  console.log(`rel sources: ${REL_SOURCES.length} → ${path.join(CACHE, 'rel_sources.json')}`);
}
console.log(JSON.stringify(stats, null, 2));
// 抽樣報告
console.log('\ntop persons:');
searchRows.slice(0, 15).forEach((r) => console.log(`  ${r[1]} #${r[0]} docs=${r[4]} passages=${r[5]} [${r[6]}]`));
const multi = [...aliasMap.entries()].filter(([, s]) => s.size > 1);
console.log(`ambiguous aliases: ${multi.length}, e.g.:`, multi.slice(0, 8).map(([a, s]) => `${a}×${s.size}`).join(' '));
