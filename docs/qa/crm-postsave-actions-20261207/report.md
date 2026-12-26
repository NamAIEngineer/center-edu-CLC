# CRM actions after creating a lead

Date: 2026-12-07  
Scope: lead action menu, follow-up flow, class-trial/test steps, and role-specific finance actions.  
Environment: local loopback app with a new production-bootstrap SQLite database in a temporary directory; the browser run removed the database and sidecars after completion.

## Findings and fixes

The browser pass exposed two gaps in the create path. With multiple branches, the CRM form showed the required branch field as “Chọn chi nhánh” even when a branch was already selected in the app header; the form now defaults to the selected, in-scope header branch. The long dialog also needs internal scrolling to reach its footer; regression checks confirm the Save button is reachable at an 800-pixel viewport height.

A Sale-only staff account also saw **Tạo hợp đồng** in the lead action menu even though the finance API correctly returned 403 for Sale writes. The menu now gates contract and invoice actions on access to their finance routes. Server authorization remains authoritative.

## Browser result

`tests/browser/potential-postsave-actions.mjs` passed through the UI. It created a second branch to exercise the multi-branch case, asserted that the CRM form inherited the selected header branch, and verified the dialog scroll reaches the Save button. It then created a lead, reloaded the page, and created and checked follow-up history, trial enrollment, test appointment, score, pending-class enrollment, contract, prepaid invoice, and call log. It verified that deleting the lead did not delete the independent contract history.

The test then logged in as a Sale-only staff account, created a lead through the UI, reloaded the page, and opened that lead's action menu. The menu offers CRM, care, trial, test, pending-class, edit, and delete actions; contract and invoice actions are absent. The Sale user saved a care entry on the lead they had just created and the detail API confirmed it persisted. There were no browser page or console errors.

## Screenshots

- `screenshots/00-create-potential-selected-branch.png` — new lead form inherits the selected header branch.
- `screenshots/00b-create-potential-save-visible.png` — dialog scrolled to its reachable Save action.
- `screenshots/01-admin-post-save-actions.png` — admin action menu with finance actions.
- `screenshots/02-admin-care-form.png`, `03-trial-enrollment-form.png`, `04-test-appointment-form.png`, `05-test-score-form.png`, and `06-pending-class-form.png` — CRM follow-up forms.
- `screenshots/07-contract-form.png` and `08-prepaid-invoice-form.png` — finance actions available to admin.
- `screenshots/09-admin-call-history.png` — call history.
- `screenshots/10-sale-create-customer-form.png`, `11-sale-created-customer-actions.png`, and `12-sale-created-customer-care-form.png` — Sale can create a lead, find its post-save actions after reload, and save a care entry; no contract or invoice actions are shown.
- `screenshots/12-delete-confirmation.png` — lead deletion confirmation.

## Limits

This verifies the affected admin and Sale-only lead workflows locally. It does not prove full permission parity for every role or full CRUD parity across all app routes. The original report recorded the state before publication; repository history confirms the CRM changes were included in `14a8911` and production release `f8413ad26c42cbff8f11467500fe878bb8ef6e50`. No workspace database or demo data was touched by these local browser runs.

## Reverification — 2026-12-09

The post-save scenario was rerun against a fresh production-bootstrap SQLite database in a temporary directory. The browser created a lead, reloaded the list, opened its action menu, and completed follow-up actions. Admin and Sale screenshots confirm that the relevant actions remain visible after reload; Sale can save care history, while contract and invoice actions are absent. Care, trial, test appointment, score, pending-class enrollment, call history, contract, invoice, and lead deletion checks all passed. Deleting the lead preserved its independent contract history.

- Browser result: **PASS**, zero page errors or console errors.
- Screenshots from this run are under [`screenshots/2026-12-09/`](screenshots/2026-12-09/), including the Admin action menu, Sale action menu, and Sale care form.
- The SQLite database and sidecars were removed after the run. Workspace, demo, and production databases were not used.

![Admin post-save actions](screenshots/2026-12-09/01-admin-post-save-actions.png)

![Sale post-save actions](screenshots/2026-12-09/11-sale-created-customer-actions.png)

![Sale care form](screenshots/2026-12-09/12-sale-created-customer-care-form.png)

### Verification on current main candidate — 2026-12-09

