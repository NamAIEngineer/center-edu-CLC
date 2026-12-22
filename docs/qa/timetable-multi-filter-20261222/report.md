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
- `python3 test_all.py` — **453 passed** in the latest full run (110 root, 315 under `tests/`, 28 under `modules/tests/`).
- `CENTER_EDU_VISUAL_CAPTURE_DIR=/tmp/cedu-timetable-allfilters-20261222 node tests/browser/timetable-matrix-filter-flow.mjs` — **PASS** on a disposable SQLite database. The flow creates a branch, teacher, two courses, two rooms, two classes and four sessions across two weeks; checks week, teacher, course, class, session-number, time-from and time-to filters; selects two weekdays and two rooms; verifies OR/intersection behavior; checks Escape closes the day menu and restores focus; exports `timetable.csv`; and checks a 390px mobile viewport with horizontal overflow contained in the table card. Browser page and console errors: **0**.
- The E2E harness removed its temporary database and server in its cleanup block. It did not contact or modify the live demo or production database.
- Screenshots were visually reviewed and saved in [`screenshots/`](screenshots/): initial week matrix, multiple weekdays, combined weekday/room selection, and mobile matrix.

## Scope and remaining parity

This closes only the multi-select weekday/room mismatch. Timetable response semantics, remaining filters, role actions, and exact private demo data remain unverified. It does not close the full-app parity goal.

## Recheck current main — 2026-12-22

- The first mobile recheck found a timing flaw in the browser harness: it could inspect the sidebar during its 180 ms closing transition. The test now leaves an already-collapsed drawer closed and waits for the transition to finish before measuring the viewport. No timetable or sidebar application code changed.
- Latest run: `CENTER_EDU_VISUAL_CAPTURE_DIR=/tmp/cedu-timetable-allfilters-20261222 node tests/browser/timetable-matrix-filter-flow.mjs` — **PASS**. Week switching, teacher/course/class, session-number, time-from/time-to, multiple weekdays/rooms, OR/intersection, Escape/focus, CSV export, and 390px mobile containment passed with zero page/console errors.
- Fresh screenshots: [week matrix](screenshots/recheck-2026-12-22/01-week-matrix.png), [multiple weekdays](screenshots/recheck-2026-12-22/02-multiple-weekdays.png), [weekday and room filter](screenshots/recheck-2026-12-22/03-weekday-and-room-filter.png), [mobile matrix](screenshots/recheck-2026-12-22/04-mobile-matrix.png), [week switch](screenshots/recheck-2026-12-22/05-week-filter.png), [teacher filter](screenshots/recheck-2026-12-22/06-teacher-filter.png), [course/class filter](screenshots/recheck-2026-12-22/07-course-class-filters.png), and [session/time filter](screenshots/recheck-2026-12-22/08-time-and-session-filters.png).
- The test removed its temporary SQLite directory and server. The workspace, demo, and production databases were not used.
- Local browser interaction proof now covers all visible timetable filters, day/room multi-select, export, and mobile containment. Exact private demo response semantics, teacher workflow parity, and attendance verification remain open under `TRN-005`.
