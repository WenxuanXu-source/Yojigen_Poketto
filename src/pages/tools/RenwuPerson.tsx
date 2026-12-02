import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Link, useParams } from 'react-router-dom';
import ToolShell from '../../components/ToolShell';
import RenwuUncertainList from '../../components/RenwuUncertainList';
import {
  formatLife,
  formatNum,
  loadRenwuChapter,
  loadRenwuMeta,
  loadRenwuPerson,
  loadRenwuPersons,
  wikiUrl,
  wikidataUrl,
  type PersonDetail,
  type PersonRow,
  type RelEntry,
  type RelType,
  type RenwuChapter,
  type RenwuDocMeta,
  type RenwuMeta,
} from '../../lib/renwu';

interface CoChapterHit {
  ci: number;
  title: string;
  rows: Array<[string, number[]]>;
}

interface CoDocHit {
  doc: RenwuDocMeta;
  chapters: CoChapterHit[];
}

interface CoState {
  status: 'loading' | 'ready' | 'error';
  items: CoDocHit[];
}

const REL_GROUPS: Array<{ group: string; items: Array<{ type: RelType; label: string }> }> = [  {
    group: '親屬',
    items: [
      { type: 'f', label: '父' },
      { type: 'm', label: '母' },
      { type: 'sp', label: '配偶' },
      { type: 'c', label: '子女' },
      { type: 'sib', label: '兄弟姊妹' },
      { type: 'g', label: '祖孫' },
    ],
  },
  {
    group: '師承',
    items: [
      { type: 't', label: '師' },
      { type: 'st', label: '門人' },
    ],
  },
  {
    group: '君臣',
    items: [
      { type: 'lord', label: '所事之君' },
      { type: 'sub', label: '所屬之臣' },
    ],
  },
];

function RelChip({ entry }: { entry: RelEntry }) {
  const [pid, name, count, wiki, qid] = entry;
  const inner = (
    <>
      {name}
      {count > 0 && <em>×{count}</em>}
    </>
  );
  if (pid != null) {
    return <Link className="renwu-rel-chip" to={`/tools/renwu/p/${pid}`}>{inner}</Link>;
  }
  if (wiki) {
    return <a className="renwu-rel-chip renwu-rel-chip--ext" href={wikiUrl(wiki)} target="_blank" rel="noreferrer" title="中文維基百科">{inner} ↗</a>;
  }
  if (qid) {
    return <a className="renwu-rel-chip renwu-rel-chip--ext" href={wikidataUrl(qid)} target="_blank" rel="noreferrer" title="Wikidata">{inner} ↗</a>;
  }
  return <span className="renwu-rel-chip">{inner}</span>;
}

const TIP_REL_LABELS: Array<[RelType, string]> = [
  ['f', '父'],
  ['m', '母'],
  ['sp', '配偶'],
  ['c', '子女'],
  ['sib', '兄弟'],
  ['g', '祖孫'],
  ['t', '師'],
  ['st', '門人'],
  ['lord', '所事'],
  ['sub', '所屬'],
];

