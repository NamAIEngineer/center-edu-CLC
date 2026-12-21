# Thời khóa biểu: kiểm tra bộ lọc ngày — 2026-12-22

## Đối chiếu demo

Đã đọc-only màn `https://demo.center.edu.vn/training/timetable`. Màn demo dùng ma trận theo tuần/phòng; bộ lọc thứ là dropdown có bảy ngày từ `Thứ 2` đến `Chủ nhật`. Demo cũng có bộ lọc tuần, giáo viên, khóa, lớp, số thứ tự buổi, khoảng giờ và phòng; các nút `Tìm kiếm`, `Excel`, `TKB GV`; mỗi buổi có thao tác xem học viên, sửa và hủy khi phù hợp.

Local đã có ma trận theo phòng và identity phòng ổn định. Khác biệt xác nhận được là trường `Chọn thứ` bị dựng thành ô nhập văn bản nên thao tác không giống demo.

## Thay đổi

- Đổi bộ lọc thứ thành dropdown với đúng bảy lựa chọn của demo, có nhãn truy cập `Chọn thứ`.
- Giữ lọc thứ ở phía trình duyệt và áp dụng trong tuần đã chọn; không gửi tên thứ như một tham số API ngày.
- Thêm browser E2E dùng SQLite tạm và dữ liệu lớp/phòng tổng hợp. Test đi qua tuần, lọc thứ hai, lọc phòng, tải CSV và kiểm tra bảng cuộn bên trong khung ở viewport mobile.

## Bằng chứng local

- `python3 -m unittest tests.test_training_timetable_lane`: 7 tests passed.
- `node --check static/modules/training_routes.js` và `node --check tests/browser/timetable-matrix-filter-flow.mjs`: passed.
- `tests/browser/timetable-matrix-filter-flow.mjs`: passed; chỉ dùng SQLite tạm, tự xóa database và sidecars khi kết thúc. Không có page error hoặc console error.
- `python3 test_all.py`: **447 passed** (110 root, 309 dưới `tests/`, 28 trong `modules/tests/`).
- Ảnh tổng hợp local:
  - [Ma trận tuần](screenshots/01-week-matrix.png)
  - [Lọc thứ Hai](screenshots/02-monday-filter.png)
  - [Lọc phòng](screenshots/03-room-filter.png)
  - [Viewport mobile](screenshots/04-mobile-matrix.png)

Ảnh demo không được lưu vì trang chứa dữ liệu vận hành thật. Không có CRUD trên demo, database workspace hay database production.

## Phạm vi còn mở

Đây là một sửa lỗi UI/filter của màn thời khóa biểu. Nó không đóng các mục toàn tuyến `TRN-002`/`TRN-005`, không xác nhận mọi filter/role trên demo và không chứng minh parity toàn app. Giáo viên/phụ huynh demo vẫn cần tài khoản đăng nhập được hoặc ảnh/video màn hình role để so sánh trực tiếp.
