# Report đăng ký học viên: mobile scroll and retry

## Result

**LOCAL_PASS** for the mobile report-table affordance and the existing request recovery workflow. This does not establish whole-report or demo parity.

## What changed

- `/report/training/register_learning` now shows the shared mobile-only horizontal-scroll hint directly before its table.
- The existing report table scroll container receives a Vietnamese accessible name describing its horizontal content. Its existing region role and keyboard focusability remain in place.
- The browser fixture now returns eight synthetic columns so the table must overflow inside its own container at a 390 px viewport.

## Verification

- `env CENTER_EDU_VISUAL_CAPTURE_DIR=/tmp/easyup-report-register-20261225 node tests/browser/report-register-learning-retry.mjs` — **PASS**.
- The test first aborts a report request, checks Vietnamese retry guidance rather than raw `Failed to fetch`, retries and loads a synthetic report row. It checks branch, class and date filter requests, then verifies the table scroll region, visible mobile hint, keyboard focus, no page-level horizontal overflow, and a horizontal wheel gesture that advances the region's `scrollLeft`.
- Browser page-error list was empty. The test runs against production-bootstrap on a temporary SQLite file and removes that file in `finally`; the returned report is mocked and contains only QA fixture values.
- `node --check static/modules/report_training.js`, `node --check tests/browser/report-register-learning-retry.mjs`, and `git diff --check` — **PASS**.
- Login and multi-permission regression on current local `main`: `tests/browser/customer-feedback-login-permissions.mjs` — **PASS**. `python3 -m unittest tests.test_staff_permission_groups -v` — **14/14 PASS**. Those tests use their own disposable local database. They are supporting regression evidence and do not change this report route.

## Screenshots

- [Loaded report with mobile scroll hint, 390 × 844](screenshots/report-loaded-mobile-390x844.png)
- [Report request error and retry, 390 × 844](screenshots/report-error-retry-mobile-390x844.png)

The loaded screenshot uses synthetic data and the test database's default Center Online brand. It is not EasyUp brand or production evidence. The screenshot shows the table's first columns; users reveal remaining columns by horizontal scrolling.

## Limits and release status

- Physical-device touch gestures and screen-reader announcements were not tested; Playwright verified horizontal wheel scrolling, the accessible name, and keyboard focus.
- The report response is mocked, so this proves client rendering and filter request formation, not report data completeness or production API health.
- A fresh public GET returned `/api/health` successfully, but the public `/app.js` and `/app.css` hashes (`ba75abc5d0580ef3ed6583a07e3fd4eefd5ab204485bcd1c5f497f35850e1d62` and `397886e506215b48265aeea89106e914b0028b8a15aba3f9fe4f92446c64ce43`) differ from current local `main` (`static/app.js` `b2b2821dad991fd253d699b1df2b979342521f378e391e22cdaf3009e1ff508a`; `static/app.css` `001a52814e7ef4ecc30498a66a3be03cebd1770cf27e6ae03c477c2f6285385d`). No production deployment is claimed.
- The source, test, report, checkpoint and screenshot slice was committed as `0cc30f2b570eeac4ed78c6f91e648d7e3b5c1278` and pushed to `origin/main`. It has no deployment receipt or live route verification yet.
