# Survey creation and response workflow QA

**Date:** 2026-12-09

**Scope:** Local rebuild survey creation, question editing, required-answer validation, response save, and reload persistence.

## Fixes

- The question form normalization callback now returns its payload after converting newline-separated choices into an array. Previously it returned `undefined`, so the API received no question kind and rejected saves.
- Question choices render in a multiline text area, matching the field's “one item per line” instruction.
- Required dropdown questions start with an empty prompt and use browser required-field validation. They no longer silently default to the first answer.
- New surveys now receive a persisted `Trang 1` in the same database transaction as the survey record, so the first question can be added immediately. If an older survey has no pages, the builder disables page-dependent actions and explains that a page must be created first.

## Verification

- `node --check static/app.js`
- `node --check tests/browser/survey-create-deeplink.mjs`
- `python3 -m unittest tests.test_u19_survey` — 4 passed.
- `CENTER_EDU_VISUAL_CAPTURE_DIR=docs/qa/survey-create-audit-20261209/screenshots node tests/browser/survey-create-deeplink.mjs` — passed with no browser exceptions or HTTP errors.
- The browser flow created a survey, verified the API returned its default first page, added a question before any extra page existed, created and edited another page and a required dropdown question, confirmed an empty answer is blocked, saved a valid response, and verified both pages, question options, required flag, and response after reload.
- The browser test uses a disposable SQLite database under the OS temporary directory and removes it in `finally`. No workspace, demo, or production database was used.

## Screenshots

![Survey create form](screenshots/survey-create.png)

![Survey builder after creation with the default first page ready for questions](screenshots/survey-builder.png)

![Created survey page](screenshots/survey-page-created.png)

![Question form with multiline choices](screenshots/survey-question-form.png)

![Created dropdown question](screenshots/survey-question-created.png)

![Required answer validation](screenshots/survey-required-answer-validation.png)

![Saved response](screenshots/survey-response-saved.png)

![Survey persisted after reload](screenshots/survey-reload-persisted.png)

![Live demo survey builder empty state](screenshots/demo-survey-builder-empty.png)

![Live demo survey question editor](screenshots/demo-survey-question-added.png)

![Live demo survey settings](screenshots/demo-survey-settings.png)

## Limits

- The live demo was compared at `/survey` and `/survey/create_survey`. Its create action opens a full-canvas editor with a default first page and question toolbox; local opens a separate create form and then a centered modal builder. The demo settings visibly include title/description, title visibility, edit/read-only mode, logo and navigation options; local settings expose name, due date, status and description. The demo list also has per-row statistics, results, send, export, trial, edit, clone and delete actions; local has fewer row actions. Survey UI parity remains partial; this fix addresses local save/validation defects and does not close that gap.
- Clicking a question type in the demo auto-saved a new unnamed survey. I identified it by its fresh 09/12/2026 timestamp and zero sent/responded counts, deleted that exact QA record through the UI, then verified the demo list returned to its original two records. No other demo record was changed.
- Survey invitations, delivery channels, analytics, other roles, and the broader application acceptance suite were not covered by this slice.
- Production deployment is not established by these tests.

## 2026-12-10 workflow and canvas follow-up

The create screen previously saved a survey and returned to the list, so the user had to locate the new row and press **Mở** before adding questions. The create handler now uses the created survey ID returned by the API and opens its existing designer immediately. The designer now fills the application content area, keeps the application navigation visible, and offers the supported question types in a left-side toolbox like the demo. Choosing a type opens the existing question form with that type preselected. No database fields or API contracts were added.

The shared status toast now has `pointer-events: none`. It remains visible to users and assistive technology without intercepting the next click; this was exposed when the toast overlapped the new editor's **Hoàn tất** action.

Verification on a disposable SQLite database:

- `node tests/browser/survey-create-deeplink.mjs` — passed create-to-editor transition, default page, toolbox kind selection, page and question create/edit, required-answer validation, response submission, reload persistence, mobile canvas bounds, and a non-blocking status toast. No browser or HTTP errors.
- `python3 -m unittest tests.test_u19_survey -v` — **4 passed**.
- `node --check static/app.js`, `node --check static/modules/survey.js`, `node --check tests/browser/survey-create-deeplink.mjs`, and `git diff --check` — passed.
- Visual captures: [full-canvas editor](screenshots/survey-builder.png) and [mobile editor](screenshots/survey-builder-mobile.png). The full-canvas layout now follows the demo's main structure; it does not claim the demo's unsupported settings or send/clone/delete actions.

The live demo database was not changed. The production application database was read only; its table set and row-count digest matched before and after deployment.

## Production release — 2026-12-10

- Commit `5646fc769e4dab0f7e48db44601f7566fff672f8` is on `main` and deployed at `/srv/center-edu/releases/5646fc769e4dab0f7e48db44601f7566fff672f8`; `/srv/center-edu/current` resolves to it and `center-edu.service` is active.
- A SQLite online backup was written to `/var/lib/center-edu/backups/pre-5646fc7.sqlite3` with mode `0600`. The active database and backup passed `PRAGMA quick_check`; all 82 table names and row counts match the pre-deploy snapshot. The active row-count digest remained `6ffa07f575da817545d395efd086140a99cf7011f165b28c290ba517053eb34b`.
- Local and public HTTPS `/api/health` returned HTTP 200. Public `app.js`, `app.css`, and `modules/survey.js` all returned HTTP 200 and matched the deployed release hashes.
- No production or demo CRUD, DNS edits, or database schema changes were made. Previous code release `e58fa24d4ac81801b2492fe16ba3d1a2f00a4959` remains available for rollback.

This release improves survey workflow and layout only. Demo-only settings and unsupported send, trial, clone, and delete actions remain outside the local API contract; whole-app parity is still open.
