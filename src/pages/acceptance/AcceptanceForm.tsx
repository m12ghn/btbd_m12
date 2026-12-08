import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { code, fromLocalInput } from '../../lib/fmt';
import DateTimeQuick, { minusMin, nowLocal } from '../../components/DateTimeQuick';
import { useAuth } from '../../auth/AuthProvider';
import Msg, { type MsgState } from '../../components/Msg';
import { syncToSheet } from './sync';

// Thứ tự câu hỏi theo Google Form "Acceptance and Handover Form/Phiếu Nghiệm Thu Và Bàn Giao",
// riêng Mã số thiết bị đưa lên vị trí 2, Máy móc thiết bị vị trí 3 (tự điền theo mã).
const FORM_STAFF = ['Nguyễn Thành Luân', 'Huỳnh Văn Hiếu', 'Đặng Phúc Khang'];
const MAX = { code: 50, name: 200, text: 2000 };
const dur = (a: string, b: string) => {
  const m = Math.round((new Date(b).getTime() - new Date(a).getTime()) / 60000);
  return m >= 60 ? `${Math.floor(m / 60)} giờ ${m % 60 ? `${m % 60} phút` : ''}` : `${m} phút`;
};

type Machine = { code: string; name: string | null; grp: string | null };
type Props = { onClose: () => void; onSaved: (t: string, ok: boolean) => void };

