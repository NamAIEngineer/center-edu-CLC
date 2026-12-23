# App management workflow recheck — 2026-12-23

## Local isolated result

`tests/browser/app-management-invoice-workflow.mjs` passed against a disposable local SQLite database. The browser flow exercised:

1. Create an app registration and verify student/access-period fields.
2. Activate app access.
3. Create the linked app-fee invoice.
4. Record partial payment, then full payment, and verify the fee state synchronizes.
5. Lock and unlock app access.
6. Delete an unlinked registration and verify the Sale role's available actions.
7. Exercise the load-error retry state and the pending labels/spinners for invoice creation, lock, unlock and delete.
8. Check the 390 px mobile table; document overflow was **0 px** and the horizontal-scroll hint remained visible.

The script used a temporary database and random local test credentials. Its cleanup path removed the disposable data. No demo, workspace or production database was used.

## Screenshots

- [Creating the separate app-fee invoice](screenshots/07-create-invoice-saving.png)
- [Partial payment state](screenshots/10-partially-paid.png)
- [Fully paid state](screenshots/11-fully-paid.png)
- [390 px app-management list](screenshots/15-mobile-paid-registration.png)
- [Load error and retry feedback](screenshots/17-load-error-retry.png)

## Scope boundary

This confirms the local implementation of the requested registration period, active/locked app status, linked fee invoice and collection status. Exact demo app-management layout and role parity remain **UNKNOWN**; `APP-001` remains `IN_PROGRESS`. No new production write or deployment was made in this recheck.
