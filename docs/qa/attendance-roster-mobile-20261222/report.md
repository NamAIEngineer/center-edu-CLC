# Attendance roster mobile QA — 2026-12-22

## Defect and change

At 390 px, the editable attendance roster forced an 820 px table and clipped the student fields. The read-only attendance history also stayed a wide table, hiding its right-side fields behind horizontal scrolling.

The mobile view now stacks both tables into labeled cards. The desktop table layout is unchanged. The attendance save API and fields are unchanged.

## Proof

- `node --check static/modules/training_routes.js` — passed.
- `node --check tests/browser/attendance-session-teacher-workflow.mjs` — passed.
- `git diff --check` — passed.
- `node tests/browser/attendance-session-teacher-workflow.mjs` — **PASS** on a disposable SQLite database. The test covers assigned-session attendance, homework, departure, teacher scope, 390 px history and roster layout, save, and reload persistence. It asserts that neither table exceeds its card width and that all six history fields and five editable fields have visible labels.
- The browser reported no unexpected page errors or failed API requests; the only 403 is the expected out-of-assignment roster access check.

## Screenshots

- [Mobile roster before save](01-mobile-roster-before-save.png)
- [Mobile roster after save](02-mobile-roster-saved.png)
- [Mobile roster after reload](03-mobile-roster-after-reload.png)

Screenshots use synthetic QA student and class records. No workspace, demo, or production database was written.

## Release

This is a verified local change on `fix/attendance-roster-mobile-20261222`, based directly on the current `origin/main`. It is not yet committed, pushed, or deployed.
