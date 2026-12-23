# Class schedule, per-session teachers and assistants — 2026-12-24 follow-up

## Status

Status: PASS_LOCAL_PARTIAL — create and edit persist configured `Ca học`, rooms, primary teachers and one optional assistant for each weekly session; assigned-teacher read scope is verified in a disposable local database. Demo workflow persistence and exact parity remain unknown. Publication and live status are tracked in the whole-app checkpoint and release receipt.

## Scope and source evidence

- Demo entry point: `https://demo.center.edu.vn/training/class/create`, observed in the isolated demo admin profile documented in [`../class-demo-audit-20261223/report.md`](../class-demo-audit-20261223/report.md).
- Demo showed a required `Ca học`, `Phòng học` and `Giáo viên` for each schedule entry, plus optional `Trợ giảng`.
- Before this change, local weekly cards collected weekday, free-form times and room; class-level `teacher_id` was copied to every generated timetable session. Existing local tables already had `session_slots` and nullable `timetable_sessions.session_slot_id` / `teacher_id`.
- Demo teacher-edit observations also show multiple teacher intervals and notes; this local follow-up does not implement those separate intervals or notes.

## Changes

- The create and edit screens now offer configured `Ca học` options per weekly lesson, alongside room and required teacher selects. Selecting a class-level teacher seeds untouched lesson assignments; staff can assign a different teacher to either lesson.
- The API derives each selected slot’s time from its saved configuration, rejects a weekday that the slot does not support, and saves `session_slot_id` and per-session `teacher_id` on every recurring row. Older manual weekday/time API payloads remain supported.
- Session teachers can read their assigned session and its class-day roster. A teacher assigned to another session in that class is denied that session’s detail. Class owners retain their existing access. No migration or changes to any persisted business database were made.
- Existing configured session-slot catalog access now permits branch managers to read slots for class scheduling; slot writes remain limited to admin/staff.
- Each weekly entry now has an optional assistant-teacher field. The same assistant is persisted on generated sessions and appears in class details, timetable views and the session assignment screen. Assistant access follows the assigned session: an assistant can read that session and its roster, but not another session in the same class.
- Assignment validation checks active teacher identity, role and branch/entity scope; the same person cannot be primary and assistant on one session. Conflict detection covers both roles. Editing a class schedule, shifting class dates, rescheduling, cancelling/restoring and updating one timetable session preserve or validate the assistant assignment.
- The browser UI exposed the assistant select as required even though the reference says it is optional. This stopped the save before the API call. The field is now optional and the browser flow asserts that state.
- Initialization adds `assistant_teacher_id` to older databases and also repairs missing legacy `session_number` and `classroom_id` columns. Migrations remain additive; this run used temporary QA SQLite only.

## Verification

- `python3 -m unittest tests.test_class_weekly_schedule_feedback tests.test_class_weekly_slots tests.test_training_timetable_lane -v` — PASS, 27/27.
- `CENTER_EDU_VISUAL_CAPTURE_DIR=/private/tmp/easyup-assistant-class-audit-20261224-final node tests/browser/customer-feedback-class-flow.mjs` — PASS with disposable SQLite and Playwright. It covered optional assistant selection and omission, API persistence and reload, assistant class/timetable/roster scope, edit, conflict and authorization paths, and reschedule/cancel/restore behavior. Desktop and 390×844 mobile screenshots were captured; the browser asserts no horizontal overflow on create/edit.
- `CENTER_EDU_DB=/private/tmp/easyup-whole-suite-assistant-20261224-r2.sqlite3 python3 test_all.py` — PASS, **473/473** across root, `tests/` and `modules/tests/`, using isolated temporary SQLite.
- `python3 -m py_compile app.py`, `node --check static/modules/training_routes.js`, `node --check tests/browser/customer-feedback-class-flow.mjs`, and `git diff --check` — PASS.
- Screenshots captured and visually checked at 390 px and 1440 px: [`assistant-create-schedule-mobile.png`](screenshots/final/assistant-create-schedule-mobile.png), [`assistant-create-schedule-desktop.png`](screenshots/final/assistant-create-schedule-desktop.png), [`assistant-edit-mobile.png`](screenshots/final/assistant-edit-mobile.png), [`assistant-edit-desktop.png`](screenshots/final/assistant-edit-desktop.png) and [`assistant-schedule-saved-roster.png`](screenshots/final/assistant-schedule-saved-roster.png). Generated PNGs are ignored by Git.
- Demo synthetic QA class `QA-CLASS-AUDIT-20261223-01` was removed and exact-code search returned no rows. No live demo user, learner, teacher, class or financial record was modified after cleanup.

## Limits and follow-up

- **UNKNOWN:** Demo save/reload of schedule rows and assistant assignment were not tested; no demo class or teacher was changed for this follow-up.
- **OPEN:** Demo supports multiple teacher intervals and notes; the local model still provides a single required primary teacher and one optional assistant per weekly session. Teacher-app interaction parity remains unverified.
- The local screenshots are QA artifacts in the workspace; the repository ignore rules exclude generated screenshot directories from source publication.
- The full EasyUp goal remains open: continue the admissions/CRM, learner/class, training, financial/reporting, role, print branding, teacher/parent, responsive, loading and motion audit.

Status: PASS_LOCAL
