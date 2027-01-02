# Student, class and weekly schedule recheck — 2027-01-01

**Scope:** Current-source local browser workflows using synthetic staff, course, room, teacher, student and class fixtures on disposable SQLite. No customer, demo or production business data was changed.

## Evidence

- **FACT (LOCAL API):** `python3 -m unittest tests.test_class_weekly_slots tests.test_class_weekly_schedule_feedback tests.test_enrollment tests.test_r19c_class_management -v` passed **34/34**. Coverage includes atomic schedule writes, persistence after restart, multiple weekly slots, branch/teacher authorization, enrollment boundaries, and schedule edit/reschedule/cancel behavior.
- **FACT (LOCAL BROWSER):** `CENTER_EDU_VISUAL_CAPTURE_DIR=/private/tmp/easyup-class-flow-recheck-20270101 node tests/browser/customer-feedback-class-flow.mjs` passed. It covered student create/edit/import with retry, class wizard creation, two weekly slots on different weekdays with separate rooms/teachers, roster enrollment, reload and list projection, enrollment retry, class edit and future schedule update.
- **FACT (WIZARD):** The wizard moved from class details to schedule, saved the weekly schedule, then opened the student roster step. Finishing it opened the ordinary class roster. The student remained visible after reload and class-list schedule showed both weekdays.
- **FACT (SCHEDULE UI):** When configured session slots were unavailable, the wizard surfaced a localized load error and retry. After retry it exposed two editable weekday dropdowns, time controls and room-name fields. The test verified generated sessions retained each weekday/time/room/teacher without inventing configured room or session-slot IDs.
- **FACT (CLASS EDIT):** The class edit form reloaded two weekly schedule entries and persisted changed future session settings; the regression also checked teacher assignments, rooms, and schedule history.
- **FACT (MOBILE):** At 390 px, the class create form, manual two-session schedule, roster, and edited class form were checked for page-width containment. The roster uses an explicit horizontal-scroll hint for the table.
- **FACT (RECOVERY):** Simulated student-save/import/enrollment failures exposed retryable actions. Repeated submits were gated while loading; the browser saw only the expected transient retry responses. Schedule reference loading recovered through its visible retry action.
- **FACT (VISUAL):** Reviewed the [wizard entry](screenshots/class-create-opened-from-list.png), [two-session schedule](screenshots/class-schedule.png), [roster after schedule save](screenshots/class-students-step-after-schedule-save.png), [enrolled learner](screenshots/class-roster-after-enroll.png), [mobile class edit](screenshots/class-edit-mobile.png), and [rescheduled class detail](screenshots/class-detail-after-reschedule.png).
- **FACT (DATA BOUNDARY):** Browser test fixtures were held in a temporary SQLite database and cleaned up by the test harness.

## Current-source browser rerun — 2027-01-02

- **SOURCE:** Re-ran from `/private/tmp/center-edu-goal-audit-20270102` at `HEAD = e0647e7f835a31110819324b418d7c9ceca23e86`. The change from the prior runtime baseline `a9a7622975fcc31c4d931288e53a2c94568afffe` contains tests and QA documentation only; no class/runtime file changed.
- **FACT (LOCAL BROWSER):** `CENTER_EDU_VISUAL_CAPTURE_DIR=/private/tmp/easyup-class-flow-recheck-20270102-final node tests/browser/customer-feedback-class-flow.mjs` passed: student CRUD with pending/retry states, class creation, two-session weekly schedule, roster enrollment, schedule and roster workflows. The only observed 503s were deliberate retry simulations.
- **FACT (VISUAL REVIEW):** Captures are in `/private/tmp/easyup-class-flow-recheck-20270102-final/`. Reviewed `class-schedule.png` (two weekday sessions with room and teacher assignments), `class-students-step-after-schedule-save.png` (the saved schedule leads to the student step and enrollment action), `class-edit-mobile.png` (both weekly sessions remain editable at 390 px), `class-roster-mobile-after-enroll.png` (enrolled learner and explicit horizontal-scroll hint), and the schedule failure/recovery captures. The failure path shows a localized alert while retaining a retry action; the subsequent flow reached the roster.
- **LIMIT:** This is an isolated local test at the published test/docs-only commit. It does not close demo parity, role coverage, or live CRUD persistence gaps; whole-app acceptance remains **IN_PROGRESS**.

## Limits

- This is current-source local evidence. Exact demo field, roster and role parity remains open; this run did not write to demo or production.
- Live persistence, every role’s class permissions, teacher and parent views, full class lifecycle, and the remaining whole-app menu/finance/report/responsive/motion scopes remain in the active goal.
