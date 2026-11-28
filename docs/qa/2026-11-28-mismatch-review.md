# Center EDU — các tuyến chưa đạt đối chiếu, 28/11/2026

Nguồn: `2026-11-28-route-parity.csv`, đăng nhập admin vào demo và bản local với database production rỗng. Bộ đo mở 134 tuyến, chờ nội dung tải rồi lấy tiêu đề của một bảng chính. Bảng này ghi rõ giới hạn của phép đo; khác tiêu đề không tự chứng minh CRUD sai, và khớp tiêu đề không chứng minh CRUD đúng.

| Nhóm | Tuyến | Kết quả và việc cần xác minh |
| --- | --- | --- |
| Thiếu cột/chức năng | `/crm/customer_test`, `/sale/customer_test` | Demo có 9 cột, local 8. Cột **Xác nhận** và hành vi xác nhận chưa được tái hiện. Cần quan sát popup, API và dữ liệu sau tải lại trước khi sửa. |
| Đã sửa cột và nguồn, còn kiểm tra bộ lọc | `/report/finance/debt` | Demo có 36 cột ổn định. Local đã bổ sung bốn cột cuối và đọc số buổi học từ điểm danh, số buổi ghi danh không hợp đồng từ ghi danh không liên kết hợp đồng, số buổi ban đầu từ hồ sơ học viên, ngày đăng ký từ ghi danh. Kiểm thử projection và trình duyệt trên database rỗng xác nhận 36 cột cùng tiêu đề CSV; bộ lọc và dữ liệu có bản ghi trên UI vẫn cần kiểm tra. |
| Khác theo dữ liệu | `/training/timetable` | Demo có phòng học nên bảng có 9 cột; bản phát hành rỗng chưa có phòng, hiện 2 cột cơ sở. Cần thử tạo phòng và buổi học rồi so sánh ma trận, popup và lọc tuần. |
| Thao tác bổ sung | `/center/teacher` | Local có cột **Hành động**, demo không thấy trong bảng chính. Cần kiểm tra có thao tác sửa/xóa ở hàng hoặc popup khác trên demo trước khi đổi UI. |
| Khác nhãn | `/report/training/allocation_student/index`, `/report/training/allocation_hours/index`, `/report/teacher/rest_learning`, `/report/finance/class_revenue_tracking/index`, `/report/finance/class_revenue_tracking_new/index`, `/report/crm/contract/index`, `/report/crm/customer_care/index`, `/report/crm/customer_statistic/index` | Số cột bằng nhau nhưng chuỗi tiêu đề khác. Một số tiêu đề demo có chuỗi đệm hoặc ký tự ẩn; cần đối chiếu trực quan nhãn thật, thứ tự, nhóm cột và xuất CSV. Không sao chép các chuỗi đệm vào UI khách hàng. |

`/tenant/config_excel` hiện khớp hai hàng tiêu đề và có thao tác bật/tắt từng báo cáo hoặc tất cả, lưu SQLite và chặn API CSV thật. Demo liệt kê 60 tuyến cấu hình; catalog local có 59 tuyến, trong đó 2 tuyến demo cũ không có màn hình báo cáo tương ứng và 1 tuyến local không có trong danh sách demo. Cần xác minh danh mục này trước khi coi nội dung màn hình là tương đương hoàn toàn.

`/report/crm/customer_care_result_by_center` hiện khớp 11 ô tiêu đề và hàng tổng. Phép phân loại local dùng trạng thái khách hàng tiềm năng: `CONTACTED`/`QUALIFIED`/`CONVERTED` là đồng ý, `LOST` là từ chối, `NEW` là mới. Đây là **suy luận từ dữ liệu local**; cần so số liệu thực tế và CSV với demo trước khi chấp nhận báo cáo.

22 tuyến `UNDETERMINED` không có bảng đủ để so sánh bằng phép đo này; phải kiểm tra theo form, tab, popup, biểu đồ và hành động. Demo `/callcenter/extension` trả HTTP 500, nên phép đo không thể dùng nó làm chuẩn thành công.

**Cổng phát hành:** chưa đạt. Form hóa đơn, khách hàng tiềm năng, học viên, quyền vai trò và CRUD toàn bộ 134 tuyến chưa có bằng chứng chấp nhận đầy đủ. Giữ PR ở trạng thái draft và chưa đưa lên `main`/đổi DNS cho đến khi hoàn tất kiểm thử với dữ liệu thật trên bản phát hành mới.
