# All-route UI smoke

Date: 2026-12-22

## Result

`tests/browser/empty-state-coverage.mjs` passed on a disposable local production-bootstrap database: **137 routes**, **106 empty screens with a working first action**, and **0 browser page errors**. The customer-facing empty-state scan found no “Nhập dữ liệu để thử” copy.

The test also injected a temporary failure into the daily evaluation class-list request. The screen showed the localized retry state “Không thể tải danh sách lớp. Thử lại”; retry then recovered and displayed the screen. This checked the failure and recovery path without changing application data.

The temporary SQLite database was removed after the run. The test modified only its isolated browser DOM to exercise the legacy-prompt removal and made no business writes.

## Recheck from the clean continuation checkout — 2026-12-22

The route smoke was rerun against a new production-bootstrap SQLite file. It exited 0 across the full navigation route set (137/137), confirmed working first-action entry for all 106 empty screens, and reported no page errors. The harness now waits for route render completion and checks that modal backdrops are absent after navigation and after pressing Escape; no route had a stale modal during the passing run. The temporary database and sidecars were deleted by the test wrapper. This still checks opening an entry point, not every route's full CRUD flow.

## Screenshots

- [Home empty-state guide](screenshots/customer-empty-state-guide.png)
- [Daily evaluation retry message](screenshots/daily-evaluation-api-error.png)
- [Daily evaluation after recovery](screenshots/daily-evaluation-api-recovered.png)
