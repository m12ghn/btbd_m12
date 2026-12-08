import { useState } from 'react';
import { MAX_FILES, type MediaItem } from './constants';
import { checkFile, uploadFile } from './media';
import MediaGrid from './MediaGrid';

/** Chụp ảnh / quay video / chọn từ máy, tối đa 10 file. Dùng chung cho Báo cáo công việc và Checklist ca. */
export default function MediaPicker({ media, setMedia, onUploading }: {
  media: MediaItem[];
  setMedia: (f: (m: MediaItem[]) => MediaItem[]) => void;
  onUploading: (n: number) => void;
}) {
  const [uploading, setUploading] = useState(0);
  const [err, setErr] = useState<string | null>(null);

  const bump = (d: number) => setUploading((n) => { const v = n + d; onUploading(v); return v; });

  const addFiles = async (files: FileList | null) => {
    if (!files) return;
    const list = Array.from(files);
    if (media.length + list.length > MAX_FILES) return setErr(`Tối đa ${MAX_FILES} ảnh/video, còn được thêm ${MAX_FILES - media.length}.`);
    for (const f of list) { const e = checkFile(f); if (e) return setErr(e); }
    setErr(null);
    bump(list.length);
    for (const f of list) {
      try {
        const item = await uploadFile(f);
        setMedia((m) => [...m, item]);
      } catch (e) {
        setErr((e as Error).message);
      } finally {
        bump(-1);
      }
    }
  };

  return (
    <div className="field">Ảnh / video ({media.length}/{MAX_FILES}) · video tối đa 50MB
      <MediaGrid items={media} onRemove={(i) => setMedia((m) => m.filter((_, j) => j !== i))} />
      {media.length < MAX_FILES && (
        <div className="upload-row">
          <label className="btn">📷 Chụp ảnh
            <input hidden type="file" accept="image/*" capture="environment" onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }} />
          </label>
          <label className="btn">🎥 Quay video
            <input hidden type="file" accept="video/*" capture="environment" onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }} />
          </label>
          <label className="btn">🖼️ Chọn từ máy
            <input hidden type="file" accept="image/*,video/*" multiple onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }} />
          </label>
        </div>
      )}
      {uploading > 0 && <span className="small muted">Đang tải lên {uploading} file…</span>}
      {err && <span className="field-err">{err}</span>}
    </div>
  );
}
