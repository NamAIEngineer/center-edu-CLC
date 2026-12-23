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

## Current-checkout denied-route breadcrumb fix — 2026-12-23

- The fresh teacher screenshot showed the denied CRM route still displaying `Khách hàng tiềm năng / Khách hàng thô / Lịch sử chăm sóc` in the breadcrumb. A regression assertion failed before the fix with that exact stale trail.
- Root cause: the CRM potential-page observer reapplied its page title whenever the URL was a CRM/Sale route, including after the permission renderer had replaced the page with an access-denied screen.
- The route renderer now gives unreadable routes a generic document title and breadcrumb. The CRM observer stops when `.access-denied` is present, so delayed observer callbacks cannot restore the restricted route label.
- After the fix, `attendance-session-teacher-workflow.mjs` passed: assigned-session attendance, homework and departure persisted, unassigned date stayed denied, the breadcrumb/title assertions passed, and the 390 px roster remained usable. `crm-customer-views-loading.mjs` also passed its full create/retry/edit/delete and loading-feedback workflow; `python3 -m unittest tests.test_staff_permission_groups -v` passed **10/10**. JavaScript syntax checks and `git diff --check` passed.
- Visually reviewed [the corrected denied-route screen](screenshots/current-recheck/01-teacher-denied-route-generic-breadcrumb.png). This is local synthetic-role evidence only; exact teacher/parent demo behavior remains **UNKNOWN**. No demo or production data was touched.

## Release verification — 2026-12-23

- Commit `f1becc34cd611fe8ac7cf6c146432b52dc1ba8c0` is on `main`. Release receipt `msg_b93da3bf20b5` reports deployment after `981b64712b8a3327289b448c753694b41341201c`, a mode-0600 integrity-checked SQLite backup, an existing rollback target, active service and passing internal/public health. No database restore or business-record writes occurred.
- Independent read-only public checks returned `/api/health` HTTP 200/`ok:true`; `/app.js` SHA-256 `a16ffa335b06a13a223499d6ba4327ccc1039d1aa7fa348885788d7596f21507`; `/modules/crm_routes.js` SHA-256 `57b54b9b5bc6f8a4554b91f17522f68c7b56f3e8ba5dd855a26f72a36b0c61e1`; and unchanged `/modules/parent_portal.js` SHA-256 `9be4e63ba7f1d8eefceaca89f32b273783a528fda8769b2afdd08995e469ef48`.
- The release agent did not verify authenticated UI live, so production rendered breadcrumb/title and exact demo role parity remain **UNKNOWN** until an authenticated browser is available. No production CRUD was attempted.
