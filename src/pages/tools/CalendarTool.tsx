import { ChevronLeft, ChevronRight, Sun } from 'lucide-react';
import { Solar } from 'lunar-typescript';
import * as OpenCC from 'opencc-js';
import { useMemo, useState } from 'react';
import ToolShell from '../../components/ToolShell';

const weekdays = ['日', '一', '二', '三', '四', '五', '六'];
const years = Array.from({ length: 201 }, (_, index) => 1900 + index);
const monthNames = ['一月', '二月', '三月', '四月', '五月', '六月', '七月', '八月', '九月', '十月', '十一月', '十二月'];
const traditional = OpenCC.Converter({ from: 'cn', to: 't' });

interface DayCell { year: number; month: number; day: number; other: boolean }

export default function CalendarTool() {
  const now = new Date();
  const initial = { year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate() };
  const [cursor, setCursor] = useState({ year: initial.year, month: initial.month });
  const [selected, setSelected] = useState(initial);
  const selectedSolar = Solar.fromYmd(selected.year, selected.month, selected.day);
  const selectedLunar = selectedSolar.getLunar();

  const cells = useMemo(() => {
    const first = new Date(cursor.year, cursor.month - 1, 1);
    const start = new Date(cursor.year, cursor.month - 1, 1 - first.getDay());
    return Array.from({ length: 42 }, (_, index): DayCell => {
      const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + index);
      return { year: date.getFullYear(), month: date.getMonth() + 1, day: date.getDate(), other: date.getMonth() + 1 !== cursor.month };
    });
  }, [cursor]);

  const moveMonth = (offset: number) => {
    const next = new Date(cursor.year, cursor.month - 1 + offset, 1);
    if (next.getFullYear() < 1900 || next.getFullYear() > 2100) return;
    setCursor({ year: next.getFullYear(), month: next.getMonth() + 1 });
  };

  const selectDay = (cell: DayCell) => {
    setSelected({ year: cell.year, month: cell.month, day: cell.day });
    if (cell.other) setCursor({ year: cell.year, month: cell.month });
  };

  const goToday = () => {
    setCursor({ year: initial.year, month: initial.month });
    setSelected(initial);
  };

  const festivals = [...selectedSolar.getFestivals(), ...selectedLunar.getFestivals()].map(traditional);
  const yi = selectedLunar.getDayYi().map(traditional);
  const ji = selectedLunar.getDayJi().map(traditional);

  return (
    <ToolShell id="calendar" wide>
      <section className="calendar-layout">
        <div className="calendar-panel">
          <div className="calendar-toolbar"><div className="calendar-month"><button type="button" onClick={() => moveMonth(-1)} aria-label="上一個月"><ChevronLeft size={19} /></button><h2>{cursor.year} <span>{monthNames[cursor.month - 1]}</span></h2><button type="button" onClick={() => moveMonth(1)} aria-label="下一個月"><ChevronRight size={19} /></button></div><button className="button button--quiet" type="button" onClick={goToday}><Sun size={14} /> 今天</button></div>
          <div className="calendar-selects"><select aria-label="選擇年份" value={cursor.year} onChange={(event) => setCursor({ ...cursor, year: Number(event.target.value) })}>{years.map((year) => <option key={year} value={year}>{year} 年</option>)}</select><select aria-label="選擇月份" value={cursor.month} onChange={(event) => setCursor({ ...cursor, month: Number(event.target.value) })}>{monthNames.map((month, index) => <option key={month} value={index + 1}>{month}</option>)}</select></div>
          <div className="calendar-weekdays">{weekdays.map((day) => <span key={day}>{day}</span>)}</div>
          <div className="calendar-grid">{cells.map((cell) => {
            const solar = Solar.fromYmd(cell.year, cell.month, cell.day);
            const lunar = solar.getLunar();
            const festival = lunar.getFestivals()[0] || solar.getFestivals()[0];
            const lunarLabel = traditional(lunar.getJieQi() || festival || (lunar.getDay() === 1 ? `${lunar.getMonthInChinese()}月` : lunar.getDayInChinese()));
            const isSelected = selected.year === cell.year && selected.month === cell.month && selected.day === cell.day;
            const isToday = initial.year === cell.year && initial.month === cell.month && initial.day === cell.day;
            return <button key={`${cell.year}-${cell.month}-${cell.day}`} className={`${cell.other ? 'is-other' : ''} ${isSelected ? 'is-selected' : ''} ${isToday ? 'is-today' : ''}`} type="button" onClick={() => selectDay(cell)}><span>{cell.day}</span><small>{lunarLabel}</small>{isToday && <i />}</button>;
          })}</div>
        </div>
        <aside className="day-detail">
          <div className="day-detail__date"><span>{selected.year} / {String(selected.month).padStart(2, '0')}</span><strong>{selected.day}</strong><p>星期{traditional(selectedSolar.getWeekInChinese())} · {traditional(selectedSolar.getXingZuo())}座</p></div>
          <div className="day-detail__lunar"><small>農曆</small><strong>{traditional(`${selectedLunar.getMonthInChinese()}月${selectedLunar.getDayInChinese()}`)}</strong><span>{traditional(selectedLunar.getYearInChinese())}年 · 屬{traditional(selectedLunar.getYearShengXiao())}</span></div>
          <dl className="ganzhi-list"><div><dt>干支</dt><dd>{traditional(selectedLunar.getYearInGanZhi())} 年<br />{traditional(selectedLunar.getMonthInGanZhi())} 月<br />{traditional(selectedLunar.getDayInGanZhi())} 日</dd></div>{festivals.length > 0 && <div><dt>節日</dt><dd>{festivals.join('、')}</dd></div>}{selectedLunar.getJieQi() && <div><dt>節氣</dt><dd>{traditional(selectedLunar.getJieQi())}</dd></div>}</dl>
          <div className="yiji"><div><span>宜</span><p>{yi.join('　') || '無'}</p></div><div><span>忌</span><p>{ji.join('　') || '無'}</p></div></div>
        </aside>
      </section>
      <p className="calendar-note">宜忌為傳統曆書資料，僅作文化參考。日期範圍：1900—2100 年。</p>
    </ToolShell>
  );
}
