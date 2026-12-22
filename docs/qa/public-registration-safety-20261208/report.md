# Public registration content safety verification — 2026-12-08

## Result

The public registration content handling passed the bounded local regression check. The JavaScript asset served by production matches the locally checked asset at SHA-256 `2043dfaef407a24d38458182b63495a9c179cf654683c0373f74b8c859b95c4e`. No code change was needed in this verification pass.

## Evidence

- `python3 -m unittest discover -s tests -p 'test_registration_forms.py'` — **2 passed**.
- `tests/browser/registration-form-xss.mjs` — **passed** against a temporary local server and disposable SQLite database; the runner's output was kept to a pass/fail summary.
- The public production JavaScript asset returned successfully and its SHA-256 matched `static/public-registration.js` in the checked worktree.
- The workspace database, demo, and production database were not used for test writes. Temporary local data was removed when the test finished.

## Limits

This verifies the public registration content path and currently served asset only. It does not establish complete app-wide screen, role, CRUD, or demo parity.

## Reverification — 2026-12-10

The public JavaScript asset returned HTTP 200 and its SHA-256 matched the asset in the checked `main` source (`67d85a81143b9530b7109c492c1b4953c1d26fe2f8e9b8c39ba831c1cb1d5d9d`). The focused registration-form suite passed **2 tests**. The browser regression also passed on a temporary production-bootstrap SQLite database, and the temporary database was removed afterward.

The confirmed content-safety issue is already addressed in the current source and served production asset; this verification found no additional runtime change to deploy. It covers the public registration content path only. No workspace, demo, or production database writes were made.

## Reverification — 2026-12-22

- `tests/browser/registration-form-xss.mjs` passed against a temporary local production-bootstrap SQLite database. No browser execution indicators were observed for disallowed content; safe HTTP and relative links remained available. The temporary test database and SQLite sidecars were removed.
- Cache-busted public GET `/public-registration.js` returned HTTP 200 and SHA-256 `67d85a81143b9530b7109c492c1b4953c1d26fe2f8e9b8c39ba831c1cb1d5d9d`, exactly matching local `static/public-registration.js`.
- No production or demo data was changed. This is bounded to public registration content handling; other rich-text surfaces and the broader security audit remain open.
