# Center settings CRUD recheck — 2026-12-23

## Scope and status

- Acceptance: **A1, A5, A6, C1, C4, V2, V3, V4** from `docs/qa/whole-app-audit-20261223/acceptance.md`.
- **Status: VERIFIED_FOR_THIS_SLICE.** Overall EasyUp whole-app acceptance remains active; `SET-001` remains `IN_PROGRESS`.
- This slice covers classroom and holiday screens. It does not close the rest of Center settings, other roles, or whole-app parity.

## Findings and changes

- **FACT:** The live demo `/center/holiday/index` was inspected read-only in the authenticated admin browser session. Its table exposes `Sửa` and `Xóa` actions for rows, plus `Cập nhật TKB` and `Thêm mới`. No demo records were changed.
- **FACT:** Local holiday rows already had a version-aware delete handler, but the table config rendered only the edit action. `static/modules/w6_overrides.js` now selects `edit-delete`, wiring the existing delete control to the existing versioned API flow and confirmation.
- **FACT:** Holiday date fields were declared as dates but the shared W6 renderer emitted text inputs. `static/modules/w6_screen_utils.js` now renders native date inputs and converts ISO or legacy `dd/mm/yyyy` values back to the ISO format required by the browser control on edit.
- **FACT:** The local classroom UI already had dedicated create/update/delete operations. This check exercised them without changing their implementation.

## Verification

- `node --check static/modules/w6_screen_utils.js` — PASS.
- `node --check static/modules/w6_overrides.js` — PASS.
- `node --check tests/browser/center-settings-crud.mjs` — PASS.
- `node tests/test_batch5_holiday_ui_contract.mjs` — PASS.
- `python3 -m unittest tests.test_holiday_crud -v` — **1/1 PASS**.
- `node tests/browser/center-settings-crud.mjs` — **PASS** using a disposable temporary SQLite database. It exercised classroom create/update/reload/delete and holiday create/update/reload/delete through the browser, checked date input types and saved date values, observed the delete confirmation, and found 0 px document overflow at 390 px for both screens. Its cleanup path deletes the temporary database.
- Screenshots 01–15 are in `screenshots/`. The test used only synthetic local values. Screenshots use the local default Center EDU branding; EasyUp branding is covered by the separate brand/print evidence.

## Remaining limits

- Demo comparison for classroom CRUD and other Center settings pages has not been completed.
- Holiday role permissions and cross-role behavior are not covered by this slice.
- The demo browser snapshot was used only to read row-action labels; no demo data write was made.
- Do not mark overall acceptance complete from this result.
