import { useCallback, useEffect, useRef, useState } from 'react';

export type MsgState = { ok: boolean; t: string } | null;

/** Thông báo inline sau thao tác (§9): msg ok / msg err */
export default function Msg({ m }: { m: MsgState }) {
  if (!m) return null;
  return <div className={'msg ' + (m.ok ? 'ok' : 'err')} role="status">{m.t}</div>;
}

/** Tự ẩn thông báo thành công sau vài giây; lỗi giữ đến khi có thông báo mới */
export function useMsg(ms = 5000) {
  const [m, setM] = useState<MsgState>(null);
  const timer = useRef<number | undefined>(undefined);
  const set = useCallback((v: MsgState) => {
    window.clearTimeout(timer.current);
    setM(v);
    if (v?.ok) timer.current = window.setTimeout(() => setM(null), ms);
  }, [ms]);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return [m, set] as const;
}
