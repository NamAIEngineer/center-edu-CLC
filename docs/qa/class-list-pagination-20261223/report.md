# Class status filter refresh follow-up — 2026-12-23

## Finding and fix

The class list's multi-select status control dispatched its change correctly, but each change called the full-screen renderer. That replaced the filter strip while the user was still working in its menu, closing the menu and detaching the active checkbox. A second status change could time out or require the user to reopen the filter.

The class list now replaces only its table during filter refreshes, so the selected filters remain mounted while the table shows loading, success, or error state. After each status checkbox change, the menu closes and focus returns to its trigger, matching the interaction observed in the demo. A user can reopen it to make the next selection.

## Verification

- `node --check static/modules/training_routes.js` and `node --check tests/browser/class-list-pagination.mjs` — **PASS**.
- `node tests/browser/class-list-pagination.mjs` — **PASS** on a disposable SQLite fixture. It checks pagination, search, empty state, reload, class detail and course actions, then selects `Chưa học`, confirms the menu closes, reopens it, and unselects `Đang học`. Only the planned test class remains in the table, and there are zero page errors.
- `python3 test_all.py` — **455/455 PASS** (110 root, 317 under `tests/`, 28 under `modules/tests/`) on the preceding class-list change, before this small menu-close/focus follow-up. The focused browser test and syntax checks above passed after the follow-up.
- `tests/browser/class-list-pagination.mjs` captures synthetic QA states and removes its temporary database and sidecars in `finally`.

## Screenshot

- [Status filter closes after each change and shows the planned class](screenshots/class-list-multi-status-filter.png)

The demo's exact multi-select status semantics and broader populated-row/role parity remain unverified. No demo or production data was written.

## Release and live verification

- Commit `d27bf72577279de0da74b01987927a53759ac7a4` is on `origin/main`; the sole release agent confirmed it deployed from prior `43378ddfa8792eb7a14f6d2e15d5f57815838556` with an integrity-checked online backup and rollback target.
- Independent public `/api/health` returned HTTP 200 with `ok: true`; served `/modules/training_routes.js` SHA-256 `46e2803b31c84c0ee8779b1dc6414260c6240d772e885dff396ae1b498c18696` matches the candidate.
- Independent live UI check: selecting `Chưa học` closed the status menu, returned focus to the trigger and showed 3 matching class rows. Selecting `Tất cả` restored the initial filter state. No business data was changed; live class/teacher rows and screenshots were not retained.
- Demo multi-status union/intersection semantics and broader populated-row/role parity remain UNKNOWN.

## Authenticated demo filter check — 2026-12-23 (read-only)

- Opened `/training/class` in the existing authenticated CenterOnline demo profile. The page loaded without an auth redirect; the first page showed 10 rows and the list summary showed 29 classes. No row values were retained.
- The class-status control exposes `Tất cả`, `Chưa học`, `Đang học`, `Sắp kết thúc`, `Đã xong`, `Bị hủy`, and `Chưa có lịch học`. The separate student-status control was `Đang học` throughout.
- With the demo data and that student-status filter: `Tất cả` showed 29 classes; adding `Chưa học` while `Tất cả` stayed selected still showed 29; deselecting `Tất cả` left `Chưa học` and showed 0; selecting only `Đang học` showed 9. Adding/removing status choices caused the dropdown to close after each choice. The filter was restored to `Tất cả` before leaving the page.
- This gives a live reference for the choices, close/reopen interaction and data state, but it cannot establish the intended union/intersection rule for `Chưa học` because the current filtered dataset returned no matching class. The continuation aligned local menu closing/focus behavior with the demo and verified it with a disposable browser run. No demo data was written.
- The demo table contains live class/teacher information, so no demo screenshot or row values were saved. No demo CRUD or business-data write occurred. `TRN-001` remains `IN_PROGRESS` for exact semantics, complete row parity, mobile and role coverage.

## Current-source class-list recheck — 2027-01-02

