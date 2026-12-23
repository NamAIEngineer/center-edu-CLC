# Multi-permission workflow verification — 2026-12-24

## Result

**Status: LOCAL_PASS.** The multi-checkbox staff UI and the server-side permission-group union work in an isolated local database. Editing group membership takes effect in the already authenticated session. This test-only slice does not change runtime behavior or production data.

## Evidence

- `python3 -m unittest tests.test_staff_permission_groups -v` — **11/11 PASS**. The new integration case creates a synthetic staff account with CRM, Training, and Finance groups, signs in as that staff user, and verifies the corresponding screen policies and three write APIs. The ungranted staff-management API returns `403`.
- The same test changes the account to Finance only. The existing session reads the updated group list immediately; CRM/class writes and their screen routes return `403`, while Finance remains available. A profile-only edit without `roles` preserves Finance. Removing the final group denies Finance in that same session.
- `env CENTER_EDU_VISUAL_CAPTURE_DIR=/private/tmp/easyup-permission-multi-group-20261224-r2 node tests/browser/customer-feedback-login-permissions.mjs` — **PASS** on a disposable SQLite server. The browser selected three permission checkboxes by ordinary independent clicks, created and reloaded the account, edited existing groups, and checked the staff-manager group limit. The test also checked the login heading, reduced-motion preferences, zero browser page errors, and no horizontal overflow at 390 px.
- Screenshot: [three groups selected in the staff form](screenshots/02-admin-create-three-groups-selected.png). It is a local mobile screenshot of synthetic form state; it is not a demo or production screenshot.
- The test server used temporary SQLite and was shut down after the run. No workspace, demo, or production business database was written.

## Limits

- The demo teacher and parent accounts remain unverified: both supplied logins were previously rejected at `/login`; no retry was made. The shared Drive video preview is visible, but Google Drive refused the requested download because of its current access limit.
- Production role enforcement was not exercised with an authenticated synthetic staff account in this slice. Existing release evidence verifies the public login presentation and asset delivery only.
- This verifies selected role combinations, not every route or every permission group in the whole application. The whole-app acceptance remains open.

## Release

- Only test coverage changed; application runtime files did not change. No VPS deployment is required for this slice.
- Exact main publication SHA will be recorded after publication.

Status: LOCAL_PASS
