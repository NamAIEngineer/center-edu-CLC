# CRM post-save action discoverability — 2026-12-23

## Finding

- **FACT:** Each editable prospect row already had a visible `Thao tác ▾` button below the customer name. The same menu was also exposed through a redundant `⋯` button in a trailing, unlabeled column.
- **INFERENCE:** The extra trigger adds clutter and can make the action entry point harder to recognize. This UX issue does not prove why a specific customer did not see the actions; local Admin/Sale menu workflows already existed and passed before this change.

## Change

Removed the redundant trailing icon trigger. The customer-name cell keeps one labeled `Thao tác ▾` button, which opens the existing permission-filtered menu. No action, API, data model or permission changed.

## Verification

- `node --check static/app.js` — **PASS**.
- `node --check tests/browser/potential-postsave-actions.mjs` — **PASS**.
- `tests/browser/potential-postsave-actions.mjs` — **PASS** on a fresh disposable SQLite database. The test now checks exactly one labeled action trigger for Admin and Sale, then continues through reload, CRM follow-up, trial, test, waitlist, contract-to-student/guardian, invoice, role guards, mobile/desktop menu geometry and delete boundaries.
- The browser run recorded no page or console errors. The disposable app server, SQLite database and sidecars were stopped and removed after the run.
- The Admin action-menu screenshot was visually reviewed: the visible `Thao tác ▾` trigger opens the existing action list. [Screenshot](screenshots/01-admin-post-save-actions.png).

## Limits

This verifies the local Admin/Sale CRM flow only. It does not establish exact demo parity or identify the cause of the reported customer session. Production and demo data were not written. This code slice is not deployed yet.
