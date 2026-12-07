# Center EDU — incremental customer-facing QA

Date: 2026-12-07
Candidate base: `origin/main` at `82599c43`
Candidate branch: `fix/customer-promo-empty-state-20261207`

## Changes checked

- `/crm/discount`: replaces schema field names with Vietnamese labels, removes the duplicated developer-oriented empty-state prompt, validates dates and promotion values at the API boundary, and persists create/edit/pause actions. The create form omits the edit-only “Dùng chung” field.
- Route changes now remove the previous screen's presentation classes before rendering, so a special layout cannot hide actions on the next screen.
- `/training/daily-evaluation-v2` now opens the existing evaluation list and create flow instead of showing the attendance renderer. Its title, breadcrumb, filters, and API-failure state are specific to evaluations. A corrected schedule error in class creation also clears when the user fixes the selected weekdays.

## Proof

- Full Python suite: **364/364 passed** (110 root, 226 `tests/`, 28 `modules/tests/`). The latest class-validation change then passed **26/26 focused tests** covering weekly schedule, training backlog, and CRM behavior.
- Browser route scan: **136/136 routes**, **106 empty screens with a working first action**, **0 page errors**. It also confirmed the evaluation error state and retry control when `/api/evaluations` fails.
- CRM promotion browser workflow: **PASS** on an empty local production-bootstrap database. It created a temporary promotion and gift records, validated dates, updated and paused the promotion, reloaded to confirm persistence, and checked desktop/mobile layout and loading feedback.
- Class feedback browser flow: **PASS** on a separate temporary database. It created a class with two different weekdays, added a student, verified the class list and roster after reload, edited the weekly schedule, and rescheduled, cancelled, and replaced class sessions. The stale weekday warning is absent after correction.
- Python compilation, JavaScript syntax checks, and `git diff --check`: **PASS**.

## Demo comparison and data boundary

The live demo promotion create/edit dialogs were inspected read-only. Their customer-facing labels match the updated form; no demo record was submitted or changed. The demo list was populated, so an empty-state comparison was unavailable. The workspace database and demo database were not used by QA. Browser CRUD ran only against disposable SQLite files under `/tmp`; the files and sidecars were removed after testing.

The production server was observed running `82599c4` before release, and its served JavaScript still had the reported old promotion UI. This incremental release will preserve the current production database: it will be backed up before switching the code release. The previously requested clean customer database remains a separate final-release step after the broader acceptance run.

## Current parity measurement

The last recorded demo route inventory (2026-11-28) has 134 routes: 98 column-count matches (**73.1%**), 13 mismatches, 22 undetermined routes, and 1 reference error. This percentage measures table-column counts only; it is not an overall feature, CRUD, role, or visual-parity score. The current 136-route smoke scan proves local route reachability and first-action behavior, not full parity.

## Screenshots

- Promotion create/edit/reload/pause and mobile flow: [CRM screenshots](../crm-discount-hotfix-20261207/screenshots/01-empty-state.png), [create form](../crm-discount-hotfix-20261207/screenshots/02-create-form.png), [invalid date](../crm-discount-hotfix-20261207/screenshots/03-invalid-date.png), [saving](../crm-discount-hotfix-20261207/screenshots/05-saving.png), [saved row](../crm-discount-hotfix-20261207/screenshots/06-created-row.png), [edit after reload](../crm-discount-hotfix-20261207/screenshots/07-edited-after-reload.png), [paused](../crm-discount-hotfix-20261207/screenshots/09-paused-promotion.png), [mobile list](../crm-discount-hotfix-20261207/screenshots/10-promotion-list-mobile.png).
- Evaluation screen, loading failure, and route transitions: [evaluation screen](../route-style-hotfix-20261207/screenshots/daily-evaluation-route.png), [evaluation error](../route-style-hotfix-20261207/screenshots/daily-evaluation-api-error.png), [student screen transition](../route-style-hotfix-20261207/screenshots/transition-center-student-index.png), [teacher screen transition](../route-style-hotfix-20261207/screenshots/transition-center-teacher.png), [staff screen transition](../route-style-hotfix-20261207/screenshots/transition-center-staff.png).
- Class creation and repair flows: [schedule](../class-feedback-flow-20261207/screenshots/class-schedule.png), [mobile schedule](../class-feedback-flow-20261207/screenshots/class-schedule-mobile.png), [student selection](../class-feedback-flow-20261207/screenshots/class-students-step.png), [class list after save](../class-feedback-flow-20261207/screenshots/class-list-after-save.png), [roster after save](../class-feedback-flow-20261207/screenshots/class-roster-after-save.png), [schedule edit](../class-feedback-flow-20261207/screenshots/class-edit.png), [mobile schedule edit](../class-feedback-flow-20261207/screenshots/class-edit-mobile.png).

