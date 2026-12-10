# Independent verification — CRM successful-care summary

## Could not verify first

- **[UNKNOWN]** Live demo metric semantics were not checked in this review. The committed QA report itself says its saved demo images do not establish the formula. Do not claim local metric parity with the live demo.
- **[UNKNOWN]** I did not rerun the full browser workflow. The committed report records a PASS, and the committed browser script contains a Sale-role after-reload assertion; the independent runtime check below was the focused Python API test only.
- **[FACT]** The `BRANCH_MANAGER` case was not exercised. `potential_customers` allows that role in the service, while `potential_customer_summary` allows only `ADMIN` and `STAFF`; the GET handler calls both. If branch managers are expected to use this endpoint, the combined response will fail. This role mismatch predates this commit.
- **[FACT]** `scope=sale` is validated by both list and summary methods but is not itself added to either SQL `WHERE`. Both methods otherwise use the same non-deleted and actor-scope filtering. **[UNKNOWN]** Whether the Sale route is meant to restrict its list by owner was not resolved here.
- **[UNKNOWN]** No production or demo API was called, and no push/deploy status was independently checked.

## Conclusion

**[FACT]** Candidate `HEAD` is `6ba23bfaec9fc5f3072b97f05c9e6ee18cf413fe` (`fix(crm): count successful care events`), and the local `origin/main` ref points to the same commit. The relevant worktree blobs for `app.py`, the focused test, browser flow, QA report, and screenshot match the commit. The new report path was absent before this review. The eight modified lesson-plan screenshots and the existing finance verification report remain untouched.

**[FACT]** The change replaces the successful-summary count of `CONVERTED` prospects with a count of persisted follow-up rows whose outcome is exactly `Chăm sóc thành công`. It restricts those events to the same non-deleted, actor-scoped prospect IDs used for the summary’s totals and status counts. The focused API test passed in a temporary SQLite database. The committed screenshot visibly shows `Chăm sóc thành công 2` after reload.

**[INFERENCE]** The successful-care event count is supported for the local API and the committed UI evidence. It counts each matching event, so one prospect can contribute more than one. Live-demo parity remains UNKNOWN; this bounded result is not whole-app acceptance.

## Evidence

### Query and permission path

- **[FACT]** `app.py:11360-11400` validates `scope`, constructs a predicate beginning with `deleted_at IS NULL`, applies `scoped_entity_ids(actor, "potential_customer")` when present, and reuses that predicate for status/total counts and the follow-up subquery. The subquery counts `potential_customer_followups` rows with `outcome=?` and a `potential_customer_id` in that filtered prospect set. It does not join all follow-ups into the status count, so repeated events do not inflate `total` or `by_status`.
- **[FACT]** Before this commit, `successful` was `counts.get("CONVERTED", 0)` (`6ba23bf^:app.py`, lines 11360-11396). The new query changes only `successful`; total and status values remain prospect counts. This matches the test’s check that creating a `CONVERTED` prospect alone does not increase successful-care, while two saved events increase it by two.
- **[FACT]** The list method uses the same `deleted_at IS NULL` and `scoped_entity_ids` logic (`app.py:11315-11358`). The `GET /api/potential-customers` handler returns list data and summary together (`app.py:13655-13662`). For staff, the GET dispatcher invokes `require_staff_read_api` before routing (`app.py:12957-12960`); `/api/potential-customers` is allowed to Sale, customer-management, or customer-support groups (`app.py:12691-12711`). The summary service also requires `ADMIN` or `STAFF` (`app.py:11366`).
- **[FACT]** `scoped_entity_ids` supplies branch entity IDs for branch managers, but that role is excluded from the summary method’s role gate (`app.py:2311-2321`, `11366`). The role mismatch described above is unchanged from the parent commit.
- **[FACT]** Follow-up rows are keyed to a customer and have an `action_type` plus `outcome` (`app.py:1111-1119`). The write method validates the action type and stores the outcome (`app.py:11670-11690`). The summary intentionally selects by the persisted outcome, independent of prospect status.

### Focused check and attached evidence

- **[FACT] PASS:** `python3 -B -m unittest tests.test_r19b_people_and_potential.R19bPeopleAndPotentialTests.test_potential_summary_counts_successful_care_events -v` — one test passed. The test checks the before count, creates a converted prospect without changing `successful`, records two successful-care follow-ups, then checks `total +1` and `successful +2` (`tests/test_r19b_people_and_potential.py:154-185`). The fixture uses `TemporaryDirectory` and removes it in teardown (`15-30`).
- **[FACT]** The committed browser flow asserts a Sale actor’s summary increases by two after two saved follow-ups and page reload (`tests/browser/potential-postsave-actions.mjs:365-375`). The committed QA report records this full browser flow as PASS on a temporary SQLite DB; I did not rerun that larger flow (`docs/qa/crm-care-metric-20261210/report.md`).
- **[FACT]** I opened `docs/qa/crm-care-metric-20261210/screenshots/sale-summary-after-two-events.png`. It shows the CRM list after reload and the top summary displaying `Chăm sóc thành công 2`. Its blob ID is `48731d47247d75127211c7b08a0c716251523061`, matching the worktree file hash and the commit tree. The screenshot is attached evidence, not proof of demo behavior.
- **[FACT]** The UI renders the API’s returned `summary` (`static/app.js:4124-4130`). The Sale route requests `?scope=sale` (`static/app.js:4125-4127`); that scope is currently validated but does not create an additional SQL filter in either the list or summary method.

### Pin and worktree

- **[FACT]** `HEAD` and local `origin/main` were both `6ba23bfaec9fc5f3072b97f05c9e6ee18cf413fe` before and after the focused test. No network fetch was performed, so the current remote branch tip is not independently established.
- **[FACT]** `git diff 6ba23bf --` for the changed source, tests, QA report, and screenshot was empty at the final check. The screenshot’s worktree hash matched its commit blob. The only unrelated pre-existing worktree entries observed were the eight lesson-plan screenshots and `docs/qa/finance-bill-class-link-20261210/verification.md`; neither was changed by this review.

## Assumptions and unresolved items

- **[ASSUMPTION]** “Chăm sóc thành công” means every persisted follow-up row with that exact outcome, regardless of the follow-up action type or current prospect status. The UI and focused test use CALL events; broader action-type semantics were not separately tested.
- **Weakest link:** no live-demo formula comparison was performed, and the complete browser flow was read but not rerun.
- **Unresolved:** Does the live demo count care events or converted prospects? Should `scope=sale` restrict by Sale owner? Are branch managers intended to receive this combined list-and-summary response?

## Final status

**Status: PASS (bounded)** — the committed local query, permission gate, focused API behavior, and attached screenshot support this CRM summary fix. Live-demo metric parity, full browser rerun, and the adjacent branch-manager behavior remain unverified or out of scope.
