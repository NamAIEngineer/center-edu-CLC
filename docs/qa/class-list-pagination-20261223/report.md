# Class status filter refresh follow-up — 2026-12-23

## Finding and fix

The class list's multi-select status control dispatched its change correctly, but each change called the full-screen renderer. That replaced the filter strip while the user was still working in its menu, closing the menu and detaching the active checkbox. A second status change could time out or require the user to reopen the filter.

The class list now replaces only its table during filter refreshes, so the selected filters remain mounted while the table shows loading, success, or error state. After each status checkbox change, the menu closes and focus returns to its trigger, matching the interaction observed in the demo. A user can reopen it to make the next selection.

## Verification

- `node --check static/modules/training_routes.js` and `node --check tests/browser/class-list-pagination.mjs` — **PASS**.
- `node tests/browser/class-list-pagination.mjs` — **PASS** on a disposable SQLite fixture. It checks pagination, search, empty state, reload, class detail and course actions, then selects `Chưa học`, confirms the menu closes, reopens it, and unselects `Đang học`. Only the planned test class remains in the table, and there are zero page errors.
- `python3 test_all.py` — **455/455 PASS** (110 root, 317 under `tests/`, 28 under `modules/tests/`) on the preceding class-list change, before this small menu-close/focus follow-up. The focused browser test and syntax checks above passed after the follow-up.
- `tests/browser/class-list-pagination.mjs` captures synthetic QA states and removes its temporary database and sidecars in `finally`.

## Screenshot

- [Status filter closes after each change and shows the planned class](screenshots/class-list-multi-status-filter.png)

The demo's exact multi-select status semantics and broader populated-row/role parity remain unverified. No demo or production data was written.

## Release and live verification

- Commit `d27bf72577279de0da74b01987927a53759ac7a4` is on `origin/main`; the sole release agent confirmed it deployed from prior `43378ddfa8792eb7a14f6d2e15d5f57815838556` with an integrity-checked online backup and rollback target.
- Independent public `/api/health` returned HTTP 200 with `ok: true`; served `/modules/training_routes.js` SHA-256 `46e2803b31c84c0ee8779b1dc6414260c6240d772e885dff396ae1b498c18696` matches the candidate.
- Independent live UI check: selecting `Chưa học` closed the status menu, returned focus to the trigger and showed 3 matching class rows. Selecting `Tất cả` restored the initial filter state. No business data was changed; live class/teacher rows and screenshots were not retained.
- Demo multi-status union/intersection semantics and broader populated-row/role parity remain UNKNOWN.

## Authenticated demo filter check — 2026-12-23 (read-only)

- Opened `/training/class` in the existing authenticated CenterOnline demo profile. The page loaded without an auth redirect; the first page showed 10 rows and the list summary showed 29 classes. No row values were retained.
- The class-status control exposes `Tất cả`, `Chưa học`, `Đang học`, `Sắp kết thúc`, `Đã xong`, `Bị hủy`, and `Chưa có lịch học`. The separate student-status control was `Đang học` throughout.
- With the demo data and that student-status filter: `Tất cả` showed 29 classes; adding `Chưa học` while `Tất cả` stayed selected still showed 29; deselecting `Tất cả` left `Chưa học` and showed 0; selecting only `Đang học` showed 9. Adding/removing status choices caused the dropdown to close after each choice. The filter was restored to `Tất cả` before leaving the page.
- This gives a live reference for the choices, close/reopen interaction and data state, but it cannot establish the intended union/intersection rule for `Chưa học` because the current filtered dataset returned no matching class. The continuation aligned local menu closing/focus behavior with the demo and verified it with a disposable browser run. No demo data was written.
- The demo table contains live class/teacher information, so no demo screenshot or row values were saved. No demo CRUD or business-data write occurred. `TRN-001` remains `IN_PROGRESS` for exact semantics, complete row parity, mobile and role coverage.
