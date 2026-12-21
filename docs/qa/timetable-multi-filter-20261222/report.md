# Timetable multi-filter parity slice — 2026-12-22

## Finding

The demo timetable exposes multi-select filters for weekdays and classrooms. The current `main` implementation only matched one weekday and did not filter the matrix by selected room. This left a visible and functional gap in the timetable screen.

## Change

- The local weekday and room controls now use accessible checkbox dropdowns and allow multiple selections.
- Selected weekdays are combined with OR semantics; selected rooms are combined with OR semantics. When both filters are used, a session must match a selected weekday and a selected room.
- Room matching uses classroom IDs when available and preserves unlinked legacy room names without conflating them with rooms that have IDs.
- The hidden multi-select controls remain the selected-value source for the matrix filter; opening/closing, keyboard Escape, labels, and mobile sizing are handled by the same control renderer.

## Verification

- `PYTHONPATH=. python3 tests/test_training_timetable_lane.py` — **7 passed**.
- `PYTHONPATH=. python3 tests/test_training_backlog_regressions.py` — **5 passed**.
- `python3 test_all.py` — **447 passed** (110 root, 309 under `tests/`, 28 under `modules/tests/`).
- `CENTER_EDU_VISUAL_CAPTURE_DIR=/tmp/cedu-main-timetable-qa-20261222 node tests/browser/timetable-matrix-filter-flow.mjs` — **PASS** on a disposable SQLite database. The flow creates two rooms, two classes and three timetable sessions; selects two weekdays and two rooms; verifies OR/intersection behavior; checks Escape closes the day menu and restores focus; filters to one room; exports `timetable.csv`; and checks a 390px mobile viewport with horizontal overflow contained in the table card. Browser page and console errors: **0**.
- The E2E harness removed its temporary database and server in its cleanup block. It did not contact or modify the live demo or production database.
- Screenshots were visually reviewed and saved in [`screenshots/`](screenshots/): initial week matrix, multiple weekdays, combined weekday/room selection, and mobile matrix.

## Scope and remaining parity

This closes only the multi-select weekday/room mismatch. Timetable response semantics, remaining filters, role actions, and exact private demo data remain unverified. It does not close the full-app parity goal.
