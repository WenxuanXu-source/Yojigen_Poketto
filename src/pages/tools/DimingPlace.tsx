import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import ToolShell from '../../components/ToolShell';
import { formatNum } from '../../lib/renwu';
import {
  loadDimingIndex,
  loadDimingPlace,
  type DimingPlace,
  type DimingQuote,
  type DimingRec,
  type PlaceRow,
} from '../../lib/diming';

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function Highlighted({ text, terms }: { text: string; terms: string[] }) {
  const parts = useMemo(() => {
    const valid = terms.filter(Boolean).sort((a, b) => b.length - a.length);
    if (!valid.length) return [text];
    const re = new RegExp(`(${valid.map(escapeRe).join('|')})`, 'g');
    return text.split(re);
  }, [text, terms]);
  const set = useMemo(() => new Set(terms), [terms]);
  return (
    <>
      {parts.map((part, index) =>
        set.has(part) ? (
          <mark className="renwu-self" key={index}>{part}</mark>
        ) : (
          <span key={index}>{part}</span>
        ),
      )}
    </>
  );
}

function JunLink({ name, byName }: { name: string; byName: Map<string, number> }) {
  const id = byName.get(name);
  if (id == null) return <span>{name}</span>;
  return <Link className="diming-jun-link" to={`/tools/diming/g/${id}`}>{name}</Link>;
}

function RecBlock({ rec, byName, selfId, selfName }: { rec: DimingRec; byName: Map<string, number>; selfId: number; selfName: string }) {
  return (
    <div className="diming-rec">
      <div className="diming-rec__head">
        <em className="diming-era">{rec.era}</em>
        {rec.lvl && <span className="renwu-tag">{rec.lvl}</span>}
        {rec.jun && (rec.lvl === '郡'
          ? rec.jun !== selfName && <span>時稱「<JunLink name={rec.jun} byName={byName} />」</span>
          : <span>屬 <JunLink name={rec.jun} byName={byName} /></span>)}
        {rec.parent && <span>在 {rec.parent}</span>}
        {rec.zhou && <span>{rec.zhou}</span>}
      </div>
      {rec.note && <p>{rec.note}</p>}
      {(rec.mang || rec.ren || rec.old) && (
        <p className="diming-rec__alt">
          {rec.mang && <>王莽改曰「{rec.mang}」</>}
          {rec.mang && rec.ren && '；'}
          {rec.ren && <>曾改曰「{rec.ren}」</>}
          {rec.old && <>{(rec.mang || rec.ren) && '；'}舊屬或舊稱：{rec.old.replace(/\|/g, '、')}</>}
        </p>
      )}
      {rec.counties && rec.counties.length > 0 && (
        <div className="diming-counties">
          {rec.counties.map((c) => (
            c.id >= 0 && c.id !== selfId ? (
              <Link className="diming-county" to={`/tools/diming/g/${c.id}`} key={c.n} title={c.mang ? `莽曰${c.mang}` : undefined}>
                {c.n}{c.mang && <em>莽曰{c.mang}</em>}
              </Link>
            ) : (
              <span className="diming-county" key={c.n} title={c.mang ? `莽曰${c.mang}` : undefined}>
                {c.n}{c.mang && <em>莽曰{c.mang}</em>}
              </span>
            )
          ))}
        </div>
      )}
    </div>
  );
}

function QuoteBlock({ quote, terms }: { quote: DimingQuote; terms: string[] }) {
  return (
    <div className="diming-quote">
      <div className="diming-quote__meta">
        <span>{quote.w}</span>
        {quote.h && <span>{quote.h}</span>}
      </div>
      <p><Highlighted text={quote.t} terms={terms} /></p>
    </div>
  );
}

