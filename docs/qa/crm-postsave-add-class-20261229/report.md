# CRM post-save “Thêm lớp học” — 2026-12-29

## FACT — local implementation

- Added the demo-observed `Thêm lớp học` action to the CRM prospect menu for users already authorized to manage finance and read `/finance/contract`. The existing contract permission and versioned add-class API remain the write boundary.
- The action searches contracts for the exact CRM lead ID. With no contract, it explains the next step and opens the existing prefilled contract form. With one unassigned contract, it opens the existing class-assignment form; with several, it asks the user to choose. Contracts already linked to a class lead to a safe explanation instead of a duplicate assignment.
- The existing class-assignment form now disables class selection until a course is chosen, reports loading/empty/error states, and prevents duplicate submission while showing `Đang thêm lớp…`.

## FACT — local verification

- Command: `CENTER_EDU_EVIDENCE_DIR=/private/tmp/easyup-crm-postsave-add-class.9n7vFB python3 -m unittest tests.test_crm_postsave_browser -v` — **1/1 PASS**, 40.845 seconds, `OK`.
- The browser test booted its own production-bootstrap SQLite database under Python `TemporaryDirectory`; it did not use the workspace, demo, or production database. The run covered the existing CRM post-save workflow plus no-contract guidance, contract selection, class assignment through the existing versioned endpoint, class/contract persistence after reload, the already-linked guard, Sale finance permission denial, Finance-authorized Sale access, pending feedback, and duplicate-click suppression.
- The multi-contract chooser branch was exercised by adding a second QA-shaped contract to the browser’s lookup response. Only the real saved contract was selected and written; a true two-contract database case was not created.
- Reviewed the five screenshots below after recapturing them from the dialog element. They contain only the dialog and no CRM table rows from the background.

## FACT — demo comparison evidence

- The earlier read-only authenticated demo observation recorded `Thêm lớp học` in the prospect row menu: [`whole-app-recheck-20261227/report.md`](../whole-app-recheck-20261227/report.md#L919). This turn did not mutate or re-open the demo. It confirms the action label/menu gap that this local slice addresses, but does not verify the full contract-to-class workflow on demo.

## FACT — release checkpoint

- Tested runtime commit `ae467c2235ab01263886b54576eaccfd0e16ab48` was pushed to `origin/main`. A readback with `git ls-remote origin refs/heads/main` returned the same SHA.
- Before release, public `GET https://easyupenglish.edu.vn/api/health` returned `ok: true`. Public `GET /app.js` and `/app.css` succeeded and their hashes matched the pre-release `origin/main` base (`aca305b`). These checks identify the release baseline; they do not verify the new CRM action in production.

## UNKNOWN / OPEN

- The tested commit is on `main`; no production deployment or authenticated production UI check has been reported for it yet.
- Exact demo behavior for no-contract leads, multiple eligible contracts, and an already-linked contract remains unverified. The implementation supplies explicit local guidance for those states.
- Whole-app parity remains open, including B1–B6, CUST1–CUST4, A15–A19, C8, V11, all other route/role combinations, teacher/parent reference access, full finance/report workflows, mobile coverage, and app-wide motion.

## Screenshots

- [No contract guidance](screenshots/crm-add-class-no-contract.png)
- [Choose between contracts](screenshots/crm-add-class-contract-chooser.png)
- [Class assignment form](screenshots/crm-add-class-form.png)
- [Save in progress](screenshots/crm-add-class-saving.png)
- [Already-linked guard](screenshots/crm-add-class-already-linked.png)
