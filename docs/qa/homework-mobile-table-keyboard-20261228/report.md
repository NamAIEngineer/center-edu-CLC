# EasyUp homework table — mobile and keyboard access

## Finding

The homework-by-session screen has eight data columns. On a 390 px phone viewport, the table already scrolled inside its own wrapper, but the screen gave no hint that it could scroll and the wrapper was not keyboard-focusable. A keyboard user could not reach the later columns.

## Change

- Added a mobile-only hint that explains how to reveal the remaining columns.
- Labeled the scroll container as a region and made it keyboard-focusable.
- Added left/right arrow scrolling while the container itself has focus. Inputs and buttons inside the table keep their normal key behavior.
- Kept the table inside its own horizontal scroll area, added touch momentum and a visible keyboard focus outline. No data, API or permission behavior changed.

## Verification

- `CENTER_EDU_VISUAL_CAPTURE_DIR=/private/tmp/easyup-homework-mobile-qa-20261228 node tests/browser/homework-session-workflow.mjs` — **PASS**.
- The browser run used its temporary SQLite tenant and verified the teacher class → session → roster → score → comment flow; student scope, submit, upload and download; assignment creation and reload persistence; and the mobile table.
- At 390 px, document overflow was **0 px**, the table had **780 px** of internal horizontal overflow, the region label and mobile hint were present, and ArrowRight/ArrowLeft moved to later columns and back. The same E2E run confirmed the hint stays hidden at desktop width.
- All 16 local synthetic-data screenshots are stored under `/private/tmp/easyup-homework-mobile-qa-20261228/`. The initial mobile view and keyboard-scrolled view were visually reviewed. PNGs are excluded by the repository's `.gitignore`, so the image files remain local rather than being added to Git.
- `https://demo.center.edu.vn/training/homework` was inspected read-only in an existing authenticated reference session. The demo exposes the same eight table columns and class/session filters. Its QA class `AUDIT-1208-REF-Class` had no students in the inspected session. The observed demo desktop viewport was 1346 px; no mobile teacher session was available, so this check does not establish mobile screenshot parity.
- `tests/browser/all-route-responsive-smoke.mjs` against a separate disposable SQLite server — **PASS** across 137 registered routes at 1440, 768 and 390 px: **411 observations**, 0 route/API/browser errors, 0 px maximum horizontal overflow, and 411 visible screen containers. The script checks route rendering and viewport overflow; it does not capture screenshots or exercise each route's CRUD.

## Data and release boundary

The local workflow used synthetic student, class, lesson and submission data in a disposable SQLite database. The demo check only changed page filters and made read requests; no demo record was written. This local fix has not been deployed to production. Teacher/parent demo login and native-app flows remain unverified, and the release owner still needs to deploy the tested main commit and return a release receipt.
