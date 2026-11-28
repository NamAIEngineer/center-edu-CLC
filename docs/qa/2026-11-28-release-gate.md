# Center EDU — kiểm tra trước phát hành, 28/11/2026

Mốc so sánh: `origin/main` tại `ed4ecac`. Bản kiểm tra chạy từ worktree riêng trên database SQLite tạm ở `/tmp`; database của workspace và dữ liệu tại `demo.center.edu.vn` không bị dọn.

## Đã kiểm tra trên bản phát hành mới

- Database production mới tạo một tài khoản `admin`, một tenant và ánh xạ vai trò. Các bảng nghiệp vụ kiểm tra (học viên, khóa học, lớp, phòng, hóa đơn, bản ghi màn hình) đều bắt đầu rỗng. Mật khẩu quản trị được truyền qua biến môi trường; không đưa vào Git.
- 134 route trong `static/nav-config.js` được mở trên trình duyệt tự động với tài khoản admin và database rỗng. 102 route có thông báo chưa có dữ liệu; cả 102 có nút nhập thử, nút mở form hoặc hướng tới màn hình nguồn. Lượt quét cuối: 0 nút không phản hồi, 0 lỗi JavaScript. Phép quét này kiểm tra trạng thái đầu và hành động đầu tiên, không chứng minh toàn bộ CRUD của 134 route.
- 59/59 API báo cáo trả HTTP 200 khi đăng nhập. Route `/report/training/register_learning` trả dữ liệu khi có bản ghi nguồn; khi máy chủ ngừng, UI báo rõ không kết nối được và có nút **Thử lại**. Ảnh `Failed to fetch` ban đầu được chụp sau khi máy chủ QA ở cổng 19989 đã dừng, nên chưa chứng minh lỗi riêng của API báo cáo.
- Popup thêm khóa học đã tạo bản ghi và hiển thị lại; thao tác nhân bản khóa học tạo bản sao. Popup hóa đơn mở từ trạng thái rỗng. Popup đăng ký chờ lớp lưu và hiển thị bản ghi mới. Popup xin nghỉ lưu bằng học viên và lớp có thật trong database tạm. Popup bài viết lưu nội dung và hiển thị lại.
- Trên demo, đã tạo khóa học thử `AUDIT-COURSE-1128`: bước đầu lưu bản ghi thật, bước 2 mở danh sách bộ kỹ năng và popup thêm kỹ năng, bước 3 mở danh sách bài kiểm tra và popup thêm bài kiểm tra. Sau khi quan sát, đã xóa đúng khóa học thử này và tìm lại thấy 0 bản ghi.
- Phản hồi tải/lưu/sửa/xóa dùng lớp hiển thị chung cho lời gọi API cùng nguồn, có trạng thái đang chạy, thành công, lỗi và hỗ trợ giảm chuyển động.
- Bộ kiểm thử JavaScript: 35 đạt, 1 bỏ qua. Bộ kiểm thử Python: 158 đạt. Kiểm thử mới bao gồm database production rỗng, đăng ký chờ lớp không chọn khóa, nội dung bài viết và trạng thái khóa học.

Phép quét trạng thái rỗng có thể chạy lại bằng `tests/browser/empty-state-coverage.mjs`. Khởi động server với `CENTER_EDU_PRODUCTION=1`, một mật khẩu admin tạm và một đường dẫn database mới trong `/tmp`; đặt `CENTER_EDU_TEST_BASE` và `CENTER_EDU_TEST_PASSWORD` tương ứng khi chạy script. Script chỉ mở route và popup, không ghi bản ghi.

## Lỗi đã sửa trong nhánh phát hành

- Nút tạo có dấu `+` và các màn hình dẫn xuất không còn bị bỏ qua ở trạng thái rỗng.
- Nút **Tạo mới** của đăng ký chờ lớp, **Thêm mới** của xin nghỉ và **Tạo bài viết** mở form và ghi dữ liệu thật.
- `course_id` rỗng của đăng ký chờ lớp được lưu thành `NULL`; lỗi SQLite khi ghi được rollback để không giữ khóa database.
- Các bộ sửa giao diện chạy trễ không còn xóa bộ lọc của màn hình kế tiếp khi chuyển route nhanh.
- Bộ lọc vật phẩm tài chính không còn gây lỗi `insertBefore` khi nút nằm trong phần tử con.
- Trạng thái **Tạm khóa** của khóa học được lưu thật; quản trị viên vẫn xem và bật lại được khóa học. Popup tạo khóa học dùng danh sách chọn thay vì input văn bản cho trạng thái và phương thức thu tiền. Hai kiểm thử API mới đạt.
- Kiểm thử trình duyệt riêng tạo khóa học ở trạng thái **Tạm khóa**, thấy bản ghi trong danh sách, mở popup chi tiết, sửa thành **Hoạt động** và thấy trạng thái mới. Có thể chạy lại trên database production tạm bằng `tests/browser/course-status-ui.mjs` với cùng biến môi trường như phép quét trạng thái rỗng.

## Chưa đạt điều kiện đẩy `main`

- Demo tạo khóa học theo 3 bước: **Khóa học → Bộ kỹ năng → Bài kiểm tra**. Bản local vẫn chỉ lưu khóa học ở popup; chưa có bảng/API riêng cho kỹ năng và bài kiểm tra gắn trực tiếp với khóa. Form hóa đơn chưa có đầy đủ bố cục/trường như demo. Form khách hàng tiềm năng và học viên cũng còn chênh lệch.
- Một số chức năng còn là bản mô phỏng hoặc chưa nối dữ liệu thật, gồm thông báo mẫu trên header, nút thời khóa biểu giáo viên, một số báo cáo tài chính và công cụ phụ.
- Chưa kiểm tra mọi tab, popup, thông báo, phân quyền, thiết bị di động, sửa/xóa và dữ liệu sau tải lại trên toàn bộ 134 route. API route trả 200 và nút đầu tiên hoạt động không đủ chứng minh tương đương demo.
- Nhánh local `center-edu-rebuild-verified` và `main` phân kỳ; gộp nguyên nhánh gây xung đột ở lõi giao diện và phân quyền. Worktree gốc có thay đổi chưa commit của phiên khác, cần giữ nguyên.

Theo yêu cầu, chỉ database của **bản cài mới** mới được khởi tạo rỗng với tài khoản admin. Push Git không xóa database đang chạy. Chỉ đẩy `main` sau khi các chênh lệch và kiểm thử còn lại đạt yêu cầu phát hành.
