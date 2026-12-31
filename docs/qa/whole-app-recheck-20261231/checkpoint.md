# EasyUp whole-app goal checkpoint — 2026-12-31

This file carries forward the same active whole-app goal. It is a checkpoint, not a whole-app acceptance report.

## Ownership and pinned source state

- The active Goal tool still reports the goal as `active`.
- The original dirty checkout `/private/tmp/center-edu-whole-app-20261229` was left untouched.
- Code and local QA are being done in `/private/tmp/center-edu-main-clean-20261231`, branch `codex/easyup-teacher-staff-route-20261231`.
- The branch base and freshly observed `origin/main` were both `c1ab753458b0aab3396af72b334cf469e13972cb` before the CRM raw-intake candidate. Candidate `86a609284c042ae02ab514b111459ec8b1abe6be` is on `main` and the VPS release owner confirmed it deployed. At the start of this recheck, remote `main` was docs-only `90a83573221574a2da16bc836ce03b0d4e9be992`; this slice adds QA code/docs only and does not change runtime files.
- The VPS release owner remains the only VPS writer. The owner reports an integrity-checked online SQLite backup, active service, healthy internal/public health, and exact candidate assets. No production business rows were written for the deployment.
- Demo access was read-only. No demo submission or database change occurred.
- All local write scenarios in the CRM and whole-route browser checks used disposable SQLite databases. The route-smoke server and database were stopped and removed after evidence was copied into this QA folder. No workspace, demo, or production business data was written.

## Acceptance ledger carried forward

The scope remains the full admissions/CRM → student/parent → courses/classes/schedule/enrollment → training/teacher → contract/invoice/receipt/debt/report chain, all actual menus and permission groups, brand settings and print, teacher/parent portal, responsive layout, loading feedback and reduced-motion-safe animation.

| Workstream | Current status | Evidence / next check |
|---|---|---|
| Original A1–A14, C1–C7, V1–V10 | OPEN | Reuse the existing parity matrix and QA reports; verify each connected flow on its exact release. |
| A15–A19, C8, V11 live acceptance | OPEN | Historical live synthetic workflows exist, but each current release still needs a route/action ledger and original-step retest after deploy. |
| CRM raw intake enrichment | DEPLOYED; local workflow PASS, demo parity incomplete | `86a6092` is deployed and 22 selected public assets match current `main`; source/referral and school remain text controls because no authoritative local CRM catalog API is wired to this form. Authenticated production CRUD is still unverified. |
| CUST1 login title | Historical/local and public-login checks passed | Current title sizing was not remeasured in this recheck. |
| CUST2 multi-permission create/edit and enforcement | Local checks passed; historical owned live fixture exists | Current release assets are live; production staff edit/revoke and full role matrix still need authenticated recheck. |
| B1 center identity/logo | Earlier local and public checks; current `/api/brand` GET PASS | Requested name, address, hotline, website and PNG logo are present on public brand API. Print layout and pixel comparison against the original chat attachment are separate checks. |
| B2 invoice print | Earlier local A4 and owned QA-invoice print-only checks passed | Recheck public logo/contact and print-only flow against the current deployed release; keep invoice amounts and collection state unchanged. |
| B3 teacher and parent | Local synthetic web flows passed | Demo teacher/parent sign-ins previously returned a generic login error; exact private demo role parity remains UNKNOWN. No native app claim. |
| B4–B5 all-app visual and motion | Partial; route/responsive, empty-state and motion slices PASS | 137 routes × 3 viewports, zero overflow/errors, 137/137 empty-state entry checks, Python suite 522/522, and a fresh route/modal/dropdown/reduced-motion browser test. Full action matrix and all per-state visual acceptance remain open. |
| B6 incremental release | Current runtime deployed and asset-verified; whole-app release acceptance OPEN | Owner receipt confirms exact `86a6092` deployment and backup/health; 22/22 selected public assets match. Authenticated Admin/Sale CRUD and whole-app live acceptance are still unverified. |

## CRM raw-intake slice

The candidate expands the local raw CRM form with learner contact/address, school and class history, study goals, active-course choices and custom course text, source/referral fields, sale assistant, two guardian profiles, editable multi-value fields, dependent Vietnamese province/commune selectors, a read-only selected-center field, and visible create-time required marks. The existing data route stores these values, supports clearing on edit, and retains CSV import/export for the two multi-value fields. School and source are free text: the current `/center/options` screen is a generic options list without category-aware CRM reference data, so the form does not invent a dropdown catalog.

