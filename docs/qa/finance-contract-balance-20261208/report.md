# Finance contract transaction verification

Date: 2026-12-08  
Scope: contract balance/status, optimistic edit recovery, and linked class, refund and transfer writes.  
Data boundary: browser and API checks used a disposable SQLite database; no workspace or demo database was changed.

## Results

- `tests/browser/finance-contract-balance-workflow.mjs` passed. The browser showed overdue and paid states from amounts, exposed the version token, rejected a stale edit, reloaded fresh contract data, then saved the updated balance. The page had no browser errors.
- `tests.test_finance_contract_balance`: 5 tests passed. Three tests deliberately bump a contract version after the dependent enrollment/refund/transfer insert, then confirm both writes roll back on the compare-and-swap conflict. Each test also verifies a valid request commits both records together.
- The add-class form now uses one endpoint for enrollment plus contract linking. Refund creation now creates the linked reserve and updates contract state in one transaction. A processed linked transfer now creates its record and marks the contract transferred in the same transaction.
- Form success callbacks are awaited before the success notification. The contract edit conflict action refetches the contract and its context before reopening the form.

## Screenshots

- `screenshots/contract-balance-overdue.png`
- `screenshots/contract-edit-with-version.png`
- `screenshots/contract-edit-conflict-reloaded.png`
- `screenshots/contract-balance-paid-after-save.png`

## Limits

The screen flow was verified locally against the candidate's current finance contract UI. The demo was not mutated. This report does not prove parity for every Finance role or for the newer invoice line-item/payment-schedule implementation on `origin/main`. No production deployment is claimed.
