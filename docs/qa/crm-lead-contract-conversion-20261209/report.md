# CRM hồ sơ tiềm năng → hợp đồng → ghi danh

Ngày: 2026-12-09

Phạm vi: tiếp tục thao tác được sau khi Sale/Admin tạo hồ sơ tiềm năng, đặc biệt luồng tạo hợp đồng và xếp lớp.
Dữ liệu kiểm thử: SQLite mới trong thư mục tạm trên máy local; không ghi vào database workspace, demo hoặc production.

## Lỗi tái hiện và nguyên nhân

Khi tạo hợp đồng cho khách hàng tiềm năng, bản ghi hợp đồng giữ `customer_type=LEAD` nhưng `student_id` không có. Bước chọn lớp tải lớp theo học viên nên gửi ID rỗng và API trả lỗi `student id must be numeric`. Vì vậy khách đã tạo hồ sơ nhưng không thể đi tiếp tới xếp lớp/ghi danh từ hợp đồng. Hồ sơ tiềm năng cũng chưa lưu thông tin phụ huynh để dùng khi tạo học viên.

Luồng tham chiếu trên demo đã được chụp: hồ sơ → hợp đồng có lớp → trạng thái ghi danh chờ duyệt; tải lại vẫn thấy học viên và phụ huynh được liên kết. Ảnh demo là bằng chứng từ lượt kiểm thử trước bằng hồ sơ tổng hợp, không phải dữ liệu khách thật.

## Thay đổi

- Khi lưu hợp đồng từ hồ sơ tiềm năng, tạo hoặc lấy lại đúng một hồ sơ học viên gắn với hồ sơ gốc; giữ nguyên liên kết CRM trên hợp đồng.
- Thêm các trường tùy chọn tên, điện thoại và email phụ huynh vào form hồ sơ tiềm năng. Khi chuyển thành học viên, thông tin này được lưu vào học viên và danh sách phụ huynh.
- Nếu hợp đồng đã chọn lớp, ghi danh học viên và tạo một xác nhận ghi danh `PENDING` cùng transaction. Nếu thiếu lớp, hồ sơ học viên vẫn được tạo nhưng không tự ghi danh.
- Hợp đồng tiềm năng cũ chưa có `student_id` vẫn có thể liên kết lớp; dữ liệu hợp đồng cũ không bị xóa hay đổi loại khách hàng.
- Danh sách hợp đồng hiển thị mã/tên lớp và trạng thái chờ phê duyệt giống bước tiếp theo mà người dùng thấy trên demo.
- Schema được bổ sung theo kiểu additive; có unique index để ngăn cùng một hồ sơ tiềm năng sinh nhiều học viên.

## Bằng chứng kiểm thử

- Python/JavaScript syntax checks: đạt.
- 25 unit tests trong CRM, hợp đồng tài chính và các tuyến liên quan: đạt.
- Browser flow trên app local và database tạm: **PASS**. Đã tạo hồ sơ tiềm năng, tải lại, mở menu thao tác, nhập chăm sóc/học thử/lịch test/điểm/chờ lớp/hợp đồng/hóa đơn/cuộc gọi; tạo Sale và kiểm tra giới hạn quyền; tạo hợp đồng từ lead, chọn lớp, tải lại từng màn hợp đồng/xác nhận ghi danh/học viên/phụ huynh; xác nhận xóa lead không xóa hợp đồng độc lập. Giá trị hợp đồng kiểm thử là 24 buổi × 350.000 VND = 8.400.000 VND, nợ 8.400.000 VND, khớp số trên ảnh demo. Không có lỗi page/console trong luồng.
- Bố cục menu thao tác được kiểm tra ở desktop và viewport nhỏ; form dài cuộn tới được nút Lưu.
- Ảnh sau reload: [hợp đồng](screenshots/07aa-contract-list-after-reload.png), [xác nhận ghi danh](screenshots/07ac-enrollment-confirmation-after-reload.png), [học viên](screenshots/07bb-converted-student-after-reload.png), [phụ huynh](screenshots/07cc-converted-parent-after-reload.png). Ảnh tham chiếu demo: [hợp đồng](screenshots/demo-contract-after-save.png), [học viên](screenshots/demo-student-after-reload.png), [phụ huynh](screenshots/demo-parent-after-reload.png).

## Kết quả so với demo và giới hạn

Luồng dữ liệu chính đã khớp: hợp đồng giữ khách hàng gốc, có học viên liên kết, lớp đã chọn, hàng xác nhận ghi danh chờ duyệt; học viên và phụ huynh còn đúng liên kết sau tải lại. Hợp đồng thử dùng cùng tổng tiền/nợ 8.400.000 VND như ảnh demo. Ảnh local và demo có cấu trúc màn hình/bảng tương đương cho các trạng thái đã kiểm tra. Đây không phải xác nhận pixel-perfect hoặc CRUD parity toàn ứng dụng.

Đợt này chỉ đóng lỗi luồng CRM → hợp đồng → ghi danh và kiểm tra các thao tác CRM sau lưu trong browser. Những màn hình/role/CRUD khác trong cổng QA toàn app vẫn cần hoàn tất riêng; không được coi ứng dụng đã đạt 100% parity.

Trạng thái phát hành: mã fix đã được commit `564e40a` và đẩy fast-forward lên `main`; browser fixtures được cập nhật thêm để đối chiếu đúng tổng tiền demo. Production chưa được cập nhật. Tab SSH không có phiên root đang hoạt động; các lần kết nối gần nhất kết thúc bằng `Connection closed`/`Broken pipe`, nên chưa thể tạo backup và switch release. Production health hiện trả HTTP 200; hash `/app.js` công khai chưa khớp local.
