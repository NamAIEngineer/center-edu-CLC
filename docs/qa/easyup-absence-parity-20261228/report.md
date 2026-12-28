# EasyUp — Xin nghỉ parity follow-up

## Reference behavior checked

The authenticated demo’s Xin nghỉ table showed scheduled class occurrences within the request’s date range, including the class/course, actual start and end times, weekday and date. It also showed the person and time for the reason and latest status, plus a file picker in the comment cell. The demo was read only during this slice; no demo records were created or changed.

## Local changes

- Project `Buổi nghỉ` from non-cancelled `timetable_sessions` in the selected inclusive date range. Keep the previous class/date summary when a legacy record has no scheduled occurrence.
- Project the record creator/time and latest status and comment actor/time from `generated_screen_records` and `audit_events`.
- Add a visible `Chọn tệp` control and persist one comment attachment in a dedicated SQLite table. The existing safe file validator limits attachments to PDF, DOCX, PPTX, XLSX, PNG, JPG or WEBP up to 5 MiB.
- Keep comment, audit event and attachment writes in one transaction. If file storage fails, roll back the comment and version update.
- Require the user to be allowed to view the absence record before returning its attachment. Teacher reads remain class scoped; student reads remain tied to their own student record.
- Fix a browser regression’s timing: wait for the curriculum tab content after the URL changes before asserting its tab set.

## Verification

- `test_training_absence_role_workflow` — **4/4 PASS** on disposable local SQLite, including real scheduled sessions, cancellation filtering, creator/status metadata, attachment upload/download, MIME mismatch rejection, rollback on storage failure, and manager/teacher/student scope.
- Related shared upload regression command covering `test_training_absence_role_workflow`, `test_course_lecture_import`, `test_course_lecture_plan_candidate`, `test_course_syllabus_feedback`, `test_homework_session_workflow`, and `test_nginx_upload_size` — **27/27 PASS**. After adding the student-owned attachment assertions, the absence module was rerun and remained **4/4 PASS**.
- Browser flow captured creation, approval, comment plus upload, download, history, teacher-scoped view and 390 px responsive behavior. Screens were visually reviewed.
- `python3 -m py_compile app.py tests/test_training_absence_role_workflow.py`, `node --check static/modules/training_routes.js`, and `node --check tests/browser/training-absence-role-workflow.mjs` — PASS.

## Screenshots

- [Request list with real timetable occurrence and creator](screenshots/admin-absence-list-linked-labels.png)
- [Request after comment attachment upload and download](screenshots/admin-absence-with-attachment.png)
- [Status/comment history with attached file](screenshots/manager-absence-history-modal.png)
- [Teacher view at 390 px](screenshots/sale-teacher-mobile-scoped-list.png)
- [New request form](screenshots/admin-absence-create-form.png)
- [Created request after reload](screenshots/admin-absence-after-save.png)

## Release boundary

This report covers one local slice of the larger whole-app goal. It does not establish production deployment or live behavior. Logo and invoice print setup, teacher and parent parity, remaining app menus and role CRUD, and their post-release live checks remain open. Local test data was confined to disposable SQLite files; the workspace database and demo data were not touched.
