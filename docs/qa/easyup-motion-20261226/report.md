# EasyUp motion and header-menu QA — 2026-12-26

## Result

The local motion slice passed its focused Playwright check on a fresh temporary SQLite database. The whole-app acceptance goal remains active.

## Changes

- Added short entry motion for SPA route changes, modal backdrops and dialogs, the training flyout, notification popovers, and the account menu.
- Added short color, border, shadow, and transform feedback for buttons, links, tabs, and form controls. Data refreshes do not trigger the route entrance.
- Route animation cleanup is owned by the active screen; a repeated navigation replaces its timer and cleanup handler. Reduced-motion and print styles disable these effects.
- Fixed the account dropdown identity block so the account name and role render on separate lines.

## Proof

- `node tests/browser/easyup-motion-policy.mjs` — PASS. It checked route entry and cleanup, no repeated animation on a same-route render, create-dialog entry, training flyout, notification dropdown, account dropdown, and `prefers-reduced-motion` behavior. The account name and role layout assertion passed. No business writes or browser page errors were recorded.
- `tests/browser/all-route-responsive-smoke.mjs` — PASS on a fresh temporary SQLite database: 137 routes × 2 viewports, 274 observations, no overflow, route failures, page errors, console errors, or same-origin HTTP 4xx/5xx. Results are in [`all-route-responsive-results.json`](all-route-responsive-results.json).
- `node --check static/app.js`, `node --check tests/browser/easyup-motion-policy.mjs`, and `git diff --check` — PASS.
- [`screenshots/`](screenshots/) contains stable-state captures of the route, create dialog, training flyout, notification panel, account dropdown, and reduced-motion mobile dialog. Motion itself is checked from browser-computed animation names and durations in the Playwright test.
- `python3 test_all.py` — **484/484 PASS**: 110 root tests, 346 in `tests/`, and 28 in `modules/tests/`.

## Limits

This is local QA only. It does not verify teacher/parent access on the demo, business-flow or role parity across all menus, print branding, or production deployment. Those remain open in the whole-app goal.
