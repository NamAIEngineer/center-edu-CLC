# Quản lý app: tiêu đề màn hình — 2027-01-01

## Kết quả

Ở checkout trước sửa, `appManagement()` đã tạo tiêu đề `Quản lý app` và mô tả trong DOM, nhưng CSS chung đặt `.screen-title { display: none }`. Vì vậy người dùng chỉ thấy nút và bảng, thiếu tên màn hình. Đã giới hạn class `app-management-screen` cho route này và hiển thị tiêu đề/mô tả ở desktop, mobile và trạng thái lỗi tải dữ liệu.

## Kiểm thử

- `python3 -m unittest tests.test_app_management -v`: **6/6 PASS** trên database SQLite tạm.
- `CENTER_EDU_VISUAL_CAPTURE_DIR=/private/tmp/easyup-app-management-title-20270101 node tests/browser/app-management-invoice-workflow.mjs`: **PASS** sau khi thêm fix và assertion tiêu đề. Browser flow bao gồm tạo đăng ký, kích hoạt, lập hóa đơn phí app riêng, đồng bộ thu một phần/toàn bộ, khóa/mở app, xóa đăng ký chưa liên kết, giới hạn quyền Sale và thao tác bàn phím ở màn rộng 390px. Document overflow: **0px**.
- Browser test dùng database tạm riêng và xóa database/server trong `finally`; không ghi production hoặc demo.
- `node --check static/app.js`, `node --check tests/browser/app-management-invoice-workflow.mjs` và `git diff --check`: **PASS**.

## Screenshot đã xem

- [Màn trống desktop](screenshots/01-empty-desktop.png)
- [Form tạo đăng ký desktop](screenshots/02-create-form-desktop.png)
- [Đăng ký trên mobile](screenshots/03-registered-mobile.png)
- [Lỗi tải danh sách và nút thử lại](screenshots/04-load-error-desktop.png)
- [Màn hình theo vai trò Sale](screenshots/05-sale-role-desktop.png)

## Phạm vi còn mở

`APP-001` vẫn **IN_PROGRESS**. Demo không có route Quản lý app trong các lần đối chiếu đã ghi; vì browser access host hiện không khả dụng, chưa có đối chiếu demo mới. Bản sửa này chưa được publish hoặc deploy; chưa làm thay đổi dữ liệu production.
