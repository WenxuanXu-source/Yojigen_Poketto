import * as OpenCC from 'opencc-js';
import { ArrowLeftRight, Download, Eraser } from 'lucide-react';
import { useMemo, useState } from 'react';
import CopyButton from '../../components/CopyButton';
import ToolShell from '../../components/ToolShell';
import { downloadBlob } from '../../lib/browser';

const variants = [
  { code: 'cn', name: '簡體中文', short: '簡' },
  { code: 't', name: '中國國標繁體', short: '標' },
  { code: 'tw', name: '台灣繁體', short: '臺' },
  { code: 'hk', name: '香港繁體', short: '港' },
] as const;

type Variant = typeof variants[number]['code'];

export default function ChineseConverter() {
  const [source, setSource] = useState<Variant>('cn');
  const [target, setTarget] = useState<Variant>('tw');
  const [input, setInput] = useState('');
  const output = useMemo(() => {
    if (!input || source === target) return input;
    try {
      return OpenCC.Converter({ from: source, to: target })(input);
    } catch {
      return input;
    }
  }, [input, source, target]);

  const swap = () => {
    setSource(target);
    setTarget(source);
    setInput(output);
  };

  return (
    <ToolShell id="convert" wide>
      <section className="workspace-panel">
        <div className="converter-bar">
          <label><span>原文</span><select value={source} onChange={(event) => setSource(event.target.value as Variant)}>{variants.map((item) => <option key={item.code} value={item.code}>{item.name}</option>)}</select></label>
          <button className="swap-button" type="button" onClick={swap} aria-label="交換原文與轉換方向"><ArrowLeftRight size={18} /></button>
          <label><span>轉為</span><select value={target} onChange={(event) => setTarget(event.target.value as Variant)}>{variants.map((item) => <option key={item.code} value={item.code}>{item.name}</option>)}</select></label>
        </div>
        <div className="dual-editor">
          <div className="editor-pane">
            <div className="pane-heading"><span>輸入文字</span><small>{Array.from(input).length.toLocaleString()} 字元</small></div>
            <textarea value={input} onChange={(event) => setInput(event.target.value)} placeholder="在此輸入或貼上中文……" spellCheck={false} />
            <div className="pane-actions"><button className="button button--quiet" type="button" onClick={() => setInput('學而時習之，不亦說乎？有朋自遠方來，不亦樂乎？')} disabled={!!input}>填入例句</button><button className="icon-text-button" type="button" onClick={() => setInput('')} disabled={!input}><Eraser size={14} /> 清空</button></div>
          </div>
          <div className="editor-pane editor-pane--result">
            <div className="pane-heading"><span>轉換結果</span><small>{Array.from(output).length.toLocaleString()} 字元</small></div>
            <textarea value={output} readOnly placeholder="結果會在這裡即時顯示。" aria-label="轉換結果" />
            <div className="pane-actions"><CopyButton text={output} label="複製結果" /><button className="button button--quiet" type="button" disabled={!output} onClick={() => downloadBlob(output, 'converted-text.txt', 'text/plain;charset=utf-8')}><Download size={15} /> 下載 TXT</button></div>
          </div>
        </div>
      </section>
      <aside className="tool-note"><strong>關於地區字形</strong><p>本版採 OpenCC 字形標準，區分國標、台灣與香港繁體。地區習慣用語與一簡對多繁的語境校訂，將於下一輪進一步細分。</p></aside>
    </ToolShell>
  );
}
