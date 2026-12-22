import { useState } from 'react';
import { supabase } from '../../lib/supabase';
import { code, fmtDT } from '../../lib/fmt';
import { useDialog } from '../../components/Dialog';
import type { MsgState } from '../../components/Msg';
import { issueCode, type IssueRow } from './constants';

/** Nút gửi 1 sự vụ vào group Telegram. Chỉ hiện với người có trong btbd_m12.tg_senders (RLS chặn ở máy chủ). */
export default function TelegramButton({ row, onDone }: { row: IssueRow; onDone: (m: MsgState) => void }) {
  const ask = useDialog();
  const [busy, setBusy] = useState(false);
  const c = code(issueCode(row.kind), row.code);

  const send = async () => {
    setBusy(true);
    const { data: last } = await supabase.from('tg_queue').select('sent_at').eq('issue_id', row.id).eq('status', 'sent')
      .order('id', { ascending: false }).limit(1);
    const ok = await ask({ title: `Gửi ${c} lên Telegram?`, ok: 'Gửi',
      body: (last?.[0] ? `Đã gửi lúc ${fmtDT(last[0].sent_at)}. Gửi thêm lần nữa?\n` : 'Gửi vào group Chuyên Án Cụm M12.\n') + row.description });
    if (ok === false) { setBusy(false); return; }
    const { data, error } = await supabase.from('tg_queue').insert({ issue_id: row.id }).select('id').single();
    if (error) {
      setBusy(false);
      onDone({ ok: false, t: error.code === '23505' ? `${c} đang chờ gửi` : `Gửi ${c} lỗi: ${error.message}` });
      return;
    }
    for (let i = 0; i < 30; i++) {
      await new Promise((r) => setTimeout(r, 2000));
      const { data: q } = await supabase.from('tg_queue').select('status,error').eq('id', data.id).single();
      if (q?.status === 'sent') { setBusy(false); onDone({ ok: true, t: `Đã gửi ${c} lên Telegram` }); return; }
      if (q?.status === 'failed') { setBusy(false); onDone({ ok: false, t: `Gửi ${c} lỗi: ${q.error}` }); return; }
    }
    setBusy(false);
    onDone({ ok: false, t: `${c} chưa gửi được sau 1 phút. Kiểm tra máy gửi có đang bật, yêu cầu sẽ tự huỷ sau 1 giờ.` });
  };

  return (
    <button className="icon-btn" title="Gửi Telegram" aria-label={`Gửi ${c} lên Telegram`} disabled={busy} onClick={send}>
      {busy ? '⏳' : '📨'}
    </button>
  );
}
