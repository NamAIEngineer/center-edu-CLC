# Survey creation and response workflow QA

**Date:** 2026-12-09

**Scope:** Local rebuild survey creation, question editing, required-answer validation, response save, and reload persistence.

## Fixes

- The question form normalization callback now returns its payload after converting newline-separated choices into an array. Previously it returned `undefined`, so the API received no question kind and rejected saves.
- Question choices render in a multiline text area, matching the field's “one item per line” instruction.
- Required dropdown questions start with an empty prompt and use browser required-field validation. They no longer silently default to the first answer.

## Verification

- `node --check static/app.js`
- `node --check tests/browser/survey-create-deeplink.mjs`
- `python3 -m unittest tests.test_u19_survey` — 4 passed.
- `CENTER_EDU_VISUAL_CAPTURE_DIR=docs/qa/survey-create-audit-20261209/screenshots node tests/browser/survey-create-deeplink.mjs` — passed with no browser exceptions or HTTP errors.
- The browser flow created a survey, created a page, created and edited a required dropdown question, confirmed an empty answer is blocked, saved a valid response, and verified the page, question options, required flag, and response after reload.
- The browser test uses a disposable SQLite database under the OS temporary directory and removes it in `finally`. No workspace, demo, or production database was used.

## Screenshots

![Survey create form](screenshots/survey-create.png)

![Survey builder empty state](screenshots/survey-builder.png)

![Created survey page](screenshots/survey-page-created.png)

![Question form with multiline choices](screenshots/survey-question-form.png)

![Created dropdown question](screenshots/survey-question-created.png)

![Required answer validation](screenshots/survey-required-answer-validation.png)

![Saved response](screenshots/survey-response-saved.png)

![Survey persisted after reload](screenshots/survey-reload-persisted.png)

## Limits

- This run verified the local workflow only. It did not capture a paired live-demo survey screen, so visual parity with the demo remains unverified.
- Survey invitations, delivery channels, analytics, other roles, and the broader application acceptance suite were not covered by this slice.
- Production deployment is not established by these local tests.
