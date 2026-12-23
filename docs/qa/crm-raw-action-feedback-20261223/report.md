# CRM action feedback — raw customers and W3 routes — 2026-12-23

## Findings and fixes

**FACT:** The raw-customer transfer modal showed only a disabled Save button while transferring. Raw-customer single/bulk deletion and CSV import had no local pending state, and repeated event dispatches were not guarded. The shared CRM modal also had `role="dialog"` without an accessible name. The generic W3 create/edit/delete path did not show local pending feedback or prevent duplicate form submissions while its request was in flight.

**Fix:** CRM action feedback now uses one shared helper for raw-customer forms/list actions, potential-customer transfer and W3 generated-route forms/delete dialogs. Each action sets `aria-busy`, disables only its action surface, shows a contextual spinner, and restores previous control states. Explicit guards prevent duplicate submissions and repeated transfer/delete/import requests. CRM dialogs receive an accessible name from their visible heading. The helper marks when a local spinner owns the request, so the global request panel does not cover fields or duplicate that spinner; unrelated `aria-busy` components keep their existing global feedback behavior. List refreshes still use the global panel after the modal closes.

## Verification

- `CENTER_EDU_VISUAL_CAPTURE_DIR=/private/tmp/easyup-crm-raw-actions-loading-20261223 node tests/browser/crm-customer-views-loading.mjs` — **PASS** on disposable SQLite.
- `CENTER_EDU_VISUAL_CAPTURE_DIR=/private/tmp/easyup-global-feedback-regression-20261223 node tests/browser/shared-request-feedback.mjs` — **PASS**; global POST/DELETE/GET success and POST failure states, 1440 px + 390 px placement, and normal/reduced-motion behavior all remained correct when no local component owns feedback.
- The focused Playwright reran raw create/edit, care-history create, reload persistence, simulated HTTP 500 recovery, pending-button contrast, reduced-motion behavior, 390 px modal layout and zero page errors.
- Delayed requests verified raw transfer, bulk delete, CSV import and single delete pending UI and exact labels; repeated transfer/delete click dispatches produced one write request. Transfer owner and imported row were read back before test-only deletion.
- W3 `/crm/pending_enrollment/index` create/edit/delete were tested end to end on disposable SQLite. Create first received a simulated HTTP 500, restored controls for retry, then succeeded once under delayed response; edit and delete were also delayed and repeated browser events did not produce extra writes. Each mutation was read back; the owned record was absent after delete.
- The test verified the global request panel stays hidden while the local form or delete dialog owns pending feedback. Screenshots 07–09 were visually reviewed at 390 px and show one local indicator without the old overlapping global panel.
- Browser result: `PASS CRM raw and generic W3 CRUD: pending states, duplicate prevention, error recovery, persistence, reduced motion, mobile, zero page errors`.
- `node --check static/app.js`, `node --check static/modules/action_feedback.js`, `node --check static/modules/crm_customer_views.js`, `node --check static/modules/crm_potential_actions.js`, `node --check static/modules/crm_routes.js`, `node --check tests/browser/crm-customer-views-loading.mjs`, and `git diff --check` — **PASS**.

## Screenshots

- [Transfer pending](screenshots/01-transfer-saving.png)
- [Bulk delete pending](screenshots/02-bulk-delete-saving.png)
- [CSV import pending](screenshots/03-import-saving.png)
- [Single delete pending](screenshots/04-single-delete-saving.png)
- [W3 generated-route create pending](screenshots/07-w3-record-creating.png)
- [W3 generated-route edit pending](screenshots/08-w3-record-editing.png)
- [W3 generated-route delete pending](screenshots/09-w3-record-deleting.png)

Screenshots contain synthetic disposable local data. The temporary database and sidecars are removed in the browser test's `finally` block. No workspace, demo or production DB was opened or written.

## Limits and release evidence

The tested commit `981b64712b8a3327289b448c753694b41341201c` is on `main` and was deployed by the sole release agent. The agent reports an integrity-checked backup at `/var/lib/center-edu-backups/pre-981b64712b8a3327289b448c753694b41341201c-20261223.sqlite3`, a present rollback target, active service, passing internal/public health and no database restore or business writes.

**Independent live evidence:** `GET https://easyupenglish.edu.vn/api/health` returned HTTP 200 and `ok: true`. Cache-busted public GETs returned HTTP 200; `/app.js`, `/modules/action_feedback.js`, `/modules/crm_customer_views.js`, `/modules/crm_potential_actions.js`, and `/modules/crm_routes.js` each match the local candidate SHA-256. Native browser access was unavailable, so authenticated live pending-state UI and exact demo parity remain **UNKNOWN**.

Other CRM forms/routes and whole-app CRUD loading/motion coverage remain open. No production CRUD was attempted.

Status: DEPLOYED_ASSET_PASS; authenticated live pending UI and exact demo parity UNKNOWN; whole-app acceptance remains open.
