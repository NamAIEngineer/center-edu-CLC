# Timetable session edit parity — 2026-12-23

**Status: LOCAL_PASS_DEMO_PARTIAL.** The local single-primary-teacher edit is verified; full demo assignment parity remains open.

## Demo evidence

- Opened `https://demo.center.edu.vn/training/timetable` in the existing isolated authenticated QA profile; the route returned HTTP 200.
- Opened one visible session's `Sửa` dialog. The form labels are `Buổi học`, `Phòng học`, `Chọn ngày`, `Chọn ca học`, `Giáo viên`, `Trợ giảng`, and `Ghi chú`.
- The demo form can show multiple teacher rows with separate time ranges and notes, plus assistant rows.
- Screenshot: [`demo-timetable-edit.png`](screenshots/demo-timetable-edit.png). It is cropped to the dialog. No save/cancel mutation was submitted; the dialog was dismissed with Escape.
- No demo timetable, teacher, assistant, attendance, or student record was changed.

## Local source evidence

- `static/app.js::timetableEditModal` now renders the current teacher for users who can update training data, loads active teachers, keeps an already assigned inactive teacher visible, and submits `teacher_id` with the other session fields.
- `CenterEduService.update_timetable` preserves the current teacher when an edit omits `teacher_id`; accepts clear/reassign only for ADMIN or training-authorized STAFF; checks teacher existence/activity and tenant scope; and uses the selected teacher for the existing timetable conflict check.
- The service rejects teacher self-reassignment and blocks Sale-only STAFF. It preserves an unchanged inactive historical teacher, rejects assigning a newly inactive teacher, and rejects a teacher mapped to another tenant.
- The local schema still models one `teacher_id` per session. It does not model the demo's multiple teacher intervals, assistants, or assignment notes; these remain explicit parity gaps.

## Local verification

- `python3 -m unittest tests.test_training_timetable_lane tests.test_timetable_teacher_edit_browser -v` — **9/9 PASS**.
- `python3 -m unittest tests.test_class_weekly_slots -v` — **10/10 PASS**.
- `python3 -m unittest tests.test_teacher_admin_actions -v` — **4/4 PASS**.
- `python3 -m unittest tests.test_feedback_attendance_materials -v` — **8/8 PASS**.
- The disposable-browser flow created a QA branch, two synthetic teachers, a course, class and timetable session; changed the session's primary teacher through the visible edit dialog; saved; reloaded; confirmed the API projection and reopened selector retained the new value. The temporary SQLite DB was deleted by test teardown.
- Screenshots: [`01-timetable-edit-teacher-before.png`](screenshots/local/01-timetable-edit-teacher-before.png), [`02-timetable-edit-teacher-selected.png`](screenshots/local/02-timetable-edit-teacher-selected.png), [`03-timetable-edit-teacher-after-reload.png`](screenshots/local/03-timetable-edit-teacher-after-reload.png), and [`04-timetable-edit-teacher-mobile-390.png`](screenshots/local/04-timetable-edit-teacher-mobile-390.png). The 390 px check confirmed the modal and teacher selector fit the viewport. Screenshots show only locally generated synthetic records.
- Python compilation, JavaScript syntax checks and `git diff --check` passed in the same patch run. No production or demo record was changed.

## Next action and limit

- Independent review and applicable regression checks are required before publishing this local slice.
- Continue with a domain-model and workflow comparison for multiple teacher intervals, assistants and notes, including create/edit/reload and conflict behavior. Do not claim timetable assignment parity until those paths are verified.

## Evidence labels

- **FACT:** the reference dialog showed one or more main-teacher rows with separate time ranges and notes, plus assistant rows; the local single-teacher browser flow and API/role checks passed as listed above.
- **INFERENCE:** the current `teacher_id` column cannot represent multiple teacher intervals or assistant assignments as the demo form displays them.
- **UNKNOWN:** exact demo save/reload behavior for those assignment rows and any additional role-specific restrictions.

Status: DONE_WITH_CONCERNS
