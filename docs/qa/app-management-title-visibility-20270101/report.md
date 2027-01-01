# Quản lý app: tiêu đề màn hình — 2027-01-01

## Kết quả

Ở checkout trước sửa, `appManagement()` đã tạo tiêu đề `Quản lý app` và mô tả trong DOM, nhưng CSS chung đặt `.screen-title { display: none }`. Vì vậy người dùng chỉ thấy nút và bảng, thiếu tên màn hình. Đã giới hạn class `app-management-screen` cho route này và hiển thị tiêu đề/mô tả ở desktop, mobile và trạng thái lỗi tải dữ liệu.

## Kiểm thử

- `python3 -m unittest tests.test_app_management -v`: **6/6 PASS** trên database SQLite tạm.
- `CENTER_EDU_VISUAL_CAPTURE_DIR=/private/tmp/easyup-app-management-title-20270101 node tests/browser/app-management-invoice-workflow.mjs`: **PASS** sau khi thêm fix và assertion tiêu đề. Browser flow bao gồm tạo đăng ký, kích hoạt, lập hóa đơn phí app riêng, đồng bộ thu một phần/toàn bộ, khóa/mở app, xóa đăng ký chưa liên kết, giới hạn quyền Sale và thao tác bàn phím ở màn rộng 390px. Document overflow: **0px**.
- `python3 test_all.py`: **527/527 PASS** (110 root + 385 `tests/` + 32 `modules/tests/`). Runner ghi lại một số screenshot đã track; mình đã khôi phục các artifact đó về đúng commit trước khi cập nhật evidence.
- Browser test dùng database tạm riêng và xóa database/server trong `finally`; không ghi production hoặc demo.
- `node --check static/app.js`, `node --check tests/browser/app-management-invoice-workflow.mjs` và `git diff --check`: **PASS**.

## Screenshot đã xem

- [Màn trống desktop](screenshots/01-empty-desktop.png)
- [Form tạo đăng ký desktop](screenshots/02-create-form-desktop.png)
- [Đăng ký trên mobile](screenshots/03-registered-mobile.png)
- [Lỗi tải danh sách và nút thử lại](screenshots/04-load-error-desktop.png)
- [Màn hình theo vai trò Sale](screenshots/05-sale-role-desktop.png)

## Release và live check — 2027-01-01

- Release owner xác nhận đã deploy đúng `9f6ef82e99721f149e857f6a767ac1b61d24a691`; release trước là `b290982179b045fd4a772c4c476680548c4f1a41`.
- Online SQLite backup `/var/lib/center-edu-backups/pre-9f6ef82e99721f149e857f6a767ac1b61d24a691-20270101.sqlite3` có `integrity_check=ok`; release trước vẫn còn để rollback. DB path và metadata trước/sau không đổi.
- Service active; health nội bộ và HTTPS công khai `ok:true`, HTTP 200.
- Mình tự tải asset công khai và băm lại: `app.js` `30fc5d5259743c6aeade2fe281bd8a8441b359931943138c987871b55cda8440`, `app.css` `306ed682ca9cab8c64f4912feaf4de9c4ad34a9fc410320cf3686fefbef979b6`; cả hai khớp file checkout.
- Release owner dùng profile Admin QA chỉ đọc, xác nhận tiêu đề/mô tả hiển thị ở 1440px và 390px, overflow 0px; chỉ quan sát số lượng một hàng, không đọc giá trị và không sửa/ghi dữ liệu. Screenshot live: `/private/tmp/easyup-app-management-title-9f6ef82-20270101/desktop-title-header.png` và `mobile-390-title-header.png`.
- Receipt đầy đủ ở `edu-customer-followup-20261222/release-receipt.md` trong thư mục bàn giao bên ngoài repo.

## Phạm vi còn mở

`APP-001` vẫn **IN_PROGRESS**: production CRUD persistence chưa được kiểm thử live; demo không có route Quản lý app trong các lần đối chiếu đã ghi. Tiêu đề đã deploy/live pass, nhưng đây không phải bằng chứng cho toàn bộ luồng app management. Không có production CRUD trong đợt này.
