# Kiểm tra bổ sung 22 màn chưa kết luận và quyền STAFF — 30/11/2026

## Phạm vi và cách chạy

- Baseline mã: `81c970c` (`origin/main` trước PR #11). Server local bật chế độ production bootstrap với SQLite tạm riêng, chỉ có admin và dữ liệu nghiệp vụ rỗng. Không dùng database workspace hoặc demo.
- `tests/browser/undetermined-route-audit.mjs` mở 22 tuyến `UNDETERMINED` từ `docs/qa/2026-11-28-route-parity.csv` ở viewport 1440×900 và 390×844. Bộ đo ghi HTTP, lỗi JavaScript/console, API 4xx/5xx, tràn ngang, nội dung và điều khiển nhìn thấy; chỉ mở nút Thêm/Tạo khi có, không lưu dữ liệu.
- Mỗi tuyến trả HTTP 200; cả 44 lượt không ghi nhận lỗi console, JavaScript, API 4xx/5xx hoặc tràn ngang. Đây là smoke test của local, không chứng minh từng CRUD hoặc giống demo.
- `nav-config.js` hiện có 136 tuyến; hai tuyến thêm sau CSV 134 tuyến là `/report/finance/contract_bill_deleted/index` và `/report/finance/export_item_deleted/index`. Cả hai đều mở được, có bộ lọc và trạng thái rỗng ở local desktop/mobile. Chưa có artifact demo để xác định tuyến nào là `UNDETERMINED` thứ 23 trong báo cáo phát hành.

## Lỗi và khoảng trống nhìn thấy trên database rỗng

| Tuyến | Bằng chứng DOM sau khi tải và chờ thêm 3 giây | Trạng thái |
| --- | --- | --- |
| `/finance/transfer/index` | Một lượt quét tuần tự thấy `#screen` rỗng; bốn lượt tải trực tiếp sau đó đều hiện tab và bảng, API trả 200 | UNVERIFIED: có thể là race trong lượt quét, cần tái hiện trước khi kết luận lỗi màn |
| `/survey/create_survey` | `#screen` không có nội dung nhìn thấy; HTML chứa section tiêu đề nhưng bị ẩn | FAIL: màn trắng |
| `/training/daily-evaluation-v2` | Chỉ thấy tiêu đề “Đánh giá hàng ngày” | FAIL: không có dữ liệu, hướng dẫn hay thao tác |
| `/training/elearn/exam_first_test` | Chỉ thấy tiêu đề danh sách | FAIL: không có trạng thái rỗng hữu ích |
| `/training/elearn/topic` | Chỉ thấy tiêu đề và hai nút “Đồng bộ”, “Bỏ qua” | Cần đối chiếu hành động và trạng thái rỗng với demo |
| `/training/test`, `/training/homework` | Chỉ thấy bộ lọc khi dữ liệu rỗng, không có CTA nhập dữ liệu để thử | Cần bổ sung luồng thử hoặc giải thích phụ thuộc dữ liệu |

`/crm/event2/index` mở form “Tạo Form” có 11 trường khi click. `/callcenter/staff` mở form “Thêm số máy” có 5 trường. Các nút và popup khác cần kiểm từng luồng riêng; phép đo này chưa xác nhận lưu/xóa hay so sánh demo.

## Phân quyền HTTP

- Trước sửa, tài khoản STAFF chỉ có nhóm “Nhân viên sale” bị 403 khi mở `/training/class` qua `/api/screen-specs`, nhưng `GET /api/classes`, `/api/attendance`, `/api/teachers`, `/api/surveys` và CSV export lớp/giáo viên/khảo sát trả 200. Đây là chênh lệch giữa quyền màn và dữ liệu thực tế.
- Có bản sửa thử trong PR #13 để chặn GET và export theo nhóm quyền; **chưa gộp vào `main`** vì quyết định phạm vi đọc API dùng chung đang chờ chủ sản phẩm. Kiểm thử API cho cả bảy nhóm đơn lẻ đạt trên branch thử; smoke browser bảy màn đại diện phát hiện CSO cần danh sách lớp làm bộ lọc và branch thử đã thêm quyền đọc đó. Những kết quả này không chứng minh policy đã đổi trên production.
- Chưa kiểm từng endpoint phụ và từng CRUD của cả bảy nhóm trên demo; không coi ma trận màn đại diện là chứng minh toàn bộ quyền.

## Tái chạy

Chạy server local với SQLite tạm rồi đặt `CENTER_EDU_TEST_BASE` và `CENTER_EDU_TEST_PASSWORD` để chạy `node tests/browser/undetermined-route-audit.mjs`. Test quyền: `python3 -m unittest tests.test_staff_permission_groups -v`.
