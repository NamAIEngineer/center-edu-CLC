# EasyUp whole-app goal checkpoint — 2026-12-31

This file carries forward the same active whole-app goal. It is a checkpoint, not a whole-app acceptance report.

## Ownership and pinned source state

- The active Goal tool still reports the goal as `active`.
- The original dirty checkout `/private/tmp/center-edu-whole-app-20261229` was left untouched.
- Code and local QA are being done in `/private/tmp/center-edu-main-clean-20261231`, branch `codex/easyup-teacher-staff-route-20261231`.
- The branch base and freshly observed `origin/main` were both `c1ab753458b0aab3396af72b334cf469e13972cb` before the CRM raw-intake candidate. Candidate `86a609284c042ae02ab514b111459ec8b1abe6be` is now on remote `main`; it is not deployed yet.
- The VPS release owner remains the only VPS writer. No direct production write/deploy occurred in this CRM slice.
- Demo access was read-only. No demo submission or database change occurred.
- All writes in the two browser checks used each test's disposable SQLite database; the test runners removed it at exit. No workspace, demo, or production database was opened for write.

## Acceptance ledger carried forward

The scope remains the full admissions/CRM → student/parent → courses/classes/schedule/enrollment → training/teacher → contract/invoice/receipt/debt/report chain, all actual menus and permission groups, brand settings and print, teacher/parent portal, responsive layout, loading feedback and reduced-motion-safe animation.

| Workstream | Current status | Evidence / next check |
|---|---|---|
| Original A1–A14, C1–C7, V1–V10 | OPEN | Reuse the existing parity matrix and QA reports; verify each connected flow on its exact release. |
| A15–A19, C8, V11 live acceptance | OPEN | Historical live synthetic workflows exist, but each current release still needs a route/action ledger and original-step retest after deploy. |
| CRM raw intake enrichment | LOCAL_PASS, not demo-parity complete | This checkpoint's candidate and local evidence below. Source/referral and school remain text controls because no authoritative local CRM catalog API is wired to this form. |
| CUST1 login title | Historical/local and public-login checks passed | Current public title/logo read was not repeated in this slice. |
| CUST2 multi-permission create/edit and enforcement | Local checks passed; historical owned live fixture exists | Current production release and live staff edit/revoke flow still need independent exact-release recheck. |
| B1 center identity/logo | Earlier local and public brand checks passed | Recheck `/api/brand` and current tenant settings after candidate deployment; original chat logo attachment was not recovered for pixel comparison. |
| B2 invoice print | Earlier local A4 and owned QA-invoice print-only checks passed | Recheck public logo/contact and print-only flow against the current deployed release; keep invoice amounts and collection state unchanged. |
| B3 teacher and parent | Local synthetic web flows passed | Demo teacher/parent sign-ins previously returned a generic login error; exact private demo role parity remains UNKNOWN. No native app claim. |
| B4–B5 all-app visual and motion | Partial | Existing route captures/motion checks cover slices. Continue all-menu and role matrix; test slow/failing CRUD and reduced motion. |
| B6 incremental release | OPEN | Publish only a tested candidate; send exact SHA to the VPS owner and verify the resulting public release and actions. |

## CRM raw-intake candidate

The candidate expands the local raw CRM form with learner contact/address, school and class history, study goals, active-course choices and custom course text, source/referral fields, sale assistant, two guardian profiles, editable multi-value fields, dependent Vietnamese province/commune selectors, a read-only selected-center field, and visible create-time required marks. The existing data route stores these values, supports clearing on edit, and retains CSV import/export for the two multi-value fields. School and source are free text: the current `/center/options` screen is a generic options list without category-aware CRM reference data, so the form does not invent a dropdown catalog.

Observed read-only demo form fields include center, learner identity/contact/address, school/class/course interests, learning purpose, source/referral, and two guardian groups. The local form is grouped and responsive, while the demo uses a denser three-column layout. This is functional coverage for a slice, not a claim of exact layout or full demo parity.

### Local proof

