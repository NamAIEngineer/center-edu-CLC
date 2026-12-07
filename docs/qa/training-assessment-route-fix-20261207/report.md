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

## Đối chiếu demo trực tiếp — 2026-12-07

Read-only browser inspection on the authenticated demo confirmed the observed route contract is narrower than generic CRUD:

- `/training/test` first shows only status, class, assessment, and search filters. After selecting an existing class and assessment, the result grid appears with toolbar actions `Gán HV`, `Publish`, `Nhập điểm`, and `Upload file`. The inspected grid exposed no create action. Student row content was deliberately not retained.
- `/training/homework` first shows status, class, session, and submission-status filters. After selecting an existing class/session with no visible submissions, the table headers appear, with no create/edit/delete control in that state.
- Fresh screenshots: [test first-run](demo-reference/01-test-first-run.png), [homework first-run](demo-reference/02-homework-first-run.png), [homework after class/session filters](demo-reference/03-homework-class-session-empty.png). They contain no student rows.
- No demo records were created or edited. The selected filters only issued reads. Populated Homework row actions and role differences remain **UNKNOWN**; do not infer that update/delete APIs are required for these read/score workflows. Course-level test/template CRUD is covered separately in the course-template QA report.

This fresh comparison confirms the first-run data presentation but does not establish complete role or populated-row parity.

## Phạm vi chưa xác nhận

Sửa hiện tại chứng minh route render, tạo bài, lưu kết quả và các luồng lọc/retry trên dữ liệu tổng hợp. Đối chiếu mới xác nhận demo có màn đọc kết quả, gán học viên, publish, nhập điểm và upload; Homework là bảng theo buổi. Demo không lộ thao tác tạo trên hai màn danh sách ở trạng thái đã xem, còn hành vi của dòng Homework có dữ liệu và quyền theo role vẫn **UNKNOWN**.

Local có thêm form tạo kiểm tra/bài tập để dùng API hiện có và hỗ trợ màn rỗng có hành động; đây là khác biệt có chủ ý trong lát sửa hiện tại, chưa được đối chiếu hành vi tạo tương đương trên demo. Không thêm API sửa/xóa cho đến khi semantics của dữ liệu bài tập/điểm và hành vi demo được xác nhận. Browser chỉ chọn bộ lọc trên demo; không tạo hoặc sửa dữ liệu. Mọi thao tác ghi của local QA dùng SQLite tạm trong `/tmp`.
