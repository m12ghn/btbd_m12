const tokens = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase()
  .replace(/\(.*?\)/g, ' ').split(/[^a-z]+/).filter(Boolean);

/**
 * Tên tài khoản Google ("Khang Dang") có nằm trong danh sách nhân sự ("Đặng Phúc Khang (đêm), …") không.
 * So theo tập từ, bỏ dấu, không kể thứ tự; cần khớp ít nhất 2 từ để không nhầm người trùng tên.
 */
export function isMine(fullName: string, staff: string): boolean {
  const me = tokens(fullName);
  return staff.split(/[,;+/&\n]/).some((part) => {
    const other = tokens(part);
    const [short, long] = me.length <= other.length ? [me, other] : [other, me];
    return short.length >= 2 && short.every((w) => long.includes(w));
  });
}
