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

## Post-push live check

- `origin/main` is at tested code commit `46ec49499751fa692063c9839b5e5716c3d670f8`.
- Public `/api/health` returned HTTP 200. Public `/app.js` SHA-256 was `b65531e2766a93c0768ab1730910b00ab9347e964376b729bb494b50484f3488`; public `/app.css` was `68a5481515a1aadcef719ec593282267cd66709cb149958e5def2110efea218b`.
- At `46ec494`, local hashes are `7a98e54698c2073f296f9c87d1e659db567a1b63e6550f227b5c563ae73ba7d4` for `static/app.js` and `d43e7bab89e0400afea0ee9a48160a567c7b06b3cac84b9dd5b621c3732a8835` for `static/app.css`. The public assets do not byte-match this commit. Health exposes no source revision. The public JS already contains a mobile hint and the CSS contains scroll/focus styles, but those observations cannot attribute the running files to this commit.
- **LIVE RELEASE UNKNOWN:** This check does not confirm the exact `46ec494` runtime is on the VPS. The release owner must return an exact-SHA deployment receipt and live smoke.

## Data and release boundary

The local workflow used synthetic student, class, lesson and submission data in a disposable SQLite database. The demo check only changed page filters and made read requests; no demo record was written. Teacher/parent demo login and native-app flows remain unverified, and the release owner still needs to confirm deployment of the tested main commit.
