# Parent portal and account management QA — 2026-12-22

## Result

A local, responsive parent portal and its account-management entry flow are implemented in the isolated release worktree. Parent accounts authenticate from the existing `parents` records, receive a separate session, and can read only student records listed in their active parent record. Admins can create/edit parent accounts, link students, filter by status/source/student count, and reset a parent password. Parent passwords must be nonblank and 6–512 characters; password updates revoke existing parent sessions. The demo parent credential was rejected in the live recheck, so this proves local functionality, not exact demo parity.

The portal has four sections: overview, schedule, learning results, and class notices. Data shown includes enrolled classes, timetable, attendance, published daily evaluations, non-draft tests and homework, the student's own homework submissions, and published class posts. A parent with no linked child sees a support message. The portal does not add parent messaging, absence requests, or support tickets; those flows have no local workflow/storage contract and were not observable in the authenticated demo.

## Verification

- `python3 -m unittest discover -s tests -p 'test_parent_portal.py' -v` — 6/6 passed.
- `node --input-type=module --check < static/modules/parent_portal.js` — passed.
- `node --check static/app.js` and `node --check tests/browser/parent-portal.mjs` — passed.
- `python3 test_all.py` — 453/453 passed (110 root + 315 in `tests` + 28 in `modules/tests`).
- `tests/browser/parent-portal.mjs` — passed against a disposable SQLite server. Through the staff UI it creates a parent linked to one student, edits the record and password, exercises status/source/student-count filters, logs in with the new password, visits all four parent sections, reloads, logs out, and checks 390px mobile document/body width. The temporary database is deleted at the end.
- API tests verify parent username and phone-alias login, session persistence, logout, immediate session revocation for inactive parent accounts and password resets, blank/short/oversized password rejection, status/source/student-count filters, linked-child reads, 404 for an unlinked child, and 403 for generic student, finance, module-list, and student-mutation APIs.
- The browser regression also covers a real post-save list failure: stale generated-screen filters could survive CRUD refresh and hide a newly created parent. Dedicated filter names are now preserved, list refreshes ignore stale legacy controls, and out-of-order list responses cannot overwrite newer filter results.
- Dashboard visibility tests verify draft tests and draft class posts are not returned.
- Screenshots were visually reviewed. The mobile tabs use a 2×2 layout; no horizontal page overflow was found.

## Screenshots

- [Overview — desktop](screenshots/01-parent-overview-desktop.png)
- [Schedule — desktop](screenshots/02-parent-schedule-desktop.png)
- [Learning results — desktop](screenshots/03-parent-progress-desktop.png)
- [Class notices — desktop](screenshots/04-parent-updates-desktop.png)
- [Overview — mobile, 390px](screenshots/05-parent-overview-mobile.png)
- [Create parent account form](screenshots/06-parent-account-create-form-rerun.png)
- [Edit parent and reset password form](screenshots/07-parent-account-edit-password-rerun.png)
- [Parent list after filter checks](screenshots/08-parent-list-after-filters-rerun.png)
- [Overview — desktop rerun](screenshots/09-parent-overview-desktop-rerun.png)
- [Schedule — desktop rerun](screenshots/10-parent-schedule-desktop-rerun.png)
- [Learning results — desktop rerun](screenshots/11-parent-progress-desktop-rerun.png)
- [Class notices — desktop rerun](screenshots/12-parent-updates-desktop-rerun.png)
- [Overview — mobile rerun, 390px](screenshots/13-parent-overview-mobile-rerun.png)

## Release limits

The demo's supplied parent credential was previously rejected, so exact role navigation, styling, and data parity remain unknown. The parent messaging, absence request, and support-request workflows remain unimplemented.

Commit `c13295c` is pushed to `origin/main`. Post-push read-only production checks returned HTTP 200 from `/api/health`, HTTP 404 for `/modules/parent_portal.js`, and a different `/app.js` hash, so this commit is not deployed to the VPS. No production database was opened or changed. Deployment remains pending an authenticated VPS channel.

## Production asset verification correction — 2026-12-23

- A later read-only check after release `981b64712b8a3327289b448c753694b41341201c` found `GET https://easyupenglish.edu.vn/modules/parent_portal.js` returned **HTTP 200**, 15,893 bytes, SHA-256 `9be4e63ba7f1d8eefceaca89f32b273783a528fda8769b2afdd08995e469ef48`. This matches the current repository and the file in deployed commit `981b647`.
- The live `/app.js` SHA-256 `3f4c50a021aa52584a153ebef8ad00c4923c7d6fc348950b9c1f82a92cb9e154` matches that same commit, which contains the parent portal loader. This supersedes the earlier post-push HTTP 404 as a current asset-status claim.
- This verifies public asset delivery only. It does not establish a successful authenticated production parent login or exact demo parity. The supplied demo parent login previously returned a generic error and was not retried. No production account or data was changed.
- Later role-navigation release `f1becc34cd611fe8ac7cf6c146432b52dc1ba8c0` is now deployed. Its live `/app.js` SHA matches that release, while the unchanged parent module remains HTTP 200 with the exact repository hash above. This confirms the parent loader and portal asset are present together in the current static release; production parent sign-in and portal screens remain unverified.
