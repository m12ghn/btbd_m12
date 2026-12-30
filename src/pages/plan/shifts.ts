import { csvRows } from './csv';

export type Shift = { work_date: string; name: string; shift: string };

/** Người trực đúng kho của việc trong ngày (khu vực "KCT Sóng Thần" → người trực Sóng Thần, còn lại HCM20). */
export function onDuty(shifts: Shift[], date: string, area: string | null): string {
  const site = /sóng thần/i.test(area ?? '') ? 'Sóng Thần' : 'HCM20';
  return shifts.filter((s) => s.work_date === date && s.shift.startsWith(site))
    .map((s) => (/đêm/i.test(s.shift) ? `${s.name} (đêm)` : s.name)).join(', ');
}

/** CSV của sheet lịch trực: dòng "Họ và tên", dòng ngày ngay dưới, rồi mỗi người một dòng (cột B là SĐT, bỏ qua). */
export function parseShiftCsv(text: string): Shift[] {
  const rows = csvRows(text);
  const head = rows.findIndex((r) => /họ và tên/i.test(r[0] ?? ''));
  if (head < 0) return [];
  const days = (rows[head + 1] ?? []).map((v) => {
    const m = v.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : null;
  });
  return rows.slice(head + 2).flatMap((r) => {
    const name = (r[0] ?? '').trim();
    const cells = days.flatMap((d, i) => {
      const shift = (r[i] ?? '').replace(/\s+/g, ' ').trim();
      return d && shift ? [{ work_date: d, name, shift }] : [];
    });
    return name && cells.length >= 5 ? cells : [];
  });
}
