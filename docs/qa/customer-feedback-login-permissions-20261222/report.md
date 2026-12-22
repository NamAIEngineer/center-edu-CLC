# Customer feedback: login heading and staff permissions

## Changes

- Reduced the login center-name heading to 21–30 px. The intended `.login-brand-name` rule had been overridden by the more specific `.login-card h1` rule at 32–50 px.
- Replaced the staff creation form's native multi-select with labeled checkboxes. Managers see only permission groups they already hold; `Quản lý trung tâm` remains selected by default for staff managers.
- Kept server-side role validation and added an inline form error if a staff manager clears every permission group.
- Added a responsive two-column permission list that becomes one column on narrow screens.
- Added an Admin-only permission editor when editing an existing `STAFF` account. Existing groups load checked, updates use the existing optimistic version check, allowed group names are revalidated and deduplicated on the server, and changed groups are included in the audit event. Branch-manager accounts do not receive this group editor.

## Verification

- `node tests/browser/customer-feedback-login-permissions.mjs` — **PASS** with a disposable SQLite database that was deleted after the run. The flow checked 30 px desktop and 21 px mobile login headings, admin selection of multiple groups, manager-only options, creation of a second staff account, API read-back after reload, no browser page errors, and no horizontal overflow at 390 px.
- `python3 -m unittest tests.test_staff_permission_groups` — **8/8 PASS**.
- `python3 test_all.py` — **453/453 PASS** (110 root tests, 315 under `tests/`, 28 under `modules/tests/`). The suite refreshed ten tracked historical screenshots as a side effect; those files were restored. The four screenshots from this focused browser run remain in this report folder.
- `node --check static/app.js`, `node --check tests/browser/customer-feedback-login-permissions.mjs`, `node --check tests/browser/delete-parity-staff-groups.mjs`, and `git diff --check` — **PASS**.

## Follow-up: edit existing staff permissions

- The earlier form hid permission groups whenever an existing staff account was edited, and the API rejected permission changes after account creation. The edit form now shows the seven group checkboxes to Admin for `STAFF` targets and saves the selected groups through the same versioned staff update endpoint.
- The backend rejects permission changes from staff managers, rejects group assignments on `BRANCH_MANAGER` accounts, validates each submitted group against `STAFF_PERMISSION_GROUPS`, and records a changed group list in the audit event.
- `python3 -m unittest tests.test_staff_permission_groups -v` — **9/9 PASS**, including Admin edit/read-back/audit, duplicate normalization, invalid-group rejection, stale-version conflict, staff-manager denial, and branch-manager role protection.
- `env CENTER_EDU_VISUAL_CAPTURE_DIR=/tmp/center-edu-staff-edit-permissions-20261222 node tests/browser/customer-feedback-login-permissions.mjs` — **PASS** with disposable SQLite. The browser created a multi-group staff account, opened its edit form, verified preselected groups, removed a group, saved, reloaded, verified the remaining group in API and table, and confirmed managers still cannot edit groups. No browser page errors or mobile overflow were reported.
- Current local screenshots: [Admin edit form with saved groups selected](screenshots/03-admin-edit-existing-staff-permissions.png) and [updated group shown after reload](screenshots/05-admin-list-after-permission-edit.png).
- `node --check static/app.js`, `node --check tests/browser/customer-feedback-login-permissions.mjs`, and `git diff --check` — **PASS**.

## Screenshots

- [Login heading at desktop size](screenshots/01-login-desktop.png)
- [Login heading at 390 px](screenshots/02-login-mobile.png)
- [Manager permission form at 390 px](screenshots/03-staff-create-multi-permission-mobile.png)
- [Saved groups in the staff list after reload](screenshots/04-staff-list-after-save.png)
- [Admin edit form for existing groups](screenshots/03-admin-edit-existing-staff-permissions.png)
- [Edited group in the staff list after reload](screenshots/05-admin-list-after-permission-edit.png)

## Release boundary

These checks cover login title sizing and staff permission create/edit behavior. They do not establish whole-app parity with the demo. The exact demo staff-permission edit UI remains unverified. Tested code commit `7d1761ab940c2612a04cb636d48a6f724c2d7d75` is confirmed on `origin/main`; VPS deployment has been handed off and is not confirmed yet. Tests use an isolated SQLite database; no production, demo, or workspace database was changed.
