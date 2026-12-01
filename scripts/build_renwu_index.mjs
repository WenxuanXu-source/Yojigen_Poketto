// 先秦兩漢歷史人物索引 — 資料建置管線
// 讀取維基文庫快取 → 清理 → 事件級分段 → 人名匹配／消歧 → 輸出分片 JSON
// 用法：ELECTRON_RUN_AS_NODE=1 Qoder.exe scripts/build_renwu_index.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WORKS, CATEGORY_ORDER } from './renwu_works.mjs';
import { CURATED, SURNAMES, COMPOUND_SURNAMES, SINGLE_OK, STATES, FUNCTION_TAIL } from './renwu_dict.mjs';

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
  return out;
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

function matchDoc(docs, persons, aliasMap) {
  const trie = buildTrie(aliasMap);
  const chapterCounts = new Map(); // per chapter: personIdx → count (pass1+current)
  const mentionTotals = new Map();

  for (const doc of docs) {
    const docEra = doc.work.era;
    for (const ch of doc.chapters) {
      const chCounts = new Map();
      ch.passages = ch.passages.map((text) => {
        const t = norm(text);
        const ps = [];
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
          if (found) {
            const cand = found.ids;
            let chosen = null;
            if (cand.length === 1) {
              chosen = cand[0];
            } else {
              let best = -Infinity;
              let bestIdx = null;
              let tie = false;
              for (const idx of cand) {
                const p = persons[idx];
                let score = 0;
                const ov = eraOverlap(p.era, docEra);
                if (ov === true) score += 3;
                if (p.post && found.alias === p.post) {
                  const back = t.slice(Math.max(0, i - 8), i);
                  for (let k = back.length - 1; k >= 0; k--) {
                    if (STATES.includes(back[k])) {
                      if (p.state === back[k]) score += 4;
                      break;
                    }
                    if ('，。；：地之於'.includes(back[k])) break;
                  }
                }
                if (p.ctx) {
                  for (const kw of p.ctx) {
                    if (t.includes(kw)) {
                      score += 4;
                      break;
                    }
                  }
                }
                score += Math.min(3, (chCounts.get(idx) || 0) * 0.5);
                score += Math.min(2, Math.log1p(p.mentions + (p.src === 'c' ? 5 : 0)) * 0.2);
                if (score > best) {
                  best = score;
                  bestIdx = idx;
                  tie = false;
                } else if (score === best) tie = true;
              }
              chosen = tie && best <= 0 ? null : bestIdx;
            }
            if (chosen != null) {
              ps.push(chosen);
              chCounts.set(chosen, (chCounts.get(chosen) || 0) + 1);
            }
            i = found.end;
            continue;
          }
          i++;
        }
        const uniq = [...new Set(ps)];
        for (const idx of uniq) {
          persons[idx].mentions += 1;
          mentionTotals.set(idx, (mentionTotals.get(idx) || 0) + 1);
        }
        return { text, ps: uniq };
      });
    }
  }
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

console.log('mining contextual name candidates…');
const mined = mineCandidates(docs, aliasMap);
console.log(`mined candidates: ${mined.length}`);
fs.writeFileSync(path.join(CACHE, 'mined.json'), JSON.stringify(mined.slice(0, 3000), null, 0));

let added = 0;
for (const c of mined) {
  const idx = persons.length;
  persons.push({ n: c.n, a: new Set(), era: null, post: null, state: null, src: 'n', mentions: 0, refs: [] });
  aliasMap.set(c.n, new Set([idx]));
  added++;
}
console.log(`persons after mining: ${persons.length} (+${added})`);

console.log('matching…');
matchDoc(docs, persons, aliasMap);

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
function eraLabelFromDocs(p, idx) {
  if (p.era) return eraLabel(p);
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

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(path.join(OUT, 'p'), { recursive: true });
fs.mkdirSync(path.join(OUT, 'd'), { recursive: true });
fs.mkdirSync(path.join(OUT, 't'), { recursive: true });

const searchRows = [];
let totalMentions = 0;
kept.forEach((oldIdx) => {
  const p = persons[oldIdx];
  const id = newId.get(oldIdx);
  const refs = personRefs[oldIdx];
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
  searchRows.push([id, p.n, aliasList.join('|'), eraLabelFromDocs(p, oldIdx), docsCount, passCount, p.src]);
  const detail = { i: id, n: p.n, a: aliasList, e: eraLabelFromDocs(p, oldIdx), s: p.src, dc: docsCount, pc: passCount, r: refObj };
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
  passages: metaDocs.reduce((s, d) => s + d.passages, 0),
  mentions: totalMentions,
  docs: metaDocs.length,
  chars: metaDocs.reduce((s, d) => s + d.chars, 0),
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
    '蓋同名異人、傳寫異文，舛誤難免，讀者引用時請覆核原書。',
  ].join('\n'),
);

console.log('done.');
console.log(JSON.stringify(stats, null, 2));
// 抽樣報告
console.log('\ntop persons:');
searchRows.slice(0, 15).forEach((r) => console.log(`  ${r[1]} #${r[0]} docs=${r[4]} passages=${r[5]} [${r[6]}]`));
const multi = [...aliasMap.entries()].filter(([, s]) => s.size > 1);
console.log(`ambiguous aliases: ${multi.length}, e.g.:`, multi.slice(0, 8).map(([a, s]) => `${a}×${s.size}`).join(' '));
