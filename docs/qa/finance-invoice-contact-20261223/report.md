# Invoice customer contact in print — 2026-12-23

## Result

**LOCAL_PASS + LIVE_API_PASS for this slice.** Finance/demo parity remains **IN_PROGRESS**.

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
- The release owner receipt confirms exact commit `2135d440bf0325479b12c655c3bb273aee587fb0` deployed after `0161e22e57f28ac64c93c69e638478ad43d466fa`, with integrity-checked online backup, rollback target, active service, internal/public health and served `/app.js` hash. See `/Users/nam/Documents/ChatGPT/AI Agentic OS 2/edu-customer-followup-20261222/release-receipt.md`.
- Controller independently verified public `/api/health` HTTP 200 and `/app.js` SHA-256 `02baef76869ed32d3d0c447570b9bd3c9c8c773a0775ff250f6800946205ecee`. A read-only authenticated request found exactly one previously owned QA invoice `HD-MXGD6CF3`; invoice detail returned `customer_contact` with phone/email and one parent contact present. Values were not printed or retained; the QA session logged out HTTP 200. No business data was written.

## Remaining gaps

- **UNKNOWN:** The production API projection is verified, but the live browser print view was not captured. Exact demo contact formatting remains unverified.
- The observed demo template also contains VAT, amount-in-words and signature areas. Their source fields, accounting rules and signature policy are not established; this change does not invent them.
- Full contract/payment reconciliation, finance role behavior, report formulas and exact demo parity remain open under `FIN-001`.

## Current checkout invoice print recheck — 2026-12-23

- **FACT:** Re-ran `python3 -m unittest tests.test_finance_bill_workflow -v` on the current source: **9/9 PASS**, including the disposable browser flow. For the print run, the current public EasyUp PNG from `/api/brand` was used only as a local fixture; all four screenshot targets and the generated PDF were redirected to `/private/tmp/easyup-finance-bill-proof-20261223/`.
- **FACT:** Visually reviewed the print screenshot. It shows the current public EasyUp logo and exact configured name, address, hotline and website, plus the synthetic QA invoice's linked customer/parent contact, class line, due schedule, split payments, total, collected amount and balance. The screenshot is 1280×561; the generated PDF is one page (confirmed by `file`). No content is clipped in the reviewed output.
- **FACT:** The current one-page PDF is [`invoice-print.pdf`](screenshots/current-recheck/invoice-print.pdf). The corresponding PNGs remain local QA artifacts because `.gitignore:31` excludes PNG files; the print screenshot is at `/private/tmp/easyup-finance-bill-proof-20261223/invoice-print.png`.
- **FACT:** The browser test asserts that print-only issues no non-GET bill request and that the invoice detail is unchanged before/after. Data was confined to the unit test's temporary SQLite database.
- **FACT:** On the live public EasyUp app, a read-only click of the print control for the previously owned QA invoice left a print section in DOM with the expected heading, a loaded logo and three contact rows. ORCA blocked the native print dialog (`blockedPrint`); the computer-use browser host was unavailable. This remains `LIVE_API/DOM_PASS`, not `LIVE_PRINT_PASS`, and no invoice state was changed.
- **LIMIT:** The original logo attachment was not available for binary comparison; the captured print uses the current public `/api/brand` logo. Exact demo formatting, VAT, amount-in-words, signatures, reconciliation and report parity remain open.

## Weakest link

The local EasyUp print is visually verified, but the live browser print view and exact demo contact template remain unverified.

Status: IN_PROGRESS
