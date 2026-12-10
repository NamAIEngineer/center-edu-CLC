# Hóa đơn: liên kết lớp theo từng dòng

Ngày kiểm tra: 10/12/2026

## Đối chiếu

- Ảnh form demo đã chụp ở `docs/qa/live-followup-20261210/screenshots/demo-invoice-create-modal.png` có cột **Lớp học** theo từng khoản thu.
- Trước sửa, form hóa đơn EasyUp không có cột chọn lớp. Hợp đồng có lớp nhưng lúc sinh hóa đơn không đưa liên kết đó vào dòng hóa đơn.
- Sau sửa, form EasyUp có dropdown lớp theo từng dòng; danh sách được giới hạn theo khóa của dòng. Backend kiểm tra lớp tồn tại trong phạm vi người dùng và lớp thuộc khóa đã chọn.
- Khi sửa hóa đơn cũ, mã lớp lịch sử được giữ nếu dropdown chưa bị đổi; chỉ xóa khi người dùng chủ động bỏ chọn.
- Chi tiết và bản in hóa đơn cũng hiển thị lớp. Nếu API danh sách lớp lỗi, form không mở trong trạng thái im lặng để tránh lưu nhầm hóa đơn mất liên kết.

## Bằng chứng browser

- `screenshots/invoice-create-with-class.png`: form tạo hóa đơn với dropdown lớp được chọn.
- `screenshots/invoice-from-contract-prefilled-class.png`: xuất hóa đơn từ hợp đồng; lớp của từng dòng khóa tự điền vào dropdown.
- `screenshots/invoice-create-with-class-view.png`: hóa đơn đã lưu và tải lại; lớp hiện trong cột chi tiết cùng tổng tiền, đã thu và còn nợ.
- Browser test tạo hóa đơn `900.000 VND`, ghi nhận `500.000 VND`, đặt lịch `400.000 VND`, tải lại, sửa nội dung, rồi mở chi tiết và xác nhận lớp còn nguyên.
- `tests/browser/finance-contract-course-catalog-flow.mjs` — **PASS** trên SQLite tạm: hợp đồng có lớp → hóa đơn giữ liên kết lớp → hóa đơn đợt thu tiếp theo cũng giữ lớp; xác nhận, tải lại và kiểm tra số tiền vẫn đạt.

## Kiểm thử

- `python3 -m unittest discover -s tests -p 'test_finance_bill_workflow.py' -v` — **PASS**, 8 tests. Có API CRUD, kiểm tra từ chối lớp sai khóa, migration DB cũ không mất dòng hóa đơn, và browser E2E trên SQLite tạm.
- `python3 -m unittest discover -s tests -p 'test_staff_permission_groups.py' -v` — **PASS**, 8 tests; Sale-only bị từ chối danh mục lớp hóa đơn, nhóm Tài chính được phép.
- `CENTER_EDU_EVIDENCE_DIR=/tmp/center-edu-invoice-class-parity-20261210 node tests/browser/finance-contract-course-catalog-flow.mjs` — **PASS**, 0 lỗi trang; contract → invoice → follow-up invoice.
- `python3 -m py_compile app.py` — **PASS**.
- `node --check static/app.js` và `node --check tests/browser/finance-bill-workflow.mjs` — **PASS**.
- `git diff --check` — **PASS**.

## Ranh giới dữ liệu và triển khai

Toàn bộ dữ liệu kiểm thử dùng DB tạm trong thư mục temporary của test và được xóa khi test kết thúc. Không sửa database workspace, demo hay dữ liệu khách production.

**Đã deploy ngày 10/12/2026:** commit `b2a203dc44cb6bca706cc41605f538afedec319c` được đẩy lên `origin/main` và chạy ở `/srv/center-edu/releases/b2a203dc44cb6bca706cc41605f538afedec319c`. `center-edu.service` hoạt động; health cục bộ/công khai trả HTTP 200; route CRM công khai trả HTTP 200; hash của `app.js`, `app.css` và `modules/crm_routes.js` trùng với release. DB production qua `quick_check=ok`; schema liên kết lớp có mặt; row hash và số dòng trước/sau migration không đổi. Có bản SQLite online backup trước đổi release tại `/var/lib/center-edu/backups/pre-b2a203d-20261210.sqlite3` với quyền `0600`. Không chạy CRUD nghiệp vụ trên production.

**Cần làm rõ ở một lượt acceptance sau:** quyền liệt kê lớp của vai trò quản trị là toàn cục, còn hóa đơn giữ `branch` dạng văn bản. Bằng chứng hiện có xác nhận lớp bị giới hạn theo phạm vi tài khoản nếu tài khoản có branch entity scope, nhưng chưa xác định chính sách demo có yêu cầu ràng buộc lớp theo chuỗi chi nhánh ghi trên hóa đơn hay không. Chưa kết luận đây là lỗi.

Phạm vi batch này là liên kết lớp trên hóa đơn. Nó không chứng minh toàn bộ app đã đạt parity; acceptance toàn app vẫn còn các nhóm khác cần kiểm tra.
