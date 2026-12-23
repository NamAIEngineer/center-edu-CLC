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

## Live EasyUp and demo route recheck — 2026-12-23

- **FACT:** Authenticated EasyUp `/report/training/register_learning` completed loading and rendered 3 data rows. Its 12 visible column headings match the demo headings, including student, school, registered sessions, class/course, status and dates. Request feedback was hidden after completion; the visible report did not contain `Failed to fetch`. Only counts and headings were read; student row values were not collected.
- **FACT:** The existing authenticated demo admin session opened the same route and rendered the same 12 headings. Its current filter selection returned 0 rows and the page showed no `Failed to fetch` text. Screenshot: [`report-register-learning-demo-readonly-20261223.png`](screenshots/report-register-learning-demo-readonly-20261223.png). The screenshot contains no report rows.
- **FACT:** The production route was checked by DOM only because it contained 3 student rows; no screenshot with those personal records was retained. No demo or production data was changed.
- **INFERENCE:** The historical localhost screenshot shows a real failed request state at that time, but this live recheck cannot identify why that earlier local API request failed. The local browser regression continues to verify localized failure feedback and successful retry.
- **LIMIT:** This check compares headers and load/error state only; filter semantics, report formulas, export values and role behavior remain open. `REP-001` stays **IN_PROGRESS**.

## Current production recheck — 2026-12-23

- **FACT:** A fresh authenticated, read-only Playwright pass opened the report route again. It rendered all 12 headers; the page contained no visible `Failed to fetch` text, no report error banner, no browser page error, and no API response with status 400 or higher.
- **FACT:** The check read only the route, visible column headers and error indicators. It did not collect student rows, and it submitted no writes.
- **FACT:** The saved screenshot contains only the report heading: [live-register-report-heading-20261223.png](screenshots/live-register-report-heading-20261223.png).
- **LIMIT:** This does not verify report formulas, export values or other role visibility. `REP-001` stays **IN_PROGRESS**.

## Finance report semantic recheck — 2026-12-24

- On current `main` source (`cfd2e94` runtime; later `5c77ab1` was documentation only), `python3 -m unittest modules.tests.test_finance_report_semantic modules.tests.test_finance_report_route_gap -v` passed **13/13** against isolated in-memory SQLite fixtures.
- The fixtures confirm the debt report gets attended sessions only from `PRESENT`/`LATE`, non-contract enrollment sessions from enrollment/class sources, initial sessions from the student profile, and leaves fields unknown when source tables/values are absent. Empty finance sources do not fall back to unrelated invoice rows.
- The same test set verifies the student finance report resolves the latest persisted invoice by contract code, summary totals use filtered contracts and stable student IDs, and Vietnamese status filters do not write display labels back to stored enums.
- These are local projection invariants, not proof of the demo's accounting formulas, payment confirmation synchronization, filter semantics or role visibility. The existing 36-column UI/CSV and responsive screenshots remain historical local evidence; `REP-001` remains **IN_PROGRESS**.
