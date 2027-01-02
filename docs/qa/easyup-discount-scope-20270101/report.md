# EasyUp QA: phạm vi ưu đãi trong hợp đồng

Ngày chạy: 2027-01-01
Phạm vi: A8/V3, `CRM → Ưu đãi → Hợp đồng`
Môi trường: ứng dụng local, database SQLite dùng riêng cho test; không thao tác dữ liệu demo hoặc database workspace.

## Đối chiếu demo

Đã đối chiếu hợp đồng trường trong các fixture đã cung cấp:

- `demo-discount.json`
- `demo-check-scope.json`

Ba lựa chọn cần có là `Tất cả gói và khóa`, `Tất cả gói và khóa học ngoại trừ`, và `Chỉ gói và khóa cụ thể`. Hai lựa chọn có phạm vi yêu cầu danh sách khóa học và gói; các trường demo tương ứng là `apply_exception_course[]`, `apply_exception_packet[]`, `apply_specification_course[]`, và `apply_specification_packet[]`.

Màn hình local hiển thị cùng lựa chọn và cùng nhãn nghiệp vụ. Danh sách đa chọn được trình bày bằng checkbox để thấy rõ từng mục. Đây là khác biệt trình bày nhỏ so với multi-select của demo; thao tác và dữ liệu gửi đi vẫn hỗ trợ chọn nhiều mục.

## Thay đổi và bất biến được kiểm tra

- API `/api/crm/discount-options` chỉ trả các trường cần cho form: quà tặng, khóa học, gói học phí và trung tâm hiện tại. Nhóm CRM được đọc danh mục tối thiểu này nhưng vẫn bị từ chối ở API finance tổng quát.
- Backend kiểm tra lựa chọn theo loại dữ liệu, số lượng và ID; từ chối danh sách rỗng cho hai chế độ có phạm vi, ID không tồn tại hoặc gói không phải loại `PACKET`.
- Giảm theo phần trăm chỉ tính trên tổng các dòng đủ điều kiện. Chế độ “ngoại trừ” bỏ các khóa/gói đã chọn; chế độ “cụ thể” chỉ nhận các khóa/gói đã chọn.
- Dòng ưu đãi của hợp đồng lưu snapshot phạm vi đã áp dụng. Sửa hợp đồng sau đó không lấy lại phạm vi mới từ ưu đãi nguồn, nên không đổi ngược điều khoản đã ghi.
- Migration chỉ thêm `scope_json` với mặc định `{}` vào bảng chi tiết ưu đãi hợp đồng hiện có. Test nâng cấp schema cũ xác nhận dữ liệu dòng cũ vẫn đọc được.

## Bằng chứng chạy

Browser chạy Playwright với server loopback và SQLite tạm:

1. Mở `/crm/discount`, tải danh mục qua API theo quyền CRM.
2. Chọn chế độ ngoại trừ; thử lưu khi chưa chọn mục và xác nhận form chặn trước khi gửi POST.
3. Chọn khóa A và gói QA, lưu, reload trang và mở lại ưu đãi; cả phạm vi đều còn.
4. Chuyển sang chế độ cụ thể với khóa A và gói QA, lưu, reload và mở lại; phạm vi cũ được thay bằng phạm vi mới.
5. Đọc API giảm giá hợp đồng và xác nhận ưu đãi còn hợp lệ, có đúng loại phạm vi và ID đã lưu.
6. Chạy lại form ở viewport rộng 390 px; không tràn ngang và danh sách phạm vi nằm trong vùng cuộn nhìn thấy được.

Test tính tiền dùng các dòng QA: khóa A 750.000đ, khóa B 1.000.000đ, gói 200.000đ. Khi loại khóa A và gói khỏi ưu đãi 10%, chỉ còn khóa B đủ điều kiện: giảm 100.000đ, tổng hợp đồng 1.850.000đ. Khi chỉ áp dụng cho khóa A và gói: cơ sở giảm 950.000đ, giảm 95.000đ, tổng hợp đồng 1.855.000đ. Test sửa lại hợp đồng sau khi đổi cấu hình ưu đãi nguồn vẫn giữ snapshot 95.000đ.

Lệnh test đã chạy thành công:

```text
python3 -m unittest tests.test_finance_contract_sections                 13 passed
python3 -m unittest tests.test_crm_http_role_guards                       6 passed
python3 -m unittest tests.test_staff_permission_groups                    18 passed
CENTER_EDU_EVIDENCE_DIR=/private/tmp/easyup-discount-scope-a8v3-20270101 python3 -m unittest tests.test_crm_discount_scope_browser   1 passed
python3 -m py_compile app.py tests/test_finance_contract_sections.py tests/test_crm_http_role_guards.py tests/test_crm_discount_scope_browser.py
node --check static/app.js
node --check tests/browser/crm-discount-scope-flow.mjs
git diff --check
```

