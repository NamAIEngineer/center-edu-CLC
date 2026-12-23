# Class schedule and per-session teacher parity — 2026-12-23

## Status

Status: PASS_LOCAL — create and edit persist configured `Ca học`, rooms and distinct teachers for each weekly session; teacher read scope is verified in the disposable local database. This report covers local evidence only; publication and live status are tracked in the whole-app acceptance ledger and release receipt.

## Scope and source evidence

- Demo entry point: `https://demo.center.edu.vn/training/class/create`, observed in the isolated demo admin profile documented in [`../class-demo-audit-20261223/report.md`](../class-demo-audit-20261223/report.md).
- Demo showed a required `Ca học`, `Phòng học` and `Giáo viên` for each schedule entry, plus optional `Trợ giảng`.
- Before this change, local weekly cards collected weekday, free-form times and room; class-level `teacher_id` was copied to every generated timetable session. Existing local tables already had `session_slots` and nullable `timetable_sessions.session_slot_id` / `teacher_id`.

## Changes

- The create and edit screens now offer configured `Ca học` options per weekly lesson, alongside room and required teacher selects. Selecting a class-level teacher seeds untouched lesson assignments; staff can assign a different teacher to either lesson.
- The API derives each selected slot’s time from its saved configuration, rejects a weekday that the slot does not support, and saves `session_slot_id` and per-session `teacher_id` on every recurring row. Older manual weekday/time API payloads remain supported.
- Session teachers can read their assigned session and its class-day roster. A teacher assigned to another session in that class is denied that session’s detail. Class owners retain their existing access. No migration or changes to any persisted business database were made.
- Existing configured session-slot catalog access now permits branch managers to read slots for class scheduling; slot writes remain limited to admin/staff.

## Verification

- `python3 -m unittest tests.test_class_weekly_slots tests.test_training_timetable_lane tests.test_session_slot_weekdays tests.test_enrollment -v` — PASS, 23/23.
- `node tests/browser/customer-feedback-class-flow.mjs` with a disposable SQLite database and Playwright — PASS. It created four synthetic session slots and two synthetic teacher users, verified two weekly entries, a teacher-per-entry change, missing-teacher validation, saved slot/teacher IDs, class roster flow, reload, edit to different configured slots, per-session teacher persistence, and the existing reschedule/cancel/replace behavior. The test database and accounts were temporary and removed by test teardown.
- `python3 -m py_compile app.py`, `node --check static/modules/training_routes.js`, `node --check tests/browser/customer-feedback-class-flow.mjs`, and `git diff --check` — PASS.
- Screenshots captured from the local disposable app at 390 px and 1440 px: [`class-schedule-mobile.png`](screenshots/final/class-schedule-mobile.png), [`class-schedule.png`](screenshots/final/class-schedule.png), and [`class-edit-mobile.png`](screenshots/final/class-edit-mobile.png). The mobile screenshots show the configured slot and teacher dropdowns; the Playwright test verifies no horizontal overflow.
- Demo synthetic QA class `QA-CLASS-AUDIT-20261223-01` was removed and exact-code search returned no rows. No live demo user, learner, teacher, class or financial record was modified after cleanup.

## Limits and follow-up

- **UNKNOWN:** Demo save/reload of the schedule rows and optional assistant assignment were not tested. No real demo teacher was assigned to a QA class. Local timetable has no assistant-teacher field, so this report does not claim assistant parity.
- The local screenshots are QA artifacts in the workspace; the repository ignore rules exclude generated screenshot directories from source publication.
- The full EasyUp goal remains open: continue the admissions/CRM, learner/class, training, financial/reporting, role, print branding, teacher/parent, responsive, loading and motion audit.

Status: PASS_LOCAL
