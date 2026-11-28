# Center EDU — kiểm tra trước phát hành, 28/11/2026

Mốc so sánh: `origin/main` tại `ed4ecac`. Bản kiểm tra chạy từ worktree riêng trên database SQLite tạm ở `/tmp`; database của workspace và dữ liệu tại `demo.center.edu.vn` không bị dọn.

## Đã kiểm tra trên bản phát hành mới

- Database production mới tạo một tài khoản `admin`, một tenant và ánh xạ vai trò. Các bảng nghiệp vụ kiểm tra (học viên, khóa học, lớp, phòng, hóa đơn, bản ghi màn hình) đều bắt đầu rỗng. Mật khẩu quản trị được truyền qua biến môi trường; không đưa vào Git.
- 134 route trong `static/nav-config.js` được mở trên trình duyệt tự động với tài khoản admin và database rỗng. 102 route có thông báo chưa có dữ liệu; cả 102 có nút nhập thử, nút mở form hoặc hướng tới màn hình nguồn. Lượt quét cuối: 0 nút không phản hồi, 0 lỗi JavaScript. Phép quét này kiểm tra trạng thái đầu và hành động đầu tiên, không chứng minh toàn bộ CRUD của 134 route.
- 59/59 API báo cáo trả HTTP 200 khi đăng nhập. Route `/report/training/register_learning` trả dữ liệu khi có bản ghi nguồn; khi máy chủ ngừng, UI báo rõ không kết nối được và có nút **Thử lại**. Ảnh `Failed to fetch` ban đầu được chụp sau khi máy chủ QA ở cổng 19989 đã dừng, nên chưa chứng minh lỗi riêng của API báo cáo.
- Lượt so sánh live mở 134 route, chọn một bảng chính trên mỗi màn hình để tránh đếm bản sao tiêu đề do giao diện demo tạo khi cuộn. Demo trả 200 ở 133 route và 500 ở `/callcenter/extension`; local trả 200 ở 134 route. Sau khi đối chiếu lại trực tiếp hai màn hình cấu hình Excel và chăm sóc theo trung tâm với kiểm thử trình duyệt local: **98 route khớp tiêu đề, 13 route khác, 22 route không đủ bảng để kết luận, 1 route lỗi tham chiếu**. Chi tiết không chứa dữ liệu demo ở `docs/qa/2026-11-28-route-parity.csv`. Một số nhãn demo chứa ký tự đệm từ bản tham chiếu, nên kết quả khác nhãn cần kiểm tra thủ công trước khi coi là lỗi sản phẩm. HTTP 200 không chứng minh tính năng hoạt động.
- Trình tạo khóa học 3 bước đã tạo bản ghi và hiển thị lại; thao tác nhân bản khóa học tạo bản sao. Đã kiểm tra thêm/sửa/xóa kỹ năng và bài kiểm tra theo khóa, tải lại vẫn giữ dữ liệu; xóa khóa học thử dọn các bản ghi con. Popup hóa đơn mở từ trạng thái rỗng. Popup đăng ký chờ lớp lưu và hiển thị bản ghi mới. Popup xin nghỉ lưu bằng học viên và lớp có thật trong database tạm. Popup bài viết lưu nội dung và hiển thị lại.
- Trên demo, đã tạo khóa học thử `AUDIT-COURSE-1128`: bước đầu lưu bản ghi thật, bước 2 mở danh sách bộ kỹ năng và popup thêm kỹ năng, bước 3 mở danh sách bài kiểm tra và popup thêm bài kiểm tra. Sau khi quan sát, đã xóa đúng khóa học thử này và tìm lại thấy 0 bản ghi.
- Phản hồi tải/lưu/sửa/xóa dùng lớp hiển thị chung cho lời gọi API cùng nguồn, có trạng thái đang chạy, thành công, lỗi và hỗ trợ giảm chuyển động.
- Khi một yêu cầu đọc kết thúc sau thao tác ghi, phản hồi **Đã lưu/Đã xóa** vẫn xuất hiện. Kiểm thử trình duyệt chặn chậm GET và thực hiện POST/DELETE song song đã đạt trên database tạm.
- Kiểm thử CSS tại 390, 1280, 1440 và 1920 px: 24 ảnh chụp, 556/556 điều kiện bố cục đạt. Ảnh 390 px cho thấy nút nhập thử của bảng học viên bị khuất trong vùng cuộn ngang; đã chuyển lời nhắc lên trên bảng và kiểm thử lại vị trí/nút mở form đạt.
- Bộ kiểm thử JavaScript: 33 đạt, 1 bỏ qua. Bộ kiểm thử Python trong `tests/`: 171 đạt ở lượt toàn bộ cuối; 109 ca ở gốc và 28 ca trong `modules/tests` cũng đạt. Kiểm thử bao gồm database production rỗng, đăng ký chờ lớp không chọn khóa, nội dung bài viết, trạng thái khóa học, CRUD kỹ năng/bài kiểm tra, rollback mã khóa trùng, liên kết kỹ năng đúng khóa, quyền giáo viên và bật/tắt xuất Excel.

