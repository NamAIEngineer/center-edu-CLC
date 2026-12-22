# Teacher role browser audit — 2026-12-22

## Result

- Local teacher-facing browser workflows passed on disposable SQLite databases: timetable/week view and CSV, attendance by assigned class/session/date, daily evaluation scoring and publish, class comments, homework assignment and review, student submission/download, and mobile rendering.
- Teacher scope checks passed for an assigned session and denied an unassigned date. The class-teacher path retains its expected class-wide access.
- Admin teacher operations passed for password change, branch transfer, class-assignment lock guard, and reload persistence.
- Thirty-five screenshots from the local synthetic fixtures are in [`screenshots/`](screenshots/). Selected screens were visually reviewed.
- This does not establish teacher-screen parity with the demo. The supplied teacher login was rejected by the demo login, so the reference role UI remains unobserved.

## Browser checks

- `attendance-session-teacher-workflow.mjs` — pass: assigned session/date attendance, homework status and reload, departure request persistence, and denial outside the teacher's session assignment.
- `daily-evaluation-session-flow.mjs` — pass: class/session selection, roster, rubric scoring, publish, class comment, reload persistence, published-edit lock, and mobile render.
- `homework-session-workflow.mjs` — pass: class → lesson → roster → score/comment; student scope → submit → upload/download; assignment create/reload; mobile table remains inside its horizontal scroll container.
- `feedback-attendance-materials.mjs` — pass: route navigation, material CRUD/reload/delete, attendance completion save/reload, no browser page or console error.
- `teacher-timetable.mjs` — pass: teacher timetable link, persisted session, week grid, CSV export, reload.
- `teacher-admin-actions.mjs` — pass: password change, branch transfer, related-class account-lock guard, reload.

These runs used new temporary databases under the OS temp directory. Their synthetic rows and SQLite files were removed after each run. Screenshots retain only synthetic QA records.

## Parent role — follow-up on 2026-12-22

The earlier parent-access findings above describe the pre-feature baseline. The local implementation gap has since been closed for a read-only, child-scoped portal. See [`../parent-portal-20261222/report.md`](../parent-portal-20261222/report.md) for API, browser, security-boundary, and screenshot evidence.

The live demo parent credential was rejected, so exact parent UI parity remains unverified. Local parent messaging, absence requests, and support-request workflows are still missing; public CenterOnline descriptions identify these as parent app capabilities, but no authenticated demo evidence or matching local workflows were available.
