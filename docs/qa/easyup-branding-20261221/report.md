# EasyUp branding and role research — 2026-12-21

## Status

- Brand settings and invoice branding: `DEPLOYED`; production brand API read-back is `LIVE_PASS`.
- Invoice route alias/filter behavior: `DEPLOYED`; local `/sale/bill/index` is `LOCAL_PASS` after reload. A print action against a production invoice was not run.
- Teacher and parent demo login: `DEMO_LOGIN_BLOCKED`; both supplied role credentials were rejected at login. No retry was made.
- Local teacher API workflows: `LOCAL_PASS`; 13 focused attendance, evaluation and homework workflow tests passed on disposable databases.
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
- After deployment, public `/api/health` returned HTTP 200. Public `/api/brand` read-back matched the requested name, address, hotline, canonical website, and `image/png` logo (17,985 bytes).
- Public `/app.js` and `/app.css` SHA-256 matched the files in release `e69b2f000c2bb814b8df72d7253f55abac6e0264`.
- `/srv/center-edu/current` resolves to that release and `center-edu.service` is active. The live database and its pre-release backup both passed SQLite integrity checks and contain 83 tables.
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

- The public [CO Teacher listing](https://play.google.com/store/apps/details?hl=en&id=vn.omt.centeronline.teacher) describes class and timetable management, attendance, lesson comments/evaluation, test grading, student information, leave/substitute requests, parent/student communication, and center notices.
- The public [CenterOnline parent app listing](https://play.google.com/store/apps/details?hl=vi&id=vn.omt.centeronline) describes learning updates and center notifications. CenterOnline's [teacher/parent role description](https://center.edu.vn/details/32/vai-tro-cua-centeronline-doi-voi-giao-vien-phu-huynh-cua-trung-tam) adds daily attendance/comments/progress, tests, class photos and lessons, parent messaging, absence requests, and support feedback.
- The supplied [Google Drive video](https://drive.google.com/file/d/1fb2vi054HSzPPFRd5pF1yrfiGhdtky6V/view) is playable. Read-only samples at 08:03, 29:49, 34:56, 45:04, 1:05:03 and 1:10:39 show CRM, finance, course-material, daily-evaluation and leave screens. The sampled frames do not show a teacher or parent login/portal. No demo records or screenshots were retained.
- The demo login rejected the supplied teacher and parent credentials. The role-specific screens therefore remain unknown from this session.
- Local API tests used disposable databases and verified that a session-assigned teacher can mark attendance for that session and cannot read another session's attendance; a teacher can score an enrolled student's submitted homework and cannot submit homework as the student; a published evaluation cannot be edited by the teacher. The focused command `python3 -m unittest tests.test_daily_evaluation_detail tests.test_feedback_attendance_materials tests.test_homework_session_workflow -v` passed **13/13** tests.
- A fresh browser audit on 2026-12-22 also passed six teacher timetable, attendance, daily-evaluation, homework, and account-management workflows; its synthetic-data screenshots and parent-role gap are recorded in [teacher role browser audit](../teacher-role-browser-20261222/report.md).
- In local code, `TEACHER` exists in the role policy; parent records have a separate `parents` table and management API, but the login handler looks up `users` and there is no `PARENT` policy. A parent portal cannot be claimed as implemented or tested.

## Data and release boundary

- QA used the temporary local SQLite database `/tmp/center-edu-brand-qa-20261221.sqlite3`; no workspace or demo database was intentionally changed.
- Commits `c4fbc41` (implementation) and `e69b2f0` (screenshots) were pushed to `main`; release `e69b2f000c2bb814b8df72d7253f55abac6e0264` is active on the VPS.
- Before switching releases, SQLite online backup `/var/lib/center-edu/backups/pre-easyup-branding-e69b2f0.sqlite3` was created with mode `0600`, owned by `centeredu:centeredu`, and passed `PRAGMA integrity_check`.
- Production was changed only through the Admin brand settings API. No production student, class, invoice or CRM test record was created.
- The production logo fields were configured, but production invoice printing was not exercised because there was no production test invoice; the invoice print proof is local on a disposable database.
- Notion MCP tools were unavailable in this runtime, so the evidence remains in the repository.

## Open work

- The live EasyUp home page shows the same red “e” mark as the configured invoice logo, alongside the `EASYUP ENGLISH` wordmark and tagline. The required brand fields and logo are present in the live brand API. The exact chat attachment binary is not available for a pixel-for-pixel comparison.
- Exercise the print action with a safe production invoice only if one is available; no production invoice was changed for QA.
- Resolve the teacher and parent demo authentication blocker and inspect role screens when access is available. The production invoice print action remains unverified; the print proof used a synthetic invoice in local QA.
- Continue the full route, role, CRUD and mobile UI audit; this slice does not establish full-app parity.

