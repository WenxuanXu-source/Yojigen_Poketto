import { BookOpen, ScrollText } from 'lucide-react';
import { useMemo, useState } from 'react';
import ToolShell from '../../components/ToolShell';
import YinliCampaigns from './YinliCampaigns';
import inscriptionsData from '../../data/yinli_inscriptions.json';
import { daysInMonth, formatDate, ganzhiName, gregorianFromJdn, jdnFromGregorian, jdnFromJulian, julianFromJdn } from '../../lib/shuorun';
import {
  DONG_REIGNS,
  DUANDAI_REIGNS,
  YINLI_EARLIEST_BCE,
  YINLI_EPOCH_JDN,
  YINLI_LATEST_BCE,
  bceLabel,
  dayForGanzhi,
  findGanzhiInReign,
  findShuoByGanzhi,
  monthName,
  reignById,
  reignForBce,
  reignYearLabel,
  reignsOf,
  resolveInscriptionDate,
  wangnianMonths,
  yinliFromJdn,
  yinliYearMonths,
  type Chronology,
  type Reign,
  type YinliMonth,
} from '../../lib/yinli';

type Mode = 'date' | 'year' | 'ganzhi' | 'records' | 'campaigns' | 'about';
type CalKind = 'julian' | 'gregorian';

interface RecordEntry {
  id: string;
  name: string;
  kind: string;
  label: string;
  reignId: string;
  wangnian: number | null;
  month: number | null;
  ganzhi: string;
  text: string;
  chars?: number;
  collection: string;
  note?: string;
  source?: string;
  dongReading?: string;
  modernReading?: string;
}

const GANZHI_LIST = Array.from({ length: 60 }, (_, index) => ganzhiName(index));
const DAY_NAMES = [
  '初一', '初二', '初三', '初四', '初五', '初六', '初七', '初八', '初九', '初十',
  '十一', '十二', '十三', '十四', '十五', '十六', '十七', '十八', '十九', '二十',
  '廿一', '廿二', '廿三', '廿四', '廿五', '廿六', '廿七', '廿八', '廿九', '三十',
];
const BRONZES = inscriptionsData.bronzes as RecordEntry[];
const ORACLES = inscriptionsData.oracles as RecordEntry[];
const SOURCES = inscriptionsData.sources as { label: string; note: string }[];

const ANCHORS: { label: string; chronology: Chronology; reignId: string; wangnian: number }[] = [
  { label: '武丁廿九 · 庚申月食', chronology: 'dong', reignId: 'wuding', wangnian: 29 },
  { label: '帝辛二祀 · 二祀卣', chronology: 'dong', reignId: 'dixin', wangnian: 2 },
  { label: '帝辛四祀 · 四祀卣', chronology: 'dong', reignId: 'dixin', wangnian: 4 },
  { label: '帝辛六祀 · 六祀卣', chronology: 'dong', reignId: 'dixin', wangnian: 6 },
  { label: '帝辛十祀 · 征人方', chronology: 'dong', reignId: 'dixin', wangnian: 10 },
  { label: '帝辛十五祀 · 小臣艅', chronology: 'dong', reignId: 'dixin', wangnian: 15 },
  { label: '帝辛十祀 · 斷代工程', chronology: 'duandai', reignId: 'dixin', wangnian: 10 },
];

function dayName(day: number): string {
  return DAY_NAMES[day - 1] ?? `第${day}日`;
}

function chronologyLabel(chronology: Chronology): string {
  return chronology === 'dong' ? '董作賓《殷曆譜》' : '夏商周斷代工程';
}

function otherChronology(chronology: Chronology): Chronology {
  return chronology === 'dong' ? 'duandai' : 'dong';
}

function kingLabel(chronology: Chronology, bce: number): string {
  const hit = reignForBce(chronology, bce);
  if (!hit) return '年表未及';
  if (hit.reign.block) return `${hit.reign.name}（${bceLabel(hit.reign.start)}—${bceLabel(hit.reign.end)}）`;
  return `${hit.reign.name}${reignYearLabel(hit.wangnian ?? 1)}`;
}

