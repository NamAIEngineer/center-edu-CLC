# Hóa đơn nhiều đợt từ hợp đồng

Ngày: 2026-12-09 (ICT)

Phạm vi: tạo hóa đơn đợt đầu và hóa đơn thu tiếp theo từ một hợp đồng. Đây là một lát cắt QA, không phải xác nhận parity toàn ứng dụng.

## Đối chiếu bản demo

- Mở `/finance/contract` và `/finance/bill/index` ở chế độ chỉ xem; không ghi hoặc xóa dữ liệu demo.
- Hợp đồng mẫu `demo-CS4-HD-93` có tổng phải thu 7.560.000 VND. Hai hóa đơn liên kết cùng hợp đồng lần lượt ghi nhận 7.000.000 VND và 560.000 VND.
- Bản in hóa đơn đầu cho thấy còn nợ 560.000 VND sau lần thu 7.000.000 VND. Bản in hóa đơn sau hiển thị đã trả trước 7.000.000 VND và đợt thu hiện tại 560.000 VND, không lặp lại toàn bộ giá trị hợp đồng.
- Đây là bằng chứng demo hỗ trợ nhiều lần thu gắn cùng hợp đồng. Cách demo cập nhật số đã thu của hợp đồng ngay tại thời điểm xác nhận hóa đơn chưa được quan sát trực tiếp.

## Sửa trong bản local

- Bỏ điều kiện bắt tổng phương thức thanh toán của hóa đơn phải bằng toàn bộ `paid_amount` lũy kế của hợp đồng. Số tiền trên hóa đơn là tiền thực thu của lần này; form vẫn hiển thị tổng đã thu, tiền đã ghi trên hóa đơn trước và phần chưa có hóa đơn.
- Nếu hợp đồng đã có hóa đơn và có phần tiền thực thu chưa được gắn hóa đơn, thao tác `Xuất hóa đơn` tạo dòng cho đúng khoản thu còn lại và bỏ lịch hẹn của hợp đồng để không lặp lịch cũ.
- Hóa đơn đợt đầu giữ nguyên dòng hàng, lịch hẹn và cách xác nhận. Hóa đơn đang `PENDING` chưa được tính vào tổng tiền thu; sau xác nhận, tổng thu tăng đúng bằng khoản thực thu của hóa đơn.
- Không thay đổi số `paid_amount`/`debt_amount` trên hợp đồng khi xác nhận hóa đơn. Hai trường này giữ giá trị lũy kế đã lưu trên hợp đồng; cách demo đồng bộ các trường này sau xác nhận vẫn cần xác minh riêng.

## Kiểm chứng

- `tests/browser/finance-contract-course-catalog-flow.mjs`: PASS trên SQLite tạm mới; 0 lỗi JavaScript trong trình duyệt.
- Luồng đã chạy: tạo hợp đồng có 1.000.000 VND đã thu; tạo hóa đơn đầu với 700.000 VND thực thu; xác nhận; mở lại từ hợp đồng; hệ thống đề xuất phần chưa có hóa đơn 300.000 VND; tạo hóa đơn sau chỉ 300.000 VND, không có lịch hẹn trùng; xác nhận hóa đơn sau.
- Tổng tiền thu được trên hóa đơn đi từ 0 → 700.000 → 1.000.000 VND. Hợp đồng vẫn giữ khoản đã thu lũy kế 1.000.000 VND và công nợ riêng.
- `PYTHONPATH=. python3 -m unittest tests.test_finance_bill_workflow`: 6/6 đạt.
- `node --check static/app.js`, `node --check tests/browser/finance-contract-course-catalog-flow.mjs` và `git diff --check`: đạt.
- Database test dùng riêng trong thư mục tạm; test script dừng server và dọn thư mục tạm. Không CRUD lên database workspace, demo hoặc production.

## Ảnh chụp

- [Hợp đồng và danh sách](screenshots/01-contract-list.png)
- [Dòng học phí hợp đồng](screenshots/02-contract-line-items.png)
- [Lịch hẹn hợp đồng](screenshots/03-contract-schedule.png)
- [Hóa đơn đầu từ hợp đồng](screenshots/04-initial-invoice.png)
- [Hóa đơn đầu với khoản thu một phần](screenshots/05-partial-payment.png)
- [Hóa đơn đầu đang chờ xác nhận](screenshots/06-first-invoice-pending.png)
- [Hóa đơn đầu sau xác nhận](screenshots/07-first-invoice-confirmed.png)
- [Hóa đơn đợt tiếp theo 300.000 VND](screenshots/08-follow-up-invoice.png)
- [Hóa đơn sau đang chờ xác nhận](screenshots/09-follow-up-pending.png)
- [Hóa đơn sau đã xác nhận](screenshots/10-follow-up-confirmed.png)
- [Hợp đồng còn nguyên sau khi tải lại](screenshots/11-contract-persistence.png)

## Giới hạn còn lại

- Chưa xác minh cách demo cập nhật số đã thu/công nợ trên hợp đồng sau khi xác nhận hóa đơn. Bản local hiện giữ số lũy kế trên hợp đồng tách riêng, tránh cộng trùng vào khoản người dùng đã nhập.
- Các bước tạo, sửa, xóa hóa đơn ngoài luồng hợp đồng và các role khác chưa được kiểm thử trong lát cắt này.

## Production

- Commit `75480582edd93ea60d88c096c3f1ddc3b7efa09d` đã được đẩy lên `main` và triển khai tại `/srv/center-edu/releases/75480582edd93ea60d88c096c3f1ddc3b7efa09d`.
- Trước khi đổi release, SQLite online backup được tạo tại `/var/lib/center-edu/backups/pre-7548058.sqlite3`, mode `0600`, `integrity_check=ok`.
- Sau triển khai, `center-edu.service` active, local/public health OK, hash `/app.js` và `/app.css` trùng mã release. Database đang chạy và bản backup có integrity `ok`, cùng 82 bảng và cùng số dòng ở tất cả bảng.
- Không có CRUD production hoặc demo trong đợt này; database workspace và dữ liệu nghiệp vụ đang có được giữ nguyên.
