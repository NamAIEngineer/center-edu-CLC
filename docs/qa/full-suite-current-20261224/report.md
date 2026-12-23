# Full-suite recheck — 2026-12-24

## Result

**PASS: 472/472 tests.** The runtime candidate is `78aae383eb57afab35437dcbcff7e13d78a06c0f`; the current `main` also contains test-only fixture commit `4b257f11296d6fd0ef8648cac93794adeaa222ff`.

## Test run

- Command: a Python wrapper invoked `python3 test_all.py` with `CENTER_EDU_DB` set to a fresh path under `tempfile.TemporaryDirectory` and `CENTER_EDU_TEST_SCREENSHOT_DIR` set under the same disposable directory.
- Root tests: **110/110 PASS**.
- `tests/`: **334/334 PASS**.
- `modules/tests/`: **28/28 PASS**.
- Sum: **472/472 PASS**. The wrapper exited 0 and removed its temporary database directory.
- The run includes the 7 lesson-workbook import tests (including Chromium desktop/mobile), existing course lesson-plan tests, and the five CRM owner API tests.
- The suite rewrote 11 clean historical screenshot fixtures. Each changed screenshot was restored by exact path. Pre-existing dirty QA reports were left unchanged.

## Finding fixed in test fixtures

- The first full-suite attempt returned HTTP 400 in five legacy CRM API tests. Direct reproduction showed each submitted a free-text `Sale A`, `Sale B` or `Sale C` owner without a matching Sale account; the current CRM service rejects unregistered owner labels to preserve account-scoped ownership.
- `test_app.py` now creates isolated Sale staff fixtures with `Nhân viên sale` permission and branch 1 before those cases. The five formerly failing tests then passed individually.
- This was a test-only correction. Runtime behavior was not relaxed and no production data was changed.
- Test-fixture commit `4b257f1` was pushed to `main`. Production remains deployed at `78aae383`; the release owner was told that no runtime redeploy is needed.

## Data boundary

All CRUD tests ran against temporary SQLite files owned by the tests. No workspace database, demo record, production business record, invoice or payment was modified.

## Limits

The full automated suite is regression evidence, not a demonstration of exact parity across all demo screens or authenticated production roles. Whole-app acceptance remains open; see the whole-app checkpoint for remaining scopes.

Status: PASS / WHOLE_APP_OPEN
