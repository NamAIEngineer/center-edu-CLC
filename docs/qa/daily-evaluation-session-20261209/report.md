# Daily evaluation session parity check

## Reference behavior observed

On the authenticated demo route `/training/daily-evaluation-v2`, the workflow starts with class status, class, and lesson selectors. Selecting a class and lesson shows the enrolled-student roster, evaluated/published counts, a class-wide comment, an “Đánh giá nhanh” action, and per-student evaluation actions. The quick form accepts rubric scores and comments per student and has a publish checkbox. The per-student form shows the same rubric; the demo warns that a published evaluation can only be changed by a manager. Demo inspection was read-only.

## Local behavior after the fix

The local route now follows the same class → lesson → roster sequence. It reads lessons from the existing timetable, gets active criteria from the existing daily-evaluation setup records, and supports both per-student and quick whole-class entry. Class comments and rubric scores persist on save and after reload. Existing report/API consumers still receive a normalized 0–10 score, calculated from the configured rubric percentages.

The API validates that the selected lesson belongs to the class and that each student is enrolled. Batch saves run in a SQLite write transaction. Published rows are editable by Admin or Staff with the `Quản lý đào tạo` permission group; teachers and other Staff receive a server-side denial. Students can read only their own evaluation and cannot write.

## Browser evidence

The Playwright run used a disposable local SQLite database and synthetic seed data. The test completed class and lesson selection, roster render, rubric scoring, publish, class comment, reload persistence, teacher edit lock, and mobile rendering without browser errors.

- [01 — Class and lesson roster](screenshots/01-class-session-roster.png)
- [02 — Quick rubric scoring](screenshots/02-quick-evaluation-modal.png)
- [03 — Saved and published](screenshots/03-evaluated-and-published.png)
- [04 — Persisted after reload](screenshots/04-persisted-after-reload.png)
- [05 — Teacher cannot edit published evaluation](screenshots/05-published-edit-lock.png)
- [06 — Mobile layout](screenshots/06-mobile-session-screen.png)

## Proof run

- `python3 -m unittest tests.test_daily_evaluation_detail -v` — 2 tests passed, including API writes, authorization by role/group, score bounds, publication lock, and reload persistence.
- `node tests/browser/daily-evaluation-session-flow.mjs` — passed 8 workflow steps; captured the screenshots above.
- `node tests/browser/daily-evaluation-setup-flow.mjs` — setup navigation and daily-evaluation rubric create/edit/reload/delete passed with no browser errors.
- `python3 -m py_compile app.py`, `node --check static/app.js`, `node --check tests/browser/daily-evaluation-session-flow.mjs`, and `git diff --check` — passed.
- No workspace, demo, or production database was modified. The browser test deleted its disposable database on exit.

## Remaining boundary

The legacy evaluation table remains unique by `(class_id, student_id, session_date)`. Therefore, two separately scheduled lessons for the same class on the same calendar date still share one evaluation record. The observed demo flow and the supplied customer request use separate weekly lesson dates; same-day double sessions were not confirmed. The local rubric falls back to “Đánh giá chung /10” when no active rubric is configured for the course.

This is a route-level parity fix, not evidence that every Center EDU screen and role has passed the full application audit. `main` contains earlier CRM fixes, but the VPS deployment is still pending secure SSH authentication.
