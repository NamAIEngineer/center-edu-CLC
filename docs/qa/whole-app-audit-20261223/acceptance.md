# EasyUp whole-app audit wave — 2026-12-23

## Requirements

- **A1:** Preserve the user's full EasyUp scope: admissions/CRM through student and class creation, training, contract/invoice/debt/reports, all menus and roles, print branding, teacher/parent, responsive UI, loading states and motion.
- **A2:** Find concrete workflow breaks or parity gaps in CRM/admissions and post-save actions, using current repository evidence and existing test artifacts.
- **A3:** Find concrete workflow breaks or parity gaps in contracts, invoices, payment/debt and reports, using current repository evidence and existing test artifacts.
- **A4:** Find concrete role, teacher/parent, responsive, popup/error/loading and motion gaps that can be tested without external writes.
- **A5:** Keep the one VPS deployment agent as the only deployment operator. Code/test and publish `main` stay with the controller; workers are read-only scouts.

## Constraints

- **C1:** Do not touch workspace, demo or production databases. Do not run CRUD against demo/production from these audit tasks.
- **C2:** Workers may read repository/code/tests and existing QA evidence only. They may write only their individually named report file.
- **C3:** No credential access, login attempts, source edits, commits, pushes, deploys, deletions, schema changes, external messages, or worker spawning.
- **C4:** Label findings FACT, INFERENCE, ASSUMPTION or UNKNOWN. Distinguish demo parity from local test evidence.
- **C5:** Root agent remains the only code editor and independent verifier for any later fix.

## Verification

- **V1:** Controller verifies each report exists, has all required fields and a terminal `Status:` line; verifies the pinned source files and commit are unchanged by workers.
- **V2:** Controller independently checks any cited highest-priority finding against source/test artifacts before changing code.
- **V3:** Any future runtime fix gets the smallest sufficient local proof, then an independent review, `main` publication, exact-SHA handoff to the VPS agent, and live verification.
