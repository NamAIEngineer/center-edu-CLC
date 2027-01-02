# Class creation, roster and schedule QA — 2027-01-02

## Verified checkout and data boundary

- **FACT:** QA ran on current `main` commit `7fc678ba8bf55a9699805e66517f0dd0635fd0e8`; this commit contains the preceding docs-only QA evidence, not a runtime change.
- **FACT:** The browser workflow created its own temporary SQLite database and removed it in `finally`. No workspace, demo or production business data was written.

## Results

- `python3 -m unittest tests.test_class_weekly_slots tests.test_training_timetable_lane tests.test_class_weekly_schedule_feedback tests.test_r19c_class_management -v` — **37/37 passed**.
- `node tests/browser/customer-feedback-class-flow.mjs` — **PASS**. The flow created and edited a student, exercised pending/retry and duplicate-submit prevention, created a class, configured two weekly lesson slots with rooms and teacher assignments, retried an intentionally failed schedule save, opened the student roster as step 3, enrolled students, reloaded the roster, edited the class schedule and reloaded its detail. Class schedule history and teacher/assistant assignments persisted.
- At 390 px, the wizard shell/header, two-session schedule, roster, and edited class remained inside the viewport. The roster showed an explicit horizontal-scroll hint where additional columns were present.
- The schedule save error shown in one screenshot was intentionally injected by the browser test. The first attempt created no timetable rows; the second attempt succeeded and opened the roster step.
- No unexpected page or console errors occurred; only the test's deliberate retry failures were observed.

## Reviewed screenshots

- Two weekly sessions and assignment controls on mobile: `docs/qa/whole-app-recheck-20270102/class-flow/class-schedule-mobile.png`
- Roster as wizard step 3 after schedule save: `docs/qa/whole-app-recheck-20270102/class-flow/class-students-step-after-schedule-save.png`
- Enrolled students after reload on mobile: `docs/qa/whole-app-recheck-20270102/class-flow/class-roster-mobile-after-enroll.png`
- Editing schedule on mobile: `docs/qa/whole-app-recheck-20270102/class-flow/class-edit-mobile.png`
- Deliberate save failure with retained retry path: `docs/qa/whole-app-recheck-20270102/class-flow/class-schedule-save-error.png`

## Limits

- **FACT:** The reported save and post-create navigation problems did not reproduce in this local end-to-end flow.
- **UNKNOWN:** Exact demo step order, date-picker details and persistence for the same workflow. The demo was not accessed in this slice.
- No runtime code changed. Local class workflow evidence passes; exact demo parity and whole-app acceptance remain **IN_PROGRESS**.
