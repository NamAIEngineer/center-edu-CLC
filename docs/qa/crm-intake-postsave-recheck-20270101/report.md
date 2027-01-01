# CRM intake and post-save workflow recheck — 2027-01-01

**Scope:** Current-source CRM workflows on disposable local SQLite with synthetic staff, branches, prospects, guardians, courses, contracts, invoices and enrollments. No demo or production business data was written.

## Evidence

- **FACT (API):** `python3 -m unittest tests.test_crm_care_chains tests.test_crm_http_role_guards tests.test_crm_return_to_raw -v` passed **27/27**. `python3 -m unittest tests.test_crm_postsave_browser tests.test_crm_lead_contract_conversion -v` passed **6/6**. The suites covered care-chain persistence, raw-return and branch scope, anonymous/teacher/finance boundaries, and prospect-to-student/guardian conversion.
- **FACT (RAW INTAKE BROWSER):** `tests/browser/crm-raw-intake.mjs` passed: selected-branch create, province/ward dependency, student and parent details, course/purpose/custom-course fields, reload/edit, CSV export/import, and 390 px form containment; no browser console errors.
- **FACT (CARE CHAIN BROWSER):** `tests/browser/crm-care-chain-workflow.mjs` passed create/append/new-empty-chain, reload, retained chain history and owner labels. At 390 px the document was 390 px wide and the dialog 350 px; no page errors.
- **FACT (POST-SAVE BROWSER):** `tests/browser/potential-postsave-actions.mjs` passed on a fresh local server with disposable SQLite. A saved/reloaded prospect exposed its action menu. Admin actions opened care, trial, test appointment, test score, waitlist, contract, prepaid invoice, class-enrollment and call-history flows. The contract conversion saved the linked student and guardians; class enrollment approval persisted after reload. Sale could create/reload a lead and record care, while contract and invoice actions were hidden/denied. The test also verified loading/duplicate-submit protection, selected-branch defaults, reachable long-form save actions, and independent contract history after deleting the synthetic lead.
- **FACT (MENU VIEWPORTS):** Post-save action geometry passed at 414 × 700 and 848 × 650; the popup stayed within the viewport and outside the sidebar. Screenshots show the Admin and Sale menu contents separately.
- **FACT (VISUAL):** Reviewed the [raw intake desktop form](screenshots/crm-raw-intake-create-desktop.png), [raw intake mobile form](screenshots/crm-raw-intake-create-mobile.png), [Admin post-save menu](screenshots/01-admin-post-save-actions.png), [mobile post-save menu](screenshots/post-save-menu-414x700.png), [Sale post-save actions](screenshots/sale-actions-menu.png), [student after conversion and reload](screenshots/07bb-converted-student-after-reload.png), and [guardian after conversion and reload](screenshots/07cc-converted-parent-after-reload.png).
- **FACT (DATA BOUNDARY):** Each browser flow used disposable SQLite. The post-save workflow used an ephemeral localhost server and password; the server and temporary DB were stopped and removed after the run.

## Limits

- **UNKNOWN (DEMO):** The exact authenticated demo CRM action menu, role visibility and full form parity were not newly observed in this run.
- This confirms local behavior only. Current production persistence, all staff-role combinations and broader finance/report/menu/responsive/motion acceptance remain open.
