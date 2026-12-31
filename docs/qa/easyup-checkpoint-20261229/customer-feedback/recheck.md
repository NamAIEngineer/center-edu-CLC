# EasyUp customer feedback recheck — 2026-12-30

## CUST1 — compact center name on login

- **FACT (live):** Checked `https://easyupenglish.edu.vn/login` after deployed SHA `184cd9b52e9ecba3b0bfe4f4eda416e437203099`.
- At 390 × 844, the full name rendered at 21px with line-height 25.2px. Document width was 390px and the login button fit within the viewport.
- At 1440 × 900, the full name rendered at 25.92px with line-height 31.104px. Document width was 1440px and the login button fit within the viewport.
- Both screenshots were visually reviewed: `login-390-live-after-184cd9b.png` and `login-1440-live-after-184cd9b.png`.
- This verifies the customer's requested compact title on two live sizes. The seven-size local regression remains the broader responsive proof.

## CUST2 — multiple permission choices

- **FACT (live, admin UI only):** Opened `/center/staff`, used a unique no-match search so the table contained no employee details, then opened `Thêm nhân viên`.
- Independent ordinary checkbox clicks selected `Quản lý khách hàng tiềm năng`, `Quản lý tài chính`, and `Quản lý đào tạo`; the summary announced all three. Unchecking `Quản lý tài chính` left CRM and Training selected and updated the summary to two groups.
- The dialog was closed with `Hủy`; the no-match filter was cleared afterward. No staff account was created or edited and no permission was saved.
- Sanitized live screenshots: `staff-permissions-mobile-live-after-184cd9b.png` and `staff-permissions-desktop-live-after-184cd9b.png`. The mobile screenshot shows the permission list and selected summary in a scrollable dialog.
- Local end-to-end browser regression passed: `CENTER_EDU_VISUAL_CAPTURE_DIR=/private/tmp/easyup-cust12-final-20261230 node tests/browser/customer-feedback-login-permissions.mjs`. It uses its own temporary SQLite database and covers multi-group create/edit/reload, keyboard interaction and active-session revocation.
- Local authorization regression passed: `python3 -m unittest tests.test_staff_permission_groups -v` — 18 tests, including grant limits, route scope, financial role separation and live-session revocation.

## Boundary

- **UNKNOWN live:** This recheck did not save a production staff permission change, log in as the synthetic staff user, or prove live role-scoped actions after login. CUST3 remains locally covered and has older production evidence in the 2026-12-24 checkpoint; it is not upgraded to a new live-pass claim here.
- The reference demo's exact role-management UI was not rechecked in this slice.
- **Conclusion:** CUST1 and CUST2 UI behavior are LIVE_PASS for the two measurements/actions above; role persistence and the full app goal remain open.

## Recheck on clean `origin/main` — 2026-12-31

- **FACT (BASE):** Clean checkout `/private/tmp/center-edu-class-list-detail-20261222` was created at `d4ddd1af3da8c2237d926fe233c12fa94fa0fb02`; a fresh `git fetch origin main` resolved to the same SHA. The prior checkout at `/private/tmp/center-edu-whole-app-20261229` still has its two uncommitted files and was not reset or staged.
- **FACT (LOCAL):** `python3 -m unittest tests.test_staff_permission_groups -v` — 18/18 passed. `CENTER_EDU_VISUAL_CAPTURE_DIR=/private/tmp/easyup-customer-fixes-20261231 node tests/browser/customer-feedback-login-permissions.mjs` — PASS. It used a temporary SQLite database that the test removes, checked login title measurements across 360/390/430/768/1280/1440 widths, admin and staff-manager multi-group creation/edit/reload, API read-back, active-session revocation, modal keyboard behavior, reduced motion and mobile overflow.
- Screenshots from this fresh run: `/private/tmp/easyup-customer-fixes-20261231/01-login-desktop.png`, `02-login-mobile.png`, `03-admin-create-six-groups-mobile.png`, `03-admin-edit-existing-staff-permissions.png`, and `05-admin-list-after-permission-edit.png`. Desktop login, mobile create and desktop edit captures were visually reviewed. The browser run is local evidence; it is not a new production staff write.
- Production deployed `d4ddd1a` per the release receipt, but this local rerun alone does not establish a new authenticated live check after that SHA. Exact demo permission UI and CUST3 production role-scoped actions remain UNKNOWN/open.
