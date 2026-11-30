# Center EDU — bằng chứng phát hành ngày 30/11/2026

Ứng viên: PR #2, nhánh `NamAIEngineer/task-4195b9dfa5e7-center-edu`. Kiểm thử local dùng SQLite tạm, không dùng database của workspace hay dữ liệu demo để khởi tạo bản phát hành.

## Kết quả đã xác minh

- `python3 test_all.py`: 110 ca ở gốc, 193 ca trong `tests/`, 28 ca trong `modules/tests/` — **331/331 đạt**.
- Bộ lọc hai màn hợp đồng Tài chính và Sale: `status_learning` độc lập với trạng thái hợp đồng, `discount_id` lấy ID ưu đãi thật từ CRM; nút **Lọc**, lọc nhiều giá trị, thẻ thống kê trên màn Tài chính và CSV đã được thử qua API và trình duyệt trên database tạm. API tùy chọn ưu đãi chỉ trả ID và tên; tài khoản chỉ có nhóm Sale đã mở được lựa chọn trong bộ lọc và popup hợp đồng mà không được mở trang CRM ưu đãi. Migration từ schema `main` cũ giữ lại hợp đồng và thêm hai trường có thể rỗng. Chưa có bằng chứng rằng toàn bộ trạng thái học của hợp đồng cũ đã được suy ra từ dữ liệu khác.
- Browser trên database production mới: form đăng ký công khai gửi lead và giữ số lượt sau tải lại; form hóa đơn tạo, sửa, in, tính tiền nhiều dòng; khóa học, giáo viên, trạng thái và form đầu tiên; thông báo; báo cáo; phản hồi CRUD; nút nhập dữ liệu ở 390 px. Các ca sửa/xóa đăng ký chờ lớp và xóa phiếu chi/bảo lưu thực hiện qua UI, có popup hủy/xác nhận, sau xóa API trả 404.
- Quét trạng thái rỗng trên **136 tuyến**: 105 màn rỗng có nút mở form hoặc đường tới màn hình nguồn, không có nút chết hay lỗi JavaScript trong lượt quét.
- Bảy nhóm quyền nhân viên đã được kiểm tra bằng tài khoản chỉ có một nhóm trên demo và đối chiếu policy, route, API thật trên rebuild. Các tài khoản thử trên demo được khóa sau kiểm tra. Phạm vi này chứng minh quyền mở tuyến và các thao tác đại diện, chưa chứng minh mọi API và phạm vi dữ liệu theo chi nhánh.
- Phép so cột bảng hiển thị (`innerText` chuẩn hóa Unicode NFC) mở 136 tuyến trên demo và local. Lượt cuối: 110 `MATCH`, 2 `MISMATCH`, 23 `UNDETERMINED`, 1 `REFERENCE_ERROR`. Tuyến báo cáo doanh thu theo tháng/sale bị đo 0 cột local trong lượt toàn bộ nhưng **khớp 120/120 cột khi kiểm tra lại riêng**; đây là sai lệch thời điểm tải trong bộ đo, không phải kết luận mất cột. Tuyến thời khóa biểu còn khác 9 cột demo so với 2 cột local vì database mới chưa có bảy phòng của demo. Demo `/callcenter/extension` trả HTTP 500. Các báo cáo trước đó lệch khoảng trắng đã được chỉnh và năm tuyến mục tiêu khớp khi quét lại.
- Bản ứng viên được clone trên VPS trong thư mục riêng, `app.py` biên dịch được và trang chính trả HTTP 200 trên cổng thử; dịch vụ production vẫn chạy release cũ trong khi kiểm thử.

## Giới hạn phát hành

Phép quét tuyến và cột không chứng minh CRUD, popup, bộ lọc, số liệu và layout đều giống demo. Những chênh lệch nghiệp vụ đã ghi ở [mismatch review](2026-11-28-mismatch-review.md) vẫn cần xử lý: kho vật phẩm có phiếu nhập/xuất, các phép tính nâng cao của hóa đơn, một số nguồn báo cáo/thông báo và toàn bộ thao tác ở từng tuyến. Bản này phục vụ khách hàng clone và thử; chưa có bằng chứng cho phép dùng các luồng tài chính chưa đối chiếu để xử lý giao dịch thật.

Database production nằm ngoài Git và được kiểm tra trước phát hành: chỉ một tài khoản `ADMIN`; các bảng học viên, khóa học, lớp, hóa đơn, đăng ký chờ, phiếu chi, bảo lưu đều rỗng. Chỉ cập nhật mã sau khi sao lưu database và giữ release trước để quay lui.
