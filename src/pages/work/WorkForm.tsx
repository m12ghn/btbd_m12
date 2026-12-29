import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { code, fromLocalInput, toLocalInput } from '../../lib/fmt';
import Msg, { type MsgState } from '../../components/Msg';
import { useAuth } from '../../auth/AuthProvider';
import DateTimeQuick, { minusMin, nowLocal } from '../../components/DateTimeQuick';
import { BTBD_TYPE, CAI_TIEN_TYPE, MAX, REPORT_GROUPS, hasSplitFields, TASK_TYPES, WAREHOUSES, type MediaItem, type WorkReport } from './constants';
import { syncReport } from './sync';
import MoveLines from '../inventory/MoveLines';
import { linesError, saveMoves } from '../inventory/lines';
import type { Line } from '../inventory/types';
import MediaPicker from './MediaPicker';
import LogList from './LogList';

/** Điền sẵn khi tạo báo cáo từ Kế hoạch BTBD. */
export type Prefill = { taskType: string; warehouse: string; content: string; assetCode: string };
type Props = { report?: WorkReport; prefill?: Prefill; onClose: () => void; onSaved: (t: string, ok: boolean, id?: string) => void };

const FORM_STAFF = ['Nguyễn Thành Luân', 'Huỳnh Văn Hiếu', 'Đặng Phúc Khang'];
const dur = (a: string, b: string) => {
  const m = Math.round((new Date(b).getTime() - new Date(a).getTime()) / 60000);
  return m >= 60 ? `${Math.floor(m / 60)} giờ ${m % 60 ? `${m % 60} phút` : ''}` : `${m} phút`;
};

