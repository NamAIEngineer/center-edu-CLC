# Independent review — timetable teacher edit — 2026-12-23

## Could not verify

- **UNKNOWN:** Demo save/reload behavior for multiple main-teacher intervals, assistants, assignment notes, and role-specific edit boundaries. The referenced demo evidence is a screenshot from a dialog that was dismissed without saving. This review used only the local report and pinned source artifacts; no demo or production access was made.
- **NOT independently rerun:** The targeted tests listed in the local report. I inspected the test source and the controller-provided test claims but did not execute tests in this read-only review.

## Acceptance table

| ID | Result | Basis |
|---|---|---|
| A1 | PASS, bounded | Review is limited to existing-session primary-teacher reassignment. Broader app scope remains open. |
| A4 | PASS, bounded | UI and 390px browser assertions inspected; runtime screenshots are referenced by the local report. |
| A5 | PASS, bounded | Local role gates and persistence flow are covered by source/tests; no deployment claim is made. |
| A9 | PASS, bounded | Explicitly keep multi-teacher intervals, assistants, notes, and full demo/whole-app parity open. |
| C1 | PASS | No demo/production access or DB mutation. |
| C2 | PASS | Only this report is written. |
| C4 | PASS | FACT/UNKNOWN distinctions are explicit. |
| C5 | PASS | No source/test edits or deployment. |
| V1 | PASS | Report target was absent before review and ends with the required terminal status. |
| V2 | PASS | Pinned source and tests independently inspected. |
| V3 | PASS, bounded | Findings below compare source behavior to the reported evidence; no test execution performed. |

## Findings

- **FACT:** `CenterEduService.update_timetable` preserves the stored `teacher_id` if payload omits the key (`app.py:7567–7568`). When supplied, only ADMIN or STAFF with `Quản lý đào tạo` / `Đào tạo không ghi danh` may reassign; TEACHER gets 403 and Sale-only STAFF is rejected (`app.py:7568–7573`). Empty value clears the teacher.
- **FACT:** Non-empty teacher IDs must parse as integers and resolve to a TEACHER account. An inactive teacher is accepted only if it is the already stored ID, preserving historical assignments; missing or newly assigned inactive IDs are rejected (`app.py:7573–7582`). Class and selected teacher pass through branch-store scope checks before conflict check and write (`app.py:7583–7595`).
- **FACT:** For non-cancelled sessions, `_assert_timetable_conflict` receives the selected teacher and excludes the current session (`app.py:7601–7611`). A single UPDATE writes the session fields and teacher ID (`app.py:7612–7616`). The targeted service test covers a teacher conflict and checks that the failed reassignment leaves the target teacher NULL (`tests/test_training_timetable_lane.py:149–155`), plus successful reassignment/omitted-ID preservation/clear, Sale denial, teacher denial, inactive-current compatibility, inactive-new and invalid-ID rejection, and foreign tenant rejection (`:156–184`).
- **FACT:** UI exposes teacher selection only when `canReadRoute('/training/timetable') && canAction('update')`; it loads active teachers and keeps the current inactive teacher in the select (`static/app.js:4141–4149`). Submission sends the form payload; on API error the dialog stays open and displays the server message (`:4150–4154`).
- **FACT:** The local browser test creates synthetic QA entities on loopback, reassigns through the visible dialog, saves, reloads, verifies API and reopened form values, checks selector bounds at 390px, and asserts no browser errors (`tests/browser/timetable-session-teacher-edit.mjs:11–12, 31–43, 46–79`). Its Python wrapper points to `127.0.0.1`, a temporary SQLite path, and local screenshot outputs (`tests/test_timetable_teacher_edit_browser.py:18–49`).
- **FACT:** This data model stores a single `teacher_id` on each timetable session. No local persistence for the reference's multiple teacher intervals, assistants, or assignment notes is established by this slice. The report correctly leaves those open.
- **INFERENCE:** No finding in the bounded single-primary-teacher slice should block publishing that slice after the claimed targeted tests pass. It must not be described as full timetable/demo parity.

## Evidence and limits

Inspected: `app.py::CenterEduService.update_timetable`; `static/app.js::timetableEditModal`; `tests/test_training_timetable_lane.py`; `tests/test_timetable_teacher_edit_browser.py`; `tests/browser/timetable-session-teacher-edit.mjs`; and `docs/qa/training-session-teacher-edit-demo-20261223/report.md`.

The local report lists 9/9 timetable tests, 10/10 weekly-slot tests, 4/4 teacher-admin tests and 8/8 attendance/material tests. I did not rerun them. The report also references local before/selected/after-reload/mobile screenshots and a read-only demo screenshot; screenshots support the reported visible UI but cannot prove demo mutation semantics.

## Pin status

All seven pinned SHA-256 values in `review-pin-20261223.md` matched at review time: `app.py`, `static/app.js`, the two Python test files, browser test, local QA report, and acceptance file. The base commit matched `c45d806d6716c7b3c1e87ecca415e82ff2159cd3`. This independent review file was absent before the attempt and is the only file written.

## Unresolved scope

Keep multi-teacher intervals, assistants, assignment notes, their create/edit/reload and conflict semantics, all role-specific demo parity, and whole-app acceptance open.

Status: PASS (bounded)
Summary: The local single-primary-teacher reassignment path has coherent role, tenant, inactive-history, conflict, persistence, and mobile test coverage in the inspected source. No blocker was found for this bounded slice, contingent on the controller's stated targeted tests having passed.
Concerns/Blockers: The browser/API tests were not rerun independently; demo save/reload semantics and multi-teacher/assistant/notes behavior remain unverified.
