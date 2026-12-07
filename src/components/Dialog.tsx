import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';

/** Hộp thoại xác nhận (§9), thay cho confirm()/prompt(). Hiện dạng tấm trượt trên điện thoại. */
type Opts = {
  title: string;
  body?: ReactNode;
  ok?: string;          // nhãn nút hành động
  danger?: boolean;
  input?: { label: string; min?: number; max?: number; match?: string; placeholder?: string };
};
type Ask = (o: Opts) => Promise<string | false>; // trả chuỗi nhập (hoặc '') khi đồng ý, false khi Hủy

const Ctx = createContext<Ask>(async () => false);
export const useDialog = () => useContext(Ctx);

export function DialogProvider({ children }: { children: ReactNode }) {
  const [st, setSt] = useState<(Opts & { resolve: (v: string | false) => void }) | null>(null);
  const [val, setVal] = useState('');

  const ask = useCallback<Ask>((o) => new Promise((resolve) => { setVal(''); setSt({ ...o, resolve }); }), []);
  const close = (v: string | false) => { st?.resolve(v); setSt(null); };

  const inp = st?.input;
  const valid = !inp || ((inp.min == null || val.trim().length >= inp.min) && (inp.match == null || val.trim() === inp.match));

  return (
    <Ctx.Provider value={ask}>
      {children}
      {st && (
        <div className="msheet-scrim" onClick={() => close(false)}>
          <div className="msheet dialog" role="dialog" aria-modal onClick={(e) => e.stopPropagation()}>
            <h3>{st.title}</h3>
            {st.body && <div className="dialog-body">{st.body}</div>}
            {inp && (
              <label className="field">{inp.label}{inp.min ? ' *' : ''}
                <input className="input" autoFocus value={val} maxLength={inp.max ?? 300} placeholder={inp.placeholder}
                  onChange={(e) => setVal(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && valid) close(val.trim()); }} />
              </label>
            )}
            <div className="dialog-actions">
              <button className="btn" onClick={() => close(false)}>Hủy</button>
              <button className={'btn ' + (st.danger ? 'danger' : 'primary')} disabled={!valid} onClick={() => close(val.trim())}>{st.ok ?? 'Đồng ý'}</button>
            </div>
          </div>
        </div>
      )}
    </Ctx.Provider>
  );
}
