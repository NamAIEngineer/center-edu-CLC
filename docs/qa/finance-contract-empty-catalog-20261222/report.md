# Finance contract empty catalog QA — 2026-12-22

## Scope

Check the contract creation path when there are no active courses or fee items, including desktop and 390 px mobile layout.

## Findings and changes

- The form allowed save actions when its catalog was empty, leaving users with no usable line item and no explanation. The create form now explains the prerequisite, disables add/save/invoice actions, and opens course management from a visible action.
- A browser check found the notice overflowed the mobile viewport because intrinsic grid sizing preserved the long action label's minimum width. The dialog and form now use the available mobile width; the empty-state grid can shrink and its action label wraps.

## Verification

- `CENTER_EDU_EVIDENCE_DIR=docs/qa/finance-contract-empty-catalog-20261222 node tests/browser/finance-contract-course-catalog-flow.mjs` — PASS on the latest run.
- E2E checked contract and invoice creation, linked course and physical inventory, payment confirmation, installment progression, editing and reload persistence, plus empty-catalog guidance and navigation. It reported `pageErrors: []`.
- The 390 px check confirms the empty-catalog message remains inside the viewport. Desktop and mobile screenshots from the latest passing run are [desktop](2026-12-22T01-37-12-140Z-11-contract-empty-catalog-guidance.png) and [mobile](2026-12-22T01-37-12-140Z-12-contract-empty-catalog-mobile.png); the same run captured the preceding contract/invoice states.
- `node --check static/app.js`, `node --check tests/browser/finance-contract-course-catalog-flow.mjs`, and `git diff --check` — PASS.
- Python CRM test `python3 -m unittest test_app.CenterEduApiTests.test_potential_customer_crm_vertical_slice -v` — PASS after correcting its fixture to provide the required branch.
- `python3 test_all.py` — PASS: 110 root tests, 309 `tests/` tests, and 28 `modules/tests/` tests (447 total).

## Data and release boundary

- Browser E2E used a disposable SQLite database and removed it when the run ended. No workspace, demo, or production database was opened for write.
- Commit `1e04a56` was pushed to `origin/main` after the passing tests; remote read-back confirmed it.
- The VPS was not deployed. ORCA host inventory exposes only the local Mac, `gh run list --branch main --limit 5` is empty, and the public asset hashes remain different from this checkout (`/app.js`: `3805c419…` live vs `1b5148ee…` local; `/app.css`: `20776307…` live vs `48407053…` local).
- Public `/api/health` returned HTTP 200 and `/api/brand` returned the requested EasyUp name, address, hotline, website and PNG logo. Those checks do not prove the current main assets are deployed.
- This is one accepted UI/flow slice. It does not close app-wide demo parity. In particular, demo teacher and parent login attempts were rejected in prior QA; exact parent UI and child-data scope remain unverified, and local code has no parent login policy or portal.
