# Student CRUD and enrollment feedback QA — 2026-12-26

## Scope

This local slice adds pending, duplicate-submit protection, and retry feedback to the student create/edit/CSV import and class enrollment actions that use custom form handlers. The UI keeps the shared button spinner while a request is pending, clears an old request error at the start of a retry, and restores the control after failure. CSV import now has an always-present accessible error region, so an API failure is visible even when the preview has no validation errors.

## Result

- `tests/browser/customer-feedback-class-flow.mjs` passed on an isolated SQLite database created in a temporary directory. The test removes that directory in `finally`.
- Through the UI, the browser created a synthetic student, reloaded the list, edited the student, forced one `503`, retried, and reloaded to verify the changed name persisted.
- The CSV preview and import retry used intercepted test responses. The browser forced one `503`, verified the error text and enabled retry, then held the retry response to capture pending state and ensure another click did not send a third POST. The success response closed the preview and showed the import toast. The mocked CSV response was not written to the SQLite database.
- The class workflow created a synthetic class and roster, forced one enrollment `503`, retried, then verified the persisted enrollment fields after reload. The pending button showed one spinner, `aria-busy="true"`, and the new label. The previous error disappeared during retry. Reduced motion changed the spinner animation to `none` as expected.
- The broader browser journey also verified class detail, course evaluation validation, timetable changes, classroom identity, schedule and roster behavior. It ended with no unexpected page/console errors; the only three console errors were the deliberate `503` retry simulations.
- Focused Python regressions passed **39/39** across enrollment, weekly session slots, schedule feedback, class management and classroom deletion. Student filter contract passed **2/2**, and the R19b enrollment UI contract passed.
- JavaScript syntax checks and `git diff --check` passed.

## Screenshot evidence

Representative screenshots are stored in [`screenshots/`](screenshots/):

- [`student-create-pending.png`](screenshots/student-create-pending.png) — create form with spinner and disabled submit.
- [`student-created-from-ui.png`](screenshots/student-created-from-ui.png) — created synthetic student in the list.
- [`student-save-error-retry-ready.png`](screenshots/student-save-error-retry-ready.png) — inline error and enabled retry.
- [`student-update-pending.png`](screenshots/student-update-pending.png) — edit form during retry, with the old error cleared.
- [`student-updated-from-ui.png`](screenshots/student-updated-from-ui.png) — edited student after reload.
- [`student-import-error-retry-ready.png`](screenshots/student-import-error-retry-ready.png) and [`student-import-pending.png`](screenshots/student-import-pending.png) — import error and retry feedback.
- [`enrollment-save-error-retry-ready.png`](screenshots/enrollment-save-error-retry-ready.png) and [`enrollment-pending.png`](screenshots/enrollment-pending.png) — enrollment retry and spinner states.
- [`class-roster-after-enroll.png`](screenshots/class-roster-after-enroll.png) and [`class-roster-mobile-after-enroll.png`](screenshots/class-roster-mobile-after-enroll.png) — saved roster at desktop and mobile widths.

Screenshots show the local test tenant's default Center Online header. They are local interaction evidence, not EasyUp production branding or a live customer run.

## Commands

```text
env CENTER_EDU_VISUAL_CAPTURE_DIR=docs/qa/student-crud-loading-20261225/screenshots node tests/browser/customer-feedback-class-flow.mjs
python3 -m unittest tests.test_enrollment tests.test_class_weekly_slots tests.test_class_weekly_schedule_feedback tests.test_r19c_class_management tests.test_classroom_delete -v
node tests/test_center_student_filters.mjs
node tests/test_r19b_enrollment_ui_contract.mjs
node --check static/app.js
node --check tests/browser/customer-feedback-class-flow.mjs
git diff --check
```

## Release status

**LOCAL_PASS.** This slice has not been published or deployed. No demo or production data was used or changed. Continue the full EasyUp goal, including the newer customer login-title and multi-permission requirements, brand and invoice output, teacher/parent flows, all-menu/role coverage, responsive behavior and motion. Do not infer live behavior from this local run.
