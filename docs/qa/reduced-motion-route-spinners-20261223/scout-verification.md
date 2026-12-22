# Independent verification of whole-app audit wave — 2026-12-23

## Could not verify

- Exact current demo CRM and teacher/parent portal parity remains unknown. The scouts did not access demo or production.
- Finance reporting formulas, payment-confirmation propagation and tax/signature/amount-in-words rules remain unknown; no accounting behavior should be guessed.
- The scouts' shallow reviews do not close whole-app route CRUD, responsive, popup or motion acceptance.

## Worker reports and classification

| Scout | Report checked | Acceptance | Classification |
|---|---|---|---|
| CRM | `docs/qa/whole-app-audit-20261223/scouts/crm-scout.md` | A1, A2, C1–C4, V1–V2 present; report cites current CRM post-save test/report and makes parity uncertainty explicit. | DONE_WITH_CONCERNS |
| Finance | `docs/qa/whole-app-audit-20261223/scouts/finance-scout.md` | A1, A3, C1–C4, V1–V2 present; avoids inventing tax/accounting rules and identifies the existing disposable test harness. | DONE_WITH_CONCERNS |
| Roles/UI | `docs/qa/whole-app-audit-20261223/scouts/roles-ui-scout.md` | A1, A4, C1–C4, V1–V2 present. Report's missing-reduced-motion finding was contradicted by the global CSS cascade and required independent follow-up. | DONE_WITH_CONCERNS; suspected defect rejected after direct verification |

## Pin and changes

- Pre-dispatch commit: `2e13db3b7401eb0f94e0bf857dcad2ef1b0c3714`.
- Pre-dispatch tracked-diff hash: `be243e8cf874dcb55d46acf9126318827d029162de4362c36fa9e105bd9aa04a`.
- The post-report diff hash was still the same before the controller's test edit; the workers did not modify application source or existing test files. Each worker wrote its declared report.
- The controller then changed only the motion regression test and QA/ledger documentation. `node --check` and the disposable browser workflow were rerun after that change and passed.

## Direct verification

- Read the shared CSS rule at `static/app.css:1118-1129`; its universal `!important` rules cover the homework/evaluation/parent/button/wizard indicators and override the earlier 2-second parent rule.
- Re-ran `CENTER_EDU_VISUAL_CAPTURE_DIR=/tmp/easyup-reduced-motion-20261223 node tests/browser/customer-feedback-login-permissions.mjs`: PASS. The app's test `finally` removes its temporary SQLite directory.
- CRM and Finance findings describe recorded local evidence and uncertainty; this verifier reviewed their cited existing QA report/test locations but did not repeat those browser workflows because no new local defect was identified in those lanes.

## Weakest link

The round did not perform a fresh authenticated demo comparison or re-run the full CRM/Finance workflows.

## Unresolved

- Obtain safe read-only reference screenshots or access for exact CRM and teacher/parent UI comparison.
- Resolve print data sources and payment/debt formulas from existing code and approved business rules before changing output.
- Continue the remaining P0/P1 menu and route checks; whole-app acceptance is still active.

Status: PASS (bounded)
