# Invoice print completeness recheck — 2026-12-26

## Reference observation

Read-only inspection in the authenticated demo showed an existing QA-labelled invoice print with course and class details, due-date schedule, received payment method, 8% VAT, total in Vietnamese words, and payer/receipt-maker signature areas. The print page also offers A5 landscape, A4 landscape, A4 portrait and A4 split options. No demo record was created, changed or submitted during this observation.

The demo sample displayed a base amount of 2,400,000 VND, VAT of 192,000 VND and total of 2,592,000 VND, while its transfer line displayed 2,400,000 VND. Tax and collection semantics are therefore left unchanged pending the owner's rule.

## Local change

- The existing EasyUp-branded print includes the configured logo, center name, address, hotline and website, customer/parent contact, invoice lines, due schedule, actual receipts and remaining debt.
- Added Vietnamese amount-in-words output based on the existing invoice `total_amount` and the two observed signature areas. No payment, debt or tax calculation changed.
- Print-only remains a GET/read operation. The existing browser workflow verifies that it emits no invoice write request and leaves the saved invoice unchanged.

## Verification

- `node --check static/app.js` — PASS.
- `node --check tests/browser/finance-bill-workflow.mjs` — PASS.
- `git diff --check` — PASS.
- `python3 -m unittest tests.test_finance_bill_workflow.FinanceBillWorkflowTests.test_browser_invoice_class_create_view_and_reload -v` — **1/1 PASS** on isolated SQLite.
- Amount-word checks passed for 0, 1, 15, 21, 1,005, 900,000 and 2,592,000 VND.
- The synthetic invoice print retained 900,000 VND total, 500,000 VND actually received, 400,000 VND debt and its separate due date. The logo-bearing one-page A4 PDF and print screenshot were visually reviewed.

Evidence: [`invoice print screenshot`](screenshots/invoice-print-easyup-logo-words-signatures.png), [`one-page A4 PDF`](invoice-print-a4.pdf).

## Print format follow-up — 2026-12-26

- Added a chooser before every invoice print entry point for A5 landscape, A4 landscape, A4 portrait and two copies on one A4 portrait sheet. A5 is selected by default, matching the observed demo default. Cancelling the chooser sends no request; print-only uses the existing read path and does not save or confirm collection.
- The compact synthetic invoice now renders on one A5 landscape page with the EasyUp mark, center name/address/hotline/site, learner and parent contacts, line items, installment date, collected amount, debt, payment methods and signature areas. The PDF regression asserts one page for each of the four formats. A4 split has exactly two invoice copies on its single page.
- The browser workflow used the EasyUp logo fixture fetched earlier from the public brand configuration and a disposable local SQLite database. It did not write business data to demo or production.
- `CENTER_EDU_TEST_BRAND_LOGO_PATH=/tmp/easyup-live-brand-qa-logo.png python3 -m unittest tests.test_finance_bill_workflow -v` — **10/10 PASS**.
- `CENTER_EDU_TEST_BRAND_LOGO_PATH=/tmp/easyup-live-brand-qa-logo.png python3 test_all.py` — **484/484 PASS** (110 root tests, 346 under `tests/`, 28 under `modules/tests/`). This was rerun after the A5 pagination fix and page-count assertions.
- `node --check static/app.js`, `node --check tests/browser/finance-bill-workflow.mjs`, `node --check tests/browser/potential-postsave-actions.mjs`, and `git diff --check` — PASS.

Evidence: [mobile paper chooser](../finance-print-layouts-20261226/screenshots/invoice-layout-options-mobile.png), [A5 landscape PDF](../finance-print-layouts-20261226/screenshots/invoice-layout-a5-landscape.pdf), [A5 landscape render](../finance-print-layouts-20261226/screenshots/invoice-layout-a5-landscape.png), [A4 landscape](../finance-print-layouts-20261226/screenshots/invoice-layout-a4-landscape.png), [A4 portrait](../finance-print-layouts-20261226/screenshots/invoice-layout-a4-portrait.png), and [two A4 split copies](../finance-print-layouts-20261226/screenshots/invoice-layout-a4-split.png).

## Still open

- The VAT rule needs confirmation before changing billing totals; no tax or payment calculation was changed.
- The paper-format chooser is local-only until its exact tested main commit is released and public print actions are verified live.
- Demo teacher/parent parity, the remaining full role/menu/action matrix, and production authenticated finance acceptance remain open.
