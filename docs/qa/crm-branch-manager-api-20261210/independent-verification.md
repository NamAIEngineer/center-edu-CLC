# Independent verification — Branch Manager CRM API denial

## Could not verify first

- **[UNKNOWN]** The complete Python suite and browser workflow were not rerun. I ran only the new focused API regression test, which exercises the relevant role and endpoints on its temporary SQLite database.
- **[UNKNOWN]** No demo or production API, database, or deployment state was checked. This is a local authorization review only.
- **[FACT]** The `BRANCH_MANAGER` policy does not put `/crm/potential/index` in a separate `denied_routes` array. It denies by the closed allowlist: the route is absent from the allowed patterns, and `route_allowed` returns false when nothing matches. The focused regression additionally checks the screen-spec endpoint returns 403.

## Conclusion

**[FACT]** HEAD is `5149090137b715e1a57f3329c685f6c9fc936e5f` (`fix(auth): align branch manager CRM access`), parent `6ba23bfaec9fc5f3072b97f05c9e6ee18cf413fe`. The relevant source, test, and QA report match the commit; the new independent report path was absent before writing. The only worktree changes observed were the pre-existing lesson-plan screenshot files and the prior finance verification report, which were left untouched.

**[FACT]** The role policy denies CRM potential-customer screen access by allowlist omission. The three changed service entry points reject roles other than `ADMIN` and `STAFF`: list, detail lookup, and create. Update and follow-up call the guarded detail lookup before processing payloads. The focused regression test passed, asserting 403 for the CRM route spec, list, detail, create, update, and follow-up API calls.

**[INFERENCE]** The service and route layers now agree on the tested Branch Manager denial. This review supports the bounded API access fix; it does not establish whole-app role acceptance or production behavior.

## Evidence

### Route policy

- **[FACT]** `modules/permissions.py:65-71` defines `BRANCH_MANAGER` with a limited route allowlist that excludes `/crm/potential/index`. `modules/permissions.py:98-106` strips query text, checks denied patterns first, then returns false if no allowed pattern matches. This is an allowlist-based denial, not an explicit entry in `denied_routes`.
- **[FACT]** The new regression calls `/api/screen-specs?route=%2Fcrm%2Fpotential%2Findex` and expects 403 (`tests/test_r19b_people_and_potential.py:212`). The API denial is therefore exercised through the route-policy endpoint as well as checked from the policy source.

### Service and API guards

- **[FACT]** `potential_customers` now calls `require_role(actor, "ADMIN", "STAFF")` at `app.py:11315-11327`.
- **[FACT]** `_potential_customer` uses the same role gate at `app.py:11403-11413`. `potential_customer_detail` reads through this helper (`app.py:11415-11416`); `update_potential_customer` resolves its current record through it before parsing or writing (`app.py:11477-11479`); `add_potential_followup` also resolves through it before validating or inserting (`app.py:11670-11677`). The regression’s empty update/follow-up payloads still receive 403, demonstrating the role guard runs before payload validation.
- **[FACT]** `add_potential_customer` separately requires `ADMIN`/`STAFF` at `app.py:11426-11430`.
- **[FACT]** The HTTP handlers route list/summary, detail, and follow-up reads through these service methods (`app.py:13655-13678`) and POST create/follow-up/update through their guarded methods (`app.py:14284-14289`). No handler-specific Branch Manager bypass is visible in these paths.

### Regression test and report

- **[FACT] PASS:** `python3 -B -m unittest tests.test_r19b_people_and_potential.R19bPeopleAndPotentialTests.test_branch_manager_cannot_bypass_crm_route_policy_through_api -v` — one test passed. It creates a branch and manager, logs in that manager, creates a synthetic lead as admin, then asserts 403 for route spec, list, detail, create, update, and follow-up (`tests/test_r19b_people_and_potential.py:187-217`). The fixture uses `TemporaryDirectory` and cleans it up in teardown (`:14-30`).
- **[FACT]** The committed QA report records the full test module and browser workflow as PASS on temporary SQLite, and links a previously committed CRM metric screenshot (`docs/qa/crm-branch-manager-api-20261210/report.md`). I did not rerun those broader checks. The linked screenshot documents the metric display; it is not a screenshot of the denial behavior. The regression assertions provide the direct denial evidence.
- **[FACT]** The commit diff is limited to the three service role checks, this regression test, and the QA report (`git show --stat 5149090`). No route grant or UI change was introduced.

## Assumptions and unresolved items

- **[ASSUMPTION]** The intended policy is to keep Branch Managers out of `/crm/potential/index` until that role’s CRM row scope is implemented, as stated in the policy comment (`modules/permissions.py:65-67`).
- **Weakest link:** only the focused regression was rerun; the broader browser flow and production deployment state were not independently verified.
- **Unresolved:** None for the tested route and six API calls. The full test/browser suites and live deployment remain outside this verification.

## Final status

**Status: PASS (bounded)** — source, allowlist behavior, service call chains, and the focused disposable-DB regression support the Branch Manager CRM API denial. The route is denied by allowlist omission rather than an explicit `denied_routes` entry.
