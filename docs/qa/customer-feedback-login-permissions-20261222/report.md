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

## Production UI-only multi-permission check — 2026-12-22

- On the already authorized admin session in the QA branch, the staff list contained 0 rows. The add-staff dialog was opened without submitting it; `Quản lý khách hàng tiềm năng` and `Quản lý đào tạo` were both checked at once, and the form stated that multiple groups can be selected.
- The dialog was canceled with **Hủy**. The staff list remained at 0 rows, so this inspection did not create or change a production account. No password was entered or saved.
- Screenshot: [two permission groups selected in the unsaved form](screenshots/08-live-unsaved-multi-permission-form.png). This establishes live control usability only. Production persistence, edit/reopen, reload and permission enforcement remain open; local disposable tests cover those behaviors.

## Reduced-motion follow-up — deployed and rechecked

- Commit `2af7ed5a3af0f6e2e3935322eaa503d4c7f6f6f0` is on `origin/main` and was deployed to EasyUp by the release owner. A fresh cache-busted HTTPS GET returned HTTP 200 for `/app.css`; its SHA-256 matched the commit's `static/app.css` (`27edfce33c50c34804463b4006d1d80da545c44ed32f75a933eb5be0bf16f811`). `/api/health` returned `ok: true`.
- Independent public Playwright recheck at 1440×900 and 390×844 measured the full center name at 30 px and 21 px, respectively; the logo loaded, document width matched each viewport, and there were no browser page errors. Screenshots: [desktop](screenshots/09-live-production-login-desktop.png) and [mobile with reduced motion](screenshots/10-live-production-login-mobile-reduced-motion.png).
- With `prefers-reduced-motion: reduce`, a live DOM probe computed `animation-duration` and `transition-duration` as `1e-05s`, and root scroll behavior as `auto`. With no preference, both probe durations remained `1s`. This confirms the shared CSS rule is live; whole-app purposeful motion, action-specific loading feedback and slow/failing CRUD interaction review remain open.

## CUST1 desktop title follow-up — local candidate

- The live EasyUp title was 30 px on desktop. To make the customer's requested shrink more visible, the candidate changes the shared title clamp from 21–30 px to 21–26 px (`clamp(21px, 1.8vw, 26px)`). The mobile floor remains 21 px; no logo, contact or form styling changes.
- `CENTER_EDU_VISUAL_CAPTURE_DIR=/tmp/easyup-cust1-smaller-20261222 node tests/browser/customer-feedback-login-permissions.mjs` passed on the test's disposable SQLite database. It verified about 26 px at 1440×1000 and 21 px at 390×844, then exercised multi-group staff create/reload, manager option limits, reduced/default motion, no page errors and no mobile horizontal overflow. Database cleanup is handled by the test.
- This title follow-up is not yet on `main` or production. Live 26 px/21 px screenshots and cache-busted CSS verification are pending the release agent's deployment receipt.

## CUST1 production recheck after f13d3dc — 2026-12-22

- Release agent receipt confirms `f13d3dcea7eb22a27aca060a66ff78185170b339` was deployed. Independent cache-busted HTTPS reads returned `/api/health` `ok: true` and `/app.css` SHA-256 `ed5299e53b258f57b76f6a90141e9f98b6de7b46b314dada710987fa5aa825be`, matching local `static/app.css` exactly.
- Independent Playwright used fresh pages at 1440×900 and 390×844, waited for responsive styles before measuring, and found the heading at 25.92 px and 21 px. The EasyUp logo loaded, document width equalled the viewport, and there were 0 page errors.
- Screenshots: [live desktop](screenshots/11-live-production-login-desktop.png) and [live mobile](screenshots/12-live-production-login-mobile.png). These are public login reads only.
- The title-size acceptance now passes. This does not close app-wide responsive, motion, CRUD or role coverage.

## CUST1/CUST2 authenticated production follow-up — 2026-12-27

