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

- The demo is reachable: the existing manager session in the ORCA default profile is authenticated and shows the CRM prospect list and training routes.
- Rechecked the supplied teacher and parent logins in an isolated role-audit profile. Each submission returned the demo's generic “Đăng nhập không thành công” message and stayed on the sign-in page. No teacher or parent screen was reached, so exact navigation, actions, and data scope for those demo roles remain unverified. The screenshot contains only the generic error, with no entered credentials. Earlier manager-side reads found matching teacher and parent records marked active; the cause of the login failures is unresolved and no password was reset.
- The supplied Google Drive preview now plays in the isolated ORCA browser. A sampled frame around 09:50 shows the management CRM prospect list, not a teacher or parent app. The transcript control is disabled, and Google Drive blocked the separate download after its “Vẫn tải xuống” confirmation with a high-traffic quota message. This video therefore does not provide role-portal evidence.
- Public app references, separate from the live demo: the [CO Teacher Google Play page](https://play.google.com/store/apps/details?hl=vi&id=vn.omt.centeronline.teacher) describes class lists, attendance, daily evaluations, tests, lesson-content edits, student information, leave/substitution, communication, schedules and notices. Its public screenshots show a teacher menu and an attendance roster. The [CenterOnline parent app page](https://play.google.com/store/apps/details?hl=vi&id=vn.omt.centeronline) describes learning updates and center notices; its screenshots show login, home, class posts and account screens. The [provider role page](https://center.edu.vn/details/32/vai-tro-cua-centeronline-doi-voi-giao-vien-phu-huynh-cua-trung-tam) also lists parent progress/attendance, two-way communication, class activities, absence requests and support.
- The local teacher flows cover attendance, evaluations, homework/tests, materials, timetable and departure requests. The local parent portal covers overview, schedule, progress and class notices. Local parent messaging, absence requests, support requests and account/profile screens are not implemented. The public app pages suggest these are feature gaps, but do not establish how the EasyUp demo configures them; keep them open until the reference role can be authenticated and workflows confirmed.

## Release and deploy limits

- Public production `/api/brand` already returns the requested name, address, hotline, website and logo. The invoice UI/print test passed locally using that production logo on a disposable database.
- GitHub `main` was at `a76c75f` before this fix; commit `c13295c` is now pushed to `origin/main`. Post-push GET checks still show production `/app.js` differs from the local release and `/modules/parent_portal.js` returns 404. The repository has no automatic deployment workflow, so the VPS is not updated by the Git push.
- ORCA has no connected VPS terminal or saved remote environment in this session. The available terminal is local, so VPS deployment remains unavailable through an authenticated channel.
- No demo or production database was modified. Public production checks were GET-only.

## Screenshots

- [EasyUp settings with the production logo](screenshots/easyup-brand-settings.png)
- [Printed invoice with logo and contact details](screenshots/easyup-invoice-print.png)
- [Parent portal mobile view](screenshots/parent-overview-mobile.png)
- [Teacher attendance after mobile reload](screenshots/teacher-attendance-mobile-after-reload.png)
- [Current demo teacher/parent login error](screenshots/demo-role-login-error-current.png)
- [Teacher attendance mobile after the final local rerun](screenshots/teacher-attendance-mobile-final.png)
- Parent account create/edit/filter and portal rerun screenshots are in [the parent portal report](../parent-portal-20261222/report.md).
