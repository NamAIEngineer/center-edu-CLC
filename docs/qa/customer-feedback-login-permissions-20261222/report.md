# Customer feedback: login heading and staff permissions

## Changes

- Reduced the login center-name heading to 21–30 px. The intended `.login-brand-name` rule had been overridden by the more specific `.login-card h1` rule at 32–50 px.
- Replaced the staff creation form's native multi-select with labeled checkboxes. Managers see only permission groups they already hold; `Quản lý trung tâm` remains selected by default for staff managers.
- Kept server-side role validation and added an inline form error if a staff manager clears every permission group.
- Added a responsive two-column permission list that becomes one column on narrow screens.

## Verification

- `node tests/browser/customer-feedback-login-permissions.mjs` — **PASS** with a disposable SQLite database that was deleted after the run. The flow checked 30 px desktop and 21 px mobile login headings, admin selection of multiple groups, manager-only options, creation of a second staff account, API read-back after reload, no browser page errors, and no horizontal overflow at 390 px.
- `python3 -m unittest tests.test_staff_permission_groups` — **8/8 PASS**.
- `python3 test_all.py` — **453/453 PASS** (110 root tests, 315 under `tests/`, 28 under `modules/tests/`). The suite refreshed ten tracked historical screenshots as a side effect; those files were restored. The four screenshots from this focused browser run remain in this report folder.
- `node --check static/app.js`, `node --check tests/browser/customer-feedback-login-permissions.mjs`, `node --check tests/browser/delete-parity-staff-groups.mjs`, and `git diff --check` — **PASS**.

## Screenshots

- [Login heading at desktop size](screenshots/01-login-desktop.png)
- [Login heading at 390 px](screenshots/02-login-mobile.png)
- [Manager permission form at 390 px](screenshots/03-staff-create-multi-permission-mobile.png)
- [Saved groups in the staff list after reload](screenshots/04-staff-list-after-save.png)

## Release boundary

These checks cover the two customer feedback items above. They do not establish whole-app parity with the demo. This candidate remains a local change on `codex/parent-portal-20261222`; it has not been pushed or deployed. No production or demo database was changed.
