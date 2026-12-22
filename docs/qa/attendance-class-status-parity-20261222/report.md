# Attendance class status parity — 2026-12-22

## Result

- Local attendance filter behavior: `PASS` for active, completed, and all classes.
- Teacher attendance workflow: `PASS` in an isolated browser test using a disposable SQLite database.
- Demo comparison: `PARTIAL`. The observed demo filter has three controls for class status, class, and session. Its visible result area was blank during the read-only check. Changing the demo status from `Đang học` to `Đã học` changed the available class count from 10 to 15.
- Visual parity: `PARTIAL`. The local route now matches those three filter meanings and updates the roster from the selected class/session, while retaining local attendance history, attendance mark, and homework controls. Those extra controls and panels do not match the captured demo layout exactly.
- Production: not deployed as part of this check.

## Changes

- The top attendance class-status selector now offers `Đang học`, `Đã học`, and `Tất cả`, backed by the same class status values used by the local class list.
- Class and session options are populated from the authorized `/api/classes` and `/api/timetable` responses. Cancelled timetable sessions are omitted.
- Selecting a class or session in the top filter updates the class/date in the roster editor; changing class status refreshes the available classes.
- Attendance mark filtering remains available separately from class study status.

## Browser evidence

Command:

```sh
CENTER_EDU_VISUAL_CAPTURE_DIR=/tmp/center-edu-attendance-parity-20261222 node tests/browser/attendance-session-teacher-workflow.mjs
```

Result:

```text
PASS A10 session teacher can mark only assigned date, homework filter/reload and departure persist; class teacher retains class-wide access
```

The browser test verified:

- Active status excludes a completed class; completed status excludes the active class; all status includes both.
- Cancelled class sessions do not appear in the session selector.
- Top-level class and session selection drives the roster editor.
- A session-assigned teacher saves attendance, homework status, and note; the values remain after reload.
- A session-assigned teacher cannot save attendance for an unassigned date; the API rejects the roster request and the save action stays disabled.
- Class-wide teacher assignment continues to allow the class workflow.
- Departure attendance saves and remains after reload.
- No unexpected API failures or browser errors were observed; one expected forbidden response was the unassigned-date authorization check.

Screenshots from the isolated local test are in `screenshots/`:

- `00-attendance-active-class-filter.png`
- `00-attendance-completed-class-filter.png`
- `01-session-teacher-roster.png`
- `02-session-teacher-saved.png`
- `03-homework-filter-after-reload.png`
- `04-departure-assigned-session.png`
- `05-departure-saved.png`
- `06-unassigned-date-denied.png`

## Test suite

- `node --input-type=module --check < static/modules/training_routes.js` — passed.
- `git diff --check` — passed before adding this report.
- Focused browser workflow above — passed.
- `python3 test_all.py` — passed: 110 root tests, 309 `tests/` tests, and 28 `modules/tests/` tests.
- The browser test removed its temporary SQLite database in its `finally` cleanup. The broad Python suite rewrote existing screenshot fixtures; those known generated changes were restored to their committed versions before this evidence was added.

## Limits

- Demo teacher and parent accounts could not be inspected in this run because the browser access host was unavailable. Previous evidence records one rejected login attempt for each supplied account; role-specific parity remains unverified.
- This evidence covers the attendance route only. It does not establish full-app screen/CRUD parity or release readiness.

## API validation regression follow-up — 2026-12-22

- `test_app.CenterEduApiTests.test_attendance_filter_contract_by_class_status_and_date` now verifies the filtered API result against the stored attendance row.
- The test also verifies that an unsupported attendance mark and an impossible session date each return HTTP 400 with `VALIDATION_ERROR`, and that neither request creates an attendance row.
- Focused command `python3 -m unittest test_app.CenterEduApiTests.test_attendance_filter_contract_by_class_status_and_date -v` passed after these assertions were added.
- This closes the local attendance status/date persistence-validation check. Demo visual parity remains partial, so `TRN-005` stays `IN_PROGRESS`.
