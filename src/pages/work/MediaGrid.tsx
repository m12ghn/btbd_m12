import { useEffect, useState } from 'react';
import type { MediaItem } from './constants';
import { signedUrls } from './media';

export default function MediaGrid({ items, onRemove }: { items: MediaItem[]; onRemove?: (i: number) => void }) {
  const [urls, setUrls] = useState<Record<string, string>>({});
  useEffect(() => { signedUrls(items.map((m) => m.path)).then(setUrls); }, [items]);
  if (!items.length) return null;
  return (
    <div className="media-grid">
      {items.map((m, i) => (
        <div className="media-cell" key={m.path}>
          {m.type === 'video'
            ? <video src={urls[m.path]} controls preload="metadata" />
            : <a href={urls[m.path]} target="_blank" rel="noreferrer"><img src={urls[m.path]} alt={m.name} /></a>}
          {onRemove && <button type="button" className="media-x" onClick={() => onRemove(i)}>×</button>}
        </div>
      ))}
    </div>
  );
}