- **SOURCE:** Runtime files were at `e0647e7f835a31110819324b418d7c9ceca23e86`; the browser test ran with the fixture/capture-timing updates in this change. No production runtime file changed.
- **FACT (LOCAL BROWSER):** `CENTER_EDU_VISUAL_CAPTURE_DIR=/private/tmp/easyup-class-list-pagination-20270102-final node tests/browser/class-list-pagination.mjs` passed. It covered the ten-column class list, progress/status, pagination, search/no-match, reload, multi-status menu close/focus, class detail, and all four course links. The first attempt failed before reaching the UI because the synthetic course omitted the now-required daily-evaluation value; the test fixture was corrected to use the existing valid `Đánh giá chuẩn` value.
- **FACT (SCREENSHOT STABILITY):** The first mobile capture landed at the first frame of the route-enter animation (`#screen` opacity 0). The test helper now waits for finite running animations before saving a screenshot. The final `class-list-status-progress.png` and `class-list-mobile.png` captures were visually reviewed; the desktop progress/table and mobile filters/list/pager are fully rendered, and the page remains within 390 px.
- **LIMIT:** The local flow uses a disposable SQLite database and cleaned it up. The demo's exact multi-status union/intersection semantics, populated row parity, and role coverage remain open; no demo or production data was written.

## Mobile class-list scrolling and keyboard recheck — 2027-01-02

- **CHANGE:** At mobile widths the class table now explains horizontal swipe and keyboard navigation. Its scroll container is a labeled, focusable region linked to the help text. The ArrowLeft/ArrowRight/Home/End behavior uses the existing training timetable keyboard-scroll helper.
- **FACT (LOCAL BROWSER):** `CENTER_EDU_VISUAL_CAPTURE_DIR=/private/tmp/easyup-class-list-pagination-20270102-final5 node tests/browser/class-list-pagination.mjs` passed with assertions for bounded 390 px and 768 px pages, table-only horizontal overflow, visible mobile/tablet help, region name/description, and ArrowRight/End/Home movement. It also rechecked pagination, filters, search/empty state, reload, class detail and course links.
- **FACT (CROSS-ROUTE REGRESSION):** `tests/browser/teacher-timetable.mjs` passed on a disposable production-bootstrap SQLite server: **390 px** page width, **669 px** inner timetable overflow, visible hint, keyboard movement in both directions, Sunday reachable with End, Home reset, CSV and reload persistence. The isolated server and database were removed after the run.
- **FACT (API REGRESSION):** `python3 -m unittest tests.test_training_timetable_lane -v` passed **9/9**; Node syntax checks passed for the training module and class-list browser test.
- **FACT (VISUAL):** Reviewed `/private/tmp/easyup-class-list-pagination-20270102-final5/class-list-mobile.png` and `class-list-status-progress.png`; the mobile hint is readable above the horizontally scrollable table and the desktop status/progress table remains unchanged.
- **LIMIT:** Demo multi-status semantics and exact populated-row/role parity remain open; no demo or production data was written.

## Release and independent public check — 2027-01-02

- **SOURCE / RELEASE:** Exact tested commit `5854207f42a610a0e98eaf24d84b4ae76f32ebfd` is on `origin/main` and the release owner confirms the live pointer matches. The owner reports an active service, internal/public health success, and `/training/class` HTTP 200.
- **DATABASE BOUNDARY (OWNER RECEIPT):** The pre-release SQLite backup passed integrity and is mode `0600`; its SHA-256 is `c57cdc016d55429970ce217bd4db5626dc1ba41fb9667b99bbc7316ea959a330`. The DB path stayed unchanged, its integrity passed after release, all 88 common table row counts were unchanged, and no migration ran.
- **INDEPENDENT PUBLIC GET:** `/api/health` returned HTTP 200 with `ok=true`; `/api/brand` returned the requested EasyUp name, address, hotline, website and a PNG logo; `/training/class` returned HTTP 200. Served `modules/training_routes.js` SHA-256 `5e900602e659429d307f842f7071c0ee4d6b5cedfce113b55d4ada1a59853ab7` matches the release owner's value.
- **LIMIT:** These public GETs verify the deployed asset and brand metadata, not an authenticated production browser action. The browser access host was unavailable, so no teacher/parent credentials were entered and live filter interaction was not verified. Exact demo filter and role parity remain open.
- **FULL-SUITE REGRESSION:** `python3 test_all.py` passed **557/557** on `5854207` (110 root, 398 `tests/`, 49 `modules/tests/`). The suite regenerated tracked historical invoice, lesson-plan, CRM and attendance images/PDFs; all changed tracked artifacts were restored afterward. Final worktree is clean and `git diff --check` passes.

