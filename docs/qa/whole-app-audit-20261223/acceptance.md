# EasyUp whole-app audit wave — 2026-12-23

## Requirements

- **A1:** Preserve the user's full EasyUp scope: admissions/CRM through student and class creation, training, contract/invoice/debt/reports, all menus and roles, print branding, teacher/parent, responsive UI, loading states and motion.
- **A2:** Find concrete workflow breaks or parity gaps in CRM/admissions and post-save actions, using current repository evidence and existing test artifacts.
- **A3:** Find concrete workflow breaks or parity gaps in contracts, invoices, payment/debt and reports, using current repository evidence and existing test artifacts.
- **A4:** Find concrete role, teacher/parent, responsive, popup/error/loading and motion gaps that can be tested without external writes.
- **A5:** Keep the one VPS deployment agent as the only deployment operator. Code/test and publish `main` stay with the controller; workers are read-only scouts.
- **A6:** Verify the classroom and holiday settings flows through create, edit, reload and delete; compare visible holiday row actions with the demo; check date-picker behavior and 390 px mobile layout.
- **A7:** Configure EasyUp center name, address, hotline, website and the supplied official logo through the existing center/tenant settings layer; show them consistently in invoice print paths without changing historical financial data or causing save/print duplicates.
- **A8:** Inspect teacher and parent demo behavior only from successful authenticated observations; verify EasyUp teacher/parent scope and linked workflows using owned test accounts/data. Keep unknown demo behavior marked UNKNOWN.
- **A9:** Continue the EasyUp-wide visual/responsive/motion audit across real menus and roles, including login branding, forms, tables, popups, loading/errors, keyboard access and reduced-motion behavior.
- **A10:** Fix the latest customer-reported login title sizing and multi-permission workflow, including editing existing staff permissions and enforcing granted scopes in APIs, after tracing the current role contract.

## Constraints

- **C1:** Use a disposable local database for CRUD. Preserve all workspace, demo and production business data; demo may be read-only unless the user explicitly authorizes synthetic QA records and cleanup.
- **C2:** No parallel code workers. The controller owns code/tests/docs/main; the existing release agent owns VPS operations only.
- **C3:** The user has authorized publishing tested slices to `main`, sending exact-SHA handoffs to the existing release agent, and that agent deploying and reporting live checks. Do not expose credentials, mutate production business data, or contact anyone else.
- **C4:** Label findings FACT, INFERENCE, ASSUMPTION or UNKNOWN. Distinguish demo parity from local test evidence.
- **C5:** Root agent remains the only code editor and independent verifier for any later fix.

## Verification

- **V1:** Controller verifies each report exists, has all required fields and a terminal `Status:` line; verifies the pinned source files and commit are unchanged by workers.
- **V2:** Controller independently checks any cited highest-priority finding against source/test artifacts before changing code.
- **V3:** Any future runtime fix gets the smallest sufficient local proof, then an independent review, `main` publication, exact-SHA handoff to the VPS agent, and live verification.
- **V4:** Settings slice evidence includes static/unit tests, disposable-browser CRUD and reload, 390 px checks and screenshots; the release agent must verify pre-release backup/rollback, deployed SHA, health and served asset hash before this slice is called live.

## Progress checkpoint — 2026-12-23

- Additional customer scope is now pinned: B1–B6 (center branding/invoice print, teacher and parent, whole-app visual/motion, and incremental production proof) and CUST1–CUST4 (smaller login heading, multi-permission create/edit, permission enforcement, incremental deploy). Source handoffs are `/Users/nam/Documents/ChatGPT/AI Agentic OS 2/edu-new-customer-audit/handoff.md`, `/Users/nam/Documents/ChatGPT/AI Agentic OS 2/edu-customer-followup-20261222/handoff.md`, and the release-owner brief in that follow-up folder. Treat these as active goal scope; do not replace the original admissions-to-report coverage.

