# Training assessment filter parity

Date: 2026-12-07  
Scope: `/training/daily-evaluation-v2`, `/training/test`, and `/training/homework`.  
Data safety: the demo was inspected read-only. Local browser verification used a disposable SQLite database in a temporary directory, removed at test completion.

## Finding and fix

The live demo shows three filters on daily evaluation, four controls on tests (status, class, assessment, search), and four filters on homework (status, class, lesson, submission status). It does not show a homework search field. The local shared control normalizer was appending that search input from generic route metadata after the route renderer had already produced the exact screen. The extra input had no result list or listener, so it could not filter anything.

The normalizer now leaves these three route-owned filter sets intact once the training renderer marks the route. The local shapes are:

| Route | Selects | Text inputs | Compared result |
| --- | ---: | ---: | --- |
| `/training/daily-evaluation-v2` | 3 | 0 | Matches the demo controls |
| `/training/test` | 3 | 1 | Matches the demo controls |
| `/training/homework` | 4 | 0 | Matches the demo controls; no phantom search |

The route renderer remains the owner of the controls and their listeners. Generic normalization remains available for routes that do not own their filters.

## Verification

- `node --test tests/test_app_normalizer_guard.mjs`: 2/2 browser regressions passed. It checks the real rendered control sets and confirms that normalization neither requests generic specs nor changes controls on these routes.
- `node tests/browser/undetermined-route-audit.mjs` restricted to the three routes: 3 routes × 2 viewport sizes (1440 px and 390 px); 6/6 loads returned HTTP 200, with no console/page/API errors or horizontal overflow.
- `python3 -m unittest tests.test_app_normalizer_guard`: 4/4 source-level regressions passed.
- `node --check static/app.js`, `node --check static/modules/training_routes.js`, and `git diff --check`: passed.

Screenshots from the local disposable run are in `screenshots/`. The detailed route snapshot is in `route-audit.json`.

## Limits

This closes the extra-homework-filter mismatch only. It does not prove all actions or role-specific data behavior on these assessment screens, and it is not a production deployment. The current public app bundle still needs a release after the whole-app gate passes.

## Follow-up after latest-main merge — 2026-12-08

The merged candidate exposed a regression that the earlier marker-based guard did not catch. The fallback module renderer intentionally returns `false` for tests and homework before setting `trainingObservedRoute`; the shared normalizer therefore replaced real API filter values. The browser reproduced this: `OPEN` disappeared from the status select on a saved test row. The guard now leaves the three domain-owned assessment routes alone regardless of that marker. This preserves the local CRUD/results behavior while matching the demo's observed filter order and options.

On a fresh temporary SQLite database, `tests/browser/training-assessment-workflows.mjs` then passed end to end: create and filter a test, enter and reload a score, create and reload homework, exercise the simulated load-error retry, and verify desktop/mobile form widths. Browser page/API errors were zero outside the intentional error simulation. The current filter, saved-result, and homework screenshots are in `../release-qa-20261208/screenshots/`.

This follow-up fixes filter ownership and does not change the documented demo-versus-local differences in create/result actions. It does not establish full role parity for populated test/homework rows.
