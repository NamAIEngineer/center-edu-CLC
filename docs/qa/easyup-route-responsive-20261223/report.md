# EasyUp route, responsive and role recheck — 2026-12-23

## Result

No local route-wide layout, page JavaScript, API transport, or stuck-loader defect was reproduced in this pass. The CRM post-save, teacher and parent workflows passed on isolated SQLite databases. These results do not establish full demo parity or finish the whole-app goal.

## Route and viewport coverage

- Navigated all **137** routes from a newly bootstrapped local SQLite database at widths **360, 390, 430, 768, 1280 and 1440 px**: **822** route/viewport checks, no document/body horizontal overflow above 2 px, route timeout, stuck overlay, or browser error.
- Captured **82 settled screenshots** for representative CRM, training, finance, report, setup, staff, teacher and parent routes at 390 px and 1440 px. The test waited for the shared request-feedback loader to close before capture.
- A second pass observed requests across all 137 admin routes: **0** same-origin API responses at 400+, **0** failed API requests, **0** page errors and **0** request-feedback loaders still visible after the 5-second limit.
- These tests use a fresh local admin database. They check route rendering and the page shell; they do not claim full CRUD on every route or each role.

Screenshots from the settled route scan:

- [CRM prospect list at 390 px](screenshots/screen-390-crm_potential_index.png)
- [Class list at 390 px](screenshots/screen-390-training_class.png)
- [Invoice list at 390 px](screenshots/screen-390-finance_bill_index.png)
- [Parent list at 390 px](screenshots/screen-390-center_parent_index.png)
- [Class list at 1440 px](screenshots/screen-1440-training_class.png)

## CRM post-save workflow

Re-ran `tests/browser/potential-postsave-actions.mjs` against a new disposable local database. **PASS**, with no browser or console errors. It created/reloaded a lead, exercised care/trial/test/score/wait-list/call, converted through contract to linked student and guardian, created a prepaid invoice, checked Sale's hidden financial actions and 403 write boundary, and confirmed lead deletion retained independent contract history. Mobile and desktop action-menu bounds and the long-form Save path were included. The database and sidecars were removed after the run.

- [Admin action menu](screenshots/crm-01-admin-post-save-actions.png)
- [Contract list after reload](screenshots/crm-07aa-contract-list-after-reload.png)
- [Prepaid invoice form](screenshots/crm-08-prepaid-invoice-form.png)
- [Sale action menu](screenshots/crm-11-sale-created-customer-actions.png)
- [Sale care form](screenshots/crm-12-sale-created-customer-care-form.png)

## Teacher and parent local flows

Re-ran both self-contained browser workflows with temporary SQLite databases. Both databases were removed after the tests.

- **Teacher — PASS:** assigned-session attendance, homework and departure save/reload; unassigned-session access remains denied; teacher navigation omits CRM/Sale and their screen-spec APIs return 403; 390 px roster has no page overflow. Evidence: [assigned roster](screenshots/teacher-01-session-teacher-roster.png), [saved session](screenshots/teacher-02-session-teacher-saved.png), [mobile roster](screenshots/teacher-07-mobile-attendance-roster.png), [unassigned access denied](screenshots/teacher-06-unassigned-date-denied.png).
- **Parent — PASS:** create/edit linked account and password, filters, linked-child-only portal, overview/schedule/results/class notices, reload/logout, and 390 px layout. Evidence: [overview](screenshots/parent-01-parent-overview-desktop.png), [schedule](screenshots/parent-02-parent-schedule-desktop.png), [learning results](screenshots/parent-03-parent-progress-desktop.png), [class notices](screenshots/parent-04-parent-updates-desktop.png), [mobile overview](screenshots/parent-05-parent-overview-mobile.png).

## Demo and teacher/parent evidence boundary

The public demo login form returned HTTP 200 on a read-only GET and exposes username/password inputs; no center-code input appears in the form. The supplied teacher and parent credentials were not retried in this pass because earlier attempts returned the generic login failure. Exact authenticated demo role menus and actions remain **UNKNOWN**.

The customer-shared Drive file resolves as an MP4 of about 71 minutes and 3.76 GB. Only sparse seeks at 0, 10, 20 and 30 minutes were inspected; they showed the public product site, a populated admin CRM screen, and finance contract screens. A CO Teacher Google Play tab was visible in one sampled frame, but no authenticated teacher or parent flow was observed. Later seek attempts returned invalid/range data, so this report does not claim the video covers those roles.

Official app descriptions identify a broader reference feature scope than the authenticated local role evidence proves: CO Teacher lists class management, attendance, per-lesson review/evaluation, test grading, lesson-content adjustment, student information, leave/replacement requests, parent/student communication, weekly/monthly schedule and center notifications. The parent app is described as showing learning status and center notices. These listings are evidence of published app capabilities, **not** proof that the demo web login exposes each function. [CO Teacher on Google Play](https://play.google.com/store/apps/details?id=vn.omt.centeronline.teacher&hl=en), [CenterOnline parent app on Google Play](https://play.google.com/store/apps/details?id=vn.omt.centeronline&hl=en)

The local teacher evidence covers attendance, homework, departure and scoped navigation. Parent evidence covers child-scoped learning overview, schedule, results and notices. Leave/replacement, teacher-parent messaging, test grading, lesson-content editing, and exact demo behavior remain open until the corresponding web or app behavior can be inspected. No feature was added from the listings alone.

## Production and data safety

Public GET checks returned `/api/health` HTTP 200. Cache-busted `/app.js` and `/app.css` HTTP 200 bodies matched the current checkout exactly:

- `app.js`: `e2c16738d6ec469137677a0038e079d5193450c395857c1aa2cbe5812e99da6a`
- `app.css`: `38f42f4e9ca133538b1b402f6a0b844d2719a40e0d17df4ff8c586e441ef891c`

No production or demo database writes occurred. No runtime code changed in this pass, so no deployment was needed. Exact release SHA is still taken from the designated VPS agent's receipt; the public health endpoint does not expose it.

## Remaining work

Teacher/parent authenticated demo parity, the official mobile-app versus local web-flow boundary, remaining route CRUD and role coverage, finance print fields absent from the local billing model, report formulas, settings/branch behavior, and whole-app motion/accessibility interaction coverage remain open in `docs/parity/MATRIX.csv`. The EasyUp audit remains active.
