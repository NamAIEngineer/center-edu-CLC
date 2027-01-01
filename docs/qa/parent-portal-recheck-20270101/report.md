# Parent portal absence-request recheck — 2027-01-01

**Scope:** Local parent and staff views on a disposable SQLite database, using synthetic linked children and a synthetic absence request. This is one local workflow slice of the active EasyUp parity goal.

## Evidence

- **FACT (LOCAL):** `python3 -m unittest tests.test_parent_portal -v` passed **7/7**.
- **FACT (LOCAL BROWSER):** `CENTER_EDU_VISUAL_CAPTURE_DIR=/private/tmp/easyup-parent-current-20270101-turn node tests/browser/parent-portal.mjs` passed. The flow created and used synthetic parent/child fixtures, switched between linked children, viewed schedule and learning updates, submitted an absence request, saw the pending status, verified the request remained scoped to the selected child, reloaded, and logged out.
- **FACT (STAFF VIEW):** The synthetic pending request appeared in the staff absence queue with the origin labeled `Phụ huynh`.
- **FACT (MOBILE):** At 390 × 844, the parent overview and absence request screen had no horizontal document overflow. Browser page-error collection was empty.
- **FACT (VISUAL):** Reviewed the [mobile parent overview](screenshots/05-parent-overview-mobile.png), [mobile absence-request form](screenshots/08-parent-absence-request-mobile.png), and [staff queue with parent-origin label](screenshots/09-staff-pending-parent-request-origin.png).
- **FACT (DATA BOUNDARY):** The browser harness used a temporary SQLite database and removed it during cleanup. No workspace, demo, or production business data was written.

## Limits

- **UNKNOWN (DEMO):** The EasyUp reference demo’s parent account could not be authenticated in earlier recorded attempts. This test does not establish exact demo parity or prove the production parent workflow.
- Parent messaging, fee visibility, support requests, and profile/account screens remain unverified against the reference demo. Teacher/parent feature parity and full role/menu acceptance remain open.
- This is local workflow evidence only; it does not change runtime code or establish deployment status.
