# EasyUp whole-app goal recheck — 2026-12-23

## Current source and release pin

- The audit checkout is `codex/class-list-detail-link-20261222` at `d2badbd47b368be785426b78fb96c7ca8df143f6`; `origin/main` and GitHub `refs/heads/main` resolve to the same commit. The checkout was clean before this report was added.
- ORCA check for `run_08ba98fd0331` / `term_f18a724b-1e89-407a-8288-34058875344e` returned `No messages`.
- Public EasyUp `/api/health` returned HTTP 200 with `ok: true`. Cache-busted `/app.css` returned HTTP 200 and SHA-256 `7df8a9f8201a371cf2da747235b22b23423d7847c2a08b99ba929c2c9e8e1f34`, exactly matching this checkout's `static/app.css`.
- This is an evidence-only update; no runtime file or production/demo/workspace database was changed.

## Customer login title and staff permissions

- A fresh public EasyUp DOM measurement at 1440×900 showed the full center name, a loaded logo, a 25.92 px title and no horizontal overflow. Existing seven live screenshots from the same 2026-12-23 release check remain under `docs/qa/customer-feedback-login-permissions-20261223/live/`.
- The local disposable browser test passed for multi-group create, role-scoped options, edit, save and reload. The local test screenshots below use synthetic data and the generic local `Center EDU` brand; they are not production screenshots.
- `python3 -m unittest tests.test_staff_permission_groups -v`: **9/9 PASS**. This includes group validation, role-boundary denial, audit/version behavior, and finance/training/CRM access cases.
- Live staff multi-group persistence and basic route/API enforcement were already exercised with one clearly named QA account in `docs/qa/permission-role-production-20261223/report.md`. That account remains locked with no groups because the app has no supported hard-delete action. No real staff, student or finance record was changed.
- Local screenshots: [`login-role/`](screenshots/login-role/).

## Class create, schedule and roster

- The local browser flow passed against a newly created temporary SQLite database: course choice/defaults, editable sessions/hours, class save, two weekly slots with separate rooms, roster transition, student enrollment, reload, syllabus, future schedule edit, reschedule/cancel/replace, error recovery and clean browser console.
- `python3 -m unittest tests.test_class_weekly_schedule_feedback tests.test_class_weekly_slots tests.test_r19c_class_management -v`: **23/23 PASS**.
- Local screenshots: [`class-flow/`](screenshots/class-flow/). They show two weekly meetings and the saved/enrolled roster on the QA branch in the disposable local app.
- Production class save/enrollment was not attempted. The current class API and UI expose no supported class-delete action; creating a live QA class would leave a persistent production record. No live class POST occurred in this pass.

## Remaining acceptance and limits

- The full goal remains **ACTIVE / IN_PROGRESS**. These checks do not close whole-app demo parity, all-menu CRUD, every role, responsive layouts, loading/error/popup states, or purposeful motion.
- Authenticated demo Teacher and Parent flows remain `UNKNOWN`; their supplied demo sign-ins previously returned a generic login failure, so this recheck did not retry them.
- Read-only inspection of an existing demo invoice confirmed visible parent, amount-in-words and signature content; VAT and phone/contact labels were not visible in that print view. Local invoice evidence and supported fields remain documented in `docs/qa/finance-bill-print-only-20261223/`; do not invent unmodeled invoice fields.
- A fresh live EasyUp screenshot attempt via Orca timed out twice at `Page.captureScreenshot`; the live DOM measurement and existing dated live screenshots are available, but no new live PNG was captured in this pass.
- The prior screenshots and current source hashes establish the two customer fixes are already present in the deployed assets. No new runtime commit or deploy was needed for this recheck.

## Fresh continuation check — 2026-12-23

- `git fetch origin main` completed; current `HEAD` and `origin/main` are both `573e8fbb61fb6704de9c2c8c8798f17b0f5fbb2d`.
- README command `python3 test_all.py` passed **455/455** (110 root, 317 `tests/`, 28 `modules/tests/`). The runner used a temporary `CENTER_EDU_DB` guard path and removed it. Ten tracked screenshot fixtures that the suite rewrote were restored to their pre-run contents; no workspace/demo/production database was opened or changed.
- ORCA check for the active release run returned `No messages`.
- Public EasyUp `/api/health` returned HTTP 200 and `ok: true`. Public GETs of `/app.js`, `/app.css`, `/modules/training_routes.js`, and `/modules/crm_potential_actions.js` returned HTTP 200; all four SHA-256 values matched this checkout. The exact values and limits are recorded in `docs/parity/HANDOFF.md` under the continuation checkpoint.
- No runtime source changed and no deploy was performed. These checks do not close teacher/parent demo authentication, all-route CRUD/role parity, finance/report formulas, remaining settings or full motion acceptance. The goal remains active.
