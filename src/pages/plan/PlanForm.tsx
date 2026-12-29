import { useState, type FormEvent } from 'react';
import { supabase } from '../../lib/supabase';
import Msg, { useMsg } from '../../components/Msg';

type Task = { id: string; plan_date: string; event: string | null; area: string | null; device: string | null; task: string; staff: string | null; materials: string | null; note: string | null };
type Props = { task: Task | null; day: string; event: string; events: string[]; areas: string[]; onClose: () => void; onSaved: () => void };

/** Thêm mới hoặc sửa một việc trong kế hoạch. */
export default function PlanForm({ task, day, event, events, areas, onClose, onSaved }: Props) {
  const [f, setF] = useState({
    plan_date: task?.plan_date ?? day, event: task?.event ?? (event || 'Định kỳ'), area: task?.area ?? '', device: task?.device ?? '',
    task: task?.task ?? '', staff: task?.staff ?? '', materials: task?.materials ?? '', note: task?.note ?? '',
  });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useMsg();
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const { error } = await supabase.rpc('plan_save', {
      p_id: task?.id ?? null, p_date: f.plan_date, p_event: f.event, p_area: f.area, p_device: f.device,
      p_task: f.task, p_staff: f.staff, p_materials: f.materials, p_note: f.note,
    });
    setBusy(false);
    if (error) return setMsg({ ok: false, t: `Lưu lỗi: ${error.message}` });
    onSaved();
  };

  return (
    <div className="msheet-scrim" onClick={onClose}>
      <div className="msheet form-sheet" role="dialog" aria-modal onClick={(e) => e.stopPropagation()}>
        <h3>{task ? 'Sửa công việc' : 'Thêm công việc'}</h3>
        <form onSubmit={save}>
          <label className="field">Ngày *<input type="date" className="input" required value={f.plan_date} onChange={set('plan_date')} /></label>
          <label className="field">Event<input className="input" list="plan-events" value={f.event} onChange={set('event')} /></label>
          <label className="field">Khu vực<input className="input" list="plan-areas" value={f.area} onChange={set('area')} /></label>
          <label className="field">Thiết bị<input className="input" value={f.device} onChange={set('device')} /></label>
          <label className="field">Công việc *<textarea className="input" rows={3} required value={f.task} onChange={set('task')} /></label>
          <label className="field">Nhân sự<input className="input" value={f.staff} onChange={set('staff')} /></label>
          <label className="field">Vật tư phát sinh<input className="input" value={f.materials} onChange={set('materials')} /></label>
          <label className="field">Ghi chú<input className="input" value={f.note} onChange={set('note')} /></label>
          <datalist id="plan-events">{events.map((v) => <option key={v} value={v} />)}</datalist>
          <datalist id="plan-areas">{areas.map((v) => <option key={v} value={v} />)}</datalist>
          <Msg m={msg} />
          <div className="dialog-actions">
            <button type="button" className="btn" onClick={onClose}>Hủy</button>
            <button className="btn primary" disabled={busy}>{busy ? 'Đang lưu…' : 'Lưu'}</button>
          </div>
        </form>
      </div>
    </div>
  );
}
