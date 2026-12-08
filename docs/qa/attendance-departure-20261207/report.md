# Attendance departure workflow QA

Original run: 2026-12-07; browser rerun: 2026-12-08
Scope: mark a student as having left after their attendance-in record is PRESENT or LATE; verify role, class and session boundaries.  
Environment: disposable local SQLite database for code/browser tests; the reference demo was inspected and changed only through its visible UI.

## Implementation

- Added an additive migration for departure status, actor and timestamp on attendance records.
- Added role and scope checks for ADMIN, STAFF with training permission, and the assigned TEACHER. STUDENT is denied.
- The screen requires a class and session, lists only active enrolled students already marked PRESENT or LATE, and records UNKNOWN or RETURNED against that exact class/session/student tuple.
- Changing arrival to ABSENT or EXCUSED clears the departure marker. Cancelled sessions and students without an eligible arrival cannot be marked as returned.
- Added the `Điểm danh về` route alongside the existing `Điểm danh đến` screen.

## Verification

- Focused API, migration and permission tests: 12 passed.
- Full Python regression suite: 384/384 passed (root 110, `tests/` 246, `modules/tests/` 28), using a disposable database directory.
- `tests/browser/attendance-departure-workflow.mjs`: PASS. It marked arrival, selected the class and session, saved `Học sinh đã về`, verified persistence after reload, changed it back to `Chưa xác định`, and checked mobile layout and browser errors.
- `tests/browser/empty-state-coverage.mjs`: PASS, 137/137 routes; 105 empty screens had a working first action; 0 page errors.
- `py_compile`, Node syntax checks and `git diff --check`: PASS.

## Screenshot evidence

- `screenshots/01-arrival-saved.png`
- `screenshots/02-departure-roster.png`
- `screenshots/03-departure-dialog.png`
- `screenshots/04-saving-departure.png`
- `screenshots/05-departure-saved.png`
- `screenshots/06-departure-mobile.png`

## Demo comparison and cleanup

- The demo has separate arrival/departure tabs and uses a class selector, session selector and a status dialog; the local screen follows that observed sequence.
- The authorized QA student `QA-DEP-20261207-01` was deleted through the demo's visible student menu and then verified absent by searching its exact code.
- The QA class `QA-DEP-20261207` remains in the demo. Its visible class actions include schedule, curriculum, skills, tests, roster, trial students, timetable, close and cancel; no delete action is available in the UI. No API or database write was used to bypass that UI limitation. Its remaining record is test-only and contains no student after the authorized student deletion.
- The demo student search emitted `ReferenceError: table_hidden is not defined` while refreshing the list; search still returned the exact QA row before deletion and zero rows afterward. This is an observed demo-side error, not evidence about the local implementation.

## Limits

The original 2026-12-07 run did not establish production deployment or full-app parity. The 2026-12-08 release rerun below records the currently verified production state.

## 2026-12-08 release rerun

- `tests/browser/attendance-departure-workflow.mjs`: **PASS** on a fresh temporary SQLite database. It saved arrival, selected a class and session, saved departure, reloaded to verify the returned status, and checked the mobile screen with zero browser errors.
- Production code release `106f6cd7ac383a43d162d2d094fd4e0b64fd8be6` already contains this workflow and is active. Public health returned HTTP 200. This rerun made no runtime changes and created no production rows.
- The demo was not modified in this rerun. Fresh demo screenshots were not taken; the visual comparison above is the earlier recorded read-only observation.

New screenshots from the rerun:

- [Arrival saved](../attendance-departure-20261208/screenshots/01-arrival-saved.png)
- [Departure roster](../attendance-departure-20261208/screenshots/02-departure-roster.png)
- [Departure status dialog](../attendance-departure-20261208/screenshots/03-departure-dialog.png)
- [Saving state](../attendance-departure-20261208/screenshots/04-saving-departure.png)
- [Departure saved](../attendance-departure-20261208/screenshots/05-departure-saved.png)
- [Mobile departure screen](../attendance-departure-20261208/screenshots/06-departure-mobile.png)
