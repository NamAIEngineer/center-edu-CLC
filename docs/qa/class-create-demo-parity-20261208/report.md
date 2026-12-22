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

## Follow-up demo workflow comparison — 2026-12-09

The earlier note that demo steps 2 and 3 were unverified is superseded by this follow-up. I used one disposable QA class on the demo to inspect the full path: save class information, add each weekly session with its room and teacher, generate the timetable, open **Ghi danh học viên**, and return to the class roster. The QA class was deleted afterward; the demo class count returned to 28. No existing demo learner or class was edited or enrolled.

The local wizard previously made both **Lưu & đi tiếp** actions change screens without persisting anything, then returned to the class list after its final save. That did not match what the buttons promised or where the demo took users. The local flow now:

1. Saves the class information before opening schedule setup.
2. Saves the two distinct weekly slots and generated timetable before opening the learner step.
3. Opens the class roster; **Ghi danh** adds a learner and refreshes the roster immediately.

If schedule saving fails, the class remains saved and the user can retry. Initial timetable generation can preserve a backdated class start date when the class has no timetable yet; once schedule history exists, edits remain future-only and attendance protections continue to apply.

### Verification

- `node tests/browser/customer-feedback-class-flow.mjs` with a disposable SQLite database and screenshots — **passed**. The browser created a class, exercised duplicate-code recovery, verified the class existed before scheduling, injected a schedule-save failure and retried, generated two weekly days, opened the empty roster, enrolled a learner, confirmed the roster after reload, and continued through schedule editing and session history. Browser console and page errors were empty.
- `python3 -m unittest tests.test_class_weekly_slots tests.test_class_weekly_schedule_feedback tests.test_training_supervision` — **32 passed**. This includes a regression for a past start date on an initial schedule and rejection of later backdated edits.
- `node --check` for the changed JavaScript and browser script, plus `python3 -m py_compile app.py` — **passed**.
- New operation-by-operation screenshots are under [`screenshots/2026-12-09/`](screenshots/2026-12-09/), including [saved class information](screenshots/2026-12-09/class-info.png), [two weekly slots](screenshots/2026-12-09/class-schedule.png), [schedule retry state](screenshots/2026-12-09/class-schedule-save-error.png), [learner step](screenshots/2026-12-09/class-students-step.png), [empty roster](screenshots/2026-12-09/class-roster-empty.png), and [roster after enrollment](screenshots/2026-12-09/class-roster-after-enroll.png).
- All local browser/API writes used the browser test's temporary SQLite file, removed at exit. Workspace and production databases were not used or changed.

### Release status at the time of this note

The class wizard changes (`3c8ce8e`) and course lesson-editor inline-image improvement (`a6f936a`) were on `origin/main`. The combined class-flow browser test, 32 timetable/training tests, and nine lesson-plan/registration tests passed on disposable SQLite databases. Production status later advanced; see the dated follow-up below and `../production-deploy-20261209/report.md` for the current release record.

## 2026-12-09 visual parity follow-up

Compared the retained live-demo Step 1 screenshot (`screenshots/demo-reference/class-create-step1-20261208.png`) with a fresh 1440×1000 local browser capture (`screenshots/2026-12-09/class-info-viewport.png`). The local form had drifted in its two-column field order: total hours did not sit beside session count, and notes spanned both columns. Reordered only the rendered fields, preserving their API names and values, so session count/hours, Vietnamese/foreign teacher session counts, and student capacity/notes now pair like the demo. The note field remains responsive and collapses to one column on mobile.

The browser test now asserts those desktop row pairings and that notes remain in the right column. `tests/browser/customer-feedback-class-flow.mjs` passed after the change, covering create, two weekly slots, enrollment, schedule edit, syllabus, session history, mobile layout and clean browser errors. `tests.test_class_weekly_slots`, `tests.test_class_weekly_schedule_feedback`, and `tests.test_training_supervision` passed (**32 tests**); JavaScript syntax checks and `git diff --check` passed. All CRUD used the test's disposable SQLite database, which the test removed. No demo or production data was changed for this follow-up.

## 2026-12-09 direct student-roster transition

The demo's third create-class step is already the learner roster: it shows search, the class student table, and **Ghi danh học viên**. The local wizard previously showed an explanatory panel and required one extra click to reach its roster route. The local flow now opens the class roster immediately after the schedule save succeeds, reusing the existing roster screen and enrollment actions.

