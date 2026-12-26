# App management workflow recheck — 2026-12-23

## Local isolated result

`tests/browser/app-management-invoice-workflow.mjs` passed against a disposable local SQLite database. The browser flow exercised:

1. Create an app registration and verify student/access-period fields.
2. Activate app access.
3. Create the linked app-fee invoice.
4. Record partial payment, then full payment, and verify the fee state synchronizes.
5. Lock and unlock app access.
6. Delete an unlinked registration and verify the Sale role's available actions.
7. Exercise the load-error retry state and the pending labels/spinners for invoice creation, lock, unlock and delete.
8. Check the 390 px mobile table; document overflow was **0 px** and the horizontal-scroll hint remained visible.

The script used a temporary database and random local test credentials. Its cleanup path removed the disposable data. No demo, workspace or production database was used.

## Screenshots

- Creating the separate app-fee invoice: `screenshots/current-recheck/07-create-invoice-saving.png`
- Partial payment state: `screenshots/current-recheck/10-partially-paid.png`
- Fully paid state: `screenshots/current-recheck/11-fully-paid.png`
- 390 px app-management list: `screenshots/current-recheck/15-mobile-paid-registration.png`
- Load error and retry feedback: `screenshots/current-recheck/17-load-error-retry.png`

The PNG evidence is available in this checkout and is ignored by Git under `.gitignore:31`.

## Scope boundary

This confirms the local implementation of the requested registration period, active/locked app status, linked fee invoice and collection status. Exact demo app-management layout and role parity remain **UNKNOWN**; `APP-001` remains `IN_PROGRESS`. The later zero-fee section records one synthetic, unlinked production QA registration used to verify the live display; no invoice or payment was created for it.

## Production read-only check — 2026-12-23

- In the existing EasyUp QA browser profile, signed in with the previously supplied admin account and opened `/center/app-management`. The page loaded with the heading `Quản lý app`, the six expected columns (`Học viên`, `Thời hạn đăng ký`, `Tình trạng app`, `Thu phí`, `Hóa đơn & phí`, `Thao tác`), and the empty message `Chưa có dữ liệu.` under the selected QA branch. No visible loading indicator, fetch error, or desktop horizontal overflow remained.
- Opened `Thêm đăng ký` and checked the blank form only. It exposes student, start/expiry dates, app status, linked app-fee invoice, fee amount, fee due date, and note. Status defaults to `Chưa kích hoạt`; the invoice field says `Chưa tạo hóa đơn`; the date controls show native calendar affordances.
- Screenshot: [EasyUp production blank app-registration form](screenshots/18-live-app-management-create-form.png). No student was selected and `Lưu` was not submitted. The modal was canceled; no production record was created or changed.
- This verifies that the feature and labels are present in the deployed production UI. It does not verify production create/payment/lock persistence or exact demo parity; there is no authenticated demo app-management screen in the current evidence. `APP-001` stays `IN_PROGRESS`.

## Current checkout rerun — 2026-12-23

- **FACT:** Re-ran `tests/browser/app-management-invoice-workflow.mjs` at checkout commit `69feafa` (runtime unchanged from deployed `f1becc3`). It passed registration creation, activation, separate app-fee invoice creation, partial/full payment synchronization, lock/unlock, unlinked-registration deletion, Sale action permissions, load-error retry, and pending feedback.
- **FACT:** The run used a disposable local SQLite database and removed it at exit. The browser reported 0 px document overflow at 390 px. No demo, workspace or production database was written.
- **FACT:** Fresh screenshots of registration-saving, partial-payment, mobile-list and retry states are in [`current-recheck/`](current-recheck/). They were visually reviewed; the mobile table stays inside the viewport and shows a horizontal-scroll hint for its remaining columns.
- **LIMIT:** The exact demo app-management screen and production CRUD/payment behavior remain unverified. `APP-001` stays `IN_PROGRESS`.

## Current controller verification — 2026-12-23

