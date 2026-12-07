# CRM bulk transfer QA — 2026-12-07

## Scope

Verified on an isolated local SQLite database. The live demo was inspected read-only for route parity; no demo data was changed.

## Results

- Admin can select multiple prospects, assign a sale owner, optionally select an active branch from the authenticated branch scope, and submit one atomic bulk transfer.
- CRM manager staff can use the same flow. Sale-only staff do not see the bulk transfer action; the API rejects bulk transfer and attempts to reassign branch or sale owner.
- If any selected prospect is unavailable, the API rejects the request before changing any selected row.
- Existing prospect rows are updated in place, preserving their care-history links.
- After reload, the owner and branch changes persist and care history remains available.
- The mobile dialog fits a 390 px viewport without horizontal overflow. Form fields remain reachable by scrolling.
- The submit button shows a loading spinner while the transfer is pending. Errors are shown in Vietnamese.
- The authenticated demo Admin can export prospects and open the transfer dialog from `/sale/potential/index`. Local initially hid both route actions; the Admin transfer handler was also restricted to `/crm/potential/index`. Local now exposes Excel with `scope=sale` and permits Admin transfer from both routes. Sale-only users can export the Sale view but still cannot see or call bulk transfer.

## Verification

- `python3 -m unittest tests.test_crm_bulk_potential_transfer -v` — 4 passed.
- `node tests/browser/crm-bulk-potential-transfer.mjs` — passed Admin transfer from CRM and Sale routes, Sale-view CSV downloads for Admin and Sale-only with `scope=sale`, CRM manager access on CRM, Sale UI/API denial, mobile layout, loading state, persistence and retained care history.
- Browser runtime reported no page errors.

## Screenshots

- `screenshots/crm-bulk-transfer-list.png`
- `screenshots/crm-bulk-transfer-form-desktop.png`
- `screenshots/crm-bulk-transfer-form-mobile.png`
- `screenshots/crm-bulk-transfer-loading.png`
- `screenshots/crm-bulk-transfer-after-reload.png`
- `screenshots/crm-bulk-transfer-care-history-retained.png`
- `screenshots/crm-bulk-transfer-sale-admin-list.png` — Admin sees Excel and transfer on the Sale route.
- `screenshots/crm-bulk-transfer-sale-edit-assignments-locked.png`

This proves the local workflow only. Demo parity and production rollout remain separate acceptance steps.
