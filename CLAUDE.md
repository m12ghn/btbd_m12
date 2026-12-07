# BTBD Kho M12

Vite + React + TypeScript, Vercel (`api/*.js`), Supabase dùng chung project với FleetOps.

## Quy tắc
- Tiếng Việt. Không đưa bí mật vào code/chat.
- **Mọi bảng BTBD nằm trong schema `btbd_m12`.** Không sửa bảng, trigger, policy của schema `public` hay của FleetOps.
- Mọi bảng bật RLS, policy kiểm `btbd_m12.is_member()`. SQL viết thành `supabase/migration-0xx-*.sql`.
- Bucket của BTBD đặt tiền tố `btbd-`.
- **UI/UX theo `docs/UI-UX-RULES.md`**, dùng component trong `src/components` (PageHead, FilterBar, TableTools, Dialog, Msg, EmptyState) và `src/lib/fmt.ts`, `src/lib/perm.ts` (`canAccess`). Không dùng `alert/confirm/prompt`.
- Mỗi thay đổi: tăng `version` trong `package.json` + thêm mục `CHANGELOG.md`.
- Commit kết thúc bằng dòng `Co-Authored-By`.
