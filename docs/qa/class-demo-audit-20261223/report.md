# Demo class wizard audit — 2026-12-23

## Status

Status: PARTIAL — demo wizard creation, schedule-step entry and learner-step display were observed; schedule save with an owned teacher fixture and assistant behavior remain unverified on demo.

## Scope and safety

- Reference: `https://demo.center.edu.vn/training/class/create`, authenticated with the existing admin session in an isolated Orca profile.
- Only one synthetic class was created: `QA Class Wizard Audit 20261223-01`, code `QA-CLASS-AUDIT-20261223-01`. It had no learners, teacher, schedule, payments or notifications.
- The synthetic class was deleted through the UI after checking the confirmation named that exact class. A second exact-code search showed zero matching rows and the empty state.
- No existing class, learner, teacher, payment or other demo record was changed. Teacher options were not selected because no synthetic QA teacher was available in the picker.

## Observed demo flow

1. Step 1 is a long class form. It has a date picker for start and expected end date, course, session/hour counts, fee method, daily evaluation, capacity, managers and a class-level teacher.
2. Selecting a course applies course defaults. The selected standard course set the count to 10 sessions and 20 hours and the fee method to `Theo khóa`; its daily evaluation still required an explicit choice. A blue informational message `Khóa học chưa đặt cho chi nhánh này` was visible; its branch mapping and effect on save were not independently verified.
3. Saving the valid QA form succeeded with `Thêm mới lớp học thành công` and opened step 2 at `/training/class/schedule/index/160996`.
4. Step 2 is an empty schedule table with `Thêm mới`, `Quay lại`, `Xong` and `Tiếp tục`. `Thêm mới` opens a modal with required `Ca học`, `Phòng học` and `Giáo viên`, plus optional `Trợ giảng`. The `Ca học` selector groups time slots by weekday and offers multiple slots, so two weekly lessons can be represented as two schedule entries. Saving schedule entries was not attempted because the only visible teacher choices were existing non-QA accounts.
5. With the schedule table still empty, `Tiếp tục` opened step 3. Step 3 is `Ghi danh học viên`; it has learner search, a `Ghi danh học viên` action, an empty roster and columns `No.`, `Học viên`, `Phụ huynh`, `Bắt đầu`, `Số buổi`, `Hành động`. No learner was added.
6. On the class list, filtering the exact QA code returned one row with a delete action. The confirmation stated that it deletes all class information and named the QA class. After confirming, the exact-code filter returned the empty state.

## Comparison with current local workflow

- **FACT:** Local class creation is already a three-step wizard and has a browser-tested path for two distinct weekdays, start/end times, room selection, learner roster, reload, schedule edit and session actions. See `../class-student-wizard-20261223/report.md` and `tests/browser/customer-feedback-class-flow.mjs`.
- **FACT:** The prior local schedule step used weekday/time/room cards and stored a class-level teacher on every generated session. The demo schedule modal instead shows configured weekday/time `Ca học`, room and teacher per entry, with optional assistant.
- **FACT:** The local class wizard now selects configured `Ca học` per weekly entry, keeps the selected weekday/time authoritative from that slot, assigns a teacher per entry, and retains room selection. `timetable_sessions.session_slot_id` and `teacher_id` persist the assignments. The service validates that a selected slot supports its chosen weekday and that selected teachers are active/scoped; the existing class-level teacher remains the default. No schema migration was needed.
- **FACT:** Focused verification passed 23 backend tests and the disposable Playwright class workflow, including create, two distinct configured weekly slots, distinct teachers, roster, reload, schedule edit and session actions. Local screenshots are in `../class-per-session-teacher-20261223/screenshots/final/`.
- **INFERENCE:** These changes close the observed local gap for configured slot and per-entry teacher assignment, while preserving compatibility for legacy API callers that send manual weekday/time slots.
- **UNKNOWN:** The demo schedule modal’s save behavior and the optional assistant’s persistence/downstream access were not verified; no existing demo teacher was assigned to the synthetic QA class. The local app has no assistant-teacher field in the current timetable model.
- **UNKNOWN:** Whether the demo blocks advancing when there are no schedule entries; `Tiếp tục` advanced in this QA run. Whether the blue course/branch message blocks class operation. Whether assistant assignment is persisted into the final class/timetable records.

## Screenshots

- [`01-create-class-mobile-390.png`](screenshots/demo/01-create-class-mobile-390.png) — blank first step on mobile.
- [`02-create-class-desktop-1280.png`](screenshots/demo/02-create-class-desktop-1280.png) — blank first step on desktop.
- [`03-create-form-filled.png`](screenshots/demo/03-create-form-filled.png) — QA form with initial QA course selection before switching to the standard course.
- [`04-date-picker-open.png`](screenshots/demo/04-date-picker-open.png) — visible calendar picker on the start date.
- [`05-schedule-step-empty.png`](screenshots/demo/05-schedule-step-empty.png) — step 2 before adding a schedule.
- [`06-add-schedule-modal.png`](screenshots/demo/06-add-schedule-modal.png) — schedule modal fields and required markers.
- [`07-student-step-empty.png`](screenshots/demo/07-student-step-empty.png) — empty step 3 roster and action.
- [`08-qa-cleanup-empty.png`](screenshots/demo/08-qa-cleanup-empty.png) — exact QA-code filter after deletion.
- [`09-class-schedule-empty-continuation.png`](screenshots/demo/09-class-schedule-empty-continuation.png) — current demo step 2 after save, with the empty schedule table.
- [`10-student-roster-step3.png`](screenshots/demo/10-student-roster-step3.png) — current demo step 3, showing the empty roster and its columns.
- [`11-qa-cleanup-search-empty.png`](screenshots/demo/11-qa-cleanup-search-empty.png) — current exact-code search after cleanup.

## Next work

- Continue the whole-app acceptance ledger: exact demo roster and learner transitions, CRM and post-save actions, staff multi-permission enforcement, fee/contract/invoice/report workflows, teacher/parent roles, print brand, responsive and motion. The goal remains active.

## Current demo create/roster continuation — 2026-12-23

- **FACT:** Using the authenticated demo admin session, created one synthetic class from test course `AUDIT-1208-REF-24`. The UI confirmed class creation and navigated to the schedule step with 24 sessions; the schedule table was empty. Required schedule fields were `Ca học`, `Phòng học`, and `Giáo viên`; `Trợ giảng` was optional. The picker showed configured time slots grouped by weekday. No schedule entry was saved because this isolated profile had no QA-only teacher available.
- **FACT:** `Tiếp tục` advanced from the empty schedule step to `Ghi danh học viên`. The empty roster displayed `No.`, `Học viên`, `Phụ huynh`, `Bắt đầu`, `Số buổi`, and `Hành động`. No learner was selected or enrolled. `Xong` returned to the class list.
- **FACT:** The exact QA class showed 0 enrolled students and `Chưa có lịch học`. The delete confirmation named this exact class and warned that all class information would be removed. Deleted it through the UI; a follow-up exact-code search showed 0 matching rows and `Không có dữ liệu`.
- **LIMIT:** This current pass reconfirms create → step 2 → step 3 → cleanup, but still does not verify a saved demo schedule because the teacher picker had no QA-only teacher. The local roster currently has no parent column; adding parent data would need role-specific exposure review because the same API serves teachers/students. Exact parent-field parity and teacher/assistant schedule persistence remain open.

Status: PARTIAL
