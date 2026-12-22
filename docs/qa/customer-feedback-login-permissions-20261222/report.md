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
- [Production login heading at 1440 px](screenshots/06-live-production-login-desktop.png)
- [Production login heading at 390 px](screenshots/07-live-production-login-mobile.png)

## Release boundary

These checks cover login title sizing and staff permission create/edit behavior. They do not establish whole-app parity with the demo. The exact demo staff-permission edit UI remains unverified. Commit `37c6289114cddaeec8b90d62afb7d5b44f1a5c19` is deployed and its public assets are verified below. Authenticated live staff-permission edits and role behavior are still open. Local write tests use isolated SQLite; no production, demo, or workspace database was changed.

## Production recheck after 37c6289 — 2026-12-22

- Cache-busted HTTPS GETs returned HTTP 200 for `/api/health`, `/app.js`, `/app.css`, `/modules/training_routes.js`, and `/modules/parent_portal.js`. Their SHA-256 values matched the current commit: `eaf7ac1e122bbc81a696ade4ae27fcf8f8f87d0441cbd35b1b0d73fa233d79a1`, `09027d0076ecfdc2e1a32af48903f2ce0b6af546c2c4667e9dad13656f16fb23`, `ad422bfb7b4570bfad06f72d9a0d458d875d4cb85b90ec974fd63527cca3399f`, and `9be4e63ba7f1d8eefceaca89f32b273783a528fda8769b2afdd08995e469ef48` respectively.
- A cache-busted `/api/brand` response contained the exact requested center name, address, hotline and website, plus a PNG logo. The public login screen rendered that logo and center name at 1440×900, 768×1024 and 390×844. Heading sizes were 30 px, 23.04 px and 21 px; document width matched the viewport at each size and the browser reported no page errors.
- Public screenshots: [desktop](screenshots/06-live-production-login-desktop.png) and [mobile](screenshots/07-live-production-login-mobile.png). These were read-only GETs; no authenticated production record was changed.
- The production edit of existing staff permission groups was not exercised. Local disposable-browser evidence remains the only create/edit/reload proof for that flow.

## Reduced-motion follow-up — local candidate

- The shared stylesheet now applies near-zero animation and transition duration, one iteration, zero delay, and automatic scrolling when `prefers-reduced-motion: reduce` is active. Default motion is unchanged.
- The disposable browser regression verified both reduced and default modes, including an infinite loading spinner, a component transition and scroll behavior. The browser flow, staff permission tests and syntax/diff checks passed on the candidate.
- This CSS change is local and not yet published or deployed; the wider screen-by-screen motion and interaction audit remains open.