## CRM post-save actions and Sale permissions

- Reproduced on a disposable local database: a Sale-only user could see **Tạo hợp đồng** in the lead action menu and successfully create a contract. This mixed financial work into CRM follow-up and did not match the chosen permission boundary: Sale handles care, trial, test, and waitlist actions; contracts and invoices need finance access.
- The lead action menu now hides contract and invoice creation from Sale-only users. Admin users and staff with **Quản lý tài chính** keep those actions.
- The server now denies Sale-only `POST` and `DELETE` requests for finance contracts, invoices, and contract import writes. Read requests remain available, as selected. A Sale-plus-finance account can still write both resources.
- Permission unit tests: **7/7 passed**. Finance unit suite: **22/22 passed**. Browser workflow: **PASS**; it created and reloaded a lead, completed care/trial/test/score/waitlist/call actions, verified the Sale menu keeps those actions and omits contract/invoice actions, confirmed direct create/update/delete writes return 403, and confirmed a Sale-plus-finance user still sees finance actions. Both viewport sizes passed, with no page errors.
- Screenshots: [Sale action menu](../crm-postsave-role-20261207/after/sale-actions-menu.png), [finance-authorized menu](../crm-postsave-role-20261207/after/finance-authorized-actions-menu.png), [care action after save](../crm-postsave-role-20261207/after/sale-care-saved.png), [pre-fix lead menu](../crm-postsave-role-20261207/before/post-save-actions-desktop.png). The pre-fix Sale contract creation was observed in the browser workflow; the `after` images show the new role boundary.
- All role/CRUD browser activity used disposable SQLite files under `/tmp`; those databases were removed. The workspace database, demo database, and production database were not used for QA.

## Release status

Code commit `d0be17a` is on `main` and deployed at `/srv/center-edu/releases/d0be17a` on 2026-12-07. The pre-deploy SQLite backup is `/var/lib/center-edu/backups/center-edu.sqlite3.before-d0be17a.20261207T090222Z.bak`; source and backup both passed `PRAGMA quick_check`, and the backup is mode `0600`.

After restart, `center-edu.service` was active and `/api/health` returned `ok`. An authenticated production browser smoke checked `/crm/discount` and `/training/daily-evaluation-v2`, found no page errors, and made no business-record writes. The live promotion popup screenshot is retained locally at `/tmp/center-edu-production-promo-form-d0be17a.png`; it is not committed because production evidence should stay separate from the synthetic local screenshots.

The `d0be17a` release preserved the existing production database; the selected fresh, admin-only customer database setup remains a separate final-release step after broader acceptance. The CRM role-permission fix above has passed local verification and is pending incremental production deployment.

## Additional route audit and assessment screen fix

- A focused 24-route / two-viewport rerun found no HTTP failures, page errors, API errors or horizontal overflow. It confirmed that `/survey/create_survey` renders a form and the e-learning document routes expose their create modal. It also reproduced the test/homework defect: both routes stopped at filters despite existing list/create APIs.
- The fix is detailed in [the assessment route report](../training-assessment-route-fix-20261207/report.md). It delegates those routes to the existing data-backed screen renderer, prevents the generic reference normalizer from corrupting their API filter values, gives first-run users the course/class prerequisite route, and adds an API-failure retry state.
- Baseline/after screenshots and a browser workflow are retained under `docs/qa/training-assessment-route-fix-20261207/`. The workflow used only disposable `/tmp` SQLite and confirmed create/list/reload, filter, test result upsert/read-back, mobile layout, and retry after an injected error.
- This still does not establish complete CRUD or live-demo parity for test/homework; those APIs currently expose list/create and score upsert, with no test/homework update/delete operations.

