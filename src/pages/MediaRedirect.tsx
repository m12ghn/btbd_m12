import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { signedUrls } from './work/media';

// Link trong Google Sheet: /m?p=<đường dẫn file>. Chỉ người đã đăng nhập và thuộc BTBD mới xem được (RLS của bucket).
const OK = /^\d{4}-\d{2}\/[0-9a-f-]{36}\.[a-z0-9]{2,5}$/i;

export default function MediaRedirect() {
  const [sp] = useSearchParams();
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    const p = sp.get('p') ?? '';
    if (!OK.test(p)) { setErr('Đường dẫn hình không hợp lệ.'); return; }
    signedUrls([p]).then((m) => {
      if (m[p]) location.replace(m[p]);
      else setErr('Không mở được hình: không có quyền hoặc file đã bị xoá.');
    });
  }, [sp]);
  return <div className="center muted">{err ?? 'Đang mở hình…'}</div>;
}
