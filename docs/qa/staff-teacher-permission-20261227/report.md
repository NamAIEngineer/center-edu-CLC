# Staff teacher permission QA — 2026-12-27

## Scope

Added the `Giáo viên` group to the staff permission editor. Staff accounts retain the persisted `STAFF` role; only teacher-supported API surfaces use the existing teacher service checks. Class, session, roster and attendance access is limited to assigned teacher work and branch scope. Existing grants stay independent: `Nhân viên sale` keeps its explicit tenant-wide student-read grant, and `Quản lý tài chính` does not expand the teacher's class assignments.

Removing the teacher group immediately removes the staff account's teacher scope, assigned-roster access and attendance writes. A staff manager may edit only groups currently granted to that manager.

## Local evidence

- `python3 test_all.py` — **PASS**, 110 tests in the root suite, 349 in `tests/`, and 28 in `modules/tests/` (487 total).
- Focused Python run for permission groups, branch reads and course lecture-plan scope — **PASS**, 33/33.
- `tests/browser/attendance-session-teacher-workflow.mjs` — **PASS**. Verified teacher-only navigation, assigned-class and student scope, save/reload of attendance, homework and departure flows, denied unassigned work, and a 390 px teacher layout. The staff-teacher flow saved and reloaded attendance with its note intact.
- `tests/browser/customer-feedback-login-permissions.mjs` — **PASS**. Verified all nine permission choices, admin create/edit/reload including `Giáo viên`, mobile one-column choices, manager-limited group choices, and immediate permission refresh/revocation in an open session.
- Python and JavaScript syntax checks plus `git diff --check` — **PASS**.
- Browser/API tests used disposable temporary SQLite databases. They removed those databases after each run. No workspace, reference-demo or production business data was changed.

## Screenshots

- [Admin create with teacher group](screenshots/01-admin-create-teacher-group-desktop.png)
- [Mobile permission form](screenshots/02-admin-create-teacher-group-mobile.png)
- [Admin edit permission groups](screenshots/03-admin-edit-permission-groups.png)
- [Saved permissions after reload](screenshots/04-permissions-after-edit-reload.png)
- [Assigned teacher roster](screenshots/05-assigned-teacher-roster.png)
- [Attendance after reload](screenshots/06-attendance-after-reload.png)
- [Teacher mobile attendance after reload](screenshots/07-teacher-mobile-attendance-after-reload.png)

These screenshots are from a local synthetic test tenant. Its logo fixture is not proof of the EasyUp production logo or print branding.

## Release boundary

This is local QA evidence only. The change has not yet been pushed or deployed in this report. It does not establish exact teacher/parent parity with `demo.center.edu.vn`; those reference role workflows remain unverified in this slice.
