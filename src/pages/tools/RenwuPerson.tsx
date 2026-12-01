import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import ToolShell from '../../components/ToolShell';
import {
  formatNum,
  loadRenwuChapter,
  loadRenwuMeta,
  loadRenwuPerson,
  loadRenwuPersons,
  type PersonDetail,
  type PersonRow,
  type RenwuChapter,
  type RenwuDocMeta,
  type RenwuMeta,
} from '../../lib/renwu';

function PassageText({
  text,
  present,
  selfId,
  byId,
}: {
  text: string;
  present: number[];
  selfId: number;
  byId: Map<number, PersonRow>;
}) {
  const nodes = useMemo(() => {
    const terms: Array<{ term: string; id: number }> = [];
    for (const id of present) {
      const row = byId.get(id);
      if (!row) continue;
      terms.push({ term: row[1], id });
      if (row[2]) {
        for (const alias of row[2].split('|')) if (alias) terms.push({ term: alias, id });
      }
    }
    if (!terms.length) return text;
    terms.sort(
      (a, b) =>
        b.term.length - a.term.length ||
        (a.id === selfId ? -1 : 0) - (b.id === selfId ? -1 : 0),
    );
    const out: ReactNode[] = [];
    let buffer = '';
    let i = 0;
    let key = 0;
    while (i < text.length) {
      const hit = terms.find((item) => text.startsWith(item.term, i));
      if (hit) {
        if (buffer) {
          out.push(buffer);
          buffer = '';
        }
        out.push(
          hit.id === selfId ? (
            <mark className="renwu-self" key={key++}>{hit.term}</mark>
          ) : (
            <Link className="renwu-person-link" to={`/tools/renwu/p/${hit.id}`} key={key++}>{hit.term}</Link>
          ),
        );
        i += hit.term.length;
      } else {
        buffer += text[i];
        i += 1;
      }
    }
    if (buffer) out.push(buffer);
    return out;
  }, [text, present, selfId, byId]);
  return <>{nodes}</>;
}

