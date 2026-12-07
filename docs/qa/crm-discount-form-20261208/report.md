# Ưu đãi CRM — so sánh form và kiểm thử local

Ngày: 2026-12-08
Mã nguồn kiểm thử: `origin/main` tại `0b38ed426dc63ea9dc57c1225f60dcf1306a069c`, cộng thay đổi nhỏ cho placeholder được ghi dưới đây.
Database: SQLite mới trong `/tmp`; không dùng database workspace, demo hay production.

## Đối chiếu trực tiếp với demo

Ảnh demo hiện hành được chụp ngày 2026-12-07 ở `docs/qa/crm-discount-form-20261207/demo-reference/01-live-create-form.png`. Form hiển thị nhãn tiếng Việt cho mã/tên, ngày, giảm giá, quà tặng, giá trị quà, ghi chú, phạm vi, trung tâm và trạng thái. Placeholder tên là **Tạo ưu đãi**.

Local trước kiểm tra dùng placeholder **Nhập tên ưu đãi**. Đã đổi sang **Tạo ưu đãi** để khớp nhãn đang thấy trên demo. Form tạo local không hiển thị các khóa nội bộ như `discount_type`, `item_detail`, `total_price_item`, `apply_type` hoặc `field_8`.

Ảnh danh sách demo phía sau popup có menu ba chấm cạnh biểu tượng sửa. Nội dung menu không nằm trong ảnh đã lưu và chưa được mở lại trực tiếp trong lần kiểm tra này. Local hiện chỉ hiển thị **Sửa** trong cột Công cụ. Hành vi tạm dừng/kích hoạt/xóa của demo và hành động bổ sung trong menu được giữ trạng thái **UNKNOWN** cho đến khi quan sát menu trực tiếp; chưa thêm thao tác xóa phỏng đoán.

## Kiểm thử browser local

`tests/browser/crm-discount-form-flow.mjs` đăng nhập vào server loopback, bắt đầu ở danh sách trống, mở **Tạo ưu đãi**, rồi chạy trên database tạm:

- kiểm tra nhãn, placeholder, trường bắt buộc và trạng thái mặc định; không để lộ tên trường nội bộ;
- nhập ngày không hợp lệ và xác nhận thông báo tiếng Việt;
- chọn quà, kiểm tra giá trị tự cộng, chỉnh giá trị quà;
- lưu có trạng thái chờ và chặn submit lặp;
- tạo bản ghi, tải lại, sửa tên/trạng thái và tải lại để xác nhận dữ liệu còn;
- kiểm tra form dài ở viewport rộng 390 px, cuộn tới nút lưu và xác nhận không tràn ngang.

Kết quả: **PASS**, không có lỗi JavaScript/console. Test chỉ kiểm tra local; không tạo/sửa/xóa dữ liệu demo hoặc production. Server đã dừng sau test; database tạm được dọn.

## Ảnh local

Ảnh được giữ trong thư mục QA trên máy và không đưa vào Git theo quy tắc bỏ qua PNG chung của repo.

- `screenshots/01-empty-state.png` — danh sách trống và nút tạo
- `screenshots/02-create-form.png` — form tạo sau khi mở từ danh sách
- `screenshots/03-invalid-date.png` — validation ngày
- `screenshots/04-gifts-and-editable-value.png` — quà tặng và giá trị chỉnh được
- `screenshots/05-saving.png` — nút lưu đang chạy
- `screenshots/06-created-row.png` — bản ghi sau khi tạo
- `screenshots/07-edited-after-reload.png` — bản ghi sau khi sửa và tải lại
- `screenshots/10-promotion-list-mobile.png` và `screenshots/12-create-form-mobile-bottom.png` — danh sách và form trên màn hình di động

## Giới hạn còn lại

Menu hành động của danh sách ưu đãi vẫn là khoảng trống cần đối chiếu trực tiếp. Bài kiểm tra này không bao gồm quyền theo từng role, thao tác xóa hoặc so sánh mọi tab với demo.