Phép quét trạng thái rỗng có thể chạy lại bằng `tests/browser/empty-state-coverage.mjs`. Khởi động server với `CENTER_EDU_PRODUCTION=1`, một mật khẩu admin tạm và một đường dẫn database mới trong `/tmp`; đặt `CENTER_EDU_TEST_BASE` và `CENTER_EDU_TEST_PASSWORD` tương ứng khi chạy script. Script chỉ mở route và popup, không ghi bản ghi.

## Lỗi đã sửa trong nhánh phát hành

- Nút tạo có dấu `+` và các màn hình dẫn xuất không còn bị bỏ qua ở trạng thái rỗng.
- Nút **Tạo mới** của đăng ký chờ lớp, **Thêm mới** của xin nghỉ và **Tạo bài viết** mở form và ghi dữ liệu thật.
- `course_id` rỗng của đăng ký chờ lớp được lưu thành `NULL`; lỗi SQLite khi ghi được rollback để không giữ khóa database.
- Các bộ sửa giao diện chạy trễ không còn xóa bộ lọc của màn hình kế tiếp khi chuyển route nhanh.
- Bộ lọc vật phẩm tài chính không còn gây lỗi `insertBefore` khi nút nằm trong phần tử con.
- Trạng thái **Tạm khóa** của khóa học được lưu thật; quản trị viên vẫn xem và bật lại được khóa học. Form tạo khóa học dùng danh sách chọn thay vì input văn bản cho trạng thái và phương thức thu tiền.
- API tạo/sửa khóa học rollback khi mã khóa trùng rồi trả 409; ca kiểm tra xác nhận giao dịch đã đóng và lần sửa hợp lệ tiếp theo vẫn lưu được.
- Trang tạo khóa học theo 3 bước **Khóa học → Kỹ năng → Bài kiểm tra** có API SQLite riêng, thao tác thêm/sửa/xóa, kiểm tra kỹ năng thuộc cùng khóa, từ chối xóa khóa đã có lớp. Các bước tiếp tục được qua tải lại trang. Kiểm thử `tests/browser/course-wizard-ui.mjs` đạt trên database tạm; form kỹ năng dạng ký tự nhận cặp ký tự/điểm như `A:10`.
- Kiểm thử trình duyệt riêng tạo khóa học ở trạng thái **Tạm khóa**, thấy bản ghi trong danh sách, mở popup chi tiết, sửa thành **Hoạt động** và thấy trạng thái mới. Có thể chạy lại trên database production tạm bằng `tests/browser/course-status-ui.mjs` với cùng biến môi trường như phép quét trạng thái rỗng.
- Hai báo cáo đăng ký học và học sinh tạm dừng cuối cùng hiển thị 12 và 10 cột sau khi script của demo hoàn tất; các bảng 14 và 13 cột lúc mới tải chỉ là trạng thái chuyển tiếp. Đã sửa nhãn cột theo trạng thái ổn định và bổ sung dữ liệu ngày bắt đầu học, tỷ lệ số buổi vốn bị trống. Kiểm thử UI và CSV đều đạt đúng 12/10 cột.
- Báo cáo lịch học không còn cố định tuần 26/10/2026; cột ngày và dữ liệu theo tuần hiện tại tại Việt Nam. Báo cáo giờ dạy giáo viên mặc định từ đầu tháng đến ngày hiện tại, thay cho mốc 01–10/11/2026. Kiểm thử mốc 28/11/2026 và xuất CSV đạt.
- Nhãn **Khóa học Chăm sóc**, **Ghi chú(Sau bảo lưu)** và tiêu đề nhóm **Thực thu(Theo hóa đơn)** đã được đối chiếu lại với demo; cả ba tuyến tương ứng nay khớp trong phép quét mục tiêu.
- Cấu hình Excel dùng 59 tuyến báo cáo có thật và khóa tuyến làm định danh; từng công tắc và công tắc **Tất cả** lưu SQLite, giữ trạng thái sau tải lại, chặn CSV ở hai API báo cáo khi tắt. Chỉ admin đổi được; nút Excel báo lý do thay vì đưa người dùng tới JSON lỗi. Kiểm thử UI, API, tải lại và quyền đã đạt. Demo có thêm hai tuyến xuất cũ chưa có màn hình tương ứng tại local.
- Báo cáo chăm sóc theo trung tâm nay có hai hàng tiêu đề và hàng tổng giống bố cục demo; kiểm thử UI cho 11 ô tiêu đề, tab và phép nhóm từ trạng thái local đạt. Phân loại “đồng ý/từ chối/mới” vẫn cần so số liệu thật với demo vì contract dữ liệu tham chiếu chưa công khai.
- Báo cáo học phí học viên trên demo được kiểm tra lại có 36 cột. Bốn cột cuối đã thêm vào contract local và nối với ghi danh, điểm danh và số buổi dự kiến từ database; nguồn thiếu giữ giá trị chưa xác định thay vì bịa số 0. Kiểm thử adapter/projection 10/10 và bộ `tests/` 169/169 đạt sau sửa. Trình duyệt local trên database production rỗng xác nhận 36 cột và bốn nhãn mới trong CSV; dữ liệu có bản ghi và bộ lọc vẫn cần kiểm tra UI. Báo cáo rỗng không còn lấy nhầm hàng từ hóa đơn.
- Trên demo đã tạo khách hàng thử `AUDIT-CUSTOMER-1128-1300`, đặt lịch hẹn test, quan sát cột **Xác nhận** trống cho lịch mới. Đã xóa đúng lịch hẹn thử, trả khách hàng về kho thô rồi xóa khỏi kho; tìm lại không còn hàng thử. Các lịch có trạng thái xác nhận hiển thị `Đã xác nhận`, nhưng thao tác thay đổi trạng thái chưa quan sát được cho tài khoản admin.
- Bộ test cũ ở gốc repo đã được cập nhật theo contract hiện tại và chạy lại đạt **109/109**. Các ca sửa gồm token chống ghi đè khi xóa CRM, ngày giờ của kỳ nghỉ, số bài kiểm tra thuộc khóa học khác bài kiểm tra của lớp, bộ lọc khoản thu đúng demo, tên thương hiệu trong shell, hai tuyến CRM bổ sung và số hàng seed khi không bật rich-demo. Bộ `tests/` chạy lại đạt 171/171; nhóm JavaScript `tests/test_*.mjs` đạt 33, bỏ qua 1.
- Màn hình học viên nay có nút tải CSV mẫu để người dùng chuẩn bị file Upload. Kiểm thử trình duyệt xác nhận nút hiện, tải xuống `students-template.csv` và có cột `student_code`.
- Hai màn hình lịch hẹn test ở CRM và Sale đã có đủ 9 cột như demo. Trạng thái xác nhận được lưu riêng với điểm test; CRM có popup xóa theo demo. Kiểm thử API trên database cũ xác nhận migration giữ bản ghi, kiểm thử trình duyệt tạo/xóa và tải lại đạt. Chưa xác định luồng demo nào đặt trạng thái xác nhận.
- Nút **TKB GV** nay mở trang lịch theo giáo viên, chọn tuần và giáo viên, hiện bảng 7 ngày và xuất CSV từ buổi học thực. Kiểm thử trình duyệt trên database tạm với một giáo viên, một lớp và một buổi học đã đạt; tải lại trang còn lựa chọn giáo viên.
- Popup sửa giáo viên nay chỉ mở một lần sau nhiều lần chuyển trang, gửi version để tránh ghi đè và lưu ngày sinh đúng định dạng. Kiểm thử trình duyệt xác nhận sửa và tải lại. Cột công cụ cuối đã bỏ nhãn thừa so với demo; menu và hai hành động khác trên demo còn thiếu.
- Lượt quét lại trên một database production mới, rỗng đã đạt **134 route, 102 màn hình rỗng có lối nhập dữ liệu, 0 lỗi JavaScript**. Trước khi sửa, nút nhập dữ liệu ở trang chủ bị thay mới liên tục do bộ quan sát DOM xóa lời nhắc dù bảng vẫn rỗng; đã dùng cùng tiêu chí nhận biết dữ liệu rỗng cho tạo và dọn lời nhắc.

