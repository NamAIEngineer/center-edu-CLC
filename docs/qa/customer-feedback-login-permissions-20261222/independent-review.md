# Independent verification — login heading and staff permissions

## What could not be verified

- **FACT:** Exact visual/behavior parity with the live demo was not verified in this bounded review. No demo or production account/session was used, per scope.
- **FACT:** The mobile modal is vertically scrollable; the screenshot shows the permission group area and the start of the following field, so the remainder of the form requires vertical scrolling. The browser check found no horizontal overflow.
- **Weakest link:** The browser test proves the implemented manager's own-group behavior in the local application; it does not prove equivalence to the demo's private role matrix.

## Acceptance IDs addressed

| ID | Independent result | Evidence |
|---|---|---|
| A1 | PASS | Re-ran browser flow: computed title size was 30 px desktop and 21 px at 390 px. CSS specificity now favors `.login-card h1.login-brand-name` over the old 32–50 px rule. |
| A2 | PASS | Re-ran browser flow. Seven admin options and manager-scoped checkbox labels are exposed; Playwright `getByLabel(...).check()` selected two simultaneously without modifier keys. |
| A3 | PASS | Admin-created manager received two groups. On manager login, the form offered only those two groups, allowed both selected, then saved a second staff account; API read-back after reload retained both. Backend still rejects groups not held by the actor. |
| C1 | PASS | No production or demo app/database was accessed. Browser test used an isolated temporary SQLite database; test source deletes its directory in `finally`. No publish/deploy action was attempted. |
| V1 | PASS | Report path was absent at start; branch and commit matched pin; all pinned source/report/screenshot hashes matched before tests. Focused checks were rerun after the last code edit. |

## Summary

**FACT:** The scoped login sizing and staff permission changes satisfy A1–A3 in the local candidate. The change is bounded; it does not establish whole-app demo parity.

## Evidence

- `python3 -m unittest tests.test_staff_permission_groups` — **8/8 PASS**.
- `CENTER_EDU_VISUAL_CAPTURE_DIR=/tmp/center-edu-verifier-login-permissions-20261222-01 node tests/browser/customer-feedback-login-permissions.mjs` — **PASS**. The run used disposable local data and checked desktop/mobile sizing, admin and manager create flows, persisted groups after reload, and zero horizontal overflow at 390 px.
- `node --check static/app.js`, `node --check tests/browser/customer-feedback-login-permissions.mjs`, and `node --check tests/browser/delete-parity-staff-groups.mjs` — **PASS**.
- Direct code inspection: the form serializes repeated checkbox entries with `FormData.getAll('roles')`; `add_staff` validates group names and returns 403 if a staff actor attempts to grant a group they do not hold.
- Visually inspected the four pinned screenshots under `docs/qa/customer-feedback-login-permissions-20261222/screenshots/`. They show smaller login headings, labeled permission checkboxes, and saved groups in the staff table. The permission screenshot has no transient loading overlay.
- Pinned file hashes matched at review start. The focused test output was directed to `/tmp`; no source or pinned screenshot was targeted by the run.

## Confidence

**FACT:** High confidence for the local behavior exercised above. **INFERENCE:** The fix likely resolves the customer's two reported usability issues. Exact demo parity remains unknown.

## Out-of-scope noticed

- The broader app audit, teacher/parent demo role parity, invoice behavior in production, Git publication, and VPS deployment are outside this review.
- No changes were made to code, tests, screenshots, DBs, or docs other than this verifier report.

## Unresolved questions

- Exact demo role behavior remains unobserved because this verifier did not use demo access.

Status: PASS (bounded)
Summary: A1–A3 and C1 pass for this local customer-feedback slice; whole-app parity is not claimed.
