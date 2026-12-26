# EasyUp staff manager permission editing — 2026-12-26

## Status

- **LOCAL_PASS:** an authorized staff manager can edit an existing subordinate staff member's permission groups by independent checkboxes, limited to groups the manager already holds.
- **LOCAL_PASS:** a manager cannot grant `Giám đốc trung tâm`, a group it does not hold, or edit a target with a director group.
- **NOT_DEPLOYED:** these runtime changes have not been published or verified on the public app yet.

## Root cause and change

The staff list already exposed an edit action to managers whose target groups were inside their scope, and managers could create staff with a subset of their own groups. On an existing staff record, the UI hid the permission field unless the actor was an Admin, while the update API rejected every non-Admin permission-group change. A manager therefore could create a multi-group account but could not adjust those groups later.

The staff editor now shows a checkbox group to an authorized staff manager only for a target whose current groups are within the actor's scope. The manager sees only groups it currently holds; the director group and targets carrying that group stay Admin-only. The API independently validates the requested list and rejects groups outside the actor's current set and all director grants from staff managers. Existing version checks, audit events, and role storage remain in place. The operations runbook now describes this behavior.

## Verification

- `python3 -m unittest tests.test_staff_permission_groups -q` — **14/14 PASS**. Covers allowed multi-group edit, denied outside-scope and director changes, untouched state after denial, and Admin-only branch-manager group behavior.
- `CENTER_EDU_TEST_BRAND_LOGO_PATH=/tmp/easyup-live-brand-qa-logo.png CENTER_EDU_VISUAL_CAPTURE_DIR=/tmp/center-edu-manager-permissions-verified-20261226 node tests/browser/customer-feedback-login-permissions.mjs` — **PASS**. The isolated browser flow tests compact login branding, Admin multi-group create/edit, a staff manager editing an existing target, reload persistence, hidden director choice, active-session revocation, and fail-closed auth refresh.
- The browser flow ran against its temporary SQLite database. It did not write to the workspace database, public demo, or production database.
- `node --check tests/browser/customer-feedback-login-permissions.mjs`, `python3 -m py_compile app.py tests/test_staff_permission_groups.py`, and `git diff --check` — **PASS**.
- `python3 test_all.py` — **484/484 PASS**: 110 tests from the repository root, 346 from `tests/`, and 28 from `modules/tests/`.
- Mobile assertions verified the permission dialog at 390 px, a single-column choice list, independent checkbox state, and no document-level horizontal overflow.

## Screenshots

- [Compact EasyUp login at 390 px](login-mobile.png)
- [Admin selecting multiple groups at 390 px](admin-create-five-groups-mobile.png)
- [Staff manager editing existing groups at 390 px](manager-edit-permissions-mobile.png)
- [Manager-selected groups after browser reload](manager-groups-after-reload.png)
- [Existing session after a group was revoked](session-after-revocation.png)

## Live boundary observed

A read-only GET to `https://easyupenglish.edu.vn/api/health` returned HTTP 200. The public CSS and JS contain the compact login title and checkbox-based group UI, but the public JS asset hash differs from this checkout. The new manager-edit runtime behavior is therefore **not verified live**. No production staff account or role was changed during this check.

The read-only VPS release pointer is `/srv/center-edu/releases/e94d05c20a895dfc07753dbc8eef8c571c57cfc9`; `center-edu.service` is active. Public asset hashes match that exact source commit (`/app.js` `8d9b06588d352358af7b187168d8ff8e1ef23e4351f5c22f57a444c4d8b81ae3`; `/app.css` `20502573fea663f379a9db85db875960a55ddf3ace4dbb05d434d1eb74bdaf42`). The public JS still has the Admin-only edit guard. This confirms the manager-edit fix in this report must be released before that flow can pass live.
