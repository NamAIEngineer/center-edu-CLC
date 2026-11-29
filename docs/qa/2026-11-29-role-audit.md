# Center EDU — đối chiếu phân quyền, 29/11/2026

## Phạm vi và cách kiểm tra

- Bản code được kiểm tra tại commit phát hành sau `f5259f9`, trên các database SQLite tạm. Không tạo user hoặc dữ liệu nghiệp vụ trên database production hay database workspace.
- Đăng nhập đủ năm role của code: `ADMIN`, `STAFF`, `TEACHER`, `STUDENT`, `BRANCH_MANAGER`. Với từng role, kiểm tra cả 134 tuyến menu qua `/api/screen-specs?route=...` và đối chiếu kết quả 200/403 với policy được cấp. Kết quả sau sửa: `ADMIN` 134/0, `STAFF` 133/1, `TEACHER` 65/69, `STUDENT` 19/115, `BRANCH_MANAGER` 4/130 (được phép/bị chặn), không có chênh lệch API so với policy.
- Trình duyệt local đã đăng nhập từng role và mở các tuyến đại diện: trang chủ, lớp học, học viên, hóa đơn, quản trị chi nhánh và báo cáo đăng ký học. Đã xác nhận `STAFF` bị chặn ở quản trị chi nhánh; `BRANCH_MANAGER` xem được học viên/lớp và bị chặn ở tài chính.
- Các bài kiểm thử cho lớp học, ghi danh, phạm vi giáo viên, học viên, quản lý chi nhánh, CRM và API từ chối quyền đạt. Lượt sau sửa: `tests/` 185/185, `test_app.py` 90/90, JavaScript 35 đạt và 1 bỏ qua.

## Đối chiếu trực tiếp với demo

- Popup thêm nhân viên trên demo có bảy nhóm quyền: **Quản lý khách hàng tiềm năng**, **Hỗ trợ khách hàng**, **Quản lý tài chính**, **Nhân viên sale**, **Quản lý trung tâm**, **Quản lý đào tạo**, **Đào tạo không ghi danh**. Chúng là các quyền có thể chọn cho nhân viên, không tương ứng một đối một với năm role kỹ thuật hiện tại của code.
- Đã tạo riêng tài khoản thử `AUDIT_ROLE_SALE_1129` trên demo chỉ với quyền **Nhân viên sale**. Lần đăng nhập đầu tiên bị yêu cầu đổi mật khẩu. Sau đó menu chỉ có **Trang chủ**, **Sale**, **Callcenter**. Truy cập trực tiếp `/finance/bill/index`, `/center/staff`, `/training/class` đều chuyển sang `/error_connect/404`; `/sale/bill` mở được. Sau kiểm tra, tài khoản thử đã được đặt **Đang khóa**. Giao diện danh sách nhân viên demo không có hành động xóa tài khoản này.
- Trong code, `STAFF` vẫn có thể vào 133/134 tuyến menu và các nhóm quyền lưu trong `permissions_json` chưa được áp dụng khi cấp quyền điều hướng/API. Vì vậy không thể khẳng định role `STAFF` giống nhân viên chỉ có quyền Sale trên demo. Chưa có bằng chứng tương ứng cho từng nhóm quyền demo còn lại, đặc biệt thao tác CRUD và phạm vi dữ liệu theo trung tâm.

## Lỗi đã sửa trong lượt này

- `BRANCH_MANAGER` được policy cho vào bốn tuyến nhưng `/api/screen-specs` trả 403 cho cả bốn do danh sách role ở service thiếu role này. Service nay chấp nhận role và API vẫn chặn các tuyến ngoài policy.
- `STAFF` được đưa vào màn `/center/manager/index` mặc dù API quản trị chi nhánh chỉ cho `ADMIN`; màn trước đó hiện lỗi quyền. Policy nay chặn tuyến này ở cả API và giao diện.

## Chưa xác nhận

- Chưa kiểm thử đăng nhập demo riêng cho sáu nhóm quyền còn lại; chưa có ma trận quyền tham chiếu đầy đủ theo menu, API, CRUD và phạm vi dữ liệu.
- Chưa kiểm thử hết mọi thao tác tạo/sửa/xóa, popup, xuất/nhập, thông báo và dữ liệu sau tải lại trên 134 tuyến cho từng role. Các số tuyến 200/403 ở trên chỉ chứng minh đường kiểm tra route, không chứng minh quyền đối với mọi API nghiệp vụ.
- Cần thiết kế và kiểm thử quyền chi tiết cho nhân viên ở cả giao diện lẫn backend trước khi cấp tài khoản nhân viên cho khách dùng dữ liệu thật. Hiện bản production mới chỉ có tài khoản `admin`.
