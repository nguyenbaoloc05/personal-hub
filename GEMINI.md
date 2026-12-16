# Project Rules: Personal Productivity Hub
- Stack: React 19, TypeScript, Vite, Tailwind CSS, shadcn/ui, Lucide icons, Dexie.js (IndexedDB).
- UI/UX: Dark mode mặc định (có nút chuyển Light mode), tối giản, ưu tiên phím tắt (Ctrl+K cho Quick Capture), responsive cho cả desktop và mobile.
- Architecture: Tách rõ src/db/ (schema Dexie), src/features/ (todo, pomodoro, study, analytics), src/components/ui/.
- Constraints: Không thêm backend hay thư viện nặng không cần thiết. Mọi state quan trọng phải lưu vào IndexedDB.
- Verification: Sau mỗi tính năng, luôn chạy `npm run build` và dùng `/browser` kiểm tra không có lỗi console/runtime và không vỡ layout mobile.
