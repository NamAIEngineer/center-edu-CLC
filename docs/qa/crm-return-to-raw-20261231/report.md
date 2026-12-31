# CRM return-to-raw — 2026-12-31

## Scope and result

The local prospect row action now includes **Từ bỏ khách** for Admin and the assigned Sale. Confirmation explains that the prospect moves to the raw-customer queue and that care history remains attached to its source prospect. An optional note is recorded with the return. The action sends the form's optimistic concurrency token and prevents duplicate submits while saving.

The server creates the raw queue row, records the source-to-raw link, soft-deletes the active prospect, and writes audit events within one transaction. It preserves the prospect's code, name, gender, identity number, phone, email, date of birth, Zalo/Facebook/Skype, province, district, address, birthplace, Sale owner, source, source group, note, and last-care value. Retrying an already completed request returns the same linked raw row. Sale access was added only for `/crm/customer/raw`; finance routes and unrelated CRM manager routes remain outside that grant.

## Evidence

- **LOCAL_PASS:** `python3 -m unittest tests.test_crm_return_to_raw tests.test_crm_customer_subroutes -v` — **18/18** after the profile fields were added to the form and route contract. Coverage includes default/specified branch creation, missing-branch failure, foreign-branch denial, Branch Manager assignment limits, full profile retention, retry/concurrency, care-history retention, tenant isolation, and legacy-schema migration.
- **LOCAL_PASS:** `CENTER_EDU_VISUAL_CAPTURE_DIR=/private/tmp/easyup-crm-raw-profile-final2-20261231 node tests/browser/crm-return-to-raw.mjs` — pass. It creates and edits the full raw profile with a selected branch, returns/cancels a prospect, verifies loading and duplicate-submit prevention, runs the assigned-Sale flow, and checks the mobile form and Save action. No browser errors or page overflow.
- **LOCAL_PASS (isolated worktree):** `PYTHONDONTWRITEBYTECODE=1 python3 test_all.py` — **518/518**: 110 root tests, 380 under `tests/`, and 28 under `modules/tests/`. The candidate Python source/test changes and relevant CRM source patch were applied in `/private/tmp/easyup-full-suite-local-20261231b` at base `d1a5e3eb635d763a594bad3a1a0c554703ec765d`; the candidate checkout's dirty screenshot/PDF artifacts were excluded.
- **LOCAL_PASS:** `python3 -m py_compile app.py modules/crm_routes.py tests/test_crm_return_to_raw.py tests/test_crm_customer_subroutes.py test_w3_crm_vertical.py`; `node --check static/app.js`, `node --check static/modules/crm_customer_views.js`, `node --check tests/browser/crm-return-to-raw.mjs`; and `git diff --check` all passed.
- **VISUAL:** Eleven earlier synthetic screenshots remain in `screenshots/`. The latest rerun produced ten fresh images saved under [`screenshots/final-rerun-20261231/`](screenshots/final-rerun-20261231/), including [full Admin create form](screenshots/final-rerun-20261231/09-admin-raw-create-full-profile-selected-branch-1440x1000.png), [Sale mobile form](screenshots/final-rerun-20261231/10-sale-raw-create-mobile-390x844.png), and [Sale mobile Save action](screenshots/final-rerun-20261231/11-sale-raw-create-mobile-save-390x844.png).

## Data boundary

Both the API test and browser flow use disposable local SQLite databases. The browser runner removes its temporary directory in `finally`. No workspace, demo, or production database was written by this slice.

## Open work and limits

- **FACT (DEMO UI, READ ONLY):** The authenticated demo raw-create form was opened and captured at `/private/tmp/easyup-demo-raw-create-20261231.png`; no form submission occurred. The demo shows gender, ID number, Zalo, Facebook, Skype, province, ward, address, birthplace, and note fields alongside name, customer code, birthday, phone, email, and source. The local form and JSON route contract now accept and display these profile fields, with edit/reload and CSV-export coverage. The demo's code-generation/required-value semantics have not been established: local create still permits an empty code and does not generate one automatically. Demo ward-to-province dependency and downstream field use also remain unverified.
- **UNKNOWN:** Demo submission semantics for **Từ bỏ khách**, authenticated teacher/parent behavior, and production authenticated UI were not tested by this local slice.
- **FACT (INDEPENDENT REVIEW LIMIT):** Verifier attempt 3 inspected the code, report, runbook and eight screenshots, and its pre-run pin matched; it did not run local tests. Its ORCA command misrouted to an existing production invoice-page snapshot. The verifier did not click or write data and marked that attempt blocked under its no-production-access constraint. Afterward, focused API/browser, syntax/whitespace, and the isolated full suite above were run locally; this does not turn attempt 3 into a passing review.
- **FACT (INDEPENDENT REVIEW ATTEMPT 4):** A fresh reviewer verified the exact attempt-4 pin, re-ran 18/18 focused tests, the browser flow, syntax and whitespace checks, inspected the CRM screenshots and returned **PASS (bounded)**. It explicitly leaves demo code-generation and location-field semantics, raw export/delete browser clicks, and all whole-app parity outside that verdict. The findings are in [`attempt-4 review`](../../../plans/reports/verify-2026-12-31-crm-return-to-raw-attempt-4.md).
- This candidate has not been committed, pushed to `main`, deployed, or live-tested.
- Whole-app CRM, admissions, class, training, finance/debt/report, branding/print, teacher/parent, permission, responsive, and motion acceptance remains open.

## 2026-12-31 current-turn rerun

- **FACT (FOCUSED):** Re-ran `python3 -m unittest tests.test_crm_return_to_raw tests.test_crm_customer_subroutes -v` in the candidate checkout — **18/18 PASS**.
- **FACT (FULL SUITE):** Re-ran `PYTHONDONTWRITEBYTECODE=1 python3 test_all.py` in the candidate checkout — **518/518 PASS**: 110 root, 380 under `tests/`, and 28 under `modules/tests/`.
- **FACT (BROWSER):** Re-ran `CENTER_EDU_VISUAL_CAPTURE_DIR=/private/tmp/easyup-crm-raw-current-20261231 node tests/browser/crm-return-to-raw.mjs` — **PASS** for selected-branch create/reload/edit, cancel and return flows, loading/duplicate-submit guard, assigned Sale access, mobile form and zero browser errors. Ten captures from this exact rerun are in [`screenshots/current-rerun-20261231/`](screenshots/current-rerun-20261231/); desktop create, mobile form and pending-save captures were visually reviewed.
- **FACT (DATABASE BOUNDARY):** Local test DBs were disposable. Direct SSH and public HTTPS checks only read the active release and `/api/health`; no workspace, demo, or production business row was read or written by this rerun.
- **RELEASE STATE AT THIS CHECK:** Candidate source is still a dirty local slice based on `d1a5e3eb635d763a594bad3a1a0c554703ec765d`. It is not yet published or live. The CRM return-to-raw change is not part of the currently deployed `d1a5e3e` release.