function DocBlock({
  doc,
  chapters,
  pid,
  byId,
  defaultOpen,
}: {
  doc: RenwuDocMeta;
  chapters: Record<string, number>;
  pid: number;
  byId: Map<number, PersonRow>;
  defaultOpen: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const [data, setData] = useState<Record<number, RenwuChapter> | null>(null);
  const [error, setError] = useState('');

  const chapterIdx = useMemo(
    () => Object.keys(chapters).map(Number).sort((a, b) => a - b),
    [chapters],
  );
  const count = chapterIdx.reduce((sum, ci) => sum + (chapters[String(ci)] || 0), 0);

  useEffect(() => {
    if (!open || data) return;
    let live = true;
    Promise.all(chapterIdx.map((ci) => loadRenwuChapter(doc.id, ci).then((payload) => [ci, payload] as const)))
      .then((pairs) => {
        if (live) setData(Object.fromEntries(pairs));
      })
      .catch((err) => {
        if (live) setError(String(err));
      });
    return () => {
      live = false;
    };
  }, [open, data, doc.id, chapterIdx]);

  return (
    <details
      className="renwu-docblock"
      open={open}
      onToggle={(event) => setOpen((event.currentTarget as HTMLDetailsElement).open)}
    >
      <summary>
        <strong>{doc.name}</strong>
        <span className="renwu-docblock__meta">{chapterIdx.length} 章 · {count} 段</span>
        <Link className="renwu-docblock__link" to={`/tools/renwu/d/${doc.id}`} onClick={(event) => event.stopPropagation()}>
          文獻人物表
        </Link>
      </summary>
      {error ? (
        <p className="empty-state">原文載入失敗：{error}</p>
      ) : !data ? (
        <div className="page-loading renwu-inline-loading"><span /> 正在翻檢原書……</div>
      ) : (
        chapterIdx.map((ci) => {
          const payload = data[ci];
          if (!payload) return null;
          const rows = payload.p.filter(([, ids]) => ids.includes(pid));
          if (!rows.length) return null;
          return (
            <div className="renwu-chapter" key={ci}>
              <h4><span>{payload.t || `第 ${ci + 1} 章`}</span><small>{rows.length} 段</small></h4>
              {rows.map(([text, ids], index) => (
                <p className="renwu-passage" key={index}>
                  <PassageText text={text} present={ids} selfId={pid} byId={byId} />
                </p>
              ))}
            </div>
          );
        })
      )}
    </details>
  );
}

export default function RenwuPerson() {
  const { id } = useParams();
  const pid = Number(id);
  const [detail, setDetail] = useState<PersonDetail | null>(null);
  const [meta, setMeta] = useState<RenwuMeta | null>(null);
  const [rows, setRows] = useState<PersonRow[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let live = true;
    setDetail(null);
    setError('');
    Promise.all([loadRenwuPerson(pid), loadRenwuMeta(), loadRenwuPersons()])
      .then(([personData, metaData, personRows]) => {
        if (!live) return;
        setDetail(personData);
        setMeta(metaData);
        setRows(personRows);
      })
      .catch((err) => {
        if (live) setError(String(err));
      });
    return () => {
      live = false;
    };
  }, [pid]);

  useEffect(() => {
    if (detail) document.title = `${detail.n} · 先秦兩漢歷史人物索引`;
  }, [detail]);

  const byId = useMemo(() => new Map((rows || []).map((row) => [row[0], row] as const)), [rows]);

  const groups = useMemo(() => {
    if (!detail || !meta) return [];
    const byCat = new Map<string, Array<{ doc: RenwuDocMeta; chapters: Record<string, number>; count: number }>>();
    for (const [docId, chapterMap] of Object.entries(detail.r)) {
      const doc = meta.docs.find((item) => item.id === docId);
      if (!doc) continue;
      const count = Object.values(chapterMap).reduce((sum, value) => sum + value, 0);
      let list = byCat.get(doc.cat);
      if (!list) {
        list = [];
        byCat.set(doc.cat, list);
      }
      list.push({ doc, chapters: chapterMap, count });
    }
    return meta.cats
      .map((cat) => ({
        cat,
        docs: (byCat.get(cat) || []).sort((a, b) => b.count - a.count),
      }))
      .filter((group) => group.docs.length);
  }, [detail, meta]);

  const firstDocId = groups[0]?.docs[0]?.doc.id;

  return (
    <ToolShell id="renwu" wide>
      {error ? (
        <p className="empty-state">人物資料載入失敗：{error}</p>
      ) : !detail || !meta || !rows ? (
        <div className="page-loading"><span /> 正在展卷……</div>
      ) : (
        <>
          <Link className="renwu-back" to="/tools/renwu">← 返回人物索引</Link>
          <header className="renwu-person-head">
            <div className="renwu-person-head__main">
              <div className="renwu-person-era">
                {detail.e} · {detail.s === 'c' ? '辭典條目' : '文脈識別'} · 見於 {detail.dc} 種文獻
              </div>
              <h2>{detail.n}</h2>
              {detail.a.length > 0 && (
                <div className="renwu-alias-list">
                  {detail.a.map((alias) => <span className="renwu-alias" key={alias}>{alias}</span>)}
                </div>
              )}
            </div>
            <div className="renwu-person-counts">
              <strong>{formatNum(detail.pc)}</strong>
              <span>段原文</span>
            </div>
          </header>

          {groups.map((group) => (
            <section key={group.cat}>
              <div className="renwu-cat-head"><h3>{group.cat}</h3><span>{group.docs.length} 種文獻</span></div>
              {group.docs.map((item) => (
                <DocBlock
                  key={item.doc.id}
                  doc={item.doc}
                  chapters={item.chapters}
                  pid={pid}
                  byId={byId}
                  defaultOpen={item.doc.id === firstDocId}
                />
              ))}
            </section>
          ))}

          {!groups.length && <p className="empty-state">此條目暫無繫聯原文。</p>}

          <details className="renwu-notice">
            <summary>閱讀說明</summary>
            <p>每段原文只敘一事；文中有底線者為同段提到的其他人物，點擊可跳至其條目；著色者即本條目。原文錄自維基文庫整理本（CC BY-SA 4.0），異體字僅於匹配時歸一，顯示仍從原文。</p>
            <p>同名異人依時代、國別與篇章共現區分；若有不確，寧闕毋濫。引用前請覆核原書。</p>
          </details>
        </>
      )}
    </ToolShell>
  );
}
