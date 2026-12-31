# CRM Ưu đãi — kiểm tra lại nhãn và luồng CRUD

## Kết quả

- **LOCAL_PASS:** `tests/browser/crm-discount-form-flow.mjs` chạy trên loopback với SQLite mới trong `/private/tmp`; hoàn tất danh sách trống, mở form tạo, validation ngày, chọn quà, tính/chỉnh giá trị quà, loading, tạo, reload, sửa trạng thái và ghi chú, reload, cùng layout 390 × 844.
- Kết quả browser: `PASS`, 11 ảnh chụp, không có lỗi JavaScript/console. Bản ghi và hai vật phẩm quà chỉ tồn tại trong SQLite QA tạm. Sau test server đã dừng và SQLite/WAL/SHM cùng mật khẩu QA tạm đã được xóa.
- Form hiện tại hiển thị nhãn người dùng bằng tiếng Việt. Selector nội bộ như `discount_type`, `item_detail`, `total_price_item`, `apply_type` và `field_8` không lộ thành nhãn. Test cũng xác nhận trường `Dùng chung` chỉ xuất hiện khi sửa.
- Đối chiếu ảnh demo đã lưu ngày 2026-12-07: tên trường và các nhóm nghiệp vụ nhìn thấy tương ứng. Cách xếp trường của local gọn hơn nhưng không trùng từng vị trí pixel; lần test này không thay CSS vì không phát hiện lỗi thao tác hoặc mất trường.

## Ảnh local

- [Empty state](../whole-app-recheck-20261226/screenshots/crm-discount-20261226/01-empty-state.png)
- [Form tạo](../whole-app-recheck-20261226/screenshots/crm-discount-20261226/02-create-form.png)
- [Lỗi ngày](../whole-app-recheck-20261226/screenshots/crm-discount-20261226/03-invalid-date.png)
- [Chọn quà và giá trị](../whole-app-recheck-20261226/screenshots/crm-discount-20261226/04-gifts-and-editable-value.png)
- [Đang lưu](../whole-app-recheck-20261226/screenshots/crm-discount-20261226/05-saving.png)
- [Sau khi tạo](../whole-app-recheck-20261226/screenshots/crm-discount-20261226/06-created-row.png)
- [Sau khi sửa và reload](../whole-app-recheck-20261226/screenshots/crm-discount-20261226/07-edited-after-reload.png)
- [Danh sách mobile](../whole-app-recheck-20261226/screenshots/crm-discount-20261226/10-promotion-list-mobile.png)
- [Form mobile](../whole-app-recheck-20261226/screenshots/crm-discount-20261226/11-create-form-mobile.png)
- [Cuối form mobile](../whole-app-recheck-20261226/screenshots/crm-discount-20261226/12-create-form-mobile-bottom.png)
- [Form sửa](../whole-app-recheck-20261226/screenshots/crm-discount-20261226/13-edit-form.png)
- [Ảnh demo tham chiếu](../crm-discount-form-20261207/demo-reference/01-live-create-form.png)

## Giới hạn

Luồng này không tạo/sửa dữ liệu demo hoặc production. CRUD production, quyền từng role, menu ba chấm của demo và full parity toàn app vẫn chưa được xác minh. Không có thay đổi runtime trong slice này nên không có deploy.

## 2026-12-31 recheck — labels and edit scope heading

- **FACT (LOCAL RECHECK):** `tests/browser/crm-discount-form-production-base.mjs` passed on a disposable SQLite server. It rechecked the localized create form, absence of raw names such as `sale`, `discount_type`, `item_detail`, `total_price_item`, `apply_type`, and `field_8`, then created, reloaded, edited and paused a synthetic promotion; invalid-date feedback, preserved values on save error, loading/duplicate-submit protection, and mobile Save reachability also passed. No hard-delete action was present.
- **FACT (UI FIX):** Visual review caught the edit form repeating the heading `Áp dụng` immediately above a field also labeled `Áp dụng`. The section heading is now `Phạm vi áp dụng`; the actual selector label remains `Áp dụng`. The create form and saved values are unchanged.
- **PROOF:** `node --check static/app.js`, `node --check tests/browser/crm-discount-form-production-base.mjs`, `git diff --check`, and the end-to-end browser flow passed. Screenshots: [localized create form](current-rerun-20261231/02-create-form.png) and [clear edit section](current-rerun-20261231/13-edit-form.png).
- **DATA BOUNDARY:** All writes used and were removed with a disposable local SQLite database. The demo and production databases were not changed. At this initial checkpoint the source fix was still local; the later production confirmation is recorded below.

## 2026-12-31 post-release and demo reference check

- **FACT (RELEASE OWNER):** Release owner reported exact deployment of `63a03719d55b24e0b30e645ec2bccc29969a8896` from previous live `f45367905a78c70d92016a3b1da0ea23b2f19e6d`. Their receipt confirms an integrity-checked online backup, active service, internal/public health pass, preserved DB metadata/integrity, and matching `/app.js` hash.
- **FACT (INDEPENDENT LIVE GET):** A cache-busted HTTPS GET returned `/api/health` HTTP 200 with `ok:true`; `/app.js` returned HTTP 200 and SHA-256 `4a8a41d1f53e15afa37043cf23cb6969b9e5f0579f75347d9e97ddfecfd04030`, matching commit `63a0371`.
- **FACT (DEMO READ-ONLY):** In an already-authenticated demo admin browser tab, the create modal showed Vietnamese labels (`Mã ưu đãi`, `Tên ưu đãi`, dates, `Giảm`, `Quà tặng`, `Giá trị quà`, `Ghi chú`, `Áp dụng`, center and status). The table showed six records before and after; the unsaved modal was closed with `Hủy`. No demo row was created or modified. The previously supplied screenshot's raw field-label source remains unknown; this observation does not prove it was a cache issue.
- **UNKNOWN:** Demo edit-modal parity and authenticated production promotion-modal rendering were not confirmed. No real offer was opened or changed in production.
- **DATA BOUNDARY:** Demo check was read-only; test writes were confined to removed local SQLite fixtures.
