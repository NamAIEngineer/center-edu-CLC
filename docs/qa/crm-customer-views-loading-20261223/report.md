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

This is local browser evidence in the Center EDU shell, not proof of EasyUp production behavior or exact demo visual parity. No demo or production records were written. CRM bulk upload/transfer/delete, other CRM modals, and whole-app loading/motion coverage remain separate checks.

Status: Local PASS; `main` publication, release-agent deployment and independent live check pending.
