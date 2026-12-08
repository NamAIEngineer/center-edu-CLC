# Kiểm tra luồng Kiểm tra và Homework — 2026-12-08

## Kết quả local

- Browser E2E trên `main` đạt: tạo bài kiểm tra, lọc theo trạng thái/lớp, mở bảng điểm, nhập điểm và nhận xét, lưu rồi tải lại để xác nhận điểm còn nguyên.
- Browser E2E đạt cho Homework local: tạo assignment, lọc theo trạng thái, tải lại và xác nhận bản ghi còn nguyên.
- Khi API danh sách bài tập trả lỗi, màn hình hiện thông báo và nút thử lại; nhấn thử lại tải lại được.
- Màn hình và form tạo được kiểm tra ở desktop và mobile; các assertion mobile không phát hiện tràn ngang.
- Test dùng SQLite mới trong thư mục tạm. Script đóng browser, dừng server thử và xóa thư mục database tạm ở bước dọn dẹp. Không ghi vào database workspace, demo hoặc production.

## Đối chiếu demo — chênh lệch đã xác nhận

- Demo `/training/test`: khi lọc theo lớp và bài “Đầu khóa”, màn hình có các thao tác `Gán HV`, `Publish`, `Nhập điểm`, `Upload file`, rồi hiển thị bảng theo học viên và kỹ năng. Ảnh: [demo-test-selected-assignment-20261208.png](screenshots/demo-test-selected-assignment-20261208.png). Lượt này không kích hoạt các thao tác có thể ghi dữ liệu.
- Local `/training/test`: hiển thị danh sách bài kiểm tra theo ngày/lớp/trạng thái và kết quả, có tạo bài và nhập điểm. Local E2E đã xác nhận các luồng này, nhưng không có các thao tác demo `Gán HV`, `Publish`, `Upload file` hoặc bảng roster theo kỹ năng.
- Demo `/training/homework`: lọc theo trạng thái học viên, lớp, buổi học và trạng thái đã/chưa trả bài; bảng theo học viên có nội dung bài tập, thời gian nộp, bài làm, tệp đính kèm, điểm và trao đổi. Bộ lọc read-only ở một lớp/buổi cho thấy hàng chưa trả bài cùng thao tác `Bình luận`; không lưu dữ liệu học viên vào ảnh. Ảnh mặc định không chứa học viên: [demo-homework-default-20261208.png](screenshots/demo-homework-default-20261208.png).
- Local `/training/homework`: quản lý assignment theo hạn nộp với tạo/sửa nội dung đề bài theo lớp. Schema/API hiện có assignment và trạng thái homework trong điểm danh, chưa có hồ sơ nộp bài theo học viên/buổi hoặc luồng trao đổi. Vì vậy đây là lệch mô hình dữ liệu và thao tác, không thể sửa bằng cách đổi tiêu đề hay cột.
- Demo chỉ được dùng để xem và lọc. Không tạo, sửa hoặc xóa dữ liệu demo.

## Ảnh browser E2E local

- Điều kiện lần đầu cho kiểm tra: [test-first-run-prerequisite.png](screenshots/test-first-run-prerequisite.png)
- Bài kiểm tra rỗng và nút tạo: [test-empty-with-create-action.png](screenshots/test-empty-with-create-action.png)
- Form tạo bài kiểm tra desktop/mobile: [desktop](screenshots/test-create-form.png), [mobile](screenshots/test-create-form-mobile.png)
- Bản ghi sau khi tạo và lọc: [created](screenshots/test-created-row.png), [filtered](screenshots/test-filtered-row.png)
- Form nhập kết quả desktop/mobile: [desktop](screenshots/test-results-form.png), [mobile](screenshots/test-results-form-mobile.png)
- Kết quả đã lưu: [test-results-saved.png](screenshots/test-results-saved.png)
- Điều kiện lần đầu cho Homework: [homework-first-run-prerequisite.png](screenshots/homework-first-run-prerequisite.png)
- Form tạo Homework desktop/mobile: [desktop](screenshots/homework-create-form.png), [mobile](screenshots/homework-create-form-mobile.png)
- Assignment sau khi tạo và lọc: [created](screenshots/homework-created-row.png), [filtered](screenshots/homework-filtered-row.png)
- Lỗi tải danh sách và nút thử lại: [homework-load-error-retry.png](screenshots/homework-load-error-retry.png)

## Hướng sửa tiếp theo

- Port Homework sang danh sách nộp bài theo buổi/học viên, gồm nội dung, tệp, điểm và trao đổi; giữ an toàn dữ liệu và quyền theo vai trò.
- Đối chiếu chi tiết các modal/submit actions của demo Kiểm tra trước khi thêm `Gán HV`, `Publish`, hoặc import.
- Chưa có code ứng dụng thay đổi trong lượt này, nên chưa tạo bản deploy mới. Commit này chỉ lưu QA report và screenshots.
