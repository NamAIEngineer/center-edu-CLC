# Local role and reduced-motion recheck — 2026-12-23

## Results

- `tests/browser/customer-feedback-login-permissions.mjs` — **PASS**. Against disposable SQLite it checked responsive login sizing, independent staff permission-group selection and edit/reload, logout overlay reset, and computed loading-indicator styles. With reduced motion, the tested parent/homework/evaluation/button/class-wizard spinners stop repeating and transitions/scroll animation are disabled. With default motion, the tested indicators keep their expected continuous animation durations.
- `tests/browser/attendance-session-teacher-workflow.mjs` — **PASS**. A synthetic teacher updated an assigned session's attendance, homework and departure data; reload preserved the values; an unassigned date stayed denied. The 390 px attendance form displayed all labeled fields and remained usable after reload.
- `tests/browser/parent-portal.mjs` — **PASS**. A synthetic parent account remained scoped to its linked child through reload, visited overview/schedule/results/class notices, logged out, and fit a 390 px mobile viewport.
- Each browser test used its own temporary SQLite database and closed/removed it in the test cleanup path. No workspace, demo or production database was used.

## Screenshots

- [Teacher attendance after reload at mobile width](screenshots/teacher-attendance-mobile-reloaded.png)
- [Parent overview at mobile width](screenshots/parent-overview-mobile.png)

These screenshots are local synthetic QA states. The computed-style reduced-motion assertions passed, but these screenshots are not a visual screenshot of a spinner while reduced motion is enabled.

## Limits

The tests prove the local EasyUp role workflows and motion policy exercised above. They do not establish exact teacher/parent parity with the authenticated demo; the supplied demo role credentials each previously returned the same generic login error. `TCH-001`, `PRT-001`, `MOTION-001` and whole-app acceptance remain open.
