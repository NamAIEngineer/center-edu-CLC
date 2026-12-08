# Center EDU — classroom identity and timetable parity

Date: 2026-12-08
Candidate base: `origin/main` at `0a464510`
Scope: fix room identity loss when two classroom records have the same visible name; keep the demo read-only.

## Observed mismatch

The live demo timetable displays separate room columns for separate room records that share a name. The local build previously identified a room by its text label, so same-named rooms collapsed into one column, could not be filtered independently, and could not be checked for overlap by stable identity. Class creation and schedule editing also offered free-text room values rather than selecting a catalog record.

The demo was inspected read-only. No class, room, student, or timetable record was created, edited, or deleted in the demo.

## Change

- Added an additive nullable `classroom_id` reference to timetable sessions. Existing text-only rows are preserved; no room names or bookings are rewritten during migration.
- Class creation, recurring schedule edits, single-session edits, additions, and replacements now save the selected room ID and current display name.
- Two different room IDs can share a label without becoming the same room. Overlap checks use IDs when both bookings have them and conservatively compare saved labels for legacy records.
- The timetable matrix and room filter use room IDs, retain separate same-name rooms, and identify duplicate choices by room code (or record ID when no code exists).
- Room deletion remains blocked while a class, ID-bound session, or legacy text-only session references it.

## Verification

- `test_training_timetable_lane.py`: **7/7 passed**, including duplicate-name create/edit/filter/reschedule/delete protection and additive migration of legacy rows.
- `test_class_weekly_schedule_feedback.py`: **8/8 passed**, including recurring schedule validation, role check and restart persistence.
- Full Python suites on this candidate: **414/414 passed** (`110` root, `276` in `tests/`, `28` in `modules/tests/`).
- Browser workflow on disposable SQLite: **PASS**. Opened the class wizard from the class list; selected two differently coded rooms with the same visible name; created the class and roster; edited the recurring schedule; checked room placements across both stored lesson weeks; and exercised syllabus, reschedule, cancel and replacement. Browser console/page errors: **0**.
- A seven-room fixture (including the duplicate-name pair) renders **9 headers**, matching the demo's observed two fixed columns plus seven room columns; the duplicate rooms stay separate and are individually identified by room code.
- Cross-module Teacher regression `attendance-session-teacher-workflow.mjs`: **PASS**. The assigned teacher marked the assigned session, filtered homework, recorded student departure, and was denied attendance writes outside the teacher's assigned date; class-teacher access still worked.
- Whole-app first-action route smoke on a separate empty disposable database: **137/137 routes**, **108** empty screens with a working entry action, and **0 page errors**. It did not measure viewport overflow.
- Python compilation, JavaScript syntax checks and `git diff --check`: **PASS**.
- All CRUD verification used an isolated temporary SQLite database that the browser test removes at exit. The workspace database and demo database were not used.

## Screenshots

Synthetic local browser captures (no real student data):

- [Two weekly room choices](screenshots/class-schedule.png)
- [Edited class schedule](screenshots/class-edit.png)
- [Class after save](screenshots/class-list-after-save.png)
- [Saved class roster](screenshots/class-roster-after-save.png)
- [Same-name rooms kept in separate timetable columns](screenshots/timetable-duplicate-room-identities.png)
- Teacher scope: [assigned session roster](screenshots/teacher-role/01-session-teacher-roster.png), [saved attendance](screenshots/teacher-role/02-session-teacher-saved.png), [homework after reload](screenshots/teacher-role/03-homework-filter-after-reload.png), [departure selection](screenshots/teacher-role/04-departure-assigned-session.png), [departure saved](screenshots/teacher-role/05-departure-saved.png), and [unassigned date denied](screenshots/teacher-role/06-unassigned-date-denied.png).

The local screenshots are captured from synthetic fixtures. Demo screenshots are kept outside the repository because the demo contains real account data.

## Release status and limits

The live demo remained read-only. The code and browser CRUD checks above used synthetic local SQLite data and the screenshots above.

This slice was deployed to EasyUp production on 2026-12-08 from `origin/main` at `b88a382d30a75835ad3dd93b9c10f775ef141716`. Before the release switch, the VPS pointed at `0a464510a30bd249069041e5d8883cdde7866fdb`. An online backup of the existing production database was created at `/var/lib/center-edu/backups/center-edu.sqlite3.before-b88a382.20261208T045417Z.bak`; it is mode `0600` and passed `PRAGMA integrity_check` (`ok`). The production database was preserved, not cleared or seeded.

After the switch, `/srv/center-edu/current` resolved to the new release, `center-edu.service` was active, and both loopback and public HTTPS `/api/health` returned `ok`. The additive migration was observed in the production schema (`timetable_sessions.classroom_id` exists). Public assets match the deployed release: `/app.js` `7dfd88b52364bcdd5950cee3e717892b8d8150e0d3599717a3e39d32846b7368`, `/app.css` `23a858112968b3c063ec3aab6dec7789f098a89666118f719bc894a5dddaee2b`, and `/modules/training_routes.js` `7398b274e435e37a5b86ae7a5e69ab51d8f86e33681af86153d7daead92794b8`; each public hash matches the local release asset. The rollback target remains release `0a464510a30bd249069041e5d8883cdde7866fdb`.

Production verification covered release identity, migration presence, health, and served assets. CRUD scenarios used synthetic local data; no test class or student was written to the production database. This report proves the room-identity and class-schedule slice only. It does not claim full app or every-role parity. Other route-level and role-level acceptance items remain in the broader release audit.