## Incremental delivery status at 2026-12-07

- `ab9f17c` is already pushed to `origin/main`; its Sale finance-write restriction passed 7 permission tests, 22 finance tests, and a two-viewport browser workflow. It is not yet live.
- Production was last verified serving code release `d0be17a`. The new `main` code hash does not match the served asset. Direct SSH login was refused because no usable key/agent or saved credential was available; deployment therefore remains unverified and was not claimed.
- Assessment screen fix `7207b78` is now pushed to `origin/main`. The focused rerun passed 15 unit/regression tests, a complete browser workflow on a disposable SQLite database, JavaScript syntax checks, and `git diff --check`; screenshots are committed under `docs/qa/training-assessment-route-fix-20261207/`.
- This commit is not yet deployed. The repository has no GitHub Actions deployment workflow; production release requires the documented SSH release procedure. No usable SSH key/agent or authenticated session is available, and no production database was opened or changed.
- Demo parity for tests/homework remains unverified because authenticated demo screens were not available in this turn. The current reference inventory is undetermined for those routes, and update/delete APIs are still absent locally.
- All assessment QA used disposable `/tmp` SQLite files, deleted at test exit. The workspace database, demo database, and production database were not used by these tests.

## Quản lý app, hóa đơn phí và quyền truy cập

- Implemented the app-registration to app-fee-invoice workflow in [the focused QA report](../app-management-invoice-20261207/report.md). Invoice creation is separate from student tuition, paid/debt status is derived from confirmed invoice payments, linked fee details are protected from accidental edits/deletion, and student access follows the explicit app status and term.
- Browser QA passed the create/edit/delete-unlinked, activate/lock, invoice, partial/full payment, reload, Sale permissions, mobile, loading spinner, and failed-load/retry paths on disposable SQLite. The prior schema upgrade passed. All Python suites passed **367/367**; 21 focused API/regression tests, Python/JavaScript syntax checks, and `git diff --check` also passed.
- The 17 screenshots are in `docs/qa/app-management-invoice-20261207/`. No workspace, demo, or production database was used.
- App-management commit `337a894960b401f8f2062782d443b02cb26c4d9d` is on `origin/main`. Production `/api/health` returned `ok`; its served `/app.js` SHA-256 still matches release `d0be17a` (`81b187bb…db6f9ab`) and differs from commit `337a894` (`9938733a…c4e47f`). SSH password authentication was attempted through a hidden prompt, but the VPS returned `Permission denied (publickey,password)`. No release files, symlink, service, or production database were changed; deployment remains incomplete.

### Deployment correction — 2026-12-07

The preceding deployment bullets describe the state before the user established a working root SSH session; they are superseded by the verified deployment below.

- Release `29338db807d4d952ae23fd755ddce72841c873c1` is active at `/srv/center-edu/current`; `center-edu.service` is active. Public `/api/health` returned `ok`.
- The served `/app.js` SHA-256 is `9938733aaa48fb81b846e785e32d2c82177f993f2c31f49183bd795aedc4e47f`, matching `static/app.js` in the release and `origin/main`.
- The same public asset contains the dedicated `crmDiscountModal` promotion form and no longer contains the generic `Nhập dữ liệu để thử` prompt. This verifies delivery of the customer-facing asset fix; an authenticated production screenshot is still unavailable in this audit.
- The fresh demo create-form comparison and no-write screenshot are recorded in [CRM promotion form QA](../crm-discount-form-20261207/report.md).
- Public `/` and `/app.js` return `Cache-Control: no-cache`; the HTML has no service-worker registration. This supports a fresh bundle revalidation on reload, though the customer's downstream browser/proxy state was not observed.
- Read-only production DB checks returned `PRAGMA quick_check=ok`; the app-registration invoice column and unique index exist. An online backup was integrity-checked at `/var/lib/center-edu/backups/center-edu.sqlite3.before-29338db.20261207T115350Z.bak`. The release applied its schema migration; no production records were intentionally changed or deleted.
- The temporary SSH public key was removed from `/root/.ssh/authorized_keys` after deployment.
