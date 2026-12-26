# EasyUp login branding and multi-permission QA — 2026-12-26

## Result

- **CUST1 — LOCAL_PASS:** the login heading uses the configured EasyUp name at a compact responsive size, with no horizontal overflow across 360, 390, 430, 768, 1280, and 1440 px checks. The 390 px view uses a readable 21 px heading; the 1440 px view uses about 26 px.
- **CUST1 — LIVE_READ_ONLY:** the public brand API returns the requested center name, address, hotline, website, and an `image/png` logo of 17,985 bytes. The live login screenshot shows the red EasyUp mark and the compact center name. This confirms the currently served configuration and display; the candidate below is not live yet.
- **CUST2 — LOCAL_PASS:** Admin can select five groups with separate checkboxes by ordinary clicks, save, edit the same staff account, remove selected groups, and reload with the two remaining groups persisted. The 390 px check verifies single-column choices, independent tap toggling, keyboard `Space` toggling without modifiers, and save from the mobile viewport.
- **CUST2 — LOCAL_PASS:** a staff manager can grant only permission groups it currently holds; it cannot grant `Giám đốc trung tâm`. Revocation takes effect before SPA and browser-history navigation. When `/api/auth/me` is unavailable, the protected screen fails closed.
- **NOT LIVE:** these behavior checks ran on the published candidate locally. Production remains on `af279718c224a0bf1311f2df9d04a6034348c902`; the current `main` candidate is `71f7dd6d5fddf2e90706dc55b132469a0a5a87b5`.

## Evidence

- `CENTER_EDU_TEST_BRAND_LOGO_PATH=/tmp/easyup-live-brand-qa-logo.png CENTER_EDU_VISUAL_CAPTURE_DIR=docs/qa/customer-feedback-login-permissions-20261226/screenshots node tests/browser/customer-feedback-login-permissions.mjs` — PASS after adding the mobile tap, keyboard, and save assertions.
- `python3 -m unittest tests.test_staff_permission_groups -q` — 14/14 PASS in the same checkout; it was rerun before the browser-test-only addition.
- `python3 test_all.py` — freshly completed **484/484 PASS** after the mobile regression addition: 110 root, 346 under `tests/`, and 28 under `modules/tests/`. Runtime source was unchanged by the test and documentation additions.
- `node --check tests/browser/customer-feedback-login-permissions.mjs` and `git diff --check` — PASS.
- The browser workflow created staff records only in its temporary SQLite database and removed the database at exit. No workspace, demo, or production business rows were written.
- The public EasyUp logo was fetched by GET from `/api/brand` and used as a local test input. No production configuration was changed.

Screenshots were visually reviewed:

- [Local login — desktop](screenshots/01-login-desktop.png)
- [Local login — mobile, 390 px](screenshots/02-login-mobile.png)
- [Local Admin create — five groups selected](screenshots/02-admin-create-five-groups-selected.png)
- [Local Admin create — mobile, five groups selected](screenshots/03-admin-create-five-groups-mobile.png)
- [Local Admin edit — existing groups loaded](screenshots/03-admin-edit-existing-staff-permissions.png)
- [Local Admin list — edited groups persisted](screenshots/05-admin-list-after-permission-edit.png)
- [Local session after training permission revoke](screenshots/08-existing-session-after-training-permission-revoked.png)
- [Live login — read-only capture](screenshots/live-login-desktop-read-only.png)

## Release and remaining work

- Runtime source candidate `71f7dd6d5fddf2e90706dc55b132469a0a5a87b5` is descended from the current live `af27971`; it contains the class absence-threshold slice and staff authorization refresh plus intervening documentation commits. The later `636b915e4389cbd4bf4bbd908dd1b4da0b41d980` is now `origin/main`; it adds only browser assertions and QA evidence, with no runtime source changes. The runtime app bundle differs from live (`static/app.js` SHA-256 `0ae4eea4ce6cf9d586143452ea78c6b25377903f078f1d704381e98c6a32d1da`; public `/app.js` SHA-256 `27a0ca8210756aa8227ed8469d5239153728e35e79985653ce830a6bd124e0a2`).
- The tested runtime candidate has been handed to the existing VPS release owner; the exact current `main` SHA is `636b915e4389cbd4bf4bbd908dd1b4da0b41d980`. This builder did not write the production database or perform deployment.
- **UNKNOWN / OPEN:** live staff permission create/edit/reload and active-session revoke have not been performed on an owned production staff account. Teacher/parent exact demo-role parity, teacher/parent live login, invoice line-payment allocation, the full menu/action/role matrix, and remaining responsive/motion states remain open.
- Continue the same whole-app goal after the release owner reports deployment. Verify deployed SHA and repeat owned live role checks before marking CUST1/CUST2 `LIVE_PASS`.
