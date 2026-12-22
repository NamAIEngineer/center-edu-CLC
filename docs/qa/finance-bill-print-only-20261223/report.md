# Hóa đơn in thuần trên bảng Finance — 2026-12-23

## Finding

- Trên demo, bảng `/finance/bill/index` có nút in trực tiếp trong từng dòng hóa đơn.
- EasyUp local trước khi sửa chỉ có `Xác nhận` và `Sửa` cho Admin/Staff ở `/finance/bill/index`. Nút `Lưu & In hóa đơn` trong form gọi API POST rồi mới in, nên người dùng cần in lại hóa đơn hiện có không có đường thao tác chỉ đọc.
- Code đã có handler in hóa đơn dùng GET chi tiết rồi dựng bản in; phần sửa nối nút in có tên truy cập được vào handler đó, không thay API hoặc quyền đọc.

## Thay đổi và bằng chứng local

- Admin/Staff có nút `In hóa đơn` trên từng dòng; Sale giữ hành động Xem/In đang có. Nút Admin gọi GET `/api/finance/bills/{id}` và `printFinanceBill`.
- So với bản in demo chỉ đọc, bản local ban đầu thiếu mã hợp đồng, lịch hẹn đóng tiền và phương thức thanh toán. Print renderer hiện lấy các trường này từ chi tiết hóa đơn đã lưu; tiêu đề theo “HÓA ĐƠN THU TIỀN”.
- `tests/browser/finance-bill-workflow.mjs` PASS với server loopback và SQLite dùng riêng: tạo hóa đơn tổng 900.000 VND, thu 500.000 VND, nợ 400.000 VND; hợp đồng QA, lớp học, lịch hẹn 15/12/2026, ghi chú đợt thu và hai phương thức thanh toán; sửa và reload; sau đó bấm nút In trên dòng.
- Browser regression ghi nhận không có POST tới hóa đơn khi bấm In và đọc lại xác nhận trạng thái, tổng tiền, tiền đã thu, ghi chú, các dòng không đổi.
- Print view chứa logo EasyUp thật, tên trung tâm, địa chỉ, hotline, website, mã hóa đơn/hợp đồng, khách hàng, khóa học/lớp, số lượng, đơn giá, ưu đãi, lịch đóng tiền, cách thanh toán, tổng tiền, đã thu và còn nợ. Ảnh đã được mở xem:
  - [Thông tin trung tâm sau khi lưu và tải lại](screenshots/01-brand-settings.png)
  - [A4 in thuần](screenshots/04-print-only.png)
  - [Dòng hóa đơn và nút In](screenshots/05-admin-invoice-list.png)
  - [Lưu & In hiện có](screenshots/03-save-and-print.png)
- Browser tạo PDF thật bằng Chromium; `file` xác nhận một trang PDF 1.4, `sips` render ra 596×843 px (tỷ lệ A4). Bản render đã được mở kiểm tra: nội dung đủ trên một trang, không cắt logo, bảng, lịch hẹn hoặc số tiền. [PDF hóa đơn QA](easyup-invoice-qa.pdf).
- `tests/browser/finance-contract-filters.mjs` PASS trên cùng DB tạm: bộ lọc Finance/Sale và từ chối ghi hợp đồng cho Sale-only.
- `python3 -m unittest tests.test_finance_bill_workflow -v` — **8/8 PASS**; `node --check static/app.js`, `node --check tests/browser/finance-bill-workflow.mjs` và `git diff --check` PASS. DB thử và mật khẩu tạm đã được dọn sau khi dừng server.

## Giới hạn và bước kế

- Demo và production DB không được ghi trong batch này. Demo chỉ được đọc để xác nhận hành động in từng dòng.
- Mẫu in demo còn có số điện thoại/email/phụ huynh, thuế, số tiền bằng chữ và khu vực ký. Bill local chưa lưu đầy đủ các trường này; batch này không tự bịa hoặc tính thêm dữ liệu thuế. Đây là phần còn khác cần xác nhận theo yêu cầu nghiệp vụ trước khi tuyên bố parity mẫu in hoàn toàn.
- Production chưa được kiểm tra nút in mới vì commit chưa phát hành. Sau deploy, dùng hóa đơn tổng hợp QA đã có, không bấm Xác nhận/Sửa, rồi so ảnh bản in và hash live.
- Đây là một điểm của `FIN-001`; role/permission finance, đối soát/công nợ/báo cáo và toàn bộ demo parity vẫn mở.
