# EasyUp — API ID validation and teacher class access feedback

## Scope and state

- Base and published parent observed during this run: `b69ffb14704b7db121a3c31b761e5423eeea3635` (`origin/main`).
- The two code changes below are local candidate work in `/private/tmp/center-edu-whole-app-20261228`; no commit or deployment is claimed by this report.
- QA business records were created only in disposable local SQLite databases. No demo or production data was changed by this run.

## Findings and fixes

1. **Generated absence IDs — local reproduction and fix.** Before the fix, the API accepted a fractional `student_id` in an absence request and stored it as the preceding integer ID. The disposable regression observed HTTP `201` and the persisted integer student ID. `_generated_record_id` now rejects fractional numbers, booleans, conversion overflow, non-positive values, and values above SQLite's signed integer limit before they can reach the enrollment lookup or write.
2. **Teacher class detail — local fix.** The server continues to deny an unassigned teacher with HTTP `403`. The API message and class detail screen now show a Vietnamese access message without the other class name, plus a visible `Về danh sách lớp` action.

## Verification

- `python3 test_all.py` — **491/491 PASS**: root 110, `tests/` 353, `modules/tests/` 28.
- Focused `test_training_absence_role_workflow`, `test_staff_permission_groups`, and `test_r19c_class_management` — **28/28 PASS**.
- `tests/browser/attendance-session-teacher-workflow.mjs` — PASS with two distinct teacher accounts: each opened an assigned class; both cross-class directions received `403`, showed the Vietnamese recovery card, and returned to the class list. Existing attendance, homework, departure, reload, and 390 px checks also passed.
- `node --check` for the browser regression and `static/app.js`, `python3 -m py_compile` for the changed Python files, and `git diff --check` — PASS.
- Screenshot [teacher cross-class denial and recovery](screenshots/00c-teacher-cross-class-denied-vietnamese.png) was captured after the route transition completed and visually reviewed.

## Release boundary and remaining work

- **Not deployed / live status unknown for these changes.** The release owner reported production still on `9e530569` and held the earlier `4780d95` candidate on the fractional-ID defect. This local patch is the requested fix, but the current VPS state and post-deploy behavior still require the sole release owner’s receipt.
- The live two-teacher cross-access test was reported by the ORCA monitor using already-owned QA accounts; this run did not create accounts or independently repeat that live test.
- This slice does not close the whole-app goal or B1–B6. Invoice printing on live, the current demo’s absence session rows/attachments, teacher and parent reference parity, other menu/role CRUD paths, and all-app visual/motion coverage remain open.
