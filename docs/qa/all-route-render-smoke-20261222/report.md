# All-route UI smoke

Date: 2026-12-22

## Result

`tests/browser/empty-state-coverage.mjs` passed on a disposable local production-bootstrap database: **137 routes**, **106 empty screens with a working first action**, and **0 browser page errors**. The customer-facing empty-state scan found no “Nhập dữ liệu để thử” copy.

The test also injected a temporary failure into the daily evaluation class-list request. The screen showed the localized retry state “Không thể tải danh sách lớp. Thử lại”; retry then recovered and displayed the screen. This checked the failure and recovery path without changing application data.

The temporary SQLite database was removed after the run. The test modified only its isolated browser DOM to exercise the legacy-prompt removal and made no business writes.

## Screenshots

- [Home empty-state guide](screenshots/customer-empty-state-guide.png)
- [Daily evaluation retry message](screenshots/daily-evaluation-api-error.png)
- [Daily evaluation after recovery](screenshots/daily-evaluation-api-recovered.png)
