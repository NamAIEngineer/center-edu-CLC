# Finance transfer responsive table QA — 2026-12-26

## Result

**LOCAL_PASS.** The transfer table now tells users when it is wider than the viewport, provides a labeled keyboard-focusable scroll region, and supports horizontal movement with the left/right arrow keys while that region itself has focus.

## Changes

- Added a mobile and tablet hint: “Vuốt ngang hoặc nhấn phím ← / → để xem các cột còn lại.” It is hidden on wide desktop layouts and visible through 1100 px, where the 1040 px minimum-width table can exceed the available content width.
- Added an accessible name and keyboard focus to the existing table scroll container. Arrow keys move that container only while the container is focused; interactive controls inside the table keep their own key behavior.
- Kept the table inside its existing horizontal scroll boundary. The whole document stays within the viewport.

## Verification

- `node --check tests/browser/finance-transfer-parity.mjs` — PASS.
- `CENTER_EDU_VISUAL_CAPTURE_DIR=/tmp/center-edu-transfer-mobile-fix-20261226 node tests/browser/finance-transfer-parity.mjs` — PASS on a disposable SQLite database. The existing workflow created 12 uniquely marked synthetic transfer rows and exercised quick navigation, search, pagination, CSV export, transfer print layouts, item-transfer view and class-move history. It also checked the desktop hint is hidden, tablet/mobile hints are visible, the scroll region overflows internally without document overflow, and ArrowRight changes its horizontal position. Zero browser errors.
- The browser workflow removed its temporary database and server on exit. No workspace, demo or production business database was written.
- Before/after evidence is retained for desktop, 768 px tablet and 390 px mobile: [desktop](screenshots/transfer-list-desktop.png), [tablet](screenshots/transfer-list-tablet.png), [mobile](screenshots/transfer-list-mobile.png).

## Parity and release boundary

- The existing test checks the desktop transfer screen structure and action labels against the previously observed demo behavior. This continuation did not obtain a new authenticated demo mobile screenshot, so the new responsive presentation is not claimed as exact demo parity.
- This is local test evidence only. Production deployment and live EasyUp interaction are **UNKNOWN** until the sole VPS release owner deploys the exact tested commit and the served runtime/assets are checked again.

Status: LOCAL_PASS

## Current-main recheck — 2026-12-26

- Checkout: `cb0887375c17c9ad48e56163756f3065e3dc1f87` (`origin/main` at test time).
- `CENTER_EDU_VISUAL_CAPTURE_DIR=/tmp/center-edu-transfer-current-main-20261226 node tests/browser/finance-transfer-parity.mjs` — **PASS**. The disposable SQLite workflow created 12 synthetic transfer rows and rechecked rapid navigation, search, pagination, CSV export, item transfers/history, print layouts, and responsive behavior. It reported 390 px viewport width with no document overflow and zero browser errors.
- Visually reviewed fresh [desktop](screenshots/current-recheck-20261226/desktop-1440.png), [tablet](screenshots/current-recheck-20261226/tablet-768.png), [mobile](screenshots/current-recheck-20261226/mobile-390.png), and [print preview](screenshots/current-recheck-20261226/print-preview.png) captures. Tablet and mobile show the horizontal-scroll hint; the table remains inside its own scroll region.
- The test's temporary database was cleaned up. No workspace, demo, or production business data was written. This remains local evidence; production deployment and exact demo mobile parity are unverified.
