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
