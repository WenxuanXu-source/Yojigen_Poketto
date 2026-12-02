import { Search, Sparkles } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import ToolShell from '../../components/ToolShell';
import {
  formatLife,
  formatNum,
  loadRenwuDoc,
  loadRenwuMeta,
  loadRenwuPerson,
  loadRenwuPersons,
  loadRenwuUncertainIndex,
  type PersonRow,
  type RenwuMeta,
  type UncertainIndex,
} from '../../lib/renwu';

const ERAS = ['全部', '上古', '春秋', '戰國', '秦', '西漢', '東漢', '先秦兩漢'];
const IDENTITIES = ['全部身份', '君主', '政治家', '軍事', '思想學術', '文學', '宗教', '其他'];
const SORTS = [
  { v: 'default', label: '按見載段數' },
  { v: 'name', label: '按姓名' },
  { v: 'birth', label: '按生年' },
  { v: 'death', label: '按卒年' },
  { v: 'era', label: '按時代' },
];
const PAGE = 96;

export default function RenwuIndex() {
  const [meta, setMeta] = useState<RenwuMeta | null>(null);
  const [persons, setPersons] = useState<PersonRow[] | null>(null);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [era, setEra] = useState('全部');
  const [identity, setIdentity] = useState('全部身份');
  const [book, setBook] = useState('');
  const [bookIds, setBookIds] = useState<Set<number> | null>(null);
  const [relName, setRelName] = useState('');
  const [relIds, setRelIds] = useState<Set<number> | null>(null);
  const [relTarget, setRelTarget] = useState<PersonRow | null>(null);
  const [relBusy, setRelBusy] = useState(false);
  const [sort, setSort] = useState('default');
  const [limit, setLimit] = useState(PAGE);
  const [uncertain, setUncertain] = useState<UncertainIndex | null>(null);
  const [uncLimit, setUncLimit] = useState(120);

  useEffect(() => {
    let live = true;
    Promise.all([loadRenwuMeta(), loadRenwuPersons()])
      .then(([metaData, rows]) => {
        if (!live) return;
        setMeta(metaData);
        setPersons(rows);
      })
      .catch((err) => {
        if (live) setError(String(err));
      });
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    let live = true;
    loadRenwuUncertainIndex()
      .then((payload) => {
        if (live) setUncertain(payload);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    if (!book) {
      setBookIds(null);
      return;
    }
    let live = true;
    loadRenwuDoc(book)
      .then((doc) => {
        if (live) setBookIds(new Set(doc.p.map(([id]) => id)));
      })
      .catch(() => {
        if (live) setBookIds(new Set());
      });
    return () => {
      live = false;
    };
  }, [book]);

  useEffect(() => {
    const name = relName.trim();
    if (!name || !persons) {
      setRelIds(null);
      setRelTarget(null);
      setRelBusy(false);
      return;
    }
    const target =
      persons.find((row) => row[1] === name) ||
      persons.find((row) => row[2].split('|').includes(name)) ||
      persons.find((row) => row[1].includes(name));
    if (!target) {
      setRelIds(null);
      setRelTarget(null);
      setRelBusy(false);
      return;
    }
    let live = true;
    setRelBusy(true);
    loadRenwuPerson(target[0])
      .then((detail) => {
        if (!live) return;
        const ids = new Set<number>();
        for (const list of Object.values(detail.rel || {})) {
          for (const entry of list) if (entry[0] != null) ids.add(entry[0]);
        }
        for (const entry of detail.co || []) ids.add(entry[0]);
        setRelIds(ids);
        setRelTarget(target);
        setRelBusy(false);
      })
      .catch(() => {
        if (!live) return;
        setRelIds(null);
        setRelTarget(null);
        setRelBusy(false);
      });
    return () => {
      live = false;
    };
  }, [relName, persons]);

  const filtered = useMemo(() => {
    if (!persons) return [];
    const q = query.trim();
    return persons.filter((row) => {
      if (era !== '全部' && row[3] !== era) return false;
      if (identity !== '全部身份' && !row[10].split('|').includes(identity)) return false;
      if (bookIds && !bookIds.has(row[0])) return false;
      if (relIds && !relIds.has(row[0])) return false;
      if (!q) return true;
      const life = formatLife(row[7], row[8]);
      const hay = `${row[1]}|${row[2]}|${row[3]}|${row[9]}|${row[10]}|${row[12]}|${life}`;
      return hay.includes(q);
    });
  }, [persons, query, era, identity, bookIds, relIds]);

  const sorted = useMemo(() => {
    const list = [...filtered];
    if (sort === 'name') list.sort((a, b) => a[1].localeCompare(b[1], 'zh'));
    else if (sort === 'birth') list.sort((a, b) => (a[7] ?? 99999) - (b[7] ?? 99999) || b[5] - a[5]);
    else if (sort === 'death') list.sort((a, b) => (a[8] ?? 99999) - (b[8] ?? 99999) || b[5] - a[5]);
    else if (sort === 'era') list.sort((a, b) => ERAS.indexOf(a[3]) - ERAS.indexOf(b[3]) || b[5] - a[5]);
    return list;
  }, [filtered, sort]);

  const visible = sorted.slice(0, limit);

  const docsByCat = useMemo(() => {
    if (!meta) return [];
    return meta.cats
      .map((cat) => ({ cat, docs: meta.docs.filter((doc) => doc.cat === cat) }))
      .filter((group) => group.docs.length);
  }, [meta]);

  const resetFilters = () => {
    setQuery('');
    setEra('全部');
    setIdentity('全部身份');
    setBook('');
    setRelName('');
    setLimit(PAGE);
  };

  const bookName = meta?.docs.find((doc) => doc.id === book)?.name;
  const hasFilters = query || era !== '全部' || identity !== '全部身份' || book || relName;

  return (
    <ToolShell id="renwu" wide>
      {error ? (
        <p className="empty-state">資料載入失敗：{error}</p>
      ) : !meta || !persons ? (
        <div className="page-loading"><span /> 正在展卷……</div>
      ) : (
        <>
          <div className="stats-grid">
            <div className="stat-card stat-card--primary"><small>收錄人物</small><strong>{formatNum(meta.stats.persons)}</strong><span>同名異人分立條目</span></div>
            <div className="stat-card"><small>文獻</small><strong>{meta.stats.docs}</strong><span>經傳 · 諸子 · 史書</span></div>
            <div className="stat-card"><small>選段</small><strong>{formatNum(meta.stats.passages)}</strong><span>一事一段，共 {formatNum(meta.stats.mentions)} 人次</span></div>
            <div className="stat-card"><small>生卒可考</small><strong>{formatNum(meta.stats.dated ?? 0)}</strong><span>另有維基連結 {(meta.stats.wiki ?? 0)} 條</span></div>
          </div>

          <div className="renwu-toolbar">
            <label className="directory-search">
              <Search size={18} />
              <input
                type="search"
                value={query}
                onChange={(event) => { setQuery(event.target.value); setLimit(PAGE); }}
                placeholder="搜尋人名、字號、身份、時代或簡介，如：孔子、武鄉侯、思想家……"
                aria-label="搜尋人物"
              />
              {query && <button type="button" onClick={() => { setQuery(''); setLimit(PAGE); }}>清除</button>}
            </label>
            <div className="category-tabs" role="group" aria-label="時代篩選">
              {ERAS.map((item) => (
                <button
                  key={item}
                  type="button"
                  className={era === item ? 'is-active' : ''}
                  aria-pressed={era === item}
                  onClick={() => { setEra(item); setLimit(PAGE); }}
                >
                  {item}
                </button>
              ))}
            </div>
          </div>

          <div className="renwu-filters">
            <label className="renwu-filter">
              <span>文獻</span>
              <select value={book} onChange={(event) => { setBook(event.target.value); setLimit(PAGE); }}>
                <option value="">全部文獻</option>
                {meta.docs.map((doc) => <option key={doc.id} value={doc.id}>{doc.name}</option>)}
              </select>
            </label>
            <label className="renwu-filter">
              <span>身份</span>
              <select value={identity} onChange={(event) => { setIdentity(event.target.value); setLimit(PAGE); }}>
                {IDENTITIES.map((item) => <option key={item} value={item}>{item}</option>)}
              </select>
            </label>
            <label className="renwu-filter renwu-filter--rel">
              <span>關係</span>
              <input
                list="renwu-rel-names"
                value={relName}
                onChange={(event) => { setRelName(event.target.value); setLimit(PAGE); }}
                placeholder={relBusy ? '檢索關係中……' : '與某人有關的人物，如：孔子'}
                aria-label="按人物關係篩選"
              />
              <datalist id="renwu-rel-names">
                {persons.map((row) => <option key={row[0]} value={row[1]} />)}
              </datalist>
            </label>
            <label className="renwu-filter">
              <span>排序</span>
              <select value={sort} onChange={(event) => setSort(event.target.value)}>
                {SORTS.map((item) => <option key={item.v} value={item.v}>{item.label}</option>)}
              </select>
            </label>
            {hasFilters && <button className="button button--quiet" type="button" onClick={resetFilters}>重設篩選</button>}
          </div>

          <div className="renwu-result-line">
            <span>
              共 {sorted.length} 人
              {relTarget && <> · 與「<Link to={`/tools/renwu/p/${relTarget[0]}`}>{relTarget[1]}</Link>」相關</>}
              {relName.trim() && !relTarget && !relBusy && <> · 查無「{relName.trim()}」</>}
              {bookName && <> · 限《{bookName}》</>}
              {identity !== '全部身份' && <> · {identity}</>}
            </span>
            <span>{SORTS.find((item) => item.v === sort)?.label ?? '按見載段數'}</span>
          </div>

          <div className="renwu-grid">
            {visible.map((row) => {
              const [id, name, aliases, eraLabel, dc, pc, src, birth, death, , tags, , gloss] = row;
              const life = formatLife(birth, death);
              const tag = tags.split('|')[0];
              return (
                <Link className="renwu-card" to={`/tools/renwu/p/${id}`} key={id}>
                  <div className="renwu-card__top">
                    <span>{eraLabel}{life && ` · ${life}`}</span>
                    <span className={src === 'c' ? 'renwu-src' : 'renwu-src renwu-src--mined'}>{src === 'c' ? '辭典' : '文脈'}</span>
                  </div>
                  <strong>{name}</strong>
                  {aliases && <small className="renwu-card__aliases">{aliases.split('|').join(' · ')}</small>}
                  {gloss && <small className="renwu-card__gloss">{gloss}</small>}
                  <div className="renwu-card__meta">
                    <span>{tag && <em className="renwu-tag">{tag}</em>}見於 {dc} 種文獻</span>
                    <span>{pc} 段</span>
                  </div>
                </Link>
              );
            })}
          </div>

          {!sorted.length && <div className="directory-empty"><Sparkles size={24} /><h3>卷中暫無此人</h3><p>換個關鍵字，或放寬時代與篩選條件。</p><button className="button button--quiet" type="button" onClick={resetFilters}>重設搜尋</button></div>}

          {sorted.length > visible.length && (
            <div className="renwu-more">
              <button className="button" type="button" onClick={() => setLimit((value) => value + PAGE)}>
                再看 {Math.min(PAGE, sorted.length - visible.length)} 人（餘 {sorted.length - visible.length}）
              </button>
            </div>
          )}

          {uncertain && uncertain.u.length > 0 && (
            <section className="renwu-uncertain">
              <div className="renwu-cat-head">
                <h3>存疑</h3>
                <span>{uncertain.total} 段 · {uncertain.u.length} 個未定稱謂</span>
              </div>
              <p className="renwu-uncertain-note">
                下列稱謂見於原文而未能確定所指：承嗣者別有其人、字號無主、屬稱之子，或同名候選並存。
                各條以可疑名字立目，逐段列出原文與辭典中同名的人物，供讀者覆核；正文繫聯從闕，寧闕毋濫。
              </p>
              <div className="renwu-uncertain-chips">
                {uncertain.u.slice(0, uncLimit).map(([uid, name, count]) => (
                  <Link className="renwu-uncertain-chip" to={`/tools/renwu/u/${uid}`} key={uid}>
                    {name}<em>{count}</em>
                  </Link>
                ))}
                {uncertain.u.length > uncLimit && (
                  <button className="button button--quiet" type="button" onClick={() => setUncLimit((value) => value + 120)}>
                    更多（餘 {uncertain.u.length - uncLimit}）
                  </button>
                )}
              </div>
            </section>
          )}

          <section className="renwu-docs">
            <div className="section-heading"><div><span className="section-number">文獻</span><h2>按部類瀏覽</h2></div><p>Categories follow the ctext “先秦兩漢” scheme.</p></div>
            {docsByCat.map((group) => (
              <div className="renwu-doc-group" key={group.cat}>
                <h3>{group.cat}<span>{group.docs.length} 種</span></h3>
                <div className="renwu-doc-grid">
                  {group.docs.map((doc) => (
                    <Link className="renwu-doc" to={`/tools/renwu/d/${doc.id}`} key={doc.id}>
                      <strong>{doc.name}</strong>
                      <small>{doc.chapters.length} 章 · {formatNum(doc.passages)} 段 · {doc.persons} 人</small>
                    </Link>
                  ))}
                </div>
              </div>
            ))}
          </section>

          <details className="renwu-notice">
            <summary>來源與校勘說明</summary>
            <p>原文錄自維基文庫（zh.wikisource.org）所存先秦兩漢文獻整理本，依 CC BY-SA 4.0 授權使用；部類編次參考 ctext.org「先秦兩漢」分類。分段以「一事一段」為則，過長段落於句讀處按事件、時間標記切分，文字一仍其舊，異體字（説／說、爲／為、衞／衛等）僅於人物匹配時歸一，顯示仍從原文。</p>
            <p>人名匹配以策展辭典（字、號、謚號、國別＋謚號等形式）為主，姓氏文脈規則為輔；同名異人依時代重疊、國別上下文與篇章共現區分，未能確定者寧闕毋濫。經傳注釋中的人物暫未全錄，引用時請覆核原書。</p>
            <p>生卒年、職業身份與親屬關係補充自 Wikidata（CC0 1.0）；中文維基百科連結依 CC BY-SA 4.0。文脈關係（父子、兄弟、君臣、師承等）另由原文句式抽取，詳見各人物條目。</p>
          </details>
        </>
      )}
    </ToolShell>
  );
}
