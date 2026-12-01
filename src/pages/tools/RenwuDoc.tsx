import { Search, Sparkles } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import ToolShell from '../../components/ToolShell';
import { loadRenwuDoc, type RenwuDocPersons } from '../../lib/renwu';

const PAGE = 120;

export default function RenwuDoc() {
  const { docId } = useParams();
  const [data, setData] = useState<RenwuDocPersons | null>(null);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(PAGE);

  useEffect(() => {
    if (!docId) return;
    let live = true;
    setData(null);
    setError('');
    loadRenwuDoc(docId)
      .then((payload) => {
        if (live) setData(payload);
      })
      .catch((err) => {
        if (live) setError(String(err));
      });
    return () => {
      live = false;
    };
  }, [docId]);

  useEffect(() => {
    if (data) document.title = `${data.n} · 先秦兩漢歷史人物索引`;
  }, [data]);

  const filtered = useMemo(() => {
    if (!data) return [];
    const q = query.trim();
    if (!q) return data.p;
    return data.p.filter(([, name]) => name.includes(q));
  }, [data, query]);

  const visible = filtered.slice(0, limit);

  return (
    <ToolShell id="renwu" wide>
      {error ? (
        <p className="empty-state">文獻資料載入失敗：{error}</p>
      ) : !data ? (
        <div className="page-loading"><span /> 正在展卷……</div>
      ) : (
        <>
          <Link className="renwu-back" to="/tools/renwu">← 返回人物索引</Link>
          <header className="renwu-person-head">
            <div className="renwu-person-head__main">
              <div className="renwu-person-era">{data.cat} · 文獻人物表</div>
              <h2>{data.n}</h2>
              <div className="renwu-alias-list">
                <span className="renwu-alias">共 {data.p.length} 人見載</span>
                <span className="renwu-alias">按見載段數排序</span>
              </div>
            </div>
          </header>

          <div className="renwu-toolbar renwu-toolbar--single">
            <label className="directory-search">
              <Search size={18} />
              <input
                type="search"
                value={query}
                onChange={(event) => { setQuery(event.target.value); setLimit(PAGE); }}
                placeholder="在本文獻中搜尋人物……"
                aria-label="搜尋本獻人物"
              />
              {query && <button type="button" onClick={() => { setQuery(''); setLimit(PAGE); }}>清除</button>}
            </label>
          </div>

          <div className="renwu-result-line"><span>共 {filtered.length} 人</span><span>原文字數與分段見各人物條目</span></div>

          <div className="renwu-grid">
            {visible.map(([id, name, count]) => (
              <Link className="renwu-card" to={`/tools/renwu/p/${id}`} key={id}>
                <div className="renwu-card__top"><span>#{id}</span><span>{count} 段</span></div>
                <strong>{name}</strong>
                <div className="renwu-card__meta"><span>見於《{data.n}》</span><span>查看原文 →</span></div>
              </Link>
            ))}
          </div>

          {!filtered.length && <div className="directory-empty"><Sparkles size={24} /><h3>本卷無此人</h3><p>換個關鍵字試試。</p></div>}

          {filtered.length > visible.length && (
            <div className="renwu-more">
              <button className="button" type="button" onClick={() => setLimit((value) => value + PAGE)}>
                再看 {Math.min(PAGE, filtered.length - visible.length)} 人（餘 {filtered.length - visible.length}）
              </button>
            </div>
          )}
        </>
      )}
    </ToolShell>
  );
}
