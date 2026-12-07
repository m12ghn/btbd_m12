import type { ReactNode } from 'react';

/** Header trang (§1): eyebrow · h1 · subtitle */
export default function PageHead({ eyebrow, title, sub, actions }: { eyebrow: string; title: string; sub?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="nv-head">
      <div className="nv-head-text">
        <div className="eyebrow">{eyebrow}</div>
        <h1>{title}</h1>
        {sub && <div className="sub">{sub}</div>}
      </div>
      {actions && <div className="nv-head-actions">{actions}</div>}
    </div>
  );
}
