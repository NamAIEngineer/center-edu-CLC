# Teacher, parent and staff permission QA — 2027-01-02

## Verified checkout and data boundary

- **FACT:** QA ran from a clean worktree at `e3f395cdbf127e0323b57bcb031f4c3d81994be2`, matching freshly fetched `origin/main` at the start of this check.
- **FACT:** The parent, teacher and staff browser harnesses each created a disposable local SQLite database and removed it during cleanup. No demo or production account, database, or business record was used or changed.
- **FACT:** The older checkout `/private/tmp/center-edu-whole-app-20261229` retains its existing uncommitted `app.py` and `tests/test_parent_portal.py` edits. QA used a separate clean worktree.

## Results

- **Parent API and teacher admin/timetable unit tests:** `python3 -m unittest tests.test_parent_portal tests.test_teacher_admin_actions tests.test_timetable_teacher_edit_browser -v` — **13/13 passed**.
- **Parent browser workflow:** `tests/browser/parent-portal.mjs` — **PASS**. Admin-created synthetic parent account was edited and reloaded; phone-alias login and logout were covered by unit tests. Browser flow verified multiple linked-child switching, exclusion of an unlinked student, schedule, attendance/results/homework, published notices with drafts hidden, absence request submission and status reload, staff-visible parent origin, and 390 px overview/absence screens with no document overflow. No browser page errors.
- **Teacher browser workflow:** `tests/browser/attendance-session-teacher-workflow.mjs` — **PASS**. Verified assigned class/session scope, denial for unassigned classes and CRM/Sale routes, attendance/homework/departure save and reload, and an accessible 390 px roster whose table fits its card and whose document has no horizontal overflow. No unexpected browser errors.
- **Staff permission tests:** `python3 -m unittest tests.test_staff_permission_groups -v` — **18/18 passed**.
- **Staff permission browser workflow:** `tests/browser/customer-feedback-login-permissions.mjs` — **PASS**. Verified Admin create/edit and reload of multiple permission groups, staff-manager group limits, active-session revocation, no re-grant of revoked groups, logout password clearing, and no browser errors. The EasyUp login heading matched 26 px desktop and 21 px mobile rules across seven viewport widths from 360 to 1440 px; the document, logo, heading and submit button stayed within the viewport, with the button visible. The 390 px permission form had no horizontal overflow.

## Reviewed screenshots

- Parent mobile dashboard: `docs/qa/whole-app-recheck-20270102/roles/parent/05-parent-overview-mobile.png`
- Parent request origin on staff screen: `docs/qa/whole-app-recheck-20270102/roles/parent/09-staff-pending-parent-request-origin.png`
- Teacher mobile attendance after reload: `docs/qa/whole-app-recheck-20270102/roles/teacher/09-mobile-attendance-reloaded.png`
- Teacher denial for an unassigned class: `docs/qa/whole-app-recheck-20270102/roles/teacher/00c-teacher-cross-class-denied-vietnamese.png`
- Mobile EasyUp login: `docs/qa/whole-app-recheck-20270102/roles/permissions/02-login-mobile.png`
- Existing staff permission edit: `docs/qa/whole-app-recheck-20270102/roles/permissions/03-admin-edit-existing-staff-permissions.png`
- Active-session permission revocation: `docs/qa/whole-app-recheck-20270102/roles/permissions/08-existing-session-after-training-permission-revoked.png`

## Scout blocker and limits

- **FACT:** ORCA dispatch `ctx_362e64938421` is still active for the teacher/parent source scout. Its terminal is live and idle in the old worktree `/Users/nam/orca/workspaces/center-edu-rebuild/class-create-demo-parity-20261208`; its screen says `Not logged in`. The assigned scout report is absent from this clean checkout.
- **FACT:** An ORCA request to mark the task blocked was rejected because its Dispatch is active. No worker was stopped, logged in, or answered at an interactive prompt.
- **UNKNOWN:** Exact authenticated teacher/parent behavior and full workflow parity on `demo.center.edu.vn`; the QA above is local synthetic evidence only. Mobile app parity is also unverified.

## Status

Local parent, teacher and staff-permission role checks passed on current `origin/main`. No runtime code changed in this slice. Whole-app acceptance and exact authenticated demo-role parity remain **IN_PROGRESS**.
