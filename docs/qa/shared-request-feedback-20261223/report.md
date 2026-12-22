# Shared request feedback QA — 2026-12-23

## Finding and change

The shared `window.fetch` wrapper covers five fetch call sites in the authenticated app shell. Each performs same-origin `/api/...` requests, so list loads and API-backed creates, edits, and deletes receive shared pending/success/error feedback. The public registration form has a separate HTML shell and submit handler; its custom submit state is outside this wrapper. A focused browser run found two visual defects in the shared states:

- A successful request stopped spinning but showed only a filled green circle; a failed request continued to look like it was loading.
- At a fresh 390×844 viewport, the mobile top bar ended at y=98.5 px while the feedback panel started at y=72 px. The panel overlapped the header icons and could intercept clicks.

The shared CSS now uses a static check mark on success and a static warning mark on error. On screens up to 640 px, the panel starts at 112 px, including its 8 px entrance offset, and does not intercept pointer events. The default loading spinner remains 0.7 seconds; reduced motion disables it.

## Verification

`tests/browser/shared-request-feedback.mjs` starts a local server against a temporary SQLite database, signs in only to the disposable local admin, and intercepts a mock endpoint. It performs no business-record writes. The test covered:

- Successful POST, DELETE and GET labels and completion states.
- Failed POST error state, static warning icon and no lingering spinner.
- Desktop 1440×900 and fresh mobile 390×844 layout.
- Mobile loader position below the measured header (`feedbackTop=112`, `mobileHeaderBottom=98.5`) and panel bounds inside the viewport.
- Reduced motion at `0s`, default spinner at `0.7s`, and zero page errors.

Command: `CENTER_EDU_VISUAL_CAPTURE_DIR=/tmp/easyup-request-feedback-final-20261223 node tests/browser/shared-request-feedback.mjs` — **PASS**.

The full existing Python suite also passed on a separately disposable database: `python3 test_all.py` — **454/454 PASS** (110 root tests, 316 `tests/`, 28 `modules/tests/`). JavaScript syntax and `git diff --check` passed.

Screenshots, captured from the authenticated disposable local dashboard:

- [01-create-pending-desktop.png](screenshots/01-create-pending-desktop.png)
- [02-create-complete-desktop.png](screenshots/02-create-complete-desktop.png)
- [03-list-pending-mobile.png](screenshots/03-list-pending-mobile.png)
- [04-mutation-error-mobile.png](screenshots/04-mutation-error-mobile.png)

## Release and limits

At initial report time this was **LOCAL_PASS only** and no VPS action or production data write had occurred. The exact tested commit `f18443d1d0fcae374fd464b4f78e211288767bca` was subsequently pushed to `main` and deployed by the release agent. The agent reported an intact mode-0600 backup, active service and passing internal/public health checks. An independent GET confirmed live `/api/health` is 200 and live `/app.css` SHA-256 `0b25c5501ae494174fcd45c815094c497d781483a734c810e275a94440b13984` matches that commit. No business-record writes or database restore were reported. This verifies asset release and health, while the full public route/action and role audit remains open.

This test proves the shared request banner on the API transport path. It does not prove that every custom form disables duplicate submission or that every route-specific action message is equivalent to the demo. A separate public-registration workflow test is recorded in `docs/qa/public-registration-feedback-20261223/report.md`. The route/action ledger, role parity, full responsive audit and overall goal remain open.
