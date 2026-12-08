# Responsive CSS regression audit — 2026-12-09

## Scope

Checked control bounds, table scrolling, tabs, textarea sizing and document overflow on six representative screens at 390 × 844, 1280 × 900, 1440 × 900 and 1920 × 900.

## Fix

The mobile capture of `/report/finance/student_finance` showed long date/status placeholders clipped in a two-column grid. At widths up to 480 px, this screen now gives each filter a full-width row. Other screens retain their existing responsive layout.

## Proof

- `tests/evidence/test_shared_css_regressions.mjs` — **556 checks, 0 failures**.
- The full JavaScript suite — **38 passed, 2 skipped, 0 failed**.
- The test ran against a loopback app backed by a temporary SQLite database. The app and database were removed after the run; workspace, demo and production data were not used.
- The checked CSS SHA-256 is recorded in [`ui-css-regressions.json`](after/ui-css-regressions.json).

## Screenshots

- [Student finance filters at 390 px](after/screenshots/wide-table-scroll-390x844.png)
- [Student filters at 390 px](after/screenshots/center-student-390x844.png)
- The remaining route and viewport captures are in [`after/screenshots/`](after/screenshots/).

This audit verifies local layout geometry and does not establish full visual parity with the live demo.
