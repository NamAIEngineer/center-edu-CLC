# QA charter: class hours default

- **Contract:** The create-class form displays the selected course's configured total hours when opened and when the course changes, until the user edits the class hours field. A user-entered value remains intact after a course change.
- **Risk:** A blank or stale hour count can be saved with class details, leaving the class inconsistent with its course setup and blocking a clear enrollment workflow.
- **Entrypoint:** `/training/class/create`, reached from `/training/class`.
- **Surface and methods:** Local browser flow using the existing Playwright integration script. Capture screenshots at the form and test final state; check the existing save / schedule / student happy path.
- **Isolation:** The script starts the app against a new SQLite database under the OS temporary directory, creates synthetic course/room/student fixtures, then deletes that database and shuts down its owned server. No workspace or demo database is used.
- **Exit condition:** Existing browser workflow passes; the new hours regression fails on the unmodified behavior, reproduces identically, then passes after the fix alongside the existing create flow. Screenshots are reviewed and retained under `screenshots/`.
- **Source:** `static/modules/training_routes.js` course-to-class synchronization; course source data returned by `/api/courses`.
- **Commands:** `node tests/browser/customer-feedback-class-flow.mjs`, with `CENTER_EDU_VISUAL_CAPTURE_DIR` set to this report's `screenshots` directory.
- **Inputs:** Course A: 3 sessions / 6 hours; Course B: 5 sessions / 10 hours. Form hours are tested at initial selection, unedited course switch, and after a manual override.
- **Limits:** This charter covers the class-create hours default only. It does not establish whole-app parity or production save behavior; production is read-only in this pass.
