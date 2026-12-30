import { Fragment, useEffect, useState } from 'react';
import TelegramButton from './TelegramButton';
import { syncIssue, syncWarn } from './sync';
import { supabase } from '../../lib/supabase';
import { code, fmtDT, fmtT } from '../../lib/fmt';
import { setHidden } from '../../lib/hide';
import { canAccess, canEditIssue } from '../../lib/perm';
import { useAuth } from '../../auth/AuthProvider';
import { useDialog } from '../../components/Dialog';
import type { MsgState } from '../../components/Msg';
import MediaGrid from '../work/MediaGrid';
import { ISSUE_STATUS, PRIORITY_MAP, isOverdue, issueCode, memberName, type IssueRow, type Kind, type Member } from './constants';

type Props = {
  kind: Kind;
  rows: IssueRow[];
  members: Member[];
  meId?: string;
  canEdit: boolean;
  onEdit?: (r: IssueRow) => void;
  onChanged: (m: MsgState) => void;
};

/** Bảng công việc / sự vụ, dùng chung cho tab Checklist ca và Trang cá nhân */
export default function IssueTable({ kind, rows, members, meId, canEdit, onEdit, onChanged }: Props) {
  const ask = useDialog();
  const { profile } = useAuth();
  const canHide = canAccess(profile, 'record.hide');
  const [openId, setOpenId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const task = kind === 'task';
  const [canSend, setCanSend] = useState(false);
  useEffect(() => { supabase.from('tg_senders').select('email').then(({ data }) => setCanSend(!!data?.length)); }, []);
  const cols = task ? 8 : 5;

  const toggleHide = async (r: IssueRow) => {
    const c = code(issueCode(r.kind), r.code);
    const hide = !r.hidden_at;
    const ok = await ask(hide
      ? { title: `Ẩn ${c}?`, body: 'Người dùng thường sẽ không thấy nữa và dòng này tạm bị xóa khỏi Google Sheet. Dữ liệu vẫn nằm trong Supabase, bấm "Hiện lại" để khôi phục.', ok: 'Ẩn' }
      : { title: `Hiện lại ${c}?`, body: 'Ticket hiện lại cho mọi người và được ghi lại vào Google Sheet.', ok: 'Hiện lại' });
    if (ok === false) return;
    setBusyId(r.id);
    const err = await setHidden('shift_issues', r.id, hide);
    const warn = err ? '' : syncWarn(await syncIssue(r.id));
    setBusyId(null);
    onChanged(err ? { ok: false, t: `${hide ? 'Ẩn' : 'Hiện'} ${c} lỗi: ${err}` } : { ok: true, t: `Đã ${hide ? 'ẩn' : 'hiện lại'} ${c}` + warn });
  };

  const complete = async (r: IssueRow) => {
    const c = code(issueCode(r.kind), r.code);
    const ok = await ask({ title: `Hoàn tất ${c}?`, body: r.description, ok: 'Hoàn tất' });
    if (ok === false) return;
    setBusyId(r.id);
    const { error } = await supabase.from('shift_issues').update({ status: 'done' }).eq('id', r.id);
    const warn = error ? '' : syncWarn(await syncIssue(r.id));
    setBusyId(null);
    onChanged(error ? { ok: false, t: `Hoàn tất ${c} lỗi: ${error.message}` } : { ok: true, t: `Đã hoàn tất ${c}` + warn });
  };

  return (
    <div className="vt-wrap">
      <table className="tbl wr-tbl">
        <thead>
          {task
            ? <tr><th>Mã</th><th>Ưu tiên</th><th>Trạng thái</th><th>Thiết bị / Công việc</th><th>Giao cho</th><th>Dự kiến xong</th><th>Ghi nhận</th><th></th></tr>
            : <tr><th>Mã</th><th>Sự vụ</th><th>Người ghi nhận</th><th>Ngày ghi nhận</th><th></th></tr>}
        </thead>
        <tbody>
          {rows.map((r) => {
            const c = code(issueCode(r.kind), r.code);
            const open = openId === r.id;
            const [st, cls] = ISSUE_STATUS[r.status];
            const pr = PRIORITY_MAP[r.priority];
            const desc = (
              <td data-l={task ? 'Công việc' : 'Sự vụ'} className="wr-main">
                {(r.asset_code || r.machine) && <div className="small muted">{[r.asset_code, r.machine].filter(Boolean).join(' · ')}</div>}
                <button className="wr-content" onClick={() => setOpenId(open ? null : r.id)} aria-expanded={open}>{r.description}</button>
                {r.media?.length > 0 && <div className="small muted">📎 {r.media.length}</div>}
              </td>
            );
            const edit = canEdit && onEdit && canEditIssue(profile, r) && <button className="icon-btn" title="Sửa" aria-label={`Sửa ${c}`} onClick={() => onEdit(r)}>✏️</button>;
            return (
              <Fragment key={r.id}>
                <tr className={(open ? 'open' : '') + (r.hidden_at ? ' is-hidden' : '')}>
                  <td data-l="Mã" className="nowrap">{c}{r.hidden_at && <div><span className="tag muted">Đã ẩn</span></div>}</td>
                  {task ? (
                    <>
                      <td data-l="Ưu tiên"><span className={'tag ' + pr.tone}>{pr.label}</span></td>
                      <td data-l="Trạng thái"><span className={'tag ' + cls}>{st}</span>{isOverdue(r) && <span className="tag bad">Quá hạn</span>}</td>
                      {desc}
                      <td data-l="Giao cho">
                        {r.assignee_ids.length === 0 ? <span className="muted">Chưa giao</span>
                          : r.assignee_ids.map((id) => <div key={id}><b className={id === meId ? 'me' : ''}>@{memberName(members.find((m) => m.id === id))}</b></div>)}
                      </td>
                      <td data-l="Dự kiến xong">
                        {r.due_at ? fmtT(r.due_at) : '—'}
                        {r.completed_at && <div className="small muted">Xong {fmtT(r.completed_at)} · {memberName(r.completer)}</div>}
                      </td>
                      <td data-l="Ghi nhận">{fmtT(r.created_at)}<div className="small muted">{memberName(r.creator)}</div></td>
                    </>
                  ) : (
                    <>
                      {desc}
                      <td data-l="Người ghi nhận">{memberName(r.creator)}</td>
                      <td data-l="Ngày ghi nhận" className="nowrap">{fmtDT(r.created_at)}</td>
                    </>
                  )}
                  <td className="row-actions">
                    {!task && canSend && !r.hidden_at && <TelegramButton row={r} onDone={onChanged} />}
                    {edit}
                    {canHide && <button className="icon-btn" title={r.hidden_at ? 'Hiện lại' : 'Ẩn'} aria-label={`${r.hidden_at ? 'Hiện lại' : 'Ẩn'} ${c}`} disabled={busyId === r.id} onClick={() => toggleHide(r)}>{r.hidden_at ? '👁️' : '🙈'}</button>}
                    {task && r.status === 'open' && !r.hidden_at && canEdit && (
                      <button className="btn ok-btn" disabled={busyId === r.id} onClick={() => complete(r)}>{busyId === r.id ? 'Đang lưu…' : '✔ Hoàn tất'}</button>
                    )}
                  </td>
                </tr>
                {open && (
                  <tr className="detail"><td colSpan={cols}>
                    <div className="pre">{r.description}</div>
                    <MediaGrid items={r.media ?? []} />
                    <div className="small muted">Ghi nhận: {memberName(r.creator)} · {fmtDT(r.created_at)}</div>
                  </td></tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