Observed read-only demo form fields include center, learner identity/contact/address, school/class/course interests, learning purpose, source/referral, and two guardian groups. The local form is grouped and responsive, while the demo uses a denser three-column layout. This is functional coverage for a slice, not a claim of exact layout or full demo parity.

### Local proof

- `python3 -m unittest tests.test_crm_customer_subroutes tests.test_crm_return_to_raw tests.test_crm_http_role_guards -v` — 26 passed.
- `CENTER_EDU_VISUAL_CAPTURE_DIR=/private/tmp/easyup-crm-raw-intake-qa-20261231 node tests/browser/crm-raw-intake.mjs` — passed: synthetic branch/course, create/save/reload/edit/clear, province-to-ward choices and stale-ward clearing, CSV import/export, 34 provinces, 126 Hanoi ward/commune choices, 390 px no-horizontal-overflow, no browser console errors.
- `CENTER_EDU_VISUAL_CAPTURE_DIR=/private/tmp/easyup-crm-raw-intake-qa-20261231 node tests/browser/crm-return-to-raw.mjs` — passed: Admin and Sale return-to-raw workflow, raw create including auto and manual code, selected branch, persistence/edit, canceling a prospect return, 390 px form/list layout, no browser errors.
- The modal top was visually inspected at desktop and mobile widths. Captures are retained in [`crm-raw-screenshots/`](crm-raw-screenshots/), including [desktop intake](crm-raw-screenshots/crm-raw-intake-create-desktop.png), [mobile intake](crm-raw-screenshots/crm-raw-intake-create-mobile.png), [Admin saved row](crm-raw-screenshots/12-admin-raw-saved-record-filtered-1440x1000.png), and [Sale mobile save state](crm-raw-screenshots/11-sale-raw-create-mobile-save-390x844.png). The original runner output is in `/private/tmp/easyup-crm-raw-intake-qa-20261231/`.
- `git diff --check` passed before checkpoint authoring. Node syntax checks passed for both browser scripts.

### Current production release readback

- **FACT:** The release owner confirmed deployment from `c1ab753458b0aab3396af72b334cf469e13972cb` to exact runtime `86a609284c042ae02ab514b111459ec8b1abe6be`, with an integrity-checked SQLite backup, active service, internal/public health pass, rollback target retained, and no business-row changes.
- **FACT:** Public `GET /api/health` and `/api/brand` returned HTTP 200. The brand response contains the requested EasyUp center name, address, hotline, website and PNG logo.
- **FACT:** 22 selected live assets for CRM, training, parent portal, finance, reports, common request feedback, tenant/center setup and the Vietnamese administrative catalog match the current checkout exactly by SHA-256. See [`production-asset-fingerprints.json`](production-asset-fingerprints.json).
- **FACT:** A fresh read-only GET after the QA-only `main` commits returned `/api/health` HTTP 200 and `/api/brand` HTTP 200 with all five configured EasyUp identity/logo fields present. A fresh byte-for-byte hash pass still matched all 22 selected assets to release `86a6092`.
- **LIMIT:** The release owner could not run authenticated production Admin/Sale CRUD because the browser host was unavailable and native Chrome timed out. The local browser inventory also reported no browser host. No production QA fixture/write was attempted in this recheck.

### Whole-route local recheck

- **FACT:** `tests/browser/all-route-responsive-smoke.mjs` passed 411/411 observations: all 137 unique routes at 1440, 768 and 390 px, with zero overflow and zero route/page/console/same-origin HTTP errors.
- **FACT:** `python3 test_all.py` passed 522/522: 110 root tests, 384 in `tests/`, and 28 in `modules/tests/`. Generated changes to historical tracked screenshots were restored after the run.
- **FACT:** `tests/browser/empty-state-coverage.mjs` passed 137/137 routes, found 106 empty screens with a working first action or guide, and recorded zero page errors. It did not submit business forms. A weak screenshot wait was fixed to require the visible course form, heading and submit button and to wait for the shared loading toast to finish; rerun passed and desktop/mobile captures were visually reviewed in [`route-smoke/`](route-smoke/).
- **LIMIT:** This checks route rendering and first-action entry, not every CRUD action or exact demo parity. The course-form screenshot mismatch was in the test capture condition, not a reproduced product defect.

### CRM post-save and class workflow recheck