Evidence: [demo learner step](screenshots/demo-reference/class-students-step-20261209.png) and [local learner step after the fix](screenshots/2026-12-09/class-students-step.png). In this demo pass, a synthetic class was created to inspect steps 1–3, then deleted through the UI; filtering afterward returned no matching class and the demo class count returned to 28. No learner was enrolled and no existing demo record was edited.

`tests/browser/customer-feedback-class-flow.mjs` passed with a fresh disposable SQLite database and screenshots. It verifies schedule-save retry, direct navigation to the roster, enrollment, reload persistence, recurring-schedule edits and session history, with no page or console errors. `node --check` for the route module and browser test and `git diff --check` passed. The test script removed its temporary database. The workspace and production databases were not used.

Release verification for this follow-up is recorded after deployment below.

## 2026-12-09 production deployment verification

Commit `c2870854bb10d22941ff9da952166d8fb900bb4e` was pushed to `main` and deployed to `/srv/center-edu/releases/c2870854bb10d22941ff9da952166d8fb900bb4e`. The `current` symlink points to that release and `center-edu.service` is active. The app recovered from a brief connection refusal during restart; the final loopback and public health checks both returned `ok`.

The public root returned HTTP 200. The public `/modules/training_routes.js` SHA-256 matched the committed asset (`89aa30f516e9f13ea742bf1c1966c77259cfdabc009724824c4b67991d89c5c1`). The active SQLite database remained outside `/srv/center-edu`; a permission-restricted pre-deploy SQLite backup was created. Both live and backup databases passed `PRAGMA integrity_check`, and a logical comparison of schema and every table's rows matched exactly after deployment. No production records were changed by this release.

This closes deployment verification for the class roster transition. It does not establish whole-application demo parity; remaining screens and roles still require their own comparison and acceptance evidence.

## 2026-12-10 operation replay

Re-ran `tests/browser/customer-feedback-class-flow.mjs` against a new disposable production-bootstrap SQLite database. The browser began at the class list and followed the visible create action through class details, two weekly sessions, student selection/roster, enrollment, class edit, syllabus, and session reschedule/cancel/replace. The end-to-end run passed with no page or console errors; its temporary database was removed after the run.

The browser also exercised recovery paths: required reference data was temporarily unavailable and then reloaded, a duplicate-code response produced a localized correction message, a duplicate weekday was corrected and stale validation cleared, and a simulated schedule-save failure kept the class available for retry. At 390px the create form, schedule, and edit screen fit without horizontal overflow. Desktop screenshots confirm the date picker and two-slot layout match the retained demo reference; demo Step 2/3 operation and cleanup are recorded in the 2026-12-09 comparison above. This replay did not change demo data.

Fresh operation screenshots are under [`screenshots/2026-12-10/`](screenshots/2026-12-10/), including the class-list entry point, create form, schedule retry state, direct learner roster, persisted enrollment, schedule editor, and mobile views. This replay made no runtime-code change; the class workflow already runs in production, so it required no redeploy. The production database and workspace database were not used.

## Current main recheck — 2026-12-22

- `node tests/browser/customer-feedback-class-flow.mjs` — **PASS** against a fresh disposable SQLite database. It covered class creation, duplicate-code validation, schedule-save failure and retry, two weekly slots in different rooms, direct transition to the class roster, learner enrollment, reload persistence, future schedule editing, syllabus, and reschedule/cancel/replace history. The browser reported no page or console errors.
- The 390 px mobile create screen was captured and verified without document-level horizontal overflow. Twenty-three screenshots were generated; selected current evidence is saved here: [class details](recheck-2026-12-22/class-info-viewport.png), [two-day weekly schedule](recheck-2026-12-22/class-schedule.png), [learner step](recheck-2026-12-22/class-students-step.png), [roster after enrollment](recheck-2026-12-22/class-roster-after-enroll.png), [schedule retry state](recheck-2026-12-22/class-schedule-save-error.png), and [mobile create step](recheck-2026-12-22/class-mobile-create-step.png).
- The test removed its disposable SQLite database in `finally`; the workspace, demo, and production databases were not opened.
- Local class flow remains verified. The separate production comparison in the EasyUp report shows `/modules/training_routes.js` differs from current `main`, so the current-main class flow has not been verified on production.
