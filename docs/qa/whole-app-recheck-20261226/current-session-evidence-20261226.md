# EasyUp current-main and demo recheck — 2026-12-26

## Pin and data boundary

- **FACT:** Before this report, local `HEAD` and `origin/main` were both `c1d076db1c77b45a6d75e487371e2b062203695c`. No application source was edited in this recheck. Existing unrelated dirty QA reports/screenshots were preserved.
- **FACT:** Staff, invoice and brand browser/API writes used disposable SQLite databases removed by their test wrappers. The demo invoice form was opened and canceled without selecting a customer or submitting an invoice. No workspace or production business data was written.

## Customer login and multi-permission follow-up

- **LOCAL_PASS:** `python3 -m unittest tests.test_staff_permission_groups -v` passed **14/14**. It covered Admin create/edit and validation, multiple groups, stale writes, manager grant scope, Sale/Finance/Director boundaries, route access and revocation in an active session.
- **LOCAL_PASS:** `tests/browser/customer-feedback-login-permissions.mjs` passed against disposable SQLite. It verified the complete EasyUp name at the compact responsive size, 360/390/430/768/1280/1440 viewport layouts, five independently selected groups, mobile tap and keyboard toggling, edit/reload, permission revocation, reduced-motion behavior and fail-closed navigation when auth refresh is unavailable.
- Screenshots: [390 px login](screenshots/current-session-20261226/login-mobile-390.png), [mobile five-group selection](screenshots/current-session-20261226/staff-permissions-mobile-five-selected.png), [revoked session](screenshots/current-session-20261226/permission-revoked-session.png).
- This is local acceptance evidence. Earlier live evidence covers only the login and an owned inactive staff fixture edit; manager limits and live staff create remain unverified.

## Center branding and invoice print

- **LOCAL_PASS:** `CENTER_EDU_TEST_BRAND_LOGO_PATH=/tmp/easyup-live-brand-qa-logo.png CENTER_EDU_TEST_SCREENSHOT=/tmp/easyup-invoice-brand-recheck-20261226/easyup-logo-create.png python3 -m unittest tests.test_finance_bill_workflow tests.test_center_brand -v` passed **15/15** on disposable SQLite. This includes tenant brand persistence, logo validation and scope, invoice create/edit/reload, mixed payment methods, due schedule, totals, Sale read boundary, and confirmation remaining separate from receipt count.
- The browser invoice flow verified save-and-print shows the configured center identity and contact data, and the print-only action makes **zero invoice write requests** with invoice details unchanged. The logo fixture was the actual EasyUp PNG obtained by GET; the default 1×1 fallback was not used in this passing run.
- The generated PDF is **one A4 page** (`file` identified PDF 1.4, 1 page); its rendered preview and print screenshots were visually reviewed: [A4 PDF](screenshots/current-session-20261226/invoice-a4.pdf), [rendered page](screenshots/current-session-20261226/invoice-a4-preview.png), [save-and-print](screenshots/current-session-20261226/invoice-print-with-easyup-logo.png), [print-only](screenshots/current-session-20261226/invoice-print-only-with-easyup-logo.png).
- **UNKNOWN / OPEN:** This does not verify invoice printing on the current production runtime. Payment allocation across multiple invoice lines remains unconfirmed.

## Read-only demo invoice comparison

- **FACT:** Authenticated Admin browser inspection of `https://demo.center.edu.vn/finance/bill/index` and its unsaved create form completed with zero page errors and zero failed API responses. No invoice was saved. The form exposed line columns for content, class, sessions, quantity, total, discount, prepaid, due and debt; a separate due-date schedule; and six payment-method fields.
- Selecting `Phí test` in the unsaved form showed a **100,000 VND** item and populated the transfer-method field with **100,000**. No customer was selected and the modal was canceled. This is an observed default, not a complete payment-allocation contract.
- **OPEN:** Local invoices store actual received money separately from debt as previously requested; the demo’s per-line “Đã trả trước / Phải trả / Còn nợ” semantics and multi-line allocation are not yet fully established. No code change was made from this partial observation.

## Teacher and parent reference limits

- The [CenterOnline role page](https://center.edu.vn/details/32/vai-tro-cua-centeronline-doi-voi-giao-vien-phu-huynh-cua-trung-tam) describes teacher classes, attendance, evaluations/tests, lesson content and parent learning updates, messaging, notices, media and leave/support. The [CO Teacher app listing](https://play.google.com/store/apps/details?id=vn.omt.centeronline.teacher) also describes schedule and teacher-class actions. The [parent app listing](https://play.google.com/store/apps/details?id=vn.omt.centeronline) describes parent updates and center notifications. These are provider product descriptions, not observed demo behavior.
- The public [MyKingdom CenterOnline access guide](https://mykingdomsteam.edu.vn/pages/huong-dan-truy-cap-xem-du-an-cua-be) shows native-app login with center code, username and password; this third-party guide does not prove the EasyUp demo account setup. The supplied Drive video page was inaccessible to the web reader in this session; the exact demo teacher/parent sessions and their menus/actions remain **UNKNOWN**. No blind credential retries were made.

## Current public release evidence

- **FACT (PUBLIC_GET):** `https://easyupenglish.edu.vn/api/health` returned HTTP 200. Public `/app.js` SHA-256 is `0ae4eea4ce6cf9d586143452ea78c6b25377903f078f1d704381e98c6a32d1da`; current-main `static/app.js` is `8d9b06588d352358af7b187168d8ff8e1ef23e4351f5c22f57a444c4d8b81ae3`. Public `/app.css` is `941f685508f0ff70f877f659adf679c0020688f4807476d6db287920dd423823`; current-main `static/app.css` is `f09ffc014f9d2ef4b8b9de253ec2db2e87f4e5ffa74cbc424bc813e139a4c69e`. Both entry assets differ, so the latest main runtime is not verified live.
- ORCA inbox still shows the exact tested runtime handoff `msg_1c722739753e` for `3691ea0` as unhandled and there is no release receipt. Fresh terminal inventory maps the provided deploy tab `cdf2a091-6f6a-4e29-9c92-106c385d75a4` to connected writable `term_ebf7057b-681c-44d5-bfce-93c98dcd4aae`; the earlier `term_0352160e-470a-458d-b4e9-d6dc29136c73` is not present in that inventory. No deployment is claimed.

## Goal state

CUST1/CUST2 have current local passes; their live evidence remains limited as described above. B1/B2 have local passes, but B2 production print is unverified. B3 exact teacher/parent demo parity remains unknown. B4/B5 whole-app visual, responsive and motion coverage remains open. The full menu/action/role matrix and remaining finance/report workflows remain open; this report does not close the active goal.
