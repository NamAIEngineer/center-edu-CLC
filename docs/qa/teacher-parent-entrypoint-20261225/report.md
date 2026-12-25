# Teacher and parent entrypoint research — 2026-12-25

## Observed in the demo

- A read-only snapshot of `https://demo.center.edu.vn/login` shows only “Tài khoản”, “Mật khẩu”, “Lưu Tài khoản” and “ĐĂNG NHẬP”. The page does not show a center-code field. Screenshot: [demo web login](screenshots/demo-web-login.png).
- The dedicated demo video is reachable in the isolated ORCA browser profile. The inspected 06:53 frame shows the admin CRM web UI, not a teacher or parent app. The video therefore does not prove either role's UI.
- Earlier isolated attempts with the supplied teacher and parent credentials stayed at the demo web login page. No role CRUD was attempted. Whether the credentials are valid in the mobile apps remains **UNKNOWN**.

## Product references (not demo-account proof)

- CenterOnline's own role overview describes teacher class lists/schedules, attendance, comments, daily evaluation, test grading, class media and lesson-content updates, and parent progress, communication, notices, media/lesson/results, absence and support requests: [official teacher and parent role overview](https://center.edu.vn/details/32/vai-tro-cua-centeronline-doi-voi-giao-vien-phu-huynh-cua-trung-tam).
- OMT's Google Play listing identifies CO Teacher as a mobile app with class lists, attendance, evaluation, test grading, lesson content, student info, leave/replacement requests, messaging, schedules and notifications: [CO Teacher](https://play.google.com/store/apps/details?hl=vi&id=vn.omt.centeronline.teacher).
- OMT's Google Play listing identifies CenterOnline as a parent mobile app for learning information and center notifications: [CenterOnline for Parents](https://play.google.com/store/apps/details?hl=vi&id=vn.omt.centeronline).
- A CenterOnline implementation guide hosted by a customer says the mobile login uses center code, username and password: [third-party mobile login guide](https://mykingdomsteam.edu.vn/pages/huong-dan-truy-cap-xem-du-an-cua-be). This is a useful lead for the supplied `demo` center code, but it is not OMT's official login specification.

## Inference and next verification

The most likely reason the role login attempt did not work at the demo web URL is that the teacher and parent accounts are intended for their separate mobile apps, where center code is entered. That is an **INFERENCE**, not a confirmed account fact. Inspect the actual CO Teacher and CenterOnline apps with the supplied demo center/account in a dedicated mobile/emulator environment, then compare each observed action to local teacher and parent routes. Until that happens, role parity and those account credentials remain **UNKNOWN**.

## Current local role evidence

- `CENTER_EDU_VISUAL_CAPTURE_DIR=/tmp/easyup-role-recheck-20261225/parent node tests/browser/parent-portal.mjs` — **PASS**. On a disposable database it creates a linked parent/child fixture and verifies child-scoped overview, schedule, progress, class updates, reload persistence, logout and the 390 px mobile layout. Screenshot samples: [parent mobile overview](screenshots/parent-mobile-overview-390.png).
- `CENTER_EDU_VISUAL_CAPTURE_DIR=/tmp/easyup-role-recheck-20261225/teacher node tests/browser/attendance-session-teacher-workflow.mjs` — **PASS**. On a separate disposable database it verifies assigned-session attendance, homework and departure persistence, teacher scope, and the 390 px labeled attendance roster after save and reload. Screenshot: [teacher mobile attendance](screenshots/teacher-mobile-attendance-reloaded.png).
- `python3 test_all.py` — **PASS 483 tests**: 110 root, 345 in `tests/`, and 28 in `modules/tests/`. The changed contract viewport and scroll behavior are separately covered by the browser test in [finance mobile scroll QA](../finance-contract-mobile-scroll-20261225/report.md).
- Source inspection shows the parent portal currently exposes four sections: overview, schedule, learning results, and class notices. This UI has no parent message conversation, leave-request form, or support-request action. Public product descriptions mention these interactions, so they remain local parity gaps to investigate rather than implemented behavior.

These local tests use disposable SQLite files and prove only the local web implementation. They do not validate the supplied accounts in the mobile apps or exact demo parity.
