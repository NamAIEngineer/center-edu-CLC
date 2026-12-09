# Center EDU production deployment — 2026-12-09

## Release

- Application source deployed: `69f8a587b9d791300cd2d08a1a4eafc703b42af5`, the verified `origin/main` commit at release time.
- VPS release pointer resolves to `/srv/center-edu/releases/69f8a587b9d791300cd2d08a1a4eafc703b42af5`; `center-edu.service` is active and runs that release with the new database path.
- The existing production database remains at `/var/lib/center-edu/center-edu.sqlite3`. It was not deleted or overwritten. An online pre-release backup at `/var/lib/center-edu-backups/pre-69f8a587-20261209.sqlite3` passed `PRAGMA integrity_check`; the original and backup both report two users and the same student, class, invoice, and prospect counts observed before the switch.
- Production now uses the separate `/var/lib/center-edu/center-edu-69f8a587.sqlite3` database. Its integrity check passed. It contains one active `ADMIN` user, one tenant and its role mapping, and no class, student, invoice, prospect, session, or audit data. The admin password file was read without printing its contents; its value matches the stored admin hash.
- The new SQLite file is owned by `centeredu:centeredu` with mode `0600`. The environment file and its pre-release copy remain protected.

## Verification

- `systemctl is-active center-edu.service` — `active`.
- The local and public HTTPS `/api/health` endpoints returned HTTP 200; the public TLS certificate validated.
- A production login request using `admin` and the protected password file returned HTTP 200 with role `ADMIN`; logout returned HTTP 200. The temporary session and its login audit row were removed afterward; the new database has zero sessions and audit rows.
- Public `/app.js` and `/app.css` SHA-256 values match the files in the deployed source. The production login screen was opened at both the root URL and a protected finance URL; the protected route correctly showed the login form after the old browser session was rejected by the new empty database.
- [Production login screen screenshot](screenshots/public-login.png).
- The VPS does not have Node.js installed. JavaScript syntax checks and the browser workflow were already passed locally for the deployed commit; the VPS needed no build step because the app serves the checked-in assets directly.

## First-use setup and limits

- No initial branch was seeded, to preserve the chosen admin-only database. The admin must create the first branch in Branch Management before branch-scoped student, class, or CRM writes can succeed; this is the documented empty-production setup state.
- The previous production database and its backup remain available for rollback or later data recovery. The active service intentionally points only at the new empty database.
- This is an incremental production release, not a claim of complete app-wide parity. The route comparison and CRUD/role audit still have unresolved demo comparisons and paths, recorded in `../release-qa-20261208/report.md` and its linked route reports.
- Workspace and demo databases were not modified.

## Student attendance report permission hotfix — 2026-12-09

- Commit `8bbd542891b679dbc52bc5665bf31c2d57645d3d` adds the student attendance-report route to the explicit read policy and applies the shared route check to the legacy report API. The existing branch-manager class report remains available only through its branch-filtered path; other report routes stay denied to that role.
- Regression coverage verifies that the student's attendance report loads without including a peer's attendance, the student cannot open a class-wide report, and the branch manager cannot use the legacy report API to read finance reports.
- `python3 test_all.py` on the release commit passed: **110 root tests, 292 tests/, and 28 modules/tests/ (430 total)**. `git diff --check` passed.
- The production SQLite database was backed up through SQLite's online backup API to `/var/lib/center-edu/backups/pre-8bbd542.sqlite3` before the release switch. No production CRUD was run. The existing database path remains `/var/lib/center-edu/center-edu-69f8a587.sqlite3`.
- `/srv/center-edu/current` now resolves to `/srv/center-edu/releases/8bbd542`; `center-edu.service` is active. Local and public HTTPS health endpoints return HTTP 200; the public TLS certificate validates.
- The first readiness probe ran before the restarted process began listening, so the guarded release command restored `69f8a58`. A second switch used a bounded readiness wait and succeeded. The previous release remains available for code rollback.
- The post-login student report view was opened in a headless browser on a disposable local database; the report table rendered, both report APIs returned one scoped row, and there were no page errors. [Local student attendance report screenshot](screenshots/student-attendance-report-local.png). No paired live-demo comparison was done for this permission correction.
- Overall screen-by-screen CRUD, role, and UI parity remains open; see `../release-qa-20261208/report.md`.

## Latest code-only deployment — 2026-12-09

- Commit `abb213b6efacc1ee1cbf112b926785647ea8bf4b` is on `origin/main` and deployed at `/srv/center-edu/releases/abb213b6efacc1ee1cbf112b926785647ea8bf4b`; `/srv/center-edu/current` resolves to that release and `center-edu.service` is active.
- The change adds live CRM class/course/session filter catalogs and shares the relevant CRM/Sale workflow records. It includes the previously verified class setup and lead-to-contract fixes in its commit ancestry. This is an incremental release, not full-app parity.
- Before the switch, the SQLite online backup `/var/lib/center-edu/backups/pre-abb213b.sqlite3` was created with mode `0600`. A read-only post-deploy comparison reports `PRAGMA quick_check=ok` for both active database and backup, identical table sets, and identical row counts for every table.
- Public HTTPS `/api/health` returns `ok`. Public `/app.js`, `/app.css`, `/modules/crm_routes.js`, and `/modules/training_routes.js` return HTTP 200 with `Cache-Control: no-cache`; each SHA-256 matches the deployed source.
- The deployment used the existing project SSH identity; no password was sent through chat or shell output. No DNS change or application CRUD was performed during this release check.
- Local verification for the CRM filter slice passed **434/434** Python tests plus its API and browser workflows, including Sale/Admin role views, filtering, reload persistence and mobile overflow. Local screenshots are in `/tmp/center-edu-main-qa-20261209/crm-filter-options/`; they are not committed. Live-demo comparison was read-only.
- Full route-by-route workflow, UI and role parity remains open. See the route/CRUD limits in `../release-qa-20261208/report.md` and the feature reports for their individual boundaries.

