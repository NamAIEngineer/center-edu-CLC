# Course lesson editor parity and release evidence — 2026-12-09

## Scope

This release slice covers the course lesson editor route and its file attachments. It does not close the app-wide screen, CRUD, role, and visual-parity audit.

## Demo comparison

- Compared the live demo route `https://demo.center.edu.vn/training/course/curriculum/edit-lecture/41510/1908466` for synthetic course `AUDIT-1208-REF-24` with the local route on a disposable SQLite database.
- The demo editor is a dedicated page with course title, `Chương trình học` and `Bài giảng` tabs, lesson selector, lesson title, rich text fields, equipment, an upload row, add/remove file controls, and save. The local route now follows that page flow, puts the curriculum tabs beside the course heading on desktop, and stacks the controls on mobile.
- The demo `Thêm` control was clicked only to inspect its unsaved UI behavior. The page was reloaded afterward to discard the unsaved row. No demo form was submitted and no demo database data was changed.
- Material remaining UI difference: the demo uses CKEditor; the local app uses its existing accessible, sanitized rich text editor and its own toolbar. The tested formatting and attachment behavior works, but the toolbar is not pixel-identical.

## Changes

- Registered `/training/course/curriculum/edit-lecture/:courseId/:lectureId` for direct create/edit links and refreshes.
- Added multiple attachment rows with `Upload`, `Thêm`, and per-file `Xóa`; list rows expose an individual download action for every file.
- Added a normalized attachment table and an idempotent backfill from the former single-file columns. Existing single-file API behavior and download URLs remain compatible.
- The API verifies attachment IDs belong to the edited lecture, validates file type/signature, caps a lesson at 20 files and 5 MiB total, and applies attachment changes transactionally with the lesson update.
- Browser coverage creates a lesson with two files, verifies reload persistence and separate downloads, removes one file while editing, reloads again, verifies the removal, and checks the 390 px layout.

## Verification

- `python3 -m unittest tests.test_course_lecture_plan_candidate -v`: **10 passed**.
- `python3 -m unittest tests.evidence.test_W1_training_routes -v`: **6 passed**.
- `python3 test_all.py`: **437 passed** (110 root, 299 `tests/`, 28 `modules/tests/`).
- `node --check` for the route module and browser workflow, `python3 -m py_compile` for the changed Python files, and `git diff --check`: passed.
- All automated API/CRUD tests used temporary databases. Workspace and demo database files were not opened for writes.

## Screenshots

- [Live demo reference editor](screenshots/demo-reference.png)
- [Local create form](screenshots/local-create-form.png)
- [Local edit form with two attachments](screenshots/local-edit-multiple-files.png)
- [Local list with both attachments](screenshots/local-list-multiple-files.png)
- [Local mobile edit form](screenshots/local-edit-mobile.png)

## Release boundary

Production deployment verification is recorded in `../production-deploy-20261209/report.md` after the tested commit is pushed and switched. The production database must be backed up through SQLite's online backup API and checked for preserved existing rows after restart. This release is an incremental course-workflow fix; the remaining app-wide audit continues.
