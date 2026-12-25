# Finance contract mobile scroll QA — 2026-12-25

## Scope

Verified the local `/finance/contract` list on a fresh 390×844 page using an isolated SQLite database and a synthetic overdue contract. The route shares its list renderer with `/sale/contract`; no finance action was invoked as Sale.

## Change

- Added a mobile-only “Vuốt ngang bảng để xem các cột còn lại.” hint before the contract table.
- Marked the table wrapper as a named, focusable region so screen-reader and keyboard users can identify and reach the horizontal scroller.
- Added browser assertions for zero document-level horizontal overflow, a wider-than-viewport table, visible mobile hint, the accessibility attributes, and a horizontal wheel gesture that advances the table's `scrollLeft`.

## Evidence

- Browser command: `CENTER_EDU_VISUAL_CAPTURE_DIR=/tmp/easyup-contract-balance-20261225 node tests/browser/finance-contract-balance-workflow.mjs` — **PASS 1/1**.
- The same browser journey verified overdue/paid derived status, visible balance, stale-write conflict rejection, reload, save and reload persistence.
- `python3 test_all.py` — **PASS 483 tests** (110 root, 345 in `tests/`, 28 in `modules/tests/`) after the UI change.
- Screenshot pair: [desktop contract list](screenshots/contract-overdue-desktop.png) and [mobile contract list at 390×844](screenshots/contract-overdue-mobile-390x844.png).
- Screenshot inspection: the mobile hint is visible immediately above the table headers; the page itself stays within 390 px, while the table has its own horizontal scroll region.
- The local browser workflow used a disposable SQLite file under the OS temporary directory and removed it in its `finally` block. No workspace, demo or production database was written.

## Limits and next action

- Screenshots use the test database's default Center Online brand. They are responsive/layout evidence, not EasyUp-brand evidence.
- This proves the local route only. It does not prove production is serving the tested assets or that every contract action is live-parity verified. Confirm the release owner's deployment receipt, then verify the active live SHA and inspect the live mobile route before closing this item.
