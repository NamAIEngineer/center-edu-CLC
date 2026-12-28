# Finance payment parity: read-only demo observation — 2026-12-26

## Evidence

- **FACT (DEMO_READ_ONLY):** Using the already authenticated Admin session at `https://demo.center.edu.vn/finance/bill/index`, I opened the existing synthetic QA invoice `AUDIT-1208-REF-BILL`. The detail view showed one invoice line. No field was edited, no save/approval/payment action was submitted, and no demo data was changed.
- The single line displayed: total `8,400,000 VND`, discount `2,000,000 VND`, paid in advance `0 VND`, payable `6,400,000 VND`, remaining debt `5,400,000 VND`, and current amount `1,000,000 VND`. The selected payment method displayed bank transfer for `1,000,000 VND`.
- Screenshot: [`demo-invoice-AUDIT-1208-REF-BILL-detail.png`](screenshots/demo-invoice-AUDIT-1208-REF-BILL-detail.png). The detail table is wider than the visible modal area at about 1034 × 640; the screenshot shows its horizontal scrollbar and the last column partly out of view until scrolled.
- A second `AUDIT-1209-REF-HD` result was a contract link and opened contract detail, not another invoice. It therefore does not add evidence about multi-line payment allocation.

## Local contract and limit

- The local structured invoice API stores invoice lines, payment-method amounts and due dates separately. `payment_amount` is the sum of received payments; confirmation remains a separate explicit action. Existing focused tests cover two invoice lines with mixed payment methods and keep repeated confirmation from recording the same receipt twice.
- **UNKNOWN / OPEN:** The observed synthetic demo invoice has one line only. The demo rule for allocating an installment across multiple invoice lines is not established by this observation. Do not infer a per-line allocation rule or change finance semantics from this evidence.
- **UNKNOWN / OPEN:** The modal's horizontal scrolling is observable, but this single screenshot does not establish whether it breaks expected use or differs from the rebuild at the same viewport. Compare the matching local detail view before treating it as a product defect.

## Local current-working-tree verification

- **LOCAL_PASS:** On top of local `HEAD` `bee376a` plus the uncommitted compact-header fix, `python3 -m unittest tests.test_center_brand tests.test_finance_bill_workflow -v` passed **15/15**. The disposable browser workflow created, edited, reloaded and printed a synthetic invoice, checked mixed cash/transfer payments and due dates, exercised A5/A4 print modes, and proved print-only emitted no bill write request and left the invoice unchanged.
- **LOCAL_PASS:** The detail popup was tested at 901, 1034 and 1150 px. It stayed within the viewport, the document had no horizontal overflow, a wide table remained inside a scrollable wrapper, and the Close/Print actions stayed visible. The 1034 × 640 capture is [`invoice-detail-1034x640.png`](../compact-center-header-20261226/screenshots/invoice-detail-1034x640.png).
- **VISUAL_QA:** The EasyUp-logo print screenshot and A4 landscape rendering were reviewed: [`invoice-print-easyup-logo.png`](screenshots/local/invoice-print-easyup-logo.png), [`invoice-a4-landscape.png`](screenshots/local/invoice-a4-landscape.png). The test output also contains the mobile invoice list at [`invoice-list-mobile.png`](screenshots/local/invoice-list-mobile.png). The A4 landscape PDF emitted by this run is one page.
- **FACT (PAYMENT_TEST):** The focused API test used two invoice lines totaling `950,000 VND`, received `500,000 VND` across cash and transfer, preserved one `450,000 VND` due entry across reload, and rejected a direct status edit. A separate test confirmed a pending invoice through the explicit action twice and kept the receipt at `200,000 VND` without duplication.
- **DATA_BOUNDARY:** These tests used the suite's temporary SQLite database and removed it during teardown. No workspace, demo or production business rows were written by the local tests.

## Publication state

- **FACT (MAIN):** Fresh `git ls-remote origin refs/heads/main` returned `bee376ab86a1c987da0a736893c82acfdf80f304`. The header runtime/test patch is committed locally but is not part of that remote SHA yet.
- **FACT (RELEASE_OWNER):** The latest release receipt and run mailbox show production on exact `e94d05c20a895dfc07753dbc8eef8c571c57cfc9`. Handoff `msg_58e4c8eec157` for `bee376a` remains unhandled and has no receipt. The additional uncommitted header fix has not been sent or deployed.
- **UNKNOWN / OPEN:** A fresh public health/asset read was attempted through the ORCA browser provider, but the newly created page was reported missing by its evaluator. No live UI action or live SHA is claimed from this attempt.

## Remaining finance gap

- **UNKNOWN / OPEN:** Only a single-line synthetic invoice was available for read-only demo inspection. Multi-line payment allocation and the exact displayed `Đã trả trước` / `Phải trả` / `Còn nợ` rules across several lines remain unverified. Keep invoice approval, actual collection and enrollment confirmation distinct; do not invent allocation behavior.

## Data boundary

- This was read-only inspection of explicitly marked synthetic QA records. No live EasyUp production invoice, contract or customer record was opened or changed.
- Screenshot contains the QA invoice and synthetic QA identifiers only; it is evidence of the demo rendering, not an invoice to print or a customer-facing artifact.

## 2026-12-28 unsaved multi-line form recheck

- **FACT (DEMO_READ_ONLY):** In the existing authenticated demo invoice-create form, selected only the QA catalog items `Phí test` (`100,000 VND`) and `Phí ôn thi` (`500,000 VND`). The form showed two item rows totaling `600,000 VND`; its bank-transfer amount initially showed `600,000 VND`.
- **FACT (UNSAVED_FORM):** Changed the transfer amount to `300,000 VND` without saving. The two item rows still showed `0` for `Đã trả trước`, `Phải trả` and `Còn nợ`. No student/customer was selected and no invoice was submitted, so this observation does **not** establish how the demo calculates persisted line allocations or whether the totals refresh after a customer is selected.
- **DATA_BOUNDARY:** No demo invoice or payment was created or changed. The form was left unsaved. When continuing this audit, the browser access host reported unavailable; the unsaved dialog's current state could not be re-observed or confirmed closed.
- **EVIDENCE_LIMIT:** No new screenshot could be captured during this recheck. Treat the values above as a transient UI observation only, not a stored invoice or payment rule.

## Updated remaining finance gap

- **UNKNOWN / OPEN:** The demo's multi-line allocation rules remain unverified because no owned QA student was selected and the form was not persisted. Confirm with a synthetic QA student and a separately labeled demo invoice only if the isolated fixture can be reliably removed; otherwise leave the rule unknown and do not change local finance semantics based on the unsaved form.
- **UNKNOWN / OPEN:** The modal was not verified closed after the browser host became unavailable. No save was clicked, and there is no evidence that the demo database changed.
