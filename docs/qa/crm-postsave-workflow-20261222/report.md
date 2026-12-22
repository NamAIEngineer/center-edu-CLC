# CRM post-save workflow QA — 2026-12-22

## Result

`tests/browser/potential-postsave-actions.mjs` passed on the current main candidate in Chromium against a fresh local instance backed by a disposable SQLite database. The test finished with no page or console errors.

The Admin flow created a lead, reloaded the CRM list, opened its action menu, and completed care history, trial registration, test appointment and score, wait-list enrollment, contract, prepaid invoice, and call history. The contract linked a student and guardian; the selected class enrollment appeared as pending approval after reload. Deleting the lead retained the independent contract record.

The Sale flow created a lead and found it again after reload. Its action menu exposed CRM actions and hid contract and invoice actions. Direct create/edit/delete requests for both financial resources returned HTTP 403. Sale saved care history, and two later successful-care entries updated the aggregate after reload.

The action menu stayed inside the viewport at 848×650 and 414×700. The long lead form scrolled to a reachable Save button.

## Screenshots

- [Lead form with reachable Save button](screenshots/00b-create-potential-save-visible.png)
- [Admin post-save action menu](screenshots/01-admin-post-save-actions.png)
- [Admin care form](screenshots/02-admin-care-form.png)
- [Contract list after reload](screenshots/07aa-contract-list-after-reload.png)
- [Parent record after reload](screenshots/07cc-converted-parent-after-reload.png)
- [Prepaid invoice form](screenshots/08-prepaid-invoice-form.png)
- [Sale actions after reload](screenshots/11-sale-created-customer-actions.png)
- [Sale care form](screenshots/12-sale-created-customer-care-form.png)
- [Care summary after reload](screenshots/sale-success-summary-after-reload.png)
- [Action menu at 414×700](screenshots/post-save-menu-414x700.png)

All screenshots show synthetic QA records. The test data and local SQLite database were removed after the run. No workspace, demo, or production database was opened.

## Parent role limitation

The contract conversion created and linked a parent record, which appeared in the parent management table after reload. Its account column was blank. This verifies the guardian record flow only; it does not provide a parent login or portal. Separately recorded parent login testing returned HTTP 401 on a disposable database, and the demo parent credentials were rejected. Parent access and child-scoped data remain a P0 gap; see `PRT-001` in `docs/parity/MATRIX.csv`.

## Limits

This verifies the affected Admin and Sale CRM workflow locally. It does not establish exact demo UI parity, teacher/parent app parity, or full app-wide CRUD and role coverage.
