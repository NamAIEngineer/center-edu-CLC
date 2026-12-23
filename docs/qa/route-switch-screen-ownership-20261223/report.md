# Route-switch UI ownership regression — 2026-12-23

## Finding and fix

- **FACT:** Repeated whole-route smoke runs reached `/crm/potential/index`, found the visible `#add-potential` button and then timed out because it detached before the click. The page screenshot after failure showed the CRM actions missing and a Training filter strip inserted below the table.
- **FACT:** A `MutationObserver` trace recorded `.potential-filters` removed and `.training-observed-filters` added after navigation. The shared `#screen` node retained `data-training-observed-route` from the prior Training screen, so delayed Training control reconciliation treated the new CRM DOM as its own.
- **FIX:** `renderOnce()` now clears the prior `trainingObservedRoute` marker as soon as it starts rendering a new route. Existing route-owned callback guards then reject delayed work from the previous screen. No API or database behavior changed.

## Verification

- Before the fix, the whole route smoke reproduced the detaching action three times; the CRM-only route check passed in isolation. This distinguished a route-transition defect from a dead CRM button.
- `node --check static/app.js` — PASS.
- `node --check tests/browser/route-switch-screen-ownership.mjs` — PASS.
- `git diff --check` — PASS.
- `CENTER_EDU_VISUAL_CAPTURE_DIR=/private/tmp/easyup-route-owner-final-20261223 node tests/browser/route-switch-screen-ownership.mjs` — **PASS** at 1440 px and 390 px. The browser leaves `/training/pending_enrollment/index`, waits beyond the delayed callbacks, opens the CRM prospect create form, verifies both list and form fit the viewport, and reports zero post-login business writes and zero page errors. The disposable SQLite DB and sidecars are removed by test cleanup.
- Current route smoke after the fix: **137/137 routes**, 71 empty states with a working first action, 0 page errors.
- Responsive audit: **24 routes × 2 viewports = 48** observations, all HTTP 200, 0 browser/API errors and 0 horizontal overflow.

## Screenshots

- [Before fix: the CRM actions disappeared after route switching](screenshots/before-fix-actions-detached.png)
- [After fix: the CRM action row remains at 390 px](screenshots/crm-potential-after-training-390.png)
- [After fix: create form opens at 390 px](screenshots/crm-create-form-after-training-390.png)
- [After fix: CRM route at 1440 px](screenshots/crm-potential-after-training-1440.png)

The screenshots use only local synthetic state. No demo or production form was submitted.

## Live EasyUp verification after release — 2026-12-23

- **FACT:** Release `0161e22e57f28ac64c93c69e638478ad43d466fa` is reported active by the release owner. Independent public `GET /api/health` returned HTTP 200 with `ok:true`; cache-busted `/app.js` returned HTTP 200 and SHA-256 `7b306b0ecb507a598d88512bec69cc08922546fe1165d39098964908f63e8b79`, matching the local candidate.
- **FACT:** In the authenticated EasyUp QA browser profile, navigated `/training/pending_enrollment/index` → `/crm/potential/index`, waited 2.2 seconds beyond the delayed callback, then checked only route/action/filter counts. `#add-potential` remained visible, CRM filter count was 1, stale Training filter count was 0, and `document.documentElement.scrollWidth` equaled the 1346 px viewport width.
- **FACT:** Clicked the visible CRM create action, opened the blank `Tạo khách hàng tiềm năng` form, captured [the live create form](screenshots/live-crm-prospect-create-modal-20261223.png), then canceled. The form was not submitted; no prospect was created or edited. The screenshot contains only the owned synthetic QA row behind the modal.
- **LIMIT:** Live interaction was checked at the current 1346 px viewport. The 390 px live rendering and exact demo parity for all CRM fields/actions remain open; local 390 px proof is above. This closes the reproduced Training → CRM action-disappearance failure on the deployed EasyUp build, not whole-app acceptance.

## Limits

This closes the reproduced Training-to-CRM route-switch failure and covers one responsive route pair. It does not prove all route transitions, all CRUD screens, exact demo parity, teacher/parent authenticated demo behavior or whole-app acceptance.

Status: VERIFIED_FOR_THIS_SLICE
