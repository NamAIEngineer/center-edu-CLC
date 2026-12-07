# A10 teacher attendance workflow QA

Date: 2026-12-08  
Worktree: `/tmp/center-edu-prod-merge-20261207`  
Scope: teacher assignment boundaries, attendance roster save/reload, homework filtering, departure marking, and the customer-facing empty state. All test records used disposable local databases.

## Changes

- The A10 browser test now creates its own branch and student. It no longer depends on a seeded “Demo Student,” so it can run against a clean production-bootstrap database.
- Async route renders are serialized and coalesced. Login and immediate navigation previously raced while writing to the shared screen and could leave duplicate attendance rosters in the DOM.
- The attendance date now uses the browser's local calendar date instead of UTC, avoiding a one-day mismatch near midnight in Vietnam.
- The unassigned-date error is now Vietnamese and is exposed with `role="alert"`; loading and success messages remain `role="status"`.
- The attendance roster table gives the student-code column enough width to avoid wrapping codes at hyphens.

## Verification

- `tests.test_feedback_attendance_materials`: **8/8 passed**, including session-assigned teacher access, out-of-date denial, cancelled-session denial, class-teacher access, homework filtering, departure save, and migration checks.
- Python regression suites: **391/391 passed** — root 110, `tests/` 253, `modules/tests/` 28.
- `tests/browser/attendance-session-teacher-workflow.mjs`: **PASS** in `Asia/Ho_Chi_Minh`. It verifies the default date equals the local date, then logs in as a session-assigned teacher; loads the assigned roster; saves attendance, homework state, and note; reloads and verifies persisted values; filters the log by homework state; marks departure and verifies after reload; rejects an unassigned date; verifies primary class teacher access; and asserts one roster after navigation/reload with no unexpected API/page errors.
- `tests/browser/empty-state-coverage.mjs`: **PASS**, 137 routes, 105 empty screens with a working entry action, 0 page errors.
- Node syntax checks, Python compilation, and `git diff --check`: **PASS**.

## Screenshots

- `01-session-teacher-roster.png`
- `02-session-teacher-saved.png`
- `03-homework-filter-after-reload.png`
- `04-departure-assigned-session.png`
- `05-departure-saved.png`
- `06-unassigned-date-denied.png`

All are local captures in this directory. The UI shows the saved attendance and homework status after reload, the departure status after reload, and a Vietnamese access-denied message for an unassigned date.

## Demo comparison and release state

The earlier live-demo inspection recorded separate arrival/departure tabs, class and session selectors, and a status dialog; the local departure flow follows that sequence. This run did not capture a fresh screenshot from the demo, so exact same-session visual parity remains unverified.

This work is still uncommitted in a dirty integration candidate. It has not been pushed to `main` or deployed. Whole-app acceptance is not established by the 137-route empty-state pass; the independent release review still has A9 parity and deployment request-size configuration unresolved.

The browser scripts created QA records only inside temporary SQLite databases and removed them during cleanup. Workspace and demo databases were not accessed or changed.
