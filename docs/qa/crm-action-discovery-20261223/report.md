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

## Release and live verification

- **FACT:** Commit `43378ddfa8792eb7a14f6d2e15d5f57815838556` is on `origin/main` and the release agent confirmed that exact SHA active on EasyUp, after `b517ca168c66375a3d8ab23534b2c2bb6698f366`.
- The agent reported an online SQLite backup integrity pass at `/var/lib/center-edu-backups/pre-43378ddfa8792eb7a14f6d2e15d5f57815838556-20261223.sqlite3` (mode `0600`), active service and internal/public health pass. No DB restore or production business-data write.
- Independent public GET returned `/api/health` `200` with `ok: true`; cache-busted `/app.js` SHA-256 `2869f49b128d45b857bab8bb1b5051a6e6e6527dc62a4065a30b3cfb189aa00d` matches the tested checkout.
- **FACT:** In the authenticated production CRM tab, the saved synthetic QA prospect showed both old triggers before reload. After reload, its row showed exactly one `Thao tác ▾` trigger. Clicking it opened the existing 11-item Admin action menu. No action was submitted. [Live screenshot](screenshots/02-live-after-deploy.png).
- The browser tab was filtered to that named QA row before screenshot capture; no other customer rows were saved in evidence.

## Limits

The local regression verifies Admin and Sale menu bounds and permission visibility; the live menu check verifies only the Admin view for one existing synthetic QA record. It does not establish exact demo parity or identify the cause of an individual user's earlier missing menu. Production and demo records were not written.
