# App-management action loading feedback fix — 2026-12-22

Acceptance addressed: **A1–A3** and **V1–V3**. Constraints **C1–C3** observed. This is a verified incremental release; it does not close whole-app parity.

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

This fix covers the shared confirmation helper and the app-management actions exercised above. It does not establish action-specific loading feedback on every screen or full demo parity.

## Release and independent production check — 2026-12-23

- Exact runtime commit `6c260a382b63752273d67f19a163bcff51150137` is on `origin/main` and was deployed by the authorized VPS release agent from prior release `f13d3dcea7eb22a27aca060a66ff78185170b339`.
- The release agent reports an online SQLite backup with integrity check at `/var/lib/center-edu-backups/pre-6c260a382b63752273d67f19a163bcff51150137-20261223.sqlite3`, mode `0600`; service active; internal and public health passed; no database restore or business-record writes; no rollback required. Receipt: `/Users/nam/Documents/ChatGPT/AI Agentic OS 2/edu-customer-followup-20261222/release-receipt.md`.
- Independent controller check: cache-busted GET `https://easyupenglish.edu.vn/api/health` returned HTTP 200 with `ok: true`; GET `https://easyupenglish.edu.vn/app.js` returned HTTP 200. Served SHA-256 `fdb871f166d7b97c3ce2189f4b178b3a515b482d8494296065b86a35b9bdae61` matches local `static/app.js` byte-for-byte.
- No authenticated production CRUD action was performed for this release batch. Public asset verification and local disposable-database browser evidence establish this fix only; screen-by-screen CRUD feedback, teacher/parent acceptance, and whole-app demo parity remain open.