export default function DimingPlacePage() {
  const { id } = useParams();
  const gid = Number(id);
  const [place, setPlace] = useState<DimingPlace | null>(null);
  const [rows, setRows] = useState<PlaceRow[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let live = true;
    setPlace(null);
    setError('');
    Promise.all([loadDimingPlace(gid), loadDimingIndex()])
      .then(([placeData, placeRows]) => {
        if (!live) return;
        setPlace(placeData);
        setRows(placeRows);
      })
      .catch((err) => {
        if (live) setError(String(err));
      });
    return () => {
      live = false;
    };
  }, [gid]);

  useEffect(() => {
    if (place) document.title = `${place.n} · 先秦兩漢歷史地名庫`;
  }, [place]);

  const byName = useMemo(() => {
    const map = new Map<string, number>();
    for (const row of rows || []) {
      map.set(row[1], row[0]);
      for (const alias of row[7].split('|')) {
        if (alias && !map.has(alias)) map.set(alias, row[0]);
      }
    }
    return map;
  }, [rows]);

  const terms = useMemo(() => {
    if (!place) return [];
    return [place.n, ...place.aliases].filter((t) => t && t.length >= 2);
  }, [place]);

  const curCounties = useMemo(() => {
    if (!place) return [] as Array<[string, number]>;
    const out = new Map<string, number>();
    for (const rec of place.recs) {
      if (!rec.counties) continue;
      for (const c of rec.counties) {
        if (c.id < 0 || c.id === gid) continue;
        out.set(c.n, (out.get(c.n) || 0) + 1);
      }
    }
    return [...out.entries()];
  }, [place, gid]);

  return (
    <ToolShell id="diming" wide>
      {error ? (
        <p className="empty-state">地名資料載入失敗：{error}</p>
      ) : !place || !rows ? (
        <div className="page-loading"><span /> 正在展卷……</div>
      ) : (
        <>
          <Link className="renwu-back" to="/tools/diming">← 返回地名索引</Link>
          <header className="renwu-person-head">
            <div className="renwu-person-head__main">
              <div className="renwu-person-era">
                {place.era} · {place.t.join(' · ')}
              </div>
              <h2>{place.n}</h2>
              <div className="renwu-alias-list">
                {place.aliases.map((alias) => <span className="renwu-alias" key={alias}>{alias}</span>)}
              </div>
            </div>
            <div className="renwu-person-counts">
              <strong>{formatNum(place.quotes.length)}</strong>
              <span>段原文</span>
            </div>
          </header>

          <section>
            <div className="renwu-cat-head"><h3>沿革</h3><span>時代 · 建置 · 改名 · 屬縣</span></div>
            {place.recs.length ? (
              place.recs.map((rec, index) => (
                <RecBlock rec={rec} byName={byName} selfId={gid} selfName={place.n} key={index} />
              ))
            ) : (
              <p className="empty-state">暫無建制沿革記錄。</p>
            )}
          </section>

          {place.mined.length > 0 && (
            <section>
              <div className="renwu-cat-head"><h3>注疏</h3><span>{place.mined.length} 條 · 水經注等</span></div>
              {place.mined.map((item, index) => (
                <div className="diming-quote" key={index}>
                  <div className="diming-quote__meta">
                    <span>{item.w}</span>
                    <span className="renwu-tag">{item.t}</span>
                  </div>
                  <p><Highlighted text={item.q} terms={terms} /></p>
                </div>
              ))}
            </section>
          )}

          <section>
            <div className="renwu-cat-head"><h3>原文引證</h3><span>{place.quotes.length} 段</span></div>
            {place.quotes.length ? (
              place.quotes.map((quote, index) => (
                <QuoteBlock quote={quote} terms={terms} key={index} />
              ))
            ) : (
              <p className="empty-state">此條暫無直接引文；可參看別名與屬縣。</p>
            )}
          </section>

          {curCounties.length > 0 && (
            <section>
              <div className="renwu-cat-head"><h3>屬縣</h3><span>{curCounties.length} 縣 · 兩漢志所載</span></div>
              <div className="diming-counties">
                {curCounties.map(([name, count]) => {
                  const cid = byName.get(name);
                  return cid != null && cid !== gid ? (
                    <Link className="diming-county" to={`/tools/diming/g/${cid}`} key={name}>
                      {name}{count > 1 && <em>×{count}</em>}
                    </Link>
                  ) : (
                    <span className="diming-county" key={name}>{name}</span>
                  );
                })}
              </div>
            </section>
          )}

          <details className="renwu-notice">
            <summary>閱讀說明</summary>
            <p>沿革分列先秦、前漢、後漢三段：前漢據《漢書·地理志》顏師古注，後漢據《續漢書·郡國志》劉昭注；「莽曰」為王莽改名，「曾改」為歷次更名，兩漢志注文中的故城、鄉亭、聚落附於本條。同名異地者依屬郡時代分注，勿以今地比附。</p>
            <p>原文引證自先秦兩漢典籍逐章檢索，著色者即本條地名；注疏欄另列《水經注》等材料。異體字僅於檢索時歸一，顯示仍從原文。引用前請覆核原書。</p>
          </details>
        </>
      )}
    </ToolShell>
  );
}
