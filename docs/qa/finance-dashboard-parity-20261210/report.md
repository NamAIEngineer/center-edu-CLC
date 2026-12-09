# Finance dashboard visual parity — 2026-12-10

## Demo comparison

- Read-only demo checks opened `/dashboard/finance` and `/dashboard/crm`.
- Both demo routes show the contract/inventory cards in a roughly one-to-two top row and the cash-flow/promotions cards in equal-width lower columns.
- The demo cash-flow card shows a monthly chart with selectable series. Its promotions card is populated from active offers.
- Before this change, local `/dashboard/finance` used the correct top-row proportion but kept the lower cards at one-to-two width. Its three cash labels ran together without spacing. Local `/dashboard/crm` still has no chart and no populated promotions list; that remains open.

## Change

- The local finance dashboard now uses a 12-column layout: contract/inventory at 4/8 columns, then cash-flow/promotions at 6/6 columns.
- The chart scales to the card width. Its three value labels use a wrapping flex row with visible spacing.
- The audit checks that the finance dashboard renders three separated legend entries.

## Verification

- `tests/browser/undetermined-route-audit.mjs`, route `/dashboard/finance`, passed at 1440px and 390px. Both visits returned HTTP 200 with no page, console, or HTTP errors and no horizontal overflow.
- The audit found three visible legend entries, `display:flex`, and a 14px column gap at both widths.
- Screenshots use a fresh temporary SQLite database with zero finance rows. The DB and sidecars were removed automatically.
- The demo was read only; no demo or production business records were created or changed for this comparison.

## Screenshots

- [Local desktop, 1440px](screenshots/finance-dashboard-desktop.png)
- [Local mobile, 390px](screenshots/finance-dashboard-mobile.png)

## Remaining parity

- Local finance still uses an aggregate three-value chart and a fixed three-offer list; it does not yet match the demo's monthly selectable chart or live active-offer list.
- Local CRM dashboard still lacks the demo chart and populated promotions. These dashboard data differences remain part of the app-wide audit.
