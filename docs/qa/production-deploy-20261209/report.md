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
