# All-route empty-state and first-action check

Date: 2026-12-07  
Scope: all routes exposed through `static/nav-config.js`  
Environment: fresh local production-bootstrap account and SQLite database in a temporary directory; the test wrapper removed the directory when it exited.

## Result

`tests/browser/empty-state-coverage.mjs` passed **137/137 routes**, found **105 empty screens with a working first-action path**, and recorded **0 browser page errors**. The check opens each route and, when an empty marker is present, opens the advertised creator or source guide. It does not submit business records. It also injects the legacy test-data banner and confirms the banner is removed, then asserts that the old wording is absent on every route.

The first run found a route ownership error: `/training/daily-evaluation-v2` rendered the attendance page and exposed an empty status without a valid start action. The route now uses the existing daily-evaluation filter renderer. Its browser title and breadcrumb were corrected to `Đánh giá hàng ngày`, matching the live demo. The regression assertion checks the heading, breadcrumb and absence of the attendance log.

## Read-only demo comparison

- Demo `/training/daily-evaluation-v2` shows `Đánh giá hàng ngày` with status, class and session filters; it has no table or create control in the observed empty view. Local now shows the same filter-only structure.
- Demo `/training/test` shows `Kiểm tra` with status, class, test and search filters; it has no table or create control in the observed view. Local keeps the matching filter-only renderer instead of inventing a write workflow without a verified contract.
- Demo `/training/attendance/departure` exposes the departure-marking workflow after arrival, with a class and session selector and a save action. Local now includes that route; its isolated browser flow is documented in `../attendance-departure-20261207/report.md`.
- The browser session only opened and read these screens. No demo record was created or changed.

## Screenshot evidence

- `screenshots/daily-evaluation-filter-screen.png` — local page after the corrected route renders.
- `screenshots/transition-center-student-index.png`, `transition-center-teacher.png`, and `transition-center-staff.png` — real create actions remain visible after leaving statistic, support, and timetable screens that apply route-specific styling.

## Rerun after the CRM promotion correction — 2026-12-07

The route scan was repeated on the candidate after the promotion form's edit-only field was corrected. On a fresh production-bootstrap SQLite database at loopback, it again passed **137/137 routes**, found **105 empty screens with a working first-action path**, and recorded **0 browser page errors**. It did not submit business forms. The transition and first guided-empty-state screenshots were refreshed in `screenshots/`. The loopback server was stopped and the disposable database and SQLite sidecars were removed and verified absent.

## Limits

The 137-route pass verifies navigation, initial empty states, the first available action, legacy-banner cleanup, and three route-style transitions. It does **not** prove full create/read/update/delete workflows, populated-data parity, every role's API access or production readiness on all routes. This work remains local to the integration worktree and is not deployed.
