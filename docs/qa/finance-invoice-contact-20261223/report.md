# Invoice customer contact in print — 2026-12-23

## Result

**LOCAL_PASS for this slice.** Finance/demo parity remains **IN_PROGRESS**.

## Change

- Invoice detail now returns a narrow `customer_contact` projection from the customer referenced by that invoice: student phone/email and both populated parent snapshots, or lead phone/email and its parent contact.
- The renderer shows only populated fields and HTML-escapes each value. It does not query or substitute another student/lead when the linked source is missing or has been removed.
- The existing invoice authorization path remains in force. The test confirms Sale can read the permitted invoice contact view but cannot write the invoice; a training-only staff account is denied.
- Invoice totals, payments, confirmations, due dates, schemas and stored business records are unchanged.

## Proof

- `python3 -m unittest tests.test_finance_bill_workflow -v` — **9/9 PASS** on disposable SQLite. Coverage includes student and lead contact projections, legacy invoices without a live source, create/edit/reload, invalid totals, migration compatibility, print-only no-write, Sale read-only access and training-role denial.
- `node --check static/app.js`, `node --check tests/browser/finance-bill-workflow.mjs`, and `git diff --check` — PASS.
- The browser workflow used the current public EasyUp logo PNG as a local fixture and synthetic contact data only. The screenshot was visually reviewed at [`/private/tmp/center-edu-invoice-contact-final-20261223-print.png`](/private/tmp/center-edu-invoice-contact-final-20261223-print.png); repository rule `.gitignore:31` excludes QA PNG files. Chromium exported a one-page PDF: [invoice print PDF](screenshots/invoice-print-contact.pdf).
- The fixture database and random local records were created by the test's `TemporaryDirectory` and removed at teardown. No demo or production business record or setting was written.

## Remaining gaps

- **UNKNOWN:** The new contact block has not been rechecked against an authenticated demo invoice or deployed EasyUp. This is local evidence only.
- The observed demo template also contains VAT, amount-in-words and signature areas. Their source fields, accounting rules and signature policy are not established; this change does not invent them.
- Full contract/payment reconciliation, finance role behavior, report formulas and exact demo parity remain open under `FIN-001`.

## Weakest link

The contact rendering is verified with synthetic local records; it has not yet been independently checked in the live demo or production.

Status: IN_PROGRESS
