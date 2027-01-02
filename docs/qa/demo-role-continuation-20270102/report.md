# Synthetic demo teacher and parent role continuation — 2027-01-02

## Scope and setup

Compared the reference demo's web roles using isolated synthetic teacher and parent accounts and synthetic records. The parent account was linked only to the synthetic student created for this audit. No customer-provided teacher or parent credential was entered. No real customer record or database was modified, and no class or exam was created or submitted during this pass.

The synthetic demo records remain in the demo and still need cleanup through an authorized admin session. Exact customer-credential authentication and the separate teacher/parent mobile-app login paths remain unknown.

## Demo teacher role

The synthetic teacher session opened at `/dashboard/teacher`. The observed navigation exposed `Trang chủ`, `Lớp học`, `Thời khóa biểu`, `Điểm danh`, `Đánh giá hàng ngày`, `Kiểm tra`, `Bài tập về nhà`, `Bài test Online`, `Báo cáo`, `Bài viết`, `Thông báo`, and `Xin nghỉ`.

The class and timetable screens had no assigned data for this synthetic teacher. Attendance, daily evaluation, test, homework, posts, announcements, and leave screens loaded with their filters or empty states. The online-exam screen showed only its breadcrumb with an otherwise blank content area; its cause was not established. The report menu exposed attendance, daily evaluation, test, class, absence-warning, and teacher-hours reports. These opened read-only; the teacher-hours report showed one row for the synthetic teacher.

At a 390px viewport, the leave screen and teacher-hours report had a 390px document and body width. The teacher-hours table scrolled inside its own overflow region instead of widening the page.

## Demo parent role

After the synthetic parent completed the demo's first-login password reset, the session opened at `/portal`. The observed top-level navigation contained `Trang chủ` and `Bài kiểm tra`. The home page showed a month calendar and the linked synthetic child. The online-test page showed an empty list and a `Tham gia bài thi` action. That action opened a modal requiring an exam participation code. At 390px, the action label was clipped to `Tham g...`, although the page itself stayed within the viewport.

Submitting the empty join dialog left a loading overlay covering the cancel control in the next snapshot. Reloading cleared the overlay. The demo console also logged `Cannot read properties of null (reading 'logo')` while the exam page rendered. These are observed reference-demo behaviors; their root causes are unknown and this evidence does not attribute them to EasyUp code.

The synthetic parent had one child, so switching among multiple children could not be tested. No test code was submitted and no exam was joined.

## Local EasyUp regression checks

On the isolated local test databases at the current source commit plus the uncommitted regression test:

- `python3 -m unittest tests.test_report_export_settings -v` — **3/3 passed**. The new case proves a teacher cannot widen the teacher-hours API report or CSV export by supplying another teacher's ID.
- `CENTER_EDU_VISUAL_CAPTURE_DIR=/private/tmp/easyup-demo-role-continuation-20270102-recheck/local-teacher node tests/browser/attendance-session-teacher-workflow.mjs` — **passed**. Assigned-session scope, Vietnamese denial recovery, attendance/homework/departure persistence, and the labeled 390px roster passed.
- `CENTER_EDU_VISUAL_CAPTURE_DIR=/private/tmp/easyup-demo-role-continuation-20270102-recheck/local-parent node tests/browser/parent-portal.mjs` — **passed**. Linked-child portal, parent submission/status after reload, staff-visible request origin, logout, and 390px layout passed.
- `git diff --check` — **passed**.

Local screenshots from the two browser flows are in `/private/tmp/easyup-demo-role-continuation-20270102-recheck/local-teacher/` and `/private/tmp/easyup-demo-role-continuation-20270102-recheck/local-parent/`. Demo screenshots for the teacher routes and reports, parent home, online-test list, join modal, and empty-submit state are in `/private/tmp/easyup-demo-role-continuation-20270102/`.

## Parity boundary and next work

This pass verifies the synthetic demo web roles and targeted local regressions. It does not prove exact parity for the supplied customer credentials, the separate mobile apps, demo role permissions with populated records, or other roles. The local parent web portal has schedule, progress, updates, and leave-request areas that were not visible in the observed demo parent web navigation; the separate mobile apps could account for the difference, so the product boundary still needs confirmation from their actual screens or a clear reference flow. The teacher/parent and customer-acceptance matrix stays **IN_PROGRESS**. No runtime code changed and no VPS deployment was requested for this test/docs slice.
