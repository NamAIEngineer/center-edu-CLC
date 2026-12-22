# Demo teacher/parent entry-point check — 2026-12-23

## Observed

- Read-only Orca browser snapshot and screenshot of `https://demo.center.edu.vn/login` returned HTTP 200 in the isolated profile labelled `Center EDU role audit 2026-12-21`.
- The visible login form has account and password fields, a “Lưu Tài khoản” checkbox, and the “ĐĂNG NHẬP” button. There is no visible center-code input on this page.
- Screenshot: [demo-login-form.png](screenshots/demo-login-form.png), SHA-256 `afffa2daa47da969ca0041fcbb463f08f7ec088dfa9afa05d26c23945c84aad4`.
- A direct non-browser HTTP client received 403 for the same path; the browser page itself loaded successfully.

## Scope and limits

No teacher or parent login was submitted in this check, and no demo records were read or changed. Prior supplied teacher/parent credentials still have the recorded generic login failures. The lack of a center-code field on this page means code `demo` is not a visible field here; it does not prove that the credentials are valid or identify another role-specific entry point. Teacher and parent menu, data-scope and workflow parity remain **UNKNOWN**. A later one-attempt-per-role recheck and its result are in [`../demo-role-login-recheck-20261223/report.md`](../demo-role-login-recheck-20261223/report.md); do not make further attempts without new authentication evidence.
