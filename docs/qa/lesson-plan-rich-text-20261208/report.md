# Lesson-plan rich text and safe rendering — 2026-12-08

## Demo comparison

Read-only comparison used the demo lesson editor at `/training/course/curriculum/edit-lecture/39741/1835310`. It has separate rich-text editors for lesson content and homework. The local editor now has the same two editing areas and basic formatting for bold, italic, underline, and ordered/unordered lists, with sanitized paste and a saved attachment control.

The demo editor also exposes strikethrough, subscript/superscript, indent controls, links, images, tables, horizontal rules, special characters, undo/redo, and full-screen editing. Those advanced controls are still a parity gap in the local version. Images can currently be attached as lesson files but are not embedded inline. This release does not claim complete editor parity.

Screenshots: [demo editor](screenshots/demo-edit-lecture-reference.png), [local create form](screenshots/lesson-plan-create-form.png), [local created plan](screenshots/lesson-plan-after-create.png), [local edit form](screenshots/lesson-plan-edit-form.png), [local saved state after reload](screenshots/lesson-plan-after-edit-reload.png), [local mobile layout](screenshots/lesson-plan-mobile.png), and [local empty state](screenshots/lesson-plan-empty-without-sessions.png).

## Change

- Added one shared browser HTML sanitizer for lesson-plan rendering and the public registration form.
- Added a server-side allowlist sanitizer for lesson content and homework on save and read, including older stored values.
- Replaced lesson content and homework textareas with accessible rich-text editors; preserved formatting through create, edit, reload, list rendering, and Excel export. Search uses sanitized plain text; details rendering was reviewed in code but is not a separate browser assertion in this slice.
- Kept lesson attachments as separate files; file validation and role checks remain in place.

## Verification

- `python3 -m unittest tests.test_course_lecture_plan_candidate -v` — 6 passed on a temporary SQLite database; covers create, edit, delete, role checks, file validation/download, reload persistence, rich-text controls, safe save/read, and export.
- Re-ran the browser CRUD test after moving screenshot output to this folder — passed.
- `python3 -m unittest tests.test_registration_forms -v` — 2 passed.
- The public-registration browser XSS regression flow passed against its own temporary SQLite database.
- Python compilation, JavaScript syntax checks, and `git diff --check` passed.
- No production or demo records were created, changed, or deleted during this verification.

## Release

- Code commit `67db2f71fd5a3a8849b0b34f2c5a05e7c8aecbc8` was pushed fast-forward to `main` and is active at `/srv/center-edu/releases/67db2f71fd5a3a8849b0b34f2c5a05e7c8aecbc8`.
- Before switching, `/var/lib/center-edu/backups/center-edu.sqlite3.before-67db2f7-20261208.bak` passed SQLite integrity checks and has mode `0600`.
- After restart, `center-edu.service` was active and `/api/health` returned healthy. The home page and public-registration HTML returned HTTP 200; deployed entrypoint, registration, training, sanitizer, app.js, and app.css hashes matched the release.
- Live and backup SQLite databases both passed `PRAGMA integrity_check`; all 80 table row counts matched (74 rows total). This release adds no schema migration and changed no production business data.
