# BTBD Kho M12

Vite + React + TypeScript, hàm Vercel trong `api/`, Supabase (Auth, Postgres, Storage, RLS).
Đăng nhập: Google hoặc mã OTP gửi về email (tạm mở cho mọi email, migration-011).

## Chạy trên máy
```
cp .env.example .env.local   # điền URL + anon key
npm install
npm run dev
```

## Supabase
Dùng chung project với FleetOps, mọi bảng nằm trong schema `btbd_m12` (phải thêm vào Settings → Data API → Exposed schemas). Chạy lần lượt `supabase/migration-0xx-*.sql`.

## Tab
Cá nhân · Checklist đầu ca · Báo cáo công việc · Xuất nhập kho · Nghiệm thu · Kế hoạch BTBD
