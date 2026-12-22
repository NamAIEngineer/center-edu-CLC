# CRM scout report — 2026-12-23

## Could not verify

- **UNKNOWN:** Exact demo CRM UI, post-save wording, and the teacher/parent portal path cannot be verified from the local repository evidence examined here. No demo or production access was attempted.
- **UNKNOWN:** This audit does not prove that the local workflow works against the live customer deployment; its workflow evidence is disposable local SQLite only.

## Acceptance table

| ID | Result | Evidence |
|---|---|---|
| A1 | Bounded CRM/admissions slice reviewed; full EasyUp scope remains with controller. | `plans/whole-app-audit-20261223/acceptance.md` |
| A2 | Local prospect post-save actions and conversion chain inspected. | `docs/qa/crm-postsave-workflow-20261222/report.md`; `tests/browser/potential-postsave-actions.mjs` |
| C1 | PASS: no DB, demo, or production access or writes. | Read-only source/report inspection only. |
| C2 | PASS: report is the only worker output. | This file. |
| C3 | PASS: no credentials, source/tests, external writes, commits, deploys, or child agents used. | Session actions. |
| C4 | PASS: claims below are labeled FACT/INFERENCE/UNKNOWN. | Findings section. |
| V1 | PASS: report exists and ends with a Status line. | Controller should re-check. |
| V2 | Evidence cites exact current report/test artifact and the proposed next check is directly falsifiable. | Findings and next test. |

## Conclusion

**FACT:** The local post-save flow already provides the requested next actions for an Admin: care history, trial registration, test appointment and score, waiting-class registration, contract, prepaid invoice, and call history. The local browser workflow also verifies that saving a contract converts and links the prospect to a student and guardian, selected class enrollment enters pending approval, and the records persist after route reload. Sale can create and care for a lead, while contract and invoice actions are hidden and financial writes return 403. Source: `docs/qa/crm-postsave-workflow-20261222/report.md` and `tests/browser/potential-postsave-actions.mjs` (assertions around the contract save at lines 191–220 and Sale financial action guards around lines 305–333).

**INFERENCE:** The biggest CRM-side risk evidenced here is parity certainty, not an identified local dead-end after saving: this workflow has broad local proof but no exact demo comparison. The report specifically says it does not establish exact demo UI parity.

**UNKNOWN:** Whether the live EasyUp CRM menu exposes the same labels/actions and whether a customer's Sale permission groups match this local policy.

## Best next bounded test

Use the existing `tests/browser/potential-postsave-actions.mjs` on a newly bootstrapped disposable SQLite DB, and assert the visible action-menu labels plus contract-to-student, wait-list and invoice reload state. This is the cheapest safe regression if a local post-save defect is suspected. For parity, first obtain an authorized read-only authenticated demo snapshot of the exact prospect action menu; compare its labels to local output without submitting a record.

## Weakest link

The flow report and test establish local behavior but provide no authenticated demo comparison for the exact action menu.

## Unresolved

- Exact demo post-save menu parity remains unknown.
- Teacher/parent parity is outside this bounded CRM slice and remains tracked separately under PRT-001/TCH-001.

Status: DONE_WITH_CONCERNS
Summary: Local CRM prospect post-save and conversion paths have current disposable-browser evidence; no concrete local break was found in the inspected artifacts.
Concerns/Blockers: Exact live demo CRM parity remains unknown and was not accessed.
