# EasyUp whole-app audit checkpoint — 2026-12-24

**Status: ACTIVE.** This checkpoint preserves the full EasyUp scope: admissions/CRM → students/classes → training → contracts/invoices/debt/reports; all menus and permission groups; center branding and printed forms; teacher and parent access; responsive UI, loading/error feedback, popups and motion. It does not declare whole-app parity.

## Confirmed in this continuation

- **FACT:** The lesson-plan workbook import slice is published as `78aae383eb57afab35437dcbcff7e13d78a06c0f` and deployed by the named VPS release owner. The owner reports exact release pointer, active service, preserved DB path, integrity-checked `0600` backup, rollback target and internal/public health pass. No production business rows were written.
- **FACT:** Independent public GETs confirmed `/api/health` HTTP 200 and exact hashes for `/app.js`, `/app.css`, `/modules/training_routes.js` and `/templates/easyup-lesson-plan-template.xlsx`. This is asset/health proof, not authenticated live import proof.
- **FACT:** The reference demo import workflow used one owned synthetic course, saved and reloaded the workbook lesson, then deleted that exact course. A pre-existing demo course was not changed. Demo and local screenshots are under [`course-lecture-import-20261224`](../course-lecture-import-20261224/).
- **FACT:** The import suite passed **7/7**, the related course lesson-plan suite passed **10/10**, and the full suite passed **472/472** on isolated temporary SQLite: root 110, `tests/` 334, `modules/tests/` 28. Full-suite details are in [`full-suite-current-20261224`](../full-suite-current-20261224/report.md).
- **FACT:** Full-suite triage found five old CRM tests assigning free-text Sale names without Sale accounts. Their fixtures now create Sale staff with the proper permission group and branch; the strict runtime ownership validation stays in place. Test-only commit `4b257f11296d6fd0ef8648cac93794adeaa222ff` is on `main`; production remains at runtime `78aae383` and does not need a redeploy for this test-only commit.
- **FACT:** ORCA handoff for runtime commit `78aae383` was received and handled by the single VPS release terminal; the follow-up test-only main commit was sent as a status update.
- **FACT:** The current client has shared request feedback around same-origin `/api/` calls, with a spinning/progress bar and success/error state. Components using the local action helper keep their own button/modal loading state and suppress the global panel. The full suite includes targeted slow-action and failure-feedback browser tests; this is evidence for implemented paths, not proof that every screen was visually exercised.
- **FACT:** Empty-state browser coverage passed **137/137 routes**, including **106 empty screens** with a working first action and **0 JavaScript page errors**, on a disposable local SQLite database. The generic “Nhập dữ liệu để thử” prompt is removed. Screenshot-backed desktop and **390×844** mobile flows opened “Cách bắt đầu” and reached the actual `/training/course/create` form; the mobile guide fits, the form has no page-level horizontal overflow, and “Lưu và tiếp tục” remains available. No row was saved. See [`empty-state-entry-20261224`](../empty-state-entry-20261224/report.md).
- **FACT:** The demo management account reached the dashboard in an isolated browser session. One login attempt each for the supplied teacher and parent accounts stayed at `/login` with the generic sign-in error; cause remains unknown and no CRUD request was sent. Local disposable-database parent portal, teacher-admin/actions and teacher timetable-edit suites passed **6/6, 4/4 and 1/1**. This is local role proof, not demo parity. See [`demo-role-access-20261224`](../demo-role-access-20261224/report.md).
- **FACT:** Finance invoice and contract-balance suites passed **15/15** on a disposable SQLite database on current `main` (`cfd2e94`). The current invoice print view was visually checked with synthetic data and includes EasyUp brand details, linked student/parent contact, class line, due schedule, payment methods, total, paid and debt. The linked contact projection and Sale read-only/training-role denial are covered by tests. No demo or production business data was written. See [`finance-bill-print-only-20261223`](../finance-bill-print-only-20261223/report.md).
- **FACT:** Finance report semantic and route-gap tests passed **13/13** using isolated in-memory SQLite. They verify debt session projections, truthful unknowns for missing sources, no fallback to unrelated invoice rows, latest invoice linking, filtered summary totals, and status-label filtering without mutating stored enums. The UI/CSV's 36-column coverage is documented separately; demo formulas, reconciliation and role parity remain open. See [`report-workflows-20261223`](../report-workflows-20261223/report.md).
- **FACT:** App Management reran at **6/6 backend tests** plus a full browser lifecycle on disposable SQLite: create/reload, activate, linked fee invoice, partial/full collection, lock/unlock, safe delete of an unlinked test registration, Sale guard, load-error retry and 390 px layout with 0 px document overflow. Screenshots were visually checked. The demo route previously returned 404, so exact demo parity remains open. See [`app-management-recheck-20261223`](../app-management-recheck-20261223/report.md).

## Earlier scoped evidence (not re-run in this continuation)

- `docs/qa/customer-feedback-login-permissions-20261222/report.md` records CUST1 login-heading and CUST2/CUST3 staff permission create/edit/reload checks, with earlier production title-size evidence. Exact demo permission UI parity remains unknown.
- `docs/qa/finance-bill-print-only-20261223/report.md` records local A4 invoice print and earlier live brand/print proof. Invoice-linked student/parent contact is now confirmed locally; VAT, amount in words and signature areas still lack a verified source/rule, and exact demo print parity remains open.
- `docs/qa/teacher-role-browser-20261222/report.md` and `docs/qa/parent-portal-20261222/report.md` record local teacher and linked-child parent workflows. They do not prove exact demo parity; messaging, absence-request and support workflows are not established locally.
- `docs/qa/center-settings-crud-20261223/report.md` records local classroom/holiday CRUD and prior live read-only UI evidence; other settings and demo classroom CRUD parity remain open.

## Open work

- **UNKNOWN:** Authenticated teacher and parent behavior on the demo. This continuation tried each supplied role credential once in an isolated browser; both returned the generic sign-in error while the demo management account logged in. No teacher/parent screen was observed. The supplied Drive preview was reachable, but a seek attempt returned “Đã xảy ra lỗi không mong muốn”.
- **OPEN:** Authenticated live production import UI/save/reload. It was deliberately not exercised against production business records; demo synthetic workflow and local disposable-browser flow provide the write/reload proof so far.
- **OPEN:** Remaining menu and role action matrix. Historical route/read-only/responsive smokes do not establish every CRUD, permission, empty/loading/error/popup path or exact demo visual parity.
- **OPEN:** A14 multi-teacher/assistant schedule parity and live save/reload; App Management exact demo entry/parity; finance debt/reconciliation/report coverage; complete teacher/parent role parity; whole-app responsive and motion coverage.
- **OPEN:** Keep every confirmed bug in the evidence ledger with FACT/INFERENCE/ASSUMPTION/UNKNOWN labels, fix only verified root causes, and deploy tested runtime slices through the named release owner.

## Next checkpoint action

Continue the authenticated teacher/parent comparison only when a valid demo role session or observable reference workflow is available. In parallel, proceed through the remaining actionable local role, finance/report and screen-interaction gaps using isolated data. Keep the whole-app goal active until those rows have direct evidence and any release is independently checked.

## Scope/coordination sources

- `docs/qa/whole-app-audit-20261223/acceptance.md`
- `/Users/nam/Documents/ChatGPT/AI Agentic OS 2/edu-new-customer-audit/handoff.md`
- `/Users/nam/Documents/ChatGPT/AI Agentic OS 2/edu-customer-followup-20261222/handoff.md`
- `/Users/nam/Documents/ChatGPT/AI Agentic OS 2/edu-customer-followup-20261222/release-owner-brief.md`