function MonthTable({ months, current, onPick }: { months: YinliMonth[]; current?: YinliMonth | null; onPick?: (month: YinliMonth) => void }) {
  return (
    <div className="shuorun-year__scroll">
      <table className="shuorun-table">
        <thead><tr><th>月</th><th>月建</th><th>朔日干支</th><th>中氣</th><th>儒略曆</th><th>西曆</th><th>日數</th></tr></thead>
        <tbody>
          {months.map((item) => (
            <tr
              key={item.start}
              className={`${current && item.start === current.start ? 'is-current' : ''}${onPick ? ' is-clickable' : ''}`}
              onClick={onPick ? () => onPick(item) : undefined}
            >
              <td>{monthName(item.m, item.leap)}</td>
              <td>{item.monthBuild}</td>
              <td>{item.ganzhi}</td>
              <td>{item.zhongqi ?? '—'}</td>
              <td>{formatDate(item.julian)}</td>
              <td>{formatDate(item.gregorian)}</td>
              <td>{item.days} 日</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ReignTable({ reigns, title, note }: { reigns: Reign[]; title: string; note: string }) {
  return (
    <div className="shuorun-card">
      <div className="shuorun-year__caption">{title}<small>{note}</small></div>
      <div className="shuorun-year__scroll">
        <table className="shuorun-table yinli-compact">
          <thead><tr><th>王</th><th>即位</th><th>訖</th><th>年數</th></tr></thead>
          <tbody>
            {reigns.map((reign) => (
              <tr key={reign.id}>
                <td>{reign.name}{reign.block ? '（合）' : ''}</td>
                <td>{bceLabel(reign.start)}</td>
                <td>{bceLabel(reign.end)}</td>
                <td>{reign.years}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function RecordCard({ record, chronology }: { record: RecordEntry; chronology: Chronology }) {
  const isOracle = record.kind === 'eclipse';
  const resolved = record.wangnian == null ? null : resolveInscriptionDate(chronology, record.reignId, record.wangnian, record.month ?? undefined, record.ganzhi);
  const reign = reignById(chronology, record.reignId);
  const yearMonths = record.wangnian == null ? [] : yinliYearMonths(reign ? reign.start - (record.wangnian - 1) : 0);
  const occurrences = record.wangnian == null ? [] : findGanzhiInReign(chronology, record.reignId, undefined, record.ganzhi).filter((hit) => hit.wangnian === record.wangnian);
  const alternatives = resolved?.month && resolved.day === null
    ? yearMonths.flatMap((month) => {
        if (month.start === resolved.month!.start) return [];
        const day = dayForGanzhi(month, record.ganzhi);
        return day === null ? [] : [{ month, day }];
      })
    : [];
  return (
    <article className="shuorun-card yinli-record">
      <div className="yinli-record__head">
        <div>
          <span className="yinli-badge">{record.label}</span>
          <strong>{record.name}</strong>
        </div>
        <small>{record.collection}</small>
      </div>
      <p className="yinli-record__date">
        {record.wangnian == null
          ? `${reign?.name ?? ''}期（王年未定）`
          : `${reign?.name ?? ''}${reignYearLabel(record.wangnian)}`}
        {record.month == null ? '' : ` · ${monthName(record.month, false)}`}
        {' · '}<em>{record.ganzhi}</em>日
        {record.chars ? ` · 銘${record.chars}字` : ''}
      </p>
      <blockquote className="yinli-record__text">{record.text}</blockquote>

      {isOracle ? (
        <dl className="shuorun-dl yinli-record__readings">
          {record.dongReading ? <div><dt>董說</dt><dd>{record.dongReading}</dd></div> : null}
          {record.modernReading ? <div><dt>今考</dt><dd>{record.modernReading}</dd></div> : null}
        </dl>
      ) : resolved ? (
        <div className="yinli-record__calc">
          {resolved.day !== null && resolved.julian ? (
            <p>
              <strong>{chronologyLabel(chronology)}復原：</strong>
              {bceLabel(resolved.bce)}{resolved.month ? `${monthName(resolved.month.m, resolved.month.leap)}` : ''}
              {dayName(resolved.day)}（{resolved.ganzhi}日）＝ 儒略曆 {formatDate(resolved.julian)}
              {resolved.month ? ` · 該月${resolved.month.ganzhi}朔，第${resolved.day}日` : ''}
            </p>
          ) : resolved.month ? (
            <>
              <p className="yinli-warn">
                <strong>四分術復原：</strong>此年{monthName(resolved.month.m, resolved.month.leap)}
                （{resolved.month.ganzhi}朔，{resolved.month.days}日）無{record.ganzhi}日，不強配。
                {alternatives.length ? `是年${alternatives.map((item) => `${monthName(item.month.m, item.month.leap)}${record.ganzhi}（${dayName(item.day)}）`).join('、')}。` : ''}
              </p>
              <p className="shuorun-hint">此類月序差異多因董氏中晚期改用年中置閏，本工具統一採年終置閏；銘文月序仍照錄，不作挪移。</p>
            </>
          ) : (
            <p>
              <strong>銘無月名：</strong>僅可繫於{reign?.name ?? ''}{record.wangnian == null ? '' : reignYearLabel(record.wangnian)}；
              {occurrences.length
                ? `是年${record.ganzhi}日見於${occurrences.slice(0, 4).map((hit) => `${monthName(hit.month.m, hit.month.leap)}${dayName(hit.day)}（${formatDate(hit.julian)}）`).join('、')}。`
                : `是年未檢得${record.ganzhi}日。`}
            </p>
          )}
        </div>
      ) : null}

      {record.note ? <p className="yinli-record__note">{record.note}</p> : null}
      {record.source ? <p className="yinli-record__source">著錄：{record.source}</p> : null}
    </article>
  );
}

export default function YinliTool() {
  const [mode, setMode] = useState<Mode>('date');

  const [calKind, setCalKind] = useState<CalKind>('julian');
  const [bceText, setBceText] = useState('1311');
  const [month, setMonth] = useState(1);
  const [day, setDay] = useState(20);

  const [chronology, setChronology] = useState<Chronology>('dong');
  const [reignId, setReignId] = useState('wuding');
  const [wangnian, setWangnian] = useState(29);

  const [gzIndex, setGzIndex] = useState(0);
  const [gzChronology, setGzChronology] = useState<Chronology>('dong');
  const [gzReignId, setGzReignId] = useState('dixin');
  const [gzWangnian, setGzWangnian] = useState(2);
  const [gzMonth, setGzMonth] = useState(0);
  const [fromBceText, setFromBceText] = useState(String(YINLI_EARLIEST_BCE));
  const [toBceText, setToBceText] = useState(String(YINLI_LATEST_BCE));

  const [recordChronology, setRecordChronology] = useState<Chronology>('dong');

  const parsedBce = Number.parseInt(bceText, 10);
  const bce = Number.isFinite(parsedBce) && parsedBce >= YINLI_LATEST_BCE && parsedBce <= YINLI_EARLIEST_BCE ? parsedBce : null;
  const astro = bce === null ? null : 1 - bce;
  const maxDay = daysInMonth(calKind, astro ?? -1310, month);
  const effectiveDay = Math.min(day, maxDay);
  const jdn = useMemo(() => {
    if (astro === null) return null;
    return calKind === 'julian' ? jdnFromJulian(astro, month, effectiveDay) : jdnFromGregorian(astro, month, effectiveDay);
  }, [astro, calKind, month, effectiveDay]);
  const yin = useMemo(() => (jdn === null ? null : yinliFromJdn(jdn)), [jdn]);

  const reign = reignById(chronology, reignId) ?? reignsOf(chronology)[0];
  const effectiveWangnian = Math.min(Math.max(wangnian, 1), reign.years);
  const yearResult = wangnianMonths(chronology, reign.id, effectiveWangnian);
  const yearOther = yearResult ? reignForBce(otherChronology(chronology), yearResult.bce) : null;

  const gz = ganzhiName(gzIndex);
  const gzReign = reignById(gzChronology, gzReignId) ?? reignsOf(gzChronology)[0];
  const gzEffectiveWangnian = Math.min(Math.max(gzWangnian, 1), gzReign.years);
  const gzYear = wangnianMonths(gzChronology, gzReign.id, gzEffectiveWangnian);
  const gzDayHits = gzYear
    ? gzYear.months.flatMap((item) => {
        if (gzMonth !== 0 && item.m !== gzMonth) return [];
        const hitDay = dayForGanzhi(item, gz);
        if (hitDay === null) return [];
        const hitJdn = item.start + hitDay - 1;
        return [{ month: item, day: hitDay, jdn: hitJdn }];
      })
    : [];
  const gzReignHits = useMemo(
    () => findGanzhiInReign(gzChronology, gzReign.id, gzMonth === 0 ? undefined : gzMonth, gz).slice(0, 60),
    [gzChronology, gzReign.id, gzMonth, gz],
  );
  const shuoHits = useMemo(() => {
    const from = Number.parseInt(fromBceText, 10);
    const to = Number.parseInt(toBceText, 10);
    if (!Number.isFinite(from) || !Number.isFinite(to)) return [];
    return findShuoByGanzhi(gzIndex, Math.max(from, to), Math.min(from, to));
  }, [gzIndex, fromBceText, toBceText]);

  const switchChronology = (next: Chronology) => {
    setChronology(next);
    const list = reignsOf(next);
    const picked = list.find((item) => item.id === reignId) ?? list[0];
    setReignId(picked.id);
    setWangnian((current) => Math.min(Math.max(current, 1), picked.years));
  };

  const pickReign = (id: string) => {
    setReignId(id);
    const picked = reignById(chronology, id);
    if (picked) setWangnian((current) => Math.min(Math.max(current, 1), picked.years));
  };

  const pickAnchor = (anchor: (typeof ANCHORS)[number]) => {
    setChronology(anchor.chronology);
    setReignId(anchor.reignId);
    setWangnian(anchor.wangnian);
    setMode('year');
  };

  const openJdn = (targetJdn: number) => {
    const julian = julianFromJdn(targetJdn);
    setCalKind('julian');
    setBceText(String(1 - julian.y));
    setMonth(julian.m);
    setDay(julian.d);
    setMode('date');
  };

  const pickMonth = (item: YinliMonth) => openJdn(item.start);

  return (
    <ToolShell id="yinli" wide>
      <div className="shuorun-tabs yinli-tabs" role="tablist" aria-label="殷曆譜查詢方式">
        <button type="button" role="tab" aria-selected={mode === 'date'} className={mode === 'date' ? 'is-active' : ''} onClick={() => setMode('date')}>日期查殷曆</button>
        <button type="button" role="tab" aria-selected={mode === 'year'} className={mode === 'year' ? 'is-active' : ''} onClick={() => setMode('year')}>王年查月朔</button>
        <button type="button" role="tab" aria-selected={mode === 'ganzhi'} className={mode === 'ganzhi' ? 'is-active' : ''} onClick={() => setMode('ganzhi')}>干支查日</button>
        <button type="button" role="tab" aria-selected={mode === 'records'} className={mode === 'records' ? 'is-active' : ''} onClick={() => setMode('records')}>文獻日譜</button>
        <button type="button" role="tab" aria-selected={mode === 'campaigns'} className={mode === 'campaigns' ? 'is-active' : ''} onClick={() => setMode('campaigns')}>征伐日譜</button>
        <button type="button" role="tab" aria-selected={mode === 'about'} className={mode === 'about' ? 'is-active' : ''} onClick={() => setMode('about')}>周祭與說明</button>
      </div>

      {mode === 'date' ? (
        <>
          <section className="shuorun-query" aria-label="日期查殷曆">
            <div className="shuorun-query__row">
              <div className="segmented" role="group" aria-label="曆法">
                <button type="button" className={calKind === 'julian' ? 'is-active' : ''} onClick={() => setCalKind('julian')}>儒略曆</button>
                <button type="button" className={calKind === 'gregorian' ? 'is-active' : ''} onClick={() => setCalKind('gregorian')}>西曆</button>
              </div>
              <label className="shuorun-field">
                <span>西元前（年）</span>
                <input type="number" inputMode="numeric" min={YINLI_LATEST_BCE} max={YINLI_EARLIEST_BCE} value={bceText} onChange={(event) => setBceText(event.target.value)} aria-label="西元前年份" />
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
              <button type="button" className="button button--quiet" onClick={() => { setCalKind('julian'); setBceText('1311'); setMonth(11); setDay(24); }}>庚申月食（董說）</button>
            </div>
            <p className="shuorun-hint">輸入西元前年份（正整數，前1311年作「1311」）。古四分術以建丑之正月為歲首：正月含大寒，十二月含冬至；年終置閏，故有十三月。收錄範圍：前{YINLI_EARLIEST_BCE}年至前{YINLI_LATEST_BCE}年。</p>
          </section>

          <section className="shuorun-result">
            <div className="shuorun-main">
              {yin ? (
                <>
                  <article className="shuorun-card">
                    <div className="shuorun-card__head">
                      <small>{calKind === 'julian' ? '儒略曆' : '西曆'} {bceLabel(yin.bce)} · 古四分術復原</small>
                      <strong>{bceLabel(yin.bce)}{monthName(yin.month.m, yin.month.leap)}{dayName(yin.day)}<span className="yinli-strong-gz">{yin.ganzhi}日</span></strong>
                    </div>
                    <dl className="shuorun-dl">
                      <div><dt>王年（董譜）</dt><dd>{kingLabel('dong', yin.bce)}</dd></div>
                      <div><dt>王年（斷代）</dt><dd>{kingLabel('duandai', yin.bce)}</dd></div>
                      <div><dt>月建</dt><dd>{yin.month.monthBuild}月 · {yin.month.leap ? '閏月無中氣' : `中氣${yin.month.zhongqi}`}</dd></div>
                      <div><dt>朔日</dt><dd>{monthName(yin.month.m, yin.month.leap)}朔 <em>{yin.month.ganzhi}</em> · 儒略曆 {formatDate(yin.month.julian)}</dd></div>
                      <div><dt>大小月</dt><dd>{yin.month.days === 30 ? '大月（30日）' : '小月（29日）'} · 本月第 {yin.day} 日</dd></div>
                      <div><dt>西曆</dt><dd>{formatDate(gregorianFromJdn(jdn!))}</dd></div>
                    </dl>
                    {calKind === 'julian' && bce === 1311 && month === 11 && effectiveDay === 24 ? (
                      <p className="yinli-note">董作賓《殷曆譜》定庚申月食於前1311年11月24日；四分術推排是日辛酉，前一日（11月23日）庚申。此一日之差，正可見復原曆與董氏月譜之異。</p>
                    ) : null}
                  </article>
                  <div className="shuorun-card shuorun-year">
                    <div className="shuorun-year__caption">{bceLabel(yin.bce)}殷曆 · 凡 {yin.months.length} 月<small>點月份列可跳至該月朔日</small></div>
                    <MonthTable months={yin.months} current={yin.month} onPick={pickMonth} />
                  </div>
                </>
              ) : (
                <article className="shuorun-card shuorun-outside">
                  <strong>{bce === null ? '請輸入有效年份' : '此日期不在殷曆譜收錄範圍'}</strong>
                  <p>殷曆譜收錄西元前{YINLI_EARLIEST_BCE}年至前{YINLI_LATEST_BCE}年；年份需為正整數。古四分術為復原曆，與出土卜辭月朔可有一日之差。</p>
                </article>
              )}
            </div>
            <aside className="tool-note yinli-side">
              <strong>四分術曆元</strong>
              <p>前1567年12月21日（儒略曆）甲子朔旦冬至，儒略日 {YINLI_EPOCH_JDN.toLocaleString('en-US')}。歲實365¼日，朔策29又499/940日，十九年七閏。此為漢代所傳古曆，董作賓用以推排殷代月朔。</p>
            </aside>
          </section>
        </>
      ) : mode === 'year' ? (
        <>
          <section className="shuorun-query" aria-label="王年查月朔">
            <div className="shuorun-query__row">
              <div className="segmented" role="group" aria-label="王年譜">
                <button type="button" className={chronology === 'dong' ? 'is-active' : ''} onClick={() => switchChronology('dong')}>董作賓譜</button>
                <button type="button" className={chronology === 'duandai' ? 'is-active' : ''} onClick={() => switchChronology('duandai')}>斷代工程</button>
              </div>
              <label className="shuorun-field">
                <span>王</span>
                <select value={reign.id} onChange={(event) => pickReign(event.target.value)} aria-label="商王">
                  {reignsOf(chronology).map((item) => <option key={item.id} value={item.id}>{item.name}{item.block ? '（合）' : ''}</option>)}
                </select>
              </label>
              <label className="shuorun-field">
                <span>王年</span>
                <select value={effectiveWangnian} onChange={(event) => setWangnian(Number(event.target.value))} aria-label="王年">
                  {Array.from({ length: reign.years }, (_, index) => <option key={index + 1} value={index + 1}>{index + 1} 年</option>)}
                </select>
              </label>
              <span className="shuorun-count">{chronologyLabel(chronology)} · {reign.name}{reign.block ? '' : reignYearLabel(effectiveWangnian)}</span>
            </div>
            <div className="yinli-quick" role="group" aria-label="常用曆日">
              {ANCHORS.map((anchor) => (
                <button key={`${anchor.chronology}-${anchor.reignId}-${anchor.wangnian}`} type="button" className="button button--quiet" onClick={() => pickAnchor(anchor)}>{anchor.label}</button>
              ))}
            </div>
            {reign.note ? <p className="shuorun-hint">{reign.note}</p> : null}
            <p className="shuorun-hint">王年以即位次年改元計：王年＝即位年－西曆年＋1。斷代工程將盤庚至小乙、祖庚至康丁各合為一段，段內不分王年；董譜則逐王分列。兩譜並列，不改原文。</p>
          </section>

          <section className="shuorun-result">
            <div className="shuorun-main">
              {reign.block ? (
                <article className="shuorun-card shuorun-outside">
                  <strong>{reign.name}為合段</strong>
                  <p>{reign.note ?? '斷代工程未細分此段諸王。'} 請切換「董作賓譜」查詢單一王年，或於「文獻日譜」查看此段器物。</p>
                </article>
              ) : yearResult ? (
                <>
                  <article className="shuorun-card">
                    <div className="shuorun-card__head">
                      <small>{chronologyLabel(chronology)} · {reignYearLabel(yearResult.wangnian)}</small>
                      <strong>{bceLabel(yearResult.bce)}（{yearGanzhiLabel(yearResult.bce)}）凡 {yearResult.months.length} 月</strong>
                    </div>
                    <dl className="shuorun-dl">
                      <div><dt>相當王年（另譜）</dt><dd>{yearOther ? (yearOther.reign.block ? `${yearOther.reign.name}（合段 ${bceLabel(yearOther.reign.start)}—${bceLabel(yearOther.reign.end)}）` : `${yearOther.reign.name}${reignYearLabel(yearOther.wangnian ?? 1)}`) : `${chronologyLabel(otherChronology(chronology))}未及此年`}</dd></div>
                      <div><dt>歲首</dt><dd>{bceLabel(yearResult.bce)}正月朔 {yearResult.months[0]?.ganzhi} · 儒略曆 {yearResult.months[0] ? formatDate(yearResult.months[0].julian) : '—'}</dd></div>
                      <div><dt>置閏</dt><dd>{yearResult.months.length === 13 ? '本年有十三月（年終置閏）' : '本年十二月，無閏'}</dd></div>
                    </dl>
                  </article>
                  <div className="shuorun-card shuorun-year">
                    <div className="shuorun-year__caption">{reign.name}{reignYearLabel(yearResult.wangnian)}月朔表 · {bceLabel(yearResult.bce)}<small>點月份列可跳至該月朔日</small></div>
                    <MonthTable months={yearResult.months} onPick={pickMonth} />
                  </div>
                </>
              ) : (
                <article className="shuorun-card shuorun-outside">
                  <strong>此王年無月朔可列</strong>
                  <p>請確認王年是否在該王在位年數之內。</p>
                </article>
              )}
            </div>
            <aside className="tool-note yinli-side">
              <strong>董譜要點</strong>
              <p>盤庚十四年遷殷（前1385），至帝辛六十四年（前1111）亡，凡二百七十五年。董氏定武乙僅四年，與《竹書紀年》三十五年異；帝辛六十四年亦與斷代工程三十年說相去甚遠。兩譜並列，覽者自行斟酌。</p>
            </aside>
          </section>
        </>
      ) : mode === 'ganzhi' ? (
        <>
          <section className="shuorun-query" aria-label="干支查日">
            <div className="shuorun-gz-grid" role="group" aria-label="選擇日干支">
              {GANZHI_LIST.map((name, index) => (
                <button key={name} type="button" className={index === gzIndex ? 'is-active' : ''} onClick={() => setGzIndex(index)}>{name}</button>
              ))}
            </div>
            <div className="shuorun-query__row">
              <label className="shuorun-field">
                <span>王年譜</span>
                <select value={gzChronology} onChange={(event) => { const next = event.target.value as Chronology; setGzChronology(next); const list = reignsOf(next); const picked = list.find((item) => item.id === gzReignId) ?? list[0]; setGzReignId(picked.id); setGzWangnian((current) => Math.min(current, picked.years)); }} aria-label="干支查詢王年譜">
                  <option value="dong">董作賓譜</option>
                  <option value="duandai">斷代工程</option>
                </select>
              </label>
              <label className="shuorun-field">
                <span>王</span>
                <select value={gzReign.id} onChange={(event) => { setGzReignId(event.target.value); const picked = reignById(gzChronology, event.target.value); if (picked) setGzWangnian((current) => Math.min(current, picked.years)); }} aria-label="干支查詢商王">
                  {reignsOf(gzChronology).map((item) => <option key={item.id} value={item.id}>{item.name}{item.block ? '（合）' : ''}</option>)}
                </select>
              </label>
              <label className="shuorun-field">
                <span>王年</span>
                <select value={gzEffectiveWangnian} onChange={(event) => setGzWangnian(Number(event.target.value))} aria-label="干支查詢王年">
                  {Array.from({ length: gzReign.years }, (_, index) => <option key={index + 1} value={index + 1}>{index + 1} 年</option>)}
                </select>
              </label>
              <label className="shuorun-field">
                <span>月</span>
                <select value={gzMonth} onChange={(event) => setGzMonth(Number(event.target.value))} aria-label="干支查詢月份">
                  <option value={0}>不限</option>
                  {Array.from({ length: 12 }, (_, index) => <option key={index + 1} value={index + 1}>{index + 1} 月</option>)}
                </select>
              </label>
            </div>
            <p className="shuorun-hint">先選干支，再指定王、王年與月；列出該月（或全年）中所有此干支日。金文、卜辭的曆日可用此逐條覆核。</p>
          </section>

          <section className="shuorun-result">
            <div className="shuorun-main">
              <div className="shuorun-card">
                <div className="shuorun-year__caption">{gzReign.name}{reignYearLabel(gzEffectiveWangnian)} · {ganzhiName(gzIndex)}日<small>{chronologyLabel(gzChronology)} · {gzDayHits.length} 筆</small></div>
                {gzDayHits.length ? (
                  <div className="yinli-hit-list">
                    {gzDayHits.map((hit) => (
                      <button key={hit.jdn} type="button" className="shuorun-hit" onClick={() => openJdn(hit.jdn)}>
                        <span className="shuorun-hit__gz">{hit.month.ganzhi}朔</span>
                        <span>{monthName(hit.month.m, hit.month.leap)}{dayName(hit.day)}（{ganzhiName(gzIndex)}）</span>
                        <span className="shuorun-hit__meta">儒略曆 {formatDate(julianFromJdn(hit.jdn))}</span>
                        <span className="shuorun-hit__meta">西曆 {formatDate(gregorianFromJdn(hit.jdn))}</span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="shuorun-hits-empty">此王年{gzMonth === 0 ? '' : `${gzMonth}月`}無{ganzhiName(gzIndex)}日。可改選「不限」或切換王年譜。</p>
                )}
              </div>

              <div className="shuorun-card">
                <div className="shuorun-year__caption">全王期候選 · {gzReign.name}<small>{gzMonth === 0 ? '不限月' : `${gzMonth}月`} · 共 {gzReignHits.length} 筆（最多列 60）</small></div>
                {gzReignHits.length ? (
                  <div className="yinli-hit-list">
                    {gzReignHits.map((hit) => (
                      <button key={`${hit.wangnian}-${hit.month.start}-${hit.day}`} type="button" className="shuorun-hit" onClick={() => openJdn(hit.jdn)}>
                        <span className="shuorun-hit__gz">{reignYearLabel(hit.wangnian)}</span>
                        <span>{monthName(hit.month.m, hit.month.leap)}{dayName(hit.day)} · {hit.month.ganzhi}朔</span>
                        <span className="shuorun-hit__meta">{bceLabel(hit.bce)} · 儒略曆 {formatDate(hit.julian)}</span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="shuorun-hits-empty">此王期無符合條件的干支日。</p>
                )}
              </div>

              <div className="shuorun-card">
                <div className="shuorun-year__caption">朔日搜尋 · {ganzhiName(gzIndex)}朔<small>合 {shuoHits.length} 月</small></div>
                <div className="shuorun-query__row">
                  <label className="shuorun-field"><span>起（前）</span><input type="number" inputMode="numeric" value={fromBceText} onChange={(event) => setFromBceText(event.target.value)} aria-label="朔日搜尋起始年" /></label>
                  <label className="shuorun-field"><span>迄（前）</span><input type="number" inputMode="numeric" value={toBceText} onChange={(event) => setToBceText(event.target.value)} aria-label="朔日搜尋結束年" /></label>
                </div>
                <div className="yinli-hit-list">
                  {shuoHits.slice(0, 80).map((hit) => (
                    <button key={hit.month.start} type="button" className="shuorun-hit" onClick={() => openJdn(hit.month.start)}>
                      <span className="shuorun-hit__gz">{ganzhiName(gzIndex)}朔</span>
                      <span>{bceLabel(hit.bce)}{monthName(hit.month.m, hit.month.leap)}</span>
                      <span className="shuorun-hit__meta">儒略曆 {formatDate(hit.month.julian)}</span>
                    </button>
                  ))}
                  {shuoHits.length === 0 ? <p className="shuorun-hits-empty">此範圍內無此干支之朔。</p> : null}
                </div>
                {shuoHits.length > 80 ? <p className="shuorun-hint">僅顯示前 80 筆，可收窄年份範圍。</p> : null}
              </div>
            </div>
            <aside className="tool-note yinli-side">
              <strong>干支紀日</strong>
              <p>干支六十日循環，自甲子至癸亥。本工具以儒略日推算，與《殷曆譜》所定日序相差無幾；但月朔受置閏影響，故「某月某干支」的復原可能比銘文多一月或少一月。</p>
            </aside>
          </section>
        </>
      ) : mode === 'records' ? (
        <>
          <section className="shuorun-query" aria-label="文獻日譜">
            <div className="shuorun-query__row">
              <div className="segmented" role="group" aria-label="文獻復原所用王年譜">
                <button type="button" className={recordChronology === 'dong' ? 'is-active' : ''} onClick={() => setRecordChronology('dong')}>董作賓譜</button>
                <button type="button" className={recordChronology === 'duandai' ? 'is-active' : ''} onClick={() => setRecordChronology('duandai')}>斷代工程</button>
              </div>
              <span className="shuorun-count">{chronologyLabel(recordChronology)} · 青銅器 {BRONZES.length} 件 · 月食 {ORACLES.length} 條</span>
            </div>
            <p className="shuorun-hint">青銅器、骨柶依銘文所記王年、月、日干支復原；四分術與銘文不合者，照錄原文並列候選，不強配。月食卜辭的絕對年代諸家異說，僅列董說與今考，不用以推排王年。</p>
          </section>

          <section className="shuorun-result">
            <div className="shuorun-main">
              <div className="yinli-section-title"><ScrollText size={16} /> 青銅器與骨柶</div>
              {BRONZES.map((record) => <RecordCard key={record.id} record={record} chronology={recordChronology} />)}
              <div className="yinli-section-title"><ScrollText size={16} /> 武丁期月食卜辭</div>
              {ORACLES.map((record) => <RecordCard key={record.id} record={record} chronology={recordChronology} />)}
            </div>
            <aside className="tool-note yinli-side">
              <strong>釋文與著錄</strong>
              <p>銘文以通行釋文為主，異體、合文與殘字以方括號或原字並列；著錄簡稱《合集》即《甲骨文合集》，《英藏》即《英國所藏甲骨集》。青銅器資料據故宮博物院、《殷周金文集成》及中國社會科學網；月食著錄據田朝陽（2023）新綴。</p>
            </aside>
          </section>
        </>
      ) : mode === 'campaigns' ? (
        <YinliCampaigns
          onOpenYear={(nextChronology, nextReignId, nextWangnian) => {
            setChronology(nextChronology);
            setReignId(nextReignId);
            setWangnian(nextWangnian);
            setMode('year');
          }}
          onOpenJdn={openJdn}
        />
      ) : (
        <>
          <section className="yinli-about">
            <div className="shuorun-card">
              <div className="shuorun-year__caption"><BookOpen size={15} /> 古四分術參數</div>
              <dl className="shuorun-dl">
                <div><dt>曆元</dt><dd>前1567年12月21日（儒略曆）甲子朔旦冬至 · JDN {YINLI_EPOCH_JDN.toLocaleString('en-US')}</dd></div>
                <div><dt>歲實</dt><dd>365¼ 日（四分術）</dd></div>
                <div><dt>朔策</dt><dd>29 又 499/940 日（29.530851…）</dd></div>
                <div><dt>閏法</dt><dd>十九年七閏 · 一章 235 月 · 一蔀 76 年 940 月 27,759 日</dd></div>
                <div><dt>建正</dt><dd>建丑：正月含大寒，二月寅，…，十一月亥，十二月子</dd></div>
                <div><dt>置閏</dt><dd>年終置閏，閏月稱十三月（本工具統一採此制）</dd></div>
              </dl>
            </div>

            <div className="yinli-compare">
              <ReignTable reigns={DONG_REIGNS} title="董作賓《殷曆譜》王年" note="遷殷前1385 — 帝辛前1111，凡275年" />
              <ReignTable reigns={DUANDAI_REIGNS} title="夏商周斷代工程年表" note="盤庚遷殷後 — 帝辛前1046" />
            </div>

            <div className="shuorun-card">
              <div className="shuorun-year__caption">周祭與三卣</div>
              <p className="yinli-prose">董作賓在《殷曆譜》中發現商末王室以「翌、祭、洅、劦、肜」五種祭祀輪流祭祖，一週約三十六至三十七旬（三百六十日上下），學界稱「周祭」。同一祀譜中，先王與先妣按即位次序與日名排定；祭祀日必與受祭者日名相符，故「甲日祭上甲」「乙日祭大乙」之類可以互校。</p>
              <p className="yinli-prose">邲其三卣是帝辛二、四、六祀的實錄：二祀正月丙辰肜祭妣丙（大乙之配），四祀四月乙巳翌祭文武帝乙，六祀六月乙亥翌日賜作冊孯玉器。三器與宰丰骨（六祀五月壬午肜日）、小臣艅犀尊（十五祀肜日）並列，可見帝辛前期周祭與月序的大致輪廓。</p>
              <p className="yinli-prose yinli-warn">本版尚未逐旬排定完整祀譜，只將三卣等錨點納入日譜；周祭復原留待下一版。</p>
            </div>

            <div className="shuorun-card">
              <div className="shuorun-year__caption">使用限制</div>
              <ul className="yinli-list">
                <li><strong>復原性質：</strong>四分術是漢代所傳古曆，董作賓用以推排殷代朔閏；出土卜辭不能全面驗證，月朔可有一日之差。</li>
                <li><strong>置閏差異：</strong>董氏謂武丁用年終置閏、祖甲以後改用年中置閏。本工具統一採年終置閏，故部分月份與董譜原表可能相差一月；六祀邲其卣「六月乙亥」與四分術不合，即是一例。</li>
                <li><strong>王年爭議：</strong>董譜武乙四年、帝辛六十四年，與斷代工程武乙三十五年、帝辛三十年差異極大，兩譜並列而不偏取。</li>
                <li><strong>月食年代：</strong>五次月食的絕對年代自董作賓以來屢有修正，德效騫、劉寶林、張培瑜諸家互異；本工具只列候選，不據以定王年。</li>
                <li><strong>不強配：</strong>銘文所記月日若在四分術中不存在，保留原文並列候選月份，不改銘、不挪月。</li>
              </ul>
            </div>

            <div className="shuorun-card">
              <div className="shuorun-year__caption">資料來源</div>
              <ul className="yinli-list yinli-sources">
                {SOURCES.map((source) => <li key={source.label}><strong>{source.label}</strong>：{source.note}</li>)}
              </ul>
            </div>
          </section>
        </>
      )}

      <aside className="tool-note">
        <strong>關於殷曆譜</strong>
        <p>董作賓《殷曆譜》（1945）以古四分術推排盤庚遷殷至帝辛亡國的月朔與王年，並以甲骨卜辭、青銅器銘文互證。本工具取其王年譜為骨幹，重算四分術月朔，附列斷代工程年表與晚期金文、月食卜辭，供檢索與覆核。</p>
      </aside>
      <aside className="tool-note">
        <strong>關於王年與月建</strong>
        <p>王年以即位次年改元計；正月建丑，含大寒，十二月含冬至。年終置閏者增十三月。董譜盤庚十四年遷殷，故年曆譜自前1385年起算；本工具王年仍從盤庚元年（前1398）計，遷殷前諸年月朔僅據四分術推算，董譜年曆未列。</p>
      </aside>
      <aside className="tool-note">
        <strong>關於文獻日譜</strong>
        <p>青銅器釋文以通行本為主，異文與殘字保留原樣；月食卜辭據《合集》《英藏》著錄。器物所記王年、月、干支與四分術復原日期並列，若二者不合，表示復原曆與當時實曆或董氏月序有差異，不作強解。</p>
      </aside>
    </ToolShell>
  );
}

function yearGanzhiLabel(bce: number): string {
  const astro = 1 - bce;
  return `${ganzhiName(((astro - 4) % 60 + 60) % 60)}年`;
}