- Re-ran the Admin and Sale browser flow on candidate commit `9dc68b6` using an isolated app process and disposable SQLite database. Result: **PASS**. The post-save menus survived page reload; Sale saved care history, finance write requests returned `403`, and lead deletion preserved its separate contract. No browser page or console errors were recorded.
- Re-ran `tests.test_r19b_people_and_potential`, `tests.test_crm_http_role_guards`, `tests.test_crm_supervision`, `tests.test_crm_bulk_potential_transfer`, `tests.test_crm_customer_subroutes`, and `tests.test_hfa02_customer_care`: **30 tests passed**.
- Fresh screenshots are in [`screenshots/2026-12-09/`](screenshots/2026-12-09/); selected Admin/Sale menus, Sale care form and deletion confirmation were visually reviewed. All records and the app database belonged to the temporary test environment and were removed after the run.

### Sale lead visibility regression — 2026-12-10

The richer Sale fixture exposed a post-save failure that the smaller earlier fixture did not cover. The Sale API applied an invented 21-record subset (10 NEW, 3 CONTACTED, 7 CONVERTED, 1 LOST). Once the NEW bucket was full, a newly created lead could persist but be absent from Sale's list after reload, leaving its follow-up action menu unreachable. A regression test reproduced the old result: 21 visible records after creating 27.

The Sale and CRM list now use the same complete, actor-scoped prospect set. Their summary counts are derived from that same set; at the time of this verification, “Chăm sóc thành công” followed the visible `CONVERTED` status and the capped Sale calculation was removed. The later 2026-12-10 commit `6ba23bf` changed this KPI to count persisted successful-care events. That later definition supersedes the metric statement here; the live demo's private aggregation formula remains unverified.

- API regression: seed 26 prospects using status counts 10 NEW, 4 CONTACTED, 11 CONVERTED, and 1 LOST, then create a newer NEW prospect. The list, summary, search, and CSV include the new record; CRM and Sale summary values agree.
- Focused API/regression run: **8 tests passed**. `py_compile`, browser-test JavaScript syntax, and `git diff --check` passed.
- Browser end-to-end: **PASS** on a fresh production-bootstrap SQLite database. It exercised the full CRM post-save workflow, then logged in as Sale, created a lead, reloaded, confirmed the newest record and action menu were present, and saved care history. Finance actions remained unavailable to Sale. There were no browser page or console errors.
- Screenshots: [`new Sale lead after reload`](screenshots/2026-12-10/sale-new-lead-visible-after-reload.png), [`Sale action menu`](screenshots/2026-12-10/sale-actions-menu.png), and [`saved Sale care history`](screenshots/2026-12-10/sale-care-saved.png).
- The temporary database was removed after the run. Workspace, demo, and production databases were not used.

### Current-main post-save and role recheck — 2026-12-26

- Checkout: `cb0887375c17c9ad48e56163756f3065e3dc1f87` (`origin/main` at test time).
- `CENTER_EDU_EVIDENCE_DIR=/tmp/center-edu-crm-postsave-current-main-20261226 python3 -m unittest tests.test_crm_postsave_browser -v` — **PASS, 1/1**. The full isolated browser journey saved an Admin lead, reloaded, and exercised care history, trial registration, test appointment/score, waitlist, contract, student/parent linkage, prepaid invoice and call history. Sale created a new lead, found it after reload, used the care action and prepared a pending invoice. A Director approved that invoice without recording a receipt. Sale contract create/edit/delete and invoice edit/delete checks were denied; Sale's authorized draft-invoice action succeeded. The test's blank direct invoice POST returned 400 and is not evidence of a generic permission denial. Deleting the temporary lead preserved the independent contract.
- Visually reviewed fresh [Admin actions](screenshots/current-recheck-20261226/admin-actions.png), [Sale actions](screenshots/current-recheck-20261226/sale-actions.png), [contract after reload](screenshots/current-recheck-20261226/contract-after-reload.png), [parent after reload](screenshots/current-recheck-20261226/parent-after-reload.png), [Sale care form](screenshots/current-recheck-20261226/sale-care-form.png), and [Director approval](screenshots/current-recheck-20261226/director-invoice-approved.png). The Sale action menu exposes CRM follow-up options, omits contract creation for Sale-only, and exposes a draft invoice action. These local captures use the disposable tenant's Center EDU brand.
- The Python test removed its temporary SQLite DB and sidecars on exit. No workspace, demo, or production business database was used. Current live demo parity and production permission writes remain unverified.
