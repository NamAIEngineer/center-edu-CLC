# EasyUp app access, teacher and parent workflow recheck — 2026-12-22

## Scope and isolation

Re-ran the three existing browser workflows on `main` using independent disposable SQLite databases. Each test creates synthetic local users/records and removes its database during cleanup. No workspace, demo or production database was opened for writes.

## App management

- `tests/browser/app-management-invoice-workflow.mjs` — **PASS**.
- Verified registration create, activation, linked app-fee invoice creation, partial and full payment synchronization, lock/unlock, unlinked registration deletion and staff action permissions.
- 390 px mobile overflow measured as 0.
- Screenshots: `app-management/` (17 captures), including partial/full paid states, confirmation dialogs, mobile list and Sale role actions.

## Parent

- `tests/browser/parent-portal.mjs` — **PASS**.
- Verified parent record create/edit and password update, linked-child-only portal access, overview/schedule/progress/updates sections, reload persistence, logout and 390 px layout.
- Screenshots: `parent/`.

## Teacher

- `tests/browser/attendance-session-teacher-workflow.mjs` — **PASS**.
- Verified assigned-session roster, attendance/homework/departure saves and reload, 390 px save/reload, and API denial when the teacher requests a date outside their assignment. Only the expected out-of-scope request returned 403; browser errors were empty.
- Screenshots: `teacher/`.

## Limits

These are local role/workflow checks, not exact demo parity. The supplied demo teacher and parent logins previously returned a generic authentication error; no successful reference portal session is established here. Parent messaging, absence requests and support also remain unknown against the demo. The screenshots use the isolated local tenant branding, so they do not establish EasyUp brand parity for role portals.
