import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { supabase } from '../lib/supabase';
import { canAccess } from '../lib/perm';
import Msg, { useMsg } from '../components/Msg';
import EmptyState from '../components/EmptyState';
import IssueTable from './checklist/IssueTable';
import IssueForm from './checklist/IssueForm';
import GoogleLink from './GoogleLink';
import MyPlan from './plan/MyPlan';
import { useMembers } from './checklist/useMembers';
import { ISSUE_SELECT, type IssueRow } from './checklist/constants';
import PageHead from '../components/PageHead';
import { fmtD } from '../lib/fmt';
import { WAREHOUSES, label } from './work/constants';

const ROLE_LABEL: Record<string, string> = { staff: 'Nhân viên', lead: 'Trưởng ca', manager: 'Quản lý', dev: 'Dev' };

export default function ProfilePage() {
  const { profile, session } = useAuth();
  const members = useMembers();
  const [tasks, setTasks] = useState<IssueRow[] | null>(null);
  const [form, setForm] = useState<IssueRow | null>(null);
  const [msg, setMsg] = useMsg();
  const meId = profile?.id;

  // Việc được giao cho tôi, chưa xong; ưu tiên Cao lên đầu
  const load = useCallback(async () => {
    if (!meId) return;
    const { data } = await supabase.from('shift_issues').select(ISSUE_SELECT)
      .contains('assignee_ids', [meId]).eq('kind', 'task').eq('status', 'open').order('created_at', { ascending: false }).limit(200);
    const rank = { high: 0, medium: 1, low: 2 } as const;
    setTasks(((data as unknown as IssueRow[]) ?? []).sort((a, b) => rank[a.priority] - rank[b.priority]));
  }, [meId]);
  useEffect(() => { load(); }, [load]);
  const canEdit = canAccess(profile, 'checklist.edit');

  return (
    <div>
      <PageHead eyebrow="BTBD Kho · Cá nhân" title="Trang cá nhân" sub="Thông tin tài khoản đang đăng nhập" />
      <div className="card profile">
        {profile?.avatar_url && <img className="avatar" src={profile.avatar_url} alt="" referrerPolicy="no-referrer" />}
        <dl className="kv">
          <dt>Họ tên</dt><dd>{profile?.full_name || '—'}</dd>
          <dt>Email</dt><dd>{session?.user.email}</dd>
          <dt>Vai trò</dt><dd>{profile ? ROLE_LABEL[profile.role] : 'Chưa có hồ sơ'}</dd>
          <dt>Kho</dt><dd>{profile?.warehouse ? label(WAREHOUSES, profile.warehouse) : '—'}</dd>
          <dt>Tham gia</dt><dd>{fmtD((profile as { created_at?: string } | null)?.created_at)}</dd>
        </dl>
      </div>

      {profile?.role === 'dev' && <GoogleLink />}

      {profile?.full_name && canAccess(profile, 'plan.view') && <MyPlan fullName={profile.full_name} />}

      <h2 className="sec-title">Việc được giao cho tôi {tasks && tasks.length > 0 && <span className="tag warn">{tasks.length}</span>}</h2>
      <Msg m={msg} />
      {tasks === null ? <div className="card skeleton" /> : tasks.length === 0 ? (
        <EmptyState title="Không có việc đang chờ">Chưa ai giao việc nào cho bạn. Xem tất cả ở <Link to="/checklist">Checklist ca</Link>.</EmptyState>
      ) : (
        <IssueTable kind="task" rows={tasks} members={members} meId={meId} canEdit={canEdit} onEdit={setForm} onChanged={(m) => { setMsg(m); load(); }} />
      )}
      {form && <IssueForm kind="task" issue={form} members={members} onClose={() => setForm(null)} onSaved={(t) => { setForm(null); setMsg({ ok: true, t }); load(); }} />}
    </div>
  );
}
