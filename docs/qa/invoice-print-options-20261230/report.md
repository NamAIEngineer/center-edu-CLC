# EasyUp invoice print controls and branding

**Date:** 2026-12-30
**State:** LOCAL_PASS · NOT_ON_MAIN · NOT_DEPLOYED
**Base:** `142974aed5e0f8c9119790cd601b99083c736160`

## What I checked against the demo

Read-only inspection of the authenticated demo invoice at `/finance/bill/print/841214` showed four page layouts (A5 landscape, A4 landscape, A4 portrait, A4 split), Vietnamese/English print language, selectable print fields, configurable signer labels, and a checkbox for the creator name. The visible invoice also showed the student's contact and parent, class, session count, start/end dates, discounts, payment schedule, debt, 8% VAT, and amount in words.

The demo's create form exposes line-level course/class, sessions, quantity, discounts, prepayment, payable amount and debt, plus due dates and payment methods; it does not expose a tax input. The printed invoice shows an 8% VAT breakdown. The local invoice schema does not store a VAT breakdown and does not have a durable invoice-to-contract foreign key for safely projecting contract promotions. The local print therefore keeps persisted totals and line discounts truthful; it does not invent VAT or promotion figures. Those fields remain a demo-parity gap.

## Local changes

- Added invoice print controls for the four page layouts, Vietnamese/English labels, supported invoice fields, signer names, and whether to show the bill creator's display name.
- Projected the linked course, session count and class start/end dates from existing course/class records into invoice detail and print. Column widths now follow the fields selected for print.
- Added English amount-in-words output. The invoice detail API now resolves numeric `created_by` IDs to the user's display name and keeps legacy text creator names readable.
- Kept print-only as a read-only action. The browser regression checks no bill write is sent, no payment is confirmed, Escape closes the options dialog, and creating/saving an invoice remains a separate action.
- Made the mobile options dialog scroll within the viewport, put it above stale success toasts, and tightened the A5 line table. The print regression now asserts the configured PNG decodes and occupies a visible print box. Its fixture is the public EasyUp logo, stored under `tests/fixtures/` for offline repeatability.

## Evidence

- `python3 test_all.py` — **501 passed on final code**: 110 root tests, 363 tests under `tests/`, and 28 module tests. The browser workflow uses disposable production-mode SQLite and synthetic branch/student/class/invoice records.
- The browser workflow verified create, view, edit, reload, filters, print-only, payment and due-date display, amount totals, all four formats, Vietnamese and English output, and one-page PDFs for each format. It also checks that the mobile document has no horizontal overflow and that the print action remains reachable after scrolling the modal.
- `node --check static/app.js`, `node --check tests/browser/finance-bill-workflow.mjs`, `python3 -m py_compile app.py tests/test_finance_bill_workflow.py`, and `git diff --check` passed before the repository suite; the suite then executed the browser script successfully after its final mobile assertion was added.
- Synthetic screenshots and PDFs are in [`screenshots/`](screenshots/). The A5 and A4 output images visibly include the EasyUp mark, center name, supplied address, hotline, and website. All four generated PDF layouts stayed on one page for the compact fixture.
- No demo or production database was used for writes. Test-created databases were under temporary test directories and removed by teardown.

## Publication boundary and remaining work

- A fresh public `GET /api/health` returned `ok:true`.
- Public `/app.js` and `/app.css` SHA-256 were `14668df4bff62f4549fc2259ca1c0612d1a113962c33092b26d6a0e560217db0` and `efb90b6b106f67439a9ea97669079364300923dd2e6c7157181be478185e511f`; tested local files were `896f512f1521db7d0b26299ede7d7e441133db474bf2d4614e04c705c63a41b9` and `3c0129cd82159ccbd990bd20861bfd549b34d8b4e239183feaf7b1f5abbc80b5`. The local slice is not live. No commit or deployment is claimed by this report.
- The required live EasyUp invoice checks (old invoice, new invoice, save-and-print, print-only, reload, readable branded PDF) remain pending the release owner's deployment receipt and an owned QA invoice.
- Whole-app parity remains open. This slice does not establish teacher/parent demo role parity, all menu/permission coverage, or full responsive/motion coverage.
