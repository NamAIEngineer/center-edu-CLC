# Lesson-plan Excel export parity — 2026-12-08

## Demo comparison

Read-only browser inspection of `https://demo.center.edu.vn/training/course/curriculum/lecture/39741` confirmed the page label **Excel** and the exported table columns: `No.`, `Tên bài giảng`, `Nội dung`, `Bài tập`, `Trang, thiết bị`, `File bài giảng`, and `Hành động`. The demo uses `tableToExcel` to download an Excel-readable HTML file named `Danh sách giáo án (Khoá học).xls` with the `application/vnd.ms-excel` MIME type. The browser fetch of its export table returned 20 lesson rows. No demo records were changed.

Screenshots: [read-only demo page](screenshots/demo-lesson-plan.png), [local saved lesson plan after reload](screenshots/candidate-lesson-plan.png), and [local empty lesson-plan state](screenshots/candidate-empty-lesson-plan.png).

## Change

The local export previously produced CSV with a `.csv` extension while the control was labeled **Excel**. It now exports the same seven-column HTML `.xls` format, MIME type, worksheet name, and filename as the demo. Cell values are HTML-escaped before serialization so text entered in lesson plans remains text in the downloaded sheet.

## Verification

- `python3 -m unittest tests.test_course_lecture_plan_candidate -v` — **5 passed**, including create, edit, reload, attachment download, Excel export, and delete on a disposable SQLite database.
- Browser assertions checked the `.xls` filename, BOM, Excel MIME-compatible workbook namespace, demo column headers, edited content, homework, and HTML escaping of `<`, `>` and `&` in user text.
- A course with no saved sessions shows a disabled Excel button with a short reason instead of an enabled control without an action; the browser flow captured that empty state.
- `node --check static/modules/training_routes.js`, `node --check tests/browser/course-lecture-plan-candidate.mjs`, and `git diff --check` — passed.
- The existing local screenshots in [the lesson-plan CRUD QA](../course-lecture-plan-candidate-20261207/) show the candidate form and persisted table. Demo comparison used the read-only browser session.

No database schema or business data changed in this release slice.

## Production release

- Code commit `560aa5e22774a1907577de12f3f090a82485a481` was pushed fast-forward to `main` and is active at `/srv/center-edu/releases/560aa5e22774a1907577de12f3f090a82485a481`.
- Before switching releases, SQLite online backup `/var/lib/center-edu/backups/center-edu.sqlite3.before-560aa5e-20261208.bak` passed `PRAGMA integrity_check` and has mode `0600`.
- After restart, `center-edu.service` was active and `/api/health` returned `200`. The public `training_routes.js`, `app.js`, and `app.css` hashes match the deployed release.
- Read-only checks of the backup and live database both returned `integrity_check=ok`; all 80 table row counts matched (74 rows total). This release changes no database schema and no production business rows.
