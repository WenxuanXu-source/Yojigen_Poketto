import { BookOpen, Loader2, Sun } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import ToolShell from '../../components/ToolShell';
import {
  astroYearLabel,
  CAL_MAX_YEAR,
  CAL_MIN_YEAR,
  daysInMonth,
  findShuoByGanzhi,
  formatDate,
  ganzhiIndexFromName,
  ganzhiName,
  ganzhiOfJdn,
  gregorianFromJdn,
  GREGORIAN_SWITCH_JDN,
  jdnFromGregorian,
  jdnFromJulian,
  julianFromJdn,
  lunarFromJdn,
  lunarYearMonths,
  monthName,
  type CalendarDate,
  type LunarMonth,
  type ShuoHit,
} from '../../lib/shuorun';
import { loadEventsRange, type ZztjEvent, type ZztjMeta } from '../../lib/zztj';
import { annalsForYear, qinchuForMonth, type AnnalsYear } from '../../lib/nianbiao';
import { samgukForYear } from '../../lib/samguk';
import { CHUNQIU_MAX, CHUNQIU_MIN, chunqiuForYear, chunqiuYearLabel, loadChunqiu, type ChunqiuYear } from '../../lib/chunqiu';
import {
  GUOYU_MAX,
  GUOYU_MIN,
  ZHANGUOCE_MAX,
  ZHANGUOCE_MIN,
  loadGuoyu,
  loadZhanguoce,
  xianshuoForYear,
  type XianshuoData,
  type XianshuoEntry,
} from '../../lib/xianshuo';
import { CHANGBIAN_MAX, CHANGBIAN_MIN, loadChangbianMeta, loadChangbianYear } from '../../lib/changbian';
import { YAOLU_MAX, YAOLU_MIN, loadYaoluMeta, loadYaoluYear } from '../../lib/yaolu';
import { buddhistYear, eraLabel, hijriFromJdn, japanEras, koreanEras, vietnamEras, ZH_ERA_NOTE, zhEraForYear } from '../../lib/eras';
import { searchYearNames, type YearNameHit } from '../../lib/yearNames';
import { coevalForYear, type CoevalLabel, type CoevalYear } from '../../lib/coeval';
import { CalendarNavContext, GanzhiText } from '../../components/GanzhiText';
import type { CalSource } from '../../lib/shuorun';

type Mode = 'date' | 'ganzhi' | 'year';
type CalKind = 'julian' | 'gregorian';

const EVENT_RADIUS = 30;
const GANZHI_LIST = Array.from({ length: 60 }, (_, index) => ganzhiName(index));
const SRC_NOTE: Record<CalSource, string> = {
  hzx: '秦曆·李忠林復原（存疑）',
  yin: '漢曆·陳垣殷曆（存疑）',
  tpy: '張培瑜表',
};
const SRC_SHORT: Record<CalSource, string> = { hzx: '秦復原', yin: '殷曆', tpy: '張表' };
const LUNAR_DAYS = [
  '初一', '初二', '初三', '初四', '初五', '初六', '初七', '初八', '初九', '初十',
  '十一', '十二', '十三', '十四', '十五', '十六', '十七', '十八', '十九', '二十',
  '廿一', '廿二', '廿三', '廿四', '廿五', '廿六', '廿七', '廿八', '廿九', '三十',
];

function lunarDayName(day: number): string {
  return LUNAR_DAYS[day - 1] ?? String(day);
}

function parseYear(text: string): number | null {
  const value = Number.parseInt(text, 10);
  return Number.isFinite(value) && value >= 1 && value <= CAL_MAX_YEAR ? value : null;
}

function parseQueryYear(text: string): number | null {
  const value = Number.parseInt(text, 10);
  return Number.isFinite(value) && value >= 1 && value <= 9999 ? value : null;
}

function ganzhiOfYear(astro: number): string {
  return ganzhiName(((astro - 4) % 60 + 60) % 60);
}

interface EventState {
  status: 'idle' | 'loading' | 'ready' | 'error';
  events: ZztjEvent[];
  meta: ZztjMeta | null;
  error?: string;
}

type SamgukData = NonNullable<ReturnType<typeof samgukForYear>>;

