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

Demo row data was not retained. This verifies the listed route behaviors and structure; it does not establish exact populated-record semantics, responsive parity, role parity, or all class CRUD flows. Those remain open in the parity matrix.
