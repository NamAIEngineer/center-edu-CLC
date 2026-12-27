# EasyUp invoice print — center director signature

## Result

- **LOCAL_PASS (A1):** all four invoice print formats now include three separate signer areas: Người nộp, Người lập phiếu, and Giám đốc trung tâm. Each area carries “(Ký, ghi rõ họ tên)”. A4 split renders the same three areas on both invoice copies.
- Financial values, payment allocation, confirmation state, save-and-print, and print-only behavior are unchanged.

## Verification

- `python3 -m unittest tests.test_finance_bill_workflow -v` — **10/10 PASS** on the test's disposable SQLite database.
- The browser test checks the three signature labels and their signature instructions in A5 landscape, A4 landscape, A4 portrait, and both A4 split copies. It checks a three-column layout in print media and verifies each compact PDF stays on one page. The final screenshot/PDF run used the EasyUp logo PNG retained from a prior public brand GET as a local fixture.
- `node --check static/app.js`, `node --check tests/browser/finance-bill-workflow.mjs`, `python3 -m py_compile tests/test_finance_bill_workflow.py`, and `git diff --check` — **PASS**.
- Visually reviewed the generated screenshots. All three labels are visible in every format; both A4 split copies retain all signatures within the page.

## Screenshots and PDFs

- [A5 landscape](screenshots/invoice-create-print.png) · [PDF](screenshots/invoice-layout-a5-landscape.pdf)
- [A4 landscape](screenshots/invoice-layout-a4-landscape.png) · [PDF](screenshots/invoice-layout-a4-landscape.pdf)
- [A4 portrait](screenshots/invoice-layout-a4-portrait.png) · [PDF](screenshots/invoice-layout-a4-portrait.pdf)
- [A4 split, two copies](screenshots/invoice-layout-a4-split.png) · [PDF](screenshots/invoice-layout-a4-split.pdf)

## Release boundary

- Candidate base was `origin/main` `9dcdeb99bf8a9046d08e50ea1c395194b7f0bee7`.
- This is local test evidence only. It does not establish that the signature change is on `main` or deployed to EasyUp; production UI verification is pending the release owner's receipt.
- No production or demo database was used or changed.
