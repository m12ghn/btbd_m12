import { supabase } from '../../lib/supabase';
import { MAX_VIDEO_BYTES, type MediaItem } from './constants';

const BUCKET = 'btbd-work-media';

// Thu nhỏ ảnh về cạnh dài 1600px, JPEG 0.8 để tiết kiệm dung lượng
async function shrinkImage(file: File): Promise<Blob> {
  if (file.type === 'image/gif') return file;
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', 0.8));
    return blob && blob.size < file.size ? blob : file;
  } catch {
    return file; // vd ảnh HEIC trình duyệt không đọc được -> giữ nguyên
  }
}

export function checkFile(file: File): string | null {
  if (file.type.startsWith('video/')) {
    if (file.size > MAX_VIDEO_BYTES) return `Video "${file.name}" quá 50MB, hãy quay ngắn hơn.`;
    return null;
  }
  if (file.type.startsWith('image/')) return null;
  return `"${file.name}" không phải ảnh/video.`;
}

export async function uploadFile(file: File): Promise<MediaItem> {
  const isVideo = file.type.startsWith('video/');
  const body = isVideo ? file : await shrinkImage(file);
  const ext = isVideo ? (file.name.split('.').pop() || 'mp4') : body === file ? (file.name.split('.').pop() || 'jpg') : 'jpg';
  const path = `${new Date().toISOString().slice(0, 7)}/${crypto.randomUUID()}.${ext.toLowerCase()}`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, body, {
    contentType: body instanceof File ? body.type : 'image/jpeg',
  });
  if (error) throw new Error(`Tải "${file.name}" lỗi: ${error.message}`);
  return { path, type: isVideo ? 'video' : 'image', name: file.name };
}

export async function signedUrls(paths: string[]): Promise<Record<string, string>> {
  if (!paths.length) return {};
  const { data } = await supabase.storage.from(BUCKET).createSignedUrls(paths, 3600);
  const out: Record<string, string> = {};
  data?.forEach((d) => { if (d.path && d.signedUrl) out[d.path] = d.signedUrl; });
  return out;
}
