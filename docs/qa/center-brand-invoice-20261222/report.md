# EasyUp branding, invoice and focused regression QA — 2026-12-22

## Customer request

Verify EasyUp English center details and logo on the app and printed invoices. Continue the previously requested demo parity and teacher/parent role research without modifying demo or workspace data.

## Production read-only check

- `GET /api/health` returned `ok` from `https://easyupenglish.edu.vn`.
- `GET /api/brand` returned the requested center name, address, hotline and `https://www.easyupenglish.edu.vn`; a PNG logo is present.
- The public `/app.js` SHA-256 matched this worktree's `static/app.js`. This verifies that asset only, not the deployed release as a whole.
- No production database write was made. The public branding was already configured before this focused QA.

## Local disposable QA

All write flows ran against disposable SQLite databases under `/tmp`; the workspace database and demo database were not opened for write. The final manually started test server and its SQLite/WAL/SHM files were stopped and removed.

- `python3 -m unittest tests.test_center_brand -v`: **5 passed** (admin authorization, invalid logo rejection, persistence/reopen, migration compatibility and teacher write denial).
- `node --check` passed for the three edited browser scripts; `git diff --check` passed.
- `tests/browser/finance-bill-workflow.mjs`: **PASS**. Saved the exact center details and production PNG logo in the disposable tenant, reloaded settings, created and edited a synthetic invoice, and verified the printed A4 invoice contains the logo and all requested details.
- `tests/browser/finance-transfer-parity.mjs`: **PASS**. Verified delayed finance-dashboard loading state and spinner, transfer create/list/search/paging/print flows, history view and 390 px layout; zero browser errors.
- `tests/browser/feedback-attendance-materials.mjs`: **PASS**. Verified daily evaluation/homework/report navigation, material create/edit/reload/delete and attendance save/reload; zero page or console errors.

Local screenshots (PNG files are ignored by the repository's existing `*.png` rule):

- [Saved center settings and logo](center-settings.png)
- [Printed invoice with EasyUp branding](printed-invoice.png)
- [Finance dashboard loading state](finance-transfer/dashboard-crm-loading.png)
- [Attendance screen](feedback-attendance/training-daily-evaluation-v2-screen.png)
- [Homework screen](feedback-attendance/training-homework-screen.png)
- [Daily evaluation report](feedback-attendance/report-training-daily-evaluation-index-screen.png)

## ORCA audit and role research status

- The requested orchestration check returned `No messages`.
- The prior ORCA conversation was recoverable as session `ca6900c0-22d6-4b2e-b181-a3255b6f6f2a`. Its latest recorded progress was 136 routes with 272 local desktop/mobile captures and 111 table-column comparisons matching the demo. That did not establish full screen, action, CRUD or role parity; some remaining routes had no comparable table, one demo route returned 500, and the timetable fixture differed in available rooms. The conversation then failed to resume because ORCA could not find its saved conversation.
- Teacher and parent demo login attempts using the supplied accounts failed with the demo's generic login error. No demo CRUD was performed. The provided Drive video showed a black player; Google reported the file as 3.5 GB and warned that it could not scan it, so its contents remain unreviewed.
- In this local codebase the `users.role` database constraint includes `TEACHER` and `STUDENT` but not `PARENT`; parent records exist, but a parent login/portal flow is not established here. Teacher workflows exist. This is a concrete parity gap to resolve after demo access is available; no parent scope or data access was inferred.

## Release boundary

This focused check closes the branding-on-invoice verification and validates the dashboard loading-state change. It does not close the app-wide demo parity goal. The local source change has not been deployed to the VPS; the available ORCA terminal inventory contains no connected VPS shell, and the deployment instructions require a separate SSH release step after `main`. Do not read this report as a claim of complete production deployment or 100% parity.
