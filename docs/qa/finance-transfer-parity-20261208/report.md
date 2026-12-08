# Finance transfer and CRM navigation QA — 2026-12-08

## Scope

This release slice covers `/finance/transfer/index`, its item-transfer and class-move tabs, and the delayed-navigation blank frame on `/dashboard/crm`. It does not certify full application parity.

## Demo comparison

- Read-only inspection of the live demo's contract-transfer screen confirmed three tabs, ten table columns, a single search, Excel export, one print action per row, five rows per page, and no page-size selector. The live list showed 15 records over three pages.
- The demo print preview showed the active center branding, source and receiving student details, two repeated transfer tables, four paper-layout choices, and a print action.
- Screenshots in this report are either synthetic local fixtures or sanitized demo captures. Demo table cell contents and form values were masked before saving. No demo CRUD was performed.
- A fresh ORCA browser comparison on 2026-12-08 opened both secondary tabs read-only. The item-transfer route /finance/transfer/index_transfer_item_revenue shows one search field, no Excel export control, ten columns (No., Mã chuyển nhượng, Ngày chuyển nhượng, Học viên chuyển, Hợp đồng, Vật phẩm/ Khoản thu, Học viên nhận, Số tiền nhận, Ghi chú, Action), and the empty-state message. The class-move route /finance/history_move_student shows eleven columns. Its row text was not retained because it contains demo student data.
- The item-transfer view's empty-state screenshot is saved as [live demo item-transfer tab (2026-12-08)](screenshots/item-tab-parity-20261208/demo-item-transfer-live-20261208.png).

## Changes

- Transfer API reads now use distinct joined-profile aliases, then prefer profile names over legacy stored names. The earlier `SELECT t.*` returned blank student names when an older `finance_transfers` table already had empty `from_student_name` / `to_student_name` columns.
- Transfer rows now show the profile details returned by the API. The print receipt uses the active center name and logo and waits for the embedded logo before opening print. Its action is keyboard accessible and has the same label on every row.
- The transfer list now matches the observed five-row default, removes the extra page-size menu, keeps one search, and supports all pages after search. Empty results show an explicit message.
- The item-transfer route now matches the demo's column labels and hides its export button. Item name and receipt code remain visible together in the demo's Vật phẩm/ Khoản thu column. The class-move history route renders its own table rather than a blank frame.
- The CRM dashboard writes a loading status before awaiting its finance summary, preventing a blank screen during delayed navigation.

## Verification

- Browser E2E: 12 synthetic contract-transfer rows; search; first/next/last-page counts of 5/5/2; CSV export; one accessible print action; logo/name in receipt; A5 landscape, A4 landscape, A4 portrait and two-copy A4 split; browser print API; exact item-tab headers and no export button; a synthetic item row's search and receipt print; class-move-history navigation and 11 columns; mobile viewport 390 px with no document overflow; delayed transfer-to-CRM navigation with no blank snapshots; zero browser errors.
- Regression unit: creates a migrated-style table with empty legacy name columns and verifies both joined profile names plus code, birth date, phone and email. Passed.
- Python suite: 110 root tests + 278 `tests/` tests + 28 `modules/tests/` tests = **416/416 passed**. The new migration-shadow regression is included in the 278 `tests/` results.
- JavaScript/Python syntax checks and `git diff --check` passed.
- The E2E server used a new disposable SQLite file under the system temporary directory; teardown removed it. The workspace database, demo data and production database were not modified.

## Evidence

- [Sanitized live demo transfer list](screenshots/demo-transfer-list.png)
- [Sanitized live demo print preview](screenshots/demo-transfer-print.png)
- [Local transfer list](screenshots/transfer-list-desktop.png)
- [Local search result](screenshots/transfer-search-result.png)
- [Local page two](screenshots/transfer-list-page-2.png)
- [Local final page](screenshots/transfer-list-page-3.png)
- [Local item-transfer tab, empty state](screenshots/item-tab-parity-20261208/transfer-items-view.png)
- [Live demo item-transfer tab (empty state)](screenshots/item-tab-parity-20261208/demo-item-transfer-live-20261208.png)
- [Local item-transfer row with synthetic data](screenshots/item-tab-parity-20261208/transfer-items-populated.png)
- [Local item-transfer print preview with synthetic data](screenshots/item-tab-parity-20261208/transfer-item-print-preview.png)
- [Local class-move history tab](screenshots/transfer-history-move.png)
- [Local printable receipt](screenshots/transfer-print-preview.png)
- [Local mobile list](screenshots/transfer-list-mobile.png)

## Limits and remaining release work

- The live demo item-transfer list is empty, so this pass could not observe a real row or CRUD behavior there. The local populated-item test uses a mocked synthetic API response and proves rendering/search/receipt output only; it does not prove item-transfer API persistence. The class-move live comparison records its 11 headers only; its demo data was not retained.
- This slice does not verify CRUD for every screen and role. The existing 137-route audit is navigation/visible-header evidence, not per-role, per-route CRUD acceptance. The broader product goal remains active.
- No demo write, production CRUD, or production database cleanup was made by these checks.

## Production deployment

- On 2026-12-08, `main` release `76edb81ec677c41d474a1121cbd881b62696eb27` was deployed to `/srv/center-edu/releases/76edb81ec677c41d474a1121cbd881b62696eb27`; `/srv/center-edu/current` points to it and `center-edu.service` is active.
- Before switching releases, the production SQLite database was backed up with SQLite's backup API to `/var/lib/center-edu/backups/center-edu.sqlite3.before-76edb81.20261208T082723Z.bak`, mode `0600`. The backup passed `PRAGMA integrity_check`.
- After deployment, the live database and backup both passed `PRAGMA integrity_check`. All 78 table row counts matched the pre-deploy snapshot (73 rows total); no production business rows changed.
- Post-release public `/api/health` returned `200`. `/modules/finance_transfer.js` returned `200`, and its SHA-256 matched the deployed release file (`e8a20cb2a12b2186d2542540e3e04d2b33db08712c7057065bd0671e611ffcfe`).
- The first cutover probe used a non-existent static URL and triggered the automatic rollback to `42a4fed`; after confirming the app's `/modules/` route, the second cutover passed health and asset checks. The SQLite database was not modified during either attempt.