## Customer-visible smoke rerun — 2026-12-09

- The local browser source matched the deployed `/app.js` and `/app.css` hashes. `tests/browser/empty-state-coverage.mjs` passed **137/137 routes**, found **106** empty screens with a working first action, and recorded **0** page errors. It also verified the old “Nhập dữ liệu để thử” CTA is absent and that the guide CTA opens.
- The smoke test had a stale daily-evaluation assertion for date/status filters. The current, demo-aligned screen has class status, class, and lesson selectors; the test now checks those controls and injects a class-catalog network failure to verify the visible Vietnamese retry action and recovery. This changed the test only; the production UI was already using the current workflow.
- The promotion browser workflow passed on a separate disposable database: localized fields, no internal field names, validation, gift totals, loading/duplicate-submit prevention, create/edit persistence after reload, and 390 px layout. No promotion or item was created in production.
- Both temporary databases and their sidecars were removed. Screenshots are in `/tmp/center-edu-main-qa-20261209/customer-facing-rerun/`; they are not committed. These are local browser captures, not production screenshots.

## Contract installment receipt fix — 2026-12-09

- Commit `75480582edd93ea60d88c096c3f1ddc3b7efa09d` is on `origin/main` and deployed to `/srv/center-edu/releases/75480582edd93ea60d88c096c3f1ddc3b7efa09d`; `center-edu.service` is active.
- The production database was backed up through SQLite's online backup API to `/var/lib/center-edu/backups/pre-7548058.sqlite3` before switching releases. The backup is mode `0600` and passed `PRAGMA integrity_check`.
- Local and public HTTPS `/api/health` return OK. Public `/app.js` and `/app.css` hashes match the deployed release.
- Post-deploy read-only verification reports `integrity_check=ok` for active DB and backup, identical 82-table sets and identical row counts. No production or demo CRUD was run, and no DNS or environment configuration was changed.
- The local browser installment workflow passed on a disposable SQLite database; screenshots and scope limits are in `../finance-contract-installment-20261209/report.md`. Overall app parity remains open.

## Class roster transition — 2026-12-09

- Commit `c2870854bb10d22941ff9da952166d8fb900bb4e` was pushed to `main` and deployed at `/srv/center-edu/releases/c2870854bb10d22941ff9da952166d8fb900bb4e`; `current` resolves to that release and `center-edu.service` is active.
- A SQLite online backup was created before switching to `/var/lib/center-edu-backups/center-edu-pre-c2870854-20261209T094419Z.sqlite3` with mode `0600`. Both the backup and active database passed `PRAGMA integrity_check`; the schema and every table's rows matched after deployment. No production records changed.
- Public GET `/` and `/api/health` returned HTTP 200. The public `/modules/training_routes.js` SHA-256 matches the deployed commit. The guarded restart recovered from the brief no-listener interval and reached healthy status.
- Local browser E2E passed through class create, direct roster transition, enrollment, schedule edit, lesson-plan navigation, session history, and mobile checks; 32 focused Python tests passed. Demo Step 3 was compared using a synthetic class that was deleted after the read-only inspection. Evidence is in `../class-create-demo-parity-20261208/report.md`.
- This deployment closes only the reported class-flow gap. It does not close the app-wide CRUD, role, and visual-parity audit.

## Course lesson editor parity — 2026-12-09

- Commit `84d8cb60a72826da015df26753e40243c42e53c0` was pushed to `main` and deployed at `/srv/center-edu/releases/84d8cb60a72826da015df26753e40243c42e53c0`; `/srv/center-edu/current` resolves to it.
- `center-edu.service` is active and enabled. Public HTTPS `/` and `/api/health` return HTTP 200; `app.js`, `app.css`, and `modules/training_routes.js` return HTTP 200 and their public SHA-256 values match the deployed release.
- Before the release switch, SQLite online backup `/var/lib/center-edu/backups/pre-84d8cb6-20261209.sqlite3` was created with mode `0600`. The backup and active production DB both pass `PRAGMA integrity_check`.
- Production continues using `/var/lib/center-edu/center-edu-69f8a587.sqlite3`. All 81 pre-release tables have identical row counts. Startup added only the empty `course_lecture_plan_files` table; no existing production row count changed.
- `python3 test_all.py` passed **437 tests** on the isolated local fixture. The editor E2E verified two-file create, reload persistence, separate downloads, removal during edit, post-save persistence, and mobile layout. Demo comparison was read-only; workspace and demo DBs were not written. No production CRUD or DNS change was performed.
- The editor comparison and screenshots are in `../course-lesson-edit-route-20261209/report.md`. This is one incremental fix; the full app parity audit remains open.
