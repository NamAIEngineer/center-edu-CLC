# Account menu reset after logout — 2026-12-23

## Finding

The account dropdown stayed open after a user logged out and another user logged in in the same tab. On production, the visible `#logout` menu item overlapped the staff table's row actions, so the browser intercepted a click on Edit.

Root cause was `resetSessionState()` clearing session data and other popovers without closing the open `<details class="avatar-menu">` element.

## Fix

`resetSessionState()` now sets every open avatar menu's `open` property to `false`. This keeps the fix at the shared session boundary used by logout and the next login.

## Proof

- **Before fix:** `customer-feedback-login-permissions.mjs` failed on a fresh disposable SQLite run because the avatar menu was still open after the next login (`actual true`, expected false).
- **After fix:** the complete customer-feedback browser flow passed, including staff group create/edit/reload, menu open → logout → another user login, a closed menu state, manager-scoped options, mobile overflow and no browser page errors.
- `node --check static/app.js`, `node --check tests/browser/customer-feedback-login-permissions.mjs` and `git diff --check` passed.
- Screenshots: [menu open before logout](screenshots/06-account-menu-open-before-logout.png) and [menu closed after the next login](screenshots/07-account-menu-closed-after-login.png).
- The test server and database were temporary; the test removes them in `finally`.

## Production proof after release

- Commit `32c8f1a6c122a5482445026626f642140a511676` was pushed to `main` and deployed. The release agent reported a successful online SQLite integrity-checked backup, an active service and passing internal/public health checks. No migration, restore or production data write was performed.
- Independent public checks returned `/api/health` `ok: true` and `/app.js` SHA-256 `9647f5267a4fe308c53099b8d97c54cf1362a89c744509e405498102017a1849`, matching the exact candidate.
- An isolated production browser session logged in, opened the account menu, logged out, logged in again, and confirmed the menu was closed. It then opened and canceled a staff Edit dialog without changing data; there were zero browser page errors.
- Production screenshots are clipped to the top-right app header/menu: [open before logout](live/production-menu-open-before-logout.png) and [closed after login](live/production-menu-closed-after-login.png).

## Release state

The runtime change is on `main` and deployed to production as `32c8f1a6c122a5482445026626f642140a511676`; independent public asset and authenticated-browser checks passed. No database schema or production record changed for this UI fix.
