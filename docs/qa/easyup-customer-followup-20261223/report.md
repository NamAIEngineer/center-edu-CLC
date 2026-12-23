# EasyUp customer follow-up — 2026-12-23

## Unverified first

- **UNKNOWN:** authenticated teacher and parent screens in the CenterOnline demo. Their supplied logins had already returned the generic login error in the prior role audit; this pass did not retry them. A public fetch of the supplied Drive link returned Google's virus-scan interstitial rather than the video. Existing role reports record that a browser preview reached only management/CRM content and that a separate download hit a quota block.
- **IN_PROGRESS:** all-app acceptance, demo parity, and the live teacher/parent workflow checks. Local teacher and parent workflows pass in their focused QA reports, but they do not establish demo parity.
- **IN_PROGRESS:** exact class-create save and roster flow on production. The training asset is deployed and hash-verified; this pass made no production class write.

## EasyUp name, logo and responsive login — CUST1

- Production `/api/brand` returned `name=Hệ thống anh ngữ Quốc tế EasyUp English`, address `175 Ngọc chi, Vĩnh Thanh, Hà Nội`, hotline `0867678896`, website `https://www.easyupenglish.edu.vn`, and a PNG logo.
- The public login was opened in fresh browser pages at 1440×900, 1280×800, 768×1024, 430×932, 390×844, 360×800 and 390×667. The full name and PNG logo rendered at each size; the title measured 25.92 px at 1440, 23.04 px at 1280, and 21 px at tablet/mobile widths. Page errors were 0 and document width equalled the viewport at all seven sizes. At 390×667, the sign-in controls and hotline remained visible.
- Live screenshots: [1440×900](../customer-feedback-login-permissions-20261223/live/1440x900.png), [1280×800](../customer-feedback-login-permissions-20261223/live/1280x800.png), [768×1024](../customer-feedback-login-permissions-20261223/live/768x1024.png), [430×932](../customer-feedback-login-permissions-20261223/live/430x932.png), [390×844](../customer-feedback-login-permissions-20261223/live/390x844.png), [360×800](../customer-feedback-login-permissions-20261223/live/360x800.png), and [390×667](../customer-feedback-login-permissions-20261223/live/390x667.png).
- Current deployed commit at inspection was `811f673c8b12e70e3a63467bc2d4cc6d5502042e`. `/api/health` returned `ok: true`; public cache-busted `/app.js`, `/app.css` and `/modules/training_routes.js` SHA-256 values matched the checkout. The current code did not alter the live brand or invoice implementation.

## Multiple permission groups and role enforcement — CUST2/CUST3

- The exact-candidate local browser flow passed on disposable SQLite. It selected multiple groups independently, created a staff account, opened the edit form with saved groups selected, removed one group, saved and reloaded. `python3 -m unittest tests.test_staff_permission_groups -v` passed **9/9**.
- Live EasyUp UI created one clearly synthetic staff account on the `QA EasyUp LIVE01 Branch` with `Quản lý khách hàng tiềm năng` and `Quản lý đào tạo`. The API read-back preserved both groups. On edit, both boxes reopened checked; removing CRM and saving left only Training after a full page reload.
- With only Training assigned, the synthetic account opened `/training/class`; `/crm/potential` showed the access-denied screen; a GET to `/api/finance/bills` returned **403** and no response data was read or displayed.
- Cleanup: Admin removed the remaining group and locked the same QA account. API read-back returned `active=0` and `roles=[]`; a controlled login attempt with the test account was rejected. The account remains as a locked QA row because the UI/API has no supported hard-delete action. No real user account, customer/student record, invoice or payment was changed.
- Live UI evidence: [create form with two groups selected](../customer-feedback-login-permissions-20261223/live/live-staff-create-multigroup-before-save.png), [created account row](../customer-feedback-login-permissions-20261223/live/live-staff-created-two-groups.png), and [edited group after reload](../customer-feedback-login-permissions-20261223/live/live-staff-edited-permission-after-reload.png). The local test also has [permission edit](../customer-feedback-login-permissions-20261222/screenshots/03-admin-edit-existing-staff-permissions.png) and [account-menu screenshots](../easyup-account-menu-reset-20261223/screenshots/06-account-menu-open-before-logout.png).
- Demo permission UI parity, invalid-group behavior in production, low-privilege administrator limits, branch mapping and optimistic-conflict behavior remain open. The local 9/9 API tests cover those server-side cases.

## Logout overlay regression found, fixed and deployed

- During the live role walkthrough, the account menu remained open across logout and the next login. Its `#logout` control covered the staff row's Edit button, and the browser correctly blocked the click.
- Root cause: `resetSessionState()` cleared session data and other popovers but left the open `<details class="avatar-menu">` state behind.
- Regression proof: the browser test failed before the fix (`the account menu should close after logout and stay closed for the next user`, actual `true`). The reset function now closes open avatar menus. The complete multi-permission browser flow passed after the fix and captured before/after screenshots.
- Local screenshots: [menu before logout](../easyup-account-menu-reset-20261223/screenshots/06-account-menu-open-before-logout.png) and [menu closed after the next login](../easyup-account-menu-reset-20261223/screenshots/07-account-menu-closed-after-login.png).
- **Release correction:** the logout reset fix is included in the released `30eb9a7d08142f4db1f2d997bfe584d68e847be8` production build. The release agent confirms the exact SHA and live health; an independent cache-busted GET confirms the public `/app.js` SHA-256 `e2c16738d6ec469137677a0038e079d5193450c395857c1aa2cbe5812e99da6a`, matching this checkout. The earlier local-only status above is superseded.

