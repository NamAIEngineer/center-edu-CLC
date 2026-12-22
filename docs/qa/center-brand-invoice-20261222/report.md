# EasyUp branding, invoice and focused regression QA — 2026-12-22

## Customer request

Verify EasyUp English center details and logo on the app and printed invoices. Continue the previously requested demo parity and teacher/parent role research without modifying demo or workspace data.

## Production read-only check

- `GET /api/health` returned `ok` from `https://easyupenglish.edu.vn`.
- `GET /api/brand` returned the requested center name, address, hotline and `https://www.easyupenglish.edu.vn`; a PNG logo is present.
- The live marketing site's footer currently shows `Số 175 Vĩnh Ngọc, Vĩnh Thanh, Đông Anh, Hà Nội`, which differs from the invoice address supplied in chat (`175 Ngọc chi, Vĩnh Thanh, Hà Nội`). The app remains configured with the explicit address supplied for the invoice; the website text may be stale.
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
- Teacher and parent demo login attempts using the supplied accounts failed with the demo's generic login error. No demo CRUD was performed. The Drive video is playable in the browser despite the earlier black-preview observation; read-only samples at 08:03, 29:49, 34:56, 45:04, 1:05:03 and 1:10:39 show CRM, finance, course-material, daily-evaluation and leave screens. Those samples do not show teacher or parent login/portal screens. Demo screenshots were not retained.
- Public reference only: [CO Teacher on Google Play](https://play.google.com/store/apps/details?hl=en&id=vn.omt.centeronline.teacher) lists teacher classes, attendance, lesson evaluation, tests, lesson content, student information, leave/substitution requests, communication, timetable and notifications. [CenterOnline for Parents on Google Play](https://play.google.com/store/apps/details?hl=vi&id=vn.omt.centeronline) describes learning updates and center notices. The [provider role page](https://center.edu.vn/details/32/vai-tro-cua-centeronline-doi-voi-giao-vien-phu-huynh-cua-trung-tam) adds parent views for attendance/progress, communication, class activities/photos/lessons, absence requests and support. These are public product descriptions, not observed demo screens.
- At this point in the audit, before the parent-portal follow-up below, a parent login/portal flow was not established. The later local parent portal closes that implementation gap but does not prove demo role parity; messaging, absence requests and support flows remain open. No parent scope or data access was inferred from rejected demo logins.

## Release boundary

Commits `4518b994b103f7f810dbb9e18a0b4abd5cae39ed` and `f5dabac1cf98c7bd668b26ff191892fad022e9d0` are pushed to `origin/main`. This focused check closes branding-on-invoice verification and validates the local dashboard loading-state and Sale finance-action changes; it does not close the app-wide demo parity goal.

Production still serves a different `/modules/finance_dashboard.js` (live SHA-256 `8888db1642d0f6a1a797732bcd2c1c2324264e8519c54526d069e4a1b6aeb07b`; tested source SHA-256 `5dbc81a97b329e7132a2c32a85d702d93d7c2831f95185d591922a1025aa33f8`). Public `/app.js` SHA-256 is `3805c41931a6b297da0a1683a0e5502c49e39044a10b62903ee7296e3fdfec28`, while release `static/app.js` is `e8cbb565da7f0ee87ea034d532757194d8f5cc52c2dc98e3d9fe3199bdf4cabb`; the loading indicator and Sale contract visibility fix are **not live**. Public `/api/health` and the requested brand fields/logo remain present. `gh run list --branch main` returned no runs. ORCA has only a connected local terminal, and a non-interactive SSH key check was rejected with `Permission denied (publickey,password)`. No production database was opened or changed. Do not read this report as a claim of complete production deployment or 100% parity.

## Sale contract UI authorization follow-up — 2026-12-22

- A Sale-only staff member could open the `/sale/contract` create form even though the API correctly rejected contract writes. The form then showed promotion options as disabled, which made the role boundary confusing.
- The UI now shows contract write actions only to Admin and staff with **Quản lý tài chính**. Sale retains read access to the contract list and filters, as selected; the server still rejects a direct create request with HTTP 403.
- `tests/browser/finance-contract-filters.mjs` passed against a disposable local SQLite DB. It verifies finance filtering, Sale read access, absence of the create button, and 403 on direct write. Full Python suite passed **447/447** after the UI change. The screenshot is [Sale contract read-only view](sale-contract-read-only.png).
- The workspace and demo databases were not used. This correction is verified locally; its production delivery remains subject to the release boundary above.

## Current production read-only comparison — 2026-12-22

- `https://easyupenglish.edu.vn/api/health` returned HTTP 200 with `ok: true`.
- `https://easyupenglish.edu.vn/api/brand` returned the requested center name, address, hotline, website, and a nonempty PNG logo.
- Current `origin/main` is `c9e7d7a`. SHA-256 comparison shows production is behind for the main app assets:

| Asset | Production SHA-256 | Current `main` SHA-256 | Match |
|---|---|---|---|
| `/app.js` | `3805c41931a6b297da0a1683a0e5502c49e39044a10b62903ee7296e3fdfec28` | `1b5148eed0297ef972fadb25b2ed4db688a6621b0798d6854fd1acfd402f1c13` | No |
| `/modules/finance_dashboard.js` | `8888db1642d0f6a1a797732bcd2c1c2324264e8519c54526d069e4a1b6aeb07b` | `5dbc81a97b329e7132a2c32a85d702d93d7c2831f95185d591922a1025aa33f8` | No |
| `/modules/training_routes.js` | `5d1ed4248082e194efd8004aac7680d69dc3e36770ef55231e9d2ab1d763f7c5` | `a4a123f51858ef4c4e234ee9af93c5568cadd9bdbd4043adbbef95f8a8e17a1f` | No |

- The current ORCA terminal inventory has no connected VPS terminal; the live Center EDU terminal is on the local host. No production write or database action was made. Deployment remains unverified because this session has no authenticated VPS channel.

## Additional class and role QA — 2026-12-22

- Class-list pagination already worked at 10 rows per page. The browser audit found the pager buttons lacked accessible names and a current-page marker. Commit `56b4e14` adds Vietnamese accessible labels and `aria-current`, with a local Playwright test for the demo-observed columns, page 1/page 2, search/detail, empty state, reload, and pager accessibility. The local test and `python3 test_all.py` passed; the full suite counted 447 tests. Synthetic screenshots are under [`../class-list-pagination-20261222/`](../class-list-pagination-20261222/).
- Six local teacher browser workflows passed on disposable databases: timetable/CSV, assigned-session attendance, daily evaluation and publish lock, homework/student submission and grading, material CRUD, and account administration. The fresh audit and 35 synthetic screenshots are under [`../teacher-role-browser-20261222/`](../teacher-role-browser-20261222/). This proves local workflows, not exact demo role UI parity.
- Parent portal follow-up: a local read-only, child-scoped portal is now implemented and tested on disposable SQLite. The demo parent login was previously rejected, so exact role parity is still unknown; messaging and absence requests remain open. See [`../parent-portal-20261222/report.md`](../parent-portal-20261222/report.md) and the role row in [`../../parity/MATRIX.csv`](../../parity/MATRIX.csv).
- The timetable code fix `7ed41f9` and refreshed release-status reports have been pushed to `main`. Production health returns HTTP 200, but public `training_routes.js` is SHA-256 `5d1ed4248082e194efd8004aac7680d69dc3e36770ef55231e9d2ab1d763f7c5`, while the `main` asset is `22d8c4653c746a5415c06aa4fe7c6bda794f07f55af7c7f4fee39334b090e4d4`. The new fix is not live. `gh run list --branch main` is empty; ORCA only sees the local host and no VPS terminal, and no macOS Terminal app is currently running.


## Parent portal release check — 2026-12-22

- Parent portal commit `c5936ca` is now on `origin/main`. Production `/api/health` returns HTTP 200, while `/modules/parent_portal.js` returns HTTP 404, confirming the VPS is not yet running this commit.
- The public checks did not access or change the production database. Deployment remains pending an authenticated VPS connection; no deploy workflow is configured in this repository.

## Current release-state recheck after CRM and role QA — 2026-12-22

- GitHub `main` was confirmed at `ca27ca8` before this report-only correction; it includes date-input fix `0c9ac3e` and the later QA evidence commits. The remote main SHA was read back after each push.
- Production still returns HTTP 200 from `/api/health` and the requested EasyUp center details plus a PNG from `/api/brand`.
- Production `/app.js` SHA-256 remains `3805c41931a6b297da0a1683a0e5502c49e39044a10b62903ee7296e3fdfec28`; current `main` `static/app.js` is `498f58579d94d5831e402b1b652eebeeb200352e8e6b3182c1b4c3b7e04c2944`. `/modules/parent_portal.js` returns HTTP 404. The pushed code is not live.
- Key-only SSH remains unavailable (`Permission denied (publickey,password)`), `ssh-agent` cannot be opened, and ORCA reports no VPS terminal. The GitHub repository has no workflow or run configured for deployment. Public checks were GET-only; the production database was not opened or modified.
