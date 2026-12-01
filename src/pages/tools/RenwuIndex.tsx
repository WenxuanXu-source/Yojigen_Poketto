import { Search, Sparkles } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import ToolShell from '../../components/ToolShell';
import {
  formatNum,
  loadRenwuMeta,
  loadRenwuPersons,
  type PersonRow,
  type RenwuMeta,
} from '../../lib/renwu';

const ERAS = ['全部', '上古', '春秋', '戰國', '秦', '西漢', '東漢', '先秦兩漢'];
const PAGE = 96;

export default function RenwuIndex() {
  const [meta, setMeta] = useState<RenwuMeta | null>(null);
  const [persons, setPersons] = useState<PersonRow[] | null>(null);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [era, setEra] = useState('全部');
  const [limit, setLimit] = useState(PAGE);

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

  const filtered = useMemo(() => {
    if (!persons) return [];
    const q = query.trim();
    return persons.filter((row) => {
      if (era !== '全部' && row[3] !== era) return false;
      if (!q) return true;
      return row[1].includes(q) || row[2].includes(q);
    });
  }, [persons, query, era]);

  const visible = filtered.slice(0, limit);

  const docsByCat = useMemo(() => {
    if (!meta) return [];
    return meta.cats
      .map((cat) => ({ cat, docs: meta.docs.filter((doc) => doc.cat === cat) }))
      .filter((group) => group.docs.length);
  }, [meta]);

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
            <div className="stat-card"><small>總字數</small><strong style={{ fontSize: '1.7rem', lineHeight: '1.9' }}>{formatNum(meta.stats.chars)}</strong><span>異體字匹配歸一</span></div>
          </div>

          <div className="renwu-toolbar">
            <label className="directory-search">
              <Search size={18} />
              <input
                type="search"
                value={query}
                onChange={(event) => { setQuery(event.target.value); setLimit(PAGE); }}
                placeholder="輸入人名、字號或謚號，如：孔子、子路、武鄉侯……"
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

          <div className="renwu-result-line"><span>共 {filtered.length} 人</span><span>按見載段數排序</span></div>

          <div className="renwu-grid">
            {visible.map((row) => {
              const [id, name, aliases, eraLabel, dc, pc, src] = row;
              return (
                <Link className="renwu-card" to={`/tools/renwu/p/${id}`} key={id}>
                  <div className="renwu-card__top">
                    <span>{eraLabel}</span>
                    <span className={src === 'c' ? 'renwu-src' : 'renwu-src renwu-src--mined'}>{src === 'c' ? '辭典' : '文脈'}</span>
                  </div>
                  <strong>{name}</strong>
                  {aliases && <small className="renwu-card__aliases">{aliases.split('|').join(' · ')}</small>}
                  <div className="renwu-card__meta"><span>見於 {dc} 種文獻</span><span>{pc} 段</span></div>
                </Link>
              );
            })}
          </div>

          {!filtered.length && <div className="directory-empty"><Sparkles size={24} /><h3>卷中暫無此人</h3><p>換個關鍵字，或放寬時代範圍。</p><button className="button button--quiet" type="button" onClick={() => { setQuery(''); setEra('全部'); }}>重設搜尋</button></div>}

          {filtered.length > visible.length && (
            <div className="renwu-more">
              <button className="button" type="button" onClick={() => setLimit((value) => value + PAGE)}>
                再看 {Math.min(PAGE, filtered.length - visible.length)} 人（餘 {filtered.length - visible.length}）
              </button>
            </div>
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
          </details>
        </>
      )}
    </ToolShell>
  );
}
