# EasyUp invoice create/edit/print browser check — 2026-12-22

## Scope and data boundary

- Ran `tests/browser/finance-bill-workflow.mjs` against a temporary local Center EDU server backed by a disposable SQLite database under `/private/tmp`.
- Set the brand form to the requested EasyUp name, address, hotline and website. The logo file was fetched through the public `/api/brand` GET and used only as the local test fixture.
- The temporary database, SQLite sidecars and downloaded test-logo copy were removed after the run. No workspace, demo or production database was written.

## Verified flow

- Opened the center-brand form, saved the EasyUp details and logo, then reloaded and checked that the values and image preview persisted.
- Opened invoice creation with a synthetic student, course and class. A 2 × 500,000 VND line with a 100,000 VND discount produced a 900,000 VND total. Entered 300,000 VND cash plus 200,000 VND bank transfer and a 400,000 VND due item; the UI showed 500,000 VND collected and 400,000 VND debt.
- Created and printed the invoice. The print view contained the EasyUp logo, center name, address, hotline and website, plus the class line and matching total/collected/debt figures.
- Reloaded, edited the description, reopened detail and verified the line-to-class link and due amount persisted.
- Browser test passed with no assertion failures. The final evidence pass used the real PNG returned by the public brand endpoint rather than the test's transparent fallback image.

## Screenshots

- [Brand settings with EasyUp logo](screenshots/01-brand-settings.png)
- [Invoice form with class and total](screenshots/02-create-invoice.png)
- [A4 print view with real EasyUp logo](screenshots/03-invoice-print.png)
- [Saved invoice detail after edit/reload](screenshots/02-create-invoice-view.png)

## Release boundary

This proves the local invoice and print workflow using disposable data. It does not prove live production invoice creation or PDF download, authenticated permission enforcement, demo UI parity, or all finance report/debt/payment flows. No production invoice was created.
