import { useMemo, useState } from 'react';
import campaignJson from '../../data/yinli_campaigns.json';
import { formatDate } from '../../lib/shuorun';
import {
  bceLabel,
  cnNumber,
  findGanzhiInReign,
  monthName,
  resolveInscriptionDate,
  type Chronology,
  type InscriptionDate,
} from '../../lib/yinli';

interface CampaignRow {
  no: number;
  wangnian: number;
  month: number;
  ganzhi: string | null;
  text: string;
  ref: string;
  stage: string;
  note?: string;
}

interface CampaignView {
  id?: string;
  label: string;
  king: string;
  absolute: string;
  basis: string;
  note?: string;
}

interface CampaignStage {
  id: string;
  label: string;
  range: string;
  note: string;
}

interface KeyInscription {
  no?: number;
  title: string;
  ref?: string;
  text?: string;
  relative?: string;
  note?: string;
}

interface ChainItem {
  no?: number;
  label: string;
  text?: string;
}

interface Chain {
  id: string;
  title: string;
  note: string;
  items: ChainItem[];
}

interface Campaign {
  id: string;
  title: string;
  shortTitle: string;
  target: string;
  period: string;
  duration: string;
  summary: string;
  caution: string;
  views: CampaignView[];
  stages?: CampaignStage[];
  table?: CampaignRow[];
  keyInscriptions?: KeyInscription[];
  chains?: Chain[];
  notes?: { title: string; body: string }[];
  sources: string[];
}

const DATA = campaignJson as unknown as { meta: { updated: string; intro: string }; campaigns: Campaign[] };
const CAMPAIGNS = DATA.campaigns;
const DAY_NAMES = [
  '初一', '初二', '初三', '初四', '初五', '初六', '初七', '初八', '初九', '初十',
  '十一', '十二', '十三', '十四', '十五', '十六', '十七', '十八', '十九', '二十',
  '廿一', '廿二', '廿三', '廿四', '廿五', '廿六', '廿七', '廿八', '廿九', '三十',
];

function dayName(day: number): string {
  return DAY_NAMES[day - 1] ?? `第${day}日`;
}

function sacrificeLabel(n: number): string {
  return n === 1 ? '元祀' : `${cnNumber(n)}祀`;
}

const CHECK_COMBOS: { id: string; label: string; chronology: Chronology; reignId: string }[] = [
  { id: 'dong-xin', label: '董譜·帝辛', chronology: 'dong', reignId: 'dixin' },
  { id: 'duandai-xin', label: '斷代·帝辛', chronology: 'duandai', reignId: 'dixin' },
  { id: 'dong-yi', label: '董譜·帝乙', chronology: 'dong', reignId: 'diyi' },
  { id: 'duandai-yi', label: '斷代·帝乙', chronology: 'duandai', reignId: 'diyi' },
];