- Read-only live checks were run against production release `9e53056902fdf8fbf469b95caf01dd152cbd9509` before the invoice candidate changes in this branch. The public login page rendered the complete center name at 25.92 px on 1440 px, 21 px on 390 px, and had no horizontal overflow at 360, 390, 430, 768, 1280 and 1440 px. Screenshots: [desktop responsive probe](screenshots/17-live-login-desktop-responsive-matrix.png) and [390 px mobile](screenshots/18-live-login-mobile-390.png).
- In the live QA branch, Admin created synthetic staff record `QA-CUST2-LIVE-20261227-01` (ID 18) with CRM, Sale and Training groups. Admin removed only Training, saved, and hard-reloaded; CRM and Sale remained selected and persisted. In an isolated browser profile, CRM and Sale screen specs returned 200 while Training returned 403. Reloading the revoked Training route showed the access-denied state.
- The synthetic staff account was locked through the app UI to invalidate its active session. API read-back showed `Đang khóa`, and its active CRM request returned 401. The staff menu does not expose a delete action, so the locked synthetic QA record remains; no raw database/API deletion was attempted. It has no training permission after the test.
- Screenshots: [desktop permission form](screenshots/13-live-staff-create-desktop.png), [mobile create form](screenshots/14-live-staff-create-mobile-top.png), [mobile group choices](screenshots/15-live-staff-create-mobile-groups.png), and [mobile edit after revocation](screenshots/16-live-staff-edit-mobile-groups.png).
- The earlier `GET /api/classes` result of 200 was not counted as a permission failure: class reads are broad in the current policy. The scoped screen-spec 403 and post-revocation UI state are the evidence for this check.
- This is one synthetic multi-group staff scenario, not a complete test of every staff role, all menus, or exact demo-role parity. The tested code is now on `origin/main` as `35291e3327808d516cbc16306e5361faa47970b9`; production still serves `9e53056902fdf8fbf469b95caf01dd152cbd9509` per the latest public asset check. This live check does not validate the main commit's invoice warning or prove every role's behavior.

## 2026-12-31 current-turn rerun

- **FACT (SOURCE):** The current base already contains the compact EasyUp login-title rule, independent checkbox selection, Admin and scoped staff-manager edit forms, versioned writes, permission validation, and session refresh/revocation. This rerun required no CUST1/CUST2 runtime patch.
- **FACT (BROWSER LOCAL):** `CENTER_EDU_VISUAL_CAPTURE_DIR=/private/tmp/easyup-cust1-cust2-local-20261231 node tests/browser/customer-feedback-login-permissions.mjs` passed in a disposable SQLite server. It covered 21–26 px title behavior, no horizontal overflow across 360/390/430/768/1280/1440 px, a short 390×667 view, Admin multi-group create/edit/reload, staff-manager own-group limits, ordinary checkbox/keyboard toggles, active-session revocation and reduced-motion behavior. Fresh captures are in [`screenshots/current-rerun-20261231/`](screenshots/current-rerun-20261231/); desktop/mobile login, manager edit, and fail-closed auth-refresh screens were visually reviewed.
- **FACT (API/RBAC LOCAL):** `python3 -m unittest tests.test_staff_permission_groups -v` passed **18/18**, including server-side group scope, role-specific routes, finance/teacher separation, and permission changes affecting existing sessions.
- **FACT (FULL SUITE):** The exact candidate full suite passed **518/518** in this turn; counts and run command are in the CRM slice report.
- **LIVE LIMIT:** This rerun did not submit or edit any production staff record. Existing production evidence is historical; exact live Admin edit/reload/revocation after the current release pointer was not repeated in this turn.
- **DATA BOUNDARY:** All writes in this rerun went to the script's temporary SQLite database, removed by the runner. No workspace, demo, or production business data was written.

## 2026-12-31 post-f453 production login recheck

- **FACT (PUBLIC LIVE READ):** After the release owner deployed `f45367905a78c70d92016a3b1da0ea23b2f19e6d`, cache-busted GETs returned HTTP 200 for `/api/health`, `/app.js`, `/modules/crm_customer_views.js`, and `/api/brand`. Production `/app.js` SHA-256 `d39794de8313b3dc11b110921c305f025b84bf83ba44f1faadc80084314e1dbc` and `/modules/crm_customer_views.js` SHA-256 `42202e28ff8b40f4ac4d34724f06fb972169741feaec107a6d397efeb9e7c764` matched the exact local `f453679` files.
- **FACT (PUBLIC BRAND):** `/api/brand` returned the requested center name, address, hotline, normalized HTTPS website, and PNG logo. This was an unauthenticated GET; no brand setting was changed.
- **FACT (LIVE RESPONSIVE SCREEN):** A fresh Playwright browser waited until the live brand finished loading before measuring. At 1440×900 the title was 25.92 px; at 390×844 it was 21 px. The EasyUp logo loaded at both sizes, the document did not exceed either viewport, and the browser reported no page errors. Screenshots: [desktop](screenshots/live-post-f453-20261231/desktop.png) and [mobile](screenshots/live-post-f453-20261231/mobile.png). Reduced motion was requested for both pages.
- **QA NOTE:** The first capture ran before the public brand bootstrap finished and saw the temporary `Center EDU` placeholder. The final capture waited for the exact center name and logo image to load, then passed; the premature capture is not used as product evidence.
- **OPEN:** This confirms public login branding and layout only. It does not test authenticated staff permission writes, teacher/parent access, or whole-app parity.
