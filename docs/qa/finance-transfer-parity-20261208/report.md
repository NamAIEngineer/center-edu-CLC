# Finance transfer and CRM navigation QA — 2026-12-08

## Scope

This release slice covers `/finance/transfer/index`, its item-transfer and class-move tabs, and the delayed-navigation blank frame on `/dashboard/crm`. It does not certify full application parity.

## Demo comparison

- Read-only inspection of the live demo's contract-transfer screen confirmed three tabs, ten table columns, a single search, Excel export, one print action per row, five rows per page, and no page-size selector. The live list showed 15 records over three pages.
- The demo print preview showed the active center branding, source and receiving student details, two repeated transfer tables, four paper-layout choices, and a print action.
- Screenshots in this report are either synthetic local fixtures or sanitized demo captures. Demo table cell contents and form values were masked before saving. No demo CRUD was performed.
- A headless browser session authenticated, opened the contract-transfer screen, and captured the sanitized list. Navigation to the demo's secondary tab timed out, so item-transfer and class-move screens have not been visually compared to the live demo in this pass. Their local routes were exercised separately; see limits below.

## Changes

- Transfer API reads now use distinct joined-profile aliases, then prefer profile names over legacy stored names. The earlier `SELECT t.*` returned blank student names when an older `finance_transfers` table already had empty `from_student_name` / `to_student_name` columns.
- Transfer rows now show the profile details returned by the API. The print receipt uses the active center name and logo and waits for the embedded logo before opening print. Its action is keyboard accessible and has the same label on every row.
- The transfer list now matches the observed five-row default, removes the extra page-size menu, keeps one search, and supports all pages after search. Empty results show an explicit message.
- The item-transfer route shows item receipt/item columns, and the class-move history route renders its own table rather than a blank frame. Both route transitions are covered locally.
- The CRM dashboard writes a loading status before awaiting its finance summary, preventing a blank screen during delayed navigation.

## Verification

- Browser E2E: 12 synthetic transfer rows; search; first/next/last-page counts of 5/5/2; CSV export; one accessible print action; logo/name in receipt; A5 landscape, A4 landscape, A4 portrait and two-copy A4 split; browser print API; item-tab navigation and empty state; class-move-history navigation and 11 columns; mobile viewport 390 px with no document overflow; delayed transfer-to-CRM navigation with no blank snapshots; zero browser errors.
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
- [Local item-transfer tab](screenshots/transfer-items-view.png)
- [Local class-move history tab](screenshots/transfer-history-move.png)
- [Local printable receipt](screenshots/transfer-print-preview.png)
- [Local mobile list](screenshots/transfer-list-mobile.png)

## Limits and remaining release work

- The live demo's second and third tabs still need a successful visual comparison. The local item-transfer view had no item-transfer rows in its disposable fixture; the screenshot proves the empty state only, not end-to-end item-transfer CRUD.
- This slice does not verify CRUD for every screen and role. The existing 137-route audit is navigation/visible-header evidence, not per-role, per-route CRUD acceptance. The broader product goal remains active.
- No demo write, production CRUD, or production database cleanup was made by these checks.

## Production deployment

- `main` contains release commit `42a4fed863354d4b1dccb6219da4c721ccc4190f`; `/srv/center-edu/current` points to the matching release and `center-edu.service` is active.
- Before switching releases, the live SQLite database was backed up to `/var/lib/center-edu/backups/center-edu.sqlite3.before-42a4fed.20261208.bak`, mode `0600`. The backup passed the script's integrity check.
- A canary started on a temporary copy of that backup, returned health `200`, passed `PRAGMA integrity_check`, and was stopped; the canary database and log were removed.
- Post-release public `/api/health` returned `200`. Public `/app.js` and `/app.css` hashes match the tested release artifacts.
- Read-only integrity checks on both backup and live SQLite returned `ok`; row counts matched across all 78 tables. No production business rows were created or deleted.
