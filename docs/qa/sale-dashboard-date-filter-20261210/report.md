# Sale dashboard date filter — 2026-12-10

## Finding

- The demo Sale dashboard presents one date selector in the appointment panel, alongside the `Hôm nay`, `1 Tuần`, and `1 Tháng` period controls.
- The local dashboard renderer already owned that selector. A shared observed-control normalizer also interpreted the route's `Chọn ngày` metadata as a separate generic filter and appended a duplicate below the dashboard.
- This made the local screen differ from the demo and left two date controls for one filter.

## Change

- `normalizeObservedControls` now leaves `/dashboard/sale` controls with the Sale dashboard renderer, which owns the date input, period buttons, and their listeners.
- The route audit now fails when the Sale dashboard does not render exactly one visible `Chọn ngày` input.

## Verification

- Ran the browser audit against a local app backed by a temporary SQLite database. The temporary directory, database, and sidecars were removed when the run ended.
- Checked the Sale dashboard at 1440px and 390px: HTTP 200, one visible date input at each width, no page/console/HTTP errors, and no horizontal overflow.
- Clicked each period control (`1 Tuần`, `1 Tháng`, `Hôm nay`) at both widths and confirmed the selected state. Changed the date to `10/12/2026`; the selected period remained active and the dashboard recomputed.
- The pre-fix browser audit reported two date inputs at both widths; after the fix it reported zero errors.
- `node --check` passed for `static/app.js` and `tests/browser/undetermined-route-audit.mjs`; `git diff --check` passed.

## Screenshots

- [Desktop, 1440px](screenshots/sale-dashboard-desktop.png)
- [Mobile, 390px](screenshots/sale-dashboard-mobile.png)

The local screenshots use the empty test database, so all counters show zero. No demo or production data was changed. This report covers the Sale dashboard filter issue only; app-wide parity and CRUD/role coverage remain open.
