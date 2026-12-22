# Class hours initialization — 2026-12-23

## Finding and fix

The demo class form reference shows the selected course's total hours filled in. In EasyUp's create-class form, the selected course already supplied its session count, fee method and daily evaluation, but the hours field stayed blank. The form's course-sync function did not read the course's `hours` value.

The create wizard now fills hours at initial render and when a different course is selected, while the field is untouched. Once a user edits the class hours, further course changes leave that entered value alone. This keeps the source of truth in the existing course/class fields and adds no new API or database behavior.

## Evidence

- Demo reference: [`class-create-step1-20261208.png`](../class-create-demo-parity-20261208/screenshots/demo-reference/class-create-step1-20261208.png) shows a selected course with `20` hours filled in.
- Before: [`regression-before-fix.png`](screenshots/regression-before-fix.png) shows the same create form with configured `6` hours missing.
- After default: [`after-default-hours.png`](screenshots/after-default-hours.png) shows the configured `6` hours at first render.
- After manual override: [`after-manual-override.png`](screenshots/after-manual-override.png) shows the user's entered `8` hours before save; the browser test confirms `8` in the persisted class response.
- Full flow captures: `screenshots/baseline/`, `screenshots/after/`, and `screenshots/after-persistence-check/`.

## Test result

All test runs used the existing Playwright workflow against a new temporary SQLite database. The workflow creates synthetic course, room, student and class data; its `finally` block closes the browser/server and removes its temporary database directory. It did not use the workspace or demo database.

1. Before adding the regression, `CENTER_EDU_VISUAL_CAPTURE_DIR='/private/tmp/center-edu-class-list-detail-20261222/docs/qa/class-hours-default-20261223/screenshots/baseline' node tests/browser/customer-feedback-class-flow.mjs` passed the existing create, schedule, roster, syllabus, reschedule/cancel/replace workflow with a clean browser console.
2. Before the fix, the added regression failed twice with `hours should initialize from the default course`: actual `''`, expected `'6'`. The exact runs were `CENTER_EDU_VISUAL_CAPTURE_DIR='/private/tmp/center-edu-class-list-detail-20261223/docs/qa/class-hours-default-20261223/screenshots/regression-before-fix' node tests/browser/customer-feedback-class-flow.mjs` and `CENTER_EDU_VISUAL_CAPTURE_DIR='/private/tmp/center-edu-class-list-detail-20261223/docs/qa/class-hours-default-20261223/screenshots/regression-replay-before-fix' node tests/browser/customer-feedback-class-flow.mjs`.
3. After the fix, `CENTER_EDU_VISUAL_CAPTURE_DIR='/private/tmp/center-edu-class-list-detail-20261222/docs/qa/class-hours-default-20261223/screenshots/after-persistence-check' node tests/browser/customer-feedback-class-flow.mjs` passed. Assertions cover initial course hours, course switching before manual edit, preservation after manual edit, persisted class hours, schedule validation/retry, roster entry and the existing adjacent class workflows.

## Release state and scope

This is a local runtime change on the EasyUp audit branch. It has not yet been pushed to `main` or deployed. The exact production class-create save flow has not been written to or tested in the live system in this pass. This report verifies only the class-hours default and the existing local class workflow; all-app parity, other roles and screens remain open in [`HANDOFF.md`](../../parity/HANDOFF.md).

## Release correction — 2026-12-23

The release state above records the point when this report was first written and is superseded by the following proof. Commit `811f673c8b12e70e3a63467bc2d4cc6d5502042e` was subsequently pushed to `origin/main` and the existing release agent reported it deployed. Independent public GETs returned `/api/health` `ok: true` and `/modules/training_routes.js` SHA-256 `82cf2b956fe39e27a62713b77531a65465d6fd4827ce8a1964592e31924e42d1`, matching this checkout. No production class record was created or edited. The production class-create save and roster flow remain open.

## Follow-up — demo course selection parity — 2026-12-23

- **Demo observation:** a fresh, read-only visit to `/training/class/create` showed `Chọn khóa học` with no course selected and blank session/hour totals. Selecting a course populated its session and hour defaults; both fields remained editable. The existing demo reference also shows the populated values (`10` sessions and `20` hours).
- **Local defect and fix:** EasyUp selected the first course automatically and made the session count read-only. The wizard now requires an explicit course selection, fills course totals only after selection, and allows a user to edit sessions. Course changes refresh untouched defaults while retaining any session/hour value the user has already edited. This uses the existing form and course data; it adds no API or database behavior.
- **Visual evidence:** [demo's fresh create form](class-create-demo-parity-20261223/screenshots/demo-class-create-step1-20261223.png), [EasyUp create form opened from the list](class-create-demo-parity-20261223/screenshots/class-create-opened-from-list.png), [selected course and editable totals](class-create-demo-parity-20261223/screenshots/class-info.png), [two weekly schedule slots](class-create-demo-parity-20261223/screenshots/class-schedule.png), and [saved class roster entry point](class-create-demo-parity-20261223/screenshots/class-students-step.png). These are synthetic/local or read-only demo captures; no demo or production class was created.
- **Proof:** `node tests/browser/customer-feedback-class-flow.mjs` passed on disposable SQLite, including explicit course selection, filled defaults, manual override preservation, class create, two weekly schedules, roster, syllabus and reschedule/cancel/replace history, with a clean browser console. `python3 -m unittest tests.test_class_weekly_schedule_feedback tests.test_class_weekly_slots tests.test_r19c_class_management -v` passed **23/23**. `node --check` on the changed runtime/test files and `git diff --check` passed.
- **Release status:** this parity correction is tested locally and has not yet been committed, pushed or deployed. The production class-create/save flow remains untested with writes; the demo showed no supported delete action, so no live class was created. `TRN-006` and full-app acceptance remain open.

## Release correction — deployed and checked live — 2026-12-23

- Commit `2fdcc802e8e5200f62c288003a985104d12d9dc1` is on `origin/main` and was deployed by the existing VPS release agent. Its receipt reports an integrity-checked SQLite backup at `/var/lib/center-edu-backups/pre-2fdcc802e8e5200f62c288003a985104d12d9dc1-20261223.sqlite3` (mode `0600`, 946176 bytes), active service, internal/public health success, and no production business-record writes or DB restore.
- Independent public GET `/api/health` returned `ok: true`. The cache-busted `/modules/training_routes.js` SHA-256 `c3d9493b7c0694b494668b089d2f8551059337d4f2f8a9feaa00b21251c147d6` matched the local candidate exactly.
- An independent authenticated production browser opened `/training/class/create` read-only. It showed `Chọn khóa học`; initial session and hour totals were blank; no class POST occurred; there were zero page errors. The visually inspected screenshot is [production class-create form](class-create-demo-parity-20261223/screenshots/production-class-create-form.png).
- The production save/enroll/reload flow is still not tested with writes because the demo has no supported delete action and no production class was created. `TRN-006` and whole-app acceptance remain open.
