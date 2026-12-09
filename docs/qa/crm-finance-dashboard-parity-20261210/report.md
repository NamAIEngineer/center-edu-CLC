# Dashboard parity follow-up — 2026-12-10

## Scope

This is one audited slice of the whole Center EDU application: `/dashboard/finance` and `/dashboard/crm`. It does not certify every route or workflow.

## Demo behavior observed

Read-only demo checks found the same four cards on both routes: today's contracts and invoices, inventory, monthly finance chart, and active offers. The chart has three monthly categories (`10-2026`, `11-2026`, `12-2026`) and four selectable series:

| Series | Demo type | Demo color | Captured values |
| --- | --- | --- | --- |
| Doanh thu tạm tính | Column | `#00c5dc` | 31,700,000; 47,960,000; 21,200,000 VND |
| Thực thu | Column | `#36a3f7` | 7,000,000; 38,060,000; 7,000,000 VND |
| Nợ | Column | `#34bfa3` | 0; 9,900,000; 19,200,000 VND |
| Chỉ tiêu | Spline | `#f4516c` | 0 VND in all three months |

The demo also lists active offers and displays the active and soon-expiring counts. The reference capture is read-only; demo and production data were not changed.

## Fixes

- The local page was reading an old response shape (12-month Thu/Chi/Ròng) while its new API projection returned today's totals and 3-month data. That mismatch made the cards show incorrect zeroes and the chart empty or semantically wrong.
- The renderer now uses today's non-cancelled contract count and total, today's invoice count, and three calendar months of estimated revenue, confirmed cash received, and debt. Cancelled, refunded, and transferred contracts are excluded from the contract values.
- The 3-month chart now has the same four labels, chart types, series colors, selectable legend, and `MM-YYYY` categories observed in the demo. Zero monthly values are not drawn as bars. The target series is an SVG spline and follows its legend toggle.
- Active offers still come from persisted local CRM discount records, filtered by status and validity dates.
- API/network failures now show a Vietnamese connection message with a retry button instead of surfacing the browser's raw `Failed to fetch` text.
- On narrow screens, chart labels use a larger SVG font and the test checks for clipping. The four cards retain the observed desktop proportions and stack on mobile.
- The finance API remains read-only and requires finance-route permission. A CRM-only staff user gets an access message and the UI sends no request for finance totals.

## Data rule and current limitation

Monthly chart values use contract `created_date`, contract `total_amount` and `debt_amount`, and confirmed invoice `invoice_date` plus `payment_amount`. The target chart accepts month-specific target records when present. The current target-management form stores annual targets, and there is no declared monthly allocation rule; annual targets are not guessed or divided across months. With only annual target data, the monthly target series stays at zero. This matches the captured demo period, whose target series was zero in all three months.

The dashboard does not yet filter these totals by the visible branch selector. Branch-specific dashboard scope remains open.

## Verification

- Finance projection unit checks: 5 passed. They cover the 3-month window, today's card totals, excluded cancelled contracts, confirmed versus pending invoices, month-specific target rows, ignored annual targets, active/pause/expired offers, and role restrictions.
- Frontend registry check: 16 finance modules and 19 routes registered.
- HTTP role guard checks passed, including `403` for a staff user without finance permission and for teachers; admin and finance-group staff can read the projection.
- Browser checks ran against a fresh disposable SQLite database. `/dashboard/crm` and `/dashboard/finance` each rendered at 1440px and 390px. All four visits returned HTTP 200, with no page, console, API, horizontal-overflow, or chart-label-clipping errors.
- Browser CRUD created one temporary contract, one confirmed invoice, and one active offer through local APIs. The dashboard showed today's values, the active offer, three month labels and the four series. Debt columns and the target spline both toggled from the legend.
- A CRM-only staff UI check confirmed that the finance-access message appears without a request to `/api/dashboard/finance`.
- Network failure UI check now passes end to end: the page displays a localized connection alert without exposing `Failed to fetch`, and the retry button makes a fresh request and recovers to the dashboard. The captured alert is in [network error and retry screenshot](screenshots/dashboard-api-network-error.png).
- The full Python suite passed: **438 tests** (110 root, 300 under `tests`, and 28 under `modules/tests`). The browser network-error/RBAC test passed again after isolating its failure state from the app's route renderer.
- Screenshots and route measurements below come from that isolated local QA run. Its temporary database and sidecars were removed. No workspace, demo, or production business database was used.

## Screenshots and measurements

- Local CRM dashboard: [desktop 1440px](screenshots/dashboard__crm-1440-screen.png), [mobile 390px](screenshots/dashboard__crm-390-screen.png)
- Local finance dashboard: [desktop 1440px](screenshots/dashboard__finance-1440-screen.png), [mobile 390px](screenshots/dashboard__finance-390-screen.png)
- Local dashboard after temporary CRUD: [populated dashboard](screenshots/dashboard-with-active-promotion.png)
- Browser measurements: [route-audit.json](route-audit.json)

## Release status

## Deployment

- Dashboard code commit `e58fa24d4ac81801b2492fe16ba3d1a2f00a4959` is on `main` and deployed at `/srv/center-edu/releases/e58fa24d4ac81801b2492fe16ba3d1a2f00a4959`; `/srv/center-edu/current` resolves to it and `center-edu.service` is active.
- Before the release switch, `/var/lib/center-edu/backups/pre-e58fa24.sqlite3` was made with SQLite's online backup API, mode `0600`. Both the active database and backup pass `PRAGMA quick_check`; the core student, class, contract, invoice and CRM record counts match.
- Local and public HTTPS `/api/health` returned HTTP 200. Public `/app.js`, `/app.css` and `/modules/finance_dashboard.js` each return HTTP 200 and their SHA-256 values match the deployed release.
- No production CRUD, DNS change, or workspace/demo database write was performed. The pre-existing production database remains in place.
- The overall app audit remains active; this release certifies dashboard parity only.
