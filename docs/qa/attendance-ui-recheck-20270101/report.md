# Attendance screen recheck — 2027-01-01

## Scope

This is one tested slice of the active EasyUp whole-app audit. The work covers the teacher attendance screen, its class/session selection, arrival and departure state readback, save feedback, teacher scope, history filters, and narrow-screen layout. It does not close the wider training, finance, CRM, app-management, teacher/parent, or whole-app parity goals.

## Changes

- The attendance screen keeps class status, class, and scheduled session as the three primary selectors. Session choices now identify their session number, date, time, and room and submit the selected session's date.
- The roster exposes a per-student edit action and a bulk action. Each student must have an arrival status before saving; homework and notes are edited in the same dialog. Save shows progress and reports partial completion if an API request fails.
- Departure status and the latest attendance/departure timestamp are read from the existing attendance record and shown in the arrival roster. The departure workflow remains available in its existing tab.
- Attendance history and its filters are collapsed under “Lịch sử điểm danh,” so they do not compete with the active session roster.
- Mobile roster fields use labeled stacked cards. The dialog remains bounded and scrollable on narrow viewports.

## Proof

- `python3 -m unittest tests.test_feedback_attendance_materials -v` — **8/8 passed**, including additive migration, legacy attendance writes, departure persistence, assigned-teacher scope, and student denial.
- `CENTER_EDU_VISUAL_CAPTURE_DIR=/private/tmp/easyup-attendance-session-20270101-turn3 node tests/browser/attendance-session-teacher-workflow.mjs` — **passed**. It checked class and session selection, teacher and staff-teacher scope, CRM and cross-class denial, arrival/homework/departure save and reload, history filtering, Vietnamese recovery, and a 390px roster.
- `CENTER_EDU_VISUAL_CAPTURE_DIR=/private/tmp/easyup-attendance-departure-20270101-turn3 node tests/browser/attendance-departure-workflow.mjs` — **passed**. It checked arrival, departure, update, loading feedback, reload persistence, mobile rendering, and no browser page errors.
- `node --check static/modules/training_routes.js`, `python3 -m py_compile app.py`, and `git diff --check` — passed.
- Six synthetic-data screenshots were visually reviewed: [arrival roster](screenshots/arrival-roster.png), [departure shown on arrival](screenshots/departure-state-on-arrival.png), [mobile arrival roster](screenshots/mobile-arrival-roster.png), [mobile arrival edit dialog](screenshots/mobile-arrival-dialog.png), [departure dialog](screenshots/departure-dialog.png), and [mobile departure list](screenshots/mobile-departure-list.png). The mobile dialog stays inside the 390×844 viewport, keeps its sticky actions visible, and allows its form content to scroll.

## Limits

These runs used disposable local SQLite databases and synthetic students; they did not write to the workspace, demo, or production database. A fresh populated demo action-by-action comparison was not performed in this slice, so exact demo parity remains **open**. The long table at 390px is scrollable within its card; the screenshot shows the first columns and a clipped next column until horizontal scrolling. This slice has not yet been committed, published, deployed, or independently verified live.
