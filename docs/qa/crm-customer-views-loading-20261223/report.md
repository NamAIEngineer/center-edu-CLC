# CRM customer forms loading feedback — 2026-12-23

## Finding and fix

**FACT:** The raw-customer create/edit forms and care-history form did not show an in-form pending state. The raw form disabled only Save; the care-history form did not guard a repeated submit. On the first visual run, a disabled Save button rendered with low-contrast browser-default colors because the modal sits outside `.crm-customer-view`.

**Fix:** The forms now capture their payload before disabling controls, ignore repeat submits while a request is pending, announce busy state on both form and Save button, show the shared spinner and `Đang lưu…` label, and restore the prior control state after errors. The modal-specific pending button retains the EasyUp primary color. The shared spinner stops under `prefers-reduced-motion: reduce`.

## Verification

- `CENTER_EDU_VISUAL_CAPTURE_DIR=/private/tmp/easyup-crm-forms-loading-20261223 node tests/browser/crm-customer-views-loading.mjs` — **PASS** on disposable SQLite.
- The browser test delays raw-customer create, raw-customer edit, and care-history POST requests and verifies the visible spinner, label, `aria-busy`, disabled controls, and one request after a repeated submit.
- Create/edit results and care-history persistence were read after refresh; exactly one follow-up record exists for the repeated-submit scenario.
- A simulated HTTP 500 restored the Save and Cancel controls, removed the spinner and busy attributes, and displayed the error for retry.
- Computed Save colors during the pending state were `rgb(104, 105, 220)` with white text. Emulated reduced motion returned `animationName: none` for the spinner.
- At 390 px, the document had no horizontal overflow and the modal stayed within the viewport. There were zero browser page errors.
- `node --check static/modules/crm_customer_views.js`, `node --check tests/browser/crm-customer-views-loading.mjs`, and `git diff --check` — **PASS**.

## Screenshots

- [Raw customer create pending](screenshots/01-raw-customer-saving.png)
- [Care history pending](screenshots/02-care-history-saving.png)

Both screenshots show only synthetic disposable test data. The test database and sidecars are removed in `finally`.

## Limits

The runtime commit `62da990ea5761c5694c998b2ee8e66d06dd69d9a` is on `main` and was deployed by the sole release agent. The agent reported an integrity-checked online backup at `/var/lib/center-edu-backups/pre-62da990ea5761c5694c998b2ee8e66d06dd69d9a-20261223.sqlite3`, a present rollback target, active service, and passing internal/public health. No business write or DB restore occurred.

**Independent live evidence:** `GET https://easyupenglish.edu.vn/api/health` returned HTTP 200 and `ok: true`. Cache-busted public GETs returned HTTP 200 with `/app.css` SHA-256 `e1a7796871817c144a2f114f1193d0aa6712ca3e7ddffb8c682b482551e96828` and `/modules/crm_customer_views.js` SHA-256 `b5af737b759b751f4839c066dc34e795734f1e0d32abc2dc76901a3aa081f2da`, matching the release candidate. `GET /crm/customer/raw` returned HTTP 200 for the app shell. The native browser host was unavailable during this check, so authenticated live pending-state visuals/actions are **UNKNOWN**; no production CRUD was attempted.

No demo or production records were written. CRM bulk upload/transfer/delete, other CRM modals, exact demo parity, and whole-app loading/motion coverage remain separate checks.

Status: Deployed; independent health and asset hashes PASS; authenticated live pending-state UI UNKNOWN because browser host was unavailable; whole-app acceptance remains open.
