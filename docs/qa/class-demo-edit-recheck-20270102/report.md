# Demo class schedule edit and follow-up — 2027-01-02

## Scope

Compared the demo class create, recurring schedule, schedule-update, timetable, and learner follow-up steps with the current local class workflow. All demo writes used one marked QA class. No learner was attached and no workspace or production database was touched.

## Demo observations

- **FACT (CREATE + TWO WEEKLY MEETINGS):** Created `QA Weekly Two Sessions 20270102 01` / `QA-WEEKLY-20270102-01` on course `AA`, starting 05/01/2027, with six sessions. Saved two recurring schedule entries: Tuesday 17:00–19:00 in A01 and Thursday 17:00–19:00 in A02. The class list showed both weekdays and the six-session count.
- **FACT (EDIT PERSISTENCE):** Edited the first weekly entry’s room, submitted the edit, and reloaded the schedule page. The saved room value was visible after reload. Repeating the edit to restore the original room also persisted after reload. This shows the demo backend saves the edit, although the page did not immediately close/refresh the first edit modal; a reload exposed the saved value.
- **FACT (APPLY GENERATED TIMETABLE):** After changing the weekly definition, the demo displayed a warning and required the separate `Cập nhật thời khóa biểu` action. Submitting that action closed the form and removed the warning. The class timetable then showed all six generated meetings on 05, 07, 12, 14, 19, and 21 January 2027, each from 17:00–19:00. The schedule detail retained the two configured weekdays and rooms.
- **FACT (LEARNER FOLLOW-UP):** The class detail has a `Học viên` tab. Its empty state shows `Ghi danh`; opening it displayed fields for learner, start date, session count, whether to apply to future sessions, and note. The modal was canceled without selecting or saving a learner; the roster remained empty.
- **SCREENSHOTS (PRIVATE):** `/Users/nam/.config/center-edu/qa-evidence/20270102/class-weekly-flow/demo-schedule-after-reload.png`, `demo-timetable-after-update.png`, `demo-timetable-after-update-full.png` (full page, 1331×1237), and `demo-student-enrollment-form.png` (files mode 0600).

## Local verification

- **FACT (API):** `python3 -m unittest tests.test_class_weekly_slots tests.test_class_weekly_schedule_feedback tests.test_enrollment tests.test_r19c_class_management -v` — **34/34 passed**.
- **FACT (BROWSER):** `CENTER_EDU_VISUAL_CAPTURE_DIR=/private/tmp/easyup-class-flow-recheck-20270102 node tests/browser/customer-feedback-class-flow.mjs` — **PASS** against the test runner’s disposable SQLite database. It exercised student create/edit/import, validation and retry, class creation with two weekly entries, roster enrollment, reload, edit of future schedule/rooms/teacher assignments, and reschedule/cancel/replacement. The test’s only 503 was deliberate retry coverage.
- **SCREENSHOTS (LOCAL):** Visually reviewed `/private/tmp/easyup-class-flow-recheck-20270102/class-schedule.png`, `class-students-step.png`, `class-edit.png`, and the remaining flow captures in the same directory.

## Differences and open items

- The demo uses a separate post-create `Học viên` tab and an explicit `Cập nhật thời khóa biểu` step after changing recurring schedule entries. EasyUp’s local class editor combines both weekly entries and the effective date into one form, then refreshes the class detail on successful save. It avoids leaving a stale edit form, and the current browser test verifies the edited schedule is fetched after save.
- The local class wizard/roster and this demo pass now cover create, two weekly meetings, edit, timetable generation, and learner-entry navigation. Exact role-by-role demo permissions, learner enrollment persistence on demo, and the rest of whole-app parity remain open.
- The synthetic demo class is still present while waiting for action-time confirmation to delete this exact class. No delete request has been sent.

## Status

`TRN-006` is **LOCAL_PASS + DEMO_CREATE/EDIT/TIMETABLE_PASS + DEMO_LEARNER_ENTRY_UI_PASS** for this single Admin QA class. Demo learner-enrollment persistence and class role/access boundaries remain unknown. Whole-app acceptance remains **IN_PROGRESS**. This is a documentation/evidence update; no runtime deployment is applicable.
