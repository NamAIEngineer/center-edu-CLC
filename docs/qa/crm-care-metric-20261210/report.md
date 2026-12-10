# CRM: bộ đếm chăm sóc thành công

Ngày kiểm tra: 10/12/2026

## Phạm vi và thay đổi

Trước sửa, dải tổng quan CRM lấy “Chăm sóc thành công” từ số hồ sơ có trạng thái `CONVERTED`. Điều đó không đếm số lần chăm sóc đã lưu và có thể báo 0 dù hồ sơ đã có các lần chăm sóc thành công.

`potential_customer_summary` hiện đếm các sự kiện trong `potential_customer_followups` có kết quả `Chăm sóc thành công`, chỉ với hồ sơ chưa xóa mà tài khoản hiện tại được phép xem. Mỗi sự kiện được tính một lần; một hồ sơ có thể đóng góp nhiều sự kiện. Tổng số khách hàng và các nhóm trạng thái tiếp tục là số hồ sơ riêng biệt.

## Kiểm chứng

- `python3 -m unittest tests.test_r19b_people_and_potential -v` — **PASS**, 7 tests.
- `tests/browser/potential-postsave-actions.mjs` — **PASS** trên SQLite tạm. Tạo hồ sơ bằng Sale, tải lại, thêm hai kết quả chăm sóc thành công trên cùng hồ sơ, tải lại lần nữa và xác nhận bộ đếm tăng đúng 2. Luồng cũng kiểm tra các thao tác CRM sau lưu, giới hạn thao tác tài chính theo vai trò, hồ sơ liên kết khi tạo hợp đồng và khả năng tiếp tục các bước CRM.
- `node tests/test_crm_insights_markup.mjs` — **PASS**, 3 tests.
- `python3 -m py_compile app.py` và `git diff --check` — **PASS**.
- Ảnh [sale-summary-after-two-events.png](screenshots/sale-summary-after-two-events.png) cho thấy giao diện CRM sau tải lại; dải đầu trang hiển thị hai lượt chăm sóc thành công. Dữ liệu ảnh là fixture cục bộ tạm.

## Ranh giới bằng chứng

Kiểm thử dùng database tạm, tự xóa khi kết thúc; không sửa DB workspace, demo hoặc production. Ảnh demo đã lưu trước đó cho thấy các số tổng quan nhưng không xác định công thức phía demo. Ghi chú trong fixture hiện có gọi nhóm này là số tương tác chăm sóc; vì vậy công thức sự kiện là bằng chứng hành vi cục bộ phù hợp, nhưng phép so sánh công thức trực tiếp với demo chưa được thực hiện trong lượt này.

Đây là sửa lỗi trong bộ đếm CRM và kiểm tra lại luồng CRM sau lưu. Nó không chứng minh toàn app đạt parity.

Commit `6ba23bfaec9fc5f3072b97f05c9e6ee18cf413fe` đã được đẩy lên `main` và triển khai; bản kế tiếp `5149090137b715e1a57f3329c685f6c9fc936e5f` cũng được triển khai ngày 10/12/2026. Sau release mới nhất, dịch vụ production active, health và route CRM công khai đều trả HTTP 200. Tài liệu hậu kiểm và bản sao lưu DB nằm tại `docs/qa/crm-branch-manager-api-20261210/report.md`.

Kiểm thử toàn Python sau release phát hiện một assertion cũ trong `test_app.py`: fixture tạo 11 hồ sơ `CONVERTED` nhưng không tạo các sự kiện chăm sóc, trong khi mã hiện tại đếm sự kiện đã lưu. Fixture được cập nhật để kiểm tra rõ hai điều kiện: đổi trạng thái hồ sơ không tự tăng KPI; thêm 11 sự kiện `Chăm sóc thành công` làm KPI tăng 11. Test hồi quy này và toàn bộ `test_all.py` sau cập nhật đều **PASS**, tổng cộng 442 test (110 root, 304 `tests/`, 28 `modules/tests/`). Đây chỉ là thay đổi fixture/assertion, không đổi runtime. Demo vẫn chưa xác nhận được công thức; không dùng test fixture để kết luận parity.
