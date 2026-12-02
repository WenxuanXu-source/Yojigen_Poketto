import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import ToolShell from '../../components/ToolShell';
import RenwuUncertainList from '../../components/RenwuUncertainList';
import {
  loadRenwuMeta,
  loadRenwuPersons,
  loadRenwuUncertain,
  type PersonRow,
  type RenwuMeta,
  type UncertainEntry,
} from '../../lib/renwu';

export default function RenwuUncertain() {
  const { uid } = useParams();
  const id = Number(uid);
  const [entry, setEntry] = useState<UncertainEntry | null>(null);
  const [meta, setMeta] = useState<RenwuMeta | null>(null);
  const [rows, setRows] = useState<PersonRow[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let live = true;
    setEntry(null);
    setError('');
    Promise.all([loadRenwuUncertain(id), loadRenwuMeta(), loadRenwuPersons()])
      .then(([entryData, metaData, personRows]) => {
        if (!live) return;
        setEntry(entryData);
        setMeta(metaData);
        setRows(personRows);
      })
      .catch((err) => {
        if (live) setError(String(err));
      });
    return () => {
      live = false;
    };
  }, [id]);

  useEffect(() => {
    if (entry) document.title = `存疑「${entry.n}」 · 先秦兩漢歷史人物索引`;
  }, [entry]);

  const byId = useMemo(() => new Map((rows || []).map((row) => [row[0], row] as const)), [rows]);
  const docCount = useMemo(() => new Set(entry?.r.map((row) => row[0]) || []).size, [entry]);

  return (
    <ToolShell id="renwu" wide>
      {error ? (
        <p className="empty-state">存疑條目載入失敗：{error}</p>
      ) : !entry || !meta || !rows ? (
        <div className="page-loading"><span /> 正在展卷……</div>
      ) : (
        <>
          <Link className="renwu-back" to="/tools/renwu">← 返回人物索引</Link>
          <header className="renwu-person-head">
            <div className="renwu-person-head__main">
              <div className="renwu-person-era">存疑 · 名有未詳 · 見於 {docCount} 種文獻</div>
              <h2>{entry.n}</h2>
              <p className="renwu-person-gloss">
                此稱謂見於原文而未能確定所指：或承嗣者別有其人、或字號無主、或同名候選並存。
                下列原文不入正文繫聯，各段之後列出辭典中同名的人物，僅供覆核；寧闕毋濫，存而不論。
              </p>
            </div>
            <div className="renwu-person-counts">
              <strong>{entry.r.length}</strong>
              <span>段存疑</span>
            </div>
          </header>

          <RenwuUncertainList rows={entry.r} meta={meta} byId={byId} />

          <details className="renwu-notice">
            <summary>存疑類型說明</summary>
            <p>承嗣未詳：諡爵之後緊接嗣君之名（如「子孝王臻嗣」），此諡爵屬新君本人，辭典未立目，同諡爵者非其人也。字號無主：字、號的所屬者不在索引之內（如「某字子夏」而非卜商）。屬稱之子：屬格語境（「P子Y」「生Y」）中的 Y 是 P 之子，辭典同名者未必即其人。王國號待考：兩字王國之諡爵（「是為思王」）缺乏本國名與文脈憑證，未敢遽定。歧義未決：同名候選並存而文脈不足，寧闕勿濫。</p>
            <p>原文錄自維基文庫整理本（CC BY-SA 4.0）。引用前請覆核原書。</p>
          </details>
        </>
      )}
    </ToolShell>
  );
}
