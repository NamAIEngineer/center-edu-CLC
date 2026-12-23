# CRM promotion form and empty-state QA on production base

Date: 2026-12-07  
Scope: `/crm/discount` and its first-run empty state in the local integration worktree based on `origin/main`  
Environment: isolated loopback server with a disposable SQLite database in a temporary directory; the directory and SQLite sidecars were removed when each run exited.

## Reported issues

- The live production JavaScript still exposes internal promotion field names such as `sale`, `discount_type`, `item_detail`, and `field_8` as customer-facing labels.
- An empty screen offered the development-oriented action “Nhập dữ liệu để thử”.
- The promotion form's browser save request was rejected because the API still validated against the stale generic screen specification.

## Changes in this integration worktree

- The promotion screen now publishes the localized CRM route contract as its API form schema, so read, create, and edit use the same field names and required-field rules.
- Create and update normalize promotion values at the service boundary. Validation covers required code/name/start date, date ordering, discount units and percentage bounds, gift inventory IDs and active status, apply scope, status, and numeric gift value.
- Promotion rows receive a localized projection for the observed table columns while stored form values remain available to the edit flow.
- The promotion popup uses customer-facing Vietnamese labels and a helpful name placeholder. The `field_8` value is shown as “Dùng chung” only in edit mode, matching the saved demo create capture; the approval status and edit section heading are also edit-only.
- Promotion codes stay on one line in the list rather than wrapping inside the narrow code column.
- The promo list keeps its existing “+ Tạo ưu đãi” toolbar action without adding a duplicate empty-state action. Derived screens use “Xem cách bắt đầu”. The exact legacy “Nhập dữ liệu để thử” button is removed if it is encountered in the page.

## Focused browser result

`tests/browser/crm-discount-form-production-base.mjs` passed against a fresh disposable database. It exercised:

- first-run empty state and creator action;
- localized create form and required-field checks;
- invalid `dd-mm-yyyy` date rejection and date-order validation;
- gift selection and editable combined gift value;
- loading state and create request;
- request-feedback panel clears after list, inventory, and create requests settle; a short success toast remains after save;
- created-row rendering and persistence after reload;
- single-line promotion-code rendering in the table;
- omission of the edit-only shared field from create requests, shared-field persistence in edit, plus edit-only approval status persistence;
- pause-status update and persistence;
- desktop and mobile list/form layout, including mobile access to the save action;
- zero browser console or page errors.

Screenshots are retained in this folder: `screenshots/01-empty-state.png`, `02-create-form.png`, `03-invalid-date.png`, `04-gifts-and-editable-value.png`, `05-saving.png`, `06-created-row.png`, `07-edited-after-reload.png`, `09-paused-promotion.png`, `10-promotion-list-mobile.png`, `11-create-form-mobile.png`, `12-create-form-mobile-bottom.png`, and `13-edit-form.png`.

Python compilation, JavaScript syntax checks, and `git diff --check` passed. Stable-state screenshots were taken after the request-feedback panel cleared; the dedicated `05-saving.png` capture preserves the in-progress spinner state.

An earlier pass of `python3 test_all.py` passed 364 tests (root 110, `tests/` 226, `modules/tests/` 28). The latest full pass is recorded below.

## Final rerun — 2026-12-07

- Re-ran the promotion workflow against a newly created local production-bootstrap account and SQLite database in a temporary directory. All create/edit/pause, validation, persistence, loading, and mobile-layout assertions passed with 0 browser errors. The temporary directory, including the database and SQLite sidecars, was removed at process exit.
- Re-ran `python3 test_all.py` in this integration worktree with `CENTER_EDU_DB` directed to a disposable temporary directory: **384/384 Python tests** passed (root 110, `tests/` 246, `modules/tests/` 28).
- Re-ran the all-route empty-state browser scan on a separate fresh temporary database: **137 routes**, **105 empty screens with a working entry path**, **0 page errors**. It verified cleanup of a simulated legacy test-data banner and checked that its old wording stayed absent across routes. No business record was submitted.
- Captured the live demo create dialog read-only and cancelled it. Its labels match the localized local form; no demo data was changed.

An independent read-only visual review passed the final captures: labels are customer-facing, the code is one line, the request-feedback indicator is cleared in stable states, and the compact success toast does not cover the table.

## Fresh live-demo comparison — 2026-12-07

The structured browser host was unavailable, so the comparison used the already authenticated Chrome UI as a bounded visual fallback. I inspected `demo.center.edu.vn/crm/discount`, opened the create and edit dialogs, and cancelled both without submitting. No demo data was changed.

- The live create dialog uses the same customer-facing labels as the updated local form: `Mã ưu đãi`, `Tên ưu đãi`, `Ngày bắt đầu`, `Ngày kết thúc`, `Giảm`, `Quà tặng`, `Giá trị quà`, `Ghi chú`, `Áp dụng`, `Trung tâm áp dụng`, and `Trạng thái`. It does not expose the technical field names from the supplied screenshot.
- The live promotion list was populated with six rows, so the demo empty state was unavailable for a direct comparison. The local empty-state copy is verified only by the disposable-database browser run above.
- The live list showed a paused QA-named promotion `DI-77207` (`QA-only temporary promotion edited 20261207`). Its visible row/edit actions did not expose deletion. I left it unchanged.
- A live screenshot of the create dialog was captured in the browser session for this comparison, but was not saved as a repository file. The local create and empty-state screenshots are archived in this report's screenshot folder.

