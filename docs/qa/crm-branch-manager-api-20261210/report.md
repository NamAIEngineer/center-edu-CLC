# CRM API: quyền BRANCH_MANAGER

Ngày kiểm tra: 10/12/2026

## Phát hiện và sửa

Chính sách route chỉ cấp cho `BRANCH_MANAGER` trang chủ, dashboard đào tạo, danh sách học viên và trang lớp; route `/crm/potential/index` không được cấp trong `modules/permissions.py`. Tuy vậy, ba service CRM trước đây cho phép role này gọi danh sách, chi tiết và tạo hồ sơ trực tiếp qua API. Tải danh sách sẽ gọi tiếp phần tổng quan, vốn chỉ nhận `ADMIN`/`STAFF`, nên kết quả bị từ chối không nhất quán.

Đã đồng bộ service CRM về chính sách hiện tại: role `BRANCH_MANAGER` bị từ chối ở API liệt kê, đọc chi tiết, tạo/cập nhật hồ sơ và thêm lịch sử chăm sóc. Quyền truy cập route không được mở rộng.

## Kiểm chứng

- `python3 -m unittest tests.test_r19b_people_and_potential -v` — **PASS**, 8 tests. Regression mới xác nhận `BRANCH_MANAGER` nhận HTTP 403 cho route spec CRM và các API list/detail/create/update/follow-up.
- Luồng browser `tests/browser/potential-postsave-actions.mjs` — **PASS** sau thay đổi trên SQLite tạm: Sale/Admin tạo hồ sơ, tải lại, thao tác chăm sóc, học thử, hẹn/điểm test, chờ lớp, hợp đồng/hóa đơn theo quyền và kiểm tra dữ liệu liên kết sau lưu.
- `node tests/test_crm_insights_markup.mjs` — **PASS**, 3 tests.
- `python3 -m py_compile app.py` và `git diff --check` — **PASS**.
- Ảnh dải tổng quan CRM sau khi lưu hai lần chăm sóc: [sale-summary-after-two-events.png](../crm-care-metric-20261210/screenshots/sale-summary-after-two-events.png).

## Ranh giới và phát hành

Các kiểm thử dùng DB tạm và được dọn sau khi chạy. Không dùng DB workspace, demo hoặc production cho CRUD. Chính sách giao diện của `BRANCH_MANAGER` vẫn như trước. Công thức chỉ được xác nhận từ code và fixture local; so sánh công thức trực tiếp với demo vẫn **UNKNOWN**.

Commit `5149090137b715e1a57f3329c685f6c9fc936e5f` đã được đẩy lên `main` và triển khai tại `/srv/center-edu/releases/5149090137b715e1a57f3329c685f6c9fc936e5f` ngày 10/12/2026. `center-edu.service` đang hoạt động; health loopback và public HTTPS trả HTTP 200; route CRM public trả HTTP 200. Hash public của `app.js`, `app.css`, và `modules/crm_routes.js` khớp release.

Trước khi đổi release, đã tạo SQLite online backup tại `/var/lib/center-edu/backups/pre-5149090-20261210.sqlite3`, mode `0600`, `quick_check=ok`. Sau restart, logical dump của DB đang chạy khớp chính xác với backup trước deploy; cả hai có 83 bảng và `quick_check=ok`. Không có CRUD nghiệp vụ production và không có thay đổi schema/dữ liệu từ batch này.
