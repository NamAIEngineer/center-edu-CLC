# Roles, responsive UI and motion scout — 2026-12-23

## What I could not verify

- **UNKNOWN:** Exact teacher and parent demo UI, their app-specific flows, and the cause of the supplied accounts' generic sign-in failures. Existing current evidence explicitly says each supplied demo credential was attempted once and rejected; I did not retry or inspect private data (C1, C3, C4).
- **UNKNOWN:** Complete per-route responsive/layout and reduced-motion behavior across every menu. Existing route smoke is broad but first-action smoke does not prove complete CRUD or every component state.

## Acceptance table

| ID | Result | Evidence |
|---|---|---|
| A1 | Preserved | Audited current role/UI/motion ledger without narrowing overall app scope. |
| A4 | Partial, concrete gap found | Broad responsive checks exist; reduced-motion selectors miss several route-specific spinners. |
| C1 | PASS | No DB, demo or production connection or mutation. |
| C2 | PASS | Only this report was written. |
| C3 | PASS | No credentials, logins, source edits, commits, deploys or sub-workers. |
| C4 | PASS | Findings distinguish known evidence and unknowns. |
| V1 | Controller check required | Report path is declared in the task; controller should verify report and pin. |
| V2 | Controller check required | Source locations below are independently re-readable by controller. |

## Findings

- **FACT:** Teacher and parent demo-role parity is still unknown. Existing evidence says the teacher account and parent account each returned a generic auth error once; teacher workflows pass locally on temporary SQLite, and the parent portal has child-scoped local API/browser tests. See `docs/qa/demo-role-login-recheck-20261223/report.md`, `docs/qa/teacher-role-browser-20261222/report.md`, and `docs/qa/parent-portal-20261222/report.md`.
- **FACT:** Role policies are explicit in `modules/permissions.py`: Teacher can read training routes; Student gets narrower route patterns; Parent has `/parent/home` plus a dedicated portal allowlist; staff routes depend on groups. Existing live staff-only-Training check documented in MATRIX denied CRM and Finance. This is not evidence of full menu parity.
- **FACT:** Existing mobile checks cover 390px parent sections, teacher flows and route smoke, but do not establish all menus/CRUD popups at every width. `docs/qa/route-and-responsive-smoke-20261222/report.md` says its 137-route smoke verifies empty state/entry points, not each complete CRUD workflow.
- **FACT:** Global reduced-motion coverage is incomplete. Current rules in `static/app.css` cover shared request feedback (around line 598), class wizard/class edit spinner (around line 828), and parent spinner (around line 1106 changes duration to 2s, but does not stop/reduce the repeated rotation). The same CSS defines `.homework-spinner` (`homework-spin`, around line 926) and `.evaluation-loading-dot` (`evaluation-spin`, around line 970) without a `prefers-reduced-motion` override in that file. `MOTION-001` also calls whole-app coverage open.
- **INFERENCE:** The smallest concrete next motion test is to mount each existing homework/evaluation pending control under `prefers-reduced-motion: reduce` in a disposable local browser, read computed animation duration/name, then compare default motion. If the expected policy is zero or non-repeating motion, those selectors need reduced-motion overrides; no accessibility change is proposed here.

## Best next bounded local test

Use a disposable local SQLite Playwright fixture with the existing teacher homework and daily-evaluation flows. Force reduced motion while a save is pending for `.homework-spinner` and `.evaluation-loading-dot`, and assert the selected policy alongside the existing default-motion assertions. Capture desktop and 390px screenshots; do not use demo/production or real accounts. Also check `.parent-spinner` because its current reduced-motion duration is 2s rather than disabled, so clarify whether that is intentional before changing it.

## Evidence and boundaries

- `docs/parity/MATRIX.csv`: TCH-001, PRT-001, CUST-003, MOTION-001 remain open for reasons stated there.
- `docs/qa/route-and-responsive-smoke-20261222/report.md`: 137-route/empty-state smoke; bounded completeness limitation.
- `static/app.css`: the selectors/animation declarations cited above.
- Existing local teacher and parent reports provide safe disposable-browser paths; their prior results are evidence recorded in those files, not a rerun in this scout.

## Assumptions and unresolved

- **ASSUMPTION:** Reduced-motion mode should avoid continuous, decorative rotation for save/loading indicators; current task asks to audit motion, but does not specify whether a static indicator or hidden spinner is preferred.
- **Weakest link:** I did not run the browser test; computed runtime behavior follows directly from the CSS declarations but remains to be measured in the route states.
- **Unresolved:** Exact demo teacher/parent screens and full menu parity require working reference-role access or customer-provided screenshots/video.

Status: DONE_WITH_CONCERNS
Summary: A4 has a concrete route-specific reduced-motion coverage gap; teacher/parent reference parity and all-route responsive acceptance remain unknown.
Concerns/Blockers: Exact teacher and parent demo roles remain inaccessible from documented one-time sign-in checks; no further attempts were made.
