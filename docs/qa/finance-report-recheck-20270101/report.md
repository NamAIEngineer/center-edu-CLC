# Finance invoice print and report recovery recheck — 2027-01-01

**Scope:** Current-source local finance and report workflows using disposable SQLite and synthetic students, classes, invoices and brand settings. No demo or production business data was written.

## Evidence

- **FACT (API):** `python3 -m unittest tests.test_finance_bill_workflow tests.test_finance_contract_balance tests.test_report_export_settings tests.test_report_filter_domains -v` passed **20/20**. It covered invoice create/edit/reload, class/course links, explicit confirmation for received amounts, due-date recalculation, legacy migration, Sale read-only access, contract balance/version controls, and report export settings/filter year domains.
- **FACT (INVOICE BROWSER):** `tests/browser/finance-bill-workflow.mjs` passed against a fresh localhost server on temporary SQLite. The workflow saved EasyUp center identity/logo, searched invoice rows, created and edited an invoice with a class/course line, split payments and due dates, checked totals, reloaded, and exercised print-only.
- **FACT (PRINT):** The browser verified A4 portrait, A4 landscape, A4 split, and the reference-format option; A4 split produced two copies on one page. The rendered receipt included the saved logo and EasyUp name/address/hotline/website, invoice and contract identifiers, customer/contact details, line item, received amount, balance, amount in words and signature labels. The print-only path sent no bill write and left the saved invoice unchanged.
- **FACT (REPORT RECOVERY):** `tests/browser/report-register-learning-retry.mjs` passed after a simulated report network failure. The UI showed localized retry guidance, loaded the report after retry, and kept horizontal table scrolling inside the table region on mobile.
- **FACT (VISUAL):** Reviewed the [saved EasyUp brand settings](screenshots/brand-settings.png), [A4 invoice](screenshots/invoice-a4-portrait.png), [two-copy split print](screenshots/invoice-a4-split.png), [mobile print options](screenshots/invoice-print-options-mobile.png), [mobile report error](screenshots/report-network-error-mobile.png), and [recovered mobile report/table](screenshots/report-recovered-mobile.png).
- **FACT (DATA BOUNDARY):** The invoice browser used an ephemeral local server and disposable SQLite database, stopped and cleaned up after the run. The report workflow likewise used its local isolated test setup.

## Limits

- **UNKNOWN (DEMO):** Exact invoice line/payment allocation, VAT, amount-in-words, signature and report formula parity with the authenticated demo remains unverified where not directly observed.
- This is local behavior evidence. Production writes were not performed; current-live print actions and all finance/report role combinations remain open.
