# Class follow-up actions and mobile navigation — 2026-12-22

## Findings and changes

- The demo class row exposes direct routes for students, curriculum, skills, assignments, timetable and trial actions. The local inline class detail had only one course link, labelled for skills/tests, but it opened the course wizard's curriculum step. The full class detail page also said course follow-up was not implemented.
- Both local class detail views now expose **Chương trình học**, **Giáo án**, **Bộ kỹ năng** and **Bài kiểm tra**. Each control opens the existing persisted course route for that class's `course_id`.
- The mobile screenshot exposed a separate shell issue: the collapsed desktop sidebar covered the left edge of the 390 px content. Mobile now starts with the sidebar offscreen; the menu button opens and closes it and updates its accessible label and `aria-expanded` value.

## Verification

- `tests/browser/class-list-pagination.mjs` passed with a disposable SQLite database containing a synthetic course and 12 synthetic classes. It verifies the observed class table, pagination, search, detail, empty state, reload persistence, each of the four course actions and browser-back restoration.
- At 390 px, the detail view has no document-level horizontal overflow. The mobile test verifies the sidebar starts offscreen, opens on the menu button, closes again and updates `aria-expanded` correctly.
- `tests/test_r19c_class_management.py`: 7 passed, including the updated class follow-up route contract.
- `node --check` passed for the changed browser scripts; `git diff --check` passed.
- `python3 test_all.py`: **447 passed** (110 root tests, 309 tests, 28 module tests).

## Screenshots

- [Class list with course actions](screenshots/class-list-search-detail.png)
- [Class detail with course actions](screenshots/class-detail-screen-course-actions.png)
- [Class detail at 390 px](screenshots/class-detail-screen-course-actions-mobile.png)
- [Class list page 1](screenshots/class-list-page-1.png)
- [Class list page 2](screenshots/class-list-page-2.png)
- [No matching classes](screenshots/class-list-no-match.png)

## Release verification

- Commit `4025e98a9c1462086e29899d6fc1822e7833443d` is published on `origin/main`; `git ls-remote` returned the same SHA.
- Production `/api/brand` still returns the requested EasyUp name, address, hotline, website and PNG logo. No production database write was made.
- The production `/app.js`, `/app.css` and `/modules/training_routes.js` hashes do not match this main commit, so these class and mobile fixes are not live.
- One key-only SSH attempt returned `Permission denied (publickey,password)`. ORCA has no connected non-local/VPS terminal. Production deployment remains blocked until an SSH key or connected VPS shell is available.

## Boundaries

- All class-flow writes were made in the disposable QA database. The workspace database and demo database were not changed.
- Teacher local workflows have separate evidence in [`../teacher-role-browser-20261222/report.md`](../teacher-role-browser-20261222/report.md). The demo's supplied teacher and parent logins returned the generic authentication error, so the role-specific reference screens remain unobserved.
- Parent is still an implementation gap in this repository: there is no `PARENT` login/session role or child-scoped portal. No student data scope was inferred from the rejected demo login.
- Main publication is verified; VPS deployment and the full app parity goal remain open.
