# Training menu and report fetch recovery — 2026-12-09

## Scope

This is a bounded navigation and error-recovery release slice. It does not claim full application parity or acceptance.

The pinned demo menu export dated 2026-12-07 contains the routes `Đánh giá hàng ngày` (`/training/daily-evaluation-v2`), `Bài tập về nhà` (`/training/homework`), `Đánh giá hàng ngày` under reports (`/report/training/daily_evaluation/index`), and `Đánh giá hàng ngày` under settings (`/setup/daily-evaluation`). This run used that existing export for menu presence; it did not capture a fresh authenticated demo session or compare the detailed screen visuals against the live demo.

## Change

- Restored the three training/report entries and the settings entry to the local navigation. Existing `canReadRoute` policy filtering still controls which roles see each entry.
- Kept `/training/elearn/exam_first_test` hidden because its current local screen is a generic document view and its demo workflow has not been verified.
- Enforced the existing `route_allowed` policy for teacher and student report run/export requests. Students, who have no report routes in the local permission policy, now receive 403 for both endpoints.
- Scoped teacher rows to their assigned classes across the data-bearing training and teacher report adapters, including class summaries, attendance, evaluations, tests, enrollment, homework, schedule, and student lists. Missing actor identity fails closed.
- Restricted tuition and reserve reports to administrators and staff with the finance permission group. Teacher and training-only staff report run/export requests for those routes receive 403. Student report run/export remains denied by the role policy.
- The captured reference spec had no columns for the daily-evaluation report, which caused the local renderer to discard otherwise available rows and show a blank table. Added seven columns based on the persisted evaluation fields and marked each `INFERRED_LOCAL_CONTRACT`; the exact live-demo table columns remain unverified.
- Kept the existing localized network-failure guidance and `Thử lại` recovery action; no evidence identifies the cause of the earlier localhost fetch failure.

## Proof

- `PYTHONPATH=. python3 -m unittest discover -s tests -p 'test_*.py'` — **285 passed** after the reserve-query regression fix and final report-column/actor-scope changes. Tests use temporary databases. One legacy suite rewrote six tracked lesson-plan screenshots; those exact files were restored from `origin/main` afterward.
- The API fixture proves positive and negative class scope across representative daily-evaluation, attendance, test, enrollment, homework, schedule, absence, student-list, and teacher-hour reports. It also verifies teacher CSV export cannot expose another class, students cannot run/export reports, and finance reports are denied to teacher role. Staff route-policy checks distinguish training-only from finance permission groups. The teacher-hours fixture pins its seeded November date window.
- A read-only release review found that reserve-report search by contract code could become ambiguous after adding the teacher-scope join. The reserve search/date predicates now qualify their `finance_reserves` columns, and the API fixture verifies teacher-owned contract search, exclusion of another teacher's contract, and admin visibility. The focused regression test passed after this fix.
- `tests/browser/daily-evaluation-setup-flow.mjs` — **PASS**: open the settings menu, create an evaluation, create/edit/delete a criterion, edit the evaluation, reload and verify persistence, then delete the QA evaluation. Uses and removes a disposable SQLite database.
- `tests/browser/feedback-attendance-materials.mjs` — **PASS**: open the three restored routes through the navigation menus, verify the daily-evaluation report headers, create/edit/reload/delete a material, save attendance homework completion and verify it after reload. Uses and removes a disposable SQLite database.
- `tests/browser/report-register-learning-retry.mjs` — **PASS**: inject a report request network failure, verify Vietnamese recovery text and retry control, then retry and verify the report renders. Uses and removes a disposable SQLite database.
- `node --check` for the changed source and browser scripts, and `git diff --check` — **PASS**.
- The screenshot used for the original `Failed to fetch` report was on `127.0.0.1:19989`; that port was not listening when checked in this session. A disposable local report server returned successfully after retry. Production `/api/health` returned 200 and its served `app.js` hash matched this release base. The exact cause of the earlier local failure remains **unknown**.
- A VPS deployment attempt reported HTTP health checks as 200 and SQLite integrity as `ok`, but its live-versus-backup logical-content comparison returned `database_unchanged=no`; the deployment script reported `rollback_performed=yes`. This release is therefore **not recorded as deployed**. The public health endpoint still returns 200, but the current release pointer and production DB path have not been re-confirmed over SSH. The next deploy must point the service at a new production DB path and preserve the current DB file; the service unit now honors `CENTER_EDU_DB` for that purpose.

## Screenshots

- [Settings menu with the evaluation entry](screenshots/daily-evaluation-menu-open.png)
- [Create evaluation form](screenshots/daily-evaluation-create-dialog.png)
- [Criterion edited and saved](screenshots/daily-evaluation-criterion-updated.png)
- [Evaluation persisted after page reload](screenshots/daily-evaluation-after-reload.png)
- [QA evaluation deleted](screenshots/daily-evaluation-deleted.png)
- [Daily-evaluation workflow screen](screenshots/daily-evaluation-screen.png)
- [Homework screen](screenshots/homework-screen.png)
- [Daily-evaluation report with inferred columns and explicit empty state](screenshots/daily-evaluation-report-screen.png)
- [Report network error with retry](screenshots/report-register-learning-network-error.png)
- [Report recovered after retry](screenshots/report-register-learning-recovered.png)

## Remaining coverage

The entrance-test screen remains an unresolved demo-parity gap. The saved demo export confirms menu entries only; a current live comparison of these detailed screens, exact daily-evaluation report columns, other role workflows, and untested CRUD paths is still outstanding. This release slice covers training/teacher reports and does not establish the role/API matrix for unrelated CRM, Sale, finance, or center routes. The report-retry test validates recovery behavior under an injected network failure and does not identify the cause of the user's prior localhost failure.
