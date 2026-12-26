# EasyUp brand and role-flow follow-up — 2026-12-26

## Scope and boundary

This continuation rechecked local brand settings, invoice print/persistence, and the existing teacher/parent web flows. Every write used browser tests with temporary SQLite databases; the tests cleaned those databases during teardown. No workspace, demo, or production business database was used or changed. No runtime code changed in this slice.

## Local invoice and branding evidence

- `python3 -m unittest tests.test_finance_bill_workflow -v` — **PASS, 10/10**. This includes API validation, create/edit/reload, payment and due-date persistence, explicit invoice confirmation, Sale read-only enforcement, and the browser invoice workflow.
- The browser flow saved the supplied EasyUp name, address, hotline, website and PNG logo to its disposable tenant, reloaded the form, created and edited a synthetic invoice, then verified the printed invoice and linked student/parent contact.
- It verified the invoice totals (`900,000 VND`), paid amount (`500,000 VND`), debt (`400,000 VND`), next due date, cash/bank-transfer split, and that print-only issued no invoice write request.
- The print screenshot was visually inspected; the logo, center details, invoice line, installment and payment summary are visible on one page.

Evidence captured under [`screenshots`](screenshots/): [center settings](screenshots/center-brand.png), [invoice form](screenshots/invoice-create.png), [invoice print](screenshots/invoice-print.png), [saved invoice list row](screenshots/invoice-list.png), [read-only print](screenshots/invoice-print-only.png), and [A4 PDF](screenshots/invoice-print.pdf).

## Local teacher and parent evidence

- `tests/browser/parent-portal.mjs` — **PASS** on a disposable database. The test created and linked a synthetic parent/student, confirmed child-scoped overview, schedule, attendance, evaluation, test, homework, submission and class notice behavior, reloaded and logged out, and checked the 390 px layout.
- `tests/browser/attendance-session-teacher-workflow.mjs` — **PASS** on a separate disposable database. The test confirmed teacher route restrictions, assigned-session roster, attendance/homework save and reload, departure marking, unassigned-date denial, and a 390 px layout.
- `python3 -m unittest tests.test_parent_portal tests.test_teacher_admin_actions tests.test_timetable_teacher_edit_browser -v` — **PASS, 11/11**.
- Representative EasyUp invoice and role screenshots were visually inspected. The role test tenant uses its default Center Online brand; those images prove local role layouts and flows, not EasyUp logo parity.

Evidence and limits are in the [teacher/parent role report](../teacher-parent-followup-20261226/report.md), with parent desktop/mobile and teacher desktop/mobile captures.

## Demo and production limits

- **UNKNOWN:** exact teacher and parent screens/actions on `demo.center.edu.vn`. The supplied web role sign-ins previously returned the generic error; this continuation did not retry them or mutate demo data. The test evidence proves only the local web implementation.
- **NOT VERIFIED:** current live deployment of `origin/main` `af279718c224a0bf1311f2df9d04a6034348c902`. The fresh HTTP route returned a transient provider error and the available web reader could not access the production API/assets. The release owner has not supplied a receipt in this continuation. No claim is made that the tested local role flows or `af27971` are live.
- Teacher/parent mobile-app parity, messaging, leave/absence requests, support requests and other role actions remain open until there is an authenticated demo reference.

## Result

This closes a **local test slice only** for the requested EasyUp invoice branding and the existing teacher/parent web flows. The whole-app audit and release goal remain active.
