# Demo teacher and parent login recheck — 2026-12-23

## Observation

The reference login page is `https://demo.center.edu.vn/login`. A read-only snapshot showed only account, password, remember-account and sign-in controls; no center-code field is visible.

In separate isolated Orca browser profiles, I submitted one login attempt for the supplied teacher account and one for the supplied parent account. Each returned the same generic message asking the user to check the account name and password. No teacher or parent portal was entered. The reason is unknown; this does not identify whether an account, credential or another authentication requirement is responsible.

Screenshots show only the generic error with blank credential fields:

- [Teacher login rejected](screenshots/teacher-login-rejected.png)
- [Parent login rejected](screenshots/parent-login-rejected.png)

## Data boundary and limits

- No demo student, family, class, attendance or assessment records were opened or changed.
- The remember-account checkbox was unchecked. The tabs were closed after the check, and the new isolated parent browser profile was deleted.
- No additional credential attempts were made. Teacher and parent demo screen, role permission and workflow parity remain **UNKNOWN**.
- Existing local synthetic teacher and parent workflow evidence remains in `docs/qa/teacher-role-browser-20261222/report.md` and `docs/qa/parent-portal-20261222/report.md`; it does not establish demo parity.

## Supplied reference video — read-only later samples

- The Drive preview played without downloading the 71-minute file. Later samples at 40:26, 60:43, 1:06:40 and 1:10:00 showed CenterOnline management pages for course detail, class schedule/lesson content, daily evaluation and staff/permission lists.
- These samples do not show a teacher or parent signed-in portal. The visible `CO Teacher` browser tab in the recorded desktop is not evidence of its contents. No account sign-in, demo record access or demo write was performed during video inspection.
- Exact demo teacher/parent navigation and workflows remain **UNKNOWN**; the video samples do not resolve the earlier failed sign-ins.
