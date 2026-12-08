# Invoice course and inventory selection QA

Date: 2026-12-08 12:42 ICT
Candidate: `fix/invoice-course-and-stock-lines-20261208`
Scope: invoice line source selection and persistence only; this is not a full-app parity sign-off.

## Reference comparison

- Opened the live demo at `/finance/bill/index` in read-only mode and opened the create-invoice form without submitting it.
- The visible item selector contains tuition/fee entries and physical stock items. Physical item choices show current stock quantities, including a zero-stock choice.
- The local invoice form now exposes fee/catalog entries, unmapped course entries, and active inventory items. It displays current stock beneath a selected physical item. The modal was widened and the first selector column was given more room.
- The local invoice list now calculates `Số tiền vật phẩm` from linked inventory invoice-line amounts instead of showing a placeholder. This is a billed-line total, not a collected-payment or stock-movement total; the demo's exact summary formula remains unverified.
- The demo form's post-save stock behavior is **unknown** because the demo was not modified. The local app continues to change stock through its separate stock-export voucher flow; creating an invoice does not itself write a stock-export voucher.

## Changes verified

- `finance_bill_lines` now has nullable foreign keys for catalog item, course, and inventory item. Each structured line can reference at most one source through API validation; free-text lines remain supported.
- Course IDs represented by the existing `COURSE:<id>` option are persisted as `course_id`, instead of being sent through integer catalog-ID validation or silently saved as free text.
- Invoice lines can select a physical inventory item and retain its `inventory_item_id` through create, edit, and reload. Description, quantity, unit price, discount, invoice totals, payments, and due dates keep their existing behavior.
- Editing an invoice preserves its linked catalog/course/inventory source even if that source is later paused. Paused stock items remain selectable for that existing invoice only; new invoices cannot select a paused item.
- The database change is additive. The migration test opens an older bill-line schema and verifies its original invoice line remains intact after the new columns are added.
- The production database and the live demo database were not used for CRUD. Test records were created only in disposable local SQLite files.

## Proof

- `PYTHONPATH=. python3 -m unittest tests.test_finance_bill_workflow`: **6/6 passed**.
- `PYTHONPATH=. python3 -m unittest tests.test_finance_item_export`: **3/3 passed**.
- `tests/browser/finance-contract-course-catalog-flow.mjs`: **PASS** on an isolated SQLite database. It created a contract with an unmapped course, selected a physical inventory item on its invoice, checked the visible stock hint, saved, reloaded, verified both source IDs and totals, and checked the invoice list's inventory amount summary. Browser page errors: **0**.
- `python3 -m py_compile`, `node --check`, and `git diff --check`: passed.

## Validation rerun — 2026-12-09

- Re-ran `python3 -m unittest tests.test_finance_bill_workflow tests.test_finance_item_export`: **9/9 passed**.
- Re-ran `tests/browser/finance-contract-course-catalog-flow.mjs`: **PASS**, using a fresh disposable SQLite database; the test's `finally` block stopped the server and removed its temporary directory. It created a contract, invoice, payment schedule, promotions and inventory line, then verified save/edit/reload persistence and the invoice confirmation action. Browser page errors: **0**.
- Captured 13 workflow screenshots in [the confirmation rerun evidence folder](screenshots/2026-12-09/contract-course-catalog-confirmation-2/). Visually inspected the contract line-item form, invoice prefilled from the contract, pending and confirmed invoice summaries, edited invoice with paused inventory, and contract after reload.
- Before confirmation, the 1,000,000 VND payment was shown on the invoice while `Tiền thu được` remained 0 VND and the status was `Cần xác nhận`. After using the confirmation action, the status changed to `Đã xác nhận` and the total changed to 1,000,000 VND. This verifies the local behavior; the demo's post-save/confirmation behavior was not exercised in this rerun.
- No CRUD was performed against the demo, workspace database, or production database.

## Screenshots

- [Demo invoice form, opened read-only](screenshots/demo-invoice-form-read-only.png)
- [Local invoice form with linked course and inventory item](screenshots/2026-12-08T05-51-38-567Z-06-invoice-prefilled-from-contract.png)
- [Local invoice after save and item amount summary](screenshots/2026-12-08T05-51-38-567Z-08-invoice-saved-list.png)
- [Local invoice edit preserving paused inventory link](screenshots/2026-12-08T05-51-38-567Z-08a-invoice-edit-paused-inventory.png)
- Full create/edit/reload evidence is in this folder with the `2026-12-08T05-51-38-567Z-` prefix.

## Limits

- The demo form was not submitted, so invoice confirmation, payment posting, inventory decrement timing, cancellation, and deletion are not compared here.
- Other finance routes and the outstanding app-wide parity routes remain outside this QA slice.

## Production release

- Commit `106f6cd7ac383a43d162d2d094fd4e0b64fd8be6` was pushed to `main` and independently verified on the remote branch before deployment.
- Production now serves `/srv/center-edu/releases/106f6cd7ac383a43d162d2d094fd4e0b64fd8be6`; `center-edu.service` is active and both loopback and public `/api/health` return `ok`.
- Before switching releases, an online backup was created at `/var/lib/center-edu/backups/center-edu.sqlite3.before-106f6cd.20261208T0552Z.bak`; it is mode `0600` and passed `PRAGMA integrity_check`. The existing production database was retained.
- After startup migration, production SQLite reports `integrity_check=ok` and `finance_bill_lines` contains both `course_id` and `inventory_item_id`.
- Public `/app.js` and `/app.css` both return HTTP 200 and their SHA-256 hashes match the deployed release. No production CRUD rows were created.
- Rollback release: `b88a382d30a75835ad3dd93b9c10f775ef141716`.
