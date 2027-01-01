# Teacher and parent current-source recheck — 2027-01-01

## What could not be verified

- **UNKNOWN (DEMO TEACHER):** The active demo teacher record `mrandy` is visible in the Admin teacher list, but its supplied password had already failed in the previous documented attempt. I did not retry it or change that account. The teacher list exposes edit, lock, password change and center assignment, but no delete action; I did not create a new teacher that could not be cleaned up through the supported UI.
- **UNKNOWN (CUSTOMER VIDEO):** The customer supplied a Google Drive MP4. The public viewer loaded, but pressing play returned “Đã xảy ra lỗi không mong muốn.” The file is 3.5 GB; the download path opened Google’s unscannable-file warning, and an anonymous HEAD request returned HTML rather than video. I did not download the 3.5 GB file. No teacher or parent feature claims below are based on that video.
- These limits leave exact authenticated demo teacher/parent navigation and feature parity open.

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
