# EasyUp branding and teacher/parent role recheck

Date: 2026-12-22

## EasyUp branding and invoice

- A public GET to production `/api/brand` returned the requested center name, address, hotline and website, plus a PNG logo (17,985 bytes). No production write was made.
- The production PNG was downloaded temporarily and supplied to `tests/browser/finance-bill-workflow.mjs` on a disposable local SQLite database. The workflow saved center details/logo, reloaded the settings screen, created and edited an invoice, and verified the printed invoice contained the EasyUp logo and all center contact details.
- Result: PASS. The temporary SQLite database and downloaded logo were removed after the run.

## Local teacher and parent role flows

- `tests/browser/parent-portal.mjs`: PASS on a disposable database. The updated flow verified staff-side parent creation/edit, linked student selection, status/source/student-count filters, password reset and session revocation, then parent login, child scope, overview, schedule, progress, class updates, logout and a 390 px mobile screenshot.
- `tests/browser/attendance-session-teacher-workflow.mjs`: PASS on a disposable database. The final rerun verified teacher-scoped session attendance, homework and departure workflows, write persistence, denied access to an unassigned date, and mobile save/reload.
- These runs exercise local teacher and parent roles. They do not establish parity with the demo accounts.

## Live demo role research

- The demo is reachable: the existing manager session in the ORCA default profile is authenticated and shows the training timetable.
- Rechecked the supplied teacher and parent logins in an isolated role-audit profile. Each submission returned the demo's generic “Đăng nhập không thành công” message and stayed on the sign-in page. No teacher or parent screen was reached, so exact navigation, actions, and data scope for those roles remain unverified. The screenshot contains only the generic error, with no entered credentials.
- The supplied Google Drive video metadata is available, but the current player shows “Đã xảy ra lỗi không mong muốn. Hãy thử lại sau.” and its transcript control is disabled. It cannot currently establish teacher/parent behavior. This is a current player observation; earlier sampled timestamps are documented in the invoice QA report and did not show teacher or parent login/portal workflows.

## Release and deploy limits

- Public production `/api/brand` already returns the requested name, address, hotline, website and logo. The invoice UI/print test passed locally using that production logo on a disposable database.
- GitHub `main` was at `a76c75f` before this local fix. Production `/app.js` differs from that release and `/modules/parent_portal.js` returns 404, so production is stale.
- ORCA currently has no connected VPS terminal or saved remote environment. SSH key-only access was previously rejected; the browser role-audit terminal is local. The release can be pushed to GitHub when checks pass, but VPS deployment is not available through the authenticated channels in this session.
- No demo or production database was modified. Public production checks were GET-only.

## Screenshots

- [EasyUp settings with the production logo](screenshots/easyup-brand-settings.png)
- [Printed invoice with logo and contact details](screenshots/easyup-invoice-print.png)
- [Parent portal mobile view](screenshots/parent-overview-mobile.png)
- [Teacher attendance after mobile reload](screenshots/teacher-attendance-mobile-after-reload.png)
- [Current demo teacher/parent login error](screenshots/demo-role-login-error-current.png)
- [Current Google Drive video player error](screenshots/demo-role-video-player-error-current.png)
- [Teacher attendance mobile after the final local rerun](screenshots/teacher-attendance-mobile-final.png)
- Parent account create/edit/filter and portal rerun screenshots are in [the parent portal report](../parent-portal-20261222/report.md).
