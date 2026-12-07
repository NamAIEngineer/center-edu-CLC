# Quản lý app và phí đăng ký — kiểm tra local

Ngày: 07/12/2026  
Phạm vi: `/center/app-management`, hóa đơn phí app liên kết, phân quyền tài chính và chặn đăng nhập theo trạng thái/thời hạn đăng ký.  
Môi trường: app local production-bootstrap, SQLite mới trong thư mục tạm; thư mục và database bị xóa khi browser test kết thúc.

## Hành trình đã kiểm tra

`tests/browser/app-management-workflow.mjs` chạy qua giao diện và đạt:

1. Mở màn hình rỗng, giữ nút toolbar **Thêm đăng ký** làm lối tạo duy nhất, rồi mở form.
2. Tạo đăng ký app cho học viên, thời hạn và phí; sau khi tải lại, hồ sơ vẫn hiện và trạng thái phí là **Chờ thu phí**.
3. Tạo hóa đơn phí app riêng, mở hóa đơn và xác nhận chỉ có dòng **Phí đăng ký app**.
4. Kích hoạt đăng ký app. Các trường phí đã được liên kết với hóa đơn chuyển thành chỉ đọc.
5. Ghi nhận thanh toán qua hóa đơn; trạng thái đăng ký đồng bộ thành **Đã thu**, số thực thu và số còn nợ khớp hóa đơn.
6. Chụp trạng thái rỗng, tạo, hóa đơn, kích hoạt, đã thu và màn hình rộng 390 px. Không có lỗi JavaScript hoặc console.

Ảnh được lưu trong `screenshots/` với các tên `01-app-management-empty.png` đến `09-app-management-mobile.png`. Ảnh `04-app-fee-invoice-created.png` đã được xem lại để xác nhận tên dòng và tổng tiền không bị vỡ bố cục.

`tests/test_app_management.py` xác nhận migration liên kết hóa đơn, tính lại phí từ hóa đơn, cập nhật đồng bộ khi thanh toán, chống chuyển hóa đơn sang hồ sơ khác, và chặn đăng nhập/kết thúc phiên hiện có khi đăng ký bị khóa hoặc ngoài thời hạn. Người dùng chưa có đăng ký app vẫn giữ tương thích đăng nhập cũ.

`tests/test_staff_permission_groups.py` xác nhận hồ sơ app cần quyền quản lý; tạo/sửa/xác nhận hóa đơn và hợp đồng cần quyền tài chính. Tài khoản chỉ có quyền Sale có thể đọc hóa đơn theo lựa chọn của chủ sản phẩm nhưng không được ghi các đối tượng tài chính này.

## Quy tắc nghiệp vụ được giữ

- Hóa đơn phí app được liên kết riêng; hóa đơn học phí thông thường không làm thay đổi trạng thái thu phí app.
- Số đã thu là tổng thanh toán thực tế trên hóa đơn. Phần còn lại được tính là công nợ.
- Trạng thái hoạt động/khóa do nhân viên có quyền quản lý điều khiển. Nợ phí tự nó không tự khóa tài khoản; trạng thái đăng ký quyết định quyền đăng nhập.

## Giới hạn đối chiếu và phát hành

- Đây là tính năng bổ sung theo yêu cầu khách hàng. Chưa có luồng tương đương được xác nhận trên demo để so sánh từng trường.
- Browser QA và test backend chỉ dùng database tạm. Không đụng database workspace, không sửa dữ liệu demo.
- Mã và ảnh QA chưa được đẩy lên `main` hay triển khai production. Các kiểm tra app-management không chứng minh mọi role, endpoint và CRUD của toàn ứng dụng.
