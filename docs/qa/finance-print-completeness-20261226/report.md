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

## Still open

- The VAT rule needs confirmation before changing billing totals. The demo print also exposes paper-format controls; the local print path does not yet offer those controls.
- Demo teacher/parent parity, the remaining full role/menu/action matrix, and production deployment/live authenticated acceptance remain open.
