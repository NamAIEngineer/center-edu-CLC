# CRM and revenue UI regression check

Date: 2026-12-22

Worktree: `codex/parent-portal-20261222` at `536fe37` before this change

Database: disposable production-bootstrap SQLite files under the system temporary directory; removed after each browser run.

## Finding and repair

The CRM appointment date filter was rendered as a native `type=date` input, but its `dd/mm/yyyy` value could survive the conversion. Playwright could not enter a valid date in that control. The shared `wireDateInputs` helper converted the value before changing the input type; changing the type caused the browser to restore the original formatted attribute. It now changes the input type first and assigns the parsed ISO value afterward.

## Browser checks

- `tests/browser/crm-revenue-workflow.mjs`: PASS. The test creates a disposable branch, lead and follow-up, filters CRM appointments by name, status, action and date range, opens the linked customer history, checks the CSV download, and verifies the appointment is present after route reload.
- The same workflow creates a finance revenue item through the UI, searches it, edits status and note, reloads the screen to verify persistence, and checks the 390 px view has no document-level horizontal overflow.
- `tests/browser/crm-discount-form-flow.mjs`: PASS. The empty promotion screen has one clear create action and no “Nhập dữ liệu để thử” prompt. The create dialog uses Vietnamese field labels, and the full create/edit/reload, date validation, loading state and mobile checks pass.
- `python3 test_all.py`: PASS, 451/451 (110 root tests, 313 `tests/`, 28 `modules/tests/`).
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

## Scope still open

This check closes the date-input regression and adds local interaction evidence for two CRM/revenue routes. It does not prove full parity for the six-route CRM/finance/survey audit, teacher/parent demo parity, production release state, or VPS deployment. `CRM-003` remains `IN_PROGRESS` pending the remaining route and role comparisons against the reference demo.
