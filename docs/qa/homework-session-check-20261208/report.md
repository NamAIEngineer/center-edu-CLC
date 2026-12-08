# Homework session workflow QA — 2026-12-08

## Scope

This release slice implements the demo's session-based homework review and student-submission workflow. It does not certify that every screen and role in the full application matches the demo.

## Demo comparison

- Read-only inspection of `https://demo.center.edu.vn/training/homework` confirmed the class, lesson/session, student roster sequence; student and submission status filters; student search; submission time, answer, attachment, score and comment columns; and a per-student comment action.
- The demo comment view was empty for the inspected row. No records were created, edited or deleted on the demo.
- The local default view now follows the same class → session → student sequence. The pre-existing assignment catalogue remains available in a secondary `Quản lý bài tập` tab.
- Session homework text comes from the saved course lesson plan. Students can submit or update an answer and an allowed attachment; teachers can score only submitted work and exchange comments. The local UI keeps the wide roster scrollable inside its table on mobile.

## Changes

- Added additive SQLite tables for one submission per student and class session, plus per-student comments.
- Added session, roster/filter, submission, score, comment and attachment APIs. Student responses are restricted to the authenticated student's own row; teachers are restricted to assigned sessions; staff access is training-group gated and Sale-only is denied.
- Kept the older homework assignment API and create/filter screen available.
- Matched the Vietnamese page title and breadcrumb to the demo wording.
- Updated the resubmission action label to `Lưu cập nhật` and covered editing the answer while preserving the existing attachment.

## Verification

- `python3 -m unittest discover -v` — **110 passed**.
- Focused workflow/renderer unit tests — **4 passed**.
- `tests/browser/homework-session-workflow.mjs` — **passed**. Browser steps: select class and lesson; filter student; add/read comment; create legacy assignment; reload; check mobile overflow; sign in as a student; submit answer and PDF; update the answer without replacing the PDF; download the PDF; sign in as teacher; save a score; confirm the score is visible to the student.
- `tests/browser/training-assessment-workflows.mjs` — **passed** for test create/result persistence and legacy homework assignment create/filter/reload/error retry.
- `python3 -m py_compile app.py`, `node --check static/app.js`, and `git diff --check` — **passed**.
- New workflow browser data used a disposable temporary SQLite database. Screenshots in `screenshots/` use synthetic names and records. Workspace, demo and production business data were not used for CRUD tests.

## Screenshot evidence

- [Session roster](screenshots/homework-session-roster.png)
- [Filtered empty state](screenshots/homework-session-filtered-empty.png)
- [Comment saved](screenshots/homework-comment-saved.png)
- [Assignment create form](screenshots/homework-assignment-create-form.png)
- [Student submission form](screenshots/homework-student-submit-form.png)
- [Submitted answer and attachment](screenshots/homework-student-submitted.png)
- [Resubmission form](screenshots/homework-student-update-form.png)
- [Updated answer](screenshots/homework-student-updated.png)
- [Teacher score](screenshots/homework-session-scored.png)
- [Mobile roster](screenshots/homework-session-mobile.png)

## Release boundary

This is an incremental training workflow fix. It is not evidence of 100% demo parity or a complete CRUD/role audit across all routes. Production smoke checks are read-only; preserve the existing production database and take an integrity-checked backup before applying the additive schema migration.

## Production deployment

- Commit `b55dce5ae1bdaab94b9d8f62e72f0a5bf8a27840` was fast-forwarded to `main` and deployed at `/srv/center-edu/releases/b55dce5ae1bdaab94b9d8f62e72f0a5bf8a27840`.
- Before switching the release, SQLite online backup `/var/lib/center-edu/backups/center-edu.sqlite3.before-b55dce5.bak` passed `PRAGMA integrity_check` and is mode `0600`.
- After deployment, `center-edu.service` was active; public `/api/health`, `/app.js`, `/app.css`, and `/modules/training_routes.js` returned HTTP 200. All three served asset hashes matched the active release.
- The live DB and backup both passed integrity checks. All 78 pre-existing table row counts (74 rows total) matched the backup; the two new homework tables were empty. No production business records were created, updated or deleted.
- Production verification was limited to service/health/assets/database integrity. The authenticated homework flow was exercised against the disposable local database above; no production login or CRUD was used.

## Follow-up regression fix — 2026-12-09

The full Python suite exposed a session-list API regression: the query returned `homework_content`, but the response mapper attempted to read `content` and `homework`, raising a key error that the API surfaced as 404 for teachers, students, and staff. The mapper now sanitizes the selected `homework_content` field directly.

### Verification

- `python3 test_all.py` — **422 passed** across the repository root (110), `tests/` (284), and `modules/tests/` (28).
- Focused homework API tests — **3 passed** for teacher, student, and staff session access; cross-session authorization and attachment privacy remain covered.
- `tests/browser/homework-session-workflow.mjs` — **passed** on a disposable SQLite database. The fresh regression run creates a syllabus session and saved lecture-plan homework, confirms the mapped homework text appears in the correct roster both before and after reload, and checks that another session without lesson homework keeps the empty-content message. It then completes class → session → roster → score/comment and student submit/update/upload/download flows, with 0 document horizontal overflow and the table retaining its own scroll. Screenshot output was redirected to `/tmp/center-edu-release-verification-20261209/homework-ui-mapper-regression-02/` so the test did not overwrite tracked captures.
- JavaScript tests — **38 passed, 2 skipped, 0 failed**. `tests/evidence/test_shared_css_regressions.mjs` ran against a loopback server and separate temporary database.
- CSS geometry — **556/556 checks passed** for six routes at 390, 1280, 1440 and 1920 px. The mobile student-finance report filters now use full-width rows so long date labels remain readable. Captures: [student finance at 390 px](../css-regression-audit-20261209/after/screenshots/wide-table-scroll-390x844.png), [student list at 390 px](../css-regression-audit-20261209/after/screenshots/center-student-390x844.png).
- Homework browser captures for this follow-up are under [`screenshots/`](../homework-session-check-20261209/screenshots/), including [session roster](../homework-session-check-20261209/screenshots/homework-session-roster.png), [saved teacher score](../homework-session-check-20261209/screenshots/homework-session-scored.png), [student submission](../homework-session-check-20261209/screenshots/homework-student-submitted.png), and [mobile roster](../homework-session-check-20261209/screenshots/homework-session-mobile.png).
- The regression rerun also captured the [saved lesson homework in its matching session roster](../homework-session-check-20261209/screenshots/homework-session-roster-with-plan.png) and the [empty-content state for a session without a lesson plan](../homework-session-check-20261209/screenshots/homework-session-empty-content.png).
- All new browser and CSS checks used temporary SQLite files that were removed at exit. No workspace, demo, or production database was used or changed.
- This December 9 follow-up is a local QA fix; it has not been pushed to `main` or deployed to production.
