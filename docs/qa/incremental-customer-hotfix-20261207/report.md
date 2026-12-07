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