export default function AcceptanceForm({ onClose, onSaved }: Props) {
  const { profile } = useAuth();
  const [machines, setMachines] = useState<Machine[]>([]);
  const [staffOpts, setStaffOpts] = useState<string[]>(FORM_STAFF);
  const [votingCode, setVotingCode] = useState('');
  const [equipmentCode, setEquipmentCode] = useState('');
  const [machine, setMachine] = useState('');
  const [staff, setStaff] = useState(profile?.full_name ?? '');
  const [cause, setCause] = useState('');
  const [remedies, setRemedies] = useState('');
  // Thường nhập phiếu ngay khi xong việc: Kết thúc mặc định = bây giờ, Bắt đầu chọn nhanh lùi từ Kết thúc
  const [start, setStart] = useState('');
  const [end, setEnd] = useState(nowLocal());
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<MsgState>(null);

  useEffect(() => {
    supabase.from('catalog_items').select('code,name,grp').eq('kind', 'machine').eq('active', true).order('code')
      .then(({ data }) => setMachines(data ?? []));
    supabase.from('profiles').select('full_name').eq('active', true)
      .then(({ data }) => {
        const names = (data ?? []).map((p) => p.full_name).filter((n): n is string => !!n);
        setStaffOpts([...new Set([...FORM_STAFF, ...names])].sort((a, b) => a.localeCompare(b, 'vi')));
      });
  }, []);

  // Chọn/gõ đúng mã trong danh sách → tự điền tên máy
  const onEquipment = (v: string) => {
    const c = v.toUpperCase();
    setEquipmentCode(c);
    const m = machines.find((x) => x.code === c.trim());
    if (m) setMachine([m.name, m.grp].filter(Boolean).join(' - '));
  };


  const errs = useMemo(() => {
    const e: Record<string, string> = {};
    if (!votingCode.trim()) e.votingCode = 'Nhập mã số phiếu';
    if (!machine.trim()) e.machine = 'Nhập máy móc thiết bị';
    if (!staff.trim()) e.staff = 'Chọn nhân viên bảo trì';
    if (!cause.trim()) e.cause = 'Nhập nguyên nhân';
    if (!remedies.trim()) e.remedies = 'Nhập biện pháp khắc phục';
    if (!start) e.start = 'Chọn thời gian bắt đầu';
    if (!end) e.end = 'Chọn thời gian kết thúc';
    if (start && end && end < start) e.end = 'Kết thúc phải sau bắt đầu';
    if (end && end > nowLocal()) e.end = 'Kết thúc không được sau thời điểm hiện tại';
    return e;
  }, [votingCode, machine, staff, cause, remedies, start, end]);
  const valid = Object.keys(errs).length === 0;
  const fe = (k: string) => (touched[k] && errs[k] ? <span className="field-err">{errs[k]}</span> : null);
  const touch = (k: string) => () => setTouched((t) => ({ ...t, [k]: true }));

  const save = async () => {
    if (!valid) return;
    setSaving(true);
    setMsg(null);
    const { data, error } = await supabase.from('acceptances').insert({
      voting_code: votingCode.trim(),
      equipment_code: equipmentCode.trim() || null,
      machine: machine.trim(),
      staff_name: staff.trim(),
      cause: cause.trim(),
      remedies: remedies.trim(),
      started_at: fromLocalInput(start),
      ended_at: fromLocalInput(end),
    }).select('id,code').single();
    if (error) { setSaving(false); return setMsg({ ok: false, t: 'Lưu lỗi: ' + error.message }); }
    const c = code('NT', data.code);
    const sync = await syncToSheet(data.id);
    setSaving(false);
    onSaved(sync ? `Đã lưu ${c} nhưng chưa lên Google Sheet: ${sync}. Bấm "Đẩy lại" ở dòng đó.` : `Đã gửi ${c} và ghi vào Google Sheet`, !sync);
  };

  return (
    <div className="msheet-scrim" onClick={onClose}>
      <div className="msheet form-sheet" role="dialog" aria-modal onClick={(e) => e.stopPropagation()}>
        <h3>Phiếu Nghiệm Thu Và Bàn Giao</h3>
        <p className="small muted">Acceptance and Handover Form · Nhân viên bảo trì BTBD nhập thông tin theo mẫu.</p>

        <label className="field">Voting code / Mã số phiếu *
          <input className="input" value={votingCode} maxLength={MAX.code} onChange={(e) => setVotingCode(e.target.value)} onBlur={touch('votingCode')} />
          {fe('votingCode')}
        </label>

        <label className="field">Equipment code / Mã số thiết bị
          <input className="input" list="dl-acc-machine" placeholder="Gõ hoặc chọn" value={equipmentCode} maxLength={MAX.code} onChange={(e) => onEquipment(e.target.value)} />
          <datalist id="dl-acc-machine">{machines.map((m) => <option key={m.code} value={m.code}>{m.name} · {m.grp}</option>)}</datalist>
        </label>

        <label className="field">Machine / Máy móc thiết bị *
          <input className="input" value={machine} maxLength={MAX.name} onChange={(e) => setMachine(e.target.value)} onBlur={touch('machine')}
            placeholder="Tự điền khi chọn mã thiết bị" />
          {fe('machine')}
        </label>

        <label className="field">Maintenance staff / Nhân viên bảo trì *
          <input className="input" list="dl-acc-staff" placeholder="Gõ hoặc chọn" value={staff} maxLength={100} onChange={(e) => setStaff(e.target.value)} onBlur={touch('staff')} />
          <datalist id="dl-acc-staff">{staffOpts.map((n) => <option key={n} value={n} />)}</datalist>
          {fe('staff')}
        </label>

        <label className="field">Cause / Nguyên nhân *
          <textarea className="input" rows={3} value={cause} maxLength={MAX.text} onChange={(e) => setCause(e.target.value)} onBlur={touch('cause')} />
          {fe('cause')}
        </label>

        <label className="field">Remedies / Biện pháp khắc phục *
          <textarea className="input" rows={3} value={remedies} maxLength={MAX.text} onChange={(e) => setRemedies(e.target.value)} onBlur={touch('remedies')} />
          {fe('remedies')}
        </label>

        <label className="field">Begin / Thời gian bắt đầu *
          <DateTimeQuick value={start} onChange={setStart} onBlur={touch('start')} max={end}
            quick={[
              { label: '30 phút trước', value: () => minusMin(30, end || undefined) },
              { label: '1 giờ trước', value: () => minusMin(60, end || undefined) },
              { label: '2 giờ trước', value: () => minusMin(120, end || undefined) },
              { label: '4 giờ trước', value: () => minusMin(240, end || undefined) },
            ]} />
          <span className="small muted">Nút chọn nhanh tính lùi từ thời gian kết thúc.</span>
          {fe('start')}
        </label>

        <label className="field">End / Thời gian kết thúc *
          <DateTimeQuick value={end} onChange={setEnd} onBlur={touch('end')} min={start} quick={[{ label: 'Bây giờ', value: nowLocal }]} />
          {start && end && end >= start && <span className="small muted">Thời gian thực hiện: {dur(start, end)}</span>}
          {fe('end')}
        </label>

        <Msg m={msg} />
        <div className="dialog-actions">
          <button className="btn" onClick={onClose}>Hủy</button>
          <button className="btn primary" disabled={!valid || saving} onClick={save} title={!valid ? 'Điền đủ các ô có dấu *' : undefined}>
            {saving ? 'Đang gửi…' : 'Gửi phiếu'}
          </button>
        </div>
      </div>
    </div>
  );
}
