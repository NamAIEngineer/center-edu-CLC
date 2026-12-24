# CRM invoice preparation and approval QA — 2026-12-24

**Status: LOCAL_PASS; MAIN_PUBLISHED: `0cae6080e87656a3763b6d19014af00a3bda5b7c`; DEPLOYED: NOT VERIFIED; LIVE_PASS: NO.** The implementation was tested from base `12569007906e2d5c70379034472deff8283e6d09`. The full EasyUp audit remains active; this report covers only invoice preparation and approval roles.

## Behavior implemented

- **FACT:** A Sale-only account can open the post-save CRM action `Tạo hóa đơn đóng trước`, select the saved lead, enter invoice lines and save/print a `PENDING` invoice. The draft has zero received amount; payment-entry controls are not shown to Sale.
- **FACT:** A staff account with only `Giám đốc trung tâm` can list, view, print and explicitly confirm pending invoices. It cannot create, edit or export invoices. The group receives only `/finance/bill/index`; it does not inherit `Quản lý trung tâm` or Finance permissions.
- **FACT:** Only Admin can grant the new `Giám đốc trung tâm` group. A `Quản lý trung tâm` account without that group is denied the invoice route and approval API.
- **FACT:** Finance and Admin retain invoice edit and collection workflows. Invoice confirmation must use the explicit approval endpoint; create/edit payloads cannot directly change confirmation state. Repeating approval does not add the same payment twice.
- **FACT:** App-fee invoices still require Finance permission. Sale draft access cannot be used to create or collect app-fee invoices.

## Proof run

On isolated temporary SQLite, this focused command passed **32/32 tests**:

    CENTER_EDU_EVIDENCE_DIR=/tmp/easyup-invoice-flow-qa-final python3 -m unittest test_app.CenterEduApiTests.test_finance_survey_and_callcenter_contracts tests.test_staff_permission_groups tests.test_finance_bill_workflow tests.test_app_management tests.test_crm_postsave_browser

The browser journey created an owned local Sale lead, saved and printed one pending draft, logged in as a separate Director-only staff account, confirmed the draft, and read it back with the paid amount still zero. It asserted no Sale payment controls, no Director create/edit/export controls, and no browser page errors. The disposable test database was managed by the wrapper; no demo or production business row was used.

Also passed:

    node --check static/app.js
    node --check tests/browser/potential-postsave-actions.mjs
    python3 -m py_compile app.py modules/permissions.py tests/test_staff_permission_groups.py tests/test_finance_bill_workflow.py tests/test_app_management.py tests/test_crm_postsave_browser.py
    git diff --check

## Screenshots

- [Sale draft form](screenshots/01-sale-invoice-draft-form.png)
- [Saved Sale draft](screenshots/02-sale-invoice-draft-saved.png)
- [Sale draft print preview](screenshots/03-sale-invoice-draft-print-preview.png)
- [Director approval before confirm](screenshots/03-director-approval-pending.png)
- [Director approval after confirm](screenshots/05-director-approval-confirmed.png)

## Limits and next proof

- **UNKNOWN:** The new role flow has not been exercised on public EasyUp. ORCA deployment request `msg_3e11651417c0` is in the single release terminal's inbox; no receipt is present. No production data changed in this QA.
- The print-preview screenshot uses the disposable database's default `Center EDU` brand. EasyUp identity/logo print coverage exists in the separate invoice-brand QA report; the new Sale path still needs live branded print verification.
- **INFERENCE:** The explicit approval boundary prevents an admissions advisor from turning a draft into recognized tuition through the current invoice API path. Class-placement consumption still needs a connected end-to-end check on a separately owned QA learner and class after deployment.
- The additional Director group is a customer-authorized custom role; exact parity with the reference demo's seven-group model is intentionally not claimed.
- Next: obtain the existing release owner's deployment receipt, then verify the deployed SHA, Sale draft path and Director/Finance access on live EasyUp with only owned synthetic records.
