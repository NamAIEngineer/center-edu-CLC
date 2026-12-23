# Class schedule when room and Ca học catalogs are empty — 2026-12-23

## Status

Status: LIVE_PASS — create and edit work locally with empty catalogs, and the deployed read-only edit screen was confirmed live on owned QA data. This slice does not close full demo parity or the whole-app audit.

## Finding

- **FACT:** The live EasyUp API previously returned zero active `session_slots` and zero active `classrooms` during the read-only check recorded in the whole-app acceptance ledger.
- **FACT:** The class wizard offered no direct weekday/time schedule when the active session-slot catalog was empty, and it offered no room-name field when the room catalog was empty.
- **FACT:** The service already accepts a weekly weekday/time and a text room label without inventing a configured slot or room ID.
- **INFERENCE:** A direct weekday/time and room-name fallback lets staff schedule a class before an administrator finishes catalog setup while keeping configured dropdowns available when records exist.

## Changes

- Keep `Ca học` dropdowns when active configured slots exist; use a weekday dropdown and native time controls when the active slot catalog is empty.
- Keep configured room dropdowns when room records exist; expose a room-name input when the catalog has no record and the session has no saved room ID. Existing inactive room IDs remain represented so edits do not silently discard their identity.
- Share the same schedule-row behavior between class creation and schedule editing. Required labels now show one asterisk and weekday/slot/teacher controls carry native required semantics.
- Extend the browser workflow to emulate empty room and slot catalogs on create and edit, verify IDs are not fabricated, save named manual rooms and verify the saved timetable sessions.

## Verification

- `python3 -m unittest tests.test_class_weekly_slots tests.test_training_timetable_lane tests.test_session_slot_weekdays tests.test_enrollment -v` — **PASS, 23/23**.
- `CENTER_EDU_VISUAL_CAPTURE_DIR=docs/qa/class-empty-slot-fallback-20261223/screenshots node tests/browser/customer-feedback-class-flow.mjs` — **PASS** using the test's disposable SQLite database. It verified two weekday/time/teacher entries, manually named rooms, five generated sessions, reopen/edit of the same class with empty catalog reads, changed future schedule, and the existing roster, syllabus, lesson-action and timetable workflows. Test teardown removes the database and sidecars.
- `python3 -m py_compile app.py`, `node --check static/modules/training_routes.js`, `node --check tests/browser/customer-feedback-class-flow.mjs`, and `git diff --check` — **PASS**.
- Captured and visually inspected the mobile create and edit states at 390 px: [`class-schedule-manual-fallback-mobile.png`](screenshots/class-schedule-manual-fallback-mobile.png) and [`class-schedule-manual-edit-mobile.png`](screenshots/class-schedule-manual-edit-mobile.png). Both fit the viewport with no horizontal overflow.

## Live release check

- **FACT:** Commit `f2cb7a1b2144b56167dcb465a2aa86354d0ee041` is on `main` and was deployed by the existing release owner. The owner reported backup integrity PASS with mode `0600`, rollback target present, active service, internal/public health PASS, and no business-data writes or DB restore.
- **FACT:** Independent HTTPS checks returned `200` and `ok: true`; the live `/modules/training_routes.js` SHA-256 `0221b93133cc6108dae34dad2095dc838402d01098d9ba2f02a08a467405257c` matches the deployed asset.
- **FACT:** Authenticated read-only browser check confirmed the owned synthetic class `QA-LIVE-WIZARD-20261223-01`, 0 active slots, 0 active rooms, and two manual weekday/time/room entries on its edit screen. At 390 px, document width stayed 390; there were 0 page/API errors and 0 POST/PUT/PATCH/DELETE requests after login. No class edit was submitted.
- Live per-session screenshots with teacher fields masked: [`qa-class-schedule-edit-session-1-mobile.png`](screenshots/live/qa-class-schedule-edit-session-1-mobile.png) and [`qa-class-schedule-edit-session-2-mobile.png`](screenshots/live/qa-class-schedule-edit-session-2-mobile.png).

## Limits

- **UNKNOWN:** Exact demo behavior for a center with no configured rooms/slots was not observed. The fallback is validated against the existing service contract and the demo's visible two-day schedule pattern; it does not claim exact parity for the demo's other class fields or assistant-teacher behavior.

Status: LIVE_PASS
