# Teacher and parent current-source recheck — 2027-01-01, continued 2027-01-02

## What could not be verified

- **UNKNOWN (DEMO TEACHER):** The active demo teacher record `mrandy` is visible in the Admin teacher list, but its supplied password had already failed in the previous documented attempt. I did not retry it or change that account. The teacher list exposes edit, lock, password change and center assignment, but no delete action; I did not create a new teacher that could not be cleaned up through the supported UI.
- **FACT (CUSTOMER VIDEO, 2027-01-02):** A 4,263-second visual sample of the supplied recording was inspected after an earlier viewer failure. The inspected derivative was downsampled to one source frame per 10 seconds and then reviewed in consecutive windows at roughly one frame per 25 seconds, without audio. This is sampled visual evidence, not a replay of every interaction and not audio evidence.
- **FACT (SAMPLED ADMIN SCREENS):** Frames show the CenterOnline admin web UI, including prospect upload/create, care history and appointment forms, trial registration, contract and invoice forms, invoice/debt lists, promotion settings, inventory import/export and expenses, course/curriculum/materials/skills/tests, class lists, weekly schedules and timetable, class learner roster/transfer, attendance, daily evaluation, tests, homework, notices/posts, holidays, and classrooms. These are observed screen states. Except for visible status/toast changes, the video samples do not independently prove that every write persisted.
- **UNKNOWN (TEACHER/PARENT VIDEO):** The browser tab labelled “CO Teacher” is visible in sampled frames but is never shown selected. No teacher or parent role screen, login, role-specific action, or permission boundary was observed in the sampled frames. The video therefore does not resolve teacher/parent parity.
- These limits leave exact authenticated demo teacher/parent navigation and feature parity open. The previously supplied teacher login was not retried in this pass.

## Current-source synthetic evidence

- **FACT (API/RBAC):** `python3 -m unittest tests.test_parent_portal tests.test_teacher_admin_actions tests.test_timetable_teacher_edit_browser -v` passed **13/13**. This covered linked-parent scope, parent session revocation, teacher admin actions, password reset invalidation, assigned teacher edits, and current timetable assignment behavior.
- **FACT (TEACHER ATTENDANCE):** `CENTER_EDU_VISUAL_CAPTURE_DIR=/private/tmp/easyup-goal-teacher-attendance-20270101 node tests/browser/attendance-session-teacher-workflow.mjs` passed. An assigned teacher saved attendance, homework and departure state; reload retained the data; an unassigned teacher/class/date was denied with Vietnamese recovery feedback. The mobile roster was checked at 390 px.
- **FACT (TEACHER HOMEWORK):** `CENTER_EDU_VISUAL_CAPTURE_DIR=/private/tmp/easyup-goal-teacher-homework-20270101 node tests/browser/homework-session-workflow.mjs` passed. It covered class → lesson → roster → score/comment and student submission/update/upload/download. At 390 px the body had 0 px overflow; the 780 px homework table remained an explicitly labeled, focusable horizontal region with a visible hint.
- **FACT (PARENT PORTAL):** `CENTER_EDU_VISUAL_CAPTURE_DIR=/private/tmp/easyup-goal-parent-portal-20270101 node tests/browser/parent-portal.mjs` passed. The synthetic parent switched between linked children, reloaded schedule/progress/updates, submitted an absence request, saw its pending status, and logged out. Staff saw the request source as `Phụ huynh`; the 390 px parent view had no horizontal overflow.
- Each browser test used its own disposable SQLite database and removed it in `finally`. No workspace, demo or production business record was changed in these runs.

## Reviewed screenshots

- [Teacher attendance after reload, mobile](screenshots/role-flows-20270101/teacher-attendance-mobile-after-reload.png)
- [Teacher homework, mobile](screenshots/role-flows-20270101/teacher-homework-mobile.png)
- [Parent absence request, mobile](screenshots/role-flows-20270101/parent-absence-mobile.png)

## Status

Local teacher and parent role workflows pass on synthetic data. They do not establish exact demo parity, teacher/parent credential access, fees/messages/support parity, or production teacher/parent authorization. `TCH-001`, `PRT-001`, `CUST-003`, and whole-app acceptance remain **IN_PROGRESS**. This slice changed no runtime code, so it did not require deployment.
