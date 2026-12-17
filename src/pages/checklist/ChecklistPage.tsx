import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { code, fmtD, fmtDT, ymdVN } from '../../lib/fmt';
import { canAccess } from '../../lib/perm';
import { useAuth } from '../../auth/AuthProvider';
import PageHead from '../../components/PageHead';
import { syncAllIssues } from './sync';
import FilterBar, { useUrlFilters, type Filters } from '../../components/FilterBar';
import TableTools, { type XlsxCol } from '../../components/TableTools';
import EmptyState, { NoAccess } from '../../components/EmptyState';
import Msg, { useMsg } from '../../components/Msg';
import IssueForm from './IssueForm';
import IssueTable from './IssueTable';
import { useMembers } from './useMembers';
import { ISSUE_SELECT, ISSUE_STATUS, PRIORITY, PRIORITY_MAP, issueCode, memberName, namesOf, type IssueRow, type Kind, type Member } from './constants';

// Mặc định: tab Công việc, 7 ngày tính cả hôm nay, việc Chưa xong
const DEFAULTS: Filters = { kind: 'task', from: ymdVN(-6), to: ymdVN(0), q: '', status: 'open', priority: '', assignee: '' };

function buildQuery(f: Filters, meId: string | undefined, count: boolean) {
  let q = supabase.from('shift_issues').select(ISSUE_SELECT, count ? { count: 'exact' } : undefined)
    .eq('kind', f.kind)
    .gte('created_at', `${f.from}T00:00:00+07:00`)
    .lte('created_at', `${f.to}T23:59:59.999+07:00`)
    .order('created_at', { ascending: false });
  if (f.kind === 'task') {
    if (f.status) q = q.eq('status', f.status);
    if (f.priority) q = q.eq('priority', f.priority);
    if (f.assignee === 'me' && meId) q = q.contains('assignee_ids', [meId]);
    if (f.assignee === 'none') q = q.eq('assignee_ids', '{}');
  }
  const s = f.q.trim();
  if (s) {
    const m = s.match(/^(?:sv|vc)-?0*(\d+)$/i);
    if (m) q = q.eq('code', Number(m[1]));
    else {
      const v = s.replace(/[,()%*\\]/g, ' ');
      q = q.or(`description.ilike.%${v}%,asset_code.ilike.%${v}%,machine.ilike.%${v}%`);
    }
  }
  return q;
}

const taskCols = (members: Member[]): XlsxCol<IssueRow>[] => [
  { header: 'Mã', value: (r) => code(issueCode(r.kind), r.code), width: 10 },
  { header: 'Ưu tiên', value: (r) => PRIORITY_MAP[r.priority].label, width: 12 },
  { header: 'Trạng thái', value: (r) => ISSUE_STATUS[r.status][0], width: 12 },
  { header: 'Mã thiết bị', value: (r) => r.asset_code, width: 16 },
  { header: 'Tên thiết bị', value: (r) => r.machine, width: 30 },
  { header: 'Mô tả công việc', value: (r) => r.description, width: 50 },
  { header: 'Giao cho', value: (r) => namesOf(r.assignee_ids, members).join(', '), width: 30 },
  { header: 'Dự kiến hoàn tất', value: (r) => (r.due_at ? fmtDT(r.due_at) : null), width: 17 },
  { header: 'Người ghi nhận', value: (r) => memberName(r.creator), width: 22 },
  { header: 'Ghi nhận lúc', value: (r) => fmtDT(r.created_at), width: 17 },
  { header: 'Hoàn tất lúc', value: (r) => (r.completed_at ? fmtDT(r.completed_at) : null), width: 17 },
  { header: 'Người hoàn tất', value: (r) => (r.completer ? memberName(r.completer) : null), width: 22 },
  { header: 'Số ảnh/video', value: (r) => r.media?.length ?? 0, width: 12 },
];

const INCIDENT_COLS: XlsxCol<IssueRow>[] = [
  { header: 'Mã', value: (r) => code(issueCode(r.kind), r.code), width: 10 },
  { header: 'Mã thiết bị', value: (r) => r.asset_code, width: 16 },
  { header: 'Tên thiết bị', value: (r) => r.machine, width: 30 },
  { header: 'Mô tả sự vụ', value: (r) => r.description, width: 60 },
  { header: 'Người ghi nhận', value: (r) => memberName(r.creator), width: 22 },
  { header: 'Ngày ghi nhận', value: (r) => fmtDT(r.created_at), width: 17 },
  { header: 'Số ảnh/video', value: (r) => r.media?.length ?? 0, width: 12 },
];

