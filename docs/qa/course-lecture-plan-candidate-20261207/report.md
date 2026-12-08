# Course curriculum and lesson-plan workflow QA

Date: 2026-12-07

## Scope and safety

Added candidate lesson-plan CRUD linked to saved `course_syllabus_sessions`, then wired the course list to the same dedicated navigation steps visible in the demo. The existing `course_syllabus_sessions` and `course_syllabus_documents` tables and their data were preserved; plan storage is additive. Tests used disposable SQLite databases and removed them during teardown. The demo reference was read-only. No workspace database, demo database, production service, or network write was used. No push or deployment was performed.

## Candidate flow implemented and verified

1. `/training/course` → click the course name.
2. `/training/course/curriculum/info/:id` → select one of four tabs: `Chương trình học`, `Bộ kỹ năng`, `Bài kiểm tra`, `Danh sách lớp`.
3. `Giáo án` → `/training/course/curriculum/lecture/:id`.
4. Search the lesson-plan table; view, create/edit, download an attachment, and delete a saved plan; reload and confirm the edit persists.

The dedicated route has a course-aware breadcrumb, course title, course tabs, `Chương trình học` return action, and a full-width table. Rows are present for each saved syllabus session, with columns `No.`, `Tên bài giảng`, `Nội dung`, `Bài tập`, `Trang/thiết bị`, `File bài giảng`, and `Hành động`. The browser flow created a course, lesson and syllabus PDF, opened the dedicated lesson-plan route, created a plan and lesson attachment, edited it, downloaded both files, reloaded, verified edited values, and deleted the plan while preserving the linked syllabus lesson.

At 390 px, the navigation wraps, toolbar remains usable, and the wide lesson table has an explicit horizontal-scroll hint and bounded scroller. The edit form's attachment checkbox is aligned with its label.

## API and permission checks

- Lesson content, homework, equipment, attachment metadata and bytes are persisted separately from syllabus rows/documents.
- Attachment allowlist: PDF, DOCX, PPTX, XLSX, PNG, JPG, JPEG, WEBP; maximum file size is 5 MiB and the file signature is checked. The bounded JSON request ceiling allows a base64-encoded 5 MiB file plus fields. Exact 5 MiB is accepted; 5 MiB + 1 byte returns 413.
- CRUD writes and audit records share one transaction; an audit failure rolls back create/update/delete.
- An assigned teacher and enrolled student can read only accessible course plans/files; unassigned actors receive 404. Mutations are limited to authorized training writers. Sale-only staff, branch managers and teachers without course access are denied.
- Deleting a syllabus session with a linked plan returns 409. Removing the plan permits session deletion. Existing syllabus document data remained readable after plan CRUD and service restart.

The attendance route was also wired to the updated contract: its roster request includes the selected `session_date`; the roster sends the canonical `homework_status`; and the attendance log filter sends `homework_status` to the API. The homework filter query builder and the disposable arrival/departure browser flow passed.

## Demo comparison

The reference is `demo-reference-read-only.png`; the read-only demo edit form is `demo-edit-form-read-only.png`.

Matches observed in the reference:

- Dedicated path from the course list through `Chương trình học` to a course-specific `Giáo án` page.
- Four course tabs in the observed order.
- Course-specific lesson-plan title and breadcrumb trail.
- Search field, `Chương trình học` return action, `Tài liệu` when a syllabus document exists, `Tải lên`, `Excel`, and the observed lesson-plan column labels.

Remaining differences from the captured demo:

- The demo screenshot showed rows 1–4; the candidate creates rows only for persisted syllabus sessions. It does not synthesize placeholder rows from `sessions_count`, because the plan API links to real saved syllabus sessions.
- Candidate adds a `Thêm giáo án` shortcut and explicit text actions (`Xem`, `Sửa`, `Xóa`, and attachment download); the captured demo exposed view/edit icon actions. The added actions provide direct CRUD and attachment handling in the candidate.
- Follow-up status 2026-12-08: the candidate's earlier CSV export was replaced with the same Excel-readable HTML `.xls` behavior used by the demo. See [the export follow-up QA](../lesson-plan-excel-export-20261208/report.md).
- Candidate's edit/create form is a modal with plain text areas. The demo edit capture shows an inline form with a rich-text content toolbar. Field semantics are present, but the editor interaction is not pixel- or control-level identical.
- Candidate's toolbar `Tải lên` uploads the course syllabus document; lesson-specific files are selected in the lesson-plan editor. The reference capture does not establish whether its toolbar upload has the same storage association.

