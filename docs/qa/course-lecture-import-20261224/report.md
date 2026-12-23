# Giáo án Excel — demo parity and local verification

Status: DEMO_WORKFLOW_PASS / LOCAL_PASS / LIVE_ASSET_PASS / WHOLE_APP_OPEN

## Scope

This slice fixes the Training → Course → Curriculum → Lesson Plans → Upload workflow. It does not close the EasyUp whole-app goal, finance/customer follow-up, all-role parity, or remaining teacher/parent work.

## Demo evidence

- DEMO_OBSERVED: On `demo.center.edu.vn`, a synthetic course named `QA-LESSON-IMPORT-20261224-01` (course ID `41571`) opened `/training/course/curriculum/upload-lecture/41571`. The empty state showed the file picker, template download, five preview columns and disabled Save.
- DEMO_OBSERVED: Uploading the supplied demo workbook produced one preview row: `1 | Bài 1 | Nội dung giảng dạy bài 1 | Bài tập 1 | Nội dung giảng dạy bài 1`. Saving opened the lesson-plan list with that row. Reloading the list retained the row.
- DEMO_OBSERVED: The exact synthetic QA course was deleted after capture. Reloading the course list returned no matching QA code. The pre-existing course ID `41570` was only inspected and was not edited or deleted.
- Demo screenshots: [empty upload](screenshots/demo-empty.png), [preview](screenshots/demo-preview.png), [saved after reload](screenshots/demo-saved-reload.png).

## Changes

- Replaced the local lesson-list `Tải lên` action that stored a syllabus attachment with a dedicated workbook import route. The separate `Chương trình học → Tải giáo trình lên` document feature and lesson-list `Tài liệu` download remain distinct.
- Added the demo workbook as the downloadable template at `/templates/easyup-lesson-plan-template.xlsx`.
- Added read-only preview and atomic import APIs. Import validates authorization, workbook shape and size, formula cells, lesson-number range, duplicate rows, content sanitization, course session bounds and conflicts with existing plans. Existing plans and syllabus session details are not overwritten. Missing syllabus session rows are created so the imported lesson plans have the existing foreign-key parent.
- The upload screen starts with the five demo columns, an empty-state message and a visibly disabled Save button. It shows a preview before save, reports conflicts without replacing data, and provides button loading feedback. The 390 px layout keeps controls inside the viewport and allows horizontal scrolling inside the preview table.

## Local proof

- `python3 -m py_compile app.py modules/course_lecture_import.py tests/test_course_lecture_import.py` — PASS.
- `node --check static/modules/training_routes.js`, `node --check static/app.js`, and `node --check tests/browser/course-lecture-import.mjs` — PASS.
- `python3 -m unittest discover -s tests -p 'test_course_lecture_import.py' -v` — **7/7 PASS** on a disposable SQLite database. Covers official template parsing, preview without writes, import, duplicate conflict rejection, reload persistence, invalid extension, unauthenticated rejection, teacher write denial, browser upload/preview/save/reload, formula rejection, malformed shared-string index, external and traversal relationship targets, unsafe ZIP member paths, archive-entry and unpacked-size caps, duplicate lesson numbers, and the 1000-lesson boundary.
- Chromium screenshots were visually reviewed at desktop and 390 px: [empty](screenshots/lesson-import-empty.png), [preview](screenshots/lesson-import-preview.png), [saved after reload](screenshots/lesson-import-saved.png), and [mobile preview/conflict](screenshots/lesson-import-preview-mobile.png).
- The browser proof asserts that the downloadable template returns HTTP 200, preview cell text matches the demo row, the row persists after reload, and each upload control stays within the mobile viewport. An initial run caught the wrong static URL; a later run caught grid min-content overflow. Both were fixed before the passing run.
- Independent review pass 01 was bounded PASS; pass 02 found the negative shared-string index edge case, where Python would otherwise accept `-1` as the final shared string. The parser now rejects negative and out-of-range indexes explicitly, and the regression test covers both. After the fix, the complete import suite (including browser flow) passed **7/7**. Pass 03 independently confirmed the negative-index test fails without the guard and all six API-focused tests pass. The review was bounded; it does not claim exhaustive hostile-file fuzzing or rerun the browser.

## Live release recheck — 2026-12-24

- **FACT — release-owner receipt:** exact commit `78aae383eb57afab35437dcbcff7e13d78a06c0f` is deployed at `/srv/center-edu/releases/78aae383eb57afab35437dcbcff7e13d78a06c0f`; prior release was `d8b62b14c2992f6d04aa3ad3c4415973cde1fa70`. The release owner reports the active DB path was preserved, online SQLite backup passed integrity (`0600`), the rollback target was confirmed, atomic switch/readiness/service and internal health passed, and no production business rows were written.
- **FACT — independent public HTTP recheck:** `/api/health` returned HTTP 200 with `ok=true`. Cache-busted GETs returned HTTP 200 for `/app.js` (SHA-256 `5fdbee824b7d03a1e3fed39f614bc4e20fa887b43158526dbdc2ba4aabb3d1f4`), `/app.css` (`8db0bcf67863bb2ac3e910f4b7e2476a0e01cf84de622acce41f52fb1797304c`), `/modules/training_routes.js` (`ce8cb311fa82735dde3dfa3aed52598a4f851c2cd42ba3dcb7d674d72e6f430b`), and the template XLSX (`5b1a4c5a6b59029673e2ef9dae4be9bbf963098cf6fc9cbcf539c109820ed4ae`, 9290 bytes, XLSX MIME). All match the deployed candidate.
- **LIMIT:** This live check covers health and served assets. No authenticated production import or production course write was performed. Demo CRUD and local browser persistence evidence above remain the end-to-end workflow proof.

## Remaining

- The workbook-import slice is on `main` and live assets match its deployed SHA. The subsequent `4b257f1` main commit changes only CRM test fixtures; it has no runtime assets and requires no production deploy.
- Existing class wizard, training role coverage, CRM, finance, reporting, branding/print, teacher/parent, responsive and motion work still require the remaining whole-app audit. This report does not claim app-wide parity.

Status: DEMO_WORKFLOW_PASS / LOCAL_PASS / LIVE_ASSET_PASS / WHOLE_APP_OPEN
