import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { astroYearLabel, CAL_MAX_YEAR, CAL_MIN_YEAR, ganzhiName } from '../lib/shuorun';

export interface CalendarNav {
  pickGanzhi: (gz: string, year: number | null) => void;
}

export const CalendarNavContext = createContext<CalendarNav | null>(null);

const GANZHI = Array.from({ length: 60 }, (_, index) => ganzhiName(index));
const GANZHI_RE = new RegExp(`(${GANZHI.join('|')})`, 'g');

interface TipPosition {
  left: number;
  top: number;
  above: boolean;
}

function GanzhiLink({ gz, year }: { gz: string; year: number }) {
  const nav = useContext(CalendarNavContext);
  const [tip, setTip] = useState<TipPosition | null>(null);
  const timer = useRef<number | null>(null);

  const clear = () => {
    if (timer.current !== null) {
      window.clearTimeout(timer.current);
      timer.current = null;
    }
  };

  useEffect(() => () => clear(), []);

  useEffect(() => {
    if (!tip) return undefined;
    const close = () => setTip(null);
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    return () => {
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
    };
  }, [tip]);

  const show = (target: HTMLElement) => {
    clear();
    const rect = target.getBoundingClientRect();
    const above = rect.bottom + 110 > window.innerHeight;
    const left = Math.min(Math.max(8, rect.left), window.innerWidth - 236);
    const top = above ? rect.top - 6 : rect.bottom + 6;
    timer.current = window.setTimeout(() => setTip({ left, top, above }), 150);
  };

  const hide = () => {
    clear();
    setTip(null);
  };

  return (
    <>
      <button
        type="button"
        className="gz-link"
        onMouseEnter={(event) => show(event.currentTarget)}
        onMouseLeave={hide}
        onFocus={(event) => show(event.currentTarget)}
        onBlur={hide}
        onClick={() => {
          hide();
          nav?.pickGanzhi(gz, year);
        }}
        aria-label={`${gz}日，查看干支檢索`}
      >
        {gz}
      </button>
      {tip
        ? createPortal(
            <div
              className={`gz-tip${tip.above ? ' is-above' : ''}`}
              style={{ left: tip.left, top: tip.top }}
              role="tooltip"
            >
              <div className="gz-tip__head"><strong>{gz}</strong><span>干支日 · 六十日一循環</span></div>
              <p>所屬紀年　{astroYearLabel(year)}</p>
              <p className="gz-tip__hint">點擊以此干支查朔日</p>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}

export function GanzhiText({ text, year }: { text: string; year: number | null }) {
  const nav = useContext(CalendarNavContext);
  if (!nav || year === null || year < CAL_MIN_YEAR || year > CAL_MAX_YEAR) return <>{text}</>;

  const nodes: ReactNode[] = [];
  let last = 0;
  for (const match of text.matchAll(GANZHI_RE)) {
    const index = match.index ?? 0;
    const gz = match[0];
    const before = text.slice(Math.max(0, index - 2), index);
    const after = text.slice(index + 2, index + 4);
    if (index > last) nodes.push(text.slice(last, index));
    if (after.startsWith('年') || /(?:歲次|歲在|太歲)$/.test(before)) nodes.push(gz);
    else nodes.push(<GanzhiLink key={`${index}-${gz}`} gz={gz} year={year} />);
    last = index + 2;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return <>{nodes}</>;
}