- `python3 -m unittest tests.test_crm_customer_subroutes tests.test_crm_return_to_raw tests.test_crm_http_role_guards -v` — 26 passed.
- `CENTER_EDU_VISUAL_CAPTURE_DIR=/private/tmp/easyup-crm-raw-intake-qa-20261231 node tests/browser/crm-raw-intake.mjs` — passed: synthetic branch/course, create/save/reload/edit/clear, province-to-ward choices and stale-ward clearing, CSV import/export, 34 provinces, 126 Hanoi ward/commune choices, 390 px no-horizontal-overflow, no browser console errors.
- `CENTER_EDU_VISUAL_CAPTURE_DIR=/private/tmp/easyup-crm-raw-intake-qa-20261231 node tests/browser/crm-return-to-raw.mjs` — passed: Admin and Sale return-to-raw workflow, raw create including auto and manual code, selected branch, persistence/edit, canceling a prospect return, 390 px form/list layout, no browser errors.
- The modal top was visually inspected at desktop and mobile widths. Captures are retained in [`crm-raw-screenshots/`](crm-raw-screenshots/), including [desktop intake](crm-raw-screenshots/crm-raw-intake-create-desktop.png), [mobile intake](crm-raw-screenshots/crm-raw-intake-create-mobile.png), [Admin saved row](crm-raw-screenshots/12-admin-raw-saved-record-filtered-1440x1000.png), and [Sale mobile save state](crm-raw-screenshots/11-sale-raw-create-mobile-save-390x844.png). The original runner output is in `/private/tmp/easyup-crm-raw-intake-qa-20261231/`.
- `git diff --check` passed before checkpoint authoring. Node syntax checks passed for both browser scripts.

### Public read after push

- **FACT:** HTTPS GET to `https://easyupenglish.edu.vn/api/health` returned HTTP 200 (`ok: true`) and `/api/brand` returned HTTP 200 with the configured name, address, hotline, website, and logo fields. No write was made.
- **FACT:** Public `GET /modules/crm_customer_views.js` returned HTTP 200 with SHA-256 `1752f110021728520dd4cd307214cc7ef39d9bf73e886e6112a5687e2229ba14`, while commit `86a6092` contains SHA-256 `a7fdc2970d86ce66a0f259f5313acb45af127940d0b1adfc328efb6dd0b30ca8`. `GET /data/vietnam-administrative-units.json` returned HTTP 404. Therefore `86a6092` is not serving on production at this read. No release-owner receipt has arrived yet.
- **LIMIT:** Health and brand reads do not prove the active VPS release pointer or any authenticated CRM action. Wait for the release owner, then check the exact release and replay UI create/edit/reload with owned QA data.

The CRM slice is not yet published. After the final diff review, rerun the focused checks if any product code changes, commit on the clean candidate branch, verify `origin/main` has not moved, then publish the exact tested SHA and notify the release owner through an available authorized ORCA channel. Do not deploy from this checkout.

## Known access and release boundaries

- Supplied teacher and parent credentials on the reference demo were each tried once and rejected with the demo's generic login error. Do not claim authenticated demo-role comparison or retry blindly.
- The supplied Drive video was reported playable and sampled for CRM, finance, course materials, daily evaluation and leave. Its sampled frames did not show teacher/parent login or portals.
- Existing reports contain historical main and VPS release pins; refresh `origin/main`, `/srv/center-edu/current`, public assets, and service health before each publish/deploy action. `main` is not proof of live deployment.
- This current session has no Notion tools; this checkpoint is saved in the repository QA structure and is not a Notion update.

## Next work sequence

1. Finish the CRM candidate review and publish the tested slice; get a release-owner receipt and verify live assets/actions before marking it DEPLOYED or LIVE_PASS.
2. Continue the connected CRM → student/parent → class/enrollment → teacher/training → contract/invoice/debt/report QA ledger with synthetic IDs and screenshots; compare the same task sequence on demo where authenticated evidence is available.
3. Recheck current CUST1/CUST2 and brand/print release state, then teacher/parent links and all remaining menus/responsive states. Keep unresolved findings explicit and the same goal active.
