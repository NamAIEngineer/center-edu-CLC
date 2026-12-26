# Demo invoice multi-line observation — 2026-12-26

## Method and boundary

Authenticated as the demo administrator using the existing local credential source. Opened `https://demo.center.edu.vn/finance/bill/index`, then opened and inspected the unsaved invoice form. No customer was selected, no payment or due date was entered, and the form was not submitted. The probe recorded no page errors or failed API responses.

## Observed behavior

- Selecting the demo catalog line `Phí test` showed a 100,000 VND line and set the transfer-payment field to 100,000 VND.
- Adding `Sách ngữ pháp cơ bản` at 50,000 VND changed the transfer-payment field to 150,000 VND, matching the two displayed line totals.
- The second line exposed separate `Trả luôn` and `Trả sau` choices. The form also kept a separate due-date schedule and six payment-method fields.
- Before a customer was selected, the first line displayed zero for its prepaid/payable/debt columns even though its line total was 100,000 VND. The second line displayed 50,000 VND payable and zero debt with its current default choice.

## Interpretation limit

This confirms the unsaved form's default payment-method total follows the sum of the selected lines in this observation. It does **not** establish saved invoice allocation, customer-dependent calculation, installment behavior, receipt recognition, edit/reload behavior, or how the `Trả sau` choice changes debt. Those semantics remain open; local payment rules must not be changed based on this unsaved no-customer form.

No demo or production business data was written.