function MonthTable({ months, current, onPick }: { months: LunarMonth[]; current?: LunarMonth | null; onPick?: (month: LunarMonth) => void }) {
  return (
    <div className="shuorun-year__scroll">
      <table className="shuorun-table">
        <thead><tr><th>月</th><th>朔日干支</th><th>儒略曆</th><th>西曆</th><th>日數</th><th>來源</th></tr></thead>
        <tbody>
          {months.map((item) => (
            <tr
              key={item.start}
              className={`${current && item.start === current.start ? 'is-current' : ''}${onPick ? ' is-clickable' : ''}`}
              onClick={onPick ? () => onPick(item) : undefined}
            >
              <td>{monthName(item.m, item.leap)}</td>
              <td>{ganzhiOfJdn(item.start)}</td>
              <td>{formatDate(julianFromJdn(item.start))}</td>
              <td>{formatDate(gregorianFromJdn(item.start))}</td>
              <td>{item.days} 日</td>
              <td>{SRC_SHORT[item.source ?? 'tpy']}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function EraComparison({ year, jdn }: { year: number; jdn?: number | null }) {
  const jpHits = japanEras(year);
  const vnHits = vietnamEras(year);
  const krHits = koreanEras(year);
  const hijri = jdn == null ? null : hijriFromJdn(jdn);
  const zhEra = zhEraForYear(year);
  return (
    <div className="shuorun-card shuorun-eras">
      <div className="shuorun-year__caption">紀元對照 · {astroYearLabel(year)}<small>{jdn != null ? '回曆為表曆推算 · ' : ''}佛曆＝西曆＋543</small></div>
      <dl className="shuorun-dl">
        {zhEra ? <div><dt>中國</dt><dd><span className="shuorun-cn-era">{zhEra}</span></dd></div> : null}
        <div><dt>佛曆</dt><dd><em>{buddhistYear(year)}</em> 年</dd></div>
        {hijri ? (
          <div><dt>回曆</dt><dd><em>{hijri.y}</em> 年 {hijri.m} 月 {hijri.d} 日</dd></div>
        ) : null}
        {jpHits.length ? (
          <div>
            <dt>日本</dt>
            <dd>
              {jpHits.map((hit, index) => (
                <span key={`${hit.name}-${hit.start}`}>
                  {index > 0 ? '／' : ''}{eraLabel(hit)}<small>（{hit.monarch}）</small>
                </span>
              ))}
            </dd>
          </div>
        ) : null}
        {vnHits.length ? (
          <div>
            <dt>越南</dt>
            <dd>
              {vnHits.map((hit, index) => (
                <span key={`${hit.name}-${hit.start}`}>
                  {index > 0 ? '／' : ''}{eraLabel(hit)}<small>（{hit.monarch}）</small>
                </span>
              ))}
            </dd>
          </div>
        ) : null}
        {krHits.length ? (
          <div>
            <dt>朝鮮</dt>
            <dd>
              {krHits.map((hit, index) => (
                <span key={`${hit.name}-${hit.start}`}>
                  {index > 0 ? '／' : ''}{eraLabel(hit)}<small>（{hit.monarch}）</small>
                </span>
              ))}
            </dd>
          </div>
        ) : null}
      </dl>
    </div>
  );
}

function AnnalsCard({ annals }: { annals: AnnalsYear }) {
  return (
    <div className="shuorun-card shuorun-annals">
      <div className="shuorun-year__caption">史記{annals.tableName} · {astroYearLabel(annals.y)}{annals.gz ? `（${annals.gz}）` : ''}</div>
      <ul className="shuorun-annals__list">
        {annals.entries.map((entry) => (
          <li key={entry.state}><span>{entry.state}</span><p><GanzhiText text={entry.text} year={annals.y} /></p></li>
        ))}
      </ul>
    </div>
  );
}

function SamgukCard({ samguk }: { samguk: SamgukData }) {
  return (
    <div className="shuorun-card shuorun-annals">
      <div className="shuorun-year__caption">三國史記年表 · {astroYearLabel(samguk.y)}（{samguk.gz}）<small>金富軾 · 原文照錄</small></div>
      <ul className="shuorun-annals__list">
        {samguk.china.length ? (
          <li><span>中國</span><p><GanzhiText text={samguk.china.join(' · ')} year={samguk.y} /></p></li>
        ) : null}
        {samguk.states.map((state) => {
          if (!state.cell.length && !state.king) return null;
          const hasAccession = state.cell.some((line) => /即位|元年/.test(line));
          const detail = state.cell.join(' · ');
          const text = state.king && !hasAccession ? (detail ? `${state.king} · ${detail}` : state.king) : detail;
          return (
            <li key={state.state}>
              <span>{state.state}</span>
              <p><GanzhiText text={text} year={samguk.y} /></p>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function CoevalList({ items }: { items: CoevalLabel[] }) {
  if (!items.length) return null;
  return (
    <p className="shuorun-coeval__list">
      {items.map((item, index) => (
        <span key={`${item.label}-${index}`} className="shuorun-coeval__item">
          {item.label}
          {item.note ? <small>（{item.note}）</small> : null}
        </span>
      ))}
    </p>
  );
}

function CoevalReigns({ coeval, year }: { coeval: CoevalYear; year: number }) {
  return (
    <article className="shuorun-card shuorun-coeval">
      <div className="shuorun-card__head">
        <small>{astroYearLabel(year)} · 並立紀年<small className="shuorun-coeval__hint">中國年號、列國紀年、日本越南年號、三韓高麗朝鮮王年</small></small>
        <strong>
          {coeval.primary ? <span className="shuorun-era">{coeval.primary.label}</span> : <span className="shuorun-coeval__none">中國紀年未詳</span>}
        </strong>
      </div>
      {coeval.secondary.length ? (
        <div className="shuorun-coeval__body">
          <small className="shuorun-coeval__tag">並立</small>
          <CoevalList items={coeval.secondary} />
        </div>
      ) : null}
    </article>
  );
}

type SeriesStatus = 'idle' | 'loading' | 'ready' | 'error';

interface SeriesMeta {
  empty: number[];
  gaps: { from: number; to: number; text: string }[];
}

interface SeriesYear {
  y: number;
  e: string;
  n: string;
  s: { v: number; e: string; a: string[] }[];
}

interface SeriesLabels {
  loading: string;
  error: string;
  gap: string;
  empty: string;
}

function useAnnals(
  year: number | null,
  min: number,
  max: number,
  loadMeta: () => Promise<SeriesMeta>,
  loadYear: (y: number) => Promise<SeriesYear | null>,
) {
  const [state, setState] = useState<{ status: SeriesStatus; meta: SeriesMeta | null; data: SeriesYear | null }>({
    status: 'idle',
    meta: null,
    data: null,
  });
  useEffect(() => {
    if (year === null || year < min || year > max) {
      setState({ status: 'idle', meta: null, data: null });
      return;
    }
    let cancelled = false;
    setState((current) => ({ status: 'loading', meta: current.meta, data: null }));
    loadMeta()
      .then(async (meta) => {
        if (cancelled) return;
        setState({ status: 'loading', meta, data: null });
        if (meta.empty.includes(year)) {
          setState({ status: 'ready', meta, data: null });
          return;
        }
        const rec = await loadYear(year);
        if (cancelled) return;
        setState({ status: 'ready', meta, data: rec });
      })
      .catch(() => {
        if (!cancelled) setState({ status: 'error', meta: null, data: null });
      });
    return () => { cancelled = true; };
  }, [year, min, max, loadMeta, loadYear]);
  return state;
}

function useXianshuoYear(
  loader: () => Promise<XianshuoData>,
  min: number,
  max: number,
  mode: Mode,
  year: number | null,
): XianshuoEntry[] | null {
  const [entries, setEntries] = useState<XianshuoEntry[] | null>(null);
  useEffect(() => {
    if (mode !== 'year' || year === null || year < min || year > max) {
      setEntries(null);
      return;
    }
    let cancelled = false;
    loader()
      .then((data) => {
        if (!cancelled) setEntries(xianshuoForYear(data, year));
      })
      .catch(() => {
        if (!cancelled) setEntries(null);
      });
    return () => { cancelled = true; };
  }, [loader, min, max, mode, year]);
  return entries;
}

function AnnalsSeriesCard({ title, subtitle, year, era, data, meta, status, labels }: {
  title: string;
  subtitle: string;
  year: number;
  era: string | null;
  data: SeriesYear | null;
  meta: SeriesMeta | null;
  status: SeriesStatus;
  labels: SeriesLabels;
}) {
  const gap = meta?.gaps.find((item) => year >= item.from && year <= item.to) ?? null;
  return (
    <div className="shuorun-card shuorun-annals annals-card">
      <div className="shuorun-year__caption">{title} · {era ?? astroYearLabel(year)}<small>{subtitle}</small></div>
      {status === 'loading' ? <p className="shuorun-hint annals-gap">{labels.loading}</p> : null}
      {status === 'error' ? <p className="shuorun-hint annals-gap">{labels.error}</p> : null}
      {status === 'ready' && data ? (
        <>
          {data.n ? <p className="annals-note">{data.n}</p> : null}
          {data.s.map((seg) => (
            <details className="chunqiu-block annals-vol" key={`${seg.v}-${seg.e}`} open>
              <summary>卷{seg.v} · {seg.e}<small>{seg.a.length} 行</small></summary>
              <ChunqiuText text={seg.a.join('\n')} year={year} />
            </details>
          ))}
        </>
      ) : null}
      {status === 'ready' && !data ? (
        <p className="shuorun-hint annals-gap">{gap ? `${labels.gap}（${gap.text}）。` : labels.empty}</p>
      ) : null}
    </div>
  );
}

const CHANGBIAN_LABELS: SeriesLabels = {
  loading: '長編此年文字載入中…',
  error: '長編資料載入失敗，請稍後再試。',
  gap: '此年長編原闕',
  empty: '此年長編無存。',
};

const YAOLU_LABELS: SeriesLabels = {
  loading: '要錄此年文字載入中…',
  error: '要錄資料載入失敗，請稍後再試。',
  gap: '此年要錄原闕',
  empty: '此年要錄無存。',
};

function ChunqiuText({ text, year }: { text: string; year: number | null }) {
  return (
    <div className="chunqiu-text">
      {text.split('\n').map((line, index) => <p key={index}><GanzhiText text={line} year={year} /></p>)}
    </div>
  );
}

function ChunqiuCard({ rec }: { rec: ChunqiuYear }) {
  return (
    <div className="shuorun-card shuorun-annals chunqiu-card">
      <div className="shuorun-year__caption">春秋經傳 · {chunqiuYearLabel(rec)}<small>維基文庫原文 · 左氏經傳分列，公羊穀梁經傳合編</small></div>
      {rec.jing ? (
        <div className="chunqiu-block">
          <h4>春秋經</h4>
          <ChunqiuText text={rec.jing} year={rec.y} />
        </div>
      ) : (
        <p className="shuorun-hint">此年無經（哀公十四年獲麟後，左傳續記）。</p>
      )}
      <div className="chunqiu-block">
        <h4>左傳</h4>
        <ChunqiuText text={rec.zuo} year={rec.y} />
      </div>
      {rec.gy ? (
        <details className="chunqiu-block">
          <summary>公羊傳</summary>
          <ChunqiuText text={rec.gy} year={rec.y} />
        </details>
      ) : null}
      {rec.gl ? (
        <details className="chunqiu-block">
          <summary>穀梁傳</summary>
          <ChunqiuText text={rec.gl} year={rec.y} />
        </details>
      ) : null}
    </div>
  );
}

function XianshuoCard({ title, subtitle, entries, year }: {
  title: string;
  subtitle: string;
  entries: XianshuoEntry[];
  year: number;
}) {
  return (
    <div className="shuorun-card shuorun-annals chunqiu-card">
      <div className="shuorun-year__caption">{title} · {astroYearLabel(year)}<small>{subtitle}</small></div>
      {entries.map((entry, index) => (
        <details className="chunqiu-block annals-vol" key={`${entry.v}-${entry.t}-${index}`} open={index === 0}>
          <summary>{entry.v} · {entry.t}<small>{entry.d}</small></summary>
          <ChunqiuText text={entry.x} year={year} />
        </details>
      ))}
    </div>
  );
}

function eventAstroYear(y: string): number | null {
  if (!y) return null;
  if (y.startsWith('前')) {
    const value = Number.parseInt(y.slice(1), 10);
    return Number.isFinite(value) ? 1 - value : null;
  }
  const value = Number.parseInt(y, 10);
  return Number.isFinite(value) ? value : null;
}

function EventsPanel({ state, onRetry, scope, emptyText }: { state: EventState; onRetry: () => void; scope: 'day' | 'year'; emptyText: string }) {
  return (
    <div className="shuorun-card shuorun-events" aria-label="資治通鑑同期史事">
      <header>
        <strong><BookOpen size={14} /> 資治通鑑 · 同期史事</strong>
        <small>{state.status === 'loading' ? '載入中' : state.status === 'ready' ? `${state.events.length} 則 · ${scope === 'year' ? '全年' : '前後三十日'}` : state.status === 'error' ? '載入失敗' : '—'}</small>
      </header>
      <div className="shuorun-events__list">
        {state.status === 'error' ? (
          <div className="shuorun-events__empty">
            <p>史事資料載入失敗（{state.error}）。</p>
            <button className="button button--quiet" type="button" onClick={onRetry}><Loader2 size={14} /> 重試</button>
          </div>
        ) : state.status === 'ready' && state.events.length === 0 ? (
          <p className="shuorun-events__empty">{emptyText}</p>
        ) : (
          state.events.map((event, index) => (
            <article className="zztj-event" key={`${event.v}-${event.s}-${index}`}>
              <header>
                <span>{state.meta?.vols[event.v] ?? `卷${event.v}`}</span>
                <small>{event.era}（{event.gz}，{event.y}年）{event.ml ? ` · ${event.ml}` : ''}</small>
                {event.a ? <i className="zztj-event__approx" title="朔閏表此前未收錄，僅按紀年定位">據年</i> : null}
              </header>
              <p><GanzhiText text={event.t} year={eventAstroYear(event.y)} /></p>
            </article>
          ))
        )}
      </div>
      <footer>原文取自維基文庫《資治通鑑》，出處為卷次紀年。朔閏以研究復原曆表為準，與史籍干支偶有一二日之差。</footer>
    </div>
  );
}

function initialMode(): Mode {
  const params = new URLSearchParams(window.location.search);
  if (params.get('q')) return 'year';
  const tab = params.get('tab');
  return tab === 'year' || tab === 'ganzhi' ? tab : 'date';
}

interface InitialYearQuery {
  era: 'ce' | 'bce';
  yearText: string;
  query: string;
  hits: YearNameHit[];
  note: string;
}

function initialYearQuery(): InitialYearQuery {
  const query = typeof window === 'undefined' ? '' : (new URLSearchParams(window.location.search).get('q') ?? '').trim();
  const fallback: InitialYearQuery = {
    era: 'ce',
    yearText: String(new Date().getFullYear()),
    query,
    hits: [],
    note: '',
  };
  if (!query) return fallback;
  const result = searchYearNames(query);
  if (result.hits.length === 1 && !result.requiresPick) {
    const hit = result.hits[0];
    return {
      era: hit.year < 1 ? 'bce' : 'ce',
      yearText: String(hit.year < 1 ? 1 - hit.year : hit.year),
      query,
      hits: [],
      note: `已定位至 ${hit.label} · ${astroYearLabel(hit.year)}${hit.note ? `（${hit.note}）` : ''}。`,
    };
  }
  return { ...fallback, hits: result.hits, note: result.note };
}

const INITIAL_YEAR_QUERY = initialYearQuery();

export default function CalendarTool() {
  const [mode, setMode] = useState<Mode>(initialMode);
  const [calKind, setCalKind] = useState<CalKind>('gregorian');
  const [era, setEra] = useState<'ce' | 'bce'>('ce');
  const [yearText, setYearText] = useState(String(new Date().getFullYear()));
  const [month, setMonth] = useState(new Date().getMonth() + 1);
  const [day, setDay] = useState(new Date().getDate());
  const [gzIndex, setGzIndex] = useState(0);
  const [fromText, setFromText] = useState(String(CAL_MIN_YEAR));
  const [toText, setToText] = useState('2024');
  const [qEra, setQEra] = useState<'ce' | 'bce'>(INITIAL_YEAR_QUERY.era);
  const [qYearText, setQYearText] = useState(INITIAL_YEAR_QUERY.yearText);
  const [events, setEvents] = useState<EventState>({ status: 'idle', events: [], meta: null });
  const [retryTick, setRetryTick] = useState(0);
  const [chunqiu, setChunqiu] = useState<ChunqiuYear | null>(null);
  const [nameQuery, setNameQuery] = useState(INITIAL_YEAR_QUERY.query);
  const [nameHits, setNameHits] = useState<YearNameHit[]>(INITIAL_YEAR_QUERY.hits);
  const [nameNote, setNameNote] = useState(INITIAL_YEAR_QUERY.note);

  const parsedYear = parseYear(yearText);
  const astroYear = parsedYear === null ? null : era === 'bce' ? 1 - parsedYear : parsedYear;
  const maxDay = daysInMonth(calKind, astroYear ?? 1, month);
  const effectiveDay = Math.min(day, maxDay);

  const jdn = useMemo(() => {
    if (astroYear === null || astroYear < CAL_MIN_YEAR || astroYear > CAL_MAX_YEAR) return null;
    return calKind === 'julian' ? jdnFromJulian(astroYear, month, effectiveDay) : jdnFromGregorian(astroYear, month, effectiveDay);
  }, [astroYear, calKind, month, effectiveDay]);

  const lunar = useMemo(() => (jdn === null ? null : lunarFromJdn(jdn)), [jdn]);
  const lunarEra = lunar ? zhEraForYear(lunar.year) : null;
  const lunarCoeval = useMemo(() => (lunar ? coevalForYear(lunar.year) : null), [lunar]);

  const qParsed = parseQueryYear(qYearText);
  const qAstro = qParsed === null ? null : qEra === 'bce' ? 1 - qParsed : qParsed;
  const yearGz = qAstro === null ? '' : ganzhiOfYear(qAstro);
  const yearEra = qAstro === null ? null : zhEraForYear(qAstro);
  const yearCoeval = useMemo(() => (qAstro === null ? null : coevalForYear(qAstro)), [qAstro]);
  const yearPrimary = yearCoeval?.primary?.label ?? yearEra;
  const yearMonths = useMemo(
    () => (qAstro === null || qAstro < CAL_MIN_YEAR || qAstro > CAL_MAX_YEAR ? null : lunarYearMonths(qAstro)),
    [qAstro],
  );
  const yearAnnals = qAstro === null ? null : annalsForYear(qAstro);
  const yearSamguk = qAstro === null ? null : samgukForYear(qAstro);
  const guoyuYear = useXianshuoYear(loadGuoyu, GUOYU_MIN, GUOYU_MAX, mode, qAstro);
  const zhanguoceYear = useXianshuoYear(loadZhanguoce, ZHANGUOCE_MIN, ZHANGUOCE_MAX, mode, qAstro);
  const changbian = useAnnals(mode === 'year' ? qAstro : null, CHANGBIAN_MIN, CHANGBIAN_MAX, loadChangbianMeta, loadChangbianYear);
  const yaolu = useAnnals(mode === 'year' ? qAstro : null, YAOLU_MIN, YAOLU_MAX, loadYaoluMeta, loadYaoluYear);

  const qWindow = useMemo(() => {
    if (qAstro === null) return null;
    if (yearMonths && yearMonths.length) {
      const first = yearMonths[0];
      const last = yearMonths[yearMonths.length - 1];
      return { from: first.start, to: last.start + last.days - 1 };
    }
    return { from: jdnFromJulian(qAstro, 1, 1), to: jdnFromJulian(qAstro, 12, 31) };
  }, [qAstro, yearMonths]);

  const eventQuery = useMemo(() => {
    if (mode === 'year') {
      if (qWindow === null) return null;
      return { from: qWindow.from, to: qWindow.to };
    }
    return jdn === null ? null : { from: jdn - EVENT_RADIUS, to: jdn + EVENT_RADIUS };
  }, [mode, jdn, qWindow]);

  useEffect(() => {
    setDay((current) => Math.min(current, daysInMonth(calKind, astroYear ?? 1, month)));
  }, [calKind, astroYear, month]);

  useEffect(() => {
    if (eventQuery === null) {
      setEvents({ status: 'idle', events: [], meta: null });
      return;
    }
    let cancelled = false;
    setEvents((current) => ({ status: 'loading', events: current.events, meta: current.meta }));
    loadEventsRange(eventQuery.from, eventQuery.to)
      .then(({ meta, events: list }) => {
        if (!cancelled) setEvents({ status: 'ready', events: list, meta });
      })
      .catch((error: unknown) => {
        if (!cancelled) setEvents({ status: 'error', events: [], meta: null, error: error instanceof Error ? error.message : '載入失敗' });
      });
    return () => { cancelled = true; };
  }, [eventQuery, retryTick]);

  useEffect(() => {
    if (mode !== 'year' || qAstro === null || qAstro < CHUNQIU_MIN || qAstro > CHUNQIU_MAX) {
      setChunqiu(null);
      return;
    }
    let cancelled = false;
    loadChunqiu()
      .then((data) => {
        if (!cancelled) setChunqiu(chunqiuForYear(data, qAstro));
      })
      .catch(() => {
        if (!cancelled) setChunqiu(null);
      });
    return () => { cancelled = true; };
  }, [mode, qAstro]);

  const hits = useMemo<ShuoHit[]>(() => {
    const from = Number.parseInt(fromText, 10);
    const to = Number.parseInt(toText, 10);
    if (!Number.isFinite(from) || !Number.isFinite(to)) return [];
    return findShuoByGanzhi(gzIndex, Math.min(from, to), Math.max(from, to));
  }, [gzIndex, fromText, toText]);

  const goToday = () => {
    const todayJdn = jdnFromGregorian(new Date().getFullYear(), new Date().getMonth() + 1, new Date().getDate());
    const date = gregorianFromJdn(todayJdn);
    setCalKind('gregorian');
    setEra('ce');
    setYearText(String(date.y));
    setMonth(date.m);
    setDay(date.d);
  };

  const openJdn = (targetJdn: number) => {
    const julian = julianFromJdn(targetJdn);
    setCalKind(targetJdn >= GREGORIAN_SWITCH_JDN ? 'gregorian' : 'julian');
    setEra(julian.y > 0 ? 'ce' : 'bce');
    setYearText(String(julian.y > 0 ? julian.y : 1 - julian.y));
    setMonth(julian.m);
    setDay(julian.d);
    setMode('date');
  };

  const openHit = (hit: ShuoHit) => openJdn(hit.jdn);
  const retry = () => setRetryTick((value) => value + 1);
  const pickGanzhi = (gz: string, year: number | null) => {
    const index = ganzhiIndexFromName(gz);
    if (index < 0) return;
    setGzIndex(index);
    if (year !== null) {
      setFromText(String(Math.max(CAL_MIN_YEAR, year - 3)));
      setToText(String(Math.min(CAL_MAX_YEAR, year + 3)));
    }
    setMode('ganzhi');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const chooseNameHit = (hit: YearNameHit) => {
    setQEra(hit.year < 1 ? 'bce' : 'ce');
    setQYearText(String(hit.year < 1 ? 1 - hit.year : hit.year));
    setNameHits([]);
    setNameNote(`已定位至 ${hit.label} · ${astroYearLabel(hit.year)}${hit.note ? `（${hit.note}）` : ''}。`);
  };

  const submitNameQuery = () => {
    const result = searchYearNames(nameQuery);
    setNameHits(result.hits);
    setNameNote(result.note);
    if (result.hits.length === 1 && !result.requiresPick) chooseNameHit(result.hits[0]);
  };

  const monthEntry = lunar ? lunar.months.find((item) => jdn !== null && jdn >= item.start && jdn < item.start + item.days) ?? null : null;
  const julianDate: CalendarDate | null = jdn === null ? null : julianFromJdn(jdn);
  const gregorianDate: CalendarDate | null = jdn === null ? null : gregorianFromJdn(jdn);
  const shuoJdn = monthEntry ? monthEntry.start : null;
  const annals = lunar ? annalsForYear(lunar.year) : null;
  const qinchu = lunar ? qinchuForMonth(lunar.month >= 10 && !lunar.leap ? lunar.year - 1 : lunar.year, lunar.month, lunar.leap) : null;
  const samguk = lunar ? samgukForYear(lunar.year) : null;
  const visibleHits = hits.slice(0, 300);

  return (
    <ToolShell id="calendar" wide>
      <CalendarNavContext.Provider value={{ pickGanzhi }}>
      <div className="shuorun-tabs" role="tablist" aria-label="查詢方式">
        <button type="button" role="tab" aria-selected={mode === 'date'} className={mode === 'date' ? 'is-active' : ''} onClick={() => setMode('date')}>日期查朔閏</button>
        <button type="button" role="tab" aria-selected={mode === 'year'} className={mode === 'year' ? 'is-active' : ''} onClick={() => setMode('year')}>按年查詢</button>
        <button type="button" role="tab" aria-selected={mode === 'ganzhi'} className={mode === 'ganzhi' ? 'is-active' : ''} onClick={() => setMode('ganzhi')}>干支查日期</button>
      </div>

      {mode === 'date' ? (
        <>
          <section className="shuorun-query" aria-label="日期查詢">
            <div className="shuorun-query__row">
              <div className="segmented" role="group" aria-label="曆法">
                <button type="button" className={calKind === 'julian' ? 'is-active' : ''} onClick={() => setCalKind('julian')}>儒略曆</button>
                <button type="button" className={calKind === 'gregorian' ? 'is-active' : ''} onClick={() => setCalKind('gregorian')}>西曆</button>
              </div>
              <label className="shuorun-field">
                <span>紀元</span>
                <div className="shuorun-field__split">
                  <select value={era} onChange={(event) => setEra(event.target.value as 'ce' | 'bce')} aria-label="紀元">
                    <option value="ce">公元</option>
                    <option value="bce">公元前</option>
                  </select>
                  <input type="number" inputMode="numeric" min={1} max={era === 'bce' ? 221 : CAL_MAX_YEAR} value={yearText} onChange={(event) => setYearText(event.target.value)} aria-label="年份" />
                </div>
              </label>
              <label className="shuorun-field">
                <span>月</span>
                <select value={month} onChange={(event) => setMonth(Number(event.target.value))} aria-label="月份">
                  {Array.from({ length: 12 }, (_, index) => <option key={index + 1} value={index + 1}>{index + 1} 月</option>)}
                </select>
              </label>
              <label className="shuorun-field">
                <span>日</span>
                <select value={effectiveDay} onChange={(event) => setDay(Number(event.target.value))} aria-label="日期">
                  {Array.from({ length: maxDay }, (_, index) => <option key={index + 1} value={index + 1}>{index + 1} 日</option>)}
                </select>
              </label>
              <button className="button button--quiet" type="button" onClick={goToday}><Sun size={14} /> 今天</button>
            </div>
            <p className="shuorun-hint">儒略曆用於一五八二年以前的西方日期；西曆（格里曆）於一五八二年十月十五日啟用，此前按推算值顯示。查詢範圍：西元前221年—西元2200年。前221至前105年為古曆復原層（秦用李忠林復原、漢用陳垣所據殷曆），與出土簡牘有±1日及閏位之差，並列存疑。</p>
          </section>

          <section className="shuorun-result">
            <div className="shuorun-main">
              {lunar && julianDate && gregorianDate ? (
                <>
                  <article className="shuorun-card">
                    <div className="shuorun-card__head">
                      <small>{astroYearLabel(lunar.year)} · 中國曆 · {SRC_NOTE[lunar.source ?? 'tpy']}</small>
                      <strong>{lunarCoeval?.primary ? <span className="shuorun-era">{lunarCoeval.primary.label}</span> : null}{lunar.ganzhi}年（{lunar.zodiac}）{monthName(lunar.month, lunar.leap)}{lunarDayName(lunar.day)}</strong>
                      <CoevalList items={lunarCoeval?.secondary ?? []} />
                    </div>
                    <dl className="shuorun-dl">
                      <div><dt>儒略曆</dt><dd>{formatDate(julianDate)}</dd></div>
                      <div><dt>西曆</dt><dd>{formatDate(gregorianDate)}</dd></div>
                      <div><dt>當日干支</dt><dd><em>{ganzhiOfJdn(jdn!)}</em>日</dd></div>
                      <div>
                        <dt>本月朔日</dt>
                        <dd>
                          {monthName(lunar.month, lunar.leap)}朔 <em>{ganzhiOfJdn(shuoJdn!)}</em>日 · 儒略曆 {formatDate(julianFromJdn(shuoJdn!))}
                        </dd>
                      </div>
                      <div><dt>大小月</dt><dd>{monthEntry?.days === 30 ? '大月（30日）' : monthEntry?.days === 29 ? '小月（29日）' : `${monthEntry?.days} 日`}</dd></div>
                    </dl>
                  </article>

                  <EraComparison year={lunar.year} jdn={jdn} />

                  <div className="shuorun-card shuorun-year">
                    <div className="shuorun-year__caption">朔閏表 · {astroYearLabel(lunar.year)}{lunarEra ? <> · <span className="shuorun-era shuorun-era--caption">{lunarEra}</span></> : null}（{lunar.ganzhi}年）凡 {lunar.months.length} 月</div>
                    <MonthTable months={lunar.months} current={monthEntry} />
                  </div>

                  {annals ? <AnnalsCard annals={annals} /> : null}

                  {qinchu ? (
                    <div className="shuorun-card shuorun-annals">
                      <div className="shuorun-year__caption">史記秦楚之際月表 · {qinchu.era ? `${qinchu.era} · ` : ''}{monthName(qinchu.mIdx, qinchu.leap)}<small>{qinchu.sectionName} · 原文照錄</small></div>
                      <ul className="shuorun-annals__list">
                        {qinchu.entries.map((entry, index) => (
                          <li key={`${entry.state}-${index}`}><span>{entry.state}</span><p><GanzhiText text={entry.text} year={qinchu.y} /></p></li>
                        ))}
                      </ul>
                    </div>
                  ) : null}

                  {samguk ? <SamgukCard samguk={samguk} /> : null}

                  {events.status !== 'idle' ? <EventsPanel state={events} onRetry={retry} scope="day" emptyText="前後三十日內未檢索到《資治通鑑》史事。" /> : null}
                </>
              ) : (
                <article className="shuorun-card shuorun-outside">
                  <strong>{astroYear === null ? '請輸入有效年份' : '此日期不在朔閏表收錄範圍'}</strong>
                  <p>{astroYear === null ? '年份需為正整數，或切換公元／公元前。' : `朔閏表自西元前221年（秦王政二十六年）至西元2200年。前221至前105年為古曆復原層（秦曆、殷曆二說並列，存疑）；此範圍外可切換「按年查詢」閱覽年表與《資治通鑑》紀年史事。`}</p>
                </article>
              )}
            </div>
          </section>
        </>
      ) : mode === 'year' ? (
        <>
          <section className="shuorun-query" aria-label="按年查詢">
            <div className="shuorun-query__row">
              <label className="shuorun-field">
                <span>紀元</span>
                <div className="shuorun-field__split">
                  <select value={qEra} onChange={(event) => setQEra(event.target.value as 'ce' | 'bce')} aria-label="紀元">
                    <option value="ce">公元</option>
                    <option value="bce">公元前</option>
                  </select>
                  <input type="number" inputMode="numeric" min={1} max={qEra === 'bce' ? 9999 : CAL_MAX_YEAR} value={qYearText} onChange={(event) => setQYearText(event.target.value)} aria-label="按年查詢年份" />
                </div>
              </label>
              <span className="shuorun-count">{qAstro === null ? '—' : `${astroYearLabel(qAstro)}${yearPrimary ? ` · ${yearPrimary}` : ''}（${yearGz}年）`}</span>
            </div>
            <div className="shuorun-name">
              <div className="shuorun-name__row">
                <label className="shuorun-field shuorun-name__field">
                  <span>年號／王年</span>
                  <input
                    type="text"
                    value={nameQuery}
                    onChange={(event) => { setNameQuery(event.target.value); setNameHits([]); setNameNote(''); }}
                    onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); submitNameQuery(); } }}
                    placeholder="例：貞觀元年、天寶十四載、魯昭公元年"
                    aria-label="年號或王年查詢"
                    autoComplete="off"
                    spellCheck={false}
                  />
                </label>
                <button type="button" className="shuorun-name__go" onClick={submitNameQuery}>查年號</button>
              </div>
              {nameNote ? <p className="shuorun-hint">{nameNote}</p> : null}
              {nameHits.length ? (
                <div className="shuorun-name__hits">
                  {nameHits.map((hit) => (
                    <button type="button" key={`${hit.year}-${hit.label}`} className="shuorun-name__hit" onClick={() => chooseNameHit(hit)}>
                      <strong>{hit.label}</strong>
                      <span>{astroYearLabel(hit.year)}{hit.note ? ` · ${hit.note}` : ''}</span>
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
            <p className="shuorun-hint">按年查詢：朔閏表收錄前221年至2200年，整年諸月依序表列，點月份列可跳至該月朔日；《春秋》經傳（前722–前464）、《國語》（前779–前472）、《戰國策》（前452–前250）、《史記》年表（前841–前207）、《三國史記》年表（前57–936）、《資治通鑑》史事（前403–959）與《續資治通鑑長編》（960–1100，闕卷闕年依原書注明）與《建炎以來繫年要錄》（1127–1162）按年並列。範圍外僅列紀年、年表與史事。年號可祇書年號（貞觀）或年號紀年（貞觀元年）；王年按《春秋》魯國十二公，如魯昭公元年。</p>
          </section>

          <section className="shuorun-result">
            <div className="shuorun-main">
              {yearCoeval && qAstro !== null ? <CoevalReigns coeval={yearCoeval} year={qAstro} /> : null}

              {yearMonths ? (
                <div className="shuorun-card shuorun-year">
                  <div className="shuorun-year__caption">朔閏表 · {astroYearLabel(qAstro!)}{yearEra ? <> · <span className="shuorun-era shuorun-era--caption">{yearEra}</span></> : null}（{yearGz}年）凡 {yearMonths.length} 月<small>點月份列可跳至該月朔日</small></div>
                  <MonthTable months={yearMonths} onPick={(item) => openJdn(item.start)} />
                </div>
              ) : (
                <article className="shuorun-card shuorun-outside">
                  <strong>{qAstro === null ? '請輸入有效年份' : '此年不在朔閏表收錄範圍'}</strong>
                  <p>{qAstro === null ? '年份需為正整數，或切換公元／公元前。' : '朔閏表自西元前221年（秦王政二十六年）至西元2200年。此範圍外按年仍可查《春秋》經傳（前722–前464）、《國語》（前779–前472）、《戰國策》（前452–前250）、《史記》年表（前841–前207）、《三國史記》年表（前57–936）與《資治通鑑》史事（前403–959）。'}</p>
                </article>
              )}

              {qAstro === null ? null : <EraComparison year={qAstro} />}
              {chunqiu ? <ChunqiuCard rec={chunqiu} /> : null}
              {qAstro !== null && guoyuYear ? (
                <XianshuoCard title="國語" subtitle="維基文庫原文 · 韋昭注繫年" entries={guoyuYear} year={qAstro} />
              ) : null}
              {qAstro !== null && zhanguoceYear ? (
                <XianshuoCard title="戰國策" subtitle="維基文庫原文 · 鮑彪注、吳師道正曰繫年" entries={zhanguoceYear} year={qAstro} />
              ) : null}
              {yearAnnals ? <AnnalsCard annals={yearAnnals} /> : null}
              {yearSamguk ? <SamgukCard samguk={yearSamguk} /> : null}
              {events.status !== 'idle' ? <EventsPanel state={events} onRetry={retry} scope="year" emptyText="此年未檢索到《資治通鑑》史事（或此年不在其紀事範圍）。" /> : null}
              {qAstro !== null && changbian.status !== 'idle' ? (
                <AnnalsSeriesCard title="續資治通鑑長編" subtitle="宋李燾撰 · 四庫全書本 · 原文照錄" year={qAstro} era={yearEra} data={changbian.data} meta={changbian.meta} status={changbian.status} labels={CHANGBIAN_LABELS} />
              ) : null}
              {qAstro !== null && yaolu.status !== 'idle' ? (
                <AnnalsSeriesCard title="建炎以來繫年要錄" subtitle="宋李心傳撰 · 四庫全書本 · 原文照錄" year={qAstro} era={yearEra} data={yaolu.data} meta={yaolu.meta} status={yaolu.status} labels={YAOLU_LABELS} />
              ) : null}
            </div>
          </section>
        </>
      ) : (
        <>
          <section className="shuorun-query" aria-label="干支查詢">
            <div className="shuorun-gz-grid" role="group" aria-label="選擇朔日干支">
              {GANZHI_LIST.map((name, index) => (
                <button key={name} type="button" className={index === gzIndex ? 'is-active' : ''} onClick={() => setGzIndex(index)}>{name}</button>
              ))}
            </div>
            <div className="shuorun-query__row">
              <label className="shuorun-field">
                <span>起年（天文年，前221=−220）</span>
                <input type="number" inputMode="numeric" value={fromText} onChange={(event) => setFromText(event.target.value)} aria-label="起始年份" />
              </label>
              <label className="shuorun-field">
                <span>迄年</span>
                <input type="number" inputMode="numeric" value={toText} onChange={(event) => setToText(event.target.value)} aria-label="結束年份" />
              </label>
              <span className="shuorun-count">共 {hits.length} 個{ganzhiName(gzIndex)}日朔</span>
            </div>
          </section>

          <div className="shuorun-hits">
            {hits.length === 0 ? (
              <p className="shuorun-hits-empty">此範圍內沒有以{ganzhiName(gzIndex)}日為朔的月份。試放寬年份或改選干支。</p>
            ) : (
              visibleHits.map((hit) => (
                <button className="shuorun-hit" type="button" key={hit.jdn} onClick={() => openHit(hit)}>
                  <span className="shuorun-hit__gz">{ganzhiName(gzIndex)}朔</span>
                  <span>儒略曆 {formatDate(julianFromJdn(hit.jdn))}</span>
                  <span className="shuorun-hit__meta">西曆 {formatDate(gregorianFromJdn(hit.jdn))}</span>
                  <span className="shuorun-hit__meta">{astroYearLabel(hit.year)} {monthName(hit.month, hit.leap)} · {hit.days === 30 ? '大' : hit.days === 29 ? '小' : `${hit.days}日`}</span>
                </button>
              ))
            )}
          </div>
          {hits.length > 300 ? <p className="shuorun-hint">僅顯示前 300 筆，可收窄年份範圍。</p> : null}
          <p className="shuorun-hint">干支為六十日循環，任一日干支約每隔六十日重現；此處列出所有以此干支配為朔日的月份，點擊可跳回日期查詢。</p>
        </>
      )}
      </CalendarNavContext.Provider>

      <aside className="tool-note">
        <strong>關於朔閏表</strong>
        <p>朔閏分三層：西元前221至前105年為古曆復原層——秦依李忠林（2012）三分段四分術復原（顓頊曆系），漢高帝元年至元封六年依陳垣《二十史朔閏表》所據殷曆推算；前105年起依張培瑜《三千五百年曆日天象》（經 ytliu0/ChineseCalendar，GPL-3.0）整理。古層與出土簡牘（張家山、銀雀山等）逐月比對，干支多合而偶差一日、閏位亦有不同（殷曆閏在歲末、實曆多後九月），故秦漢之際朔閏二說並列，覽者自行斟酌。各代實行曆法與復原推算偶有差池，干支朔與史籍所記或差一二日。</p>
      </aside>
      <aside className="tool-note">
        <strong>關於史事檢索</strong>
        <p>檢索範圍為《資治通鑑》全書所紀（西元前403年至959年），原文取自維基文庫（CC BY-SA 4.0）。日期查詢檢索當日前後三十日；按年查詢檢索該中國曆年全年。下方「資治通鑑」卡列出原文、卷次與紀年；早於古曆復原層（西元前221年）的史事僅以紀年定位，標註「據年」。文中干支若在朔閏表收錄範圍內，可點擊轉查該干支朔日。</p>
      </aside>
      <aside className="tool-note">
        <strong>關於年表與月表</strong>
        <p>十二諸侯年表（前841–前477）、六國年表（前476–前207）、秦楚之際月表（前209–前202）原文取自維基文庫《史記》（CC BY-SA 4.0），列國紀年與史事照錄。年表以正月所在西曆年標年；月表二表原樣保存，「滅秦以後」各月月名依行序推定（首年正月起，餘年十月起，漢二年、五年有後九月）。日期查詢時，該日所在中國曆年若在年表範圍內，於朔閏表下方列出該年列國紀年；若在月表範圍內，另列該月屬國史事。按年查詢僅列年表。</p>
      </aside>
      <aside className="tool-note">
        <strong>關於春秋經傳</strong>
        <p>《春秋》經文（左氏本）、《左傳》、公羊傳、穀梁傳按魯國紀年彙錄，原文取自維基文庫（CC BY-SA 4.0）。經文至哀公十四年（前481）獲麟止，凡二百四十二年；左傳記事至哀公二十七年（前468），末附悼公四年（前464）一條，無經之年僅存左傳。莊公十八年、襄公二十五年維基文庫本頁為轉錄殘頁，據別本補足（異體字已歸正）。三傳經文互有異文，此據左氏本；公羊、穀梁為經傳合編。</p>
      </aside>
      <aside className="tool-note">
        <strong>關於國語與戰國策</strong>
        <p>《國語》二十一卷、《戰國策》三十三卷按年彙錄，原文取自維基文庫（CC BY-SA 4.0）。二書多記言而少紀年，今僅收注家明繫年份之章：國語用韋昭注所繫魯公、周王紀年，戰國策用鮑彪注、吳師道正曰及《大事記》所繫紀年，換算西曆後列於該年。無明確紀年者不強入，寧闕勿誤；注文與異說不錄，僅存本文。楊寬《戰國史料編年輯證》為現代著作，未有可靠且可自由使用之本地文本，暫未列入。</p>
      </aside>
      <aside className="tool-note">
        <strong>關於三國史記年表</strong>
        <p>《三國史記》卷二十九至三十一 年表（金富軾，1145）原文取自維基文庫（CC BY-SA 4.0），自西元前57年（新羅赫居世即位、漢五鳳元年）至936年，逐年並列中國、新羅、高句麗、百濟紀年。新羅五十六王、高句麗二十八王、百濟三十王依次表列（百濟末年扶餘豐在位一年，表未別列）；各欄文字照錄，百濟欄於亡國後所記後百濟等事亦依原文保留。干支依表逐年核校。《三國遺事》五卷已存本地語料，其記事上溯檀君，多屬神話紀年，未按年表列。</p>
      </aside>
      <aside className="tool-note">
        <strong>關於續資治通鑑長編</strong>
        <p>《續資治通鑑長編》五百二十卷（宋李燾撰）記事自建隆元年（960）至元符三年（1100），原文取自維基文庫四庫全書本（卷一、卷二十五及八十八卷兼用加標點轉錄本，CC BY-SA 4.0）。今存五百一十四卷，卷一百四十一、一百八十、三百二、三百五十九、三百六十六、三百八十三原缺；卷二百十、四百八十五注原本並闕（治平四年四月至熙寧三年三月、元祐八年七月至紹聖四年三月），故熙寧元年、二年及紹聖元年至三年無文。徽宗朝（1101–1127）不在此本。四庫本罕用字依維基文庫 SKchar 表轉錄，無對應者作「□」；文中夾注以小字原樣並列。</p>
      </aside>
      <aside className="tool-note">
        <strong>關於建炎以來繫年要錄</strong>
        <p>《建炎以來繫年要錄》二百卷（宋李心傳撰）記事自建炎元年（1127）至紹興三十二年（1162）高宗禪位，原文取自維基文庫四庫全書本（卷一至卷一六五兼用加標點轉錄本；卷二百標點本僅存一行，據四庫本，CC BY-SA 4.0）。全書二百卷俱存，按年無闕。卷一百三十九原題「紹興十有三年」，據卷首歲次辛酉及前後卷次正為紹興十一年，逕改。四庫本罕用字依維基文庫 SKchar、SKchar2 表轉為通用字或異體字，無對應者作「□」；卷二百末金人地名考證及寶祐刊記不屬編年正文，未錄。</p>
      </aside>
      <aside className="tool-note">
        <strong>關於中國年號</strong>
        <p>{ZH_ERA_NOTE}年號自秦王政二十六年（前221）至清宣統三年（1911）逐年標於干支之前；秦漢以前十月為歲首，年號亦隨歲首換年。遼、金、西夏等並立政權未列。</p>
      </aside>
      <aside className="tool-note">
        <strong>關於並立紀年</strong>
        <p>按年與按日卡片上方以楷體大字列主紀年：秦漢以後取中國年號；秦漢以前無年號，取周王紀年，周亡後取秦君紀年。其下以中號楷體列同時並立之紀年，次序為中國列國與並立政權、日本、越南、朝鮮半島：《史記》十二諸侯年表、六國年表逐年列國紀年，三國兩晉南北朝、遼金元、南明等並立政權年號，日本年號（無年號者書大王、天皇在位年），越南年號，以及《三國史記》年表之高句麗、百濟、新羅（668年後稱統一新羅）王年、高麗王年、朝鮮（1897年後稱大韓帝國）王年。君主稱謂用諡號、廟號，不加名諱；一歲兩君並立者並書。年表原文有紀年者書紀年，紀年未詳者書在位君主；跨國注記與敘事文字不強作紀年，寧闕勿誤。干支紀年（如「歲在甲子」）不重複列為並立紀年。史料正文中屬朔閏表收錄範圍（前221–2200）之干支日，點擊可轉查該干支朔日，懸停示其紀年。</p>
      </aside>
      <aside className="tool-note">
        <strong>關於紀元對照</strong>
        <p>佛曆（南傳佛滅紀元）＝西曆＋543，西元前221年為佛曆323年。回曆依表曆（civil tabular，三十年十一閏）自儒略曆622年7月16日紀元元日推算，為曆算值，與觀月定朔之教曆或差一日；按年查詢不繫日，故不列回曆。日本年號自大化元年（645）至令和，凡二百四十八個（含南北朝並立，分裂期並列顯示），按改元西曆年對齊；明治五年以前行舊曆，改元月日僅取年級。越南年號自天德元年（544）至保大二十年（1945），凡一百五十二個（未及使用者不列），亦按改元西曆年對齊。日、越、朝鮮年號表據維基百科（CC BY-SA 4.0）整理；朝鮮僅列大韓帝國建陽（1896–1897）、光武（1897–1907）、隆熙（1907–1910）三號。</p>
      </aside>
    </ToolShell>
  );
}
