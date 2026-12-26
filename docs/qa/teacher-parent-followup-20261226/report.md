# Teacher and parent local role recheck — 2026-12-26

## Boundary

All browser/API writes below used synthetic rows in per-test temporary SQLite databases. The test processes removed their temporary databases. No workspace, reference-demo or production business data was opened for write. These are local web-flow checks, not mobile-app or exact demo parity.

## Results

- `tests/browser/parent-portal.mjs` — **PASS**. Created and edited a synthetic parent account linked to a synthetic student; checked linked-child scope, overview, upcoming schedule, attendance, evaluation, test, homework, submission and class notice; reloaded, logged out, and checked a 390 px layout.
- `tests/browser/attendance-session-teacher-workflow.mjs` — **PASS**. Confirmed teacher route access limits; assigned-session attendance/homework and departure save/reload; denial for an unassigned date; and 390 px layout.
- `python3 -m unittest tests.test_parent_portal tests.test_teacher_admin_actions tests.test_timetable_teacher_edit_browser -v` — **PASS, 11/11**.
- Representative parent mobile and teacher attendance screenshots were visually reviewed. The temporary role tenants show default Center Online branding; they are not EasyUp-logo proof.

Screenshots: [parent portal](screenshots/parent/05-parent-overview-mobile.png), [parent schedule](screenshots/parent/02-parent-schedule-desktop.png), [teacher permission route](screenshots/teacher/00-teacher-navigation-permissions.png), [teacher attendance after reload](screenshots/teacher/09-mobile-attendance-reloaded.png).

## Limits

- **UNKNOWN:** exact teacher/parent menus and workflows on `demo.center.edu.vn`; the supplied demo role sign-ins had earlier returned a generic error. They were not retried here.
- Mobile-app access, messaging, absence/leave and support-request parity remain unverified.
- No production deployment or authenticated live role session was tested in this continuation.
