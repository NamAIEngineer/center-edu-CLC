# EasyUp live recheck — 2026-12-28

## Scope and release identity

This was a read-only production UI recheck of the promotion form and a reversible test on an existing owned synthetic staff fixture. An existing QA invoice was printed without saving it. No demo business record was submitted.

The clean source checkout is **495d1b8072234d2bb2bef7ffffb9fd4cc182ae18**. Production health returned HTTP 200. Public asset hashes still identify an older runtime:

| Asset | Public SHA-256 | Current main SHA-256 |
| --- | --- | --- |
| /app.js | b65531e2766a93c0768ab1730910b00ab9347e964376b729bb494b50484f3488 | e0402dc74386aed7b7020becb3ba4f28fa7e8c84fe675937b7aa6fcec8f02964 |
| /app.css | 68a5481515a1aadcef719ec593282267cd66709cb149958e5def2110efea218b | 4fd3d413878165f880ac12b28527d6dfe2ff2433068833e740d4e5c06166978c |

A main push alone cannot be treated as a production deployment.

## Promotion create dialog

Authenticated production /crm/discount and opened the create dialog at 1034 × 640. Visible labels were Vietnamese customer-facing labels; none exposed discount_type, item_detail, field_8, total_price_item, or apply_type as labels. The lower Áp dụng, Trung tâm áp dụng, and status controls live inside the dialog's scrollable content pane. Scrolling that pane exposed them while the Hủy and Tạo mới footer remained visible. The create button ended at y=602 in the 640 px viewport. No browser page errors occurred.

The dialog was canceled. After it opened, the browser observed zero POST, PUT, PATCH, or DELETE requests. Login traffic occurred before the read-only measurement window. Screenshots remain in local /tmp artifacts: /tmp/easyup-crm-promo-live-readonly-20261228.png and /tmp/easyup-crm-promo-live-lower-modal-crop-20261228.png. The repository's .gitignore excludes PNG evidence, so these were not force-added.

This establishes the currently served create-form labels and reachability only. It does not establish create/edit persistence or full permission parity. No live promotion was submitted because the production database can contain customer business data.

A single demo attempt from the direct /crm/discount route returned to /login; no demo screen was opened and no business request was submitted. The cause is unknown. Demo parity remains unverified in this recheck.

## Staff multi-permission live check

Using the real staff edit form, temporarily added Finance to one existing inactive synthetic QA staff account that already had CRM and Training. The saved roles were read back, the page was hard-reloaded, and all three selections remained checked. Then Finance was removed in the form, saved, and the page was reloaded again. The original CRM + Training roles and inactive state were restored. No page errors occurred. The reviewed image shows only permission controls and group labels. It remains at /tmp/easyup-live-rbac-selected-three-390-20261228.png; the repository's .gitignore excludes PNG evidence, so it was not force-added.

This is a verified live reversible check for independent multi-select persistence and reload. It does not cover the full role/action matrix or demo staff UI.

## Invoice print-only check

Opened the existing QA-marked invoice HD-MXGD6CF3 from the production UI and generated an A4 portrait print output. The one-page output contained the configured EasyUp branding, loaded PNG logo, invoice title/code, totals, and director signature area. The persisted invoice snapshot before and after printing was identical; the print action made no business write request. The resulting PDF measured approximately 595 × 842 points (A4). To avoid storing the invoice's synthetic contact fields in the repository, the rendered print capture and PDF remain in local /tmp artifacts only; they were visually inspected there.

## Open items

- Production promotion create/edit persistence and role-specific access are unverified.
- Demo teacher/parent and exact demo action parity remain unknown.
- Full menu, role, workflow, responsive and motion coverage is still open.
- The production runtime has not been verified at the current main SHA. No release-owner deployment receipt was available from the orchestration check, so this report does not claim a deploy.
