# Route and empty-state smoke — 2026-12-10

## Scope

Post-release smoke of 24 routes selected from the current undetermined/empty-state route audit, using a disposable local SQLite database and an ADMIN account created only for the smoke. Each route was opened at 1440×900 and 390×844. This is a bounded screen check, not whole-app demo parity or all-role acceptance.

## Result

- `tests/browser/undetermined-route-audit.mjs` — **PASS**: 48 route/viewport visits, all HTTP 200, no page or console errors, and no horizontal overflow above one pixel.
- The browser captured 54 screenshots, including the 48 base route views and six first-action forms. It clicked visible create actions only to confirm the form/inline editor opened; it did not submit or save records.
- Five representative mobile captures are retained here: [Sale dashboard](screenshots/dashboard-sale-mobile.png), [survey create form](screenshots/survey-create-mobile.png), [call-center staff](screenshots/callcenter-staff-mobile.png), [finance transfer](screenshots/finance-transfer-mobile.png), and [public registration form](screenshots/registration-form-mobile.png). Full captures and the route JSON remain under `/tmp/center-edu-route-audit-5149090-screenshots/` and `/tmp/center-edu-route-audit-5149090.json` on the QA host.
- Route titles for report/dashboard variants can be represented by the page's tab strip rather than a separate heading. Several no-data routes are read/filter/export screens and correctly have no create action; required-prerequisite screens show the prerequisite instead of a broken form.

## Routes checked

`/training/attendance`, `/training/daily-evaluation-v2`, `/training/test`, `/training/homework`, `/training/elearn/topic`, `/training/elearn/exam_first_test`, `/crm/event2/index`, `/finance/transfer/index`, `/report/training/daily_evaluation/index`, `/report/training/student_training_v2`, `/report/training/top_notebook`, `/survey/create_survey`, `/callcenter/staff`, `/callcenter/get-statistic`, `/callcenter/history`, `/center/manager/index`, `/center/tool/center/index`, `/center/document-permission`, `/setup/daily-evaluation`, `/dashboard/crm`, `/dashboard/sale`, `/dashboard/finance`, `/report/finance/contract_bill_deleted/index`, `/report/finance/export_item_deleted/index`.

## Broader local verification

`TMPDIR=/tmp PYTHONDONTWRITEBYTECODE=1 python3 test_all.py` — **PASS, 442 tests**: 110 tests in repository root, 304 in `tests/`, and 28 in `modules/tests/`. The first run exposed an outdated assertion that treated `CONVERTED` prospects as successful-care events. The assertion fixture was corrected to prove that changing status alone does not increase the event KPI, then to create 11 successful-care follow-ups and assert an increase of 11. The corrected focused regression and full suite both passed.

No production, workspace, or demo database was used for CRUD. The local audit database and sidecars were removed after the run. The route smoke ran against the code at `5149090137b715e1a57f3329c685f6c9fc936e5f`; subsequent changes in this batch are test/report-only.

## Limits

The smoke covers the listed ADMIN views at two widths; it does not exercise each CRUD workflow, every app route, or each role. Detailed workflows have separate reports. Live-demo parity for the CRM successful-care formula remains **UNKNOWN**.