- Published class-filter interaction is live and independently checked; see `docs/qa/class-list-pagination-20261223/report.md`.
- CRM save, transfer, import, delete and W3 pending-enrollment feedback passed focused disposable Playwright plus syntax/diff checks. Evidence: `docs/qa/crm-raw-action-feedback-20261223/report.md`.
- CRM loading slice `62da990ea5761c5694c998b2ee8e66d06dd69d9a` is on `main` and deployed. Independent public health and exact asset hashes pass; authenticated live pending-state UI and exact CRM demo parity remain unknown because the browser host was unavailable. See `docs/qa/crm-customer-views-loading-20261223/report.md`.
- CRM save, transfer, import, delete and W3 pending-enrollment feedback is deployed through `981b64712b8a3327289b448c753694b41341201c`. Release-agent backup/rollback, active service and internal/public health are reported PASS with no business-row writes. Independent `GET /api/health` returned 200/`ok:true`; `/app.js` and the four changed CRM assets match local SHA-256. Authenticated pending UI and exact demo parity remain UNKNOWN because the browser host is unavailable. Evidence: `docs/qa/crm-raw-action-feedback-20261223/report.md`.
- Current-checkout CUST1/CUST2 recheck passed responsive login sizing and multi-group staff create/edit/reload in disposable Playwright; `tests.test_staff_permission_groups` passed 10/10. The tenant was unconfigured in local screenshots, so EasyUp branding evidence remains the separate live capture in `docs/qa/easyup-customer-followup-20261223/report.md`. Exact demo permissions remain UNKNOWN.
- Current-checkout class journey passed create → two weekly slots → student step/enrollment → reload → schedule edit and lesson actions; focused API tests passed 21/21. Invoice workflow passed 8/8 using the current public EasyUp logo only as a local test fixture; the print screenshot was visually inspected. Proof is in `docs/qa/class-student-wizard-20261223/report.md` and `docs/qa/finance-bill-print-only-20261223/report.md`.
- Full-suite rerun at current checkout `62a3b17` (runtime includes deployed `f1becc3`): `CENTER_EDU_DB=/private/tmp/easyup-whole-suite-current-20261223.sqlite3 python3 test_all.py` passed **455/455**: root **110/110**, `tests/` **317/317**, and `modules/tests/` **28/28**. The suite rewrote 10 tracked historical finance/lesson-plan screenshots; all were restored and `git status` was clean. The requested disposable DB path was absent after the run; no workspace, demo, or production database was used.
- Fresh authenticated read-only EasyUp check of `/report/training/register_learning`: 12 table headings rendered, with 0 visible fetch-error strings, 0 page errors and 0 API responses ≥400. No learner row values were collected or written. The heading-only screenshot and details are in `docs/qa/report-workflows-20261223/report.md`; formulas, exports and role parity stay open.
- Current local App Management recheck passed the full owned test workflow—registration, activation, linked app-fee invoice, partial/full collection, lock/unlock, unlinked delete, Sale restrictions, retry and pending feedback—with a disposable SQLite DB and 0 px overflow at 390 px. Fresh synthetic screenshots are in `docs/qa/app-management-recheck-20261223/current-recheck/`; exact demo and production CRUD parity remain UNKNOWN.
- Fresh authenticated read-only demo `/training/class` inspection returned the 10 ordered class-list headers with 0 API/browser errors; no row values were read. The create form and exact demo roster field parity remain open; evidence/limits are in `docs/qa/class-student-wizard-20261223/report.md`.
- On a fresh local DB, the current route recheck opened **137/137** menu routes and **106/106** empty-state first actions/guides with 0 page errors. A responsive pass covered **24 routes × 1440/390 px** with 0 API/browser errors and 0 horizontal overflow. It did not submit route CRUD; exact demo parity remains open. Evidence: `docs/qa/route-and-responsive-smoke-20261222/report.md`.
- Role-navigation fix `f1becc34cd611fe8ac7cf6c146432b52dc1ba8c0` is on `main` and deployed. The test first reproduced the stale restricted CRM breadcrumb/tab title; the corrected denied state is generic. Teacher assigned-session workflow, CRM raw/W3 CRUD regression and 10/10 permission tests pass. Release agent reported backup integrity, rollback target, service and health PASS; independent live health and `/app.js`, `/modules/crm_routes.js`, `/modules/parent_portal.js` hashes match. Authenticated live UI remains UNKNOWN. Evidence: `docs/qa/easyup-teacher-live-20261223/report.md`.
- ORCA check returned deployment receipt `msg_e590c85f774b`; independent public health and all five release asset hashes also pass. Authenticated production CRUD was not attempted.
- Next priority: compare exact demo roster fields and finance/report workflows; close app-management parity and remaining staff/role scopes; continue screen-by-screen loading/responsive/reduced-motion coverage. Keep teacher/parent demo login behavior UNKNOWN unless valid authenticated observations become available.
- Whole-app acceptance is **not complete**. Continue the original admissions → student/class → training → finance/report and all-role/print/teacher/parent/responsive/motion audit after the live check; preserve data boundaries and the single VPS release owner.
