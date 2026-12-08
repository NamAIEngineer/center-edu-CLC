# Center EDU release candidate QA

Date: 2026-12-08
Candidate: `integration/customer-facing-promo-20261207`, merging the audited customer fixes with current `origin/main`
Data boundary: all browser/API CRUD checks used fresh SQLite files under temporary directories. The live demo was used only for read-only screen comparison. The existing production database was kept in place and not cleared or reseeded. Before deployment, an online SQLite backup was created and passed `PRAGMA integrity_check`; the app was then restarted against the existing database, so its additive startup schema migrations could run. A canary copy of that backup was used for health/asset checks and removed afterward.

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

The full Python suite was rerun on 2026-12-08: **415/415 passed** (110 root, 277 `tests/`, 28 `modules/tests/`). Role/unit coverage includes admin/staff/sale/teacher/student and branch-scoped permissions. Browser scenarios above exercised Admin, Sale and Teacher flows; they are not a browser CRUD run for every role on every route.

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
- Current demo comparisons cover selected high-impact routes and workflows; the 137-route scan verifies navigation and empty-state entry points, not every CRUD action or role on every route. Remaining differences and unobserved demo row actions stay identified in their route-specific reports.

## Production deployment

- Latest production code release (2026-12-08): `f8413ad26c42cbff8f11467500fe878bb8ef6e50`, pushed to `main`; `/srv/center-edu/current` resolves to `/srv/center-edu/releases/f8413ad26c42cbff8f11467500fe878bb8ef6e50`.
- Immediately before switching, the online SQLite backup `/var/lib/center-edu/backups/center-edu.sqlite3.before-f8413ad-redeploy-20261208T132216Z.bak` was created with mode `0600` and passed `PRAGMA integrity_check`. It captured the then-current production database (80 tables, 137 rows), including the already-created `AUDIT-1208` acceptance records. No earlier database snapshot was restored.
- `center-edu.service` is active. Loopback and public HTTPS `/api/health` returned `ok`; the public home page and `/public-registration.html` returned HTTP 200. Production database integrity passed and all 80 table schemas matched the pre-switch snapshot.
- Public hashes matched the release for `/`, `/public-registration.html`, `/html-sanitizer.js`, `/public-registration.js`, and `/modules/training_routes.js`. After the snapshot, one existing `sessions` row changed only in `last_seen_at` while the row count stayed 2; the change was preserved and not treated as a deployment-owned business-data write.
- Rollback target: `/srv/center-edu/releases/67db2f71fd5a3a8849b0b34f2c5a05e7c8aecbc8`. Rollback policy is code-only; keep the current production database and the pre-switch backup.

## Full route table comparison — 2026-12-08

- A read-only browser comparison opened all **137 routes** on the live demo and the latest local release code using a fresh disposable SQLite database. Results: **111 MATCH**, **24 UNDETERMINED** because the demo route had no visible table header, **1 MISMATCH**, and **1 REFERENCE_ERROR**. The reference error is `/callcenter/extension` (demo HTTP 500).
- The initial `/training/timetable` mismatch was data-dependent: the empty local database had no room catalog (2 columns) while the demo shows seven rooms (9 columns). The follow-up with seven room fixtures also produced 9 columns, but local code collapsed same-name rooms by label. Commit `50ffaca` adds stable room IDs. Its browser workflow now creates seven catalog rooms with a duplicate-name pair, asserts 9 headers, keeps the duplicate room columns separate, and verifies each lesson in the correct room-ID column across its saved weeks. The local headers identify duplicate choices by room code; therefore the overall column count now matches the demo while duplicate header text is intentionally more explicit than the demo.
- The recorded `timetable-room-fixture-parity-20261208.csv` is the pre-fix route comparison snapshot; its exact-header `MISMATCH` row is historical and should not be read as current `main` status.
- The route comparison checks visible table headers only. It does not verify form fields, charts, populated values, CRUD, or permissions on each route. The 24 routes without demo table headers remain unresolved for full visual and workflow parity; this release must not be described as complete app-wide parity.
- Evidence: [137-route result](route-parity-20261208.csv) and [timetable room-fixture follow-up](timetable-room-fixture-parity-20261208.csv). All writes used the temporary local SQLite database; the demo session was read-only, and the temporary database and sidecars were removed.

## Incremental fixes pushed to main — 2026-12-09

- `3c8ce8e` fixes the class creation dead end: each “Lưu & đi tiếp” stage persists, two weekly sessions are saved, and the final step opens the class roster for enrollment. It was checked against a disposable local database with a save-error/retry case, screenshots, and 32 focused Python tests.
- `a6f936a` adds bounded inline lesson images to the course rich-text editor, matching the observed image-insert control in the demo. Only PNG/JPG/WEBP data images up to 256 KiB are accepted in lesson content; the shared/public sanitizer still removes images by default. Lesson-plan create/edit/reload/export and registration sanitizer checks passed.
- CRM post-save actions were rerun for Admin and Sale against a separate temporary database; the action menus and care-history save survived reload, with finance actions hidden from Sale.
- Both code commits and screenshot evidence are on `origin/main`. Their local QA passed; production activation and live asset checks are pending private SSH authentication. No workspace, demo, or production database was used by these latest QA runs.

App-wide parity remains open. The route inventory is not CRUD acceptance, and some demo row actions, dashboards, reports, and role/route combinations still lack direct live comparison.

## Production spot-check — 2026-12-09

- Public `/api/health` returned `{"ok":true,"service":"center-edu-rebuild","database":"sqlite"}`.
- A cache-busted GET still served `static/app.css` hash `c17ef99df2d7150b0ae5eb61b9339bf1ea14ab813b56121db29f17cc378c7879` and `/modules/training_routes.js` hash `28e7facb2df057b0bbdd1f0530b7f8f270bb109560cc4d97e26beb112fb8d950`, which match commit `f8413ad`. Current `main` serves local hashes `e1aefcee3b276a6aed88aa9c81073ddaef9a0991ca81463102df50375ccaff67` and `94ed2fc39aa80bbd1002309c14a60283b985e0d943276a0f17206c3ff1d2eb5d`, respectively. `/app.js` hash matches, but that file hash alone does not prove the release is current. The class-form CSS and training route module are therefore not verified as deployed.
- The prior release command reported `live_integrity=ok`, `backup_integrity=ok`, `tables=80`, `rows=76`, then `database_unchanged=no` and stopped at an assertion. The cause of that comparison failure is unverified. No successful release-switch receipt or post-switch asset match was observed; do not report this attempt as a completed deployment.
- No additional database operations were performed during this spot-check. The public app remained healthy. SSH is back at a password prompt, so the next authenticated deployment step still requires the owner to complete the private terminal login; credentials were not copied into commands or logs.
