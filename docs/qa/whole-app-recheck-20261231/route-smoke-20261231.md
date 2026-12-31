# EasyUp route, empty-state, and current release recheck — 2026-12-31

## Scope and source

- Local source: branch `codex/easyup-teacher-staff-route-20261231`, HEAD `90a83573221574a2da16bc836ce03b0d4e9be992`.
- Runtime in that commit is the already deployed `86a609284c042ae02ab514b111459ec8b1abe6be`; `90a8357` only records release status.
- All local browser work used a new production-bootstrap SQLite database under `/private/tmp/easyup-route-smoke-20261231.Bgm1WA`. The server was stopped after the run. No workspace, demo, or production database was used for local writes.
- Public production checks below were HTTP GET only.

## Route and empty-state results

- `python3 test_all.py`: **522/522 PASS** — 110 root tests, 384 tests in `tests/`, and 28 in `modules/tests/`.
- `tests/browser/all-route-responsive-smoke.mjs`: **137 unique routes × 3 viewports = 411 observations**, at 1440×900, 768×900 and 390×844. Every route rendered at the requested pathname; 0 horizontal overflow, 0 page/console errors, and 0 same-origin HTTP errors. Machine-readable observations: [`route-smoke/all-route-responsive-results.json`](route-smoke/all-route-responsive-results.json).
- `tests/browser/empty-state-coverage.mjs`: **137/137 routes**, **106 empty screens with a working first action or guide**, and 0 page errors. It opens first actions and dismisses them; it does not submit the forms. Screenshots: [`route-smoke/`](route-smoke/).
- The guided “Tạo khóa học” path was checked after the route fully rendered at desktop and 390 px. The heading, form, and `Lưu và tiếp tục` button are visible; the mobile document has no horizontal overflow. No course was submitted. See [desktop course form](route-smoke/customer-empty-state-create-form.png) and [mobile course form](route-smoke/customer-empty-state-create-form-mobile.png).
- A test-quality issue was found: the previous empty-state test accepted a route change and an input node even while the current form was not visible, producing a blank screenshot. The test now waits for the visible heading, form, submit control, and completed global loading feedback on desktop and mobile, and asserts the visible button label. After the change, the 137-route test passed again; `node --check tests/browser/empty-state-coverage.mjs` passed. This was a test-harness capture race; the application form rendered correctly when checked with visible-state assertions.
- The daily-evaluation error state was induced only in the local browser by aborting the classes GET. Its visible retry control recovered after the route was unblocked; captures: [error](route-smoke/daily-evaluation-api-error.png) and [recovered](route-smoke/daily-evaluation-api-recovered.png).
- The full Python suite rewrote tracked historical screenshots as test artifacts; those unrelated generated changes were restored. The branch retains only this recheck's new screenshots and the intended report/test updates.

## Current production readback

- `GET https://easyupenglish.edu.vn/api/health`: HTTP 200, `ok: true`.
- `GET https://easyupenglish.edu.vn/api/brand`: HTTP 200; EasyUp name, supplied address, hotline, website and PNG logo are present.
- **22/22** selected production assets match the files in the current checkout by SHA-256. The set covers the app shell/CSS, CRM, training, parent portal, finance, reports, shared request feedback, tenant/center lanes, and the administrative-unit catalog. Exact URLs and hashes: [`production-asset-fingerprints.json`](production-asset-fingerprints.json).
- The release owner confirmed exact deploy `c1ab753458b0aab3396af72b334cf469e13972cb` → `86a609284c042ae02ab514b111459ec8b1abe6be`, an integrity-checked pre-release SQLite backup, active service and healthy internal/public HTTPS checks. No application business rows were changed during deployment. Before this QA-only publication, `origin/main` was docs-only `90a83573221574a2da16bc836ce03b0d4e9be992`; this recheck does not change runtime files.

## Additional current local workflow evidence