export default function WorkForm({ report, prefill, onClose, onSaved }: Props) {
  const editing = !!report;
  const { profile } = useAuth();
  const [taskType, setTaskType] = useState(report?.task_type ?? prefill?.taskType ?? '');
  const [group, setGroup] = useState<string>(TASK_TYPES.find((t) => t.value === (report?.task_type ?? prefill?.taskType))?.group ?? '');
  const btbd = taskType === BTBD_TYPE;
  const split = hasSplitFields(taskType);
  const cai = taskType === CAI_TIEN_TYPE;
  const [machine, setMachine] = useState(report?.machine ?? '');
  const [staff, setStaff] = useState(report?.staff_name ?? profile?.full_name ?? '');
  const [staffOpts, setStaffOpts] = useState<string[]>(FORM_STAFF);
  const [startedAt, setStartedAt] = useState(toLocalInput(report ? report.started_at : new Date()));
  const [warehouse, setWarehouse] = useState(report?.warehouse ?? prefill?.warehouse ?? '');
  const [endedAt, setEndedAt] = useState(report?.ended_at ? toLocalInput(report.ended_at) : '');
  const [catalog, setCatalog] = useState<{ kind: string; code: string; name: string | null; grp: string | null }[]>([]);
  useEffect(() => {
    supabase.from('catalog_items').select('kind,code,name,grp').eq('active', true).order('code')
      .then(({ data }) => setCatalog(data ?? []));
    supabase.from('profiles').select('full_name').eq('active', true).then(({ data }) => {
      const names = (data ?? []).map((p) => p.full_name).filter((n): n is string => !!n);
      setStaffOpts([...new Set([...FORM_STAFF, ...names])].sort((a, b) => a.localeCompare(b, 'vi')));
    });
  }, []);

  // Chọn đúng mã trong danh mục → tự điền tên máy (form BTBD)
  const onAsset = (v: string) => {
    const c = v.toUpperCase();
    setAssetCode(c);
    const m = catalog.find((x) => x.kind === 'machine' && x.code === c.trim());
    if (m) setMachine([m.name, m.grp].filter(Boolean).join(' - '));
  };
  const [assetCode, setAssetCode] = useState(report?.asset_code ?? '');
  useEffect(() => {
    const m = catalog.find((x) => x.kind === 'machine' && x.code === prefill?.assetCode);
    if (m) onAsset(m.code);
  }, [catalog]); // eslint-disable-line react-hooks/exhaustive-deps
  const [errorCode, setErrorCode] = useState(report?.error_code ?? '');
  const [content, setContent] = useState(report?.content ?? prefill?.content ?? '');
  const [causeAction, setCauseAction] = useState(report?.cause_action ?? '');
  const [cause, setCause] = useState(report?.cause ?? '');
  const [measure, setMeasure] = useState(report?.measure ?? '');
  const [remedy, setRemedy] = useState(report?.remedy ?? '');
  const [startBad, setStartBad] = useState(false);
  const [endBad, setEndBad] = useState(false);
  const legacy = split && !!report?.cause_action && !report.cause && !report.measure && !report.remedy ? report.cause_action : '';
  const [media, setMedia] = useState<MediaItem[]>(report?.media ?? []);
  const [uploading, setUploading] = useState(0);
  const [saving, setSaving] = useState(false);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [msg, setMsg] = useState<MsgState>(null);
  // Xuất hàng kèm báo cáo
  const [useStock, setUseStock] = useState(false);
  const [lines, setLines] = useState<Line[]>([]);
  const [used, setUsed] = useState<{ id: string; item_code: string; qty_new: number; qty_used: number; item: { name: string; unit: string | null } | null }[]>([]);
  useEffect(() => {
    if (!report) return;
    supabase.from('stock_moves').select('id,item_code,qty_new,qty_used,item:items(name,unit)').eq('report_id', report.id)
      .then(({ data }) => setUsed((data as unknown as typeof used) ?? []));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [report?.id]);
  const stockErr = useStock ? linesError(lines, 'out') : null;

  // Lỗi từng ô bắt buộc (§11): hiện inline ngay dưới ô
  const errs = useMemo(() => {
    const e: Record<string, string> = {};
    if (!group) e.group = 'Chọn loại báo cáo';
    if (!taskType) e.taskType = 'Chọn công việc';
    if (!startedAt) e.startedAt = 'Nhập thời gian bắt đầu';
    if (endedAt && startedAt && endedAt < startedAt) e.endedAt = 'Kết thúc phải sau Bắt đầu';
    if (!warehouse) e.warehouse = 'Chọn kho';
    if (btbd) {
      if (!cause.trim()) e.cause = 'Nhập nguyên nhân';
      if (!machine.trim()) e.machine = 'Nhập máy móc thiết bị';
      if (!staff.trim()) e.staff = 'Chọn nhân viên bảo trì';
      if (!endedAt) e.endedAt = 'Chọn thời gian kết thúc';
    }
    if (!content.trim()) e.content = 'Nhập nội dung công việc';
    if (split) {
      if (!cai && !cause.trim()) e.cause = 'Nhập nguyên nhân';
      if (!cai && !measure.trim()) e.measure = 'Nhập biện pháp thực hiện';
    } else if (!causeAction.trim()) e.causeAction = btbd ? 'Nhập biện pháp khắc phục' : 'Nhập nguyên nhân và biện pháp';
    return e;
  }, [group, taskType, startedAt, endedAt, warehouse, content, causeAction, cause, measure, split, cai, btbd, machine, staff]);
  const valid = Object.keys(errs).length === 0 && !stockErr && !startBad && !endBad;
  const fe = (k: string) => (touched[k] && errs[k] ? <span className="field-err">{errs[k]}</span> : null);
  const touch = (k: string) => () => setTouched((t) => ({ ...t, [k]: true }));
  const contentField = (
      <label className="field">{cai ? 'Nội dung' : group === 'su_co' ? 'Nội dung sự cố' : 'Nội dung công việc'} *
        <textarea className="input" rows={3} value={content} maxLength={MAX.text} onChange={(e) => setContent(e.target.value)} onBlur={touch('content')} />
        <span className="counter">{content.length}/{MAX.text}</span>
        {fe('content')}
      </label>
  );

  const save = async () => {
    if (!valid) return;
    setSaving(true);
    setMsg(null);
    const row = {
      task_type: taskType,
      started_at: fromLocalInput(startedAt),
      ended_at: endedAt ? fromLocalInput(endedAt) : null,
      warehouse,
      asset_code: cai ? null : assetCode.trim() || null,
      error_code: btbd || cai ? null : errorCode.trim() || null,
      voting_code: btbd ? report?.voting_code ?? null : null, // không còn nhập: dùng mã CV-… chung
      machine: btbd ? machine.trim() : null,
      staff_name: btbd ? staff.trim() : null,
      content: content.trim(),
      cause_action: split ? '' : causeAction.trim(),
      cause: split || btbd ? cause.trim() || null : null,
      measure: split ? measure.trim() || null : null,
      remedy: split ? remedy.trim() || null : null,
      media,
    };
    const res = editing
      ? await supabase.from('work_reports').update(row).eq('id', report!.id).select('id,code').single()
      : await supabase.from('work_reports').insert(row).select('id,code').single();
    if (res.error) { setSaving(false); return setMsg({ ok: false, t: 'Lưu lỗi: ' + res.error.message }); }
    const c = code('CV', res.data.code);
    let done = editing ? `Đã lưu thay đổi ${c}` : `Đã tạo ${c}`;
    let stockFail: string | null = null;
    if (useStock) {
      stockFail = await saveMoves(lines, {
        kind: 'out', moved_at: fromLocalInput(endedAt || startedAt), person: (btbd ? staff.trim() : profile?.full_name) || null,
        purpose: btbd ? 'Bảo dưỡng' : group === 'su_co' ? 'Sửa chữa sự cố' : 'Khác', note: `${c}: ${content.trim()}`.slice(0, 1000), report_id: res.data.id,
      });
      if (!stockFail) done += `, xuất kho ${lines.length} vật tư`;
    }
    const sync = await syncReport(res.data.id, btbd);
    setSaving(false);
    if (stockFail) return onSaved(`${done} nhưng CHƯA xuất được kho: ${stockFail}. Vào tab Quản lý kho Vật tư để xuất lại.`, false, res.data.id);
    if (sync) return onSaved(`${done} nhưng chưa lên Google Sheet: ${sync}. Bấm "Đẩy lại" ở dòng đó.`, false, res.data.id);
    onSaved(`${done} và ghi vào Google Sheet`, true, res.data.id);
  };

  return (
    <div className="msheet-scrim" onClick={onClose}>
      <div className="msheet form-sheet" role="dialog" aria-modal onClick={(e) => e.stopPropagation()}>
        <h3>{editing ? `Sửa báo cáo ${code('CV', report!.code)}` : 'Tạo báo cáo'}</h3>

        <div className="field">Loại báo cáo *
          <div className="seg" role="radiogroup">
            {REPORT_GROUPS.map((g) => (
              <button type="button" key={g.value} role="radio" aria-checked={group === g.value} className={'seg-btn ' + (group === g.value ? 'on warn' : '')}
                onClick={() => { if (g.value !== group) { setGroup(g.value); setTaskType(''); } }}>{g.label}</button>
            ))}
          </div>
        </div>

        {group && <label className="field">{group === 'su_co' ? 'Loại sự cố' : 'Loại công việc'} *
          <select className="input" value={taskType} onChange={(e) => setTaskType(e.target.value)}>
            <option value="">— Chọn —</option>
            {TASK_TYPES.filter((t) => t.group === group).map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
        </label>}

        {taskType && <>
        <label className="field">Kho *
          <select className="input" value={warehouse} onChange={(e) => setWarehouse(e.target.value)} onBlur={touch('warehouse')}>
            <option value="">— Chọn kho —</option>
            {WAREHOUSES.map((w) => <option key={w.value} value={w.value}>{w.label}</option>)}
          </select>
          {fe('warehouse')}
        </label>

        {btbd && contentField}

        {!cai && <label className="field">{btbd ? 'Equipment code / Mã số thiết bị' : 'Mã số MMTB'}
          <input className="input" list="dl-machine" placeholder="Gõ hoặc chọn" value={assetCode} maxLength={MAX.code} onChange={(e) => onAsset(e.target.value)} />
          <datalist id="dl-machine">{catalog.filter((c) => c.kind === 'machine').map((c) => <option key={c.code} value={c.code}>{c.name} · {c.grp}</option>)}</datalist>
        </label>}

        {btbd ? <>
          <label className="field">Machine / Máy móc thiết bị *
            <input className="input" value={machine} maxLength={MAX.name} onChange={(e) => setMachine(e.target.value)} onBlur={touch('machine')} placeholder="Tự điền khi chọn mã thiết bị" />
            {fe('machine')}
          </label>
          <label className="field">Maintenance staff / Nhân viên bảo trì *
            <input className="input" list="dl-staff" placeholder="Gõ hoặc chọn" value={staff} maxLength={100} onChange={(e) => setStaff(e.target.value)} onBlur={touch('staff')} />
            <datalist id="dl-staff">{staffOpts.map((n) => <option key={n} value={n} />)}</datalist>
            {fe('staff')}
          </label>
        </> : cai ? null : (
          <label className="field">Mã lỗi
            <input className="input" list="dl-error" placeholder="Gõ hoặc chọn" value={errorCode} maxLength={MAX.code} onChange={(e) => setErrorCode(e.target.value.toUpperCase())} />
            <datalist id="dl-error">{catalog.filter((c) => c.kind === 'error').map((c) => <option key={c.code} value={c.code}>{c.grp}</option>)}</datalist>
          </label>
        )}

        {!btbd && contentField}

        {btbd && (
          <label className="field">Cause / Nguyên nhân *
            <textarea className="input" rows={3} value={cause} maxLength={MAX.text} onChange={(e) => setCause(e.target.value)} onBlur={touch('cause')} />
            <span className="counter">{cause.length}/{MAX.text}</span>
            {fe('cause')}
          </label>
        )}

        {split ? <>
          {legacy && <div className="field">Nguyên nhân và biện pháp (nhập trước đây)<div className="pre small muted">{legacy}</div></div>}
          {([
            ['cause', 'Nguyên nhân', cause, setCause, !cai],
            ['measure', 'Biện pháp thực hiện', measure, setMeasure, !cai],
            ['remedy', 'Biện pháp khắc phục', remedy, setRemedy, false],
          ] as const).map(([k, l, v, set, req]) => (
            <label className="field" key={k}>{l}{req ? ' *' : ''}
              <textarea className="input" rows={3} value={v} maxLength={MAX.text} onChange={(e) => set(e.target.value)} onBlur={touch(k)} />
              <span className="counter">{v.length}/{MAX.text}</span>
              {!req && <span className="small muted">Không bắt buộc.</span>}
              {fe(k)}
            </label>
          ))}
        </> : (
          <label className="field">{btbd ? 'Remedies / Biện pháp khắc phục' : 'Nguyên nhân và biện pháp thực hiện'} *
            <textarea className="input" rows={3} value={causeAction} maxLength={MAX.text} onChange={(e) => setCauseAction(e.target.value)} onBlur={touch('causeAction')} />
            <span className="counter">{causeAction.length}/{MAX.text}</span>
            {fe('causeAction')}
          </label>
        )}

        <label className="field">Thời gian bắt đầu *
          <DateTimeQuick value={startedAt} onChange={setStartedAt} onBlur={touch('startedAt')} onInvalid={setStartBad} noFuture
            quick={[
              { label: 'Bây giờ', value: nowLocal },
              { label: '30 phút trước', value: () => minusMin(30, endedAt || undefined) },
              { label: '1 giờ trước', value: () => minusMin(60, endedAt || undefined) },
              { label: '2 giờ trước', value: () => minusMin(120, endedAt || undefined) },
              { label: '4 giờ trước', value: () => minusMin(240, endedAt || undefined) },
            ]} />
          {fe('startedAt')}
        </label>

        <label className="field">Thời gian kết thúc{btbd ? ' *' : ''}
          <DateTimeQuick value={endedAt} onChange={setEndedAt} onBlur={touch('endedAt')} onInvalid={setEndBad} noFuture clearable={!btbd}
            quick={[{ label: 'Bây giờ', value: nowLocal }]} />
          {endedAt && startedAt && endedAt >= startedAt ? <span className="small muted">Thời gian thực hiện: {dur(startedAt, endedAt)} → báo cáo <b>Hoàn tất</b>.</span>
            : !btbd && <span className="small muted">Không bắt buộc. Điền thì báo cáo tự Hoàn tất.</span>}
          {fe('endedAt')}
        </label>

        <MediaPicker media={media} setMedia={setMedia} onUploading={setUploading} />

        {used.length > 0 && (
          <div className="field">Vật tư đã xuất theo báo cáo này
            {used.map((u) => <div key={u.id} className="small">• {u.item_code} {u.item?.name}: {u.qty_new + u.qty_used} {u.item?.unit}</div>)}
          </div>
        )}
        <div className="field">Có xuất hàng không?
          <div className="seg" role="radiogroup">
            {([[false, 'Không'], [true, 'Có']] as const).map(([v, l]) => (
              <button type="button" key={l} role="radio" aria-checked={useStock === v} className={'seg-btn ' + (useStock === v ? 'on warn' : '')} onClick={() => setUseStock(v)}>{l}</button>
            ))}
          </div>
        </div>
        {useStock && <MoveLines kind="out" lines={lines} onChange={setLines} />}
        {useStock && lines.length > 0 && stockErr && <span className="field-err">{stockErr}</span>}

        </>}

        <Msg m={msg} />
        <div className="dialog-actions">
          <button className="btn" onClick={onClose}>Hủy</button>
          <button className="btn primary" disabled={!valid || saving || uploading > 0} onClick={save}
            title={!valid ? 'Điền đủ các ô có dấu *' : undefined}>
            {saving ? 'Đang lưu…' : editing ? 'Lưu thay đổi' : endedAt ? 'Tạo & Hoàn tất' : 'Tạo báo cáo'}
          </button>
        </div>

        {editing && <LogList reportId={report!.id} />}
      </div>
    </div>
  );
}
