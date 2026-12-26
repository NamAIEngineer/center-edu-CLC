# Report đăng ký học viên: responsive title/actions and touch scrolling

- Date: 2026-12-26
- Checkout: `/private/tmp/center-edu-class-list-detail-20261222`
- Starting source: `6a5931a6addd33140aef41e1f8cef783f382256b`

## Finding

At 390 px, the report title and its `Chọn trạng thái` / `Excel` actions were laid out in the same flex row. The narrow action area wrapped the short status label into multiple lines. The wide table already had a named keyboard-focusable horizontal scroll region and a visible swipe hint; the browser test covered horizontal wheel input but not touch input.

## Change

- At viewport widths up to 600 px, report pages with a report table now stack the title above the action row. Actions wrap as a group and short controls keep their labels on one line.
- Extended the existing report journey to check desktop layout, 390 px title/action separation, single-line actions, zero document overflow, horizontal wheel scrolling, and a touch swipe over the actual table region.
- Moved the mobile screenshot capture before touch/wheel gestures so the evidence shows the initial first columns rather than a gesture's in-progress scroll position.

## Verification

- `node --check tests/browser/report-register-learning-retry.mjs` — PASS.
- `node --check static/modules/report_training.js` — PASS.
- `CENTER_EDU_VISUAL_CAPTURE_DIR=/tmp/center-edu-report-register-mobile-layout-20261226 node tests/browser/report-register-learning-retry.mjs` — PASS. The flow injected a report fetch failure, checked Vietnamese retry guidance, recovered the report, exercised branch/class/date filters, confirmed the desktop row and mobile stacked header, then verified both wheel and touch gestures scroll the table internally. Its local temporary database is cleaned by the test.
- `git diff --check -- static/app.css tests/browser/report-register-learning-retry.mjs` — PASS.

## Screenshots

- [Loaded report at 390 px](screenshots/report-register-learning-table-mobile-390.png)
- [Loaded report at 1440 px](screenshots/report-register-learning-loaded-desktop-1440.png)
- [Fetch error recovery at 390 px](screenshots/report-register-learning-network-error-mobile-390.png)

Screenshots show the test's synthetic report fixture, not live customer records.

## Scope limit

This is local browser evidence for one report route and the shared report-table header CSS. It does not establish demo parity, production deployment, or the remaining whole-app role/action audit. No production or demo business data was written.

## Current-main recheck — 2026-12-26

- Checkout: `cb0887375c17c9ad48e56163756f3065e3dc1f87` (`origin/main` at test time).
- `CENTER_EDU_VISUAL_CAPTURE_DIR=/tmp/center-edu-report-register-mobile-check-20261226 node tests/browser/report-register-learning-retry.mjs` — **PASS**. It reproduced the API error and retry, restored the report, and confirmed the table's horizontal wheel and touch gestures both scroll within the table container.
- Visually reviewed the new [390 px mobile capture](screenshots/current-recheck-20261226/mobile-390.png) and [1440 px desktop capture](screenshots/current-recheck-20261226/desktop-1440.png). The mobile capture shows the hint above a bounded table; the desktop capture preserves the full column layout.
- This closes the previously open local gesture/discoverability check for this route. It does not prove reference-demo parity or production deployment.
