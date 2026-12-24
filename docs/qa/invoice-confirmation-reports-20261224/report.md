# Confirmed invoice reporting boundary — 2026-12-24

## Customer rule

- Only an approved/confirmed invoice counts as a fee or collected receipt.
- Invoice approval and enrollment confirmation remain separate workflows.

## Findings and changes

- `modules/report_crm_center.py` filled CRM “Thực thu (Theo hóa đơn)” from every linked invoice, including pending and rejected rows. It now uses confirmed invoices only. If an older schema has no `confirmation_status`, the adapter does not infer that its invoice amounts are collected; contract total remains available.
- `modules/finance_report_adapter.py` included all invoice statuses in “Báo cáo doanh thu theo hình thức thanh toán”. The report now totals confirmed receipts only. Date filters, payment-method grouping and reference columns remain unchanged.
- No enrollment state transition was added. The CRM-to-contract integration test now confirms that approving a linked invoice leaves its enrollment confirmation `PENDING` for its separate workflow.

## Verification

- `python3 -m unittest tests.evidence.test_W5_report_crm_center tests.evidence.test_W5_report_finance_payment tests.test_crm_lead_contract_conversion modules.tests.test_finance_report_semantic modules.tests.test_finance_report_route_gap -v` — **29/29 PASS**.
- Coverage includes pending, confirmed and rejected invoice values; old bill schemas without a confirmation field; CRM receipt/method/date projection; payment-method totals; CSV columns; and invoice/enrollment state independence.
- `python3 -m py_compile modules/report_crm_center.py modules/finance_report_adapter.py tests/evidence/test_W5_report_crm_center.py tests/evidence/test_W5_report_finance_payment.py tests/test_crm_lead_contract_conversion.py` — PASS.
- `git diff --check` — PASS.
- Tests used in-memory or disposable SQLite databases. No workspace, demo or production database was written.

## Release boundary

- Status at report creation: **LOCAL_PASS**. Publication, release-owner deployment and live report verification are pending; no deployment is claimed.
- Broader finance reports, reconciliation, role coverage and exact demo parity remain open in the whole-app ledger.
