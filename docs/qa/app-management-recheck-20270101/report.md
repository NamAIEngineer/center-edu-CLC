# App management lifecycle recheck — 2027-01-01

**Scope:** Local app-registration and linked app-fee invoice workflow on disposable SQLite with synthetic student/staff fixtures. This does not prove production CRUD persistence or exact reference-demo parity.

## Evidence

- **FACT (LOCAL API):** `python3 -m unittest tests.test_app_management -v` passed **6/6**. Coverage includes route visibility, auth-protected CRUD, branch validation, registration lifecycle/restart, student login/active-session access gates, and app-fee invoice authorization.
- **FACT (LOCAL BROWSER):** `CENTER_EDU_VISUAL_CAPTURE_DIR=/private/tmp/easyup-app-management-recheck-20270101 node tests/browser/app-management-invoice-workflow.mjs` passed on disposable SQLite. It exercised register → activate → create linked app-fee invoice → partial/full payment sync → lock/unlock → delete an unlinked registration; it also checked Sale role actions, a recoverable load-error/retry path, mobile action reachability, and keyboard access.
- **FACT (MOBILE):** The test measured **0 px** horizontal document overflow at 390 px. The horizontally scrollable table exposed its mobile hint, and keyboard navigation could reach a row action.
- **FACT (VISUAL):** Reviewed captures for the [empty state](screenshots/01-empty-screen.png), [saved registration](screenshots/04-registration-created.png), [partially paid linked invoice](screenshots/10-partially-paid.png), [mobile registration list](screenshots/15-mobile-paid-registration.png), [load error with retry](screenshots/17-load-error-retry.png), and [keyboard-reachable mobile action](screenshots/23-mobile-action-keyboard-reachable.png). Save, lock/unlock, invoice confirmation, and delete steps also have captured states in this folder.
- **FACT (DATA BOUNDARY):** Test-created SQLite data was isolated and removed by the harness; no workspace, demo or production business records were written.

## Limits

- **UNKNOWN (DEMO):** The app-management route was previously observed as unavailable in the reference demo account. This local test does not establish what an alternate role or native app can access there.
- **UNKNOWN (PRODUCTION CRUD):** The production title/empty state was checked read-only; no live registration, invoice or payment was created. Persistence of production app-management records remains unverified.
- The whole-app goal remains active, including exact role/demo parity and the remaining CRM, class/training, finance/report, teacher/parent, menu, responsive and motion scopes.
