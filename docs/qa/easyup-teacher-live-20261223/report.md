# Teacher navigation and role-scope follow-up — 2026-12-23

## Finding

The teacher route policy included `/crm/*` and `/sale/*`, so the SPA could render those menu groups for a teacher. The protected screen APIs rejected the same teacher with HTTP 403. This produced navigation to screens the account could not use.

The demo teacher login has not succeeded, so this report makes no claim about exact demo menu parity.

## Change

Narrowed teacher navigation to the home/training, training-report, teacher-report, and profile routes. Server authorization and the existing CRM/Sale API denials remain unchanged. Direct navigation to CRM now displays the normal access-denied screen.

## Verification

- `python3 -m unittest tests.test_staff_permission_groups -v` — **10/10 PASS**.
- `CENTER_EDU_VISUAL_CAPTURE_DIR=docs/qa/easyup-teacher-live-20261223/screenshots node tests/browser/attendance-session-teacher-workflow.mjs` — **PASS** on its disposable SQLite database. It verified that teacher menus omit CRM/Sale, both protected screen-spec requests return 403, direct CRM navigation renders the access-denied screen, assigned-session attendance/homework/departure persist after reload, out-of-assignment attendance stays denied, and the 390px mobile roster has no horizontal page overflow.
- `python3 test_all.py` — **455/455 PASS** (110 root, 317 `tests/`, 28 `modules/tests/`). The test runner refreshed ten pre-existing screenshots; they were restored to their clean checkout versions after verification.
- `node --check tests/browser/attendance-session-teacher-workflow.mjs` and `git diff --check` — **PASS**.
- The isolated test database is removed by the browser workflow's `finally` cleanup. No demo, workspace, or production database was written.

## Production release check

- ORCA release receipt `msg_c9954f0195a7` reports exact deployment of `5b5bbb3178dbeac655212bc07a573c2422fdeb45` after `d47c28bd609c4b7b451c45608e00c425c5428917`. The agent reports a mode-0600 SQLite backup with integrity PASS, service active, internal/public health PASS, and no DB restore or business-data write.
- Independent public `GET https://easyupenglish.edu.vn/api/health` returned **HTTP 200** with `{"ok":true,"service":"center-edu-rebuild","database":"sqlite"}`.
- The health endpoint does not expose the running source SHA. Exact active-SHA verification is therefore based on the release agent's receipt; no authenticated teacher account was changed for this check.

## Screenshots

- [`00-teacher-navigation-permissions.png`](screenshots/00-teacher-navigation-permissions.png) — teacher home with allowed navigation; CRM and Sale are absent.
- [`00b-teacher-crm-route-denied.png`](screenshots/00b-teacher-crm-route-denied.png) — direct CRM route shows the access-denied message.

## Remaining limits

Teacher and parent demo authentication still returns a generic login failure in the previously recorded attempts. Exact demo role menus and teacher lesson/assessment/homework features that require a successful demo session remain unknown. This local fix only aligns the EasyUp teacher menu with the existing API policy.
