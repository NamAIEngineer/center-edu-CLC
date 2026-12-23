# CRM owner-scoped actions — 2026-12-23

## Result

**Status: LOCAL_PASS.** The code and browser checks in this report ran against disposable local SQLite databases. Deployment, live EasyUp behavior, and exact demo parity are not covered by this result.

## Change under test

- Added a nullable `sale_owner_user_id` foreign key to prospects. Existing records remain readable; legacy owner labels resolve only when a normalized Unicode match points to one active Sale account in the tenant.
- New assignments and bulk transfers use account IDs. A Sale-only user creates a lead assigned to their own account and cannot assign another Sale. CRM managers can transfer assignment; they do not gain care-write access to leads assigned to another Sale.
- Staff can edit/care for an assigned lead only when they are its resolved owner. Unassigned records preserve the existing write behavior. Read visibility continues to use existing route and branch rules.
- CRM action menus and forms expose Sale owner selection by ID and omit care/edit/delete actions for a non-owner. The edit form does not submit hidden owner data; reassignment goes through the bulk transfer action.
- The existing Sale-only training/enrollment and student/contract-delete restrictions remain covered by their permission-group tests.

## Proof

The focused Python command passed **34/34** tests:

```text
python3 -m unittest tests.test_crm_owner_scope tests.test_crm_bulk_potential_transfer tests.test_crm_lead_contract_conversion tests.test_crm_customer_subroutes tests.test_crm_supervision tests.test_crm_http_role_guards tests.test_staff_permission_groups -v
```

Disposable Chromium workflows passed:

- `node tests/browser/crm-bulk-potential-transfer.mjs` — transfer by account ID on both CRM/Sale routes, Sale-scope export, old-owner care denial, mobile fit, loading, reload, and care-history retention.
- `node tests/browser/crm-customer-views-loading.mjs` — raw-customer and generic W3 CRUD pending/error/retry states, duplicate prevention, persistence, reduced motion, mobile, and no page errors.
- `node tests/browser/crm-revenue-workflow.mjs` — appointment search/status/action/date-range/detail/export/reload plus revenue create/search/edit/reload/mobile.
- `node tests/browser/potential-postsave-actions.mjs` — lead creation and post-save care/trial/test/waitlist/contract/student/parent/invoice flows, reloads, role action restrictions, and deletion preserving independent contract history.

The post-save flow created only local synthetic data on a fresh `--production-bootstrap` SQLite file. Its harness removed the temporary database in a `finally` cleanup. No workspace, demo, or production business database was opened or modified.

The mobile transfer form, old-owner action menu, and retained care history were visually inspected. Selected screenshots are stored with this report:

- [Transfer form at mobile width](screenshots/bulk-final/crm-bulk-transfer-form-mobile.png)
- [Actions available to a non-owner Sale](screenshots/bulk-final/crm-bulk-transfer-sale-not-owner-actions.png)
- [Care history after reassignment](screenshots/bulk-final/crm-bulk-transfer-care-history-retained.png)

Additional local screenshot runs are in the ignored `screenshots/` subfolders for customer-loading, post-save, and revenue captures. They are working evidence on this checkout, not part of the published report unless separately tracked.

## Limits and next checks

- This has not been deployed or replayed on `https://easyupenglish.edu.vn/`; no live claim is made.
- The reference demo was not written to or exercised in this slice, so exact owner/transfer UI parity is UNKNOWN.
- Finance invoice approval, contract/student enrollment eligibility, and all direct/bulk enrollment approval gates remain open under A15. Invoice approval must remain distinct from collecting money.
- Full application menu, role, responsive, teacher/parent, print, and report acceptance remains open under the broader goal.
