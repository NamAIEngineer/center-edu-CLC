# EasyUp teacher and parent role recheck — 2026-12-30

## Scope and isolation

This recheck ran the local parent and teacher browser workflows against fresh temporary SQLite databases. Each test created synthetic accounts and records in its own database and removed the database during cleanup. Screenshots are synthetic local evidence. No demo or production role data was written.

## Parent portal

- Command: `CENTER_EDU_VISUAL_CAPTURE_DIR=/private/tmp/easyup-parent-portal-20261230 node tests/browser/parent-portal.mjs`.
- Result: PASS. The workflow created and edited a synthetic parent account, changed its password, filtered the parent list, signed into the portal, verified linked-child scope, and checked overview, schedule, progress, class updates, reload persistence, logout and a 390px mobile layout.
- Screenshots: [account create](00-parent-account-create-form.png), [account edit/password](01-parent-account-edit-password.png), [filtered account list](02-parent-list-after-filters.png), [overview](01-parent-overview-desktop.png), [schedule](02-parent-schedule-desktop.png), [progress](03-parent-progress-desktop.png), [class updates](04-parent-updates-desktop.png), [mobile overview](05-parent-overview-mobile.png).

## Teacher access and attendance

- Command: `CENTER_EDU_VISUAL_CAPTURE_DIR=/private/tmp/easyup-teacher-attendance-20261230 node tests/browser/attendance-session-teacher-workflow.mjs`.
- Result: PASS. The test verified teacher navigation and CRM denial, cross-class and unassigned-date denials, assigned-session attendance/homework/departure saves and reload, and the 390px mobile roster with every labeled field still usable.
- Screenshots: [teacher navigation](00-teacher-navigation-permissions.png), [CRM denied](00b-teacher-crm-route-denied.png), [cross-class denied](00c-teacher-cross-class-denied-vietnamese.png), [assigned roster](01-session-teacher-roster.png), [attendance saved](02-session-teacher-saved.png), [homework after reload](03-homework-filter-after-reload.png), [departure form](04-departure-assigned-session.png), [departure saved](05-departure-saved.png), [unassigned date denied](06-unassigned-date-denied.png), [mobile roster](07-mobile-attendance-roster.png), [mobile save](08-mobile-attendance-saved.png), [mobile reload](09-mobile-attendance-reloaded.png), [staff-as-teacher roster](10-staff-teacher-assigned-roster.png), [staff-as-teacher saved](11-staff-teacher-attendance-saved.png), and [staff-as-teacher reload](12-staff-teacher-attendance-reloaded.png).

Representative mobile and navigation screenshots were visually reviewed. The local parent portal renders the EasyUp name, hotline and website in its test fixture. This test does not prove parity with the reference teacher or parent app.

## Reference demo limits

- Prior fresh-profile attempts with the supplied demo teacher and parent accounts ended at the generic login error. Those credentials were not retried during this recheck.
- The supplied Drive video opened to its player shell in this session and showed a 1:11:03 duration, but the video frame remained on the poster and the transcript control was disabled. It provided no teacher or parent workflow evidence.
- Exact demo role navigation, permissions, messaging, absence/support requests and account/profile screens remain UNKNOWN. The preceding recheck added no features based on those unknown demo flows.

## Release context

These browser checks ran on the same source as deployed `184cd9b52e9ecba3b0bfe4f4eda416e437203099`. They are additional local role evidence after the release; they are not authenticated live teacher/parent evidence. The production authenticated smoke used the admin role only and remained read-only.

## Parent absence request follow-through — 2026-12-30

- Official public CenterOnline role documentation lists parents/students sending absence requests. The local parent portal previously had no write action. Added a fifth `Xin nghỉ` tab to submit the linked student's class, date range and reason, show saved requests, and display the current staff-reviewed status.
- Requests use the existing `/training/absent-v2` record and staff review action. Parent APIs verify the child link, require an active class enrollment, validate the date range, and reject unknown fields. No new table or migration was added. Requests from one linked child do not appear under a sibling; staff can update status and the parent sees it after reload.
- API proof: `python3 -m unittest tests.test_parent_portal tests.test_training_absence_role_workflow -v` — 11 passed. Browser proof: `CENTER_EDU_VISUAL_CAPTURE_DIR=/private/tmp/easyup-parent-absence-final-20261230 node tests/browser/parent-portal.mjs` — PASS, including submit/status, child switching, reload/logout and 390px no-overflow check.
- Evidence screenshots: [filled form](06-parent-absence-request-filled.png), [submitted request and status](07-parent-absence-request-after-submit.png), [mobile request view](08-parent-absence-request-mobile.png).
- The slice shipped in `d4ddd1af3da8c2237d926fe233c12fa94fa0fb02`. A production QA parent submitted one synthetic linked-child absence request; staff approved it and the parent saw `Đồng ý` after reload. The parent account returned only its linked synthetic child, and unlinked child IDs returned 404. No email, SMS or other outbound notification was sent. Live proof and artifact paths are in `../live-20261231.md`.
- The live staff queue showed `Tài khoản đã xóa` for a still-pending parent request because `created_by` is NULL by design. The source fix now labels a request as `Phụ huynh` from its existing CREATE audit metadata. Focused API and browser checks pass locally; the follow-up is not yet deployed. Exact demo role comparison remains UNKNOWN. Parent support/feedback, two-way teacher messaging, teacher leave/substitute requests, fees, media and notification behavior remain open.
