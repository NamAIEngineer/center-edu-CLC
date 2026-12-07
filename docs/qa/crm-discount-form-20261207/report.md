# CRM promotion form — production asset check

Date: 2026-12-07

## Verified

- Production release `29338db807d4d952ae23fd755ddce72841c873c1` is serving `/app.js` with SHA-256 `9938733aaa48fb81b846e785e32d2c82177f993f2c31f49183bd795aedc4e47f`, matching `static/app.js` in `origin/main`.
- The served bundle contains the dedicated `crmDiscountModal` form and does not contain the generic `Nhập dữ liệu để thử` prompt.
- Public `/` and `/app.js` both return HTTP 200 with `Cache-Control: no-cache`; the HTML references `/app.js` without an immutable version suffix and does not register a service worker. A client should revalidate the bundle when it reloads.
- A fresh read-only demo capture of `/crm/discount` confirms the create form uses Vietnamese field labels for promotion code, name, dates, discount, gifts, gift value, notes, apply scope, center and status. It has no generic internal-key labels in the visible create form. The screenshot is [here](demo-reference/01-live-create-form.png).
- The demo form was opened and inspected only; no record was submitted or changed. No production database rows were read or changed for this check.

## Limits

The production bundle was verified through public HTTP, but an authenticated production screenshot and live create/edit persistence check were not performed in this turn. `no-cache` is observed at the public endpoint; downstream proxy/browser behavior was not directly observed. This note covers the live demo labels and production asset delivery only; whole-app acceptance remains partial.
