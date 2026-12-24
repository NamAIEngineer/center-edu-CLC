# EasyUp staff permission and login routing recheck — 2026-12-24

**Scope:** P0 staff permission create/edit/reload/revocation and the first page after staff login. This is one slice of the still-active whole-app audit; it is not a parity or release-complete claim.

## Production facts

- **FACT:** Under the owned `QA EasyUp LIVE01 Branch` scope, Admin created synthetic staff account `qa_cust2_live_20261224_01` with CRM, Finance and Training permission groups. The list and edit screen retained the selected groups after reload.
- **FACT:** After Admin removed Finance, the still-authenticated staff session lost the Finance menu. `/finance/bill/index` rendered the access-denied state. Read-only API checks returned 200 for `/api/potential-customers` and `/api/classes`, and 403 for `/api/finance/bills` and `/api/staff`. This verifies the observed CRM/Training read and Finance/staff-management denial for this account and session; it is not a complete role matrix.
- **FACT:** The same staff account, before Finance removal, could not open `/center/staff`. After removal, the session retained CRM and Training access. This is evidence for live group revocation in the current session.
- **FACT:** First login at `/login` rendered “Bạn không có quyền truy cập màn hình này” even though the account had allowed CRM, Finance and Training routes. Choosing “Quay lại trang được phép” then opened `/dashboard/training`. The wrong landing was caused by the authenticated client keeping `/login` as `state.route` and applying normal route authorization to it.
- **FACT:** The synthetic QA staff account was locked through the supported Admin UI after testing and is now `Ngừng hoạt động`. The staff UI exposes no delete action, so the synthetic row remains inactive. Other existing QA staff rows were not changed.
- **FACT:** The production runtime observed during this test was `8478eb2c568821cd7988ce94b25a257037a5ffd6`. That runtime predates the local `/login` fix.

## Local correction and proof

- `showApp()` now replaces only the non-app `/login` route with the first item from `navigationGroups()`, whose entries are already filtered through `canReadRoute()`. It updates `state.route`, `state.screen` and browser history before rendering. Explicit deep links continue through their normal authorization check. Parent login continues through the separate parent portal path.
- The Playwright regression starts at `/login`, logs in as a staff account with saved permissions, waits for the route and screen to settle, and asserts that it leaves `/login` without showing access denied.
- **FACT:** `node tests/browser/customer-feedback-login-permissions.mjs` passed with the new regression: `PASS login heading and multi-permission staff create/reload`. It also covers independent permission selections, staff creation, edit, reload persistence, 390 px form overflow and browser page errors on an isolated temporary SQLite database.
- **FACT:** `python3 test_all.py` passed **479/479** on the isolated local test databases: root 110, `tests/` 341 and `modules/tests/` 28.

## Screenshot evidence

- [Local staff allowed landing after `/login`](screenshots/login-permission-routing-20261224/staff-login-allowed-landing.png)

The local screenshot shows the permitted staff list after `/login` for the test account's remaining Center Management group. Live permission and denial screens were captured and visually checked in ORCA during this recheck; their temporary screenshot files expired before they could be retained in the repository. The live API and browser snapshot evidence above is preserved here as text.

## Still open in P0 and whole-app scope

- The `/login` runtime correction is local and not deployed yet. After release, verify the exact deployed SHA, log in again with a synthetic multi-permission staff account, confirm the permitted landing, test allowed/denied screens and API actions, then lock the owned test account.
- The newly stated customer policy still needs connected workflow proof: Sales must not create courses or add students to classes; care actions must be scoped to the assigned salesperson; employees must not delete students or contracts. Sales creating contracts is **not prohibited** by the customer. Admissions advisors may prepare and print invoices, but Finance or Center Director approval must happen before a fee is recognized for class placement. Test the approval actor, amount/status transition, class eligibility and reload behavior; do not assume the existing demo logic satisfies this policy.
- Direct live create/edit/role-revocation proof covers one synthetic account and one branch. Demo parity, every single/multiple permission combination, action-level writes and all employee roles remain open.
- Teacher and parent demo login, all menu CRUD, contracts/finance/report reconciliation, branding/print, empty/error/responsive/motion coverage and release verification remain in the whole-app checkpoint.
