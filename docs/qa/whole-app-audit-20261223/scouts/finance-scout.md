# Finance lifecycle audit — 2026-12-23

## What could not be verified

- **UNKNOWN:** Current demo payment confirmation effects on contract `paid_amount`/`debt_amount`; exact formulas for live reports; full role matrix; and any demo print fields beyond the previously observed template. No demo or production access/write was attempted in this scout.

## Acceptance

| ID | Result |
|---|---|
| A1 | Finance is one lane of the full CRM→student→training→contract/invoice/debt/report and role/UI scope; this report does not close the goal. |
| A3 | Traced local contract/invoice/payment/print evidence and identified the highest-confidence unclosed gap. |
| C1 | No database, demo or production interaction. |
| C2 | This report is the only file changed by the scout. |
| C3 | No credentials, source/test changes, commit, push, deploy or external message. |
| C4 | Facts, inference and unknowns are labeled below. |
| V1 | Exact cited reports and code/test references were reopened during this audit. |
| V2 | Finding can be independently checked against the cited report and renderer/model evidence. |

## Findings

1. **FACT:** Local browser evidence covers invoice create/edit/reload with a synthetic invoice: two line items at 500,000 VND each, 100,000 VND discount, 500,000 VND collected using two methods, and a 400,000 VND due item. `docs/qa/finance-bill-workflow-20261222/report.md` records the resulting 900,000/500,000/400,000 totals and print output.
2. **FACT:** The existing invoice print-only check proves that clicking a row-level `In hóa đơn` reads invoice detail and prints without a POST; `tests/browser/finance-bill-workflow.mjs` and `tests/test_finance_bill_workflow.py` provide a disposable local harness. `docs/qa/finance-bill-print-only-20261223/report.md` records 8/8 focused Python tests and one-page A4 verification.
3. **FACT:** The observed demo print template has contact/parent, VAT, amount-in-words and signature areas that the current local bill model/render does not supply. The existing print QA report explicitly says these fields are absent and avoids inventing tax/accounting data.
4. **FACT:** A separate demo installment observation in `docs/qa/finance-contract-installment-20261209/report.md` shows two invoices for one contract (7,000,000 VND then 560,000 VND), but whether/when demo confirmation updates contract cumulative paid/debt fields was not observed. The report says local contract totals remain separately stored to avoid double counting.
5. **INFERENCE:** The highest-value next safe increment is to make the current print-field gap concrete with a read-only field audit and a disposable local browser assertion, then implement only fields whose source and semantics already exist (customer/parent contact and amount-in-words if there is a deterministic agreed formatter). VAT/signature fields require verified center/accounting source and policy before they should be added to the model.
6. **UNKNOWN:** It is not established that the missing tax or signature data exists in current records or that the demo requires these fields for every invoice type. No accounting formula or VAT rule should be inferred from the screenshot alone.

## Best next bounded test/fix

Use a fresh temporary SQLite database with the existing `tests/browser/finance-bill-workflow.mjs` fixture. Add a print-renderer assertion that enumerates the available persisted customer/parent contact and amount-in-words inputs and compares them with the observed template. If a source field already exists, test its safe projection into print CSS without altering totals or payment semantics. If a required field has no source or an amount-in-words rule is not documented, leave it visibly unavailable and report the required business rule instead of adding a guessed default. Do not write to production/demo.

## Evidence reviewed

- `docs/parity/MATRIX.csv`: FIN-001 / APP-001 current open states.
- `docs/qa/finance-bill-workflow-20261222/report.md`.
- `docs/qa/finance-bill-print-only-20261223/report.md`.
- `docs/qa/finance-contract-installment-20261209/report.md`.
- `tests/browser/finance-bill-workflow.mjs`, `tests/test_finance_bill_workflow.py`.
- `static/modules/finance_contract.js` contract form/list projection; `app.py` finance bill/contract schema declarations (the task was read-only).

## Weakest link

The key print-template gap is established by prior observed screenshots/report, but this scout did not independently open the live demo template or re-run the browser test.

## Unresolved

- Which source should provide phone/email/parent details for each invoice?
- Is VAT required on every receipt, and where is its rate/value maintained?
- What approved Vietnamese amount-in-words formatter and rounding policy should be used?
- What signature blocks are required and are they static center data or per-invoice data?
- What exact event updates contract cumulative paid/debt fields after a payment is confirmed?

Status: DONE_WITH_CONCERNS
Summary: Read-only finance audit completed for A1 and A3; current local invoice/payment workflow has disposable test evidence, while print-field and contract-confirmation semantics remain open.
Concerns/Blockers: Demo and production were not accessed; report relies on existing QA observations for template parity.
