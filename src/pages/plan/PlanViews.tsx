import { useState } from 'react';
import { fmtD } from '../../lib/fmt';

type Item = { plan_date: string; area: string | null; task: string };
type Props<T extends Item> = { rows: T[]; isDone: (t: T) => boolean; today: string };

const DAY = 86400000;
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const utc = (d: string) => Date.parse(`${d}T00:00:00Z`);

/** Trạng thái của một nhóm việc: xong hết / còn việc trễ / chưa đến hạn. */
function tone<T extends Item>(list: T[], isDone: (t: T) => boolean, today: string) {
  const open = list.filter((t) => !isDone(t));
  return open.length === 0 ? 'ok' : open.some((t) => t.plan_date < today) ? 'bad' : 'warn';
}
function groupBy<T>(list: T[], key: (t: T) => string) {
  const m = new Map<string, T[]>();
  for (const t of list) { const k = key(t); const g = m.get(k); if (g) g.push(t); else m.set(k, [t]); }
  return m;
}

/** Lịch tháng: mỗi ô một ngày, bấm để xem việc của ngày đó. */
export function Calendar<T extends Item>({ rows, isDone, today, day, onPick }: Props<T> & { day: string; onPick: (d: string) => void }) {
  const [y, m] = day.split('-').map(Number);
  const first = Date.UTC(y, m - 1, 1);
  const count = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const blank = (new Date(first).getUTCDay() + 6) % 7;
  const byDay = groupBy(rows, (t) => t.plan_date);
  const move = (step: number) => onPick(iso(Date.UTC(y, m - 1 + step, 1)));
  return (
    <div className="card cal">
      <div className="cal-head">
        <button type="button" className="btn" aria-label="Tháng trước" onClick={() => move(-1)}>‹</button>
        <b>Tháng {m}/{y}</b>
        <button type="button" className="btn" aria-label="Tháng sau" onClick={() => move(1)}>›</button>
      </div>
      <div className="cal-grid">
        {['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map((w) => <div key={w} className="cal-wd">{w}</div>)}
        {Array.from({ length: blank }, (_, i) => <div key={`b${i}`} />)}
        {Array.from({ length: count }, (_, i) => {
          const d = iso(first + i * DAY);
          const list = byDay.get(d) ?? [];
          const areas = [...new Set(list.map((t) => t.area).filter(Boolean))];
          return (
            <button key={d} type="button" aria-pressed={d === day} onClick={() => onPick(d)}
              aria-label={`${fmtD(d)}: ${list.length} việc`}
              className={['cal-day', list.length ? tone(list, isDone, today) : '', d === day ? 'on' : '', d === today ? 'today' : ''].join(' ')}>
              <span className="cal-num">{i + 1}</span>
              {list.length > 0 && <span className="cal-count">{list.length} việc</span>}
              <span className="cal-areas">{areas.slice(0, 2).join(', ')}{areas.length > 2 && ` +${areas.length - 2}`}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Gantt cả năm theo tuần: dòng là khu vực (bấm để mở từng công việc). */
export function Gantt<T extends Item>({ rows, isDone, today, year, onPick }: Props<T> & { year: number; onPick: (d: string) => void }) {
  const [open, setOpen] = useState<string[]>([]);
  const jan1 = Date.UTC(year, 0, 1);
  const start = jan1 - ((new Date(jan1).getUTCDay() + 6) % 7) * DAY; // Thứ 2 của tuần chứa 01/01
  const weekOf = (d: string) => Math.floor((utc(d) - start) / (7 * DAY));
  const n = weekOf(`${year}-12-31`) + 1;
  const weeks = Array.from({ length: n }, (_, i) => {
    // tuần đầu có thể rơi vào tháng 12 năm trước → tính là tháng 1
    const thu = new Date(Math.max(start + i * 7 * DAY + 3 * DAY, jan1));
    return { i, from: iso(Math.max(start + i * 7 * DAY, jan1)), month: thu.getUTCMonth() + 1 };
  });
  const months = [...groupBy(weeks, (w) => String(w.month))];
  const now = today.startsWith(String(year)) ? weekOf(today) : -1;

  const line = (key: string, label: React.ReactNode, list: T[], sub = false) => {
    const cells = groupBy(list, (t) => String(weekOf(t.plan_date)));
    return (
      <tr key={key} className={sub ? 'sub' : ''}>
        <th scope="row">{label}</th>
        {weeks.map((w) => {
          const c = cells.get(String(w.i));
          return (
            <td key={w.i} className={w.i === now ? 'now' : ''}>
              {c && <button type="button" className={`gt-bar ${tone(c, isDone, today)}`} onClick={() => onPick(w.from)}
                title={`Tuần từ ${fmtD(w.from)}: ${c.length} việc`} aria-label={`Tuần từ ${fmtD(w.from)}: ${c.length} việc`}>{c.length}</button>}
            </td>
          );
        })}
      </tr>
    );
  };

  return (
    <div className="card gt-wrap">
      <table className="gt">
        <thead>
          <tr><th>Khu vực</th>{months.map(([m, ws]) => <td key={m} colSpan={ws.length} className="gt-month">T{m}</td>)}</tr>
        </thead>
        <tbody>
          {[...groupBy(rows, (t) => t.area || 'Khác')].sort(([a], [b]) => a.localeCompare(b, 'vi')).flatMap(([area, list]) => {
            const isOpen = open.includes(area);
            const head = line(area, (
              <button type="button" className="link" aria-expanded={isOpen}
                onClick={() => setOpen(isOpen ? open.filter((a) => a !== area) : [...open, area])}>
                {isOpen ? '▾' : '▸'} {area}
              </button>
            ), list);
            return isOpen ? [head, ...[...groupBy(list, (t) => t.task)].map(([task, l]) => line(`${area}|${task}`, <span title={task}>{task}</span>, l, true))] : [head];
          })}
        </tbody>
      </table>
    </div>
  );
}
