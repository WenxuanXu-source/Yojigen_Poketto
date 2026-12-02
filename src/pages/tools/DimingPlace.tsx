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

function placeStem(name: string): string | null {
  const match = name.match(/^(.{2,})(郡|國|州|尹)$/);
  if (!match || match[1].endsWith('屬')) return null;
  return match[1];
}

function buildUniqueNames(rows: PlaceRow[]): Map<string, number> {
  const seen = new Map<string, number>();
  const dup = new Set<string>();
  for (const row of rows) {
    for (const name of [row[1], ...row[7].split('|')]) {
      if (!name) continue;
      const prev = seen.get(name);
      if (prev === undefined) seen.set(name, row[0]);
      else if (prev !== row[0]) dup.add(name);
    }
  }
  for (const name of dup) seen.delete(name);
  const stems = new Map<string, number>();
  const stemDup = new Set<string>();
  for (const row of rows) {
    const stem = placeStem(row[1]);
    if (!stem || seen.has(stem) || dup.has(stem)) continue;
    const prev = stems.get(stem);
    if (prev === undefined) stems.set(stem, row[0]);
    else if (prev !== row[0]) stemDup.add(stem);
  }
  for (const [stem, id] of stems) {
    if (!stemDup.has(stem)) seen.set(stem, id);
  }
  return seen;
}

function Highlighted({ text, selfTerms, re, unique }: {
  text: string;
  selfTerms: string[];
  re: RegExp | null;
  unique: Map<string, number>;
}) {
  const parts = useMemo(() => (re ? text.split(re) : [text]), [text, re]);
  const selfSet = useMemo(() => new Set(selfTerms), [selfTerms]);
  return (
    <>
      {parts.map((part, index) => {
        if (!part) return null;
        if (selfSet.has(part)) return <mark className="renwu-self" key={index}>{part}</mark>;
        const placeId = unique.get(part);
        return placeId == null ? (
          <span key={index}>{part}</span>
        ) : (
          <Link className="diming-place-link" to={`/tools/diming/g/${placeId}`} key={index}>{part}</Link>
        );
      })}
    </>
  );
}

function PlaceName({ name, unique }: { name: string; unique: Map<string, number> }) {
  const id = unique.get(name);
  return id == null ? <span>{name}</span> : <Link className="diming-place-link" to={`/tools/diming/g/${id}`}>{name}</Link>;
}

function JunLink({ name, unique }: { name: string; unique: Map<string, number> }) {
  const id = unique.get(name);
  if (id == null) return <span>{name}</span>;
  return <Link className="diming-jun-link" to={`/tools/diming/g/${id}`}>{name}</Link>;
}

function RecBlock({ rec, unique, selfTerms, re, selfId, selfName }: {
  rec: DimingRec;
  unique: Map<string, number>;
  selfTerms: string[];
  re: RegExp | null;
  selfId: number;
  selfName: string;
}) {
  return (
    <div className="diming-rec">
      <div className="diming-rec__head">
        <em className="diming-era">{rec.era}</em>
        {rec.lvl && <span className="renwu-tag">{rec.lvl}</span>}
        {rec.jun && (rec.lvl === '郡'
          ? rec.jun !== selfName && <span>時稱「<JunLink name={rec.jun} unique={unique} />」</span>
          : <span>屬 <JunLink name={rec.jun} unique={unique} /></span>)}
        {rec.parent && <span>在 <PlaceName name={rec.parent} unique={unique} /></span>}
        {rec.zhou && <span>{rec.zhou}</span>}
      </div>
      {rec.note && <p><Highlighted text={rec.note} selfTerms={selfTerms} re={re} unique={unique} /></p>}
      {(rec.mang || rec.ren || rec.old) && (
        <p className="diming-rec__alt">
          {rec.mang && <>王莽改曰「<PlaceName name={rec.mang} unique={unique} />」</>}
          {rec.mang && rec.ren && '；'}
          {rec.ren && <>曾改曰「<PlaceName name={rec.ren} unique={unique} />」</>}
          {rec.old && (
            <>
              {(rec.mang || rec.ren) && '；'}舊屬或舊稱：
              {rec.old.split('|').filter(Boolean).map((name, index) => (
                <span key={`${name}-${index}`}>{index > 0 ? '、' : ''}<PlaceName name={name} unique={unique} /></span>
              ))}
            </>
          )}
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

function QuoteBlock({ quote, selfTerms, re, unique }: {
  quote: DimingQuote;
  selfTerms: string[];
  re: RegExp | null;
  unique: Map<string, number>;
}) {
  return (
    <div className="diming-quote">
      <div className="diming-quote__meta">
        <span>{quote.w}</span>
        {quote.h && <span>{quote.h}</span>}
      </div>
      <p><Highlighted text={quote.t} selfTerms={selfTerms} re={re} unique={unique} /></p>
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

  const uniqueByName = useMemo(() => buildUniqueNames(rows || []), [rows]);

  const selfTerms = useMemo(() => {
    if (!place) return [] as string[];
    const terms = new Set([place.n, ...place.aliases].filter((t) => t && t.length >= 2));
    const stem = placeStem(place.n);
    if (stem && uniqueByName.get(stem) === gid) terms.add(stem);
    return [...terms];
  }, [place, gid, uniqueByName]);

  const linkRe = useMemo(() => {
    const terms = new Set<string>();
    for (const name of uniqueByName.keys()) if (name.length >= 2) terms.add(name);
    for (const name of selfTerms) terms.add(name);
    if (!terms.size) return null;
    const sorted = [...terms].sort((a, b) => b.length - a.length);
    return new RegExp(`(${sorted.map(escapeRe).join('|')})`, 'g');
  }, [uniqueByName, selfTerms]);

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
                <RecBlock rec={rec} unique={uniqueByName} selfTerms={selfTerms} re={linkRe} selfId={gid} selfName={place.n} key={index} />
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
                  <p><Highlighted text={item.q} selfTerms={selfTerms} re={linkRe} unique={uniqueByName} /></p>
                </div>
              ))}
            </section>
          )}

          <section>
            <div className="renwu-cat-head"><h3>原文引證</h3><span>{place.quotes.length} 段</span></div>
            {place.quotes.length ? (
              place.quotes.map((quote, index) => (
                <QuoteBlock quote={quote} selfTerms={selfTerms} re={linkRe} unique={uniqueByName} key={index} />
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
                  const cid = uniqueByName.get(name);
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
            <p>原文引證自先秦兩漢典籍逐章檢索，著色者即本條地名；文中出現的其他地名亦加鏈接，可逕往該條。郡國州名之省稱（如太原郡稱太原）亦歸本條。同名異地者不敢強斷，概不鏈接，以免誤指。注疏欄另列《水經注》等材料。異體字僅於檢索時歸一，顯示仍從原文。引用前請覆核原書。</p>
          </details>
        </>
      )}
    </ToolShell>
  );
}
