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
