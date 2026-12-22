# App-management action loading feedback fix — 2026-12-22

Acceptance addressed: **A1–A2**. Constraints: **C1–C3**. Release acceptance **A3** and post-release checks **V2–V3** remain pending.

## Finding

Visual review of the app-management browser run showed that the shared confirmation dialog displayed a delete-in-progress label during non-delete actions, including creation of an app-fee invoice. This was a real UI copy defect in the shared confirmation helper.

## Change and proof

- The confirmation helper now accepts an action-specific pending label. Delete confirmations keep `Đang xóa…`; app-fee invoice creation, app lock and app unlock show their matching in-progress action.
- `tests/browser/app-management-invoice-workflow.mjs` now delays these local API requests and asserts the spinner, disabled state and visible pending label for invoice creation, lock, unlock and delete.
- The browser flow passed on a disposable SQLite database: app registration, activation, linked fee invoice, partial/full payment sync, lock/unlock, unlinked deletion and Sale action permissions. Mobile overflow remained 0px; the script removed its temp database on completion.
- Screenshots were captured during the actual pending state and visually reviewed:
  - [Creating app-fee invoice](screenshots/07-create-invoice-saving.png)
  - [Locking app access](screenshots/18-lock-saving.png)
  - [Opening app access](screenshots/19-unlock-saving.png)
  - [Deleting an unlinked registration](screenshots/20-delete-saving.png)

## Boundary

This fix covers the shared confirmation helper and app-management actions exercised above. It does not establish action-specific loading feedback on every screen, full demo parity, or production behavior. The runtime commit still requires publication and a release-agent receipt before this fix is called live.