Ảnh theo từng bước nằm trong [`screenshots/`](screenshots/): trạng thái rỗng, hai chế độ phạm vi, chặn lựa chọn rỗng, lưu, mở lại sau reload và mobile 390 px.

## Release và xác minh live — 2027-01-01

- **FACT (RELEASE):** Release owner xác nhận production đang chạy đúng SHA `d5aadc7df104e349be2475640a251d75d391043c`, backup SQLite trước cutover qua `integrity_check=ok`, migration thêm `scope_json` và không có khôi phục DB hay ghi sửa hóa đơn/ưu đãi hiện hữu. Chi tiết đầy đủ ở `edu-customer-followup-20261222/release-receipt.md`, mục `Scoped CRM promotion release — 2027-01-01`.
- **FACT (INDEPENDENT PUBLIC READ):** Recheck sau phát hành trả `https://easyupenglish.edu.vn/api/health` với `ok: true`. Public `/app.js` SHA-256 là `9e2be782e6ee26111dc9f8a04f116b7ef65f0808b205befa52f4b2093c5f244f`; `/app.css` SHA-256 là `2aef0e38f4b2fc249c6c2ef5ee2aa069449ccc6adf6d2bdeba452fe2b94dc374`; cả hai khớp candidate.
- **FACT (LIVE UI, READ-ONLY):** Admin mở `/crm/discount` và xem được ba chế độ phạm vi. Đã mở cả chế độ ngoại trừ/cụ thể, chọn một course trong form cụ thể rồi hủy form. Danh sách sau đó vẫn rỗng; không tạo ưu đãi, hợp đồng hay hóa đơn production.
- **SCREENSHOTS:** Ảnh live desktop và mobile 390px được lưu riêng ở `/Users/nam/.config/center-edu/qa-evidence/20270101/discount-live-scope-20270101/specific-scope-desktop.png` và `specific-scope-mobile390.png`.

## Giới hạn xác nhận

Local tests và local disposable SQLite chứng minh lưu/mở lại phạm vi, quyền API và phép tính hợp đồng. Production deployment, asset hashes, health và khả năng hiển thị form đã được xác minh. **UNKNOWN:** chưa xác minh tạo/lưu ưu đãi production, lưu hợp đồng áp dụng ưu đãi hoặc tính tiền scoped trên dữ liệu production; không có fixture production do mình sở hữu kèm đường dọn an toàn, nên không ghi giao dịch tài chính để thử. Không sửa ưu đãi demo hoặc hóa đơn cũ. Goal toàn app, các role/menu khác, app giáo viên/phụ huynh, branding bản in, CRUD và responsive toàn cục tiếp tục mở.

Toàn bộ suite trên commit tài liệu `51540448094941342bd80e60cdf2b17dc762b794` cũng đã chạy trong detached worktree: **110 root + 391 `tests/` + 32 `modules/tests/` = 533 test, PASS**. Suite sinh lại một số ảnh lịch sử trong worktree tạm; worktree đó đã được xóa, checkout chính vẫn sạch.

## Xác minh lại source hiện tại — 2027-01-02

- `HEAD` và `origin/main` cùng ở `a9a7622975fcc31c4d931288e53a2c94568afffe`; release `d5aadc7df104e349be2475640a251d75d391043c` là tổ tiên của source hiện tại. Lần này chỉ xác minh local; không suy ra production vẫn chạy release đó.
- Chạy `CENTER_EDU_EVIDENCE_DIR=/private/tmp/easyup-discount-scope-20270102 python3 -m unittest tests.test_crm_discount_scope_browser tests.test_finance_contract_sections tests.test_crm_http_role_guards -v` — **20/20 passed**. Harness tự tạo loopback server và SQLite dùng riêng, chọn từng khóa/gói ở cả hai chế độ, từ chối phạm vi rỗng, lưu và mở lại sau reload; service tests xác nhận phép tính theo dòng, snapshot hợp đồng và role guards.
- Đã xem lại ảnh `04-excluded-course-and-package-selected.png`, `06-exclusion-reopened-after-reload.png`, `08-specific-scope-reopened-after-reload.png`, và `09-specific-scope-mobile390.png` trong `/private/tmp/easyup-discount-scope-20270102/`. Mobile modal giữ nút thao tác trong vùng nhìn thấy; không có tràn ngang ở trang.
- Không có ghi demo hoặc database trong workspace. Bằng chứng live trong phần trước của báo cáo vẫn là lần kiểm tra ngày 2027-01-01; live CRUD và exact demo contract calculation chưa được thử.
