# Call-center staff options QA

Date: 2026-12-08
Base: `origin/main` at `0b38ed426dc63ea9dc57c1225f60dcf1306a069c`, plus the local change recorded here.
Data: a disposable SQLite database under `/tmp`; demo and production data were not changed.

## Change

The extension, on-duty staff, and call-history screens no longer fall back to built-in employee names. The form choices now come from the active staff directory and names already stored on that screen's records. With no available staff, the forms show only **Chọn nhân viên**; the history filter shows only **All**. The shared W6 staff/class defaults are empty so a failed lookup cannot display demo-like sample options.

The on-duty staff form also had a save failure: its dynamic staff choice was checked by the API against the old fixed sample list. `_care_reference_options` now supplies the same active directory choices to server validation for both `/callcenter/extension` and `/callcenter/staff`; unknown names remain rejected, while a persisted legacy value can still be edited without changing it.

## Verification

The Playwright browser flow started with an empty employee directory, opened each form from its visible create action, then created a synthetic branch and employee in the disposable database. It verified that the extension form, on-duty staff form, and call-history staff filter exactly matched persisted directory/record values. It then created one extension and one on-duty staff record through their forms, reloaded both routes, and confirmed the saved values remained. Desktop `1440×900` and mobile `390×844` were checked, with no horizontal overflow on mobile.

Results:

- `node --check tests/browser/callcenter-dynamic-staff-options.mjs` and `node --check static/modules/w6_overrides.js`: passed.
- `python3 -m unittest tests.test_care_dynamic_options modules.tests.test_callcenter_staff_projection -v`: 7 tests passed.
- `python3 -m unittest discover`: 110 tests passed.
- `git diff --check`: passed.
- The end-to-end flow passed. Its temporary SQLite file, admin password file and WAL/SHM sidecars were removed after the browser run.

## Screenshots

These images contain only empty screens or the synthetic QA employee created in the disposable database. They are kept in the local QA folder and excluded from Git by the repository's global PNG ignore rule.

- `screenshots/callcenter__staff-empty-form-desktop.png` — staff list and empty form
- `screenshots/callcenter__staff-populated-form-desktop.png` — persisted employee selected
- `screenshots/callcenter__staff-ready-to-save-desktop.png` and `screenshots/callcenter__staff-saved-after-reload-desktop.png` — before save and after reload
- `screenshots/callcenter__staff-populated-form-mobile.png` — staff form at mobile width
- `screenshots/callcenter__extension-empty-form-desktop.png` — extension list and empty form
- `screenshots/callcenter__extension-populated-form-desktop.png` — persisted employee selected
- `screenshots/callcenter__extension-ready-to-save-desktop.png` and `screenshots/callcenter__extension-saved-after-reload-desktop.png` — before save and after reload
- `screenshots/callcenter__extension-populated-form-mobile.png` — extension form at mobile width
- `screenshots/callcenter__history-empty-filter-desktop.png`, `screenshots/callcenter__history-populated-filter-desktop.png`, and `screenshots/callcenter__history-populated-filter-mobile.png` — the history staff filter

## Limits

This verifies option sourcing and responsive layout for these flows. It does not establish full CRUD parity, role coverage, or screen-by-screen equivalence with the live demo. No live-demo write or production deployment occurred in this QA pass.
