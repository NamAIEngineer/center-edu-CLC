# CRM and revenue UI regression check

Date: 2026-12-22

Worktree: `codex/parent-portal-20261222` at `536fe37` before this change

Database: disposable production-bootstrap SQLite files under the system temporary directory; removed after each browser run.

## Finding and repair

The CRM appointment date filter was rendered as a native `type=date` input, but its `dd/mm/yyyy` value could survive the conversion. Playwright could not enter a valid date in that control. The shared `wireDateInputs` helper converted the value before changing the input type; changing the type caused the browser to restore the original formatted attribute. It now changes the input type first and assigns the parsed ISO value afterward.

## Browser checks

- `tests/browser/crm-revenue-workflow.mjs`: PASS. The test creates a disposable branch, lead and follow-up, filters CRM appointments by name, status, action and date range, opens the linked customer history, checks the CSV download, and verifies the appointment is present after route reload.
- The same workflow creates a finance revenue item through the UI, searches it, edits status and note, reloads the screen to verify persistence, and checks the 390 px view has no document-level horizontal overflow.
- `tests/browser/potential-postsave-actions.mjs`: PASS. The CRM lead save/reload flow covered care, trial, test appointment/score, waitlist, call history, contract conversion to student/guardian, prepaid invoice and Sale/Finance action boundaries.
- `tests/browser/finance-contract-filters.mjs`: PASS. Finance filters and Sale read-only contract list both work; direct Sale finance writes remain denied by the API.
- `tests/browser/finance-bill-workflow.mjs`: PASS. Invoice create/edit/reload/print passed using the actual production EasyUp logo on a disposable database; details are in [`../easyup-brand-role-recheck-20261222/report.md`](../easyup-brand-role-recheck-20261222/report.md).
- `tests/browser/survey-create-deeplink.mjs`: PASS after the shared date-input fix. Survey create-to-builder, page/question CRUD, required-answer validation, response persistence, results/statistics and mobile bounds passed.
- `tests/browser/crm-discount-form-flow.mjs`: PASS. The empty promotion screen has one clear create action and no “Nhập dữ liệu để thử” prompt. The create dialog uses Vietnamese field labels, and the full create/edit/reload, date validation, loading state and mobile checks pass.
- `python3 test_all.py`: PASS, 453/453 (110 root tests, 315 `tests/`, 28 `modules/tests/`).
- Browser runs reported no JavaScript errors. Temporary test databases were removed.

## Screenshots

- [Appointments, default list](screenshots/crm-appointments-default.png)
- [Appointments, filtered](screenshots/crm-appointments-filtered.png)
- [Appointment customer history](screenshots/crm-appointment-detail.png)
- [Revenue create form](screenshots/finance-revenue-create.png)
- [Revenue after edit and reload](screenshots/finance-revenue-persisted.png)
- [Revenue at mobile width](screenshots/finance-revenue-mobile.png)
- [Promotion empty state](screenshots/promotion-empty-state.png)
- [Localized promotion form](screenshots/promotion-create-form.png)
- [Survey creation](screenshots/survey-create.png)
- [Survey builder](screenshots/survey-builder.png)
- [Saved survey response](screenshots/survey-response-saved.png)
- [Survey builder at mobile width](screenshots/survey-mobile.png)

## Scope still open

All six local CRM/finance/survey priority routes now have browser interaction evidence. This does not prove demo parity or the full role matrix. `CRM-003` remains `IN_PROGRESS` until reference behavior and role visibility can be compared against the authenticated demo; production release state and VPS deployment also remain open.
