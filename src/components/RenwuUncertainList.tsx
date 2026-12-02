import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  loadRenwuChapter,
  type PersonRow,
  type RenwuChapter,
  type RenwuMeta,
  type UncertainKind,
  type UncertainRow,
} from '../lib/renwu';

const KIND_LABEL: Record<UncertainKind, string> = {
  succ: '承嗣未詳',
  court: '字號無主',
  gen: '屬稱之子',
  gated: '王國號待考',
  drop: '歧義未決',
};

function markedText(text: string, alias: string): ReactNode[] {
  if (!alias) return [text];
  const parts = text.split(alias);
  const out: ReactNode[] = [];
  parts.forEach((part, index) => {
    if (index > 0) out.push(<mark className="renwu-uncertain-mark" key={`m${index}`}>{alias}</mark>);
    if (part) out.push(part);
  });
  return out;
}

function RowAnno({
  row,
  selfId,
  byId,
}: {
  row: UncertainRow;
  selfId?: number;
  byId: Map<number, PersonRow>;
}) {
  const cands = row[3];
  // 承嗣句已揭嗣者之名，同諡爵者非其本人，列作同名參照；他類則為可能指向
  const annoLabel = row[4] === 'succ' ? '同名' : '疑指';
  return (
    <div className="renwu-uncertain-anno">
      <span className="renwu-uncertain-kind">{KIND_LABEL[row[4]] ?? '存疑'}</span>
      <span className="renwu-uncertain-anno__label">{annoLabel}</span>
      {cands.length ? (
        <span className="renwu-uncertain-cands">
          {cands.map((cid) => {
            const person = byId.get(cid);
            if (!person) return null;
            if (cid === selfId) {
              return <span className="renwu-rel-chip renwu-rel-chip--self" key={cid}>{person[1]}（本條目）</span>;
            }
            return (
              <Link className="renwu-rel-chip" to={`/tools/renwu/p/${cid}`} key={cid}>
                {person[1]}
              </Link>
            );
          })}
        </span>
      ) : (
        <span className="renwu-uncertain-none">暫無可考人選</span>
      )}
    </div>
  );
}

function UncertainDoc({
  docId,
  docName,
  rows,
  selfId,
  byId,
  defaultOpen,
}: {
  docId: string;
  docName: string;
  rows: UncertainRow[];
  selfId?: number;
  byId: Map<number, PersonRow>;
  defaultOpen: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const [data, setData] = useState<Record<number, RenwuChapter> | null>(null);
  const [error, setError] = useState('');

  const chapterIdx = useMemo(
    () => [...new Set(rows.map((row) => row[1]))].sort((a, b) => a - b),
    [rows],
  );

  useEffect(() => {
    if (!open || data) return;
    let live = true;
    Promise.all(chapterIdx.map((ci) => loadRenwuChapter(docId, ci).then((payload) => [ci, payload] as const)))
      .then((pairs) => {
        if (live) setData(Object.fromEntries(pairs));
      })
      .catch((err) => {
        if (live) setError(String(err));
      });
    return () => {
      live = false;
    };
  }, [open, data, docId, chapterIdx]);

  return (
    <details
      className="renwu-docblock"
      open={open}
      onToggle={(event) => setOpen((event.currentTarget as HTMLDetailsElement).open)}
    >
      <summary>
        <strong>{docName}</strong>
        <span className="renwu-docblock__meta">{chapterIdx.length} 章 · {rows.length} 段</span>
      </summary>
      {error ? (
        <p className="empty-state">原文載入失敗：{error}</p>
      ) : !data ? (
        <div className="page-loading renwu-inline-loading"><span /> 正在翻檢原書……</div>
      ) : (
        chapterIdx.map((ci) => {
          const payload = data[ci];
          if (!payload) return null;
          const chapterRows = rows.filter((row) => row[1] === ci).sort((a, b) => a[2] - b[2]);
          return (
            <div className="renwu-chapter" key={ci}>
              <h4><span>{payload.t || `第 ${ci + 1} 章`}</span><small>{chapterRows.length} 段</small></h4>
              {chapterRows.map((row, index) => {
                const passage = payload.p[row[2]];
                if (!passage) return null;
                return (
                  <div className="renwu-uncertain-item" key={`${row[5]}-${row[2]}-${index}`}>
                    <p className="renwu-passage renwu-passage--uncertain">
                      {markedText(passage[0], row[5])}
                    </p>
                    <RowAnno row={row} selfId={selfId} byId={byId} />
                  </div>
                );
              })}
            </div>
          );
        })
      )}
    </details>
  );
}

export default function RenwuUncertainList({
  rows,
  meta,
  byId,
  selfId,
}: {
  rows: UncertainRow[];
  meta: RenwuMeta;
  byId: Map<number, PersonRow>;
  selfId?: number;
}) {
  const docOrder = useMemo(() => {
    const present = new Set(rows.map((row) => row[0]));
    const names = new Map(meta.docs.map((doc) => [doc.id, doc.name] as const));
    return [...present]
      .map((id) => ({ id, name: names.get(id) || id }))
      .sort((a, b) => meta.docs.findIndex((doc) => doc.id === a.id) - meta.docs.findIndex((doc) => doc.id === b.id));
  }, [rows, meta]);

  const byDoc = useMemo(() => {
    const m = new Map<string, UncertainRow[]>();
    for (const row of rows) {
      let list = m.get(row[0]);
      if (!list) { list = []; m.set(row[0], list); }
      list.push(row);
    }
    return m;
  }, [rows]);

  return (
    <>
      {docOrder.map((doc, index) => (
        <UncertainDoc
          key={doc.id}
          docId={doc.id}
          docName={doc.name}
          rows={byDoc.get(doc.id) || []}
          selfId={selfId}
          byId={byId}
          defaultOpen={index === 0}
        />
      ))}
    </>
  );
}
