# Shared request feedback QA — 2026-12-23

## Finding and change

The shared `window.fetch` wrapper covers the app's six fetch call sites. Each performs same-origin `/api/...` requests, so list loads and API-backed creates, edits, and deletes receive shared pending/success/error feedback. A focused browser run found two visual defects in those shared states:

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

This is **LOCAL_PASS only**. Before this change, live `/app.css` matched the pre-change source; the new CSS has not been published or deployed. No VPS action or production data write occurred. After publication, the release agent must deploy the exact tested commit and report the live CSS hash; then repeat the panel-position and success/error icon checks on the public EasyUp app.

This test proves the shared request banner on the API transport path. It does not prove that every custom form disables duplicate submission or that every route-specific action message is equivalent to the demo. The route/action ledger, role parity, full responsive audit and overall goal remain open.
