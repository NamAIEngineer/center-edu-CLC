# Empty-screen first action — 2026-12-24

## Result

**PASS on an isolated local database.** The customer-facing generic prompt “Nhập dữ liệu để thử” is removed. The first empty dashboard offers “Xem cách bắt đầu”; its guide links to real source workflows. Following “Tạo khóa học” opened `/training/course/create`, showed editable fields, and exposed “Lưu và tiếp tục”. No record was submitted or created during this check.

## Evidence

- Browser coverage passed **137/137 routes**; **106 empty screens** had a working first action; **0 JavaScript page errors**.
- The added guided-flow assertions confirm the guide modal and the first real create form, not only that the guide opens.
- A separate **390×844** mobile context passed: navigation starts collapsed, the guide modal stays within the viewport, the create form has no page-level horizontal overflow, and “Lưu và tiếp tục” is reachable after vertical scrolling.
- Test data lived in a disposable temporary SQLite database. The browser test was run headless with a fresh local admin account; it did not contact demo or production.
- Local screenshots (ignored by Git as browser evidence):
  - [`customer-empty-state-guide.png`](screenshots/customer-empty-state-guide.png)
  - [`customer-empty-state-guide-modal.png`](screenshots/customer-empty-state-guide-modal.png)
  - [`customer-empty-state-create-form.png`](screenshots/customer-empty-state-create-form.png)
  - [`customer-empty-state-mobile.png`](screenshots/customer-empty-state-mobile.png)
  - [`customer-empty-state-guide-mobile.png`](screenshots/customer-empty-state-guide-mobile.png)
  - [`customer-empty-state-create-form-mobile.png`](screenshots/customer-empty-state-create-form-mobile.png)

## Limits

This is local empty-state and first-action coverage. It does not establish visual parity with the authenticated demo, successful form submission, or whole-app acceptance. Those remain open in the [whole-app checkpoint](../whole-app-audit-20261224/checkpoint.md).
