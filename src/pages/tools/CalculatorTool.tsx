import { Delete, Equal } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import ToolShell from '../../components/ToolShell';
import { evaluateExpression, formatCalculation } from '../../lib/calculator';

const keys = [
  ['C', '(', ')', '÷'], ['7', '8', '9', '×'], ['4', '5', '6', '−'],
  ['1', '2', '3', '+'], ['±', '0', '.', '='],
];

export default function CalculatorTool() {
  const [expression, setExpression] = useState('');
  const [result, setResult] = useState('0');
  const [evaluated, setEvaluated] = useState(false);
  const preview = useMemo(() => {
    if (!expression) return '0';
    try { return formatCalculation(evaluateExpression(expression)); } catch { return ''; }
  }, [expression]);

  const calculate = useCallback(() => {
    if (!expression) return;
    try {
      const value = formatCalculation(evaluateExpression(expression));
      setResult(value);
      setExpression(value);
      setEvaluated(true);
    } catch {
      setResult('輸入有誤');
    }
  }, [expression]);

  const input = useCallback((key: string) => {
    if (key === 'C') { setExpression(''); setResult('0'); setEvaluated(false); return; }
    if (key === '=') { calculate(); return; }
    if (key === '±') {
      setExpression((current) => current.startsWith('-') ? current.slice(1) : `-${current || '0'}`);
      setEvaluated(false);
      return;
    }
    const displayKey = key === '×' ? '*' : key === '÷' ? '/' : key === '−' ? '-' : key;
    if (evaluated && /\d|\./.test(key)) setExpression(key);
    else if (evaluated) setExpression((current) => current + displayKey);
    else setExpression((current) => current + displayKey);
    setEvaluated(false);
  }, [calculate, evaluated]);

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if ((event.target as HTMLElement)?.matches('input, textarea, select')) return;
      if (/^[0-9.()+*/^%-]$/.test(event.key)) { event.preventDefault(); input(event.key); }
      else if (event.key === 'Enter' || event.key === '=') { event.preventDefault(); calculate(); }
      else if (event.key === 'Escape') input('C');
      else if (event.key === 'Backspace') { event.preventDefault(); setExpression((current) => current.slice(0, -1)); setEvaluated(false); }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [calculate, input]);

  return (
    <ToolShell id="calculator">
      <section className="calculator-layout">
        <div className="calculator">
          <div className="calculator-display"><div className="calculator-expression">{expression || '準備就緒'}</div><output>{result === '0' && preview ? preview : result}</output></div>
          <div className="calculator-extra"><button type="button" onClick={() => input('%')}>%</button><button type="button" onClick={() => input('^')}>xʸ</button><button type="button" onClick={() => { setExpression((current) => current.slice(0, -1)); setEvaluated(false); }} aria-label="退一格"><Delete size={18} /></button></div>
          <div className="calculator-keys">{keys.flat().map((key) => <button key={key} className={`${['÷', '×', '−', '+'].includes(key) ? 'is-operator' : ''} ${key === '=' ? 'is-equal' : ''} ${key === 'C' ? 'is-clear' : ''}`} type="button" onClick={() => input(key)}>{key === '=' ? <Equal size={22} /> : key}</button>)}</div>
        </div>
        <aside className="calculator-help"><span className="eyebrow">KEYBOARD READY</span><h2>直接輸入，<br />不必點按。</h2><p>支援數字、括號與 <code>+ − * / ^ %</code>。按 Enter 計算，Backspace 退格，Esc 清空。</p><div><code>(18 + 6) × 2^3</code><strong>= 192</strong></div><small>百分比以除以 100 計算，例如 12% = 0.12。</small></aside>
      </section>
    </ToolShell>
  );
}
