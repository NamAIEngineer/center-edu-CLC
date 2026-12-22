# Class list browser verification — 2026-12-22

## Result

- The local `/training/class` table matches the observed demo column labels and shows 10 records per page.
- A disposable Playwright run passed page 1/page 2, search, class detail disclosure, no-match state, clearing the search, reload persistence, and accessible pager labels/current-page state. No browser page errors were recorded.
- The run exposed unlabeled pager controls. The class-table pager now exposes Vietnamese accessible names for previous/next/page buttons and marks the current page with `aria-current="page"`.
- Local screenshots were visually reviewed and saved under [`screenshots/`](screenshots/).

## Test

```sh
node --check static/modules/training_routes.js
CENTER_EDU_VISUAL_CAPTURE_DIR=/tmp/center-edu-class-list-pagination-20261222 \
node tests/browser/class-list-pagination.mjs
```

```text
PASS class list: demo column layout, 10-row pagination, search, detail, no-match, clear, and reload persistence
```

The full Python suite also passed with `python3 test_all.py`: 110 root tests, 309 tests under `tests/`, and 28 module tests (**447 passed**). `node --check` passed for both the class renderer and browser test, and `git diff --check` passed.

The browser test creates its own temporary SQLite database, seeds 12 synthetic classes, and removes the database and sidecars on exit. It does not use the workspace, demo, or production database.

## Reference comparison and screenshots

The authenticated demo route `/training/class` was inspected read-only. Its visible table has the same 10 column labels as the local route, with 10 rows and page controls. The local captured states are:

- [`Page 1`](screenshots/class-list-page-1.png) — 10 of 12 synthetic records.
- [`Page 2`](screenshots/class-list-page-2.png) — remaining two records.
- [`Search and detail`](screenshots/class-list-search-detail.png) — one matching record and expanded class detail.
- [`No match`](screenshots/class-list-no-match.png) — empty result without stale pagination.

Demo row data was not copied into the repository. This verifies the listed route behaviors and structure; it does not establish exact populated-record semantics, responsive parity, role parity, or all class CRUD flows. Those remain open in the parity matrix.

## Follow-up: demo class-name navigation — 2026-12-22

- A fresh read-only inspection of the authenticated demo confirmed that each class name is an anchor to `/training/class/detail/<class-id>`. The demo list has no visible page-title row above its status summary. Its viewport screenshot was inspected but not added to the repository; no demo row contents were copied into source or QA artifacts.
- The local class name now links to the existing detail route and keeps normal browser link behavior for modified clicks. The route keeps an `h1` for assistive technology while clipping it visually, matching the demo's visible layout.
- The browser test now verifies the link target and click-through, the hidden heading styles, and the populated list at a 390 px viewport. The mobile page has no document-level horizontal overflow.
- Fresh local screenshots: [`class-list-name-link.png`](screenshots/class-list-name-link.png), [`class-detail-opened-from-name.png`](screenshots/class-detail-opened-from-name.png), and [`class-list-mobile.png`](screenshots/class-list-mobile.png). They use synthetic QA classes in an isolated SQLite fixture.

Follow-up verification: `node tests/browser/class-list-pagination.mjs` **PASS**; `node --check static/modules/training_routes.js` and the browser test **PASS**; `git diff --check` **PASS**. On the unchanged `a2ae03d` baseline, `python3 test_all.py` passed **453/453** (110 root, 315 under `tests/`, 28 under `modules/tests/`). The class-link change is JavaScript-only and was verified by the focused browser test.

## Publication status

- Commit `56b4e14` is on `origin/main`; the `main` class renderer SHA-256 is `0dc94fe89b58e09dc1a35154a887d1e040a41cbe9107c79d6e28b5ed1edc08ec`.
- Production `/api/health` returned HTTP 200, but public `/modules/training_routes.js` is still `5d1ed4248082e194efd8004aac7680d69dc3e36770ef55231e9d2ab1d763f7c5`, so this fix is not live. `gh run list --branch main` returned no workflow runs, and no VPS terminal is connected in the current ORCA session.
- No production database operation was performed.

### Current follow-up release state

- `origin/main` was rechecked at `a2ae03dd3a29fea6f79ef75fbd42a440cf6831a3` before this UI change. The class-name-link fix is on candidate branch `codex/class-list-detail-link-20261222`; it has not been pushed yet.
- The ORCA handoff assigns VPS cutover to the separate `easyup-vps-release` agent. The code/test owner will send it the tested commit and evidence after publication; no parallel VPS change is being made here.

## Follow-up: populated status/progress cells — 2026-12-23

- A fresh read-only snapshot of the demo class table confirmed the same ten column labels. In the “Đã học/Số buổi” column, visible rows show a class status label followed by its completed/total session count.
- The local renderer previously showed only the ratio. It now shows the class status first (for example “Đang học” or “Chưa học”) and keeps the session count and progress bar. The class status filter also has an explicit “Tất cả” choice so an all-status list does not still display an “Đang học” chip.
- `CENTER_EDU_VISUAL_CAPTURE_DIR=/tmp/easyup-class-list-status-20261223 node tests/browser/class-list-pagination.mjs` — **PASS** against an isolated temporary SQLite DB. The run checks demo headers, open and planned row labels with `0/12` progress, all-state filter label, pagination, search, no-match, reload, class detail and four course links; it also checks the 390 px layout and zero page errors. The database and sidecars are deleted in the test `finally` block.
- Inspected synthetic desktop evidence: [status and progress cell](../class-list-pagination-20261223/screenshots/class-list-status-progress.png). No demo row data or screenshot is stored.
- The demo’s status-filter semantics, full populated row parity, all remaining role behavior and broader class CRUD parity remain open.