export default function YinliCampaigns({
  onOpenYear,
  onOpenJdn,
}: {
  onOpenYear: (chronology: Chronology, reignId: string, wangnian: number) => void;
  onOpenJdn: (jdn: number) => void;
}) {
  const [campaignId, setCampaignId] = useState(CAMPAIGNS[0].id);
  const [checkId, setCheckId] = useState(CHECK_COMBOS[0].id);
  const [stage, setStage] = useState('all');
  const [monthFilter, setMonthFilter] = useState(0);
  const [query, setQuery] = useState('');
  const [onlyMismatch, setOnlyMismatch] = useState(false);

  const campaign = CAMPAIGNS.find((item) => item.id === campaignId) ?? CAMPAIGNS[0];
  const table = campaign.table ?? [];
  const combo = CHECK_COMBOS.find((item) => item.id === checkId) ?? CHECK_COMBOS[0];

  const fits = useMemo(() => {
    if (!table.length) return [];
    const total = table.filter((row) => row.ganzhi).length;
    return CHECK_COMBOS.map((item) => ({
      ...item,
      total,
      hits: table.reduce((sum, row) => {
        if (!row.ganzhi) return sum;
        const hit = resolveInscriptionDate(item.chronology, item.reignId, row.wangnian, row.month, row.ganzhi);
        return sum + (hit?.day != null ? 1 : 0);
      }, 0),
    }));
  }, [table]);

  const checkMap = useMemo(() => {
    const map = new Map<number, InscriptionDate | null>();
    for (const row of table) {
      if (!row.ganzhi) {
        map.set(row.no, null);
        continue;
      }
      map.set(row.no, resolveInscriptionDate(combo.chronology, combo.reignId, row.wangnian, row.month, row.ganzhi));
    }
    return map;
  }, [table, combo]);

  const filtered = table.filter((row) => {
    if (stage !== 'all' && row.stage !== stage) return false;
    if (monthFilter !== 0 && row.month !== monthFilter) return false;
    const trimmed = query.trim();
    const exact = /^#(\d+)$/.exec(trimmed);
    if (exact) {
      if (row.no !== Number(exact[1])) return false;
    } else if (trimmed) {
      const text = `${row.no} ${row.ref} ${row.text} ${row.ganzhi ?? ''}`;
      if (!text.includes(trimmed)) return false;
    }
    if (onlyMismatch) {
      const hit = checkMap.get(row.no);
      if (!row.ganzhi || hit?.day != null) return false;
    }
    return true;
  });

  const rowByNo = useMemo(() => new Map(table.map((row) => [row.no, row])), [table]);
  const stageById = useMemo(() => new Map((campaign.stages ?? []).map((item) => [item.id, item])), [campaign]);
  const activeStage = stage === 'all' ? null : stageById.get(stage) ?? null;
  const bestId = fits.reduce((best, item) => (item.hits > (fits.find((it) => it.id === best)?.hits ?? 0) ? item.id : best), fits[0]?.id ?? '');

  const focusRow = (no: number) => {
    setStage('all');
    setMonthFilter(0);
    setOnlyMismatch(false);
    setQuery(`#${no}`);
    window.requestAnimationFrame(() => {
      document.getElementById('yinli-campaign-table')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  const dingSi = useMemo(() => {
    if (campaign.id !== 'renfang15') return [];
    return (['dong', 'duandai'] as Chronology[]).map((chronology) => ({
      chronology,
      hits: findGanzhiInReign(chronology, 'dixin', undefined, '丁巳').filter((hit) => hit.wangnian === 15),
    }));
  }, [campaign.id]);

  return (
    <section className="yinli-campaign">
      <div className="yinli-campaign__chips" role="tablist" aria-label="征伐事件">
        {CAMPAIGNS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={item.id === campaign.id}
            className={item.id === campaign.id ? 'is-active' : ''}
            onClick={() => {
              setCampaignId(item.id);
              setStage('all');
              setMonthFilter(0);
              setQuery('');
              setOnlyMismatch(false);
            }}
          >
            {item.shortTitle}
          </button>
        ))}
      </div>

      <article className="shuorun-card yinli-campaign__header">
        <div className="shuorun-card__head">
          <small>{campaign.target} · {campaign.duration}</small>
          <strong>{campaign.title}</strong>
        </div>
        <p className="yinli-prose">{campaign.summary}</p>
        <p className="yinli-note yinli-warn">{campaign.caution}</p>
        <dl className="shuorun-dl yinli-campaign__meta">
          <div><dt>征伐對象</dt><dd>{campaign.target}</dd></div>
          <div><dt>研究排譜</dt><dd>{campaign.period}</dd></div>
          <div><dt>材料</dt><dd>{table.length ? `${table.length} 條排譜文例` : '金文與卜辭零散材料'}</dd></div>
        </dl>
      </article>

      <div className="yinli-campaign__views">
        {campaign.views.map((view) => (
          <article key={view.label} className="shuorun-card yinli-campaign__view">
            <div className="yinli-campaign__view-head">
              <strong>{view.label}</strong>
              <span>{view.king}</span>
            </div>
            <p className="yinli-campaign__view-abs">{view.absolute}</p>
            <p className="yinli-campaign__view-basis">{view.basis}</p>
            {view.note ? <p className="yinli-record__note">{view.note}</p> : null}
          </article>
        ))}
      </div>

      {table.length ? (
        <>
          <div className="shuorun-card yinli-campaign__check">
            <div className="shuorun-year__caption">
              四分術機械校驗
              <small>以每條的王年、月名、干支代入古四分術，統計「該月確有此干支日」的條數</small>
            </div>
            <div className="yinli-campaign__combos">
              {fits.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`${item.id === combo.id ? 'is-active' : ''}${item.id === bestId ? ' is-best' : ''}`}
                  onClick={() => setCheckId(item.id)}
                >
                  <strong>{item.label}</strong>
                  <span>{item.hits} / {item.total}{item.id === bestId ? ' · 最高' : ''}</span>
                </button>
              ))}
            </div>
            <p className="shuorun-hint">
              此欄只示「模型吻合度」：命中的條目表示該王年、月名下確有這個干支日，不代表日期必真；不中者亦可能因商末置閏、連大月或王世有誤。斷代·帝辛僅 19 條，而斷代·帝乙 74 條，與唐英杰「帝乙十年最佳」的試排方向一致；然唐氏僅取月首、月相記錄試排，口徑與本欄全量代入不同，數字不可直接比較。王世仍未定，不據此裁斷。
            </p>
            <label className="yinli-campaign__toggle">
              <input type="checkbox" checked={onlyMismatch} onChange={(event) => setOnlyMismatch(event.target.checked)} />
              僅列「{combo.label}」不合者
            </label>
          </div>

          <div className="yinli-campaign__timeline">
            <button
              type="button"
              className={stage === 'all' ? 'is-active' : ''}
              onClick={() => setStage('all')}
            >
              <strong>全程</strong>
              <span>{table.length} 條</span>
            </button>
            {(campaign.stages ?? []).map((item) => (
              <button
                key={item.id}
                type="button"
                className={stage === item.id ? 'is-active' : ''}
                onClick={() => setStage(stage === item.id ? 'all' : item.id)}
              >
                <strong>{item.label}</strong>
                <span>{item.range}</span>
              </button>
            ))}
          </div>
          {activeStage ? <p className="yinli-campaign__stage-note">{activeStage.label}：{activeStage.note}</p> : null}

          <div className="yinli-campaign__filters">
            <label className="shuorun-field">
              <span>月</span>
              <select value={monthFilter} onChange={(event) => setMonthFilter(Number(event.target.value))} aria-label="按月份篩選">
                <option value={0}>全部</option>
                {Array.from({ length: 12 }, (_, index) => <option key={index + 1} value={index + 1}>{index + 1} 月</option>)}
              </select>
            </label>
            <label className="shuorun-field yinli-campaign__search">
              <span>搜尋</span>
              <input
                type="search"
                value={query}
                placeholder="字詞、著錄號或 #序號"
                onChange={(event) => setQuery(event.target.value)}
                aria-label="搜尋釋文或著錄"
              />
            </label>
            <span className="shuorun-count">篩選後 {filtered.length} 條</span>
          </div>

          <div className="shuorun-card" id="yinli-campaign-table">
            <div className="shuorun-year__caption">
              {campaign.title}文例
              <small>月名、干支照錄研究者排譜；校驗欄出自本工具四分術。釋文保留原用字：才＝在、隹＝唯、憂＝禍</small>
            </div>
            <div className="shuorun-year__scroll">
              <table className="shuorun-table yinli-campaign__table">
                <colgroup>
                  <col style={{ width: '3rem' }} />
                  <col style={{ width: '4.2rem' }} />
                  <col style={{ width: '3.8rem' }} />
                  <col style={{ width: '3.8rem' }} />
                  <col />
                  <col style={{ width: '9rem' }} />
                  <col style={{ width: '7.5rem' }} />
                </colgroup>
                <thead>
                  <tr><th>序</th><th>王年</th><th>月</th><th>干支</th><th>釋文</th><th>著錄</th><th>四分術</th></tr>
                </thead>
                <tbody>
                  {filtered.map((row) => {
                    const hit = checkMap.get(row.no);
                    const stageTag = stageById.get(row.stage);
                    return (
                      <tr key={row.no} className={row.ganzhi && hit && hit.day == null ? 'is-mismatch' : ''}>
                        <td>{row.no}</td>
                        <td>{sacrificeLabel(row.wangnian)}</td>
                        <td>{monthName(row.month, false)}</td>
                        <td>{row.ganzhi ?? '—'}</td>
                        <td className="yinli-campaign__text">
                          {stageTag ? <span className="yinli-campaign__stage-tag">{stageTag.label}</span> : null}
                          {row.text}
                          {row.note ? <span className="yinli-campaign__row-note">{row.note}</span> : null}
                        </td>
                        <td className="yinli-campaign__ref">{row.ref}</td>
                        <td>
                          {!row.ganzhi ? '—' : hit && hit.day != null && hit.month && hit.jdn != null ? (
                            <button
                              type="button"
                              className="yinli-campaign__calc"
                              title={`${bceLabel(hit.bce)}·儒略曆 ${hit.julian ? formatDate(hit.julian) : ''}`}
                              onClick={() => onOpenJdn(hit.jdn as number)}
                            >
                              {monthName(hit.month.m, hit.month.leap)}{dayName(hit.day)}
                            </button>
                          ) : (
                            <span className="yinli-warn" title={hit?.note ?? ''}>
                              {hit?.month ? `無${row.ganzhi}日` : '不入此月'}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {filtered.length === 0 ? <p className="shuorun-hits-empty">無符合條件的文例，可清除篩選。</p> : null}
          </div>
        </>
      ) : null}

      {campaign.id === 'renfang15' && dingSi.length ? (
        <div className="shuorun-card">
          <div className="shuorun-year__caption">
            十五祀丁巳日（四分術）
            <small>銘文只記丁巳、不記月；下列各月之丁巳僅供對照，不能定月</small>
          </div>
          <div className="yinli-campaign__dingsi">
            {dingSi.map((item) => (
              <div key={item.chronology}>
                <strong>{item.chronology === 'dong' ? '董譜' : '斷代工程'}·帝辛十五祀</strong>
                <div className="yinli-campaign__dingsi-list">
                  {item.hits.map((hit) => (
                    <button key={hit.jdn} type="button" className="shuorun-hit" onClick={() => onOpenJdn(hit.jdn)}>
                      <span className="shuorun-hit__gz">{monthName(hit.month.m, hit.month.leap)}</span>
                      <span>{dayName(hit.day)}</span>
                      <span className="shuorun-hit__meta">儒略曆 {formatDate(hit.julian)}</span>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <div className="yinli-campaign__row-actions">
            <button type="button" className="button button--quiet" onClick={() => onOpenYear('dong', 'dixin', 15)}>查董譜十五祀月朔</button>
            <button type="button" className="button button--quiet" onClick={() => onOpenYear('duandai', 'dixin', 15)}>查斷代十五祀月朔</button>
          </div>
        </div>
      ) : null}

      {campaign.keyInscriptions?.length ? (
        <>
          <div className="yinli-section-title">關鍵文例</div>
          {campaign.keyInscriptions.map((item) => {
            const row = item.no ? rowByNo.get(item.no) : undefined;
            return (
              <article key={`${item.title}-${item.no ?? ''}`} className="shuorun-card yinli-campaign__key">
                <div className="yinli-campaign__key-head">
                  <strong>{item.title}</strong>
                  <small>{item.ref ?? (row ? row.ref : '')}</small>
                </div>
                <blockquote className="yinli-record__text">{item.text ?? row?.text ?? ''}</blockquote>
                {item.relative || row ? <p className="yinli-campaign__relative">相對時間：{item.relative ?? `${sacrificeLabel(row!.wangnian)}${monthName(row!.month, false)}${row!.ganzhi ?? ''}`}</p> : null}
                {item.note ? <p className="yinli-record__note">{item.note}</p> : null}
                {row ? (
                  <div className="yinli-campaign__row-actions">
                    <button type="button" className="button button--quiet" onClick={() => focusRow(row.no)}>在表中定位</button>
                  </div>
                ) : null}
              </article>
            );
          })}
        </>
      ) : null}

      {campaign.chains?.length ? (
        <>
          <div className="yinli-section-title">連綴與相對時間</div>
          {campaign.chains.map((chain) => (
            <article key={chain.id} className="shuorun-card yinli-campaign__chain">
              <div className="shuorun-year__caption">{chain.title}<small>{chain.items.length} 條</small></div>
              <p className="yinli-prose">{chain.note}</p>
              <ol className="yinli-campaign__chain-list">
                {chain.items.map((item, index) => {
                  const row = item.no ? rowByNo.get(item.no) : undefined;
                  return (
                    <li key={`${chain.id}-${index}`}>
                      <span className="yinli-campaign__chain-dot">{index + 1}</span>
                      <div className="yinli-campaign__chain-body">
                        <div className="yinli-campaign__chain-head">
                          <strong>{item.label}</strong>
                          {item.no ? <button type="button" onClick={() => focusRow(item.no as number)}>第 {item.no} 條</button> : null}
                        </div>
                        {item.text ? <p className="yinli-campaign__chain-text">{item.text}</p> : null}
                        {!item.text && row ? <p className="yinli-campaign__chain-text">{row.text}</p> : null}
                      </div>
                    </li>
                  );
                })}
              </ol>
            </article>
          ))}
        </>
      ) : null}

      {campaign.notes?.length ? (
        <>
          <div className="yinli-section-title">考證札記</div>
          {campaign.notes.map((note) => (
            <article key={note.title} className="shuorun-card yinli-campaign__note">
              <strong>{note.title}</strong>
              <p>{note.body}</p>
            </article>
          ))}
        </>
      ) : null}

      <div className="shuorun-card">
        <div className="shuorun-year__caption">資料來源</div>
        <ul className="yinli-list yinli-sources">
          {campaign.sources.map((source) => <li key={source}>{source}</li>)}
        </ul>
      </div>

      <p className="shuorun-hint">{DATA.meta.intro} 整理日期：{DATA.meta.updated}。</p>
    </section>
  );
}