- **FACT:** `node tests/browser/potential-postsave-actions.mjs` passed against a disposable local production-bootstrap SQLite database. It exercised Admin lead creation/edit and the action menu, lead-to-student/guardian conversion, contract and enrollment confirmation persistence after reload, Sale lead creation and care history, the Sale finance-action gate, and lead deletion while retaining independent contract history. The run also checked loading feedback, duplicate-submit protection, and retry behavior. Screenshots are retained in [`crm-postsave/`](crm-postsave/); Admin and Sale action menus and the converted student after reload were visually inspected.
- **FACT:** `node tests/browser/customer-feedback-class-flow.mjs` passed against its own disposable SQLite database. It exercised student create/update/import flows, validation and retry after intentional temporary failures, class creation, two-weekly-slot schedule editing, enrollment, roster reload and class detail. Its final output was `PASS student CRUD pending/retry, class create/enrollment, schedule and roster workflows; only deliberate retry 503 observed`. Screenshots are retained in [`class-workflow/`](class-workflow/), including mobile create, schedule and student steps.
- **FACT:** The test-only CRM database and server were stopped and the exact disposable directory `/private/tmp/easyup-postsave-20261231.IJcbpI` was removed. These tests did not write to workspace, demo or production databases.
- **FACT:** `node tests/browser/crm-revenue-workflow.mjs` passed for appointment search/status/action/date-range/detail/export/reload and revenue create/search/edit/reload/mobile. The wide finance table stays inside a labeled keyboard-scrollable region at 390 px. Its mobile action state was visually reviewed; captures are in [`crm-revenue/`](crm-revenue/).
- **LIMIT:** The above is local synthetic CRUD proof. It does not replace authenticated production CRUD, demo-role comparison or the remaining whole-app action/permission matrix.

### Public registration and admissions recheck

- **FACT:** `node tests/browser/registration-form-workflow.mjs` passed against a disposable production-bootstrap SQLite database: Admin creates a public registration form, public page displays EasyUp branding, a mobile submission completes, the submission count persists after reload, and the CRM lead appears. The captured success, pending, retry-ready and Admin screens are under [`public-registration/`](public-registration/); the mobile success state was visually inspected.
- **FACT:** The disposable registration server and database were stopped and the exact QA directory `/private/tmp/easyup-registration-recheck-20261231` was removed. No workspace, demo or production business data was written.

Browser screenshots are retained in this local QA folder for inspection. PNG captures are excluded from Git by the repository's `*.png` ignore rule; code/docs publication therefore does not imply the captures are available from the remote repository.

### Parent, teacher, app management and finance recheck

