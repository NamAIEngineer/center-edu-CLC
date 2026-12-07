# Customer screenshot fixes: promotion form and empty state

Date: 2026-12-07  
Scope: `/crm/discount`, a representative empty-data guide, and public production bundle inspection.  
Local test data: disposable SQLite database in a temporary directory; removed after each run. No workspace database was opened or modified.

## Findings

The supplied screenshots match the older JavaScript currently served by `easyupenglish.edu.vn`: the live `/app.js` GET still contains the old empty-data copy and does not include the localized promotion-form implementation. The local release worktree has the fixes. This explains why the customer could still see the broken form even though the repair is present in the candidate source. The repairs are not deployed yet.

The production-base promotion form now uses Vietnamese labels and accessible field names. The technical storage keys (`sale`, `discount_type`, `item_detail`, `field_8`, `total_price_item`, `apply_type`) are not rendered as customer-facing labels. The empty state now says “Xem cách bắt đầu” and opens source-screen guidance; it no longer asks the customer to “Nhập dữ liệu để thử”. The home dashboard structure was also compared with the demo and matches its observed heading, filters, chart cards, and empty-data area.

## Browser proof

- `tests/browser/crm-discount-form-production-base.mjs`: PASS. It created and edited a promotion, validated dates, selected gifts, observed the save animation, reloaded to verify persistence, paused the promotion, checked mobile layout, and recorded zero browser errors.
- `tests/browser/empty-state-coverage.mjs`: PASS, 137/137 routes; 105 empty screens had a working first action; 0 browser page errors. It checked that the legacy phrase was absent from every rendered screen and captured the first guided empty state at `/`.
- Both runs used disposable production-bootstrap databases. No demo mutation was used for this verification.

## Post-review correction and rerun — 2026-12-07

The independent visual review found `Dùng chung` rendered in the create dialog. The candidate now matches the saved demo create capture: this field is edit-only, and create requests omit its storage key. The targeted promotion browser flow was rerun on a disposable database and passed create, reload, edit, persistence, mobile reachability, and save-loading assertions with 0 browser errors; its updated 13 screenshots were retained. The full Python suite then passed **384/384**, and the 137-route empty-state/first-action scan passed with **0 page errors**. The route scan made no business writes. Both disposable databases were removed after their runs.

The promotion gift control is a searchable multi-select in this candidate; the closest saved demo capture appears to show a text input. The supplied screenshot shows multiple selectable gift options. That control-shape discrepancy still needs a fresh paired DOM check before claiming exact promotion-form parity.

## Screenshots

- `screenshots/02-create-form.png` — localized promotion form matching the fields observed on the demo.
- `screenshots/01-empty-state.png` — promotion list with one real create action.
- `screenshots/customer-empty-state-guide.png` — home screen showing “Xem cách bắt đầu”.

## Release status

These fixes are verified locally but still need the full application release gate before `main` or production can be updated. A live GET on 2026-12-07 confirmed that production has not received the corrected bundle.
