# Public registration form feedback QA — 2026-12-23

## Change

The public registration page has its own HTML shell and submit handler, outside the authenticated app's shared API feedback wrapper. While a registration is sending, the button now disables, exposes `aria-busy`, and shows a small spinner with “Đang gửi…”. A rejected request clears the busy state and leaves the error message and retry button visible. A successful request shows the existing success message. The spinner is disabled for `prefers-reduced-motion`.

All five required field labels, including address, keep the red required marker on the label line at mobile width.

## Verification

`tests/browser/registration-form-workflow.mjs` ran against a local server backed by a temporary SQLite database. It creates only synthetic QA data in that database and the database is removed when the run exits. The test created a branch, course and public registration form, then checked the full public page and CRM result.

- Forced the first public POST to return 503; verified the busy spinner, disabled submit button, cleared `aria-busy` after failure, visible error and enabled retry.
- Retried through the local server; verified success, exactly one accepted registration, the admin count after reload, and one resulting CRM lead.
- Verified the five required markers align with their labels at 390×844, the form has no horizontal overflow, the default spinner duration is `0.65s`, reduced motion computes to `0s`, and the page emitted no JavaScript errors.
- Inspected the mobile screenshots for pending, failed/retry-ready and successful states, plus the admin submission count after reload.

Command: run `node tests/browser/registration-form-workflow.mjs` under the harness in `tests/browser/registration-form-workflow.mjs` with `CENTER_EDU_TEST_BASE`, `CENTER_EDU_TEST_PASSWORD` and `CENTER_EDU_VISUAL_CAPTURE_DIR` set to a disposable local app/database — **PASS**.

Screenshots:

- [01-submit-pending-mobile.png](screenshots/01-submit-pending-mobile.png)
- [02-error-retry-ready-mobile.png](screenshots/02-error-retry-ready-mobile.png)
- [03-submit-success-mobile.png](screenshots/03-submit-success-mobile.png)
- [04-admin-count-after-reload.png](screenshots/04-admin-count-after-reload.png)

## Limits

This is local evidence for the public registration workflow. It is not a submission to the customer demo or the EasyUp production instance, and it does not establish visual or workflow parity with the reference demo. It covers this custom submit flow, not every screen, role, CRUD action, popup or motion behavior. The overall acceptance goal remains active.
