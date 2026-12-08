# Ưu đãi CRM — so sánh form và kiểm thử local

Ngày: 2026-12-08
Mã nguồn kiểm thử: release `106f6cd7ac383a43d162d2d094fd4e0b64fd8be6` trên `main`.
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

Các ảnh dưới đây được chụp lại trên lần chạy ổn định sau khi trạng thái tải dữ liệu đã kết thúc. Ảnh demo là bản tham chiếu chỉ đọc.

- [Demo: form tạo ưu đãi](../crm-discount-form-20261207/demo-reference/01-live-create-form.png)
- [Local: empty state không có CTA dữ liệu thử](screenshots/01-empty-state.png)
- [Local: form tạo với nhãn tiếng Việt](screenshots/02-create-form.png)
- [Local: validation ngày](screenshots/03-invalid-date.png)
- [Local: quà tặng và giá trị có thể chỉnh](screenshots/04-gifts-and-editable-value.png)
- [Local: trạng thái đang lưu](screenshots/05-saving.png)
- [Local: bản ghi sau khi tạo](screenshots/06-created-row.png)
- [Local: sau khi sửa và tải lại](screenshots/07-edited-after-reload.png)
- [Local mobile: form](screenshots/11-create-form-mobile.png)
- [Local mobile: nút lưu ở cuối form](screenshots/12-create-form-mobile-bottom.png)

## Giới hạn còn lại

Menu hành động của danh sách ưu đãi vẫn là khoảng trống cần đối chiếu trực tiếp. Bài kiểm tra này không bao gồm quyền theo từng role, thao tác xóa hoặc so sánh mọi tab với demo.

## Xác minh production

- Sau deploy `106f6cd`, `https://easyupenglish.edu.vn/app.js` trả HTTP 200, chứa component `crmDiscountModal` và nhãn hiển thị tiếng Việt; chuỗi CTA cũ **“Nhập dữ liệu để thử”** không còn trong bundle.
- `/`, `/app.js` và `/app.css` trả `Cache-Control: no-cache`; tab đang mở từ trước khi deploy vẫn cần tải lại để lấy bundle mới.
- `/api/health` trả HTTP 200. Promotion CRUD chỉ chạy trên database SQLite tạm ở loopback, không chạy trên demo hoặc production.
