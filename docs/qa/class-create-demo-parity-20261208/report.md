# Class creation parity QA — 2026-12-08

## Scope

This release slice addresses the customer-reported class setup friction: calendar input/display, a class that meets twice each week, assigning learners, editing the class schedule, and reliable save behavior. It is not a claim that the entire product matches the demo.

## Demo comparison

- Opened the live demo at `https://demo.center.edu.vn/training/class/create` at 1440×1000 and captured its first step and date picker. Demo records were not created or changed.
- The first step uses Vietnamese `dd/mm/yyyy` date display with a calendar control, a three-step class/schedule/student flow, horizontal labels beside fields, and a “Lưu & đi tiếp” action. The local form now presents those same patterns, including a native date picker with a stable Vietnamese display format.
- The local workflow supports two weekly schedule rows, saving selected learners into the class, viewing the resulting class/roster, and editing the class’s future weekly schedule. The local end-to-end flow was exercised against a disposable test database.
- Demo steps 2 and 3 were not independently inspected in this pass: the progress control did not navigate, and entering those steps through “Lưu & đi tiếp” could write a record to the demo. The demo remained read-only. Therefore full step-by-step parity with the demo is **not verified**.

## Changes in this slice

- Reworked the class wizard progress indicators with accessible visual icons and completed-step state.
- Matched the demo’s compact heading and side-by-side form labels on desktop; labels stack above fields on mobile.
- Kept native date inputs and ISO form submission while displaying the value consistently as `dd/mm/yyyy` across browser locales.
- Extended browser assertions for desktop/mobile layout and date display.

## Verification

- `python3 -m unittest discover -s tests -p 'test_class_weekly_schedule_feedback.py'` — **8 passed**.
- `node tests/browser/customer-feedback-class-flow.mjs` with the QA capture directory set — **passed**. Covered class create, reference-load error and recovery, required/duplicate-code validation, two weekly schedule slots with distinct rooms, learner enrollment, class list and roster, editing future weekly schedule, syllabus, session reschedule/cancel/replace history, responsive views, and a clean browser console.
- Test writes used a disposable SQLite database created and removed by the browser test. The workspace and production databases were not touched.
- Visual evidence is stored in `screenshots/`, including the live demo first step/date picker, local create form, schedule step, learner step, saved class/list/roster, schedule edit, validation/recovery, and mobile layouts.

## Release boundary

This is a bounded class-create UI and QA slice. It does not resolve the other open product gaps (contracts/invoices, broader role matrix, CRM workflows, reports, and full screen-by-screen demo comparison). Do not report overall product parity or complete app acceptance based on this release.

## Production deployment

- Commit `ac5d4bc9fe19ded228b82caf8266114a783f09ae` was pushed to `main` and deployed to `/srv/center-edu/releases/ac5d4bc9fe19ded228b82caf8266114a783f09ae`.
- The active symlink points to that release; `center-edu.service` is active and `/api/health` returns 200.
- `/app.css` and `/modules/training_routes.js` return 200 in production; both downloaded asset hashes match the deployed release files.
- A separate read-only headless browser smoke loaded the production sign-in page (HTTP 200), found the password field and `/app.css`, and recorded zero page errors. Screenshot: `screenshots/production-login-20261208.png`. No login attempt or production CRUD was made during this smoke.
- A SQLite backup was created outside the release tree using the SQLite backup API before the restart and passed `PRAGMA integrity_check`. No schema or database content changes were included in this release.
