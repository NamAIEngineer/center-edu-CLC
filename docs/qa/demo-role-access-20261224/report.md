# Demo role access check — 2026-12-24

## Result

**Demo role UI: NOT VERIFIED.** In fresh isolated browser contexts, the supplied management account reached the demo dashboard. One sign-in attempt each for the supplied teacher and parent accounts stayed on `/login` and displayed the generic CenterOnline sign-in error. The evidence does not identify whether the teacher/parent credentials are invalid or the demo rejected them for another reason. No write or CRUD request was sent.

## Local role proof

Using test-created disposable SQLite databases, the current local code passed:

- Parent portal API suite: **6/6**.
- Teacher admin/action suite: **4/4**.
- Teacher timetable edit browser suite: **1/1**.

These local results do not prove exact demo role parity.

## Screenshot

- Demo login screen before entering credentials: [`demo-login.png`](screenshots/demo-login.png). Browser-captured screenshots are ignored by Git and remain in the local workspace.

## Limits / next action

Teacher and parent screens and linked flows remain unknown on the demo. Recheck after the demo owner confirms working role credentials or restores sign-in. No credential was retried after rejection.
