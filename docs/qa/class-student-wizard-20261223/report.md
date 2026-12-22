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

Chưa tạo lớp trên production. Runtime candidate chưa commit, chưa đẩy `main` và chưa triển khai.
