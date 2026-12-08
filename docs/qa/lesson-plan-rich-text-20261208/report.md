# Lesson-plan rich text and safe rendering — 2026-12-08

## Demo comparison

Read-only comparison used the demo lesson editor at `/training/course/curriculum/edit-lecture/39741/1835310`. It has separate rich-text editors for lesson content and homework. The local editor now has the same two editing areas and the demo's text-formatting controls: bold, italic, underline, strikethrough, subscript/superscript, ordered/unordered lists, indent/outdent, safe links, tables, horizontal rules, special characters, undo/redo, and full-screen editing. Link targets are limited to HTTP(S); table dimensions are limited to 1–10 rows and columns. Sanitized paste and separate lesson-file attachments are supported.

The demo also has inline image insertion. The local version still supports image files as lesson attachments, not inline images. This release does not claim full editor parity or full-app parity.

Screenshots: [demo editor](screenshots/demo-edit-lecture-reference.png), [local create form](screenshots/lesson-plan-create-form.png), [local created plan](screenshots/lesson-plan-after-create.png), [local edit form](screenshots/lesson-plan-edit-form.png), [local saved state after reload](screenshots/lesson-plan-after-edit-reload.png), [local mobile layout](screenshots/lesson-plan-mobile.png), and [local empty state](screenshots/lesson-plan-empty-without-sessions.png).

## Change

- Added one shared browser HTML sanitizer for lesson-plan rendering and the public registration form.
- Added a server-side allowlist sanitizer for lesson content and homework on save and read, including older stored values.
- Replaced lesson content and homework textareas with accessible rich-text editors; preserved formatting through create, edit, reload, list rendering, and Excel export. Selection-based link/table/special-character insertion uses browser `Range` APIs so edits preserve the selected text and insertion point. Search uses sanitized plain text; details rendering was reviewed in code but is not a separate browser assertion in this slice.
- A browser screenshot review caught selected text splitting when inserting a table after a link. The E2E now asserts the full linked phrase remains after insert and save; the insertion flow was corrected and the resulting screenshot shows the complete text.
- Kept lesson attachments as separate files; file validation and role checks remain in place.

## Verification

- `python3 -m unittest tests.test_course_lecture_plan_candidate -v` — 6 passed on a temporary SQLite database; covers create, edit, delete, role checks, file validation/download, reload persistence, safe save/read, and export. Browser coverage exercises all shipped toolbar actions, rejects unsafe link schemes and out-of-range tables, and asserts the linked phrase and formatting survive save/reload.
- `python3 -m unittest tests.test_registration_forms -v` — 2 passed.
- The public-registration browser XSS regression flow passed against its own temporary SQLite database.
- Python compilation, JavaScript syntax checks, and `git diff --check` passed.
- No production or demo records were created, changed, or deleted during this verification.

## Release

- Code commit `67db2f71fd5a3a8849b0b34f2c5a05e7c8aecbc8` was pushed fast-forward to `main` and is active at `/srv/center-edu/releases/67db2f71fd5a3a8849b0b34f2c5a05e7c8aecbc8`.
- Before switching, `/var/lib/center-edu/backups/center-edu.sqlite3.before-67db2f7-20261208.bak` passed SQLite integrity checks and has mode `0600`.
- After restart, `center-edu.service` was active and `/api/health` returned healthy. The home page and public-registration HTML returned HTTP 200; deployed entrypoint, registration, training, sanitizer, app.js, and app.css hashes matched the release.
- Live and backup SQLite databases both passed `PRAGMA integrity_check`; all 80 table row counts matched (74 rows total). This release adds no schema migration and changed no production business data.

## Follow-up release candidate

- Adds the remaining safe formatting controls listed above, except inline image insertion.
- Local browser screenshots and tests are refreshed after the selection-preservation fix. The currently deployed production release remains `67db2f7` until this follow-up is pushed and deployed.
