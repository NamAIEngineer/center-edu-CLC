# Xin nghỉ workflow audit — 2026-12-28

## Scope and reference observations

The Center EDU demo admin screen was observed with the status filters `Chưa phê duyệt`, `Đồng ý`, `Từ chối`, `Hủy`, and `Nhận thông tin`; a class and date range filter; a search field; and per-row approval, rejection, pending-state, status-history, and comment controls. No demo records were changed during this audit.

## Findings and changes

- The local table rendered approval/comment controls without handlers. They now call dedicated absence workflow endpoints.
- The generic generated-screen create/update API accepted the English `status` field even though the form intentionally omitted it. Workflow-owned status and comment fields are now excluded from generic writes; the dedicated endpoints validate status values, require training-write permission, require a current concurrency token, update atomically, increment the version, and write audit history.
- The absence history modal now reads status transitions and comments from audit events.
- Student reads of `/training/absent-v2` now return only records linked to the authenticated student's record. Teacher accounts remain scoped to assigned classes and cannot see manager-only write controls.
- Approval, rejection, resetting to `Chưa phê duyệt`, and comment submissions show an in-place busy state and disable the active control while saving. The spinner honors reduced-motion settings.

## Verification

Run against disposable SQLite servers with synthetic users, students, classes, and absence requests:

```text
PYTHONPATH=tests CENTER_EDU_VISUAL_CAPTURE_DIR=/private/tmp/easyup-training-absence-current-main-20261228-02 python3 -m unittest test_training_absence_role_workflow test_staff_permission_groups -v
Ran 20 tests in 31.368s — OK
```

The focused browser flow exercised admin creation and training-manager approval, rejection, pending reset, comment persistence, status history, teacher scope, teacher read-only behavior, horizontal keyboard/touch table scrolling, and desktop/mobile rendering. API assertions covered forged generic status/comment writes (400), missing concurrency token including a `patch` bypass attempt (428), stale version (409), invalid state (400), manager workflow writes, student-only record visibility, and teacher write denial (403).

Screenshots from the disposable browser run are in `screenshots/`: admin create form and saved row, training-manager approved/rejected rows and history modal, linked labels, and teacher mobile view.

## Release state and remaining scope

This is a local tested slice based on `4780d95f3d1ddef79ba13345f5bb663c6ebf861d`. It has not been committed, pushed, or deployed. The whole-app parity goal remains active; this report does not claim other menus, teacher/parent demo parity, print branding, finance/report workflows, or production acceptance.
