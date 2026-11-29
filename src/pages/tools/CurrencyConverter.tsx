import { ArrowDownUp, RefreshCw, Wifi, WifiOff } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import ToolShell from '../../components/ToolShell';

const currencies = [
  { code: 'GBP', name: '英鎊', symbol: '£' }, { code: 'CNY', name: '人民幣', symbol: '¥' },
  { code: 'HKD', name: '港元', symbol: 'HK$' }, { code: 'TWD', name: '新台幣', symbol: 'NT$' },
  { code: 'JPY', name: '日圓', symbol: '¥' }, { code: 'USD', name: '美元', symbol: '$' },
  { code: 'EUR', name: '歐元', symbol: '€' }, { code: 'KRW', name: '韓圜', symbol: '₩' },
  { code: 'CAD', name: '加拿大元', symbol: 'C$' }, { code: 'AUD', name: '澳元', symbol: 'A$' },
  { code: 'SGD', name: '新加坡元', symbol: 'S$' }, { code: 'CHF', name: '瑞士法郎', symbol: 'Fr' },
];
const fallbackRates: Record<string, number> = { USD: 1, GBP: 0.79, EUR: 0.92, CNY: 7.25, HKD: 7.8, TWD: 32.5, JPY: 150, KRW: 1400, CAD: 1.36, AUD: 1.52, SGD: 1.34, CHF: 0.88 };

interface RateState { rates: Record<string, number>; date: string; live: boolean }

export default function CurrencyConverter() {
  const [amount, setAmount] = useState('100');
  const [from, setFrom] = useState('GBP');
  const [to, setTo] = useState('CNY');
  const [rateState, setRateState] = useState<RateState>({ rates: fallbackRates, date: '內建離線參考值', live: false });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const refresh = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError('');
    try {
      const response = await fetch('https://open.er-api.com/v6/latest/USD', { signal });
      if (!response.ok) throw new Error('rate request failed');
      const data = await response.json();
      if (data.result !== 'success' || !data.rates) throw new Error('invalid rates');
      setRateState({ rates: data.rates, date: data.time_last_update_utc, live: true });
      localStorage.setItem('yojigen-rates', JSON.stringify({ rates: data.rates, date: data.time_last_update_utc }));
    } catch (caught) {
      if (caught instanceof DOMException && caught.name === 'AbortError') return;
      const cached = localStorage.getItem('yojigen-rates');
      if (cached) {
        try {
          const saved = JSON.parse(cached);
          setRateState({ rates: saved.rates, date: `${saved.date}（上次連線）`, live: false });
        } catch { /* Keep the bundled reference rates. */ }
      }
      setError('暫時無法更新，現顯示離線參考匯率。');
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 12000);
    void refresh(controller.signal).finally(() => window.clearTimeout(timer));
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, [refresh]);

  const numericAmount = Number(amount) || 0;
  const converted = numericAmount * rateState.rates[to] / rateState.rates[from];
  const unitRate = rateState.rates[to] / rateState.rates[from];
  const inverseRate = rateState.rates[from] / rateState.rates[to];
  const fromCurrency = currencies.find((currency) => currency.code === from)!;
  const formattedResult = useMemo(() => new Intl.NumberFormat('zh-Hant', { maximumFractionDigits: 2, minimumFractionDigits: 2 }).format(converted), [converted]);

  return (
    <ToolShell id="currency">
      <section className="currency-card">
        <div className="currency-source"><span className={rateState.live ? 'is-live' : ''}>{rateState.live ? <Wifi size={14} /> : <WifiOff size={14} />}{rateState.live ? '線上匯率' : '離線參考'}</span><button type="button" onClick={() => void refresh()} disabled={loading}><RefreshCw size={14} className={loading ? 'spin' : ''} /> {loading ? '更新中' : '更新'}</button></div>
        <label className="currency-amount"><span>金額</span><div><span>{fromCurrency.symbol}</span><input type="number" min="0" step="any" value={amount} onChange={(event) => setAmount(event.target.value)} aria-label="換算金額" /></div></label>
        <div className="currency-selects">
          <label><span>由</span><select value={from} onChange={(event) => setFrom(event.target.value)}>{currencies.map((currency) => <option key={currency.code} value={currency.code}>{currency.code} · {currency.name}</option>)}</select></label>
          <button className="swap-button" type="button" onClick={() => { setFrom(to); setTo(from); }} aria-label="交換貨幣"><ArrowDownUp size={18} /></button>
          <label><span>至</span><select value={to} onChange={(event) => setTo(event.target.value)}>{currencies.map((currency) => <option key={currency.code} value={currency.code}>{currency.code} · {currency.name}</option>)}</select></label>
        </div>
        <div className="currency-result"><small>{numericAmount.toLocaleString()} {fromCurrency.name}約合</small><div><strong>{formattedResult}</strong><span>{to}</span></div><p>1 {from} = {unitRate.toPrecision(6)} {to}<span>1 {to} = {inverseRate.toPrecision(6)} {from}</span></p></div>
        <div className="currency-popular"><span>常用</span>{['GBP', 'CNY', 'HKD', 'TWD', 'JPY', 'USD', 'EUR'].filter((code) => code !== from).map((code) => <button key={code} className={to === code ? 'is-active' : ''} type="button" onClick={() => setTo(code)}>{code}</button>)}</div>
        <footer><span>{rateState.date}</span><span>匯率僅供參考，實際交易以金融機構報價為準。</span></footer>
      </section>
      {error && <p className="status-message" role="status">{error}</p>}
    </ToolShell>
  );
}
