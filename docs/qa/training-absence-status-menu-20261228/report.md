# EasyUp — absence status workflow parity

## Reference observation

Read-only inspection of `https://demo.center.edu.vn/training/absent-v2` showed a per-row status dropdown. For each of the observed states (`Chưa phê duyệt`, `Đồng ý`, and `Từ chối`), the dropdown offered every other workflow state, including `Hủy` and `Nhận thông tin`. Nine rows were visible during inspection. Student and comment values were not retained, and no demo action was submitted.

## Finding and fix

The local page exposed only approve, reject, and return-to-pending buttons. That left two demo status transitions unavailable and made the action layout change based on the current state.

The row now uses an accessible native status selector with the same five statuses as the demo and hides only the current status from its choices. It starts on a neutral `Đổi trạng thái` prompt. A change uses the existing training-authorized, version-checked status endpoint, which keeps audit history. While saving, the selector is disabled, `aria-busy` is set, an inline spinner and request feedback appear, and failure restores the selector to its neutral prompt. Reduced-motion disables the spinner animation.

## Verification

- `PYTHONPATH=tests CENTER_EDU_VISUAL_CAPTURE_DIR=/private/tmp/easyup-absence-status-menu-qa-20261228 python3 -m unittest test_training_absence_role_workflow test_staff_permission_groups -v` — **22/22 PASS**. The browser flow checks every demo status except the current one, records `Nhận thông tin`, `Hủy`, approval, rejection and reset transitions, and checks neutral prompt state after each render.
- The same browser flow forced a temporary HTTP 503 and confirmed error feedback, control recovery, and no false saved selection. A delayed status write confirmed the disabled control, `aria-busy`, request message and spinner.
- `python3 test_all.py` — **492/492 PASS** on the candidate tree: 110 root tests, 354 in `tests/`, and 28 in `modules/tests/`.
- `node --check static/modules/training_routes.js`, `node --check tests/browser/training-absence-role-workflow.mjs`, and `git diff --check` — **PASS**.
- Reviewed screenshots: [save error](screenshots/manager-absence-status-error.png), [saving state](screenshots/manager-absence-status-saving.png), [`Nhận thông tin`](screenshots/manager-absence-info-status.png), and [`Hủy`](screenshots/manager-absence-cancel-status.png). The settled create modal and the 390 px teacher-scoped view were also reviewed from the same disposable browser run.

### Current-main regression rerun — 2026-12-28

- Re-ran `python3 test_all.py` on current `origin/main` at **08134ce**. Runtime files are unchanged from tested candidate **2b3e016**; result was **492/492 PASS** (110 root, 354 `tests/`, 28 `modules/tests/`).
- The Python suite rewrote 28 tracked QA PNG/PDF artifacts. The checkout was clean before the run, and those generated image/PDF changes were restored to the pinned commit. A post-run scan found no database, WAL, or SHM files changed in the worktree.
- This is a Python regression rerun. It does not replace the browser interaction evidence above or live deployment verification.

## Data and release boundary

All create and transition requests in the local browser test used synthetic users, students, classes and absence requests in a temporary SQLite database removed by teardown. Demo inspection was read-only. No workspace, demo or production business record was changed.

Runtime fix: `2b3e016` (`fix(training): match demo absence status transitions`). This verifies the local candidate only. The sole release owner still needs to deploy the exact commit and provide the release receipt before this fix can be called live.
