# Center settings CRUD loading and mobile QA — 2026-12-25

## Scope

This slice covers the classroom and holiday settings create/update/delete flows. It adds a pending state and duplicate-submit guard to the shared CRUD modal, the classroom edit modal, and generated W6 forms. On the holiday list at mobile widths, the table remains horizontally scrollable inside its card and tells the user how to reach the remaining columns.

## Result

- Browser workflow passed against an isolated disposable SQLite database created by `tests/browser/center-settings-crud.mjs`.
- Classroom create, edit, reload persistence, and delete passed through the UI.
- Holiday create, edit, reload persistence, and delete passed through the UI. Start/end dates use native date inputs.
- During delayed classroom and holiday create requests, the submit button became disabled, exposed `aria-busy="true"`, and displayed the existing animated button spinner. Dispatching a second submit while the first request was pending produced only one POST for each create.
- The classroom edit and holiday edit requests each simulated one network failure. The inline error appeared, the button returned to its usable state, and a second attempt succeeded.
- At 390 × 844, classroom and holiday screens had 0 px document overflow. The populated holiday table has an accessible, keyboard-focusable scroll region, a visible horizontal-scroll hint, and a working horizontal wheel gesture.
- Browser page-error and HTTP-error collection was empty. The test process removed its temporary database and sidecar files in `finally`.

## Commands and evidence

```text
node --check static/app.js
node --check static/modules/w6_screen_utils.js
node --check tests/browser/center-settings-crud.mjs
env CENTER_EDU_VISUAL_CAPTURE_DIR=docs/qa/center-settings-loading-mobile-20261225/screenshots node tests/browser/center-settings-crud.mjs
python3 -m unittest tests.test_holiday_crud tests.test_classroom_delete tests.test_session_slot_weekdays tests.test_w6_holiday_export_projection -v
node tests/test_batch5_holiday_ui_contract.mjs
git diff --check
```

The browser workflow passed. The focused Python tests passed **8/8**, the W6 holiday UI contract passed, and syntax/diff checks passed. Screenshot sequence:

- Classroom list and CRUD: [`01-classroom-list.png`](screenshots/01-classroom-list.png) through [`09-classroom-deleted.png`](screenshots/09-classroom-deleted.png).
- Holiday list and CRUD: [`10-holiday-list.png`](screenshots/10-holiday-list.png), [`11-holiday-create-form.png`](screenshots/11-holiday-create-form.png), [`12-holiday-create-pending.png`](screenshots/12-holiday-create-pending.png), [`13-holiday-created.png`](screenshots/13-holiday-created.png), [`14-holiday-edit-form.png`](screenshots/14-holiday-edit-form.png), [`15-holiday-save-error-retry-ready.png`](screenshots/15-holiday-save-error-retry-ready.png), [`16-holiday-updated-after-reload.png`](screenshots/16-holiday-updated-after-reload.png), and [`18-holiday-deleted.png`](screenshots/18-holiday-deleted.png).
- Responsive table behavior: [`17-holiday-mobile-populated-scroll.png`](screenshots/17-holiday-mobile-populated-scroll.png), [`14-classroom-mobile.png`](screenshots/14-classroom-mobile.png), and [`20-holiday-mobile-empty.png`](screenshots/20-holiday-mobile-empty.png).

Screenshots use the isolated test database's default Center Online header. They are local test evidence, not EasyUp production-brand evidence. This run did not modify the reference demo or production business data. The mobile scroll improvement was verified locally; exact visual parity for this mobile table was not re-captured from the demo in this slice.

## Deployment

The tested runtime changes are ready for publication to `main`. VPS deployment and live asset/behavior verification are still pending the single release owner's preflight and receipt.
