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
