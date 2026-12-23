# CRM post-save workflow recheck — 2026-12-24

## Result

**LOCAL_PASS (disposable SQLite only).** The Admin and Sale CRM post-save browser flow passed after adapting its synthetic course fixture to the now-required daily-evaluation field. This does not establish authenticated Demo or production Sale parity, and it does not close the whole-app audit.

## Scope exercised

- Admin created and reloaded a potential customer, used the post-save action menu, and exercised care, trial, test appointment, score, pending class enrollment, contract-to-student/guardian conversion, prepaid invoice and call history.
- The contract, student, parent and enrollment-confirmation screens rendered the saved synthetic records after reload.
- Sale created and reloaded a potential customer; allowed CRM/care/trial/test/waitlist/call actions remained visible. Contract and prepaid-invoice actions were absent, and six direct financial write attempts returned HTTP 403.
- Repeated care activity persisted and updated the summary. Deleting the synthetic lead left its independent contract history intact.
- The browser script asserted zero page and console errors and checked narrow/mobile and tablet action-menu bounds.

## Evidence

- `python3 -m unittest tests.test_crm_postsave_browser -v` — **1/1 PASS** (33.468 s).
- `python3 test_all.py` — **479/479 PASS** (root 110, `tests/` 341, `modules/tests/` 28).
- The wrapper starts its server against a fresh database inside `TemporaryDirectory`; teardown closes the server and removes the database directory. No workspace, Demo or production database was opened or written.
- Browser screenshots were captured during the workflow. Selected evidence:
  - [Admin post-save actions](screenshots/crm-postsave-workflow-20261224/01-admin-post-save-actions.png)
  - [Admin contract after reload](screenshots/crm-postsave-workflow-20261224/07aa-contract-list-after-reload.png)
  - [Sale action menu](screenshots/crm-postsave-workflow-20261224/11-sale-created-customer-actions.png)
  - [Narrow viewport action menu](screenshots/crm-postsave-workflow-20261224/post-save-menu-414x700.png)
  - [Tablet viewport action menu](screenshots/crm-postsave-workflow-20261224/post-save-menu-848x650.png)

## Limits and next work

This run proves local route permissions and persistence for the named synthetic flows only. The Demo teacher/parent logins still fail at sign-in with the generic message; the Demo Sale action menu and downstream actions were not verified. Public production Sale permissions were not changed or tested in this run. Continue the role/action matrix, finance reconciliation/debt/report workflows, teacher/parent scope, responsive/mobile gesture checks and the remaining brand/print and motion coverage.
