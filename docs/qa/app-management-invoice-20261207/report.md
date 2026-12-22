# Center EDU — quản lý app và đồng bộ phí

Ngày kiểm thử: 2026-12-07

Nhánh ứng viên: `fix/customer-promo-empty-state-20261207`

Commit nền trên `origin/main`: `686e71bcc131d13faf853da6d11228d0e87256a5`

## Phạm vi thay đổi

- Liên kết mỗi đăng ký app với tối đa một hóa đơn phí app riêng. Tạo hóa đơn và liên kết diễn ra trong cùng transaction; hóa đơn mang học viên, tổng phí, hạn thu và dòng phí app.
- Trạng thái thu phí và số còn nợ lấy từ các khoản thanh toán đã xác nhận trên hóa đơn. Phí đang chờ xác nhận không được tính là đã thu. Không còn nhập tay trạng thái đã thu/đang nợ.
- Hồ sơ cũ đã đánh dấu thu một phần/đủ nhưng chưa liên kết hóa đơn được gắn nhãn cần đối soát. Không cho tạo hóa đơn mới hay xóa hồ sơ đó để tránh thu trùng hoặc mất dấu khoản thu.
- Khi đã tạo hóa đơn, phí và hạn thu bị khóa ở đăng ký; chỉnh hóa đơn trong mục Tài chính. Không xóa đăng ký còn hóa đơn; thao tác được đề xuất là khóa app.
- Trạng thái Hoạt động/Chưa kích hoạt và thời hạn đăng ký được kiểm tra khi đăng nhập và ở mỗi yêu cầu phiên học viên. Tài khoản hiện hữu chưa từng có đăng ký vẫn giữ hành vi cũ; đăng ký đã gỡ, bị khóa, chưa đến hạn hoặc hết hạn không truy cập được. Không tự khóa chỉ vì hóa đơn còn nợ: nhân viên có thể khóa/mở app riêng.
- Nút lập hóa đơn chỉ hiện với người có nhóm Quản lý tài chính. API vẫn kiểm tra quyền tài chính và quyền quản lý app ở phía máy chủ.
- Bảng app gom thông tin thanh toán, giữ độ rộng đọc được; màn hình hẹp có chỉ dẫn vuốt ngang. Form lưu và hộp thoại xác nhận có trạng thái đang xử lý.

## Bằng chứng kiểm thử

- Toàn bộ Python suite: **367/367 đạt** (110 test gốc, 229 trong `tests/`, 28 trong `modules/tests/`). Bộ API/regression tập trung: **21/21 đạt** (`tests.test_app_management`, `tests.test_finance_bill_workflow`, `tests.test_finance_pending_delete`, `tests.test_staff_permission_groups`). Bao gồm hóa đơn pending/confirmed, thu một phần/đủ, nợ còn lại, hồ sơ phí cũ, phân quyền, xóa đăng ký và khóa phiên học viên.
- Nâng cấp schema từ mã nền `ab9f17c` trên SQLite tạm: **đạt**; cột `invoice_id` và chỉ mục duy nhất được tạo. Database chỉ nằm trong `/tmp`.
- Playwright trên SQLite production-bootstrap tạm: **đạt**. Thực hiện tạo/sửa/đọc/xóa đăng ký, mở/khóa app, lập hóa đơn riêng, ghi nhận thu một phần và đủ, tải lại để xác nhận dữ liệu, kiểm tra role Sale, kiểm tra nút thử lại khi API lỗi, và spinner khi lưu/tạo hóa đơn. Không phát sinh lỗi trang trong các bước thành công; tràn ngang ngoài viewport trên màn 390px: **0px**.
- Cú pháp JavaScript/Python và `git diff --check`: **đạt**.
- Toàn bộ ảnh được chụp từ lượt chạy mới, gồm form, trạng thái đang lưu, hóa đơn chờ thu, sửa hóa đơn, đã thu một phần/đủ, khóa app, xác nhận xóa, giao diện mobile, quyền Sale và lỗi tải có thể thử lại.

## Ảnh chụp

- [Màn trống](01-empty-screen.png), [form tạo đăng ký](02-create-registration-form.png), [đang lưu đăng ký](03-registration-saving.png), [đăng ký đã lưu](04-registration-created.png)
- [Xác nhận mở app](05-enable-confirmation.png), [xác nhận tạo hóa đơn](06-create-invoice-confirmation.png), [đang tạo hóa đơn](07-create-invoice-saving.png), [hóa đơn liên kết/chờ thu](08-linked-invoice-pending.png)
- [Sửa hóa đơn và khoản thu](09-invoice-payment-edit.png), [đã thu một phần](10-partially-paid.png), [đã thu đủ](11-fully-paid.png), [sửa đăng ký đã liên kết](12-linked-registration-edit.png)
- [Xác nhận khóa app](13-lock-confirmation.png), [xác nhận xóa đăng ký chưa liên kết](14-delete-confirmation.png), [bảng trên mobile](15-mobile-paid-registration.png), [quyền thao tác Sale](16-sale-role-actions.png), [lỗi tải và nút thử lại](17-load-error-retry.png)

## Ranh giới dữ liệu và phát hành

QA dùng các SQLite database riêng dưới `/tmp` và tự dọn sau khi chạy. Không mở hoặc sửa database trong workspace, database demo hay production. Database production không bị thay đổi.

