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

Commits `4518b994b103f7f810dbb9e18a0b4abd5cae39ed` and `f5dabac1cf98c7bd668b26ff191892fad022e9d0` are pushed to `origin/main`. This focused check closes branding-on-invoice verification and validates the local dashboard loading-state and Sale finance-action changes; it does not close the app-wide demo parity goal.

Production still serves a different `/modules/finance_dashboard.js` (live SHA-256 `8888db1642d0f6a1a797732bcd2c1c2324264e8519c54526d069e4a1b6aeb07b`; tested source SHA-256 `5dbc81a97b329e7132a2c32a85d702d93d7c2831f95185d591922a1025aa33f8`). Public `/app.js` SHA-256 is `3805c41931a6b297da0a1683a0e5502c49e39044a10b62903ee7296e3fdfec28`, while release `static/app.js` is `e8cbb565da7f0ee87ea034d532757194d8f5cc52c2dc98e3d9fe3199bdf4cabb`; the loading indicator and Sale contract visibility fix are **not live**. Public `/api/health` and the requested brand fields/logo remain present. `gh run list --branch main` returned no runs. ORCA has only a connected local terminal, and a non-interactive SSH key check was rejected with `Permission denied (publickey,password)`. No production database was opened or changed. Do not read this report as a claim of complete production deployment or 100% parity.

## Sale contract UI authorization follow-up — 2026-12-22

- A Sale-only staff member could open the `/sale/contract` create form even though the API correctly rejected contract writes. The form then showed promotion options as disabled, which made the role boundary confusing.
- The UI now shows contract write actions only to Admin and staff with **Quản lý tài chính**. Sale retains read access to the contract list and filters, as selected; the server still rejects a direct create request with HTTP 403.
- `tests/browser/finance-contract-filters.mjs` passed against a disposable local SQLite DB. It verifies finance filtering, Sale read access, absence of the create button, and 403 on direct write. Full Python suite passed **447/447** after the UI change. The screenshot is [Sale contract read-only view](sale-contract-read-only.png).
- The workspace and demo databases were not used. This correction is verified locally; its production delivery remains subject to the release boundary above.
