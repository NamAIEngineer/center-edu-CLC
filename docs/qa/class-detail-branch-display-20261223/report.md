# Class detail branch label — 2026-12-23

## Finding

- **FACT:** On the clean `205ce2bb74488544ae252847b696157d02b740ae` base, the disposable class-flow test created a class while the selected branch was `Chi nhánh QA`. `GET /api/classes/{id}` returned no `branch_name`; the added regression failed with `actual: undefined` and `expected: 'Chi nhánh QA'`.
- **FACT:** `classes` does not own a branch column. Creation maps a class to `bm_entity_scopes`; `classDetailScreen` already renders `detail.branch_name` and showed `—` because the detail query did not project that scope.
- **Fix:** `class_detail` now left-joins `bm_entity_scopes` and `bm_branches`, selecting the branch id/name with the tenant join condition. Existing `require_entity_scope` remains the authorization gate. Unmapped legacy classes keep a null branch name and the UI fallback.

## Proof

- `CENTER_EDU_VISUAL_CAPTURE_DIR=/tmp/easyup-class-branch-fixed-20261223 node tests/browser/customer-feedback-class-flow.mjs` — PASS. Covers class create and detail API, displayed branch name, roster, weekly schedule edit, syllabus, reschedule/cancel/replacement history, mobile wizard and clean browser console.
- `python3 -m unittest tests.test_r19c_class_management tests.test_class_weekly_slots -v` — **15/15 PASS**. The branch-manager test verifies an assigned manager can read the correct branch label and receives 404 for a class in an unassigned branch.
- `CENTER_EDU_VISUAL_CAPTURE_DIR=/tmp/easyup-permissions-20261223 node tests/browser/customer-feedback-login-permissions.mjs` — PASS. Login title sizing, multi-group create/edit/reload, mobile containment and motion preferences remain passing.
- Screenshot: [`class detail with branch`](screenshots/class-detail-branch.png).
- The browser and unit tests used disposable databases and cleaned them up. No workspace, demo or production database was opened or modified in this local test batch.

## Release state

- **LOCAL_PASS** for API, UI and branch-scope regression.
- **MAIN_PENDING / DEPLOYED_UNKNOWN / LIVE_PASS_PENDING.** This report alone does not prove publication or production. Send the exact tested source commit to the sole VPS release agent after code review and publication; repeat the same detail action on EasyUp after the agent confirms deployment.
- The wider EasyUp parity goal remains active. Teacher/parent demo access, printed invoice parity and screen-by-screen menu/role acceptance remain open in `docs/parity/MATRIX.csv`.
