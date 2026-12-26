# EasyUp CRM ưu đãi — form ở màn hình thấp

## Quan sát trên production trước fix

- **FACT:** Sau khi release `a81e09c` live, đăng nhập admin qua profile trình duyệt isolated và mở `/crm/discount`. Danh sách đang chọn nhánh QA, rỗng; form Tạo ưu đãi hiển thị nhãn tiếng Việt như `Tên ưu đãi`, `Quà tặng`, `Giá trị quà`, `Áp dụng` và `Trạng thái`. Form không lộ các tên selector `discount_type`, `item_detail`, `field_8` hoặc `total_price_item` trong nhãn. Nguồn của ảnh khách gửi với nhãn thô vẫn **UNKNOWN**; không kết luận là cache.
- **FACT:** Ở viewport 1034 × 640, nút `Tạo mới` ban đầu nằm dưới đáy viewport (`top≈683`, `bottom≈728`). Modal cuộn được (`scrollHeight=734`, `clientHeight=608`), nên người dùng có thể kéo tới nút, nhưng thao tác chính bị khuất khi mới mở.
- **FACT:** Đã chụp ảnh baseline, Hủy form, xác nhận modal đóng, rồi xóa browser tab và profile isolated. Không tạo/sửa ưu đãi và không ghi dữ liệu production.

Ảnh baseline production: [form trước fix ở 1034 × 640](screenshots/live-a81-baseline-short-height.png).

## Thay đổi

- Tách phần nội dung form thành vùng cuộn riêng. Footer chứa lỗi validation, Hủy và Lưu nằm ngoài vùng nội dung và luôn được giữ trong modal.
- Giữ hành vi cuộn của form trên mobile; nội dung không đi đè lên footer.
- Bổ sung regression cho desktop thấp 1034 × 640 và mobile 390 × 844.

## Kiểm chứng

- **LOCAL_PASS:** `tests/browser/crm-discount-form-flow.mjs` chạy với một SQLite production-bootstrap tạm, được xóa sau khi server dừng. Kiểm tra danh sách rỗng, nhãn tiếng Việt, validation, chọn quà, loading, tạo/sửa/reload, lower fields và nút ở viewport thấp, cùng mobile scroll.
- **LOCAL_PASS:** `node --check static/app.js`, `node --check tests/browser/crm-discount-form-flow.mjs`.
- **LOCAL_PASS:** `python3 test_all.py` — **484/484** (110 root, 346 `tests/`, 28 `modules/tests/`).
- **VISUAL_PASS:** Đã xem lại ảnh form short-height, lower fields + footer, lỗi ngày cạnh nút và đáy form mobile:

  - [Desktop thấp — form mở](screenshots/02-short-height-sticky-actions.png)
  - [Desktop thấp — trường cuối và nút](screenshots/02-short-height-lower-fields-and-actions.png)
  - [Desktop thấp — lỗi validation nhìn thấy](screenshots/03-invalid-date-short-height.png)
  - [Mobile — cuối form và nút](screenshots/12-create-form-mobile-bottom.png)

## Phạm vi còn mở

Đây là một slice UI đã test; không đóng audit toàn app. Nguồn ảnh khách gửi, role-specific parity, demo giáo viên/phụ huynh, các nghiệp vụ tài chính và coverage responsive/motion còn lại vẫn cần xác minh. Slice runtime mới được test local; cần phát hành qua agent VPS duy nhất rồi kiểm tra lại đúng SHA trên live.
