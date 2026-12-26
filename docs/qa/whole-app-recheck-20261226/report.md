# EasyUp current-checkout route and training recheck — 2026-12-26

## Scope

This is a targeted current-checkout regression slice at `af279718c224a0bf1311f2df9d04a6034348c902` on `origin/main`. The complete screen/role/action ledger remains active. All browser writes used synthetic data in isolated temporary SQLite databases and were removed during cleanup. No workspace, demo or production business data was written.

`python3 test_all.py` completed successfully: **483/483** tests (110 root, 345 in `tests/`, 28 in `modules/tests/`).

## Route and empty-state scan

- `tests/browser/empty-state-coverage.mjs` passed **137/137** navigation routes, found **106** empty screens with a working entry, and reported **0** browser page errors.
- It checked route transitions, empty-state guide behavior, one real create-form destination, daily-evaluation loading failure/retry, and the 390 × 844 mobile guide/form layout. It opened first actions and dismissed them without saving business rows.
- Visually inspected screenshots: [mobile guide](../all-route-entry-20261226/screenshots/customer-empty-state-guide-mobile.png), [daily-evaluation filters](../all-route-entry-20261226/screenshots/daily-evaluation-filter-screen.png), and [recovered retry state](../all-route-entry-20261226/screenshots/daily-evaluation-api-recovered.png).

## Responsive and action-opening check

- `tests/browser/undetermined-route-audit.mjs` covered **24 routes × 2 viewports = 48 observations** at 1440 × 900 and 390 × 844. All navigations returned HTTP 200; the report contained **0 page/API/console errors** and the maximum document overflow was **0 px**. The check opened matching first actions without submitting forms.
- Follow-up on the long mobile CRM registration-form modal confirmed its internal scroll reaches the enabled **Lưu** button and the document remains 0 px wider than the viewport. The loading indicator shown in an immediate capture cleared after its request finished.
- Visually inspected [modal top](../all-route-entry-20261226/screenshots/crm-event-form-390-top.png) and [modal bottom with Save](../all-route-entry-20261226/screenshots/crm-event-form-390-bottom.png). The screenshots are local synthetic form state; no form was submitted.

## Training workflows

- `tests/browser/daily-evaluation-session-flow.mjs` — **PASS**: class/session selection, roster, quick rubric scoring, publish, class comment, reload persistence, published-edit lock and mobile layout.
- `tests/browser/homework-session-workflow.mjs` — **PASS**: class → lesson → roster → score/comment; student scope; submission, upload/download; assignment create/reload; mobile table containment.
- `tests/browser/feedback-attendance-materials.mjs` — **PASS**: menu navigation, materials create/edit/reload/delete, attendance completion save/reload, and no browser/console errors.
- Visually inspected mobile samples: [daily evaluation](../training-followup-20261226/screenshots/evaluation/06-mobile-session-screen.png), [homework](../training-followup-20261226/screenshots/homework/homework-session-mobile.png), and [training menu](../training-followup-20261226/screenshots/materials/training-daily-evaluation-v2-menu-open.png).

## Related current checks

- CRM promotion create/edit/reload and mobile follow-up: [`crm-discount-followup-20261226`](../crm-discount-followup-20261226/report.md). This confirms Vietnamese labels and the local disposable CRUD flow; it does not close production/role/demo parity.
- Invoice brand and print workflow: [`brand-invoice-followup-20261226`](../brand-invoice-followup-20261226/report.md).
- Teacher/parent web roles: [`teacher-parent-followup-20261226`](../teacher-parent-followup-20261226/report.md).

## Limits and next work

- The fresh production HTTP route reported a transient provider failure, and the available web reader could not access the production API/assets. `af27971` is **not confirmed live** by this check; the release owner has not supplied a deployment receipt in this continuation.
- Exact reference-demo parity, all mutations for all screens, full role matrix, remaining finance/report/settings semantics, and per-state responsive/motion coverage remain open. Teacher/parent demo/mobile-app flows remain **UNKNOWN**.