## Chưa đạt điều kiện đẩy `main`

- Luồng khóa học đã có 3 bước tương ứng nhưng chi tiết UI của popup kỹ năng và bài kiểm tra vẫn cần so sánh trực quan từng trường với demo. Form hóa đơn chưa có đầy đủ bố cục/trường như demo. Form khách hàng tiềm năng và học viên cũng còn chênh lệch.
- Lượt so sánh live còn các route lệch cột và nhiều route chưa kết luận; cần đi sâu từng form, tab, popup và quyền. Demo `/callcenter/extension` hiện tự trả 500, phải đánh dấu là lỗi ở bản tham chiếu thay vì coi bản local sai.
- Phân loại 13 tuyến lệch và các ca cần kiểm tra tiếp: `docs/qa/2026-11-28-mismatch-review.md`.
- Một số chức năng còn là bản mô phỏng hoặc chưa nối dữ liệu thật, gồm thông báo mẫu trên header, một số báo cáo tài chính và công cụ phụ. Menu giáo viên trên demo còn hành động đổi mật khẩu và thêm trung tâm chưa có ở local.
- Chưa kiểm tra mọi tab, popup, thông báo, phân quyền, thiết bị di động, sửa/xóa và dữ liệu sau tải lại trên toàn bộ 134 route. API route trả 200 và nút đầu tiên hoạt động không đủ chứng minh tương đương demo.
- Nhánh local `center-edu-rebuild-verified` và `main` phân kỳ; gộp nguyên nhánh gây xung đột ở lõi giao diện và phân quyền. Worktree gốc có thay đổi chưa commit của phiên khác, cần giữ nguyên.

