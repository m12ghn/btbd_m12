import { useState } from 'react';
import writeXlsxFile from 'write-excel-file/browser';

/** Công cụ bảng chi tiết (§6): chọn 25/50 dòng, pager "‹ Trước · Trang x/y · Sau ›", tải Excel đủ N dòng theo bộ lọc. */
export type XlsxCol<T> = { header: string; value: (r: T) => string | number | null; width?: number };

type Props<T> = {
  total: number;
  /** Bỏ trống 4 prop phân trang khi danh sách hiện hết và cuộn */
  page?: number;
  size?: number;
  onPage?: (p: number) => void;
  onSize?: (s: number) => void;
  exportName?: string;
  exportCols?: XlsxCol<T>[];
  fetchAll?: () => Promise<T[]>;   // lấy đủ dòng theo bộ lọc hiện tại
  onError?: (t: string) => void;
};

export default function TableTools<T>({ total, page = 1, size = Infinity, onPage, onSize, exportName, exportCols, fetchAll, onError }: Props<T>) {
  const pages = Math.max(1, Math.ceil(total / size));
  const [busy, setBusy] = useState(false);

  const doExport = async () => {
    if (!fetchAll || !exportCols) return;
    setBusy(true);
    try {
      const rows = await fetchAll();
      await writeXlsxFile(rows, {
        columns: exportCols.map((c) => ({
          header: { value: c.header, fontWeight: 'bold' },
          width: c.width ?? 18,
          cell: (r: T) => { const v = c.value(r); return { value: v ?? '' }; },
        })),
      }).toFile(`${exportName ?? 'export'}.xlsx`);
    } catch (e) {
      onError?.('Tải Excel lỗi: ' + (e as Error).message);
    }
    setBusy(false);
  };

  return (
    <div className="tabletools">
      <span className="muted small">{total.toLocaleString('vi-VN')} dòng</span>
      {onSize && (
        <select className="input tt-size" value={size} onChange={(e) => onSize(Number(e.target.value))} aria-label="Số dòng mỗi trang">
          <option value={25}>25 / trang</option>
          <option value={50}>50 / trang</option>
        </select>
      )}
      {onPage && pages > 1 && (
        <span className="pager">
          <button className="btn" disabled={page <= 1} onClick={() => onPage(page - 1)}>‹ Trước</button>
          <span className="small">Trang {page}/{pages}</span>
          <button className="btn" disabled={page >= pages} onClick={() => onPage(page + 1)}>Sau ›</button>
        </span>
      )}
      {fetchAll && total > 0 && (
        <button className="btn tt-xlsx" disabled={busy} onClick={doExport}>{busy ? 'Đang xuất…' : `Tải Excel (đủ ${total.toLocaleString('vi-VN')} dòng)`}</button>
      )}
    </div>
  );
}
