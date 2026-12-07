# Center EDU release candidate QA

Date: 2026-12-08
Candidate: `integration/customer-facing-promo-20261207`, merging the audited customer fixes with current `origin/main`
Data boundary: all browser/API writes used fresh SQLite files under temporary directories. No workspace, demo, or production database was modified. The live demo was used only for read-only screen comparison.

## Fixes verified on the merged candidate

- Dynamic training/course routes now resolve through the route-pattern renderer. The course lesson-plan view is reached and its action can be used.
- Editing a finance contract sends its current version and `updated_at`, satisfying the API compare-and-swap check. Before the fix the modal remained open after save; the E2E now edits and reloads the contract successfully.
- Assessment filters remain owned by their screens. The shared reference normalizer no longer replaces the test/homework class and status options. The E2E reproduced the missing `OPEN` option before the fix and passed after it.
- App registrations linked to a fee invoice reject an explicit fee change. The rendered read-only amount/date fields remain disabled; the browser test now targets the visible disabled controls rather than their hidden form-value inputs.
- Logging out an already revoked/expired session is idempotent; valid sessions still require CSRF validation.
- Test harnesses now provide the data a valid contract needs (an active course/catalog line) before trying to save a lead contract.

## Browser workflow results

- CRM post-save actions: create a lead, care history, trial, test booking, score, wait-list entry, contract and invoice; verify Sale care actions and financial-action restrictions; reload data and delete the lead without deleting independent contract history. Passed.
- Class workflow: compare the live demo's three-step layout read-only; locally create a class with two weekly days, enroll a student, edit the recurring schedule, and verify roster and session changes after reload. Passed.
- Assessments: first-run guidance, test create/filter/result save and reload, homework create/filter/reload and load-error retry. Passed after the normalizer fix.
- Attendance: arrival/departure, teacher-only assigned-date session marking, homework filter/reload, and departure persistence. Passed.
- Finance: contract course catalog, multiple line items, promotions, payment schedule, invoice creation, contract edit/reload; separate invoice create/edit, due date, payment totals and print. Passed.
- App management: registration, activation, linked app-fee invoice, partial/full payment sync, app lock/unlock, delete unlinked registration, Sale permission and retry after load failure. Passed; mobile document overflow was 0 px.
- Public registration: form creation, public link submission, submission count and CRM lead persistence. Passed.
- All navigation routes: **137/137** loads, **108** empty screens with a working first action, **0** browser page errors.
- CSS responsive regression: **24 routes × 4 viewports**, **556 checks**, **0 failures**.

The broader Python suites had already passed on this candidate: **409/409** (110 root, 271 `tests/`, 28 `modules/tests/`). Role/unit coverage includes admin/staff/sale/teacher/student and branch-scoped permissions. Browser scenarios above exercised Admin, Sale and Teacher flows; they are not a browser CRUD run for every role on every route.

## Screenshot evidence

Latest screenshots are in [`screenshots/`](screenshots/):

- [CRM lead contract form](screenshots/crm-postsave-contract-form.png)
- [Class roster after save](screenshots/class-roster-after-save.png)
- [Test filters after fix](screenshots/assessment-filter-options.png)
- [Saved test result](screenshots/assessment-result-saved.png)
- [Homework after filter/reload](screenshots/homework-filtered-after-save.png)
- [Linked app-fee registration edit](screenshots/app-fee-linked-edit.png)
- [Contract after edit and reload](screenshots/contract-edit-persisted-after-reload.png)

Prior before/after and live-demo references remain under `docs/qa/assessment-filter-parity-20261207/`, `docs/qa/class-flow-customer-feedback-20261208/`, `docs/qa/app-management-invoice-20261207/`, and the finance/CRM QA reports linked by those artifacts.

## Gate and limits

- JavaScript/Python syntax checks, focused UI contracts and `git diff --check` passed.
- `https://easyupenglish.edu.vn/api/health` was reachable and DNS resolved to the intended VPS during read-only preflight. This does not prove the candidate is deployed.
- Current demo comparisons cover selected high-impact routes and workflows; the 137-route scan verifies navigation and empty-state entry points, not every CRUD action or role on every route. Remaining differences and unobserved demo row actions stay identified in their route-specific reports.
- No release push or production write is represented by this report. The final merged commit and live asset hash must be recorded only after main is updated and the deploy is verified.
