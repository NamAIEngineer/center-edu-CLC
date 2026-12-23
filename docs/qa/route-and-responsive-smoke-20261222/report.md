# Route and responsive smoke — 2026-12-22

## Result

- Local route-entry audit: **PASS, 137/137 routes**. The fresh disposable database showed 106 empty screens, all with a working first action or guide; there were 0 page errors.
- Focused responsive audit: **PASS, 24 routes × 2 viewports** (1440 px and 390 px), with 0 browser/API errors and 0 horizontal overflow.
- The focused audit recorded no `h1`/`h2`/`h3` on `/finance/transfer/index` and `/callcenter/get-statistic` at both viewports. Their names remain visible in the breadcrumb and route tabs. Whether to add visible or semantic headings requires demo comparison before changing the screen.
- Route entry and first-action opening were checked; this audit does not submit a CRUD operation on every route.

## Commands and environment

The app ran locally on `127.0.0.1:61931` with an isolated database at `/tmp/center-edu-route-empty-20261222.sqlite3`. No workspace or demo database was used.

```sh
CENTER_EDU_TEST_BASE=http://127.0.0.1:61931 \
CENTER_EDU_TEST_PASSWORD=route-audit-disposable-20261222 \
CENTER_EDU_VISUAL_CAPTURE_DIR=/tmp/center-edu-empty-route-audit-20261222 \
node tests/browser/empty-state-coverage.mjs
```

```text
PASS 137 routes; 106 empty screens with working entry; 0 page errors; first guided empty state: /
```

```sh
CENTER_EDU_TEST_BASE=http://127.0.0.1:61931 \
CENTER_EDU_TEST_PASSWORD=route-audit-disposable-20261222 \
CENTER_EDU_VISUAL_CAPTURE_DIR=/tmp/center-edu-undetermined-route-audit-20261222 \
node tests/browser/undetermined-route-audit.mjs
```

```text
routes: 24
viewports: 2
errors: []
```

The route results are in `results.json`; the captured screens and first-action states are in `screenshots/`.

## Limits

- This is a local smoke audit, not proof of parity against every demo route.
- Opening a first action verifies that the customer has an entry point; the route audit does not verify each complete create/edit/delete flow. Existing focused CRUD browser workflows remain separate evidence.
- Teacher and parent demo screens remain unverified: the demo browser is available for read-only admin inspection, but the supplied teacher and parent logins still return the generic sign-in error.

## Paired demo recheck — 2026-12-22

A read-only DOM check used the already-authenticated demo browser session and recorded only page structure and control labels (no row data):

- `/finance/transfer/index` is titled “Chuyển nhượng hợp đồng”. The demo presents the three transfer/history tabs. Both this demo route and the local route lack `h1`/`h2`/`h3`; the earlier heading observation is therefore not a local-only difference.
- `/callcenter/get-statistic` is titled “Thống kê cuộc gọi vào”, presents incoming/outgoing tabs, two date inputs and an Excel export control, and currently shows the empty result message. Both demo and local routes lack `h1`/`h2`/`h3`; no heading was added because that would create a difference from the observed demo.
- `/callcenter/extension` remains a reference-side HTTP 500 from the earlier route inventory; its local route still renders. That is an unresolved reference error, not evidence that the two applications match there.

The paired DOM observation is structural only. It does not exercise export, filters or CRUD, and no screenshot of populated demo rows was retained because the authenticated list can contain personal data.

## Current-checkout route and responsive recheck — 2026-12-23

- A fresh local app booted with a new SQLite database under `/private/tmp`; `empty-state-coverage.mjs` opened all **137/137** navigation routes. It found **106** empty screens, each with a working first action or guide; there were **0** page errors. The test opened first actions and dismissed them without submitting or saving.
- `undetermined-route-audit.mjs` checked **24 routes × 2 viewports (1440 px and 390 px)**: **48/48** observations returned HTTP 200, with **0** browser/API errors and **0** horizontal-overflow observations. The JSON result was `/tmp/center-edu-undetermined-route-audit.json`.
- At both sizes, the screen document title was empty on `/finance/transfer/index` and `/callcenter/get-statistic`; the prior paired read-only demo check also found no semantic heading on those routes. No heading was added from this local observation alone.
- Visually reviewed and preserved current mobile screenshots: [Finance dashboard](screenshots/current-recheck/01-finance-dashboard-390.png), [contract transfer](screenshots/current-recheck/02-contract-transfer-390.png), and [daily evaluation](screenshots/current-recheck/03-daily-evaluation-390.png). These use a fresh local empty database, not live business data.
- The local server was stopped and its SQLite DB plus `-wal`/`-shm` sidecars were removed. Demo and production remained read-only. This route-entry pass does not submit a CRUD form on every route or establish exact parity across all demo screens/roles.
