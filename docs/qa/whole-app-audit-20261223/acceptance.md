# EasyUp whole-app audit wave — 2026-12-23

## Requirements

- **A1:** Preserve the user's full EasyUp scope: admissions/CRM through student and class creation, training, contract/invoice/debt/reports, all menus and roles, print branding, teacher/parent, responsive UI, loading states and motion.
- **A2:** Find concrete workflow breaks or parity gaps in CRM/admissions and post-save actions, using current repository evidence and existing test artifacts.
- **A3:** Find concrete workflow breaks or parity gaps in contracts, invoices, payment/debt and reports, using current repository evidence and existing test artifacts.
- **A4:** Find concrete role, teacher/parent, responsive, popup/error/loading and motion gaps that can be tested without external writes.
- **A5:** Keep the one VPS deployment agent as the only deployment operator. Code/test and publish `main` stay with the controller; workers are read-only scouts.
- **A6:** Verify the classroom and holiday settings flows through create, edit, reload and delete; compare visible holiday row actions with the demo; check date-picker behavior and 390 px mobile layout.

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

- Published class-filter interaction is live and independently checked; see `docs/qa/class-list-pagination-20261223/report.md`.
- Current local CRM save-feedback slice passed its focused disposable Playwright and syntax/diff checks. Report and synthetic screenshots: `docs/qa/crm-customer-views-loading-20261223/report.md`.
- CRM loading slice `62da990ea5761c5694c998b2ee8e66d06dd69d9a` is on `main` and deployed. Independent public health and exact asset hashes pass; authenticated live pending-state UI and exact CRM demo parity remain unknown because the browser host was unavailable. See `docs/qa/crm-customer-views-loading-20261223/report.md`.
- CRM raw transfer/import/single and bulk delete feedback is now deployed in `98f42bc73f33f3bd5a97c7bd8bf36bb27d354329`; independent public health and exact asset hashes pass. Authenticated live UI and exact demo parity remain unknown because browser host is unavailable. Evidence: `docs/qa/crm-raw-action-feedback-20261223/report.md`.
- Whole-app acceptance is **not complete**. Continue the original admissions → student/class → training → finance/report and all-role/print/teacher/parent/responsive/motion audit after the live check; preserve data boundaries and the single VPS release owner.
