/** Tách CSV thành dòng/ô (hỗ trợ ô có dấu nháy, xuống dòng). */
export function csvRows(text: string) {
  const rows: string[][] = [];
  let row: string[] = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') { cell += '"'; i++; }
      else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell.replace(/\r$/, '')); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  row.push(cell); rows.push(row);
  return rows;
}

/** Đọc CSV tab LICH_NGAY_TUAN (Ngày, Event, Khu vực, Thiết bị, Công việc, Nhân sự, Tiến độ, Vật tư, Ghi chú).
 *  Cách tạo `key` phải giống api/plan-sync.js để sau này đồng bộ sheet không bị trùng việc. */
export function parsePlanCsv(text: string) {
  const rows = csvRows(text);

  const txt = (v?: string) => (v ?? '').trim();
  const seen = new Map<string, number>();
  return rows.slice(1).flatMap((v) => {
    const m = txt(v[0]).match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    const task = txt(v[4]);
    if (!m || !task) return [];
    const plan_date = `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
    const base = [plan_date, txt(v[2]), txt(v[3]), task].join('|');
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    return [{ key: `${base}|${n}`, plan_date, event: txt(v[1]), area: txt(v[2]), device: txt(v[3]), task,
      staff: txt(v[5]), sheet_progress: txt(v[6]), materials: txt(v[7]), note: txt(v[8]) }];
  });
}
