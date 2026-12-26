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

- The first production HTTP attempt in this continuation had a transient provider failure. A later direct read-only SSH and public GET succeeded: `/srv/center-edu/current` resolves to `7cf0dd91b794adf7953f610490068addfe341280`, `center-edu.service` is active, and `/api/health` returns `ok: true`. Public `/app.js`, `/app.css`, `/modules/crm_routes.js`, `/modules/training_routes.js`, and `/modules/parent_portal.js` hashes match source at `7cf0dd9`. `af27971` is an ancestor of the live release but adds later runtime changes: its `/app.js` and `/app.css` hashes differ from public, so that exact runtime is **not deployed**. The external release receipt now records the 2026-12-25 `7cf0dd9` backup, exact-candidate checks, cutover, health and asset evidence.
- This was a read-only version/asset check. It did not query or mutate production business rows and did not repeat an authenticated customer workflow. At runtime commit `af27971`, source hashes are `/app.js` `27a0ca8210756aa8227ed8469d5239153728e35e79985653ce830a6bd124e0a2` and `/app.css` `941f685508f0ff70f877f659adf679c0020688f4807476d6db287920dd423823`, both different from public.
- The earlier handoff terminal handle is stale. ORCA identified the same existing release-owner session that cut over `7cf0dd9` and mapped it to live terminal `term_9bc723d9-7b29-44de-a794-d56371cf4fb6`. Owner status `msg_ffec593087ce` acknowledges candidate `af27971` and says exact-candidate validation is underway; no VPS action will occur until checks pass. Our reply `msg_a619d0133aeb` asks for synthetic owned fixtures only, production/customer data preservation, and an exact release receipt. The independent release receipt confirms authenticated live smoke was **UNKNOWN** because the browser host was unavailable.
- Exact reference-demo parity, all mutations for all screens, full role matrix, remaining finance/report/settings semantics, and per-state responsive/motion coverage remain open. Teacher/parent demo/mobile-app flows remain **UNKNOWN**.

## 2026-12-26 continuation — deployed `af27971` and invoice form comparison

- The sole release owner reports the exact candidate `af279718c224a0bf1311f2df9d04a6034348c902` deployed with an integrity-checked 0600 SQLite backup, active service, passing public health, and no schema or business-record writes. Candidate proof in the receipt is **483/483** full Python tests, **24/24** finance/permission tests, **11/11** teacher/parent tests, and five isolated-database browser workflows.
- Independent read-only verification from this checkout resolved `/srv/center-edu/current` to that exact SHA and `center-edu.service` to `active`. Public `/api/health` returned `ok: true`; public hashes matched `/app.js` `27a0ca8210756aa8227ed8469d5239153728e35e79985653ce830a6bd124e0a2`, `/app.css` `941f685508f0ff70f877f659adf679c0020688f4807476d6db287920dd423823`, `/modules/report_training.js` `8474eac8a2fb5c93dd66a7bb2e91851ee18ca10be64a42f62ee4af1b08aa397f`, and `/modules/w6_screen_utils.js` `4fada48ea0f3a25defb73dd8c450cebe62ca63c5e13d9ccb5a50def6493678ea`.
- A read-only authenticated production invoice check opened the Hóa đơn list, the create form, and print preview for an existing owned QA synthetic invoice. The EasyUp organization details appeared in the preview, along with total 100,000 VND, paid 0, and debt 100,000. No form was submitted and no business row was changed. The preview screenshot was visually inspected in-browser but not saved to this repository.
- A confirmed UI difference remains against the demo's observed invoice grid: demo shows per-line session count, total, advance paid, payable, debt, and final amount. Local shows item/course, class, description, quantity, unit price, discount, and amount, with actual payments and due dates in separate sections. The current local model stores receipts at invoice/payment-method level, not per-line. Do not infer an allocation rule or mark this parity item complete until the demo's behavior for multi-line actual receipts is evidenced.
- The current checkout reran `python3 -m unittest tests.test_finance_bill_workflow tests.test_staff_permission_groups -v` with a temporary screenshot target: **24/24 PASS**. This covers the local invoice lifecycle and Sale, Finance/Admin, Director, and center-manager permission boundaries. Browser screenshots were visually reviewed: [create form](screenshots/invoice-form-local-20261226.png) and [saved detail](screenshots/invoice-form-local-20261226-view.png). The browser flow used its disposable SQLite tenant; it did not write demo or production data.
- The demo reference screenshot cited by the older acceptance note is absent from this checkout, and the fresh CUA inventory reported the browser host unavailable. This continuation adds local form/detail screenshots but no new authenticated demo screenshot. Teacher/parent authenticated demo flows and full invoice role confirmation remain **UNKNOWN**.
- OMT's public [CO Teacher listing](https://play.google.com/store/apps/details?id=vn.omt.centeronline.teacher) names class lists, attendance, per-session review/evaluation, test grading, lesson-content updates, student information, leave/substitute requests, communication, weekly/monthly schedule, and center notifications. The tested local slice covers assigned sessions, attendance/homework/departure and learning views; it has no verified leave/substitute request or teacher-to-parent messaging flow, and lesson-plan editing under a teacher login remains unverified. OMT's [CenterOnline parent listing](https://play.google.com/store/apps/details?id=vn.omt.centeronline) gives only a broad learning-updates/center-notices description, so it does not establish exact parent app screens. These public listings help set scope but cannot replace authenticated demo observation.
- Whole-app audit remains active. Next: continue the route/action/role ledger while resolving the invoice line-level payment semantics from the demo; then implement only a verified mapping and run the focused browser workflow before sending the exact tested runtime SHA to the single release owner.
