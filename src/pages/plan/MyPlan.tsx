import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { fmtD, ymdVN } from '../../lib/fmt';
import { onDuty, type Shift } from './shifts';
import { isMine } from './mine';

type Task = { id: string; plan_date: string; area: string | null; device: string | null; task: string; staff: string | null; done_at: string | null };

/** Việc kế hoạch của người đang đăng nhập: theo nhân sự ghi trên việc, không có thì theo lịch trực. */
export default function MyPlan({ fullName }: { fullName: string }) {
  const [rows, setRows] = useState<Task[] | null>(null);
  useEffect(() => {
    const today = ymdVN(0);
    const until = new Date(Date.parse(`${today}T00:00:00Z`) + 7 * 86400000).toISOString().slice(0, 10);
    Promise.all([
      supabase.from('plan_tasks').select('id,plan_date,area,device,task,staff,done_at').eq('warehouse', 'HCM20').eq('active', true)
        .is('done_at', null).lte('plan_date', until).order('plan_date').limit(1000),
      supabase.from('plan_shifts').select('work_date,name,shift').lte('work_date', until).order('work_date', { ascending: false }).limit(1000),
    ]).then(([t, s]) => {
      const shifts = (s.data ?? []) as Shift[];
      setRows(((t.data ?? []) as Task[]).filter((x) => isMine(fullName, x.staff || onDuty(shifts, x.plan_date, x.area))));
    });
  }, [fullName]);

  if (!rows?.length) return null;
  const today = ymdVN(0);
  return (
    <>
      <h2 className="sec-title">Kế hoạch BTBD của tôi <span className="tag warn">{rows.length}</span></h2>
      <div className="vt-wrap">
        <table className="tbl wr-tbl">
          <thead><tr><th>Ngày</th><th>Khu vực / Thiết bị</th><th>Công việc</th></tr></thead>
          <tbody>
            {rows.map((t) => (
              <tr key={t.id}>
                <td data-l="Ngày" className="nowrap">{fmtD(t.plan_date)} {t.plan_date < today && <span className="tag bad">Trễ</span>}{t.plan_date === today && <span className="tag warn">Hôm nay</span>}</td>
                <td data-l="Thiết bị">{t.device}<div className="small muted">{t.area}</div></td>
                <td data-l="Công việc" className="wr-main">{t.task}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="small"><Link to="/ke-hoach">Mở Kế hoạch BTBD để đánh dấu hoàn thành</Link></p>
    </>
  );
}
