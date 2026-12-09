# Survey list, statistics, and results route audit

Date: 2026-12-10

## Scope

Compared the survey list and the two row actions in the live demo with the local implementation. The live demo places **Thống kê** and **Kết quả** in the row's statistics/results column and opens the survey builder from the action column. The local list now follows that placement and keeps **Mở** in the action column.

On the live demo, **Thống kê** opened a `KHẢO SÁT:` modal with a search field and an empty result area. **Kết quả** opened a separate page with a `Chọn đối tượng` selector that had no options for the blank survey. These observations do not establish how either screen behaves with submitted responses. The local implementation uses the existing authenticated survey and response APIs to show response counts, answer totals, percentages, and saved responses. Exact populated-data parity with the demo remains unverified.

## Fixes

- Added row-level navigation to local statistics and results routes; removed detached global actions so these operations are found beside each survey.
- Statistics shows per-question answer counts and response percentages; results shows the saved respondent rows and answers.
- Added explicit empty states and retry handling for data-load failures.
- Fixed the survey list's page-size control: its label and selector now stay on one line instead of stretching across the page.
- Made detail page titles visible. A browser run found the shared `.screen-title` rule hid headings on these new routes; the route classes now restore their headings.
- Kept access limited to `ADMIN` and `STAFF`, matching the existing survey API contract. Other roles see a permission message and cannot use these routes to bypass API authorization.
- Follow-up visual review found the survey metric value was inline beside its label, so the intended top margin did not separate them. The shared `.metric-value` style now renders the value on its own line; the screen-reader text and metric content are unchanged.

## Verification

Using a disposable SQLite database and a local browser session:

1. Create survey and enter the designer.
2. Create and edit pages and questions.
3. Confirm required-question validation blocks submission.
4. Submit a response and verify persistence after reload.
5. Open **Thống kê** from the survey row; verify response count, answer count, and 100% aggregation.
6. Open **Kết quả**; verify respondent and answer, return to the results list, and reopen the detail.
7. Create a second survey with no responses; verify both empty states.
8. Check mobile builder bounds and verify no browser or HTTP errors.

Results: browser flow passed, including a regression assertion that KPI labels and values have visible vertical separation at desktop and mobile widths; the mobile check also waited for the navigation drawer transition and confirmed it was closed outside the content. `tests.test_u19_survey` passed 4/4; `test_w6_survey` passed 3/3; the survey API CRUD/RBAC contract passed, including a student read denial (403); frontend route evidence passed 2/2; JavaScript syntax checks passed; `git diff --check` passed. The browser test uses and removes a temporary database. No demo data was changed.

## Screenshots

Local interaction screenshots in `screenshots/` cover the list actions, builder, required validation, saved response, statistics, results, empty states, and the mobile statistics layout. The statistics screenshots were recaptured after the spacing fix. Live demo screenshots were captured read-only for the comparison and remain in a separate local audit directory; they are excluded from the production commit because the reference screens show unrelated account names.

## Remaining limits

This audit covers the survey routes only. It does not establish whole-app parity, populated-data parity for the live survey screens, or complete role coverage across the application.

## Production release

- Code commit `67881fefca5a4ac692068c6a64906fb8dcbcdf11` is on `main` and deployed at `/srv/center-edu/releases/67881fefca5a4ac692068c6a64906fb8dcbcdf11`; `/srv/center-edu/current` points to it and `center-edu.service` is active.
- The VPS was already authenticated in the ORCA `root@vps-EassyEnglish` terminal. Release verification passed: local and public HTTPS health returned HTTP 200, `/survey` returned HTTP 200, and public `app.js`, `app.css`, and `modules/survey.js` hashes matched the release.
- A SQLite online backup was created at `/var/lib/center-edu/backups/pre-67881fe-20261210.sqlite3` with mode `0600`. Production database `quick_check` passed before and after. All 83 table definitions and the schema digest remained unchanged; the row-count digest was identical before and after (`d1731652957c905500c0b9b704c851e635d4cd492d683dc037dd6575da7f1086`). No production or demo CRUD was run.
- Previous release `/srv/center-edu/releases/5646fc769e4dab0f7e48db44601f7566fff672f8` remains available for rollback.
