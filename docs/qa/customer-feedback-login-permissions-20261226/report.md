# EasyUp login branding and multi-permission QA — 2026-12-26

> **Status update (2026-12-26):** The local checks below remain valid. Release and live-state bullets in the original snapshot record what was known before the fresh production recheck at the end of this report; that section is the current status for CUST1/CUST2.

## Result

- **CUST1 — LOCAL_PASS:** the login heading uses the configured EasyUp name at a compact responsive size, with no horizontal overflow across 360, 390, 430, 768, 1280, and 1440 px checks. The 390 px view uses a readable 21 px heading; the 1440 px view uses about 26 px.
- **CUST1 — LIVE_READ_ONLY (earlier snapshot):** the public brand API returned the requested center name, address, hotline, website, and an `image/png` logo of 17,985 bytes. The live login screenshot showed the red EasyUp mark and compact center name. The later viewport recheck is recorded at the end of this report.
- **CUST2 — LOCAL_PASS:** Admin can select five groups with separate checkboxes by ordinary clicks, save, edit the same staff account, remove selected groups, and reload with the two remaining groups persisted. The 390 px check verifies single-column choices, independent tap toggling, keyboard `Space` toggling without modifiers, and save from the mobile viewport.
- **CUST2 — LOCAL_PASS:** a staff manager can grant only permission groups it currently holds; it cannot grant `Giám đốc trung tâm`. Revocation takes effect before SPA and browser-history navigation. When `/api/auth/me` is unavailable, the protected screen fails closed.
- **EARLIER RELEASE SNAPSHOT:** these behavior checks ran locally against the candidate available at that time. Production and `main` were recorded as `af279718c224a0bf1311f2df9d04a6034348c902` and `71f7dd6d5fddf2e90706dc55b132469a0a5a87b5`, respectively. Later source and live asset checks are recorded below.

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
- **UNKNOWN / OPEN (earlier snapshot):** at that point, live staff permission create/edit/reload and active-session revoke had not been performed on an owned production staff account. The later recheck below now covers Admin edit/save/reload for one existing inactive fixture only. Teacher/parent exact demo-role parity, teacher/parent live login, invoice line-payment allocation, the full menu/action/role matrix, and remaining responsive/motion states remain open.
- Continue the same whole-app goal. Verify the deployed SHA and repeat owned live checks as each runtime slice is released; the later CUST1/CUST2 evidence below is limited to the paths explicitly exercised.

## Fresh live recheck — 2026-12-26

- **CUST1 — LIVE_PASS:** read-only public login checks at 390 × 844 and 1440 × 900 rendered the full EasyUp name at 21 px and 25.92 px. The login button stayed inside both viewports and document width matched viewport width. The desktop title wraps to three lines but remains readable and complete. The brand API returned the requested name, address, hotline and website plus a PNG logo.
- **CUST2 — LIVE_PARTIAL:** Admin edited only the previously owned, inactive synthetic staff fixture `qa_cust2_live_20261224_01` (staff id 7). Starting groups were CRM and Training. On the 390 px edit form, ordinary checkbox activation added Finance while preserving the original two; the live save returned three groups and reload retained them. A second edit removed Finance; both the immediate API read and a full-page reload returned the original two groups. The fixture remained inactive. No other staff record or financial data was changed.
- The current public `/app.js` SHA-256 is `0ae4eea4ce6cf9d586143452ea78c6b25377903f078f1d704381e98c6a32d1da`, matching source at `a81e09c`; `/app.css` SHA-256 is `941f685508f0ff70f877f659adf679c0020688f4807476d6db287920dd423823`, matching source at `c71f250`. At the time of this live check, `origin/main` was `3691ea09dea1d28dc54da8d9be264f7cc5f83319`; a later docs-only commit `bdf856b188050b6d40568792ca5adc1f228c6c51` changed no runtime asset. The current main runtime is still not verified live. These checks prove only the observed login and Admin permission-edit flows; manager grant limits, live permission-create, and later runtime slices remain open.
- The Admin session was logged out through the app's normal logout path after the check.

Fresh live screenshots:

- [Login at 390 px](screenshots/live-login-mobile-390-20261226.png)
- [Login at 1440 px](screenshots/live-login-desktop-1440-20261226.png)
- [Staff edit with three groups selected](screenshots/live-staff-permissions-three-groups-390-20261226.png)
- [Staff edit restored to two groups](screenshots/live-staff-permissions-restored-390-20261226.png)

## Current-main retest — 2026-12-26

- Exact source candidate: `7d5fa7b679fa06d743799ea449031eaef2a29fc2`, equal to fetched `origin/main` before this documentation update.
- `python3 -m unittest tests.test_staff_permission_groups -v` passed **14/14**. `tests/browser/customer-feedback-login-permissions.mjs` passed against isolated SQLite, including login title desktop/mobile, five independent group choices, keyboard toggle, staff create and API read-back, Admin edit/reload, active-session revocation, browser-back denial, and fail-closed authorization refresh.
- `python3 test_all.py` passed **484/484** in a detached worktree at exact `7d5fa7b`: 110 root tests, 346 under `tests/`, and 28 under `modules/tests/`. The temporary worktree was removed; the existing primary-worktree dirty files were preserved.
- New local captures from this retest are in [`current-main retest screenshots`](screenshots/current-main-retest-20261226/): [desktop login](screenshots/current-main-retest-20261226/01-login-desktop.png), [mobile login](screenshots/current-main-retest-20261226/02-login-mobile.png), [five groups selected](screenshots/current-main-retest-20261226/02-admin-create-five-groups-selected.png), [Admin edit form](screenshots/current-main-retest-20261226/03-admin-edit-existing-staff-permissions.png), [saved groups after reload](screenshots/current-main-retest-20261226/05-admin-list-after-permission-edit.png), and [active session after revoke](screenshots/current-main-retest-20261226/08-existing-session-after-training-permission-revoked.png).
- A fresh public GET returned HTTP 200 from `/api/health`. Public `/app.css` and `/app.js` matched the source blobs at `71f7dd6d5fddf2e90706dc55b132469a0a5a87b5`, which includes the compact title rule and checkbox-based create/edit UI. The current runtime at `7d5fa7b` is not the public asset version. This turn made no authenticated live writes; the earlier owned-Staff edit/reload evidence remains the only live mutation proof documented above.
- **Release remains open:** reconcile with the sole VPS release owner whether the exact `7d5fa7b` runtime deployment is in progress. Preserve the active database and return a release receipt before marking this current-main runtime deployed or repeating production acceptance against it.
