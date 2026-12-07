# Customer class-flow verification

Date: 2026-12-08  
Scope: compare the class list and create form with the live Center EDU demo; verify local class creation, recurring weekly sessions, enrollment, edit schedule and reference-load recovery.  
Environment: local app with a fresh SQLite database in a temporary directory; the browser test removes it after completion. The live demo was inspected read-only.

## Live demo comparison

The live demo was opened at `/training/class` and `/training/class/create`. Screenshots are `screenshots/demo-class-list-live.png` and `screenshots/demo-class-create-step-1-live.png`.

- Both versions use the same three-step class flow: class information, schedule, then students.
- The captured demo viewport shows center, course, class name and code as separate fields, session counts, Vietnamese/foreign teacher session counts, start/end dates, a radio group for fee method and a daily-evaluation dropdown. The local form now follows that visible field order, marks required fields, uses a native date picker, shows fee-method radio buttons and selects daily evaluation from the selected course's saved value. It also retains the optional teacher, capacity and CM fields supported by the local data model.
- The demo pre-fills a class code distinct from the display name. Local now generates an editable name-based code with a uniqueness suffix; if the database still reports a collision, the form shows a Vietnamese correction message.
- The demo's class list shows weekday and time together in the schedule column. The local post-save list now shows each selected weekday with its time range.
- The demo date field opens a date picker. Local date fields use the browser's native date input; the exact displayed date order depends on browser locale.
- This comparison did not submit the demo form or mutate demo data. Fresh demo Step 2/3 screenshots were not captured in this pass because advancing the live form requires saving a record. Existing local workflow checks cover both later steps.

## Local browser result

`tests/browser/customer-feedback-class-flow.mjs` passed on a disposable database. It starts at `/training/class`, captures the empty class list, and clicks the visible **Thêm mới** action before entering the wizard; the browser test no longer bypasses the customer's entry point with direct route navigation. It verified:

1. A simulated required-reference API failure shows a Vietnamese retry message and hides the unusable empty form; retry recovers the wizard.
2. The first step has distinct class name/code, required cues, fee radio controls and a daily-evaluation dropdown; future steps cannot be opened before completing the current step.
3. At 390px, the class form and shell fit the viewport; screenshots were captured at the top of the actual class form.
4. A simulated duplicate-code response displays the localized recovery message without leaking the backend's English text.
5. Class creation uses two different weekdays and prevents duplicate weekly days.
6. Saving moves to the class list, and the roster shows the selected student and recurring schedule.
7. Editing updates the future recurring schedule; session reschedule, cancellation and replacement persist.

The focused Python suites `test_class_weekly_schedule_feedback` and `test_training_supervision` passed: 24 tests total. They cover role-gated class creation, date math, payload validation, migrations, persisted schedule/enrollment and readback behavior.

## Evidence

Local screenshots: `class-mobile-header.png`, `class-list-before-create.png`, `class-create-opened-from-list.png`, `class-mobile-create-step.png`, `class-reference-load-error.png`, `class-reference-load-recovered.png`, `class-info-viewport.png`, `class-info.png`, `class-duplicate-code-error.png`, `class-schedule.png`, `class-schedule-mobile.png`, `class-students-step.png`, `class-list-after-save.png`, `class-roster-after-save.png`, `class-edit.png`, and `class-edit-mobile.png`.

## Remaining parity gap

The save/next-step failure and weekly schedule operations pass locally. This pass does not capture live demo Step 2/3 or role coverage for every training route, and no write was made to the demo. Local screenshots cover desktop and mobile first-step views plus the remaining local steps. No production deployment is claimed by this report.
