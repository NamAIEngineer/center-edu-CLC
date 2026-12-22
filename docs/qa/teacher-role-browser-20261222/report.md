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

## Parent access gap

- The live demo's supplied parent login was rejected; no authenticated parent route could be inspected.
- Local parent-management records already hold a username, password hash, and linked student IDs. They are not connected to authentication: the `users.role` constraint excludes `PARENT`, and login lookup searches only `users`. On a disposable SQLite database, I created a synthetic parent record linked to one synthetic student; login with that record returned HTTP 401 `INVALID_CREDENTIALS`. This confirms the existing parent record cannot sign into the app.
- There is no parent login/session policy or parent portal route to verify. This is a real implementation gap, not a UI-only gap.
- CenterOnline's public parent-app description confirms learning updates and center notifications; its role description adds attendance/progress, teacher communication, class media/lessons, absence requests, and support feedback. Those are reference-level requirements, not evidence that this app implements them.

## Evidence limits

The source demo role credentials were rejected and the sampled Google Drive video frames did not show a parent portal. A parent login and child-specific data scope therefore remain unimplemented and unverified. We need an accepted parent account or demo screens before claiming exact parent-role parity. The public role descriptions support a future scope definition but do not specify all data-sharing and account-linking rules.
