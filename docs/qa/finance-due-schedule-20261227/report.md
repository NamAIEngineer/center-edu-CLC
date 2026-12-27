# Hóa đơn: cảnh báo lịch hẹn vượt công nợ — 2026-12-27

## Phát hiện

- Khi nhập tiền thực thu, công nợ còn lại giảm nhưng tổng lịch hẹn đóng tiền giữ nguyên. API đã từ chối hóa đơn có tổng lịch hẹn lớn hơn công nợ; trước thay đổi, người dùng chỉ nhận lỗi tiếng Anh sau khi bấm lưu.
- Form nay hiển thị tổng lịch hẹn cạnh tổng tiền, đã thu và công nợ. Khi lịch hẹn vượt công nợ, form hiện số tiền vượt cần giảm trước khi lưu. Backend tiếp tục kiểm tra điều kiện này và trả thông báo tiếng Việt; không tự sửa lịch trả góp hay tiền thực thu.

## Bằng chứng

- [Cảnh báo ngay trong form](screenshots/invoice-due-schedule-over-debt-warning.png): tổng tiền 900.000 VND, đã thu 500.000 VND, công nợ 400.000 VND, lịch hẹn 500.000 VND; form hướng dẫn giảm 100.000 VND.
- Browser E2E nhập lịch hẹn vượt nợ, xác nhận thông báo tiếng Việt sau phản hồi API và kiểm tra invoice không được tạo. Sau đó test giảm lịch hẹn về đúng công nợ, tiếp tục tạo hóa đơn hợp lệ, tải lại, chỉnh sửa và mở luồng in.
- `python3 -m unittest tests.test_finance_bill_workflow -v` — **PASS, 10/10** (API, migration, quyền Sale và browser E2E trên SQLite tạm).
- `python3 -m unittest tests.test_staff_permission_groups -v` — **PASS, 17/17**.
- `CENTER_EDU_VISUAL_CAPTURE_DIR=/tmp/easyup-app-management-after-20261227 node tests/browser/app-management-invoice-workflow.mjs` — **PASS**, gồm tạo phí app liên kết hóa đơn, đồng bộ thanh toán từng phần/đủ, khóa/mở app và kiểm tra quyền.
- `node --check static/app.js`, `node --check tests/browser/finance-bill-workflow.mjs`, `node --check tests/browser/app-management-invoice-workflow.mjs`, và `git diff --check` — **PASS**.
- Browser/API tests sử dụng SQLite tạm do test quản lý và dọn sau lượt chạy. Không thay đổi database workspace, demo hay dữ liệu nghiệp vụ production trong lượt này.

## Giới hạn và phát hành

- Chưa xác minh được từ form demo liệu tổng lịch hẹn được tự điều chỉnh hay phải sửa tay; hành vi đó vẫn **chưa xác định**. Candidate giữ nguyên invariant backend và chỉ giúp người dùng thấy chênh lệch trước khi thử lưu.
- Thay đổi nằm trong commit `35291e3327808d516cbc16306e5361faa47970b9`, đã được xác nhận trên `origin/main`. Lần kiểm tra live gần nhất cho thấy production vẫn chạy `9e53056902fdf8fbf469b95caf01dd152cbd9509`; public `app.js`/`app.css` khớp release đó, không khớp commit 35291. ORCA handoff `msg_79e75c5390b8` đang xếp hàng chưa được worker nhận; chưa có deploy receipt hay live test cho cảnh báo lịch thu.
- Đây là một lát sửa form hóa đơn. Nó không đóng goal parity toàn app, các luồng giáo viên/phụ huynh, mọi menu/phân quyền, hoặc các kiểm tra responsive/animation còn lại.
