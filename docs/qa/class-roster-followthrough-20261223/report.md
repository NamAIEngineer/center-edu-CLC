# Class roster parity and enrollment follow-through — 2026-12-23

## Status

Status: LOCAL_PASS — the create-wizard roster matches the observed demo fields, guardian-name visibility is role limited, and the filtered post-enrollment/retry/reload path passes. Live release verification is pending.

## Scope and safety

- Repository source was at `9f81181` before these uncommitted changes; the runtime baseline had been deployed as `2dcad38`.
- Browser tests used a temporary SQLite database under the OS temp directory. The browser test deletes its temporary directory in `finally`.
- No demo or production business rows were changed in this slice.
- Screenshots were copied to this report's ignored `screenshots/local/` directory.

## Findings and changes

- **FACT (reported live baseline):** the existing EasyUp class roster was opened on the `Nghỉ học` status tab. A learner enrollment POST succeeded, but the same status filter stayed active, hiding the newly enrolled row until the user selected `Tất cả`. The release agent's browser replay reported this against deployed `2dcad38`; see ORCA handoff `msg_533ca202f37a`.
- **FIX:** after a successful enrollment POST, the selected status is cleared and the all-students roster is awaited. The saved learner and updated status counts render immediately.
- **FIX:** if the POST succeeds and the subsequent roster GET fails, the UI reports that enrollment succeeded and offers `Tải lại danh sách`. It does not report the write as failed or offer a duplicate save.
- **FACT:** the demo's create wizard roster uses `No.`, `Học viên`, `Phụ huynh`, `Bắt đầu`, `Số buổi`, and `Hành động`.
- **FIX:** the local class-create roster now uses those six columns and hides the normal status-tab strip. The regular class roster keeps its existing eight-column view.
- **SECURITY:** the roster API returns guardian name only to `ADMIN`, `BRANCH_MANAGER` with existing class scope, and `STAFF` whose current permission groups include the class-management route (for example, `Quản lý đào tạo`). It omits the new field for Sale-only staff, `TEACHER`, and `STUDENT`; guardian phone/email are not added to this roster response. Existing Sale/student read APIs and role permissions were not changed.
- **RESPONSIVE:** at 390 px the page stays within the viewport. The roster remains horizontally scrollable, has a visible swipe hint and a keyboard-focusable labelled region.

## Proof

- `python3 -m unittest tests.test_enrollment -v`: **6/6 PASS**, including admin and training-manager visibility plus Sale-only, teacher and student omission.
- `CENTER_EDU_VISUAL_CAPTURE_DIR=/tmp/easyup-roster-parent-qa-20261223 node tests/browser/customer-feedback-class-flow.mjs`: **PASS**. Covered class creation, two weekly schedule slots, the six-column roster, guardian-name rendering, enrollment from `Nghỉ học`, a simulated post-save list-read error, retry, counts, reload persistence, and 390 px horizontal-scroll behavior.
- `python3 -m py_compile app.py`, `node --check static/app.js`, `node --check tests/browser/customer-feedback-class-flow.mjs`, and `git diff --check`: **PASS**.
- **Independent read-only review:** the roles/UI scout reviewed the final code and tests and passed the authorization, retry, and branch-scope boundaries. The review prompted a specific Branch Manager test proving the scoped parent value and a 404 for the other branch; no demo or production writes were made.
- The retry error was intentionally simulated as a JSON application error; the browser finished with a clean console.

## Screenshots

- [Wizard roster with guardian name](screenshots/local/class-roster-after-enroll.png)
- [390 px roster with scroll hint](screenshots/local/class-roster-mobile-after-enroll.png)
- [Successful save with retry after roster-read failure](screenshots/local/class-roster-refresh-error.png)
- [Regular roster after retry and reload, with two learners and correct count](screenshots/local/class-roster-after-filtered-enrollment-reload.png)

## Limits and next work

- **UNKNOWN:** this A13 correction has not yet been deployed or replayed on live EasyUp. Keep it open until the release agent reports the exact SHA and the controller verifies health, served asset hash, and the same owned QA roster action after reload.
- A12 (XLSX/CSV lesson-plan import and class-level syllabus linkage), A14 (teacher change for a single future timetable session), A11 (specific permission cases), admissions/CRM, finance/report, teacher/parent demo parity, and remaining responsive/motion/menu coverage are still open in the whole-app ledger.
- Whole-app acceptance remains **IN_PROGRESS**.
