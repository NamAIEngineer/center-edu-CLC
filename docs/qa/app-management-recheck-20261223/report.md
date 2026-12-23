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

This confirms the local implementation of the requested registration period, active/locked app status, linked fee invoice and collection status. Exact demo app-management layout and role parity remain **UNKNOWN**; `APP-001` remains `IN_PROGRESS`. No new production write or deployment was made in this recheck.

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

## Zero-fee registration label correction — 2026-12-23

- **FACT:** The existing synthetic production QA registration with a zero fee, no linked invoice and no payment showed `Chờ thu phí`, while the same row showed `Chưa tạo hóa đơn`, `Phí 0 VND`, and a disabled invoice action. No invoice or payment was created for this record.
- **CAUSE:** The table label mapped `fee_status=PENDING` without considering the unlinked registration's zero amount. The backend's invoice/payment state remains unchanged; this is a presentation correction so the UI does not imply a debt where no fee is configured.
- **FIX:** An unlinked registration with `fee_amount <= 0` now renders `Không thu phí`. Positive unlinked fees and invoice-backed `PENDING`/`PARTIAL`/`PAID` states retain their existing labels.
- **PROOF:** Added browser assertions for the zero-fee label and disabled invoice action. The label assertion failed before the UI change; both assertions then passed in `tests/browser/app-management-invoice-workflow.mjs` on a disposable SQLite database, including invoice creation, partial/full payment sync, lock/unlock, deletion of the separate unlinked fixture, Sale permission guard, load retry and 390 px layout (0 px document overflow). `node --check` for both touched JavaScript files and `git diff --check` passed.
- **SCREENSHOT:** [Zero-fee registration shown without a pending-charge label](screenshots/current-recheck/21-zero-fee-no-invoice.png). The PNG is present locally and ignored by Git under the repository's screenshot rule.
- **RELEASE:** Runtime commit and production verification are pending. After deployment, verify the existing synthetic zero-fee row through the live UI, then delete only that unlinked QA registration. Do not delete its student, which is used by other QA evidence. `APP-001` remains `IN_PROGRESS` until the demo route/role parity and broader workflow checks are resolved.

Status: IN_PROGRESS