After the comparison, the candidate table was updated with visible cell borders and consistent padding. The A9 browser CRUD/reload/download/delete flow was rerun on a disposable production-bootstrap database; it passed and the refreshed desktop screenshot now shows each column boundary. The export and rich-text editor differences remain open.

The two repository Nginx templates now allow 8 MiB requests so the API's maximum 5 MiB file (up to 7,100,000 bytes of JSON) can traverse the proxy. A static regression test checks both templates and keeps their limits aligned. The attachment API tests pass, including exact-limit acceptance and over-limit rejection. Nginx is not installed in this local environment, so `nginx -t` and the active VPS configuration remain unverified.

These are the known parity gaps from the reviewed screenshots; this report does not claim full app or full demo parity.

## Test commands and results

```text
python3 -m unittest tests.test_feedback_attendance_materials tests.test_course_lecture_plan_candidate tests.test_course_syllabus_feedback -v
node --input-type=module -e 'import assert from "node:assert/strict"; import { attendanceQueryFromControls } from "./static/modules/training_routes.js"; const values = { attendance_status: "PRESENT", attendance_class: "7", attendance_session: "2026-12-08", attendance_homework: "PARTIAL" }; const query = attendanceQueryFromControls({ querySelector: selector => ({ value: values[selector.match(/name="([^"]+)/)?.[1]] || "" }) }); assert.equal(query, "status=PRESENT&class_id=7&date_from=2026-12-08&date_to=2026-12-08&homework_status=PARTIAL");'
CENTER_EDU_VISUAL_CAPTURE_DIR=docs/qa/attendance-departure-20261207 node tests/browser/attendance-departure-workflow.mjs
node --check static/modules/training_routes.js
node --check static/app.js
node --check tests/browser/course-lecture-plan-candidate.mjs
python3 -m py_compile app.py tests/test_course_lecture_plan_candidate.py
git diff --check -- static/modules/training_routes.js static/app.js tests/test_course_lecture_plan_candidate.py tests/browser/course-lecture-plan-candidate.mjs docs/qa/course-lecture-plan-candidate-20261207/report.md
```

Results: **15 focused Python tests passed** (attendance/migration, candidate lecture plans, and syllabus). After the final UI edits, the parent independently reported **391/391 full candidate Python tests passed**. The candidate browser CRUD/edit/download/reload/delete flow passed on loopback with a temporary SQLite database. The attendance arrival/departure browser flow passed and reported no browser errors. The direct attendance query assertion, JavaScript syntax checks, Python compilation, and diff whitespace check passed. Screenshot files are local QA artifacts and are ignored by Git.

## Candidate screenshots

- Demo lesson-plan reference: [demo-reference-read-only.png](demo-reference-read-only.png)
- Demo edit-form reference: [demo-edit-form-read-only.png](demo-edit-form-read-only.png)
- Candidate list before create: [lesson-plan-before-create.png](lesson-plan-before-create.png)
- Candidate create form: [lesson-plan-create-form.png](lesson-plan-create-form.png)
- Candidate list after create: [lesson-plan-after-create.png](lesson-plan-after-create.png)
- Candidate edit form: [lesson-plan-edit-form.png](lesson-plan-edit-form.png)
- Candidate desktop after edit/reload (1440 px): [lesson-plan-after-edit-reload.png](lesson-plan-after-edit-reload.png)
- Candidate mobile after reload (390 px): [lesson-plan-mobile.png](lesson-plan-mobile.png)

Attendance browser screenshots are in `docs/qa/attendance-departure-20261207/`.
