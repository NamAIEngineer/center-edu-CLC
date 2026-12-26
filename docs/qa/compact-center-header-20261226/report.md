# Compact desktop center header — 2026-12-26

## Finding and fix

- **FACT (LOCAL_REPRO):** At 1034 × 640, after opening the synthetic invoice detail popup, the configured name `Hệ thống anh ngữ Quốc tế EasyUp English` wrapped vertically inside the topbar center selector. The viewport had no page-level horizontal overflow, but the header was visibly broken.
- **ROOT_CAUSE:** Between 901 and 1150 px, the branded center selector and branch scope shared the topbar row with the icon actions. Flex shrink allowed the long center-name span to wrap at spaces rather than keep a usable single-line label.
- **LOCAL_FIX:** The center name now truncates with an ellipsis in that compact desktop range, while its full text remains in the button's accessible name and hover title. The branch scope/helper text and action gaps are bounded at the same breakpoint. No brand data or permission behavior changed.

## Proof

- **LOCAL_PASS:** The browser regression in [`finance-bill-workflow.mjs`](../../../tests/browser/finance-bill-workflow.mjs) checks 901, 1034 and 1150 px. It asserts no document overflow, selector in viewport, one-line center name, full EasyUp accessible name, bounded invoice table scrolling, and visible modal actions at 1034 × 640.
- **LOCAL_PASS:** `python3 -m unittest tests.test_center_brand tests.test_finance_bill_workflow -v` passed **15/15** on a disposable SQLite database. `node --check static/app.js`, `node --check tests/browser/finance-bill-workflow.mjs`, `python3 -m py_compile app.py`, and `git diff --check` passed.
- **LOCAL_PASS (FULL_SUITE):** `python3 test_all.py` passed **484/484** against a detached `bee376a` worktree with exactly this three-file patch applied: root **110/110**, `tests/` **346/346**, and `modules/tests/` **28/28**. `CENTER_EDU_DB` pointed to `/private/tmp`; full-suite screenshot side effects were isolated to the temporary worktree, not the primary checkout.
- **VISUAL_QA:** The final 1034 × 640 invoice-detail capture was visually reviewed: [`invoice-detail-1034x640.png`](screenshots/invoice-detail-1034x640.png). The EasyUp selector is a single line with an ellipsis; the invoice modal and its actions remain fully visible.
- **DATA_BOUNDARY:** Only the test suite's disposable local SQLite database and synthetic invoice were used. No workspace, demo or production business rows were changed.

## Publication state and limits

- **FACT (MAIN):** At report capture, `origin/main` was `bee376ab86a1c987da0a736893c82acfdf80f304`. The fix is committed locally; it has not yet been pushed or handed to the release owner.
- **FACT (LIVE):** The latest available release-owner receipt reports production at `e94d05c20a895dfc07753dbc8eef8c571c57cfc9`. The exact `bee376a` handoff remains unhandled and has no receipt. No part of this fix is live yet.
- **UNKNOWN / OPEN:** The verified main-published commit and live deployment have not yet been produced for this patch. Public browser verification was unavailable in this turn because the new ORCA browser page was not found by the evaluator.
