# CRM raw-customer action feedback — 2026-12-23

## Findings and fixes

**FACT:** The raw-customer transfer modal showed only a disabled Save button while transferring. Raw-customer single/bulk deletion and CSV import had no local pending state, and repeated event dispatches were not guarded. The shared CRM modal also had `role="dialog"` without an accessible name.

**Fix:** The existing CRM pending-state helper now supports forms and list containers. Transfer, bulk delete, single delete and CSV import show contextual spinners (`Đang chuyển…`, `Đang xóa…`, `Đang nhập…`), set `aria-busy`, disable the action surface and restore prior control states. Explicit in-flight guards prevent duplicate transfer/delete/import submissions. CRM dialogs now receive an accessible name from their visible heading.

## Verification

- `CENTER_EDU_VISUAL_CAPTURE_DIR=/private/tmp/easyup-crm-raw-actions-loading-20261223 node tests/browser/crm-customer-views-loading.mjs` — **PASS** on disposable SQLite.
- The focused Playwright also reran raw create/edit, care-history create, reload persistence, simulated HTTP 500 recovery, pending-button contrast, reduced-motion behavior, 390 px modal layout and zero page errors.
- Delayed requests verified transfer, bulk delete, CSV import and single delete pending UI and exact labels; repeated transfer/delete click dispatches produced one write request. Transfer owner and imported row were read back before the test-only deletes.
- Browser test result: `PASS CRM raw create/edit/transfer/delete/import and care history: visible pending state, duplicate prevention, error recovery, persistence, reduced motion, mobile, zero page errors`.
- `node --check static/modules/crm_customer_views.js`, `node --check tests/browser/crm-customer-views-loading.mjs`, and `git diff --check` — **PASS**.

## Screenshots

- [Transfer pending](screenshots/01-transfer-saving.png)
- [Bulk delete pending](screenshots/02-bulk-delete-saving.png)
- [CSV import pending](screenshots/03-import-saving.png)
- [Single delete pending](screenshots/04-single-delete-saving.png)

Screenshots contain synthetic disposable local data. The temporary database and sidecars are removed in the browser test's `finally` block. No workspace, demo or production DB was opened or written.

## Limits

This extends the previous deployed CRM create/edit/care-history slice. The new transfer/delete/import runtime delta is still local and has not been published or deployed. Native browser access was unavailable, so exact CRM demo parity and EasyUp live pending UI remain UNKNOWN. Other CRM forms/routes and whole-app CRUD loading/motion coverage remain open.

Status: Local PASS; new runtime changes not yet on `main`; release and live verification pending.
