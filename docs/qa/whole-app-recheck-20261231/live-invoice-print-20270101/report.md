# EasyUp production invoice print recheck — 2027-01-01

## Result

**B1 identity/logo and the print-only path of B2 passed on the current production release.** This does not prove invoice creation/save-and-print or close the whole-app goal.

## Live release and brand

- **FACT:** A fresh read-only SSH check resolved `/srv/center-edu/current` to release `cdd5f43fc70cd3e50c6e83ecd92fcbd09d7f3804`; `center-edu.service` was active and internal `/api/health` returned `ok: true`.
- **FACT:** Public `/app.js`, `/app.css`, and `/modules/training_routes.js` returned HTTP 200 with SHA-256 values matching the current `origin/main` checkout: `30fc5d5259743c6aeade2fe281bd8a8441b359931943138c987871b55cda8440`, `45b50bba8f0eedd31c40d5a18841d7b9065bc1d5c09a34cd10bd765909498c49`, and `c60cc879e20d698c475f5d37a8a11f41a4d659bd874db5558e78c901f1802631`.
- **FACT:** In a fresh isolated Admin QA browser profile, `/center/manager/index` loaded the configured center name, address, hotline, website, and logo preview. Reloading `/` displayed the same name and logo in the shared header. I did not submit the settings form.

## Owned QA invoice

- **FIXTURE:** Existing synthetic invoice `HD-MXGD6CF3`, linked to the owned QA learner. Its visible note states it is synthetic, with no payment received and no reconciliation. Before printing, the table filter returned exactly this one QA row; the row was already confirmed with `0` paid.
- **ACTION:** Opened only this row's “In hóa đơn” flow, chose A4 portrait, and used the print action. The current application handler performs a GET for the invoice and calls the browser print renderer; no invoice save or confirmation control was clicked. Orca blocked the native system print dialog, so the rendered print page was saved to PDF through the browser. No business record was changed.
- **VISUAL CHECK:** The captured 595×842 A4 portrait output shows the configured logo, “Hệ thống anh ngữ Quốc tế EasyUp English”, `175 Ngọc chi, Vĩnh Thanh, Hà Nội`, hotline `0867678896`, website `https://www.easyupenglish.edu.vn`, invoice code, linked QA learner, zero received, balance due, line item, and signature blocks. The output was visually inspected.

Evidence:

- [A4 portrait PDF](invoice-a4-portrait.pdf)
- [Rendered page image](invoice-a4-portrait.png)

## Still open

- The create and save-and-print production paths were not exercised; the local disposable-database browser suite remains the evidence for those flows.
- The original customer logo attachment is not available in this chat's local files, so exact pixel comparison with the sent image remains unknown.
- Teacher/parent supplied logins still have not succeeded on the demo web login. Official product descriptions support separate mobile role experiences, but they are not proof of this demo tenant's screens, permissions, or the supplied accounts. Do not claim exact teacher/parent parity until a working reference app/session is available.
- This read-only invoice pass does not close all menu, CRUD, permission, report, responsive, motion, or teacher/parent acceptance items.
