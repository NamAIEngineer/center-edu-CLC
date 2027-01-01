# Teacher assigned-session and homework recheck — 2027-01-01

**Scope:** Current-source local teacher workflows against disposable SQLite with synthetic teachers, classes, sessions, students and assignments. The parent portal was separately rechecked in `parent-portal-recheck-20270101`; no demo or production records were used here.

## Evidence

- **FACT (API):** `python3 -m unittest tests.test_parent_portal tests.test_teacher_admin_actions tests.test_timetable_teacher_edit_browser -v` passed **13/13**. It covered parent-linked access/absence and session behavior, teacher account create/lock/reassignment/password boundaries, and teacher assignment editing.
- **FACT (ATTENDANCE BROWSER):** `tests/browser/attendance-session-teacher-workflow.mjs` passed. An assigned teacher opened an authorized class/session, saved and reloaded attendance, homework and departure state. Access to an unassigned date/class was denied with localized recovery feedback. The 390 px roster displayed labeled fields and saved values after reload.
- **FACT (HOMEWORK BROWSER):** `tests/browser/homework-session-workflow.mjs` passed class → lesson → roster → score/comment, student submission/update/upload/download, and assignment create/reload. At 390 px the page body had 0 px overflow; the wide homework table was an accessible horizontal scroll region with a visible hint and keyboard-reachable controls.
- **FACT (ROLE NAVIGATION):** The teacher view showed its scoped navigation; the regression denied CRM and unassigned training access. This is local role evidence only.
- **FACT (VISUAL):** Reviewed the [teacher navigation](screenshots/00-teacher-navigation-permissions.png), [unassigned-date denial](screenshots/06-unassigned-date-denied.png), [mobile attendance after reload](screenshots/09-mobile-attendance-reloaded.png), [homework roster](screenshots/homework-session-roster-with-plan.png), [student submission](screenshots/homework-student-submitted.png), and [mobile homework layout](screenshots/homework-session-mobile.png).
- **FACT (DATA BOUNDARY):** The browser workflows created and cleaned disposable SQLite fixtures. No workspace, demo or production data was changed.

## Limits

- **UNKNOWN (DEMO):** Exact authenticated teacher and parent app navigation/features in the supplied demo remain unverified; earlier supplied role credentials returned a generic sign-in error and were not retried in this run.
- Teacher messaging, leave/replacement, complete evaluation/test grading and lesson-content parity remain open. Production role enforcement and all other menu/role/motion acceptance also remain open.
