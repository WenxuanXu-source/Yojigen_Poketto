import { Search, Sparkles } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import ToolShell from '../../components/ToolShell';
import { formatNum } from '../../lib/renwu';
import {
  loadDimingIndex,
  loadDimingMeta,
  type DimingMeta,
  type PlaceRow,
} from '../../lib/diming';

const ERAS = ['全部', '先秦', '前漢', '後漢', '兩漢'];
const TYPE_ORDER = [
  '都', '郡', '國', '縣', '道', '邑', '侯國', '關', '山', '地',
  '亭', '鄉', '聚', '臺', '觀', '陵', '澤', '陂', '倉', '苑',
];
const SORTS = [
  { v: 'count', label: '按引證數' },
  { v: 'name', label: '按名稱' },
  { v: 'type', label: '按類別' },
];
const PAGE = 120;

function eraMatches(rowEra: string, pick: string): boolean {
  if (pick === '全部') return true;
  if (pick === '兩漢') return rowEra === '兩漢';
  if (pick === '前漢') return rowEra === '前漢' || rowEra === '兩漢';
  if (pick === '後漢') return rowEra === '後漢' || rowEra === '兩漢';
  return rowEra === pick;
}

export default function DimingIndex() {
  const [meta, setMeta] = useState<DimingMeta | null>(null);
  const [rows, setRows] = useState<PlaceRow[] | null>(null);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [era, setEra] = useState('全部');
  const [type, setType] = useState('');
  const [zhou, setZhou] = useState('');
  const [sort, setSort] = useState('count');
  const [limit, setLimit] = useState(PAGE);

  useEffect(() => {
    let live = true;
    Promise.all([loadDimingMeta(), loadDimingIndex()])
      .then(([metaData, placeRows]) => {
        if (!live) return;
        setMeta(metaData);
        setRows(placeRows);
      })
      .catch((err) => {
        if (live) setError(String(err));
      });
    return () => {
      live = false;
    };
  }, []);

  const typeOptions = useMemo(() => {
    if (!rows) return [];
    const counts = new Map<string, number>();
    for (const row of rows) {
      for (const t of row[2].split('|')) {
        if (!t) continue;
        counts.set(t, (counts.get(t) || 0) + 1);
      }
    }
    return [...counts.entries()].sort(
      (a, b) =>
        (TYPE_ORDER.indexOf(a[0]) < 0 ? 99 : TYPE_ORDER.indexOf(a[0])) -
          (TYPE_ORDER.indexOf(b[0]) < 0 ? 99 : TYPE_ORDER.indexOf(b[0])) ||
        b[1] - a[1],
    );
  }, [rows]);

  const filtered = useMemo(() => {
    if (!rows) return [];
    const q = query.trim();
    return rows.filter((row) => {
      if (!eraMatches(row[6], era)) return false;
      if (type && !row[2].split('|').includes(type)) return false;
      if (zhou && row[5] !== zhou) return false;
      if (!q) return true;
      const hay = `${row[1]}|${row[7]}|${row[3]}|${row[4]}|${row[5]}|${row[2]}`;
      return hay.includes(q);
    });
  }, [rows, query, era, type, zhou]);

  const sorted = useMemo(() => {
    const list = [...filtered];
    if (sort === 'name') list.sort((a, b) => a[1].localeCompare(b[1], 'zh'));
    else if (sort === 'type') {
      list.sort(
        (a, b) =>
          (TYPE_ORDER.indexOf(a[2].split('|')[0]) < 0 ? 99 : TYPE_ORDER.indexOf(a[2].split('|')[0])) -
            (TYPE_ORDER.indexOf(b[2].split('|')[0]) < 0 ? 99 : TYPE_ORDER.indexOf(b[2].split('|')[0])) ||
          b[8] - a[8],
      );
    } else list.sort((a, b) => b[8] - a[8] || a[1].localeCompare(b[1], 'zh'));
    return list;
  }, [filtered, sort]);

  const visible = sorted.slice(0, limit);
  const resetFilters = () => {
    setQuery('');
    setEra('全部');
    setType('');
    setZhou('');
    setSort('count');
    setLimit(PAGE);
  };
  const hasFilters = query || era !== '全部' || type || zhou;

  return (
    <ToolShell id="diming" wide>
      {error ? (
        <p className="empty-state">資料載入失敗：{error}</p>
      ) : !meta || !rows ? (
        <div className="page-loading"><span /> 正在展卷……</div>
      ) : (
        <>
          <div className="stats-grid">
            <div className="stat-card stat-card--primary"><small>收錄地名</small><strong>{formatNum(meta.stats.places)}</strong><span>同名異地分立條目</span></div>
            <div className="stat-card"><small>郡國</small><strong>{meta.stats.jun}</strong><span>前漢 {meta.stats.han.jun} · 後漢 {meta.stats.houhan.jun}</span></div>
            <div className="stat-card"><small>縣邑</small><strong>{formatNum(meta.stats.counties)}</strong><span>縣 · 道 · 邑 · 侯國</span></div>
            <div className="stat-card"><small>原文引證</small><strong>{formatNum(meta.stats.quotes)}</strong><span>另注疏 {formatNum(meta.stats.mined)} 條</span></div>
          </div>

          <div className="renwu-toolbar">
            <label className="directory-search">
              <Search size={18} />
              <input
                type="search"
                value={query}
                onChange={(event) => { setQuery(event.target.value); setLimit(PAGE); }}
                placeholder="搜尋地名、別名、屬郡或州，如：咸陽、琅邪、南郡、荊州……"
                aria-label="搜尋地名"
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
              <span>類別</span>
              <select value={type} onChange={(event) => { setType(event.target.value); setLimit(PAGE); }}>
                <option value="">全部類別</option>
                {typeOptions.map(([name, count]) => (
                  <option key={name} value={name}>{name}（{count}）</option>
                ))}
              </select>
            </label>
            <label className="renwu-filter">
              <span>州</span>
              <select value={zhou} onChange={(event) => { setZhou(event.target.value); setLimit(PAGE); }}>
                <option value="">全部州</option>
                {meta.zhou.map((item) => <option key={item} value={item}>{item}</option>)}
              </select>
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
              共 {sorted.length} 地
              {type && <> · {type}</>}
              {zhou && <> · 限{zhou}</>}
            </span>
            <span>{SORTS.find((item) => item.v === sort)?.label}</span>
          </div>

          <div className="renwu-grid">
            {visible.map((row) => {
              const [id, name, types, hanJun, houJun, rowZhou, eraLabel, aliases, count] = row;
              const typeList = types.split('|').filter(Boolean);
              return (
                <Link className="renwu-card" to={`/tools/diming/g/${id}`} key={id}>
                  <div className="renwu-card__top">
                    <span>{eraLabel}{rowZhou && ` · ${rowZhou}`}</span>
                    <span className="renwu-src">{count} 引</span>
                  </div>
                  <strong>{name}</strong>
                  {aliases && <small className="renwu-card__aliases">{aliases.split('|').join(' · ')}</small>}
                  <div className="diming-types">
                    {typeList.map((t) => <em className="renwu-tag" key={t}>{t}</em>)}
                  </div>
                  <div className="renwu-card__meta">
                    <span>{hanJun && `前漢屬${hanJun}`}{hanJun && houJun && ' · '}{houJun && `後漢屬${houJun}`}</span>
                  </div>
                </Link>
              );
            })}
          </div>

          {!sorted.length && <div className="directory-empty"><Sparkles size={24} /><h3>卷中暫無此地</h3><p>換個關鍵字，或放寬類別、州與時代條件。</p><button className="button button--quiet" type="button" onClick={resetFilters}>重設搜尋</button></div>}

          {sorted.length > visible.length && (
            <div className="renwu-more">
              <button className="button" type="button" onClick={() => setLimit((value) => value + PAGE)}>
                再看 {Math.min(PAGE, sorted.length - visible.length)} 地（餘 {sorted.length - visible.length}）
              </button>
            </div>
          )}

          <details className="renwu-notice">
            <summary>來源與編例說明</summary>
            <p>條目骨架取《漢書·地理志》與《續漢書·郡國志》所載郡國縣邑，注文錄顏師古注、劉昭注；先秦要邑、關隘山川另據經傳正文與史漢所見人工校定。同地異名（莽改、更名、別名）併入一條：王莽改名見「莽曰」，歷次更名見「曾改」，兩漢志所記舊屬、故城、鄉亭聚落俱繫於沿革之下。</p>
            <p>原文引證自先秦兩漢典籍逐章檢索，依文句語境判定，凡同名異地者則依屬郡時代分注。注疏材料（《水經注》《史記會注考證》等）以「注疏」欄另列。異體字僅於檢索時歸一，顯示仍從原文。引用前請覆核原書。</p>
          </details>
        </>
      )}
    </ToolShell>
  );
}
