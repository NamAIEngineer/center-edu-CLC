# Sale CRM filter workflow QA — 2026-12-22

## Result

`tests/browser/crm-live-filter-options.mjs` passed in Chromium against a fresh local app instance with a disposable SQLite database. It exercised:

- Sale pending enrollment: tenant-scoped course options, combined status/weekday/session/course/search filters, clear/reset behavior, reload, and an empty/nonempty result state.
- Sale trial enrollment: tenant-scoped class options and combined class/status/date/search filters.
- A 390 px mobile viewport with no document-level horizontal overflow.
- No browser page errors or console errors during the tested flows.

The run created two classes, two courses, and four sessions using synthetic records. The app process and its temporary database directory are removed in the test's `finally` block. The workspace and demo databases were not opened.

## Reproduction

```sh
CENTER_EDU_VISUAL_CAPTURE_DIR="$PWD/docs/qa/crm-sale-filter-workflow-20261222/screenshots" \
  node tests/browser/crm-live-filter-options.mjs
```

Observed result:

```json
{"result":"PASS","role":"Sale","routes":["/sale/pending_enrollment/index","/sale/class_enroll_trail_wait"],"options":{"classes":2,"courses":2,"sessions":4}}
```

## Screenshots

- [Pending enrollment filters after reload](screenshots/pending-filter-after-reload.png)
- [Pending enrollment combined filters](screenshots/pending-combined-filters.png)
- [Pending enrollment empty state](screenshots/pending-empty-filters.png)
- [Sale trial enrollment combined filters](screenshots/trial-combined-filters.png)
- [Sale trial enrollment on mobile](screenshots/trial-filters-mobile.png)
- [Admin pending enrollment options](screenshots/crm-pending-filters.png)
- [Admin filtered trial enrollment](screenshots/crm-trial-filtered.png)

## Limits

This verifies these two local Sale routes and their related Admin filter options. It does not establish demo parity, CRUD completion, or filter behavior on other CRM routes and roles. Those remain open in the app-wide audit.
