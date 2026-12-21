# EasyUp branding and role research — 2026-12-21

## Status

- Brand settings and invoice branding: `LOCAL_PASS`; production is not yet updated.
- Invoice route alias/filter behavior: `LOCAL_PASS` on `/sale/bill/index` after reload.
- Teacher and parent demo login: `UNKNOWN`; both supplied role credentials were rejected at login. No retry was made.
- Full teacher/parent app parity: `NOT VERIFIED`.
- App-wide screen and CRUD parity: `IN PROGRESS`; this report covers the brand and invoice slice only.

## Changes in this slice

- Added tenant-scoped address, hotline, website, logo data and update timestamp to the tenant store with an additive SQLite migration.
- Added a public read endpoint for the center brand and an Admin-only, CSRF-protected update endpoint. Logo input accepts PNG, JPEG or WebP, checks MIME against file signatures, and is limited to 512 KB.
- Added an Admin form to edit center identity and upload/preview/remove a logo. The local QA configuration used `Hệ thống anh ngữ Quốc tế EasyUp English`, `175 Ngọc chi, Vĩnh Thanh, Hà Nội`, `0867678896`, and `https://www.easyupenglish.edu.vn`.
- Added the configured identity to login/shell branding and to the A4 invoice print layout, including address, hotline, website, logo, totals and remaining debt.
- Mapped `/sale/bill/index` to the finance invoice renderer and excluded it from generic control normalization. This fixes the route alias where a status filter could be overwritten by unrelated center options.
- Changed the generic public shell fallback from CenterOnline demo branding to `Center EDU`; updated shell tests to assert that fallback while tenant branding is fetched at runtime.

## Direct evidence

- Admin settings UI saved and reloaded the local brand fields and logo.
- A synthetic invoice was created through the UI and printed to a one-page A4 PDF. The PDF preview showed the brand header and invoice contents without clipping.
- The brand settings form accepts the exact bare website form supplied by the customer (`www.easyupenglish.edu.vn`); after save, the API-normalized `https://www.easyupenglish.edu.vn` is displayed in the field and persists after reload.
- At 390 px, `/sale/bill/index` reloaded with the correct invoice status choices and two synthetic QA invoices; no browser console error was observed. The table stays in its horizontal scroll container.
- Screenshots and print output are in this directory:
  - `01-center-brand-settings-desktop.png`
  - `02-invoice-A4.pdf`
  - `02-invoice-A4.png`
  - `03-invoice-mobile.png`
  - `05-easyup-logo.png` (official EasyUp red “e” mark used for the local print proof)

## Checks

- `python3 -m unittest tests.test_center_brand tests.test_branch_manager_isolation tests.test_finance_bill_workflow -v` — 17 passed.
- `python3 -m py_compile app.py modules/branch_manager.py` — passed.
- `node --check static/app.js` — passed.
- `node --input-type=module --check < static/modules/w6_center_views.js` — passed.
- `node --test tests/test_tenant_config_default_on.mjs` — 2 passed.
- `git diff --check` — passed.
- `python3 test_all.py` — all **447** tests passed: 110 root, 309 in `tests/`, 28 in `modules/tests/`.
- The shared `installRequestFeedback()` wrapper shows animated loading and success/error feedback for same-origin `/api/*` calls (including CRUD), with reduced-motion handling. This was inspected in code; it has not been exercised screen-by-screen in this slice.

## Teacher and parent role research

- The CenterOnline public teacher app listing describes class and timetable management, attendance, lesson comments/evaluation, test grading, student information, leave/substitute requests, parent/student communication and center notices: https://play.google.com/store/apps/details?hl=vi&id=vn.omt.centeronline.teacher
- The public parent app listing describes updates on learning progress and notices from the center: https://play.google.com/store/apps/details?id=vn.omt.centeronline
- CenterOnline's role description additionally lists attendance, daily comments/progress, tests, photos/lessons and parent messages/support requests: https://center.edu.vn/details/32/vai-tro-cua-centeronline-doi-voi-giao-vien-phu-huynh-cua-trung-tam
- The demo login rejected the supplied teacher and parent credentials. The role-specific screens therefore remain unknown from this session.
- In local code, `TEACHER` exists in the role policy; parent records have a separate `parents` table and management API, but the login handler looks up `users` and there is no `PARENT` policy. A parent portal cannot be claimed as implemented or tested.

## Data and release boundary

- QA used the temporary local SQLite database `/tmp/center-edu-brand-qa-20261221.sqlite3`; no workspace or demo database was intentionally changed.
- Production branding has not been saved, and no commit, push, or VPS deploy is claimed in this report.
- Notion MCP tools were unavailable in this runtime, so the evidence remains in the repository.

## Open work

- Validate the exact supplied logo against the official EasyUp mark before storing production branding.
- Verify the live production settings/print after deploy, including reload persistence.
- Resolve the teacher and parent demo authentication blocker and inspect role screens when access is available.
- Continue the full route, role, CRUD and mobile UI audit; this slice does not establish full-app parity.