## Related work still open

- Invoice print brand fields have an existing live A4 proof in `docs/qa/finance-bill-print-only-20261223/report.md`; demo-only fields for parent/contact, VAT, amount in words and signatures are still unmatched to supported local data.
- Local parent portal CRUD, linked-child scope, four sections, reload/logout and mobile proof is in `docs/qa/parent-portal-20261222/report.md`. Local teacher session scope, attendance, evaluations, homework, materials and mobile proof is in `docs/qa/teacher-role-browser-20261222/report.md`. No successful authenticated demo teacher/parent role session is established.
- Continue the original whole-app matrix: CRM and admissions, class create/edit/roster, training routes, contracts/invoices/debt/reports, all roles/permissions, app management, responsive behavior, all CRUD loading/error/popup states, and purposeful motion. No overall parity or completion claim is made here.

## Current-checkout permission and login recheck — 2026-12-23

- Re-ran `CENTER_EDU_VISUAL_CAPTURE_DIR=/private/tmp/easyup-login-permissions-check-20261223 node tests/browser/customer-feedback-login-permissions.mjs` against the current checkout: **PASS** for responsive login-heading sizing and multi-group staff create, edit, save and reload. The local browser used a disposable SQLite database.
- Re-ran `python3 -m unittest tests.test_staff_permission_groups -v`: **10/10 PASS**, including validated group assignment, authorization boundaries, manager restrictions, audit/concurrency checks and waitlist mutation scope.
- Preserved three fresh screenshots in `local-recheck/`: mobile login, multi-group staff form, and staff list after permission edit. The local tenant was unconfigured, so its login screenshot correctly shows the generic `Center EDU` fallback. The previously recorded EasyUp production logo/name evidence remains the separate seven-viewport live capture above; this local screenshot does not claim to reproduce that tenant brand.
- This recheck did not write to demo, workspace or production databases. Exact demo permission UI and full cross-branch semantics remain unknown.

## Current public login and brand recheck — 2026-12-23

- **FACT:** Fresh public browser GETs to `/api/health` and `/api/brand` returned HTTP 200. Health was `ok: true` with SQLite. Brand read-back returned the exact EasyUp center name, `175 Ngọc chi, Vĩnh Thanh, Hà Nội`, hotline `0867678896`, website `https://www.easyupenglish.edu.vn`, and `logo_mime=image/png` with stored logo data present.
- **FACT:** Cache-busted production `/app.js` and `/app.css` hashes were `a16ffa335b06a13a223499d6ba4327ccc1039d1aa7fa348885788d7596f21507` and `e1a7796871817c144a2f114f1193d0aa6712ca3e7ddffb8c682b482551e96828`; both match the current checkout byte-for-byte.
- **FACT:** On the live login, the center heading was 21 px at 360×740, 390×844, 430×844 and 768×900; 23.04 px at 1280×900; and 25.92 px at 1440×900. Natural wrapping kept the complete name visible. At all six measured widths the document width equalled the viewport, and the submit button remained within the viewport. No data or login credentials were entered.
- **FACT:** The public demo `/login` page returned HTTP 200 and exposed a form with username and password fields plus a hidden CSRF token and remember checkbox. It had no center-code field or teacher/parent app link in the observed page. No credentials were submitted in this check.
- **FACT:** Using the protected demo credential in a newly isolated browser profile, the admin sign-in succeeded. The admin menu exposed `/center/teacher` and `/center/parent/index` account-management pages. A read-only exact search in the teacher list matched the supplied username once, with permission `Teacher` and status `Kích hoạt`.
- **UNKNOWN:** The supplied parent phone could not be verified in the parent list. The table's attempted client-side filter left the page unfiltered, so no account-existence or status conclusion is drawn. The previously rejected teacher/parent passwords were not retried. No demo records were created, edited or deleted; the isolated admin tab and profile were closed and removed.
- **FACT:** Current screenshots: [EasyUp login 1440×900](live/current-recheck-20261223/easyup-login-desktop-1440x900.png), [EasyUp login 390×844](live/current-recheck-20261223/easyup-login-mobile-390x844.png), and [public demo login](live/current-recheck-20261223/demo-login-public-20261223.png).
- **LIMIT:** The supplied demo teacher and parent passwords were rejected in prior documented attempts and were not retried. The active teacher account record does not establish why login failed. This public sign-in page and admin account lists do not reveal whether a separate role app exists; authenticated demo teacher/parent behavior remains **UNKNOWN**. The uploaded logo is present on EasyUp, but the original customer attachment is still unavailable for exact binary comparison.
- **STATUS:** CUST1 live login sizing and B1 live brand read-back are **PASS**. Teacher/parent exact demo entry and role parity remain **UNKNOWN**; whole-app acceptance remains **IN_PROGRESS**.
