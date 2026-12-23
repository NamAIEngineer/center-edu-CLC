# EasyUp post-a9 live recheck — 2026-12-24

**Status: partial live pass; whole-app acceptance stays open.** This recheck used the isolated `EasyUp independent live QA` browser profile and the QA branch already selected there. No production class, staff account, invoice, payment, enrollment, or other business row was created or edited in this recheck.

## Release evidence

- **FACT — release owner receipt `msg_15854f0c0b7f`:** exact `origin/main` commit `a9eab8d21c58c8e905fbc6bf48ccf9b601538233` is active at `/srv/center-edu/releases/a9eab8d21c58c8e905fbc6bf48ccf9b601538233`. The prior release, live DB path, rollback target and a fresh integrity-checked `0600` online backup were recorded. Service readiness and internal/public health passed. No QA/business row was created or edited during release.
- **FACT:** the release owner reported public cache-busted hashes for `/app.js`, `/app.css` and `/modules/training_routes.js`; those are asset identity checks, not proof that every authenticated workflow works.

## Authenticated production UI

- **FACT:** Admin login succeeded on `https://easyupenglish.edu.vn/`. The current profile was scoped to the existing `QA EasyUp LIVE01 Branch`.
- **FACT:** `/training/class/create` loaded with the three wizard steps `Lớp học → Lịch học → Học viên`, EasyUp center name, course selector and QA teacher choices. At **390×844**, the shell and form fit the viewport in the captured image. Submitting the untouched first step displayed `Hãy nhập tên lớp`; no class was saved.
- **FACT:** `/center/staff` loaded two pre-existing QA-only staff rows. Both create and edit forms exposed seven individually labelled permission checkboxes. In each unsaved form, selecting multiple groups kept them selected; removing one left the other checked. Both forms were cancelled, and the list remained at two rows. This proves current UI selection behavior, not live role persistence or API authorization.
- **FACT:** `/report/training/register_learning` loaded in the authenticated session and returned data. Filtering to existing QA class `QA-LIVE-WIZARD-20261223-01` returned two QA rows; no `Failed to fetch` occurred in this live visit. The **390 px** screenshot shows a wide table inside the report view. Source CSS gives `.report-table-scroll` horizontal overflow; actual horizontal swiping was not verified. This visit does not identify the cause of the customer's earlier fetch failure.
- **FACT:** read-only printing of the existing invoice `HD-MXGD6CF3` produced a one-page PDF. Its row was already marked QA-only, with zero paid and a remaining balance, and remained unchanged on reloading the list. The rendered PDF includes the live EasyUp logo and center name/address/hotline/website, invoice and contract codes, QA learner/guardian contacts, course line, total, paid amount and debt. No payment was recorded.

## Isolated local invoice proof with current EasyUp logo

- Public `GET https://easyupenglish.edu.vn/api/brand` returned the expected name, address, hotline and website plus a PNG logo. The PNG was used only as a test asset; the browser harness created and removed a temporary SQLite database.
- `CENTER_EDU_TEST_BRAND_LOGO_PATH=/tmp/easyup-public-brand-logo.png CENTER_EDU_TEST_SCREENSHOT=docs/qa/whole-app-audit-20261224/screenshots/finance-invoice-workflow-20261224/invoice-a4-create.png CENTER_EDU_INVOICE_PDF=docs/qa/whole-app-audit-20261224/screenshots/finance-invoice-workflow-20261224/invoice-easyup-a4.pdf python3 -m unittest tests.test_finance_bill_workflow.FinanceBillWorkflowTests.test_browser_invoice_class_create_view_and_reload -v` — **1/1 PASS**.
- The browser flow saved/reloaded branding, created and edited a synthetic invoice with class linkage, mixed payment methods and a due date, printed it, and checked that print-only sent no invoice write request. The rendered one-page PDF was inspected at **596×843 px**; the supplied PNG logo and all invoice data were visible without clipping.
- Local disposable-test evidence: [A4 PDF](screenshots/finance-invoice-workflow-20261224/invoice-easyup-a4.pdf), [A4 render](screenshots/finance-invoice-workflow-20261224/invoice-easyup-a4-render.png), [print view](screenshots/finance-invoice-workflow-20261224/invoice-with-live-logo-print.png). The separate production QA invoice screenshot/PDF stays in local evidence storage because it shows existing live contact details; no live business-row data is added to this repository.

## Confirmed class-create parity gap

- **FACT — demo UI:** the demo class-create form includes required `Đánh giá hàng ngày *` and `Số buổi nghỉ tối đa`. Its visible helper says blank uses the course session count; the first warning is sent at half the configured count and a second at the full count. Field-level reference screenshot, cropped to exclude the logged-in account/header: [demo class-create fields](screenshots/demo-class-create-form-fields-reference-20261224.png).
- **FACT — local fix, not published:** daily evaluation is now marked required in the class wizard. The class create API uses the selected course's configured evaluation when the request omits it and rejects a class when neither request nor course has one. Browser regression confirmed blank selection shows `Hãy chọn bài đánh giá hàng ngày` and creates no row; selecting an evaluation then passed the existing class wizard journey. The required-field screenshot is [here](screenshots/class-daily-evaluation-20261224/class-daily-evaluation-required.png).
- **FACT — remaining local gap:** the class table and API still have no `absence_max_sessions_class` field, so the demo absence threshold is not stored or applied.
- **UNKNOWN:** the alert recipient, channel, persistence and whether the threshold counts excused absences are not established. No partial field-only implementation was made because it would imply behavior that has not been verified.
- **FACT — verification:** `python3 -m unittest tests.test_class_weekly_schedule_feedback tests.test_class_weekly_slots tests.test_training_supervision tests.test_training_timetable_lane tests.test_enrollment tests.test_finance_bill_workflow -v` passed **62/62** on disposable SQLite. After adding the fix and updating class-creation fixtures, `python3 test_all.py` passed **478/478** across root (110), `tests/` (340) and `modules/tests/` (28). The full Playwright class workflow also passed after the fix: class creation, two weekly sessions, assistant assignments, roster, schedule edit, persistence and session lifecycle actions; browser console was clean. No workspace, demo or production database was used for these writes.

## Still open

- Teacher/parent accounts still have no successful authenticated reference session; their exact demo flows remain unknown. Do not infer feature parity from the admin role.
- Production class schedule/teacher-assignment save/reload, production class edit, teacher/parent role workflows, and role revocation persistence were not exercised in this recheck.
- The demo's absence-threshold notification rule needs safe end-to-end observation. The required daily evaluation is fixed in local source but has not yet been published/released. All remaining menus, finance debt/reconciliation/report parity, application management parity, loading/error/popup/motion coverage, and broad responsive acceptance remain open.
