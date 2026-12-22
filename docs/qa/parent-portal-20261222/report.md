# Parent portal implementation and QA — 2026-12-22

## Result

A local, responsive, read-only parent portal is implemented in the isolated release worktree. Parent accounts now authenticate from the existing `parents` records, receive a separate session, and can read only student records listed in their active parent record. The demo parent credential was rejected in the earlier live check, so this proves local functionality, not exact demo parity.

The portal has four sections: overview, schedule, learning results, and class notices. Data shown includes enrolled classes, timetable, attendance, published daily evaluations, non-draft tests and homework, the student's own homework submissions, and published class posts. A parent with no linked child sees a support message. The portal does not add parent messaging, absence requests, or support tickets; those flows have no local workflow/storage contract and were not observable in the authenticated demo.

## Verification

- `python3 -m unittest tests.test_parent_portal -v` — 4/4 passed.
- `node --input-type=module --check < static/modules/parent_portal.js` — passed.
- `node --check static/app.js` and `node --check tests/browser/parent-portal.mjs` — passed.
- `python3 test_all.py` — 451/451 passed (110 root + 313 in `tests` + 28 in `modules/tests`).
- `tests/browser/parent-portal.mjs` — passed against a disposable SQLite server. It creates an isolated parent linked to one student, logs in, visits all four sections, reloads, verifies session persistence, logs out, and checks 390px mobile document/body width. The temporary database is deleted at the end.
- API tests verify parent username and phone-alias login, session persistence, logout, immediate session revocation for inactive parent accounts, linked-child reads, 404 for an unlinked child, and 403 for generic student, finance, module-list, and student-mutation APIs.
- Dashboard visibility tests verify draft tests and draft class posts are not returned.
- Screenshots were visually reviewed. The mobile tabs use a 2×2 layout; no horizontal page overflow was found.

## Screenshots

- [Overview — desktop](screenshots/01-parent-overview-desktop.png)
- [Schedule — desktop](screenshots/02-parent-schedule-desktop.png)
- [Learning results — desktop](screenshots/03-parent-progress-desktop.png)
- [Class notices — desktop](screenshots/04-parent-updates-desktop.png)
- [Overview — mobile, 390px](screenshots/05-parent-overview-mobile.png)

## Release limits

The demo's supplied parent credential was previously rejected, so exact role navigation, styling, and data parity remain unknown. The parent messaging, absence request, and support-request workflows remain unimplemented.

Commit `c5936ca` is pushed to `origin/main`. A read-only production check returned HTTP 200 from `/api/health` but HTTP 404 for `/modules/parent_portal.js`, so this commit is not deployed to the VPS. No production database was opened or changed. Deployment remains pending an authenticated VPS channel.
