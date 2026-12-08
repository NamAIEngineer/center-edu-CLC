# Kiểm tra luồng bài kiểm tra và bài tập — 2026-12-08

## Kết quả

- Browser E2E trên `main` đạt: tạo bài kiểm tra, lọc theo trạng thái/lớp, mở bảng điểm, nhập điểm và nhận xét, lưu rồi tải lại để xác nhận điểm còn nguyên.
- Browser E2E đạt cho bài tập: tạo, lọc theo trạng thái, tải lại và xác nhận bản ghi còn nguyên.
- Khi API danh sách bài tập trả lỗi, màn hình hiện thông báo và nút thử lại; nhấn thử lại tải lại được.
- Màn hình và form tạo được kiểm tra ở desktop và mobile; các assertion mobile không phát hiện tràn ngang.
- Test dùng SQLite mới trong thư mục tạm. Script đóng browser, dừng server thử và xóa thư mục database tạm ở bước dọn dẹp. Không ghi vào database workspace, demo hoặc production.

## Đối chiếu demo

- Mở read-only màn `/training/test` trên demo. Quan sát được bộ lọc trạng thái, lớp, bài kiểm tra và ô tìm kiếm.
- Ở bộ lọc mặc định (Đang học, chưa chọn lớp/bài kiểm tra), danh sách chưa hiện dòng dữ liệu; thao tác trên từng dòng, gồm sửa/xóa bài kiểm tra hoặc bài tập, chưa xác nhận được. Vì vậy không kết luận CRUD của hai màn đã giống demo.
- Không tạo, sửa hoặc xóa dữ liệu trên demo.
- Lượt kiểm tra này không lưu ảnh màn demo; ảnh dưới đây là ảnh từ browser E2E local trên DB tạm.

## Ảnh browser E2E local

- Điều kiện lần đầu cho kiểm tra: [test-first-run-prerequisite.png](screenshots/test-first-run-prerequisite.png)
- Bài kiểm tra rỗng và nút tạo: [test-empty-with-create-action.png](screenshots/test-empty-with-create-action.png)
- Form tạo bài kiểm tra desktop/mobile: [desktop](screenshots/test-create-form.png), [mobile](screenshots/test-create-form-mobile.png)
- Bản ghi sau khi tạo và lọc: [created](screenshots/test-created-row.png), [filtered](screenshots/test-filtered-row.png)
- Form nhập kết quả desktop/mobile: [desktop](screenshots/test-results-form.png), [mobile](screenshots/test-results-form-mobile.png)
- Kết quả đã lưu: [test-results-saved.png](screenshots/test-results-saved.png)
- Điều kiện lần đầu cho bài tập: [homework-first-run-prerequisite.png](screenshots/homework-first-run-prerequisite.png)
- Form tạo bài tập desktop/mobile: [desktop](screenshots/homework-create-form.png), [mobile](screenshots/homework-create-form-mobile.png)
- Bài tập sau khi tạo và lọc: [created](screenshots/homework-created-row.png), [filtered](screenshots/homework-filtered-row.png)
- Lỗi tải danh sách và nút thử lại: [homework-load-error-retry.png](screenshots/homework-load-error-retry.png)

## Phạm vi chưa xác nhận

- Chưa kiểm tra demo có thao tác sửa/xóa bài kiểm tra hoặc bài tập hay không.
- E2E local chưa bao phủ xóa bản ghi, sửa nội dung bài, cập nhật trạng thái, hoặc role-by-role trên hai màn này.
- Chưa có code thay đổi trong lượt này. Không phát hành phiên bản mới vì chưa xác nhận thiếu hành vi so với demo.