Theo yêu cầu, chỉ database của **bản cài mới** mới được khởi tạo rỗng với tài khoản admin. Push Git không xóa database đang chạy. Chỉ đẩy `main` sau khi các chênh lệch và kiểm thử còn lại đạt yêu cầu phát hành.

## Chuẩn bị hạ tầng khách hàng

- `easyupenglish.edu.vn` hiện có A record trỏ IP khác máy chủ mới. `www.easyupenglish.edu.vn` trỏ LadiPage và sẽ được giữ nguyên theo lựa chọn của chủ dự án.
- Máy chủ mới là Ubuntu 24.04, ban đầu chỉ mở SSH. Đã cài Git, Nginx, Certbot, SQLite CLI; tạo tài khoản dịch vụ `centeredu`, thư mục dữ liệu và release, cấu hình Nginx cho tên miền gốc và unit systemd nhưng chưa kích hoạt ứng dụng. `nginx -t` đạt; DNS chưa đổi, HTTPS chưa cấp, không có database production.
- Đăng nhập tự động vào ZoneDNS trả lỗi “Vui lòng tải lại trang và thử lại. #3”; chưa thay đổi bản ghi DNS. Khi release đạt điều kiện, cần hoàn tất đăng nhập ZoneDNS bằng giao diện thông thường và xác minh bản ghi trước khi cấp chứng chỉ.
