# Route-load and first-action audit

Date: 2026-12-08
Environment: local `origin/main` worktree with disposable SQLite; authenticated as the local admin test account. No demo or production writes.

## Coverage and result

The audit loaded 24 currently undetermined routes at desktop `1440×900` and mobile `390×844` (48 route/viewport visits). All 48 returned HTTP 200. The browser recorded zero console/page/HTTP errors and zero horizontal overflow.

The script then tried the first visible create-style action where one existed. It found an action on six unique routes (12 route/viewport rows); three of those routes opened a dialog. This is an entry-point smoke check only. It does not prove each form saves, reloads, or enforces each role's permissions.

Routes covered:

`/callcenter/get-statistic`, `/callcenter/history`, `/callcenter/staff`, `/center/document-permission`, `/center/manager/index`, `/center/tool/center/index`, `/crm/event2/index`, `/dashboard/crm`, `/dashboard/finance`, `/dashboard/sale`, `/finance/transfer/index`, `/report/finance/contract_bill_deleted/index`, `/report/finance/export_item_deleted/index`, `/report/training/daily_evaluation/index`, `/report/training/student_training_v2`, `/report/training/top_notebook`, `/setup/daily-evaluation`, `/survey/create_survey`, `/training/attendance`, `/training/daily-evaluation-v2`, `/training/elearn/exam_first_test`, `/training/elearn/topic`, `/training/homework`, `/training/test`.

The run captured 48 route screenshots under `screenshots/`. They remain in the local QA worktree; the repository's global `*.png` ignore rule prevents accidental inclusion until each image is reviewed and explicitly added.

## Limits

This audit used the admin role only and did not perform full CRUD or compare every screen with the live demo. Screens returning 200 can still have missing business actions, incomplete data wiring, or visual differences. The call-center choice-specific verification is recorded separately in [the dynamic-options QA report](../callcenter-dynamic-options-20261208/report.md). The app-wide parity goal remains open.
