# Kiểm tra và sửa màn Kiểm tra / Homework

Ngày: 2026-12-07

Base: `ab9f17c` trên `origin/main`

## Lỗi tái hiện

Trên bản trước sửa, `/training/test` và `/training/homework` chỉ hiện các bộ lọc. Không có bảng dữ liệu, nút tạo, hay đường đi tiếp theo dù API danh sách và tạo đã tồn tại. Ảnh baseline được chụp từ disposable database tại [màn Kiểm tra](before/test-empty-before.png) và [màn Homework](before/homework-empty-before.png).

Nguyên nhân có hai phần: renderer phụ trong `training_routes.js` nhận các tuyến này rồi trả về màn lọc rỗng; sau khi chuyển về renderer dữ liệu chính, bộ chuẩn hóa screen-spec toàn cục vẫn thay các giá trị lọc API bằng nhãn giao diện tham khảo.

## Sửa

- Hai tuyến hiện trả quyền render về renderer chính, nơi đã có bảng, lọc, form tạo và nhập kết quả.
- Bỏ renderer lọc rỗng trùng lặp.
- Loại trừ hai form lọc API-backed khỏi bộ chuẩn hóa reference-control để giá trị trạng thái/lớp tiếp tục khớp API.
- Khi chưa có lớp, màn hình giải thích khóa học/lớp là bước cần có và đưa quản trị viên tới khóa học hoặc tạo lớp.
- Thêm lỗi tải có nút Thử lại thay cho thông báo lỗi chung.
- Hiện tiêu đề màn hình và dọn class trình bày khi rời tuyến.

## Kiểm thử

`tests/browser/training-assessment-workflows.mjs` dựng server và SQLite mới trong `/tmp`; dữ liệu thử bị xóa cùng thư mục tạm khi script kết thúc. Không đọc hay sửa database workspace, demo hoặc production.

- Baseline: tái hiện đúng hai màn chỉ có filter.
- Sau sửa: kiểm tra trạng thái chưa có khóa học, điều hướng tới tạo khóa học, tạo khóa học/lớp/học viên thử bằng API, rồi tạo bài kiểm tra và bài tập bằng UI.
- Reload xác nhận bài kiểm tra và bài tập được lưu.
- Lọc bài kiểm tra theo trạng thái/lớp và lọc bài tập theo trạng thái.
- Mở sổ kết quả, lưu điểm `8.5`/ghi chú và đọc lại kết quả đã lưu.
- Giả lập phản hồi API lỗi ở Homework, thấy trạng thái lỗi thân thiện, bấm Thử lại và màn hình tải lại được.
- Kiểm tra viewport desktop và rộng 390px; không tràn ngang ở form tạo và form kết quả.
- Kết quả browser: `PASS`, không có lỗi JavaScript hoặc API ngoài lỗi mô phỏng có chủ ý.
- Regression unit tests: assessment/attendance/materials/staff-permission subset — 12/12 passed; `tests.test_app_normalizer_guard` — 3/3 passed.
- `node --check` cho app, module và browser script; `python3 -m py_compile app.py`; `git diff --check` — passed.

Ảnh sau sửa: [empty first-run](after/test-first-run-prerequisite.png), [màn Kiểm tra](after/test-empty-with-create-action.png), [form Kiểm tra](after/test-create-form.png), [bản ghi Kiểm tra sau lưu](after/test-created-row.png), [kết quả đã chấm](after/test-results-saved.png), [form Homework mobile](after/homework-create-form-mobile.png), [bản ghi Homework sau lưu](after/homework-created-row.png), [lỗi tải và retry](after/homework-load-error-retry.png).

## Phạm vi chưa xác nhận

Đây là sửa lỗi hiển thị và đường tạo hiện có, chưa chứng minh đầy đủ CRUD của tài nguyên bài kiểm tra/bài tập. Màn Kiểm tra hiện có đọc/tạo và upsert kết quả; Homework hiện có đọc/tạo. API sửa/xóa các bản ghi này chưa có. Cần so trực tiếp màn đăng nhập của demo để xác định chính xác các thao tác tham chiếu trước khi thêm hành vi CRUD mới.

Reference spec đã lưu trong repo (bản ghi ngày 2026-11-01) có `columns: []`, không có thao tác nghiệp vụ được quan sát và đánh dấu form là chưa quan sát cho cả hai tuyến; private API/role/mutation semantics cũng được ghi là chưa rõ. Public GET tới demo trong lượt này chuyển về `/login`; tôi chưa có ảnh màn hình đã đăng nhập để xác nhận tình trạng hiện tại.

Đây là bản local đã qua kiểm tra trên dữ liệu tổng hợp, chưa phải bằng chứng parity với demo đang chạy hay triển khai production.
