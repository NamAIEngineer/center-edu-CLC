# Staff permission revocation: local QA

Date: 2026-12-26

## Change under test

Staff navigation now refreshes the signed-in staff authorization from `/api/auth/me` before opening a route. Browser back/forward navigation uses the same refresh. If a staff permission was revoked, the client updates its user, policy, and CSRF state before rendering; the revoked route shows the access-denied screen. A late render from the previous route no longer appends its observed filters or controls after access is denied.

## Evidence

- `tests/browser/customer-feedback-login-permissions.mjs` passed against a temporary local server and disposable SQLite database. The flow created a synthetic staff account with multiple groups, edited and reloaded it, revoked Training while that user remained signed in, then checked ordinary navigation and browser Back. Both denied screens still had zero inputs, selects, or tables after the delayed route observers ran. A simulated 503 from `/api/auth/me` also replaced the prior page with a safe error screen and did not restore old controls after the screenshot wait.
- `python3 -m unittest tests.test_staff_permission_groups -q` passed: 14 tests.
- `node --check static/app.js`, `node --check tests/browser/customer-feedback-login-permissions.mjs`, and `git diff --check` passed.
- Screenshots show the denied route after ordinary navigation and browser Back, plus the 503 fail-closed state: `screenshots/08-existing-session-after-training-permission-revoked.png`, `screenshots/09-browser-back-after-training-permission-revoked.png`, and `screenshots/10-auth-refresh-unavailable-fail-closed.png`.

## Data and release boundary

The browser test wrote only to its isolated temporary database, which the test removed at exit. It did not write to the workspace database, demo, or production. This report records local QA only; publication and live deployment are tracked separately. Full-app acceptance remains open.
