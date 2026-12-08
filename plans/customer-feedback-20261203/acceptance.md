# Customer feedback acceptance — 2026-12-03

Source: /Users/nam/Downloads/Các điểm điều chỉnh.docx and current user message. Controller: interactive Codex host. Base: origin/main 2e551add04d03658a59084cde1cfa9df19a9f5ca.

A1. Course create/edit: remove daily evaluation field, use one course name/code input, and make unit a dropdown. Existing course records remain readable and editable.
A2. Course syllabus: upload curriculum and map ordered content to lesson/session numbers; allow class session cancellation and replacement/addition without losing history.
A3. Class create/edit: one visible class name/code field, date picker for start/month, weekly day selection, expected end date calculated from course session count and schedule, and teacher account selection with usable teacher creation path.
A4. Attendance: record homework completion state (not/partial/complete) with attendance; remove daily evaluation and separate homework navigation. Group test materials by categories including entrance, Starter, Movers, Flyers, KET, PET, IELTS.
A5. App management: student-linked records with registration period, activation status and fee collection state; real list/create/edit/filter actions and permission/branch checks.
A6. Release: all accepted changes merged into main, deployed to easyupenglish.edu.vn, production service/static assets verified without changing customer records during QA.

C1. Preserve existing production data and historical API compatibility; no destructive schema migration.
C2. Use disposable databases for mutation tests, not production customer data.
C3. No claim of external mobile-app provisioning unless an integration is implemented and verified.
C4. Each worker uses its own worktree/branch; no worker pushes, merges, deploys or edits another worker's branch.

V1. Course and class browser flow from clean production-mode database; reload persistence.
V2. Focused API tests for new records, date calculations, status transitions, permissions and bad inputs.
V3. Browser attendance/material and app-management CRUD checks; no console/runtime errors.
V4. Independent read-only review of integrated final changes after last edit.
V5. Git main and production revision/assets/service verified after deploy; compare production database counts before and after.

A7. Expose the verified daily-evaluation, homework, report, and evaluation-setup routes in the local navigation; the daily-evaluation report renders its local source fields and empty state, while unverified entrance-test content stays hidden.
A8. Teacher report reads and exports are restricted to the authenticated teacher's assigned classes; students cannot run or export reports.

C5. Do not change the workspace, demo, or production business database while performing these checks; use disposable local databases and remove their temporary records after each run.

V6. Full Python test suite, focused role-scope API assertions for positive and negative visibility, and browser navigation/CRUD/retry checks on disposable databases; save screenshots of the exercised screens.
V7. Independent read-only review of the final report authorization, SQL scoping, inferred-column metadata, and evidence after the last change.
