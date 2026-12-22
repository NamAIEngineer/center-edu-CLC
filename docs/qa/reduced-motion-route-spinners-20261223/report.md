# Reduced-motion coverage for route loading indicators — 2026-12-23

## Finding

The scout suspected `.homework-spinner` and `.evaluation-loading-dot` were missing reduced-motion handling because those selectors have no nearby component-specific override. Direct inspection found the shared rule at `static/app.css:1118-1129` applies to every element and pseudo-element. Under `prefers-reduced-motion: reduce`, it sets animation duration to `0.01ms` and iteration count to `1`; that rule also overrides the earlier `.parent-spinner { animation-duration: 2s }` declaration because it uses `!important`. The reported runtime defect is therefore **not present**.

## Regression coverage

Expanded `tests/browser/customer-feedback-login-permissions.mjs` to measure computed styles for:

- `.parent-spinner`
- `.homework-spinner` and `.homework-spinner.homework-spinner-light`
- `.evaluation-loading-dot`
- `.button-spinner`
- `.training-wizard-actions .is-loading::after`

The browser asserts each indicator stops repeating under reduced motion, transitions and smooth scrolling are disabled, and default animation durations/continuous iteration remain unchanged. The reduced-motion measurement runs after setting the viewport to 390×844. This is a computed-style regression test; it does not claim each route's actual pending save was mounted in this flow.

## Evidence

- `node --check tests/browser/customer-feedback-login-permissions.mjs` — **PASS**.
- `CENTER_EDU_VISUAL_CAPTURE_DIR=/tmp/easyup-reduced-motion-20261223 node tests/browser/customer-feedback-login-permissions.mjs` — **PASS**. Output: `PASS login heading and multi-permission staff create/reload; screenshots: /tmp/easyup-reduced-motion-20261223`.
- The test bootstraps a disposable SQLite database in a temporary directory and removes it in `finally`; no workspace, demo or production DB was used.
- No application CSS/runtime behavior was changed. No deploy is required for this test-only coverage.

## Limits

The test verifies computed styles for representative loading indicators, not every loading, popup, transition or scroll state across every app route. Whole-app route-by-route motion and responsive acceptance remain open.
