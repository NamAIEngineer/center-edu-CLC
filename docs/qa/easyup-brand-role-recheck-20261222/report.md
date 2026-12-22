# EasyUp branding and teacher/parent role recheck

Date: 2026-12-22

## EasyUp branding and invoice

- A public GET to production `/api/brand` returned the requested center name, address, hotline and website, plus a PNG logo (17,985 bytes). No production write was made.
- The production PNG was downloaded temporarily and supplied to `tests/browser/finance-bill-workflow.mjs` on a disposable local SQLite database. The workflow saved center details/logo, reloaded the settings screen, created and edited an invoice, and verified the printed invoice contained the EasyUp logo and all center contact details.
- Result: PASS. The temporary SQLite database and downloaded logo were removed after the run.

## Local teacher and parent role flows

- `tests/browser/parent-portal.mjs`: PASS. It verified linked-child scope, overview, schedule, progress, class updates, logout and a 390 px mobile screenshot on a disposable database.
- `tests/browser/attendance-session-teacher-workflow.mjs`: PASS. It verified teacher-scoped session attendance, homework and departure workflows, write persistence, denied access to an unassigned date, and mobile save/reload.
- These runs exercise local teacher and parent roles. They do not establish parity with the demo accounts.

## Demo access and release limits

- The public demo URL redirects to its login page. An earlier interactive QA attempt submitted the supplied teacher and parent accounts, but each received the generic authentication error; the authenticated role screens stayed unavailable. That QA found the Drive video playable in the interactive browser, but sampled CRM/finance/training/leave sections did not show teacher or parent login or portal screens. In this session the browser access host was unavailable, and the Drive URL returned HTML rather than a video through the available web reader.
- GitHub `main` contains commit `0c9ac3e`, but production `/app.js` has a different hash and `/modules/parent_portal.js` returns 404. Production therefore has not received the current parent portal build.
- Key-only SSH to the VPS returned `Permission denied (publickey,password)`, the local SSH agent is unavailable, and no ORCA terminal is connected to the VPS. The deployment cannot be completed from the available authenticated channels.
- No demo or production database was modified. Public production checks were GET-only.

## Screenshots

- [EasyUp settings with the production logo](screenshots/easyup-brand-settings.png)
- [Printed invoice with logo and contact details](screenshots/easyup-invoice-print.png)
- [Parent portal mobile view](screenshots/parent-overview-mobile.png)
- [Teacher attendance after mobile reload](screenshots/teacher-attendance-mobile-after-reload.png)
