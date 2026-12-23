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

## Kiểm tra production sau phát hành

- Release agent xác nhận `2a6e7b6769129b23d5b702c06e37d1ca3e53a5a0` được deploy sau `6c260a382b63752273d67f19a163bcff51150137`; backup online `/var/lib/center-edu-backups/pre-2a6e7b6769129b23d5b702c06e37d1ca3e53a5a0-20261223.sqlite3` qua SQLite integrity check, mode `0600`; service active và health nội bộ/public đạt.
- Kiểm tra độc lập: public `/api/health` trả `ok: true`; cache-busted `/app.js` và `/app.css` đều khớp byte-for-byte với SHA-256 local của commit `2a6e7b6`.
- Trên UI production, bấm `In hóa đơn` của hóa đơn QA sở hữu `HD-MXGD6CF3` (ghi chú cho biết chưa thu tiền/chưa đối soát). Network ghi nhận GET chi tiết hóa đơn thành công; không thấy request ghi hóa đơn. Orca chặn system print dialog, vì vậy mình dùng export PDF của browser để kiểm tra luồng print CSS. [PDF production](easyup-invoice-live-production.pdf) là PDF một trang, tỷ lệ A4; bản xem có logo/tên/địa chỉ/hotline/web, mã hóa đơn/hợp đồng, khách hàng, khoản thu và số dư.
- Hóa đơn QA production này không có lịch hẹn; lịch hẹn và hai phương thức thanh toán được kiểm tra trên hóa đơn local giả lập. Không có dữ liệu production nào được ghi/sửa/xóa trong lần live check.

## Giới hạn và bước kế

- Demo và production DB không được ghi trong batch này. Demo chỉ được đọc để xác nhận hành động in từng dòng.
- Mẫu in demo còn có số điện thoại/email/phụ huynh, thuế, số tiền bằng chữ và khu vực ký. Bill local chưa lưu đầy đủ các trường này; batch này không tự bịa hoặc tính thêm dữ liệu thuế. Đây là phần còn khác cần xác nhận theo yêu cầu nghiệp vụ trước khi tuyên bố parity mẫu in hoàn toàn.
- Đây là một điểm của `FIN-001`; role/permission finance, đối soát/công nợ/báo cáo và toàn bộ demo parity vẫn mở.

## Rerun print with the current EasyUp logo — 2026-12-23

- Re-ran `python3 -m unittest tests.test_finance_bill_workflow -v` on disposable SQLite: **8/8 PASS**. The browser child used the PNG from public `GET /api/brand` as a local fixture; no production record or setting was changed.
- Visually reviewed [the current local invoice print view](screenshots/06-local-print-recheck-with-easyup-logo.png). It shows the actual EasyUp logo and the configured center name/address/hotline/website with invoice/contract codes, student, course/class line, due schedule, payment methods, total, paid amount and debt. The separate Chromium PDF test above establishes A4 page geometry.
- **Historical source-trace note:** this paragraph described the state before the separate contact projection was implemented. The later [`finance-invoice-contact-20261223` report](../finance-invoice-contact-20261223/report.md) records the implemented, narrowly scoped projection from the invoice-linked student/lead and its parent snapshots, plus role checks and local print evidence. The 2026-12-24 rerun below reconfirms that current behavior.
- VAT, amount-in-words and signature output still have no verified source/rule in the local bill model. `FIN-001` remains `IN_PROGRESS`; no financial totals or payment semantics were changed.

## Current-checkout invoice recheck — 2026-12-23

- Re-ran `CENTER_EDU_TEST_SCREENSHOT=/private/tmp/easyup-finance-bill-recheck-20261223/invoice-create-easyup-logo.png CENTER_EDU_TEST_BRAND_LOGO_PATH=/private/tmp/easyup-finance-bill-recheck-20261223/easyup-logo.png python3 -m unittest tests.test_finance_bill_workflow -v`: **8/8 PASS**. The test harness used disposable local SQLite and only the public logo image as a local fixture.
- Visually inspected the new [invoice print-only screenshot](screenshots/current-recheck/01-invoice-print-only-with-public-easyup-logo.png). The official red EasyUp mark, name, address, hotline, website, invoice/contract, line total, due schedule, split payment methods, collected total and remaining debt render together. The UI print-only test confirms this action does not POST a bill; create/edit/reload are separately tested on the disposable DB.
- This rerun made no production writes. The current screenshots use synthetic local invoice data; exact demo print fields for parent/contact, VAT, amount-in-words and signatures remain unresolved as stated above.

## Current-main finance recheck — 2026-12-24

- On `cfd2e94`, `python3 -m unittest tests.test_finance_bill_workflow tests.test_finance_contract_balance -v` passed **15/15** on disposable SQLite. Coverage includes invoice create/edit/reload, source links, payment/due schedules, totals, legacy migration, print-only no-write, Sale read-only contact access, training-role denial, and contract balance/status recalculation.
- Visually reviewed the new synthetic-data screenshots: [invoice form](/private/tmp/easyup-finance-audit-20261224/invoice.png) and [print view](/private/tmp/easyup-finance-audit-20261224/invoice-print.png). The print includes EasyUp branding, linked student contact, parent contact, line and class, due schedule, split payment methods, total, collected amount, and remaining debt.
- No production or demo business data was written. The screenshots and database are local QA artifacts; no runtime code changed in this recheck.
- VAT, amount-in-words, and signature fields still lack verified source/rules in the local finance model. Exact current demo print parity, full finance roles, and contract/debt/report reconciliation remain open.