function PersonHoverLink({
  id,
  term,
  byId,
}: {
  id: number;
  term: string;
  byId: Map<number, PersonRow>;
}) {
  const row = byId.get(id);
  const [tip, setTip] = useState<{ top: number; left: number; above: boolean } | null>(null);
  const [detail, setDetail] = useState<PersonDetail | null>(null);
  const timer = useRef<number | null>(null);

  useEffect(() => () => {
    if (timer.current) window.clearTimeout(timer.current);
  }, []);

  useEffect(() => {
    if (!tip) return;
    const hide = () => setTip(null);
    window.addEventListener('scroll', hide, true);
    window.addEventListener('resize', hide);
    return () => {
      window.removeEventListener('scroll', hide, true);
      window.removeEventListener('resize', hide);
    };
  }, [tip]);

  if (!row) return <span className="renwu-person-link">{term}</span>;

  const show = (element: HTMLElement) => {
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      const rect = element.getBoundingClientRect();
      const width = Math.min(320, window.innerWidth - 16);
      const left = Math.min(Math.max(8, rect.left), window.innerWidth - width - 8);
      const above = rect.top > 280;
      setTip({ top: above ? rect.top - 10 : rect.bottom + 10, left, above });
      if (!detail) {
        loadRenwuPerson(id).then(setDetail).catch(() => undefined);
      }
    }, 150);
  };

  const hide = () => {
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = null;
    setTip(null);
  };

  const aliases = row[2] ? row[2].split('|').filter(Boolean) : [];
  const life = formatLife(row[7], row[8]);
  const identity = [...new Set(
    [...(row[10] || '').split('|'), ...(row[9] || '').split('|')].filter(Boolean),
  )].join('、');
  const relParts: string[] = [];
  if (detail?.rel) {
    for (const [type, label] of TIP_REL_LABELS) {
      const entries = detail.rel[type];
      if (!entries?.length) continue;
      const names = entries.slice(0, 3).map((entry) => entry[1]);
      const more = entries.length > 3 ? '…' : '';
      relParts.push(`${label}${names.join('、')}${more}`);
    }
  }
  const intro = row[12];

  return (
    <>
      <Link
        className="renwu-person-link"
        to={`/tools/renwu/p/${id}`}
        onMouseEnter={(event) => show(event.currentTarget)}
        onMouseLeave={hide}
        onFocus={(event) => show(event.currentTarget)}
        onBlur={hide}
      >
        {term}
      </Link>
      {tip && createPortal(
        <div
          className={`renwu-tip${tip.above ? ' is-above' : ''}`}
          style={{ top: tip.top, left: tip.left }}
          role="tooltip"
        >
          <div className="renwu-tip__head">
            <strong>{row[1]}</strong>
            <span>{row[3]}</span>
          </div>
          {aliases.length > 0 && (
            <p className="renwu-tip__alias">別名：{aliases.join('、')}</p>
          )}
          <dl className="renwu-tip__meta">
            <div><dt>生卒</dt><dd>{life || '未詳'}</dd></div>
            <div><dt>身份</dt><dd>{identity || '未詳'}</dd></div>
            {relParts.length > 0 ? (
              <div><dt>關係</dt><dd>{relParts.join('；')}</dd></div>
            ) : detail ? (
              <div><dt>關係</dt><dd>暫無</dd></div>
            ) : null}
          </dl>
          {intro && <p className="renwu-tip__intro">{intro}</p>}
        </div>,
        document.body,
      )}
    </>
  );
}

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
            <PersonHoverLink id={hit.id} term={hit.term} byId={byId} key={key++} />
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
  const [coSel, setCoSel] = useState<{ id: number; name: string } | null>(null);
  const [coState, setCoState] = useState<CoState | null>(null);

  useEffect(() => {
    let live = true;
    setDetail(null);
    setError('');
    setCoSel(null);
    setCoState(null);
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

  const relGroups = useMemo(() => {
    if (!detail?.rel) return [];
    return REL_GROUPS
      .map((group) => ({
        group: group.group,
        items: group.items.filter((item) => (detail.rel?.[item.type]?.length ?? 0) > 0),
      }))
      .filter((group) => group.items.length);
  }, [detail]);

  useEffect(() => {
    if (!coSel || !detail || !meta) {
      setCoState(null);
      return;
    }
    let live = true;
    setCoState({ status: 'loading', items: [] });
    (async () => {
      const gathered: CoDocHit[] = [];
      try {
        for (const [docId, chapterMap] of Object.entries(detail.r)) {
          const doc = meta.docs.find((item) => item.id === docId);
          if (!doc) continue;
          const idxs = Object.keys(chapterMap).map(Number).sort((a, b) => a - b);
          const payloads = await Promise.all(
            idxs.map((ci) => loadRenwuChapter(docId, ci).then((payload) => [ci, payload] as const)),
          );
          if (!live) return;
          const chapters: CoChapterHit[] = [];
          for (const [ci, payload] of payloads) {
            const hitRows = payload.p.filter(([, ids]) => ids.includes(pid) && ids.includes(coSel.id));
            if (hitRows.length) chapters.push({ ci, title: payload.t, rows: hitRows });
          }
          if (chapters.length) {
            gathered.push({ doc, chapters });
            setCoState({ status: 'loading', items: [...gathered] });
          }
        }
        if (live) setCoState({ status: 'ready', items: gathered });
      } catch {
        if (live) setCoState({ status: 'error', items: gathered });
      }
    })();
    return () => {
      live = false;
    };
  }, [coSel, detail, meta, pid]);

  const firstDocId = groups[0]?.docs[0]?.doc.id;
  const coTotal = coState
    ? coState.items.reduce(
        (sum, item) => sum + item.chapters.reduce((inner, chapter) => inner + chapter.rows.length, 0),
        0,
      )
    : 0;
  const life = detail ? formatLife(detail.b, detail.d) : '';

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
                {detail.e} · {detail.s === 'c' ? '辭典條目' : '文脈識別'} · 見於 {detail.dc} 種文獻{life && ` · ${life}`}
              </div>
              <h2>{detail.n}</h2>
              <div className="renwu-alias-list">
                {detail.tg?.map((tag) => <span className="renwu-alias renwu-alias--tag" key={tag}>{tag}</span>)}
                {detail.a.map((alias) => <span className="renwu-alias" key={alias}>{alias}</span>)}
              </div>
              {(detail.g || detail.oc?.length) && (
                <p className="renwu-person-gloss">
                  {detail.g}
                  {detail.g && detail.oc?.length ? '（' : ''}
                  {detail.oc?.join('、')}
                  {detail.g && detail.oc?.length ? '）' : ''}
                </p>
              )}
              {detail.w && (
                <a className="renwu-wiki-link" href={wikiUrl(detail.w)} target="_blank" rel="noreferrer">
                  中文維基百科：{detail.w} ↗
                </a>
              )}
            </div>
            <div className="renwu-person-counts">
              <strong>{formatNum(detail.pc)}</strong>
              <span>段原文</span>
            </div>
          </header>

          {(relGroups.length > 0 || (detail.co?.length ?? 0) > 0) && (
            <section className="renwu-rel">
              <div className="renwu-cat-head"><h3>人物關係</h3><span>親屬 · 師承 · 君臣 · 同段共現</span></div>
              {relGroups.map((group) => (
                <div className="renwu-rel-group" key={group.group}>
                  <h4>{group.group}</h4>
                  <div className="renwu-rel-body">
                    {group.items.map((item) => (
                      <div className="renwu-rel-row" key={item.type}>
                        <span className="renwu-rel-key">{item.label}</span>
                        <div className="renwu-rel-list">
                          {detail.rel?.[item.type]?.map((entry, index) => (
                            <RelChip entry={entry} key={`${item.type}-${index}`} />
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
              {(detail.co?.length ?? 0) > 0 && (
                <div className="renwu-rel-group">
                  <h4>同段共現</h4>
                  <div className="renwu-rel-body">
                    <div className="renwu-rel-row">
                      <span className="renwu-rel-key">共見</span>
                      <div className="renwu-rel-list">
                        {detail.co?.map(([coId, coName, coCount]) => (
                          <button
                            type="button"
                            className={`renwu-rel-chip${coSel?.id === coId ? ' is-active' : ''}`}
                            onClick={() => {
                              const next = coSel?.id === coId ? null : { id: coId, name: coName };
                              setCoSel(next);
                              setCoState(null);
                            }}
                            key={coId}
                          >
                            {coName}<em>×{coCount}</em>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                  {coSel && (
                    <div className="renwu-co-panel">
                      <div className="renwu-co-head">
                        <strong>與{coSel.name}同段</strong>
                        <small>
                          {coState?.status === 'error'
                            ? '原文載入失敗'
                            : coState?.status === 'ready'
                              ? `共 ${coTotal} 段`
                              : `檢索中…已得 ${coTotal} 段`}
                        </small>
                        <Link className="renwu-co-head__link" to={`/tools/renwu/p/${coSel.id}`}>
                          前往{coSel.name}條目 ↗
                        </Link>
                        <button type="button" className="renwu-co-head__close" onClick={() => setCoSel(null)}>收起</button>
                      </div>
                      {coState?.items.map(({ doc, chapters }) => (
                        <div className="renwu-co-doc" key={doc.id}>
                          <h5>{doc.name}</h5>
                          {chapters.map((chapter) => (
                            <div className="renwu-co-chapter" key={chapter.ci}>
                              <h6>{chapter.title || `第 ${chapter.ci + 1} 章`}</h6>
                              {chapter.rows.map(([text, ids], index) => (
                                <p className="renwu-passage" key={index}>
                                  <PassageText text={text} present={ids} selfId={pid} byId={byId} />
                                </p>
                              ))}
                            </div>
                          ))}
                        </div>
                      ))}
                      {coState?.status === 'ready' && !coState.items.length && (
                        <p className="empty-state">兩者暫未見同段原文。</p>
                      )}
                    </div>
                  )}
                </div>
              )}
              <p className="renwu-rel-note">關係合併維基數據聲明（無次數者）與原文句式抽取（之子／之弟／之父／相／事／傅等，×N 為見證次數）；同段共現只列 2 次以上，點擊人物可覽兩人同段原文；未立條目者連結至維基百科或 Wikidata。</p>
            </section>
          )}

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

          {(detail.q?.length ?? 0) > 0 && (
            <section className="renwu-uncertain renwu-uncertain--person">
              <div className="renwu-cat-head">
                <h3>存疑</h3>
                <span>{detail.q!.length} 段原文可能指此人物</span>
              </div>
              <p className="renwu-uncertain-note">
                以下原文中的稱謂未能確定所指，本人物為同名候選之一。正文繫聯從闕；每段之後列出全部候選人物，點擊可往覆核。
                同名異人，謹慎甄別。
              </p>
              <RenwuUncertainList rows={detail.q!} meta={meta} byId={byId} selfId={pid} />
            </section>
          )}

          <details className="renwu-notice">
            <summary>閱讀說明</summary>
            <p>每段原文只敘一事；文中有底線者為同段提到的其他人物，點擊可跳至其條目，懸停可預覽其小傳；著色者即本條目。原文錄自維基文庫整理本（CC BY-SA 4.0），異體字僅於匹配時歸一，顯示仍從原文。</p>
            <p>生卒年、職業與親屬補充自 Wikidata（CC0 1.0）；同名異人依時代、國別與篇章共現區分；若有不確，寧闕毋濫。末「存疑」欄所列原文，稱謂未能遽定，僅存目以備覆核。引用前請覆核原書。</p>
          </details>
        </>
      )}
    </ToolShell>
  );
}
