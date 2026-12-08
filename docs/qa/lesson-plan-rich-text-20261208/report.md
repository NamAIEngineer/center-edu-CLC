# Lesson-plan rich text and safe rendering — 2026-12-08

## Demo comparison

Read-only comparison used the demo lesson editor at `/training/course/curriculum/edit-lecture/39741/1835310`. It has separate rich-text editors for lesson content and homework, plus an inline image toolbar control. The local editor has the same two editing areas and the demo's text-formatting controls: bold, italic, underline, strikethrough, subscript/superscript, ordered/unordered lists, indent/outdent, safe links, tables, horizontal rules, special characters, undo/redo, and full-screen editing. Link targets are limited to HTTP(S); table dimensions are limited to 1–10 rows and columns. Sanitized paste and separate lesson-file attachments are supported.

This change closes the observed inline-image capability gap with a `Chèn ảnh` control. It accepts PNG/JPG/WEBP up to 256 KiB, requires alternative text, and keeps images in lesson-plan content. Local browser tests verified create, edit, reload, and an Excel export that uses alternative text instead of embedding the image. The default shared sanitizer still strips inline images; only course lesson plans opt in. This verifies the observed editor control and local flow, not full editor or full-app parity.

Screenshots: [demo editor](screenshots/demo-edit-lecture-reference.png), [local image insert](screenshots/lesson-plan-inline-image-insert.png), [local create form](screenshots/lesson-plan-create-form.png), [local created plan](screenshots/lesson-plan-after-create.png), [local edit form](screenshots/lesson-plan-edit-form.png), [local saved state after reload](screenshots/lesson-plan-after-edit-reload.png), [local mobile layout](screenshots/lesson-plan-mobile.png), and [local empty state](screenshots/lesson-plan-empty-without-sessions.png).

## Change

- Added one shared browser HTML sanitizer for lesson-plan rendering and the public registration form.
- Added a server-side allowlist sanitizer for lesson content and homework on save and read, including older stored values.
- Replaced lesson content and homework textareas with accessible rich-text editors; preserved formatting through create, edit, reload, list rendering, and Excel export. Selection-based link/table/special-character insertion uses browser `Range` APIs so edits preserve the selected text and insertion point. Search uses sanitized plain text; details rendering was reviewed in code but is not a separate browser assertion in this slice.
- A browser screenshot review caught selected text splitting when inserting a table after a link. The E2E now asserts the full linked phrase remains after insert and save; the insertion flow was corrected and the resulting screenshot shows the complete text.
- Added bounded inline image insertion for course lesson plans. Server and browser sanitizers accept only signature-checked PNG/JPEG/WEBP data URLs up to 256 KiB when explicitly enabled; the public registration flow keeps the default image-deny policy. HTML fields allow up to 400,000 characters including images and retain the 10,000-character limit for text and formatting. The API request cap for lecture-plan saves allows the combined bounded image and optional 5 MiB attachment.
- Kept lesson attachments as separate files; file validation and role checks remain in place.

## Verification

- `python3 -m unittest tests.test_course_lecture_plan_candidate tests.test_registration_forms` — 9 passed on temporary SQLite databases; covers lesson-plan CRUD, role checks, file validation/download, reload persistence, safe save/read, bounded inline images, and the public registration sanitizer.
- Browser coverage exercises the shipped toolbar actions, rejects unsafe link schemes and unsupported/oversized images, validates image insertion and alternative text, and asserts rich content and images survive edit/reload. Excel export contains the image description and no image data URL.
- The public-registration browser XSS regression flow passed against its own temporary SQLite database.
- Python compilation, JavaScript syntax checks, and `git diff --check` passed.
- Local and demo verification created, changed, or deleted no production or demo records. During the later production deployment, the existing live database was snapshotted before switching; post-switch comparison found one existing `sessions.last_seen_at` update and no table-schema change. No database restore was run.

## Release

- Code commit `f8413ad26c42cbff8f11467500fe878bb8ef6e50` was pushed to `main` and is active at `/srv/center-edu/releases/f8413ad26c42cbff8f11467500fe878bb8ef6e50`.
- Immediately before switching, `/var/lib/center-edu/backups/center-edu.sqlite3.before-f8413ad-redeploy-20261208T132216Z.bak` passed SQLite integrity checks and has mode `0600`; it contains the existing production data and `AUDIT-1208` acceptance records.
- After restart, `center-edu.service` was active; loopback and public `/api/health` returned healthy. The public home page and registration page returned HTTP 200. Deployed entrypoint, registration, sanitizer, and training-module hashes match the release.
- Live database integrity passed; all 80 table schemas match the pre-switch snapshot and 137 rows remain. One existing session's `last_seen_at` changed after the snapshot while the session count stayed 2. The change and all existing records were retained; no database restore was run.

## Release status

- The text selection/insertion fix and previous rich-text controls are deployed in `f8413ad`. Inline-image commit `a6f936a` has passed local verification and was pushed to `main` on 2026-12-09; production deployment and live hash verification for this slice remain pending.
- Full editor parity and full-app parity are still not established. Other app routes, role/action combinations, and cross-module flows remain outside this release slice.
