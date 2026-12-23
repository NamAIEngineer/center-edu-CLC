# CRM bulk transfer mobile actions and role checks — 2026-12-23

## Finding and fix

On a 390 × 844 viewport, the bulk-transfer form's two long multi-selects and assignment fields could push `Hủy` and `Lưu thay đổi` below the visible dialog. The controls sat in the same scrolling content as the fields, and the scrollbar is hidden by the app's global style.

The dialog now has a scrollable field area and a separate action/error footer. This keeps both actions visible while staff scroll through the long form.

## Verification

- `tests/browser/crm-bulk-potential-transfer.mjs` passed after the fix. It checks both Admin entry routes, loading state, mobile page/dialog bounds, a separately scrolling field area, and the Save button remaining inside the viewport after scrolling.
- The same browser flow transferred two synthetic prospects to a new branch and Sale owner; after reload, both assignments persisted and each prospect retained its care history. A CRM permission-group account transferred one record inside the permitted scope.
- Sale-only had no transfer action. The Sale edit form kept owner and branch controls disabled; direct bulk-transfer and reassignment API writes returned 403.
- Search/export scope, loading animation, and the 390 px page layout passed; zero browser page errors were recorded.
- `python3 -m unittest tests.test_crm_bulk_potential_transfer -v`: **4/4 PASS**. `node --check` passed for the changed module and browser test.
- After both UI changes, `python3 test_all.py` passed **455/455** (110 root, 317 under `tests/`, 28 under `modules/tests/`).

## Screenshots

The local isolated browser run preserved nine screenshots. Selected evidence:

- [Desktop transfer form](screenshots/crm-bulk-transfer-form-desktop.png)
- [390 px form with visible actions](screenshots/crm-bulk-transfer-form-mobile.png)
- [Loading state](screenshots/crm-bulk-transfer-loading.png)
- [Assignments after reload](screenshots/crm-bulk-transfer-after-reload.png)
- [Care history retained](screenshots/crm-bulk-transfer-care-history-retained.png)
- [Sale edit with assignment fields locked](screenshots/crm-bulk-transfer-sale-edit-assignments-locked.png)

## Data and remaining scope

The test used a fresh disposable local SQLite database and random test passwords; the test removed its database and sidecars. No demo or production records were written. The exact demo bulk-transfer behavior was not rechecked because the browser host is unavailable. This closes a local mobile-action gap only; `CRM-001` and the whole-app parity goal remain open.

**Release and live check:** the tested changes are included in `30eb9a7d08142f4db1f2d997bfe584d68e847be8`, confirmed by the release agent. Public `/api/health` returned HTTP 200 with `ok: true`; the public `/modules/crm_potential_actions.js` SHA-256 `eef5b90bd70216398756d65a38770ef2c2b4e050dab3e4d7758a2909f0c4a472` matches this checkout. No production business data was changed for this verification. Demo transfer parity remains open.