- **FACT:** Re-ran `tests/browser/app-management-invoice-workflow.mjs` on current checkout `44c7f7a4b27c3ae23ffc26010c527e00a8b2dd2e`: **PASS** for registration, activation, linked app-fee invoice, partial/full payment synchronization, lock/unlock, deletion of an unlinked registration, Sale finance guard, error retry and pending feedback. At 390 px, document overflow was **0 px**. The test's `finally` block closes Chromium, stops the disposable server and recursively removes its temporary SQLite directory.
- **FACT:** Visually reviewed the fresh mobile list, partial-payment state and error/retry screenshot. The mobile table remains bounded and explains horizontal scrolling; the fee row distinguishes partial collection and outstanding amount; the failed request gives a clear retry action.
- **FACT:** In the demo tab that rendered the class list, direct navigation to `/center/app-management` returned **HTTP 404**. A read-only navigation-link scan found no `app-management`, “Quản lý app” or “Ứng dụng” entry. The demo 404 page visibly renders the literal `<br>` in its error text. Local-only screenshot: `screenshots/current-recheck/19-demo-app-management-route-404.png`.
- **INFERENCE:** The EasyUp app-management workflow is an added customer requirement; the inspected demo does not expose the same route through the tested admin navigation. This is not evidence of exact demo feature parity.
- **UNKNOWN:** An alternate app-management route or role-specific screen was not found. Production create/payment/lock persistence remains untested. `APP-001` stays `IN_PROGRESS`.

## Current checkout rerun — 2026-12-24

- **FACT:** `python3 -m unittest tests.test_app_management -v` passed **6/6** on temporary SQLite. The browser flow `tests/browser/app-management-invoice-workflow.mjs` also passed on a separate disposable database.
- **FACT:** The browser test exercised registration create/reload, activation, a linked app-fee invoice, partial and full payment synchronization, read-only fee fields after invoice linkage, lock/unlock loading states, deletion of an unlinked registration only, Sale role visibility/write guard, a simulated API failure with retry, and a **390 px** layout with **0 px** document overflow. It reported no browser console/page/HTTP errors.
- **FACT:** New screenshots are local under `/private/tmp/easyup-app-management-20261224/`. I visually reviewed empty state, saved registration, 390 px mobile, Sale actions and load-failure/retry. No production, demo or workspace database was used; the browser runner removes its temporary database on exit.
- **LIMIT:** This rechecks the local customer-requested feature, not demo parity. The prior authenticated demo check returned 404 for `/center/app-management` and found no matching navigation item. Production create/payment/lock persistence and alternate demo routes/roles remain unknown. `APP-001` remains `IN_PROGRESS`.

## Zero-fee registration label correction — 2026-12-23

- **FACT:** The existing synthetic production QA registration with a zero fee, no linked invoice and no payment showed `Chờ thu phí`, while the same row showed `Chưa tạo hóa đơn`, `Phí 0 VND`, and a disabled invoice action. No invoice or payment was created for this record.
- **CAUSE:** The table label mapped `fee_status=PENDING` without considering the unlinked registration's zero amount. The backend's invoice/payment state remains unchanged; this is a presentation correction so the UI does not imply a debt where no fee is configured.
- **FIX:** An unlinked registration with `fee_amount <= 0` now renders `Không thu phí`. Positive unlinked fees and invoice-backed `PENDING`/`PARTIAL`/`PAID` states retain their existing labels.
- **PROOF:** Added browser assertions for the zero-fee label and disabled invoice action. The label assertion failed before the UI change; both assertions then passed in `tests/browser/app-management-invoice-workflow.mjs` on a disposable SQLite database, including invoice creation, partial/full payment sync, lock/unlock, deletion of the separate unlinked fixture, Sale permission guard, load retry and 390 px layout (0 px document overflow). `node --check` for both touched JavaScript files and `git diff --check` passed.
- **SCREENSHOT:** [Zero-fee registration shown without a pending-charge label](screenshots/current-recheck/21-zero-fee-no-invoice.png). The PNG is present locally and ignored by Git under the repository's screenshot rule.
- **RELEASE:** Commit `321230c` is live. The release agent reported a valid pre-deploy backup/rollback target, active service, internal/public health and exact served `app.js` SHA. Independent controller checks confirmed HTTP 200 health and exact asset SHA; after reloading the authenticated QA page, the same synthetic row displayed `Không thu phí`, `Chưa tạo hóa đơn`, `Phí 0 VND`, with invoice creation disabled. The button's disabled appearance still needs a separate fix. After that fix is deployed, verify the final UI and delete only this unlinked QA registration. Do not delete its student, which is used by other QA evidence. `APP-001` remains `IN_PROGRESS` until demo route/role parity and broader workflow checks are resolved.