## Class detail actions at mobile and tablet widths — 2027-01-02

- **FINDING:** The earlier 390 px capture showed six class lifecycle actions and four course links squeezed into narrow flex columns. Their labels were difficult to scan and their touch areas were below a comfortable size.
- **CHANGE:** The lifecycle actions are now a labeled `group`; both lifecycle actions and course links become a two-column layout through 800 px, with wrapping labels, 44 px minimum button height and a subtle border/background so the controls read as buttons. Desktop keeps the existing inline layout.
- **LOCAL BROWSER:** `CENTER_EDU_VISUAL_CAPTURE_DIR=/private/tmp/easyup-class-detail-actions-20270102-final3 node tests/browser/class-list-pagination.mjs` passed. It asserted no document overflow and two columns with 44 px buttons at 360, 390, 430, 640, 768 and 800 px, then focused the “Bài kiểm tra” button and activated it with Enter. The test also reran class list filters, pagination, search/no-match, reload and course routes on disposable SQLite.
- **VISUAL:** Reviewed [mobile 390 px screenshot](screenshots/class-detail-actions-mobile-20270102.png) and [tablet 768 px screenshot](screenshots/class-detail-actions-tablet-20270102.png); action labels are separated into readable rows and remain in the page viewport.
- **LIMIT AT CANDIDATE TIME:** No demo, workspace or production DB was changed. Main publication and live verification were still pending when this entry was written; the release and live follow-up below supersedes that state. Demo business-step parity and whole-app role coverage remain open.

## Release and fresh live check after 5766538 — 2027-01-02

- **RELEASE OWNER:** Deployed exact tested commit `5766538754ed30d3fb71f80693291c5c636f0c76` from `5854207f42a610a0e98eaf24d84b4ae76f32ebfd`. The service is active, internal/public health is HTTP 200, and `/training/class` returns HTTP 200. The pre-release backup `/var/lib/center-edu-backups/pre-5766538754ed30d3fb71f80693291c5c636f0c76-20270102.sqlite3` passed integrity, mode `0600`, SHA-256 `255e8969527d2e323d507b9795b7e9e397bd300801650af88dbad0fa67894bbf`. Live DB path is unchanged; post-release integrity passed, all 88 common table row counts are unchanged, and no migration ran.
- **INDEPENDENT PUBLIC GET:** `/api/health`, `/app.js`, `/app.css`, `/training/class`, and `/api/brand` all returned HTTP 200. `/app.js` SHA-256 `e028b83045a969d3603e9b49379d2a880b9128aa6b934775e9fe2bf7965411db` and `/app.css` SHA-256 `9af8f4acbd1ab9f2b5b26feae407c627dd4625d759eb02ef6c67b461f2742dc9` match this exact checkout. The nested brand response contains the EasyUp name, address, hotline, HTTPS website, and PNG logo.
- **AUTHENTICATED LIVE UI (READ-ONLY):** Admin login succeeded in the isolated ORCA browser. On the existing `QA EasyUp LIVE01 Branch` class fixture, the class detail exposed the named “Thao tác lớp học” group. At 390 px the document width was 390 px; the group rendered two columns and all six lifecycle buttons measured 165 × 44 px. “Học viên” opened `/training/class/student/list/7`, which showed one QA learner. No live record was created, edited, closed or deleted.
- **SCREENSHOT:** The [fresh live 390 px class-detail screenshot](screenshots/class-detail-actions-live-after-5766538-390.png) was captured and visually reviewed. It shows the action group and the four course links without horizontal page overflow.
- **FULL-SUITE REGRESSION:** `python3 test_all.py` passed **557/557** on the deployed commit: 110 tests at the repository root, 398 under `tests/`, and 49 under `modules/tests/`. The runner rewrote 24 tracked QA image/PDF artifacts; those generated changes were restored after the run. The new live screenshot is the only staged binary artifact.
- **OPEN SCOPE:** This release verifies the class-detail responsive action surface and public deployment. Demo-specific class workflow parity, all other P0/in-progress matrix rows, teacher/parent authenticated parity, the remaining role/action matrix, finance flows, and whole-app acceptance remain open.