## Post-review correction — 2026-12-07

The independent visual review caught that this candidate showed the edit-only `Dùng chung` field during creation, despite the saved demo create capture and the earlier root-worktree comparison showing that field only while editing. I gated the field on edit mode and corrected the browser assertions and report.

- `node tests/browser/crm-discount-form-production-base.mjs`: **PASS** on a fresh disposable SQLite database. It now asserts that `Dùng chung` is absent from the create form and create request, remains editable in edit mode, and persists after reload.
- The run captured all 13 workflow screenshots; the updated captures are in `screenshots/`.
- `node --check static/app.js`, `node --check tests/browser/crm-discount-form-production-base.mjs`, `python3 -m py_compile app.py modules/crm_routes.py`, and `git diff --check`: **PASS**.
- The loopback server was stopped. The disposable database and SQLite sidecars were removed and verified absent. No workspace or demo database was touched.
- After the focused correction, `env CENTER_EDU_DB=/tmp/center-edu-candidate-full-qa-20261207.sqlite3 python3 test_all.py` passed **384/384 Python tests** (110 root, 246 `tests/`, 28 `modules/tests/`). The route scan also passed **137/137**, with 105 empty screens that had a working first action and 0 browser page errors. These reruns used separate disposable production-bootstrap databases, which were removed with sidecars and verified absent.

## Production snapshot — 2026-12-07

A read-only GET to `https://easyupenglish.edu.vn/app.js` returned HTTP 200 with `Cache-Control: no-cache`. The served JavaScript does not contain the localized promotion form, does not contain the `Dùng chung` label, and still contains the legacy test-data prompt. This confirms that the supplied screenshots match the current live build; the verified fixes above are still only in this integration worktree.

## Release limits

- This is a local integration-worktree result. It has not been pushed or deployed; the production snapshot above still shows both reported issues.
- The local empty-state copy has not been compared to a live empty demo state because the demo has records. Live visual comparison was read-only and covered this promotion dialog only; it did not exercise live create/update/delete.
- The broader whole-app acceptance remains partial. This slice does not prove all-route parity, all-role behavior, or production readiness.
- No workspace or demo database was accessed directly or modified. The disposable QA database and its sidecars were removed after the local browser run.

## Later live EasyUp verification — 2026-12-23

- **FACT:** The earlier 2026-12-07 production snapshot above described the older release. On 2026-12-23 the authenticated EasyUp admin opened `/crm/discount`; the create form showed localized labels (`Mã ưu đãi`, `Tên ưu đãi`, `Ngày bắt đầu`, `Ngày kết thúc`, `Giảm`, `Quà tặng`, `Giá trị quà`, `Ghi chú`, `Áp dụng`, `Trung tâm áp dụng`, `Trạng thái`) and no customer-facing raw keys such as `sale`, `discount_type`, `item_detail`, `total_price_item`, `apply_type` or `field_8`.
- **FACT:** The form's auto-generated code was left unsaved; the form was canceled. Production list remained at `0 mục`. No production record was created, edited or deleted.
- **FACT:** Public `/api/health` returned `ok: true`. Cache-busted GET `/app.js` SHA-256 `e2c16738d6ec469137677a0038e079d5193450c395857c1aa2cbe5812e99da6a` matched local `static/app.js`. The page's request-feedback element was hidden after API requests completed; there was no visible `Failed to fetch` error.
- **FACT:** The reviewed live form screenshot is [`14-easyup-live-create-form-20261223.png`](screenshots/14-easyup-live-create-form-20261223.png). It shows the unsaved form and an empty list with no record details.
- **LIMIT:** Local disposable browser evidence still covers create/edit/validation/loading/persistence/mobile behavior. This live check was read-only and does not prove production create/edit CRUD. Exact role-specific CRUD and broader app parity remain open.
- **STATUS:** The raw field-name complaint is fixed and verified in the currently served UI. The broader promotion workflow remains **IN_PROGRESS** pending live CRUD/role parity evidence.

## Current-checkout regression rerun — 2026-12-23

- **FACT:** The focused browser workflow passed again on a newly bootstrapped loopback server and a disposable SQLite database. It exercised the first-run create action, localized fields, invalid dates/date ordering, gift selection and editable value, disabled saving state, create, reload, edit-only `Dùng chung`, status update, pause, and the 390 px mobile layout. The Playwright script completed with status `PASS`.
- **FACT:** This rerun found one stale assertion in `tests/browser/crm-discount-form-production-base.mjs`: it expected the placeholder `Nhập tên ưu đãi`, while the customer-facing form and live capture use `Tạo ưu đãi`. The test expectation now matches the observed UI; no runtime product file changed.
- **FACT:** The dated local captures are under [`current-recheck-20261223/`](screenshots/current-recheck-20261223/), including desktop create, saving state, mobile create, and edit screenshots. These are local QA screenshots on the generic `Center EDU` bootstrap tenant, not production branding evidence.
- **FACT:** The temporary server was stopped and its whole disposable directory (including the database and SQLite sidecars) was removed after screenshots were copied. No workspace, demo, or production database was used or changed.
- **LIMIT:** Production create/edit CRUD and exact demo empty-state parity remain unverified; this rerun does not close promotion role parity or the whole-app goal.
- **STATUS:** Local promotion browser regression is **PASS**; broader promotion acceptance remains **IN_PROGRESS**.