## Disabled invoice action appearance — 2026-12-23

- **FACT:** On the live synthetic zero-fee row after `321230c`, the invoice action was disabled in DOM but visually matched enabled `.ghost` buttons: transparent background, opacity `1`, and cursor `pointer`. A live screenshot was reviewed; the button was not clicked.
- **FIX:** The app-management invoice action now has a visible pale background and border, readable text, and `not-allowed` cursor while disabled. Native disabled behavior still prevents invocation.
- **PROOF:** Added browser assertions for both the native disabled state and its visual treatment. The style assertion failed before the CSS change and passed after it in `tests/browser/app-management-invoice-workflow.mjs` on disposable SQLite. The complete app-management flow passed, including linked invoice/payment synchronization, lock/unlock, safe deletion of a separate unlinked fixture, Sale guard, load retry, and 390 px layout with 0 px overflow. Both JavaScript syntax checks and `git diff --check` passed.
- **SCREENSHOTS:** [Local disabled zero-fee action](screenshots/current-recheck/21-zero-fee-no-invoice.png) and [live disabled zero-fee action after release](screenshots/current-recheck/22-live-zero-fee-after-release.png). Both PNGs are present locally and ignored by Git under the screenshot rule.
- **RELEASE:** Commit `2dcad38` is live. The release agent reported a valid pre-deploy backup/rollback target, active service, internal/public health and exact served `app.css` SHA. Independent controller checks confirmed health HTTP 200 and matching `app.css` SHA; after reloading the authenticated QA page, the same row showed `Không thu phí` and `Chưa tạo hóa đơn / Phí 0 VND`, with the native disabled button styled with a pale background, border and `not-allowed` cursor.
- **CLEANUP:** Confirmed the dialog named only the synthetic QA learner. Deleted only its unlinked app-registration through the UI. After reload, the registration remained absent and `GET /api/students/1` still returned the same synthetic student code. No invoice/payment or other data was changed.
- `APP-001` remains `IN_PROGRESS` until demo route/role parity and broader workflow checks are resolved.

Status: IN_PROGRESS

## Current-checkout recheck — 2026-12-26

- `python3 -m unittest tests.test_app_management -v` — **6/6 PASS**.
- `CENTER_EDU_VISUAL_CAPTURE_DIR=/tmp/center-edu-app-management-current-20261226 node tests/browser/app-management-invoice-workflow.mjs` — **PASS**. The disposable browser flow covered registration create, activation, linked app-fee invoice, partial and full payment synchronization, lock/unlock, safe deletion of the separate unlinked registration, Sale action permissions, request retry feedback and the 390 px mobile table. Document overflow was **0 px**.
- Visually reviewed the [registration form](screenshots/current-recheck-20261226/02-create-registration-form.png), [invoice-saving state](screenshots/current-recheck-20261226/07-create-invoice-saving.png), [partial payment](screenshots/current-recheck-20261226/10-partially-paid.png), [mobile list](screenshots/current-recheck-20261226/15-mobile-paid-registration.png), and [lock-saving state](screenshots/current-recheck-20261226/18-lock-saving.png). The narrow table stays inside the viewport and shows its horizontal-scroll hint.
- The browser test used a disposable SQLite file and removed it at exit. No workspace, demo, or production database was written. No runtime source changed; demo app-management parity and live CRUD/payment behavior remain open.
