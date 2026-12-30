# EasyUp whole-app audit checkpoint

**Date:** 2026-12-30

**Status:** Active, partial slice

**Base:** d0009b449782f81e29fd19f5b7bfeb9345df5d1f (HEAD and origin/main at audit start)

## Scope completed in this slice

- Modeled CRM care chains as durable records separate from care-history events. Existing follow-up rows are migrated additively and remain readable through the legacy care_chain_id projection.
- Added POST /api/potential-customers/{id}/care-chains. The unchecked demo option creates an empty chain; the checked option creates the chain with its first history event. Quick follow-up events append to the latest active chain, creating one if the prospect has no active chain.
- Fixed the demo parity gap found during the fresh-prospect comparison: new prospects now receive their first empty care chain in the same SQLite transaction as the prospect, branch mapping and audit event. Legacy prospects with no prior care history receive one idempotent default chain on migration; it keeps the original sale owner and does not invent a historical creator.
- The CRM modal now shows the prospect name and current chain count, keeps follow-up fields hidden until selected, and uses Vietnamese action labels. The detail modal shows empty chains and persisted events after reload.
- Added an accessible quick-care dialog with duplicate-submit loading state and an alert region for failures.
- Corrected the staff-permission browser evidence: the mobile create screenshot now asserts that the staff form is open and names its one permitted group accurately.

## Evidence and proof

- Demo CenterOnline (live, 2026-12-30): signed in through the isolated ORCA headless browser and opened `/crm/potential/index?page=1`. The owned synthetic row `QA Care Chain Evidence 20261230` / `QA-CARE-CHAIN-EVIDENCE-20261230` appeared first. Its row menu contains `Tạo chuỗi mới`; the form reported one current chain. The unchecked state showed only the checkbox; checking it revealed Sale, action, date, result, course, classification, satisfaction and note fields. The form was closed with `Hủy` without saving. During a separate check of the canceled-lead state, this synthetic row was changed from `Khách hàng mới` to `Đã hủy tư vấn`. Attempts to restore it through the demo's existing status-update function using values `0` and `1` returned HTTP 503, so the row currently remains `Đã hủy tư vấn`. Do not describe this demo session as read-only or claim the fixture was restored; the live owner should restore it through a supported admin path before using that fixture again.
- Saved demo screenshots `demo/unchecked-create-chain-modal.png` and `demo/checked-create-chain-modal.png` show the same field-toggle flow on an earlier synthetic QA row. The previously documented `demo/new-prospect-one-default-chain.png` file is absent, so it is no longer claimed as retained screenshot evidence; the current live row/count observation is supported by the browser snapshot.
- Disposable local SQLite API/browser fixtures: default chain on create, additive/idempotent migration of an old no-history prospect, duplicate-create rollback, quick-event append, separate chain, owner and field persistence, reload, empty-chain detail and mobile layout passed. At 390px, document width remained 390px and modal width was 350px. Browser output: `{"passed":true,"careChains":"create/append/reload/owner/fields/loading/mobile","mobile":{"viewport":390,"document":390,"dialog":350}}`.
- Local staff-permission and login browser flow passed again on 2026-12-30, including create/edit/reload of multiple groups, active-session revocation and the corrected mobile screenshot. This is local QA, not a fresh live permission write.
- EasyUp live (read-only, 2026-12-30): admin login succeeded. On `/center/staff`, the create form exposed independent permission checkboxes; ordinary clicks selected CRM, Finance and Training together, then unchecking Finance left CRM and Training selected and updated the count. I opened the owned synthetic staff fixture `QA CUST2 LIVE 20261224` and confirmed its existing CRM and Training groups were checked independently in the edit form. Both forms were closed with `Hủy`; no production save was submitted. This proves the live create/edit control behavior, not live save/reload persistence or the synthetic account's login/session scope.
- `python3 -m unittest tests.test_crm_care_chains tests.test_crm_customer_subroutes tests.test_staff_permission_groups -v` — 26 passed on 2026-12-30.
- `python3 test_all.py` — 363 tests passed, followed by 28 tests in `modules/tests`; 391 passed in total on 2026-12-30 after the legacy-schema migration fix.
- node tests/browser/crm-care-chain-workflow.mjs with disposable DB — passed on 2026-12-30; screenshots were regenerated under /private/tmp/easyup-crm-care-chain-20261230-final and copied into this folder.
- node tests/browser/customer-feedback-login-permissions.mjs with disposable DB — passed.
- node --check static/app.js, both browser test syntax checks, and git diff --check — passed.

## Remaining work and release state

- The demo's add-customer form request returned HTTP 504 during a read-only schema inspection. The demo's status-update endpoint returned HTTP 503 for both attempted restoration values. Its active-opportunity guard for starting a chain was not exercised again with a fresh owned fixture; equivalent behavior in the rebuild remains unverified.
- Whole-app parity remains open: admissions through enrollment and class flows, training, finance/invoices/debt/reports, all remaining menus and permissions, EasyUp invoice branding/print, teacher and parent apps, responsive coverage and motion.
- No EasyUp production data was changed. The production app was not deployed or live-smoke-tested for this slice. Publishing the exact tested commit to main and sending that SHA to the designated VPS release owner are pending.
- Previously dirty files outside this evidence folder and the CRM/permission implementation were left untouched.

## Evidence files

- CRM: care-chain/01-new-chain-form.png, 02-new-chain-filled.png, 03-new-chain-after-reload.png, 04-quick-followup-form.png, 05-two-chains-after-reload.png, 06-empty-chain-form.png, 07-empty-chain-after-reload.png, 08-mobile-empty-chain-form-390x844.png, 09-mobile-first-care-record-form-390x844.png, saving-new-chain.png, saving-second-chain.png, saving-empty-chain.png and saving-mobile-chain.png; the current 01 image displays one default chain.
- Demo: `demo/unchecked-create-chain-modal.png` and `demo/checked-create-chain-modal.png` show the option toggle on an earlier synthetic prospect. The current live row/count observation was checked in the browser, but no new screenshot was saved because the list viewport included unrelated customer rows.
- Login and permissions: permissions/01-login-desktop.png, 02-login-mobile.png, 02-admin-create-six-groups-selected.png, 03-admin-create-six-groups-mobile.png, 03-admin-edit-existing-staff-permissions.png, 04-staff-list-after-save.png, 05-admin-list-after-permission-edit.png, 06-account-menu-open-before-logout.png, 07-account-menu-closed-after-login.png, 08-existing-session-after-training-permission-revoked.png, 09-browser-back-after-training-permission-revoked.png, 10-auth-refresh-unavailable-fail-closed.png, 11-manager-edit-multiple-permission-groups.png, 12-manager-multiple-groups-after-reload.png, 13-manager-create-one-authorized-group-mobile.png.