- **FACT:** `tests/browser/parent-portal.mjs` passed on a disposable local database with the repository EasyUp PNG fixture: create/edit parent account, two-child scoping, overview, schedule, progress, homework submission/status, absence request, reload, logout and 390 px layout. The mobile screenshot was reviewed; it shows the actual EasyUp logo, name and hotline in the synthetic tenant.
- **FACT:** `tests/browser/attendance-session-teacher-workflow.mjs` passed on a separate disposable database: assigned-class scoping, denial for a CRM route and another teacher's class, attendance/homework/departure persistence after reload and a 390 px roster with all labeled fields.
- **FACT:** `tests/browser/teacher-admin-actions.mjs` passed against a disposable local server: teacher password update, branch transfer, lock denied while assigned and allowed after unassign, persistence after reload, staff-teacher handoff, and training-manager role denial. Captures are in [`teacher-admin/`](teacher-admin/); the role-denial state was visually inspected.
- **FACT:** `tests/browser/app-management-invoice-workflow.mjs` passed: register app, activate, create the linked app-fee invoice, synchronize partial and full payment, lock/unlock, delete an unlinked registration, enforce staff action permission, recover a load error, and keep zero-fee registrations invoice-free. The mobile registration screenshot was inspected; the table uses horizontal scroll with an explicit helper and the add action remains visible.
- **FACT:** `python3 -m unittest tests.test_finance_bill_workflow -v` passed 10/10, including the browser workflow. It covers invoice create/edit/reload, course/class line links, payment splits and due dates, total validation, explicit receipt confirmation, Sale read-only enforcement and older-database migration. The fresh invoice/print screenshots and PDFs are retained in [`finance-bill/`](finance-bill/); Vietnamese print output was visually inspected and shows the configured EasyUp logo, name, address, hotline and website. Test output first rewrote its historical tracked screenshot folder; the new captures were copied here and the tracked originals were restored.
- **FACT:** `node tests/browser/finance-contract-balance-workflow.mjs` passed: overdue/paid state derives from the saved schedule, remaining balance is visible, and stale edits are rejected through the version token. Desktop/mobile and conflict screenshots are retained in [`finance-contract-balance/`](finance-contract-balance/).
- **FACT:** `node tests/browser/finance-transfer-parity.mjs` passed on a disposable local database with the repository logo fixture: 12 synthetic transfers, delayed-load navigation, search, pagination, CSV export, student/item transfer print across four page layouts, class-move history, and tablet/mobile nested-table keyboard scrolling passed with zero browser errors. Captures are in [`finance-transfers/`](finance-transfers/); the mobile table and branded transfer receipt were visually reviewed.
- **FACT:** `node tests/browser/report-finance-debt-columns.mjs` passed against a disposable local bootstrap server: 36 debt-report UI columns match the four CSV tail headers; long mobile filters remain accessible, keyboard-expandable and overflow-free for debt/student finance; reduced-motion disclosure transition is within the app limit. Captures are in [`finance-debt-report/`](finance-debt-report/). The temporary server and database were stopped and removed.
- **FACT:** `node tests/browser/easyup-motion-policy.mjs` passed: route entry, modal, navigation flyout and account/notification dropdown animations run and clear; reduced-motion disables their motion; the flow produced no page errors or business writes. Screenshots are in [`motion-current/`](motion-current/).
- **FACT:** `node tests/browser/customer-feedback-login-permissions.mjs` passed fresh: Admin creates and edits multi-group staff permissions; a staff manager sees only groups already granted, cannot grant `Giám đốc trung tâm`, and can create another authorized account; permission revocation refreshes an already-open session and fails closed if authorization cannot be verified. Compact login and mobile form/layout checks passed. Screenshots are in [`staff-permissions/`](staff-permissions/), including manager edit and unavailable-auth fail-closed states.
- **FACT:** `node tests/browser/training-assessment-workflows.mjs` passed fresh for test creation/filtering, learner score entry and persistence, homework create/filter/reload, and mobile forms. `node tests/browser/daily-evaluation-session-flow.mjs` passed for roster/session selection, quick rubric scoring, publish, class comment, reload persistence, published-edit lock and mobile render. Captures are in [`training-assessments/`](training-assessments/) and [`daily-evaluation/`](daily-evaluation/).
- **FACT:** One mobile training screenshot had been captured during the sidebar's 180 ms close transition. The browser test now waits for the collapsed sidebar to leave the viewport before each mobile capture; `node --check` and the full assessment workflow passed again. The corrected create-form screenshot was visually reviewed. This was a test-capture timing issue, not a reproduced product defect.
- **LIMIT:** These flows use disposable local data. They do not prove current production role behavior or exact teacher/parent demo parity; finance summary/report formulas and all remaining role/action paths still require coverage.

## Known access and release boundaries

- Supplied teacher and parent credentials on the reference demo were each tried once and rejected with the demo's generic login error. Do not claim authenticated demo-role comparison or retry blindly.
- The supplied Drive video was reported playable and sampled for CRM, finance, course materials, daily evaluation and leave. Its sampled frames did not show teacher/parent login or portals.
- Existing reports contain historical main and VPS release pins; refresh `origin/main`, `/srv/center-edu/current`, public assets, and service health before each publish/deploy action. `main` is not proof of live deployment.
- This current session has no Notion tools; this checkpoint is saved in the repository QA structure and is not a Notion update.
- **LIMIT:** The requested status mail for QA-only `c89216d` could not be delivered to the VPS release owner. ORCA returned `no_active_sender_terminal` because this Codex shell has no active `ORCA_TERMINAL_HANDLE`. No deployment was requested for `c89216d` because it changes only tests and QA docs; the runtime remains `86a6092`.

## Next work sequence

1. Continue authenticated production UI verification of Admin/Sale, staff permission edit/revoke, and the CRM post-save path when a browser host is available; use owned synthetic data and supported cleanup only.
2. Continue the connected CRM → student/parent → class/enrollment → teacher/training → contract/invoice/debt/report QA ledger with synthetic IDs and screenshots; compare the same task sequence on demo where authenticated evidence is available.
3. Recheck teacher/parent links and all remaining menus, print paths, responsive states and reduced-motion behavior. Keep unresolved findings explicit and the same goal active.
