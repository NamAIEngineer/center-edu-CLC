# Customer class-flow verification

Date: 2026-12-07  
Scope: create class, add students, view class roster, edit recurring schedule and manage session history.  
Environment: local loopback app with a fresh SQLite database in a temporary directory; the browser test removed it after completion.

## Browser result

`tests/browser/customer-feedback-class-flow.mjs` passed. The browser exercised the following sequence:

1. Created a course, one syllabus lesson and a student in the disposable database.
2. Opened the three-step class wizard, selected a start date and entered two weekly lesson rows.
3. Verified that choosing the same weekday twice blocks progression. After changing the second weekday, the stale validation message now clears immediately.
4. Confirmed the expected end date from the selected course session count and the two distinct weekdays.
5. Selected the student, saved the class and verified the app navigated to the class list.
6. Opened the class roster and confirmed the saved student, start date, session count and weekday schedule.
7. Opened class details, checked syllabus display and edited recurring days, time and room with an effective date.
8. Rescheduled one lesson, cancelled another, replaced it, and verified the saved session history and class end date.
9. Finished with no browser console or page errors.

## Read-only demo comparison

The observed live demo class workflow uses the same three-step progression. The local form supplies two distinct weekly schedule rows, a date picker, a student-selection step and returns to the class list after saving. Demo records were not created or changed as part of this run. Demo create/edit surfaces were inspected read-only earlier in this task; the workflow test itself ran only on the disposable local database.

## Screenshot evidence

- `screenshots/class-info.png`
- `screenshots/class-schedule.png`
- `screenshots/class-schedule-mobile.png`
- `screenshots/class-students-step.png`
- `screenshots/class-list-after-save.png`
- `screenshots/class-roster-after-save.png`
- `screenshots/class-edit.png`
- `screenshots/class-edit-mobile.png`

The captures are stable-state screenshots; the helper waits for the request-feedback panel to clear before capture. The intentional duplicate-weekday validation error is checked during the flow, then cleared before the schedule screenshots.

## Limits

This is a verified local workflow, not full parity or role coverage for every training route. Native date controls follow the browser locale, so the visible date order can differ by browser; this run used Playwright's default locale. The change has not been pushed or deployed.

## Current-checkout recheck — 2026-12-26

- `python3 -m unittest tests.test_class_weekly_slots tests.test_enrollment -q` — **18/18 PASS**.
- `CENTER_EDU_VISUAL_CAPTURE_DIR=/tmp/center-edu-class-flow-current-20261226 node tests/browser/customer-feedback-class-flow.mjs` — **PASS**. The current checkout again completed student create/edit and retry feedback, the three-step class wizard, two different weekly lesson days, student enrollment and roster, recurring schedule edit, and lesson reschedule/cancel/replacement with reload checks. The only observed 503 was the deliberately injected retry case.
- The run created and removed its own temporary SQLite tenant. It did not write the workspace, reference demo, or production databases. This recheck does not add a new authenticated demo observation; the earlier read-only comparison above remains the demo evidence.
- Screenshots were visually reviewed: [class details](screenshots/current-recheck-20261226/class-info.png), [two-session weekly schedule](screenshots/current-recheck-20261226/class-schedule.png), [student step](screenshots/current-recheck-20261226/class-students-step.png), [class list after save](screenshots/current-recheck-20261226/class-list-after-save.png), [mobile schedule editor](screenshots/current-recheck-20261226/class-edit-mobile.png), [schedule persisted after reload](screenshots/current-recheck-20261226/class-detail-reopened-after-reschedule.png), and [save-error retry state](screenshots/current-recheck-20261226/class-schedule-save-error.png).
- No runtime source changed in this recheck. Whole-app parity, all-role coverage, current demo behavior, and deployment of runtime commits remain separate open checks.