export default function ChecklistPage() {
  const { profile } = useAuth();
  const members = useMembers();
  const [filters, applyFilters] = useUrlFilters(DEFAULTS);
  const [rows, setRows] = useState<IssueRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(25);
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const [form, setForm] = useState<{ kind: Kind; issue?: IssueRow } | null>(null);
  const [msg, setMsg] = useMsg();
  const [syncing, setSyncing] = useState(false);
  const meId = profile?.id;

  const load = useCallback(async () => {
    setLoading(true);
    const from = (page - 1) * size;
    const { data, error, count } = await buildQuery(filters, meId, true).range(from, from + size - 1);
    setLoadErr(error?.message ?? null);
    setRows((data as unknown as IssueRow[]) ?? []);
    setTotal(count ?? 0);
    setLoading(false);
  }, [filters, page, size, meId]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { setPage(1); }, [filters, size]);

  if (!canAccess(profile, 'checklist.view')) return <NoAccess />;
  const canEdit = canAccess(profile, 'checklist.edit');

  const kind = filters.kind as Kind;
  const task = kind === 'task';
  const fetchAll = async () => {
    const out: IssueRow[] = [];
    for (let i = 0; ; i += 1000) {
      const { data, error } = await buildQuery(filters, meId, false).range(i, i + 999);
      if (error) throw error;
      out.push(...((data as unknown as IssueRow[]) ?? []));
      if (!data || data.length < 1000) break;
    }
    return out;
  };

  const isFiltered = JSON.stringify(filters) !== JSON.stringify(DEFAULTS);
  const sub = <>{fmtD(filters.from)} – {fmtD(filters.to)} · theo ngày ghi nhận, tính cả hôm nay</>;

  return (
    <div>
      <PageHead eyebrow="BTBD Kho · Checklist ca" title="Checklist ca" sub={sub}
        actions={canEdit && <>
          <button className="btn primary" onClick={() => setForm({ kind: 'task' })}>+ Ghi nhận công việc</button>
          <button className="btn" onClick={() => setForm({ kind: 'incident' })}>+ Ghi nhận sự vụ</button>
          <button className="btn" disabled={syncing} onClick={async () => {
            setSyncing(true);
            const r = await syncAllIssues();
            setSyncing(false);
            setMsg(r.fail ? { ok: false, t: `Ghi lên Google Sheet: ${r.ok} thành công, ${r.fail} lỗi (${r.first})` } : { ok: true, t: `Đã ghi ${r.ok} ticket lên Google Sheet` });
          }}>{syncing ? 'Đang ghi…' : '📊 Ghi lại lên Google Sheet'}</button>
        </>} />

      <div className="seg subtabs" role="tablist">
        {([['task', 'Công việc'], ['incident', 'Sự vụ']] as const).map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={kind === k} className={'seg-btn ' + (kind === k ? 'on warn' : '')}
            onClick={() => applyFilters({ ...filters, kind: k })}>{l}</button>
        ))}
      </div>

      <div className="stickytop">
        <FilterBar value={filters} defaults={{ ...DEFAULTS, kind }} onApply={applyFilters}
          searchPlaceholder={task ? 'Mô tả, mã / tên thiết bị, VC-0012' : 'Mô tả, SV-0012'}
          resetTitle="Đặt lại: 7 ngày gần nhất (tính cả hôm nay)"
          selects={task ? [
            { key: 'status', label: 'Trạng thái', options: Object.entries(ISSUE_STATUS).map(([value, [l]]) => ({ value, label: l })) },
            { key: 'priority', label: 'Ưu tiên', options: PRIORITY.map((p) => ({ value: p.value, label: p.label })) },
            { key: 'assignee', label: 'Giao cho', options: [{ value: 'me', label: 'Giao cho tôi' }, { value: 'none', label: 'Chưa giao' }] },
          ] : []} />
      </div>

      <Msg m={msg} />

      {loadErr ? (
        <EmptyState title="Dữ liệu chưa sẵn sàng" tone="err">{loadErr}</EmptyState>
      ) : loading && rows.length === 0 ? (
        <div className="card skeleton" />
      ) : rows.length === 0 ? (
        <EmptyState>
          Không có {task ? 'công việc' : 'sự vụ'} nào khớp bộ lọc.{' '}
          {isFiltered
            ? <>Hãy đổi khoảng ngày hoặc <button className="link" onClick={() => applyFilters(DEFAULTS)}>Xóa bộ lọc</button>.</>
            : canEdit && <>Bấm <button className="link" onClick={() => setForm({ kind })}>+ Ghi nhận {task ? 'công việc' : 'sự vụ'}</button> để thêm mới.</>}
        </EmptyState>
      ) : (
        <>
          <IssueTable kind={kind} rows={rows} members={members} meId={meId} canEdit={canEdit} onEdit={(r) => setForm({ kind: r.kind, issue: r })} onChanged={(m) => { setMsg(m); load(); }} />
          <TableTools<IssueRow> total={total} page={page} size={size} onPage={setPage} onSize={setSize}
            exportName={`${task ? 'cong-viec' : 'su-vu'}_${filters.from}_${filters.to}`} exportCols={task ? taskCols(members) : INCIDENT_COLS} fetchAll={fetchAll}
            onError={(t) => setMsg({ ok: false, t })} />
        </>
      )}

      {form && <IssueForm kind={form.kind} issue={form.issue} members={members} onClose={() => setForm(null)}
        onSaved={(t) => { setForm(null); setMsg({ ok: true, t }); if (form.kind !== kind) applyFilters({ ...filters, kind: form.kind }); else load(); }} />}
    </div>
  );
}
