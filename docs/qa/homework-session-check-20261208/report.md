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
