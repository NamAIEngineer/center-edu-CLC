# Class status filter refresh follow-up — 2026-12-23

## Finding and fix

The class list's multi-select status control dispatched its change correctly, but each change called the full-screen renderer. That replaced the filter strip while the user was still working in its menu, closing the menu and detaching the active checkbox. A second status change could time out or require the user to reopen the filter.

The class list now replaces only its table during filter refreshes. The current filters and an open multi-select menu stay mounted while the table shows loading, success, or error state.

## Verification

- `node --check static/modules/training_routes.js` and `node --check tests/browser/class-list-pagination.mjs` — **PASS**.
- `node tests/browser/class-list-pagination.mjs` — **PASS** on a disposable SQLite fixture. It checks pagination, search, empty state, reload, class detail and course actions, then selects `Chưa học` and unselects `Đang học` without closing the menu. Only the planned test class remains in the table, and there are zero page errors.
- `python3 test_all.py` — **455/455 PASS** (110 root, 317 under `tests/`, 28 under `modules/tests/`).
- `tests/browser/class-list-pagination.mjs` captures synthetic QA states and removes its temporary database and sidecars in `finally`.

## Screenshot

- [Multiple status filter stays open and shows the planned class](screenshots/class-list-multi-status-filter.png)

The demo's exact multi-select status semantics and broader populated-row/role parity remain unverified. No demo or production data was written.

## Release and live verification

- Commit `30eb9a7d08142f4db1f2d997bfe584d68e847be8` is on `origin/main` and the release agent confirmed the exact SHA active in production.
- Public `/api/health` returned HTTP 200 with `ok: true`; `/modules/training_routes.js` SHA-256 `515e62870b38e58fdcf63dcf847c1930420c27d28ddaac2c0ed99db4b8c7beaf` matches this checkout.
- No production class or other business record was created or changed. Demo filter semantics and broader class/role parity remain open.