- `tests/browser/parent-portal.mjs` — **PASS** on its disposable database with the repository EasyUp PNG fixture. Parent create/edit, child scoping, overview, schedule, progress, homework, absence request, reload/logout and 390 px layout were exercised. The mobile parent view visibly loads the EasyUp logo, name and hotline. Captures: [`teacher-parent-current/parent/`](teacher-parent-current/parent/).
- `tests/browser/attendance-session-teacher-workflow.mjs` — **PASS** on a separate disposable database. Teacher assignment scope, denial of CRM and another teacher's class, attendance/homework/departure persistence after reload, and a labeled 390 px roster passed. Captures: [`teacher-parent-current/teacher/`](teacher-parent-current/teacher/).
- `tests/browser/teacher-admin-actions.mjs` — **PASS** on a disposable local server for teacher password, branch transfer, lock guards, reload, staff-teacher handoff, and training-manager denial. Evidence: [`teacher-admin/`](teacher-admin/).
- `tests/browser/registration-form-workflow.mjs` — **PASS** on a disposable production-bootstrap database: Admin form setup, public EasyUp-branded registration, mobile submission, reloaded submission count and CRM lead creation. Captures: [`public-registration/`](public-registration/).
- `tests/browser/crm-revenue-workflow.mjs` — **PASS** for appointment filters/status/detail/export/reload and financial-revenue create/search/edit/reload/mobile. Its mobile revenue actions were visually reviewed. Captures: [`crm-revenue/`](crm-revenue/).
- `tests/browser/app-management-invoice-workflow.mjs` — **PASS**: registration, activation, linked app-fee invoice, partial/full payment synchronization, lock/unlock, unlinked deletion, staff permission gate, load retry, zero-fee case and mobile layout. Captures: [`app-management/`](app-management/).
- `python3 -m unittest tests.test_finance_bill_workflow -v` — **10/10 PASS**, including browser create/edit/reload, linked class lines, payment splits, due dates, validation, explicit receipt confirmation, Sale read-only enforcement, migration, print-only and four print layouts. Vietnamese EasyUp-branded output was visually reviewed. Captures and generated PDFs: [`finance-bill/`](finance-bill/).
- `node tests/browser/finance-contract-balance-workflow.mjs` — **PASS** for derived paid/overdue state, balance, and stale-write rejection; desktop/mobile screenshots are in [`finance-contract-balance/`](finance-contract-balance/).
- `node tests/browser/finance-transfer-parity.mjs` — **PASS** with 12 synthetic transfers for delayed-load navigation, search, pagination, CSV, student/item receipt print layouts, class-move history and keyboard-scrollable tablet/mobile table; no browser errors. Mobile and receipt captures: [`finance-transfers/`](finance-transfers/).
- `node tests/browser/report-finance-debt-columns.mjs` — **PASS**: 36 report columns align with the CSV tail fields, debt and student-finance filters stay keyboard-accessible and overflow-free on mobile, and the disclosure respects reduced motion. Evidence: [`finance-debt-report/`](finance-debt-report/).
- `node tests/browser/easyup-motion-policy.mjs` — **PASS** for route/modal/flyout/dropdown animation and reduced-motion disabling; no business writes or browser page errors. Evidence: [`motion-current/`](motion-current/).
- `node tests/browser/customer-feedback-login-permissions.mjs` — **PASS** for Admin multi-group create/edit, constrained manager groups, director-only grant protection, active-session revocation refresh, fail-closed behavior and compact/mobile layout. Evidence: [`staff-permissions/`](staff-permissions/).
- `node tests/browser/training-assessment-workflows.mjs` — **PASS** for test creation/filter/results save, homework creation/filter/reload and mobile forms. Its mobile screenshot now waits for the sidebar close transition to finish; the corrected screenshot was reviewed. This was a capture-timing problem in the test, not a reproduced app defect. Evidence: [`training-assessments/`](training-assessments/).
- `node tests/browser/daily-evaluation-session-flow.mjs` — **PASS** for session/roster, quick scoring, publishing, class comment, reload persistence, published-edit lock and mobile view. Evidence: [`daily-evaluation/`](daily-evaluation/).
- The above runs used their own local disposable SQLite databases. No workspace, reference-demo or production business data was written.
- PNG captures are retained in this local QA folder for inspection and remain excluded from Git by the repository's `*.png` ignore rule.
- The notification for QA-only commit `c89216d` was not delivered: ORCA returned `no_active_sender_terminal` in this Codex shell. That commit has no runtime changes and does not require a VPS deploy; runtime remains `86a6092`.

## Open checks

- **UNKNOWN:** authenticated production Admin/Sale CRUD after `86a6092`. The release owner reports browser-host unavailability and native Chrome timeout; the local CUA browser inventory also reported no browser host. No production fixture or CRUD write was attempted in this recheck.
- **UNKNOWN:** exact teacher and parent role behavior on the reference demo. Previous supplied role sign-ins returned a generic authentication error; this recheck did not retry them. Matching production asset hashes do not prove authenticated portal behavior.
- **OPEN:** action-level parity for every route, remaining financial calculations/report formulas, per-role menu and API boundaries on the current release, current authenticated production CRUD, and full state-by-state loading/error acceptance. Local teacher/parent web and staff permission flows passed, but their exact demo and production role parity remains open. This evidence is not a whole-app acceptance result.
