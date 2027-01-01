# CRM promotion form live recheck — 2027-01-01

## What was verified

- **FACT (RELEASE):** A read-only SSH check found `/srv/center-edu/current` pointing at `b290982179b045fd4a772c4c476680548c4f1a41`; `center-edu.service` was active. Public `/api/health` returned `ok: true`.
- **FACT (ASSETS):** Public `/app.js` SHA-256 `7f5d0794919315cd82d8cc272a71dcc141304f5a2e19eb6a381d662f9a8cbdba` and `/app.css` SHA-256 `cc1a8803ab2339322988fba1efc51d855c1696a6b3c85c8da0710771b292b0e0` matched the exact files at the deployed commit.
- **FACT (LIVE EMPTY STATE):** The authenticated Admin UI at `/crm/discount` showed `0 mục`, `Chưa có dữ liệu.` and the real `+Tạo ưu đãi` action. It did not show the legacy `Nhập dữ liệu để thử` prompt.
- **FACT (LIVE CREATE FORM):** The unsaved form showed Vietnamese labels for promotion code/name, start/end dates, discount, gifts, gift value, notes, application scope, center scope and status. No raw keys (`sale`, `discount_type`, `item_detail`, `total_price_item`, `apply_type`, `field_8`) appeared as customer-facing labels. The required code/name fields and initial active status were visible.
- **FACT (LOWER FIELDS):** At 1346×640, the form body measured 570px scroll height and 432px client height. After scrolling the body to its end, application scope, center scope, status and both footer buttons were visible. The browser remained on the unsaved modal and it was canceled.
- **FACT (DEMO COMPARISON):** The current field set matches the saved read-only demo create-form capture at [`../../crm-discount-form-20261207/demo-reference/01-live-create-form.png`](../../crm-discount-form-20261207/demo-reference/01-live-create-form.png). This confirms the customer-facing fields and groups; it is not a pixel-perfect comparison.
- **DATA BOUNDARY:** No promotion was created, edited, deleted or activated in production. Local create/edit/reload and loading behavior is covered by `tests/browser/crm-discount-form-flow.mjs` on disposable SQLite. Production CRUD and role-specific write behavior remain unverified because the UI has no supported delete action for a newly created promotion.

## Screenshots

- [Production empty list](empty-list-desktop.png)
- [Production create form at 1346×640](create-form-desktop.png)
- [Production create form at 390×844](create-form-mobile390.png)
- [Production form after scrolling to the final fields](create-form-desktop-bottom.png)

## Conclusion

The raw-key labels and test-data prompt from the customer's earlier screenshot are absent from the current live screen. The prior fix is already deployed; no runtime change or redeploy was needed for this verification. CRM-006 remains in progress until production create/edit persistence and role parity can be tested without leaving an active or unremovable QA offer.
