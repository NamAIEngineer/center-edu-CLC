# CRM prospect, post-save and follow-up QA — 2027-01-02

## Verified checkout and data boundary

- **FACT:** QA ran from the clean current-main worktree at `e3f395cdbf127e0323b57bcb031f4c3d81994be2` before the docs-only QA commit `1d9e848`.
- **FACT:** All write flows used per-test temporary SQLite databases. Browser harnesses removed those databases in `finally`; no demo, workspace or production business data was written.

## Results

- `python3 -m unittest tests.test_crm_lead_contract_conversion tests.test_crm_owner_scope tests.test_crm_http_role_guards tests.test_crm_care_chains tests.test_crm_bulk_potential_transfer tests.test_crm_return_to_raw -v` — **42/42 passed**.
- `python3 -m unittest tests.test_crm_postsave_browser -v` — **1/1 passed**. Admin prospect create/save exposes the next-step action menu; saved care, trial, test/score, waitlist, class, contract conversion, linked student/parent, enrollment approval, prepaid invoice, Sale care and call history persist through reload. Sale does not receive contract or invoice actions. The test also checks delete boundaries and preserves independent contract history.
- `node tests/browser/crm-care-chain-workflow.mjs` — **PASS** for create, append, owner and field persistence through reload, loading feedback, and mobile. At 390 px the document was 390 px and the dialog 350 px.
- `node tests/browser/crm-raw-intake.mjs` — **PASS** for branch selection, dependent province/ward choices (34 provinces and 126 Hanoi wards), student/guardian/course fields, CSV, reload/edit and 390 px containment. No browser errors.
- `node tests/browser/crm-bulk-potential-transfer.mjs` — **PASS** for row/bulk transfer, owner-scoped status, manager-only transfer, Sale CSV scope, old-owner write denial, mobile fit, loading, reload and retained care history.

## Reviewed screenshots

- Admin next-step menu after save: `docs/qa/whole-app-recheck-20270102/crm/postsave/00d-post-save-next-steps-admin.png`
- Sale mobile next-step menu: `docs/qa/whole-app-recheck-20270102/crm/postsave/10b-post-save-next-steps-sale-mobile.png`
- Raw customer intake on mobile: `docs/qa/whole-app-recheck-20270102/crm/raw-intake/crm-raw-intake-create-mobile.png`
- Care-chain form on mobile: `docs/qa/whole-app-recheck-20270102/crm/care-chain/09-mobile-first-care-record-form-390x844.png`
- Sale without transfer authority: `docs/qa/whole-app-recheck-20270102/crm/bulk-transfer/crm-bulk-transfer-sale-not-owner-actions.png`

## Limits

- **FACT:** Current local flows did not reproduce the reported missing post-save actions.
- **UNKNOWN:** Exact fresh demo create-to-next-step persistence and role-specific action-menu parity. This recheck did not log into or write to the demo; prior production deployment evidence was not replayed as part of this local run.
- No runtime code changed. CRM workflow QA passed locally; the exact demo comparison remains open, so `CRM-001` and whole-app acceptance remain **IN_PROGRESS**.
