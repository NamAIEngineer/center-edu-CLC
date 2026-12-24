# Teacher and parent portal recheck — 2026-12-24

**Scope:** Local teacher/parent role behavior on disposable SQLite databases. This is one tested slice of the still-active EasyUp parity audit, not a whole-app completion claim.

## Recheck result

- **FACT:** `python3 -m unittest tests.test_parent_portal tests.test_teacher_admin_actions tests.test_timetable_teacher_edit_browser -v` passed **11/11** tests.
- **FACT:** `tests/browser/attendance-session-teacher-workflow.mjs` passed after its disposable course fixture was updated with the required daily-evaluation default. It verifies assigned-session attendance/homework, saved/reloaded values, departure marking, denied access to an unassigned date and a 390 px mobile layout.
- **FACT:** `tests/browser/daily-evaluation-session-flow.mjs` passed: class/session roster, rubric scoring, publish, class comment, reload persistence, edit lock and mobile layout.
- **FACT:** `tests/browser/homework-session-workflow.mjs` passed after its course fixture was updated with the same required daily-evaluation default. It verifies class → lesson → roster → score/comment, student scope, submit/upload/download, assignment create/reload and mobile table containment.
- **FACT:** `tests/browser/feedback-attendance-materials.mjs` passed menu navigation to daily evaluation/homework/report, material create/edit/reload/delete and attendance save/reload with no browser or console errors.
- **FACT:** `tests/browser/parent-portal.mjs` passed with a populated, linked synthetic student: parent account create/edit/password reset/filters; overview, upcoming schedule, attendance, published evaluation, test, homework, submission and class notice; hidden draft notice; session reload/logout; and a 390 px layout without document overflow.
- **FACT:** JavaScript syntax checks passed for the changed browser scripts. All browser workflows used their own temporary SQLite databases and removed them in cleanup. No workspace, demo or production business database was touched.

## Test-fixture correction

The class API now requires a daily evaluation on the class or its course. Two older teacher browser fixtures omitted the course default and failed before reaching the teacher workflow. The fixtures now provide that default. The parent browser workflow was also strengthened to seed linked learning content on its temporary database so that the browser check verifies displayed content, not only empty screens. These are test-only changes; no runtime behavior changed in this slice.

## Screenshots

- [Parent overview with linked class, schedule and published notice — mobile](screenshots/parent-populated-overview-mobile.png)
- [Parent attendance, evaluation, test, homework and submission — desktop](screenshots/parent-populated-progress-desktop.png)
- [Teacher attendance after save and reload — mobile](screenshots/teacher-attendance-mobile-reloaded.png)

## Limits and remaining work

- **UNKNOWN:** Exact teacher and parent screens and navigation on the reference demo. Earlier isolated attempts with the supplied role accounts returned the generic sign-in error; this run did not retry them or write to the demo. See [`easyup-brand-role-recheck-20261222`](../easyup-brand-role-recheck-20261222/report.md).
- The local parent portal does not implement parent messaging, absence requests, support requests or profile/account screens. Public CenterOnline descriptions suggest related capabilities, but they do not prove those workflows are present in the EasyUp demo web role. Teacher leave/replacement, messaging, test grading and lesson-content editing also need authenticated reference evidence before parity conclusions.
- This local test proves the listed local routes and role boundary only. It does not prove exact demo behavior, live production teacher/parent sign-in, or the rest of the CRM, training, finance, reporting, permission, branding and release scope.
