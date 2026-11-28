# Center EDU — các tuyến chưa đạt đối chiếu, 28/11/2026

Nguồn: `2026-11-28-route-parity.csv`, đăng nhập admin vào demo và bản local với database production rỗng. Bộ đo mở 134 tuyến, chờ nội dung tải rồi lấy tiêu đề của một bảng chính. Bảng này ghi rõ giới hạn của phép đo; khác tiêu đề không tự chứng minh CRUD sai, và khớp tiêu đề không chứng minh CRUD đúng.

| Nhóm | Tuyến | Kết quả và việc cần xác minh |
| --- | --- | --- |
| Thiếu cột/chức năng | `/crm/customer_test`, `/sale/customer_test` | Demo có 9 cột, local 8. Cột **Xác nhận** và hành vi xác nhận chưa được tái hiện. Cần quan sát popup, API và dữ liệu sau tải lại trước khi sửa. |
| Thiếu cột/dữ liệu | `/report/finance/debt` | Demo 36 cột, local 32. Bốn cột cuối liên quan số buổi đã học/ghi danh và ngày đăng ký chưa có trong contract local; cần nối nguồn học viên, ghi danh, điểm danh thật. |
| Khác cấu trúc | `/report/crm/customer_care_result_by_center` | Demo 11 ô tiêu đề trong bảng chính, local 5. Cần kiểm tra các hàng nhóm, phép tính tỷ lệ và CSV. |
| Khác cấu trúc | `/tenant/config_excel` | Demo 4 cột, local 3. Cần so sánh đúng bảng cài đặt và thao tác import/export. |
| Khác theo dữ liệu | `/training/timetable` | Demo có phòng học nên bảng có 9 cột; bản phát hành rỗng chưa có phòng, hiện 2 cột cơ sở. Cần thử tạo phòng và buổi học rồi so sánh ma trận, popup và lọc tuần. |
| Thao tác bổ sung | `/center/teacher` | Local có cột **Hành động**, demo không thấy trong bảng chính. Cần kiểm tra có thao tác sửa/xóa ở hàng hoặc popup khác trên demo trước khi đổi UI. |
| Khác nhãn | `/report/training/allocation_student/index`, `/report/training/allocation_hours/index`, `/report/teacher/rest_learning`, `/report/finance/class_revenue_tracking/index`, `/report/finance/class_revenue_tracking_new/index`, `/report/crm/contract/index`, `/report/crm/customer_care/index`, `/report/crm/customer_statistic/index` | Số cột bằng nhau nhưng chuỗi tiêu đề khác. Một số tiêu đề demo có chuỗi đệm hoặc ký tự ẩn; cần đối chiếu trực quan nhãn thật, thứ tự, nhóm cột và xuất CSV. Không sao chép các chuỗi đệm vào UI khách hàng. |

22 tuyến `UNDETERMINED` không có bảng đủ để so sánh bằng phép đo này; phải kiểm tra theo form, tab, popup, biểu đồ và hành động. Demo `/callcenter/extension` trả HTTP 500, nên phép đo không thể dùng nó làm chuẩn thành công.

**Cổng phát hành:** chưa đạt. Form hóa đơn, khách hàng tiềm năng, học viên, quyền vai trò và CRUD toàn bộ 134 tuyến chưa có bằng chứng chấp nhận đầy đủ. Giữ PR ở trạng thái draft và chưa đưa lên `main`/đổi DNS cho đến khi hoàn tất kiểm thử với dữ liệu thật trên bản phát hành mới.
