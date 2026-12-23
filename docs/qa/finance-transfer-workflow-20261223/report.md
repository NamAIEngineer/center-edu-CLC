# Finance transfer workflow — 2026-12-23

## Result

`tests/browser/finance-transfer-parity.mjs` passed against a fresh disposable local SQLite database. The test created synthetic QA transfer data, exercised the transfer UI, then removed the database and sidecars. No reference-demo or production records were written.

## Verified behavior

- Delayed transfer and dashboard responses did not leave a blank screen or let an older response replace the latest route.
- The contract-transfer list uses five rows by default, search narrows to one matching record, and pagination returned 5 / 5 / 2 rows for a 12-record fixture.
- Excel export downloaded `finance-transfers.csv` with the matching synthetic transfer code.
- Each list row had one accessible print action. The printable receipt loaded the active center logo and name, included the transfer, and supported the four paper layouts checked by the browser test.
- The item-transfer screen projected the previously observed reference headers and item/receipt values. Its QA fixture was mocked in the isolated browser test.
- Class-move history rendered the expected 11-column table and a nonblank state.
- At 390 px, the document width equaled the viewport width (390 px); the table remained inside its horizontal scroll region. The browser recorded zero page or console errors.

## Screenshots

The test preserves 14 screenshots. Its capture helper resets the page to the top before full-page capture so sticky navigation does not appear partway down a screenshot. Selected evidence:

- [Contract-transfer list](screenshots/transfer-list-desktop.png)
- [Search result](screenshots/transfer-search-result.png)
- [Second page](screenshots/transfer-list-page-2.png)
- [Last page](screenshots/transfer-list-page-3.png)
- [Contract-transfer print preview](screenshots/transfer-print-preview.png)
- [Populated item-transfer screen](screenshots/transfer-items-populated.png)
- [Item-transfer print preview](screenshots/transfer-item-print-preview.png)
- [390 px transfer list](screenshots/transfer-list-mobile.png)

## Limits

This was local UI and persistence-fixture testing. The labels were checked against reference observations already recorded in the repository; this run did not establish a live demo comparison, payment reconciliation, or full finance-role parity. Those items remain open under `FIN-001`.

No runtime application code changed. The test helper changed only screenshot scroll positioning, so no production deployment was needed.
