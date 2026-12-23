# Report filters, export and retry — 2026-12-23

## Result

Four local Playwright checks passed. The report-retry flow used its own disposable SQLite database. The report header checks shared a separate production-bootstrap SQLite fixture; both temporary databases were removed after their runs. No demo or production records were written.

## Verified behavior

- A simulated network failure on `/report/training/register_learning` showed Vietnamese recovery text and a **Thử lại** action; the UI did not expose `Failed to fetch`. Retry restored the report. Selecting another branch cleared the class from the previous branch. Dates were sent as ISO values and remained in the fields after delayed screen repair.
- `/report/crm/customer_care_result_by_center` rendered the observed Trung tâm / Nhóm sale / Sale tabs, the two-row grouped table header, and the empty state.
- `/report/finance/debt` rendered 36 columns; the last four UI labels also appeared in the exported CSV header.
- Stable headers remained 12 columns for learning registration and 10 for student pause. Teacher-hours date filters matched the visible date columns.

## Screenshots

- [Localized network failure](screenshots/report-register-learning-network-error.png)
- [Recovered report](screenshots/report-register-learning-recovered.png)
- [Selected class filter](screenshots/report-register-learning-class-filter-selected.png)
- [Class filter after branch switch](screenshots/report-register-learning-class-filter.png)
- [Debt report at 390 px](../easyup-route-responsive-20261223/screenshots/screen-390-report_finance_debt.png)
- [Debt report at 1440 px](../easyup-route-responsive-20261223/screenshots/screen-1440-report_finance_debt.png)

## Limits

These checks cover report rendering, the described filters, export headers and retry behavior. They do not establish exact demo formulas, every report's CRUD/role behavior or financial reconciliation. `REP-001` remains open for formula and demo parity.