Trước khi đẩy lát sửa này, `origin/main` ở `686e71b`. Production đang phục vụ bản cũ; endpoint health trả `ok`. Chưa triển khai phần này: hộp thoại SSH một lần hiển thị trống và không có SSH key/agent khả dụng để đăng nhập. Không có lệnh ghi/chuyển đổi nào chạy trên VPS.

Commit ứng viên `337a894960b401f8f2062782d443b02cb26c4d9d` đã được xác nhận trên `origin/main`. Sau khi push, `/api/health` vẫn trả `ok`; SHA-256 của JavaScript production vẫn khớp bản `d0be17a` (`81b187bb…db6f9ab`) và khác asset ở commit `337a894` (`9938733a…c4e47f`), nên code mới chưa chạy trên production.

Đã thử xác thực SSH bằng hộp thoại mật khẩu ẩn; VPS trả `Permission denied (publickey,password)`. Không có lệnh ghi/chuyển đổi nào chạy trên VPS, không thay đổi symlink/release/service, và database production không bị mở hoặc sửa. Chưa deploy.

Đây là lát sửa cho chức năng Quản lý app theo yêu cầu khách hàng, không phải bằng chứng cho toàn bộ parity giữa mọi màn hình của app và demo. Các luồng toàn app còn lại tiếp tục cần được kiểm tra riêng.

## Cập nhật sau triển khai — 2026-12-07

Các ghi chú chặn triển khai phía trên là trạng thái trước lần SSH thủ công và đã được thay thế bởi xác minh này:

- Release `29338db807d4d952ae23fd755ddce72841c873c1` (bao gồm code app-management `337a894`) đang là `/srv/center-edu/current`; `center-edu.service` ở trạng thái `active`.
- `https://easyupenglish.edu.vn/api/health` trả `{"ok":true,...}`. SHA-256 của `static/app.js` đang phục vụ là `9938733aaa48fb81b846e785e32d2c82177f993f2c31f49183bd795aedc4e47f`, khớp file trong release và `origin/main`.
- Kiểm tra SQLite chỉ đọc sau restart: `PRAGMA quick_check` trả `ok`; schema có `invoice_id` và `app_registrations_invoice_unique_idx`.
- Trước khi đổi release, online backup đã qua integrity check tại `/var/lib/center-edu/backups/center-edu.sqlite3.before-29338db.20261207T115350Z.bak` (chế độ `0600`). Không chủ ý sửa/xóa bản ghi production; migration khởi động đã áp dụng schema của release. Không đọc nội dung hồ sơ.
- SSH key tạm dùng cho lần deploy đã được gỡ khỏi `/root/.ssh/authorized_keys` (đúng một dòng trước khi gỡ, không còn dòng đó sau khi gỡ).

## Retest — 2026-12-09

- `node tests/browser/app-management-invoice-workflow.mjs` — **PASS**. Tạo đăng ký, bật app, lập hóa đơn phí app liên kết, đồng bộ thu một phần/đủ, khóa/mở app, xóa đăng ký chưa gắn hóa đơn, xác nhận quyền Sale và thử lại sau lỗi tải; không có lỗi trang/API được ghi nhận. Tràn ngang tại viewport 390 px: **0 px**.
- Ảnh `15-mobile-paid-registration.png` giờ chụp đúng viewport 390×844 sau khi transition sidebar 180 ms kết thúc; ảnh xác nhận menu không phủ nội dung và chỉ dẫn vuốt ngang vẫn hiện. Ảnh full-page trước đó khiến menu cố định trông như đang phủ màn hình nên không dùng làm bằng chứng bố cục mobile.
- `python3 -m unittest tests.test_app_management tests.test_finance_bill_workflow tests.test_finance_pending_delete tests.test_staff_permission_groups` — **23 tests passed**. `node --check tests/browser/app-management-invoice-workflow.mjs` và `git diff --check` — **passed**.
- Test tạo SQLite riêng dưới `/tmp` và xóa thư mục cùng sidecar trong `finally`; database workspace, demo và production không được dùng hay thay đổi.

## Recheck current main — 2026-12-22

- `node tests/browser/app-management-invoice-workflow.mjs` — **PASS** on a fresh production-bootstrap SQLite database under `/tmp`.
- Rechecked registration create/edit/delete when unlinked, activation, separate app-fee invoice, partial and full payment synchronization, reload persistence, lock/unlock, Sale permission hiding, mobile layout (**0 px** document overflow), and load-error retry. No browser page or console errors were recorded in the successful path.
- Focused Python regression command `python3 -m unittest tests.test_app_management tests.test_finance_bill_workflow tests.test_finance_pending_delete tests.test_staff_permission_groups`: **25 tests passed**.
- The run generated 17 screenshots. Selected fresh evidence: [linked invoice pending](recheck-2026-12-22/08-linked-invoice-pending.png), [partial payment](recheck-2026-12-22/10-partially-paid.png), [full payment](recheck-2026-12-22/11-fully-paid.png), [lock confirmation](recheck-2026-12-22/13-lock-confirmation.png), [390 px mobile table](recheck-2026-12-22/15-mobile-paid-registration.png), [Sale actions](recheck-2026-12-22/16-sale-role-actions.png), and [retry after a load error](recheck-2026-12-22/17-load-error-retry.png).
- The test's `finally` removed its temporary SQLite database and sidecars. No workspace, demo, or production database was opened.
- This verifies the app-management feature on current `main`; it does not close the remaining whole-app demo parity or parent portal gap.
