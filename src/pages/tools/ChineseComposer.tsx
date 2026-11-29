import { Braces, Search } from 'lucide-react';
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import CopyButton from '../../components/CopyButton';
import IdsGlyph from '../../components/IdsGlyph';
import ToolShell from '../../components/ToolShell';
import { parseIds, parseIdsData, searchIds, type IdsRecord } from '../../lib/ids';

const examples = ['明', '⿰木兆', '⿱女子', '⿵門口', '⿰言射', '日月'];
const operators = [
  ['⿰', '左右'], ['⿱', '上下'], ['⿲', '左中右'], ['⿳', '上中下'],
  ['⿴', '全包圍'], ['⿵', '上包圍'], ['⿶', '下包圍'], ['⿷', '左包圍'],
  ['⿸', '左上包'], ['⿹', '右上包'], ['⿺', '左下包'], ['⿻', '重疊'],
];

export default function ChineseComposer() {
  const [records, setRecords] = useState<IdsRecord[]>([]);
  const [query, setQuery] = useState('⿰日月');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const deferredQuery = useDeferredValue(query);
  const results = useMemo(() => searchIds(records, deferredQuery), [records, deferredQuery]);
  const exactMatch = results.find((record) => record.ids === deferredQuery.trim());
  const knownCharacter = Array.from(deferredQuery.trim()).length === 1 ? deferredQuery.trim() : exactMatch?.character;

  useEffect(() => {
    const controller = new AbortController();
    fetch(`${import.meta.env.BASE_URL}data/ids.txt`, { signal: controller.signal })
      .then((response) => { if (!response.ok) throw new Error('data unavailable'); return response.text(); })
      .then((text) => { setRecords(parseIdsData(text)); setLoading(false); })
      .catch((caught) => { if (caught.name !== 'AbortError') { setError('字庫載入失敗，請重新整理再試。'); setLoading(false); } });
    return () => controller.abort();
  }, []);

  const insertOperator = (operator: string) => {
    const input = inputRef.current;
    const start = input?.selectionStart ?? query.length;
    const end = input?.selectionEnd ?? start;
    setQuery(`${query.slice(0, start)}${operator}${query.slice(end)}`);
    requestAnimationFrame(() => { input?.focus(); input?.setSelectionRange(start + 1, start + 1); });
  };

  const validSequence = useMemo(() => {
    try { parseIds(query); return /[\u2FF0-\u2FFB]/.test(query); } catch { return false; }
  }, [query]);

  return (
    <ToolShell id="ids" wide>
      <section className="ids-search-panel">
        <label className="ids-search"><Braces size={22} /><input ref={inputRef} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="輸入漢字、部件或 IDS，例如 ⿰日月" aria-label="漢字、部件或 IDS" /><button className="button button--primary" type="button" onClick={() => inputRef.current?.focus()}><Search size={15} /> 查字</button></label>
        <div className="ids-examples"><span>試試</span>{examples.map((example) => <button key={example} type="button" onClick={() => setQuery(example)}>{example}</button>)}</div>
        <div className="idc-palette" role="group" aria-label="插入表意文字描述符">{operators.map(([operator, label]) => <button key={operator} type="button" onClick={() => insertOperator(operator)} title={label}><span>{operator}</span><small>{label}</small></button>)}</div>
      </section>
      <section className="ids-workspace">
        <div className="ids-preview">
          <div className="pane-heading"><span>拼字結構</span><small>IDS PREVIEW</small></div>
          <div className="ids-canvas">{validSequence ? <IdsGlyph sequence={query} /> : knownCharacter ? <span className="ids-known-character">{knownCharacter}</span> : <IdsGlyph sequence={query} />}</div>
          <div className="ids-sequence"><code>{query}</code><CopyButton text={query} /></div>
          <p>{knownCharacter ? <>已收錄字形：<strong>{knownCharacter}</strong> · U+{knownCharacter.codePointAt(0)?.toString(16).toUpperCase().padStart(4, '0')}</> : '未找到完全相同的已編碼字，畫面僅為部件結構示意。'}</p>
          <small>結構示意並非字型輪廓；實際字形仍須依字書與字體核對。</small>
        </div>
        <div className="ids-results">
          <div className="pane-heading"><span>檢索結果</span><small>{loading ? '字庫載入中……' : `${results.length}${results.length === 80 ? '+' : ''} 筆`}</small></div>
          {loading && <div className="ids-loading"><span /><p>正在展開 CJKVI 字庫</p></div>}
          {error && <p className="empty-state">{error}</p>}
          {!loading && !error && !results.length && <div className="empty-state"><strong>沒有完全相符的記錄</strong><p>可減少部件、改變順序，或點選上方結構符號組成完整 IDS。</p></div>}
          <div className="ids-result-grid">{results.map((record, index) => <button key={`${record.codepoint}-${record.ids}-${index}`} type="button" onClick={() => setQuery(record.ids)}><span>{record.character}</span><code>{record.ids}</code><small>{record.codepoint} {record.regions}</small></button>)}</div>
        </div>
      </section>
      <aside className="tool-note"><strong>IDS 是甚麼？</strong><p>表意文字描述序列以 ⿰、⿱ 等符號記錄部件的空間關係。例如「明」可寫作「⿰日月」；也可只輸入「日月」作部件反查。資料採用 <a href="https://github.com/cjkvi/cjkvi-ids" target="_blank" rel="noreferrer">CJKVI IDS</a>（GPLv2），全部查詢在本機完成。</p></aside>
    </ToolShell>
  );
}
