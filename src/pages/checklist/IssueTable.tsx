import { Fragment, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { code, fmtDT, fmtT } from '../../lib/fmt';
import { useDialog } from '../../components/Dialog';
import type { MsgState } from '../../components/Msg';
import MediaGrid from '../work/MediaGrid';
import { ISSUE_STATUS, PRIORITY_MAP, memberName, type IssueRow } from './constants';

type Props = {
  rows: IssueRow[];
  meId?: string;
  canEdit: boolean;
  onEdit?: (r: IssueRow) => void;
  onChanged: (m: MsgState) => void;
};

/** Bảng sự vụ dùng chung cho tab Checklist ca và Trang cá nhân */
export default function IssueTable({ rows, meId, canEdit, onEdit, onChanged }: Props) {
  const ask = useDialog();
  const [openId, setOpenId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const complete = async (r: IssueRow) => {
    const c = code('SV', r.code);
    const ok = await ask({ title: `Hoàn tất ${c}?`, body: r.description, ok: 'Hoàn tất' });
    if (ok === false) return;
    setBusyId(r.id);
    const { error } = await supabase.from('shift_issues').update({ status: 'done' }).eq('id', r.id);
    setBusyId(null);
    onChanged(error ? { ok: false, t: `Hoàn tất ${c} lỗi: ${error.message}` } : { ok: true, t: `Đã hoàn tất ${c}` });
  };

  return (
    <div className="vt-wrap">
      <table className="tbl wr-tbl">
        <thead>
          <tr><th>Mã</th><th>Ưu tiên</th><th>Trạng thái</th><th>Thiết bị / Sự vụ</th><th>Giao cho</th><th>Ghi nhận</th><th>Hoàn tất</th><th></th></tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const [st, cls] = ISSUE_STATUS[r.status];
            const pr = PRIORITY_MAP[r.priority];
            const open = openId === r.id;
            const mine = !!meId && r.assignee_id === meId;
            return (
              <Fragment key={r.id}>
                <tr className={open ? 'open' : ''}>
                  <td data-l="Mã" className="nowrap">{code('SV', r.code)}</td>
                  <td data-l="Ưu tiên"><span className={'tag ' + pr.tone}>{pr.label}</span></td>
                  <td data-l="Trạng thái"><span className={'tag ' + cls}>{st}</span></td>
                  <td data-l="Sự vụ" className="wr-main">
                    {(r.asset_code || r.machine) && <div className="small muted">{[r.asset_code, r.machine].filter(Boolean).join(' · ')}</div>}
                    <button className="wr-content" onClick={() => setOpenId(open ? null : r.id)} aria-expanded={open}>{r.description}</button>
                    {r.media?.length > 0 && <div className="small muted">📎 {r.media.length}</div>}
                  </td>
                  <td data-l="Giao cho">{r.assignee ? <b className={mine ? 'me' : ''}>@{memberName(r.assignee)}</b> : <span className="muted">Chưa giao</span>}</td>
                  <td data-l="Ghi nhận">{fmtT(r.created_at)}<div className="small muted">{memberName(r.creator)}</div></td>
                  <td data-l="Hoàn tất">{r.completed_at ? <>{fmtT(r.completed_at)}<div className="small muted">{memberName(r.completer)}</div></> : '—'}</td>
                  <td className="row-actions">
                    {canEdit && onEdit && <button className="icon-btn" title="Sửa" aria-label={`Sửa ${code('SV', r.code)}`} onClick={() => onEdit(r)}>✏️</button>}
                    {r.status === 'open' && canEdit && (
                      <button className="btn ok-btn" disabled={busyId === r.id} onClick={() => complete(r)}>{busyId === r.id ? 'Đang lưu…' : '✔ Hoàn tất'}</button>
                    )}
                  </td>
                </tr>
                {open && (
                  <tr className="detail"><td colSpan={8}>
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
