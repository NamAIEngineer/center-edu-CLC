# Finance item category CRUD QA

Date: 2026-12-07  
Scope: `/finance/category`, inventory-item CRUD, stock intake and stock export on `/finance/item`  
Environment: local production-bootstrap app with a fresh SQLite database and disposable admin in a temporary directory; the browser test removed the directory after completion.

## Result

`tests/browser/finance-item-category-crud.mjs` passed against a fresh disposable production-bootstrap database. The first screenshot review exposed a branch-context defect: the app header selected `Chi nhánh QA`, while the create form defaulted to the tenant label `Trung tâm CenterOnline - Demo`. Finance item forms now share the selected branch as their default, while keeping the tenant label available as an explicit option. A regression check confirms the selected branch is carried into category creation, inventory items, stock intake and stock export. The browser created a category and inventory item, reloaded the item, renamed the category and confirmed the linked item showed the new name, rejected deletion of a category in use, and deleted an unused category. It saved an inbound voucher and verified stock rose from 3 to 5, edited that voucher from quantity 2 to 3 and verified stock rose to 6, then soft-deleted it and verified stock returned to 3. It rejected an export of 4 with clear feedback and no stock change, saved a valid export of 1, and verified stock remained 2 after a full reload. The export row now retains its observed detail and print actions; browser checks opened the detail view and verified the printed sheet. Inbound filters for item, creator, reason, date range and exact date, plus outbound filters for text, customer, status, reason and date range, all narrowed the list through the API. Both stock-voucher save buttons showed a spinner and blocked duplicate submission while the request was held in flight. The empty category view has one real toolbar action and does not show the legacy test-data prompt. There were no browser page or console errors after excluding the expected overstock 400 response.

`tests/test_finance_item_categories.py` covers the safe migration from legacy category labels, item/category linkage, category rename/delete behavior, the first-item unit default, staff permissions, and rejection of unknown category IDs. All five category tests passed as part of the latest full **384-test** Python run on 2026-12-07 (root 110, `tests/` 246, `modules/tests/` 28); the intake and export APIs also have focused Python coverage.

## Screenshots

- `screenshots/01-empty-category-screen.png` — empty category screen with one create action.
- `screenshots/02-category-create-form.png` and `03-category-saving.png` — form defaults to the branch selected in the header and shows in-flight save.
- `screenshots/04-category-created.png`, `08-category-edit-form.png`, and `09-category-rename-reflects-on-item.png` — create, edit and linked-item after-state.
- `screenshots/05-first-item-form.png`, `06-first-item-saving.png`, and `07-first-item-created.png` — first-item defaults, save and persisted row.
- `screenshots/10-category-delete-protected.png` and `11-unused-category-deleted.png` — protected and successful deletion cases.
- `screenshots/12-stock-intake-branch-default.png` and `13-stock-export-branch-default.png` — stock forms default to the selected branch.
- `screenshots/14-stock-intake-saving.png` and `15-stock-intake-created.png` — inbound save animation and persisted voucher.
- `screenshots/16-stock-export-overstock-rejected.png` — validation feedback while stock remains unchanged.
- `screenshots/17-stock-export-saving.png` and `18-stock-export-created.png` — outbound save animation and persisted voucher.
- `screenshots/19-stock-balance-after-reload.png` — on-hand quantity after reloading the item list.
- `screenshots/20-stock-intake-edit-form.png`, `21-stock-intake-edit-saving.png`, and `22-stock-intake-edited.png` — edit state, loading animation, and updated voucher.
- `screenshots/23-stock-intake-delete-confirmation.png`, `24-stock-intake-delete-saving.png`, and `25-stock-intake-deleted.png` — clear stock-reversal warning, loading state, and deleted row.
- `screenshots/26-stock-after-intake-delete.png` — stock after the voucher is removed.

## Limits

This proves the local category/item flows and one inbound/outbound stock movement on a disposable database. It does not yet implement inter-branch stock transfer or establish invoice-to-inventory parity. The comparison did not write to the live demo, and this worktree is not deployed.
