# Bước học viên trong luồng tạo lớp — 2026-12-23

## Phát hiện

Ảnh tham chiếu của demo [`class-students-step-20261209.png`](../class-create-demo-parity-20261208/screenshots/demo-reference/class-students-step-20261209.png) cho thấy bước 3 “Học viên” đang hoạt động, có danh sách ghi danh và nút hoàn tất. Trước sửa, khi lưu lịch local chuyển thẳng sang `/training/class/student/list/{id}`; bước 3 trên wizard không bao giờ xuất hiện. Regression browser được thêm trước sửa đã thất bại đúng tại đây: test chờ URL có trạng thái wizard nhưng trang điều hướng tới `/training/class/student/list/1`.

## Sửa

- Sau khi lưu hai buổi học mỗi tuần, mở cùng danh sách học viên với trạng thái wizard `?wizard=class-create` và đánh dấu “Lớp học” cùng “Lịch học” hoàn tất, “Học viên” đang hoạt động.
- Bước học viên có tìm kiếm, ghi danh, danh sách lớp, “Quay lại” về chi tiết lớp và “Hoàn tất” để chuyển sang màn danh sách roster thông thường.
- Nút ghi danh hiện trạng thái disabled/loading có nhãn “Đang ghi danh…”. Animation quay dùng thời lượng 0,65 giây và tắt khi hệ điều hành chọn reduced motion.
- Không thay đổi API, schema, dữ liệu hoặc phạm vi quyền đọc/ghi.

## Bằng chứng

- Browser regression với SQLite bootstrap tạm: `CENTER_EDU_VISUAL_CAPTURE_DIR=/tmp/easyup-class-student-wizard-20261223 node tests/browser/customer-feedback-class-flow.mjs` — **PASS**. Bao gồm tạo lớp, hai buổi/tuần, retry lỗi lưu lịch, mở bước 3, back/finish, ghi danh, tìm kiếm có kết quả/không có kết quả, reload, sửa lịch, giáo án, dời/hủy/thay buổi; console sạch.
- Loading assertions kiểm tra nút disabled, nhãn chờ, animation mặc định `training-save-spin` 0,65 giây và `animationName=none` khi bật reduced motion.
- `python3 -m unittest tests.test_training_supervision tests.test_enrollment -v` — **21/21 PASS**.
- `python3 test_all.py` — **454/454 PASS** (110 root tests, 316 in `tests/`, 28 in `modules/tests/`).
- `node --check static/app.js`, `node --check static/modules/training_routes.js`, `node --check tests/browser/customer-feedback-class-flow.mjs`, `git diff --check` — **PASS**.
- Đã xem ảnh desktop, mobile 390×844, roster sau ghi danh, danh sách lớp và sửa lịch mobile trong `screenshots/`. Ảnh chỉ dùng bản ghi QA tổng hợp của test; test xoá DB tạm cùng sidecars trong `finally`.

## Giới hạn so sánh

Local bước 3 đang dùng roster đầy đủ với tab trạng thái, lịch và ghi chú; demo ảnh tham chiếu có cột phụ huynh và bộ cột tối giản. API roster hiện không trả tên phụ huynh. Không mở rộng payload phụ huynh trong lần sửa này vì endpoint cũng phục vụ giáo viên và học viên; chưa chứng minh được quy tắc hiển thị dữ liệu đó cho các role này. Khác biệt này và parity chính xác các role/demo vẫn mở.

Runtime candidate đã được commit, đẩy `main` và triển khai sau khi test local; bằng chứng production được ghi dưới đây.


## Production verification — 2026-12-23

- Trên `https://easyupenglish.edu.vn`, dùng tài khoản admin hiện có và chỉ dữ liệu QA tổng hợp ở chi nhánh `QA EasyUp LIVE01 Branch`. Tạo lớp `QA Live Wizard 20261223` / `QA-LIVE-WIZARD-20261223-01` thuộc khóa `QA-EASYUP-20261209-LIVE01 Course`, ngày 04–28/01/2027, 8 buổi, tối đa 8 học viên.
- Lưu hai khung lịch hàng tuần: Thứ 2 và Thứ 5, 18:00–19:30. Save chuyển đúng sang `/training/class/student/list/3?wizard=class-create`, bước 3 “Học viên”.
- Ghi danh duy nhất hồ sơ QA `QA EasyUp LIVE01 Learner` / `QA-EASYUP-20261209-LIVE01-LEAD`, ngày bắt đầu 04/01/2027, 8 buổi. Danh sách hiển thị “Đang học” cùng hai ngày học.
- Tải lại URL wizard: lớp, học viên, trạng thái, ngày bắt đầu, số buổi, lịch và ghi chú QA còn nguyên. Bấm “Hoàn tất” chuyển sang roster thường; mở `/training/class?study_status=all` xác nhận lớp hiện 1 học viên, thời gian 04–28/01/2027 và lịch Thứ 2/Thứ 5. ORCA browser snapshots trả HTTP 200 ở cả ba trang.
- Ảnh production: [`wizard roster sau reload`](screenshots/production/01-wizard-roster-after-reload.png), [`roster thường sau Hoàn tất`](screenshots/production/02-finished-ordinary-roster.png), [`danh sách lớp sau lưu`](screenshots/production/03-class-list-after-save.png).
- Fixture lớp và enrollment là dữ liệu QA có nhãn rõ ràng, được giữ lại theo chỉ thị; không sửa/xóa dữ liệu người dùng thật. Không thực hiện SQL hoặc ghi trực tiếp DB. Hệ thống không có thao tác xóa lớp được hỗ trợ trong quy trình này.
- Kết quả chứng minh journey save → 2 buổi/tuần → ghi danh → reload → hoàn tất trên production. Chưa chứng minh parity toàn bộ role, cột roster, tìm kiếm và các nghiệp vụ tài chính/đào tạo khác; các mục đó vẫn mở.

## Current-checkout class workflow recheck — 2026-12-23

- Re-ran `CENTER_EDU_VISUAL_CAPTURE_DIR=/private/tmp/easyup-class-flow-recheck-20261223 node tests/browser/customer-feedback-class-flow.mjs` on the current checkout: **PASS** for create, two weekly sessions, roster entry, enrollment, reload, weekly schedule edit, syllabus, and reschedule/cancel/replace history. Browser console was clean.
- Re-ran `python3 -m unittest tests.test_training_supervision tests.test_enrollment -v`: **21/21 PASS** on disposable test databases.
- Four current screenshots are preserved under `screenshots/current-recheck/`: the two-slot weekly schedule on mobile, student wizard on mobile, class schedule edit on mobile, and roster after enrollment.
- No production/demo records were touched in this recheck. The production fixture and role/reference limitations above remain unchanged; exact demo roster fields and full role parity remain open.

## Fresh demo class-list metadata check — 2026-12-23

- **FACT:** A read-only authenticated demo view of `/training/class` rendered these 10 headers in order: `No.`, `Lớp học`, `Khóa học`, `Học viên (Đang học)`, `Thời gian`, `Lịch học`, `CM`, `Giáo viên`, `Đã học/Số buổi`, `Hành động`.
- **FACT:** The route had 0 browser page errors and 0 API responses with status 400 or higher. Only column labels were collected; no class, teacher or student row values were read or retained.
- **LIMIT:** The create form and exact student-roster fields were not reopened in this pass. Existing `class-students-step-20261209.png` remains the roster reference; full demo/role parity remains open.
