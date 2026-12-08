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

## Screenshots

- [Demo invoice form, opened read-only](screenshots/demo-invoice-form-read-only.png)
- [Local invoice form with linked course and inventory item](screenshots/2026-12-08T05-51-38-567Z-06-invoice-prefilled-from-contract.png)
- [Local invoice after save and item amount summary](screenshots/2026-12-08T05-51-38-567Z-08-invoice-saved-list.png)
- [Local invoice edit preserving paused inventory link](screenshots/2026-12-08T05-51-38-567Z-08a-invoice-edit-paused-inventory.png)
- Full create/edit/reload evidence is in this folder with the `2026-12-08T05-51-38-567Z-` prefix.

## Limits

- The demo form was not submitted, so invoice confirmation, payment posting, inventory decrement timing, cancellation, and deletion are not compared here.
- Other finance routes and the outstanding app-wide parity routes remain outside this QA slice.
