# Report registration network-error recovery — 2026-12-24

## Finding and change

- The customer screenshot showed the browser's raw `Failed to fetch` text on `/report/training/register_learning`. That text means the client fetch failed; this test does not identify whether production's cause was API availability, network, proxy or another transport issue.
- The existing report renderer already converts a network `TypeError` into Vietnamese guidance with a retry button. The report container still retained its generic `min-height: calc(100vh - 142px)` when only an error paragraph remained, leaving a mostly blank screen. The error state now shrinks to its content and renders as a compact alert; loading and successful report layouts keep their existing height.

## Verification

- `CENTER_EDU_VISUAL_CAPTURE_DIR=docs/qa/whole-app-audit-20261224/screenshots/report-register-learning-20261224 node tests/browser/report-register-learning-retry.mjs` — **PASS**.
- The browser test injects a failed report request, verifies the Vietnamese message and retry control, checks the compact error container, switches to **390×844**, waits until the responsive sidebar has settled closed, and verifies no page-level horizontal overflow. Retry restores the report; class, branch and date filter requests are also checked. Browser page errors: **0**.
- All application writes stayed in the test's temporary SQLite database, which the test removes. No workspace, demo or production data was changed.

## Screenshots

- [`report-register-learning-network-error.png`](../screenshots/report-register-learning-20261224/report-register-learning-network-error.png) — compact desktop alert and retry.
- [`report-register-learning-network-error-mobile-390.png`](../screenshots/report-register-learning-20261224/report-register-learning-network-error-mobile-390.png) — compact alert and visible retry at 390 px with menu closed.
- [`report-register-learning-recovered.png`](../screenshots/report-register-learning-20261224/report-register-learning-recovered.png) — report content after retry.
- [`report-register-learning-class-filter.png`](../screenshots/report-register-learning-20261224/report-register-learning-class-filter.png) — rendered report/filter state.

## Limits

- The network error is simulated locally. A fresh authenticated production replay and server/network logs would be required to identify the exact cause behind the customer's historical screenshot; no claim is made that this establishes production API health.
- The local screenshot uses a disposable `Center EDU` tenant, not the EasyUp production branding.

Status: LOCAL_PASS / PRODUCTION_CAUSE_UNKNOWN
