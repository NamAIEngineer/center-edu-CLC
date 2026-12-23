# A14 multi-teacher interval and note QA — 2026-12-24

## Result

**LOCAL_PASS (bounded).** The local class wizard, class schedule editor and timetable session editor save and reload multiple teacher assignments, per-teacher time intervals and notes on disposable SQLite. Exact demo save/reload behavior and authenticated production form behavior remain **UNKNOWN**; this report does not claim whole-app parity.

## Changes reviewed

- Weekly class slots and existing timetable sessions persist normalized primary/assistant assignments with individual start/end times and notes. Existing single-teacher and assistant columns remain as compatibility projections; startup migration adds the new table and idempotently backfills legacy assignments.
- Class creation/edit and direct timetable editing expose add/remove primary and assistant assignments. UI validation checks required primary teachers, valid intervals inside the lesson, duplicate overlap for the same teacher and note limits. Server validation remains authoritative for role, active account, branch/entity scope, same-person assignment and schedule conflicts.
- Teacher-scoped class, session, roster, course, attendance, evaluation, test, homework and reporting queries include persisted session assignments. Per-teacher hours use the assigned interval rather than the whole lesson interval.
- Root cause fixed: weekly-slot validation returned internal `position` metadata which the class workflow sent back into the stricter per-session assignment validator. The workflow now removes that internal-only field at the boundary.

## Verification

- Focused regression command: `python3 -m unittest tests.test_class_weekly_slots tests.test_training_supervision tests.test_training_timetable_lane tests.evidence.test_W4_report_training_teacher -v` — **46/46 PASS**.
- Full suite: `python3 test_all.py` under a wrapper that set `CENTER_EDU_DB` and `CENTER_EDU_TEST_SCREENSHOT_DIR` to a fresh `TemporaryDirectory` — **477/477 PASS**: root **110**, `tests/` **339**, `modules/tests/` **28**. Exit code 0; the disposable database directory was removed at process exit.
- Browser: `tests/browser/customer-feedback-class-flow.mjs` — **PASS**. Created a two-weekday class schedule with separate primary teachers, individual intervals/notes and an assistant; saved, reloaded and edited the schedule; exercised roster, syllabus and session history actions; browser console stayed clean.
- Browser: `tests/browser/timetable-session-teacher-edit.mjs` — **PASS**. Edited three assignments and a note, saved and reloaded to confirm identities, intervals and notes; at 390 px scrolled to the final Save control; no browser errors.
- All writes above used test-owned temporary SQLite. This continuation made no demo or production business-data writes and did not touch the workspace database.

## Demo comparison and limits

- **DEMO_OBSERVED (recorded earlier):** the reference wizard supports multiple configured weekday/time entries, with one required teacher and one optional assistant on each schedule entry. The earlier QA run did not save these assignments because its isolated demo profile had no QA-only teacher available. See [`class-demo-audit-20261223`](../../class-demo-audit-20261223/report.md).
- **UNKNOWN:** whether the demo persists assistant changes and per-teacher intervals/notes through later screens; no real teacher was assigned to a demo QA class. No demo record was changed during this continuation.
- **UNKNOWN:** authenticated production create/edit and teacher-role views after release. Local screenshots use the disposable `Center EDU` QA tenant and do not verify the EasyUp production header or print branding.
- Full CRM, finance/debt/report, menu/role, teacher/parent parity, print-brand and all-screen responsive/motion acceptance remain open in the whole-app checkpoint.

## Screenshots

- [`class-schedule.png`](../screenshots/class-weekly-multi-teacher-20261224/class-schedule.png) — desktop weekly schedule with multiple assignments and per-teacher intervals/notes.
- [`class-schedule-mobile.png`](../screenshots/class-weekly-multi-teacher-20261224/class-schedule-mobile.png) — responsive two-weekday schedule form.
- [`03-timetable-edit-teacher-after-reload.png`](../screenshots/timetable-multi-teacher-20261224/03-timetable-edit-teacher-after-reload.png) — saved assignment identities, intervals and notes after reload.
- [`05-timetable-edit-teacher-mobile-bottom-390.png`](../screenshots/timetable-multi-teacher-20261224/05-timetable-edit-teacher-mobile-bottom-390.png) — mobile edit modal scrolled to the available Save control.

## Release state

- Verified base before this local diff: `origin/main` / `HEAD` `18b70fdae736af23732637b1b5f4c60471b61c25`.
- This follow-up code is still uncommitted and not on `main`; it has not been handed to or deployed by the release owner. Publish only this tested slice after an explicit diff and staging check, then request owner deployment and independently verify the exact deployed SHA and live actions.

Status: LOCAL_PASS / DEMO_AND_LIVE_UNKNOWN / WHOLE_APP_OPEN
