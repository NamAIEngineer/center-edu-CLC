# Handoff checkpoint

## Completed in this session

- Confirmed REA and application roots are separate.
- Preserved existing source; no reset, clean, branch deletion, deployment or production mutation.
- Captured source hash snapshot before new documentation.
- Logged into reference through Playwright/ORCA browser flow and observed authenticated dashboard/menu identity.
- Playwright inspected 18 representative reference routes; all were HTTP 200 and authenticated. Sanitized receipt: `plans/ref-survey-20261105.json`.
- Ran current local baseline and post-fix suite: 107 tests PASS; Python and JavaScript syntax PASS.
- Added `docs/parity/TAKEOVER.md`, `docs/parity/MATRIX.csv`, and this handoff.
- Fixed generic training projection: `/training/announcement`, `/training/event`, and `/training/post` now render persisted values through additive `display_data`; route headings match observed titles. Added focused regression.
- Fixed CRM appointment owner filtering: `/crm/potential/appointment` now builds the observed `Nhân viên` options from persisted appointment rows, keeps route-owned controls out of generic normalization, and filters/clears correctly in a real browser smoke.

## Active work

- Reference route survey complete for 18 representative routes; deeper mutation/API semantics remain bounded UNKNOWN.
- Generic training projection fix integrated and verified with local Playwright rich-demo smoke.
- CRM owner-filter fix is integrated in the working tree; browser smoke created only synthetic local rows in `/tmp/center-edu-care-owner-20261105.sqlite3` and stopped cleanly.
- Wave 2 projection verification completed 2026-11-05: `CenterEduService.generated_screen()` keeps persisted form payloads in `record.data` and exposes additive observed-column values in `record.display_data`; `static/app.js` and `static/modules/training_routes.js` consume the projection. Regression covers `/training/announcement`, `/training/event`, and `/training/post`.
- Exact local evidence: `python3 -m unittest discover -s . -p 'test_*.py' -v` -> **107/107 PASS**; focused projection test -> **PASS**; Python compile, JS syntax, and `git diff --check` -> **PASS**. Source hashes: `app.py` `280586a60b7376f9f90de3fb2e4ce046784014f6c9a60843601aec59eaead120`, `test_app.py` `69a8ca70eddad87c9f777a319042a95b5414f78a0009b5831dea7c6fcb768889`, `static/app.js` `6d0e3e011bfbe90c0943b39254a3b4ee1d5206f3ef7b8ba81bd601b7e9fc3ab5`, `static/modules/training_routes.js` `849236f58565cf95c49d47eadd0f62615609be51f359ad26d7f996f9dccfa889`.
- Ownership/runtime receipt: CENTER run `run_bf152f4f7779`, coordinator `term_73a214dd-0d3a-467a-8011-e1e78f4f7779`, generation 5. ORCA worker attempts were blocked at `agent-trust-workspace` after correct repo registration (`repo 671fb1a7-030f-4bef-86b8-d305e514f085`); failed dispatches `ctx_fcb8003079d5`, `ctx_2886849e5dd6`, `ctx_e3d9b2bca7b5` were released. Internal reviewer lanes: `/root/local_gap_audit` (CEDU-FIX-01), `/root/qa_reviewer` (CEDU-QA-03), `/root/reference_survey` (CEDU-REF-01).
- Integration receipts: commits `7d2534b` (projection implementation/regression) and `3da0fe0` (FIN-002 blocker/MATRIX), followed by `26921e4` and `463b9bb` handoff/verifier receipts, pushed to `NamAIEngineer/center-edu-CLC` branch `center-edu-rebuild-verified`; final remote SHA verified as `463b9bb5b944189cef4f7fa7be0bcc3a25115dfd`. No merge, deploy, or main-branch mutation.
- Independent verifier receipt: [`verifier-wave2-20261105.md`](../plans/center-edu-rebuild-20261030/supervision-20261103/reports/verifier-wave2-20261105.md), SHA-256 `cf3fc6953ee019506441cf92a642ef58bc54f601f0485bd58772ac76ac2bb948`, verdict `PASS_WITH_LIMITATIONS`. It independently ran 22 projection/supervision tests, class-post 5/5, W5 report 5/5, disposable ADMIN/API read-back (HTTP 200, truthful empty state, export 403). Its separate 106-test invocation recorded one stale pagination assertion; coordinator's current discovery run is 107/107 PASS. Populated projection read-back and reference visual parity remain unverified there.
- New independent populated proof: [`rich-demo-http-proof-20261105.md`](../plans/center-edu-rebuild-20261030/supervision-20261103/reports/rich-demo-http-proof-20261105.md), SHA-256 `a0307ffc3a9cef797d39b59d65b7c8a8fc01fd087f8c9ecf46f368be4b61121e`. Disposable process `127.0.0.1:19018` authenticated with HTTP 200; announcement/event/post each returned HTTP 200 with 12 persisted rows; `q=Demo 01` returned one match per route; raw `data`, projected `display_data`, and direct SQLite rows were read back. Runtime stopped cleanly.

## Known blockers / limits

- `SOURCE_ROOT` is not a Git repository; use file snapshots/hashes for integrity until an application worktree is identified.
- Reference private API, exact role matrix, formulas, and equal-state visual parity remain UNKNOWN until fresh direct evidence exists.
- Historical README receipts must not be treated as current runtime proof.
- Browser host is unavailable/disabled in this session; authenticated reference parity, equal-state screenshots, mobile `390x844`, and current finance duplicate-control/native-date reproduction remain **UNKNOWN**. Prior `113/134 rendered`, `21 UNKNOWN` route inventory remains the truthful coverage checkpoint.
- Current local browser capability proof: `require('playwright')` -> `NO_PLAYWRIGHT`; CUA inventory -> `browsers: []`, `Browsers: Error: The browser access host is unavailable`. No install, profile restart, settings bypass, or security change attempted.
- The prior QA lane reported one stale assertion against generated pagination markup; the current source suite is green after the projection regression update. This does not establish reference visual parity.

## Next step

Next: use an available local browser harness to reproduce the reported finance filter duplication and date-format behavior from current source; if browser remains unavailable, keep those findings `SUSPECT/UNKNOWN` and do not patch from screenshots alone. Independent verifier must run after the next source edit. Global status remains `PARTIAL / NOT_ACCEPTED`.

## Next bug ledger checkpoint

- `TRN-003` — **FIXED / VERIFIED locally** — owner: lead; evidence: `rich-demo-http-proof-20261105.md`, `MATRIX.csv`; populated HTTP/DB proof now exists for all three training routes.
- `FIN-002` — **VERIFIED LOCALLY WITH LIMITATIONS** — owner: lead; evidence: `finance-dom-wave-20261105.md`, DOM screenshots/hashes, current `MATRIX.csv`; paired select/search controls match the 23-filter observed contract, while the reproduced native date conversion was fixed route-owned with `data-date-text`. Post-fix DOM at `1440x900` and `390x844`: four date controls remain `type=text`; filter `HD-005` reduces rows `10→1`; clear restores `10`. Independent verifier report `verifier-finance-wave-20261105.md` confirms the bounded local behavior; reference/private parity remains UNKNOWN.
- `QA-UI-001/002` — **BLOCKED / UNKNOWN** — owner: runtime/host; evidence: CUA inventory and verifier reports; reference parity and mobile visual acceptance cannot be promoted from source/API evidence.

## Host notification checkpoint

Notifier: `/Users/nam/Documents/System-Agentic_AI/scripts/center-edu-notify`, fixed host thread, metadata-only and idempotent. Duplicate event/path/hash is suppressed; `QUEUED` means accepted by the notifier, not delivered/accepted by host.

- `report` `rich-demo-http-proof-20261105.md`: event `9345b83a2852e6b9`, state `QUEUED`, receipt `01a1abe8-b77f-7281-8d42-0d9c514c17d5`.
- `report` `verifier-wave2-20261105.md`: event `98a34d0d3ff5d910`, state `QUEUED`, receipt `01a1abe9-1ec9-7632-b7f7-17bbfbf746cc`.
- `report` `finance-dom-wave-20261105.md`: event `904470612374e67f`, state `QUEUED`, receipt `01a1abf3-a085-7002-b700-00b4f9c44c83`. Host delivery remains pending; do not resend duplicate event.
- `report` `verifier-finance-wave-20261105.md`: event `bdb47a20af590691`, state `QUEUED`, receipt `01a1abfd-7049-7fa3-b318-1dd3fe893a15`. Host delivery remains pending; do not resend duplicate event.

## FIN-002 independent verification checkpoint

- Target fix: `f152d7375633a7407dfdc0fc1ce25aaab35b089f`; verifier report SHA-256 `ccd52b8a3e6d254d539cb8404cc8fc1a741e0d301f6d080c4a26c8f66162a53f`.
- Independent verifier used isolated Chrome/Playwright-core at `1440x900` and `390x844`; 23 labels, 10 selects, 13 text inputs, four date filters `type=text` + `data-date-text=1`.
- Valid `05/11/2026` emitted `date_from=2026-11-05` and returned the filtered local row; clear reset restored the unfiltered table. Impossible `31/02/2026` returned HTTP 400 `date_from must be YYYY-MM-DD`; reversed range returned HTTP 400 `date_from must be before or equal to date_to`.
- Desktop table wrapper did not overflow (`1224=1224`); mobile preserved horizontal table scroll (`1165>338`). No reproducible 404 post-fix. Focused verifier suite: 12 PASS; JS syntax and diff-check PASS.
- Canonical PNGs and SHA-256: `desktop-1440x900.png` `920ed9643daedf7f61c8e29bf3027a001ca5d2fcec9c1a10e6987e3034ba93a9`; `mobile-390x844.png` `60e4d1df89a77e5111129bd81c3cb591a2c062bf886660e9ec07d18f122b5a5f`.
- Verdict `PASS_WITH_LIMITATIONS`: local FIN-002 behavior is verified; reference equal-state visual/private semantics and ordinary-date runtime remain UNKNOWN. Paired controls are retained because the observed screen spec contains all 23 controls; no duplicate-control bug is claimed.
- Continue invoking the notifier once per substantive report/done/failure artifact, exact canonical report path, no raw body/credentials/customer data. Do not treat queued as delivered; retain the 3-hour host fallback.

## FIN-003 localized date-filter error UX

- Current working-tree edit in `static/app.js` maps known finance date validation errors to Vietnamese UI text while preserving backend HTTP 400, `VALIDATION_ERROR`, and raw JSON messages. Source SHA-256: `84923c34c69c035e96ae425b5bb6c697fe17d9a4d7aef022d596d6466717e302`.
- Local disposable smoke at `127.0.0.1:19023` verified valid `05/11/2026` → ISO query and clear reset; impossible date and reversed range → Vietnamese toasts with backend 400/error-code/raw-message receipts. Summary stayed at prior totals in the invalid cases; the earlier zero-summary observation remains unconfirmed.
- Evidence: `plans/center-edu-rebuild-20261030/supervision-20261103/evidence/finance-error-ux-wave-20261105/` (`desktop-1440x900.png` SHA `b7f8f1becc5f51208c8634e2e6c1aa64e3f8c1e7560f8dfe9291d8ea31806f22`; `mobile-390x844.png` SHA `7cf2fab4a70a5bcbc14bfe425d432988d95e2ab22d99f391792b0d3855a3239d`; `network.json` SHA `980c72c32826c4f635539682caa1016e44e04d399b597459020a2ec9e87275d8`; independent receipt SHA `fbc83919b131a5a3b990b23be725aabc41f74376d98dcb74949ea43db1d549ee`).
- `FIN-003` is `VERIFIED WITH LIMITATIONS` after independent VERIFY-06 (`verifier-finance-error-ux-20261105.md`, SHA-256 `7fa095b5f3a6f72dd7bfd04a0dcaf2ef300104c0e54bcba963faf5785747cbfa`). Independent source hash matches `84923c34c69c035e96ae425b5bb6c697fe17d9a4d7aef022d596d6466717e302`; receipt `independent-network.json` SHA `fbc83919b131a5a3b990b23be725aabc41f74376d98dcb74949ea43db1d549ee`. Invalid and reversed filters preserve backend HTTP 400/raw errors while showing Vietnamese toasts; summary stays at 86 and clear restores 10 rows. Intermediate partial-date request can render before final validation; mobile table overflow remains UNKNOWN in this run. Reference parity, ordinary-date runtime, and the 21 route/action UNKNOWN cells remain UNKNOWN. Global status remains `PARTIAL / NOT_ACCEPTED`.
- `report` `finance-error-ux-wave-20261105.md`: notifier event `cc0221b2b4d7ab39`, state `FAILED`, receipt `Error: failed to queue session message: thread/queue/add failed: failed to read thread: invalid thread-store request: no rollout found for thread id 01a1a127-838d-7c91-a620-ad3b68b2c37d (code -32603)`. Do not blind-retry; host transport state is a bounded runtime blocker.

## CEDU-CLASS-01 local gap audit

- Read-only local audit report: `plans/center-edu-rebuild-20261030/supervision-20261103/reports/local-gap-audit-training-class-20261105.md`, SHA-256 `e28e0c2a815dd02bffc224267f79c918edfedb679a532b4664084eeade1a6e5d`.
- Disposable runtime `127.0.0.1:19105` + SQLite stopped cleanly. Login 200; `/api/classes` returned 25 persisted rows; `q=ENG-FND` matched; no-match returned `[]`; invalid status and reversed date range returned 400 `VALIDATION_ERROR`; SQLite read-back confirmed `ENG-FND-01`.
- `/training/class` HTTP 200 and route labels were observed. Live DOM hydration, pagination, empty-state interaction, and reference parity remain UNKNOWN because browser host is unavailable. No source change.
- Notifier event `e15a2ca56f95df71` state `FAILED`, same bounded thread-store error as FIN-003 (`no rollout found`); no blind retry.
- `report` `verifier-finance-error-ux-20261105.md`: notifier event `74a3ef51732ee694`, state `FAILED`, receipt same invalid thread-store/no rollout error; no blind retry.
- Integrated commit `9408c52` (`fix(center): localize finance date filter errors`) pushed fast-forward to `origin/center-edu-rebuild-verified`; no merge/deploy/main mutation. Final focused checks: JS syntax PASS, `test_health_and_public_shell` PASS, `test_finance_contract_filter_matrix_and_summary_are_scoped` PASS, diff-check PASS.
- Notifier `done` event `03f38bb75a8b8233` for FIN-003 also failed with the same invalid thread-store/no rollout receipt; host fallback remains required.


## 2026-11-06 priority UNKNOWN route wave

- `CEDU-TRN-001`: [local-gap-audit-training-timetable-20261106.md](../plans/center-edu-rebuild-20261030/supervision-20261103/reports/local-gap-audit-training-timetable-20261106.md), SHA `92efe449d29a2b034d1908473548b346f266c1e4105c553f393dd8e27542d613`. Local `/api/timetable` 200 with 364 persisted rows; room/week filters 200; CSV export 200; invalid date 400. Local `/api/attendance` 200 with 864 persisted rows; status/date filter 200; invalid status 400. Route HTML and renderer markers present. Browser DOM, pagination, mobile, empty-state, role/reference parity remain UNKNOWN.
- `CEDU-CRM-FIN-UI-002`: [local-gap-audit-crm-finance-20261106.md](../plans/center-edu-rebuild-20261030/supervision-20261103/reports/local-gap-audit-crm-finance-20261106.md), SHA `aeec4780ddf3eae7bcadafe84d91f47108bb28caf751262c7c540002d7ba2e50`. Independent QA rendered six priority routes: CRM potential/appointment, finance bill/revenue, sale contract, survey. APIs and screen specs 200; truthful empty/nonempty states observed. Search/reset/modal/export/status mutation and DB read-back remain UNKNOWN because the bounded interaction harness timed out. No source edits.
- Exact next route owners: training lane → `TRN-001/TRN-002/TRN-004/TRN-005`; CRM/finance lane → `CRM-001/CRM-003/FIN-001`; report/setup lane → `REP-001/SET-001`; coordinator owns integration and independent post-edit verification. No global 134/134 claim.
- Notifier diagnostics: nonsecret runtime values were `HOME=/Users/nam`, `CODEX_HOME=/Users/nam/.codex`, unset `CODEX_PROFILE`, `codex=/Users/nam/.local/bin/codex`, version `codex-cli 0.163.0`; expected target `CODEX_HOME=/Users/nam/.codex` matches. Receipt DB currently has `QUEUED=4`, `FAILED=4`; recent failures are recorded as `FAILED` with exact `no rollout found` receipts. No reset, account/provider/global-config change, proxy, or blind resend.
- New report events `14d5bc5a6ab56274` (training timetable) and `6bdc22e826c7faed` (CRM/finance) failed at the same bounded thread-store error; host fallback remains active. Do not re-notify already reviewed FIN-003 artifacts.


## CEDU-REP-SET-001 report/setup audit

- Report: `plans/center-edu-rebuild-20261030/supervision-20261103/reports/local-gap-audit-report-setup-20261106.md`, SHA `4db43d1ed77d55c0b0faf1ee522961293a2cbc0911b2192353e593f5fc4e21b4`.
- Disposable runtime `127.0.0.1:19066`, Playwright/Chrome, no source or reference writes. `/report/finance/revenue_center` API 200; `/survey` rendered with filter/export; `/setup/classroom` Admin list/no-match/export 200; Student `/api/surveys` and `/api/classrooms` 403; finance revenue report role-filtered 200.
- `/center/classroom/index` is not the local canonical route; `/setup/classroom` is implemented. `/center/index` has no local screen contract and returned `SCREEN_SPEC_NOT_FOUND`. `/center/holiday/index` generated route loaded; mutation persistence remains UNKNOWN.
- `/report/finance/revenue` and `/report/attendance` alias probes triggered server-side unknown-route socket hangup; classify as an implementation/runtime defect candidate, not a browser parity claim. The recorded `ReferenceError: Cannot access 'sp' before initialization` appeared in this harness capture but no `sp` declaration exists in tracked app source; classify tool/harness provenance UNKNOWN pending isolated reproduction.
- Alias handling was subsequently fixed in `modules/report_engine.py` and `app.py`, then independently verified as REP-002. Generic generated-screen contracts and report/setup UI parity remain open. Do not bulk patch missing reference contracts.
- Notifier event state `FAILED` remains separate and recorded by its event ID; host fallback active.


## REP-002 report alias/error-boundary fix

- Source fix: `modules/report_engine.py` maps legacy aliases `/report/finance/revenue` → `/report/finance/revenue_center` and `/report/attendance` → `/report/training/attendance`. `app.py` converts unknown `KeyError` report definitions to structured HTTP 404 `NOT_FOUND`; `test_app.py` covers aliases, export, and unknown route.
- Focused test: `test_report_engine_v2_catalog_run_export_and_no_fake_rows` PASS; `py_compile` and diff-check PASS.
- Independent R2 report: `plans/center-edu-rebuild-20261030/supervision-20261103/reports/verifier-report-alias-r2-20261106.md`, SHA `1dedd36c4ba0ebece4870e721f5a9af225b1fed3c80721cd7f59a99caef5807b`, verdict `PASS_WITH_LIMITATIONS`. Alias run/export and canonical routes returned 200 JSON/CSV; `/report/training` and `/report/unknown` returned structured 404 JSON; no socket hangup.
- UI parity, role matrix, mutation semantics remain UNKNOWN. Notifier event `1163316d8674e96f` state `FAILED` with existing no-rollout thread-store receipt; no blind retry.
- Notifier `done` event `d7b2d5fd5a059537` for REP-002 verifier report: `FAILED`, exact receipt `invalid thread-store request: no rollout found for thread id 01a1a127-838d-7c91-a620-ad3b68b2c37d (code -32603)`. No blind retry; host fallback remains active.

## Release follow-up — 2026-12-22

- Latest `main` before this handoff refresh: `ca27ca8`. The CRM appointment date-input regression was fixed in `0c9ac3e` (change input type before assigning parsed ISO date), then Playwright-verified with appointment filters and finance-revenue create/search/edit/reload/mobile. Full `python3 test_all.py`: 451/451.
- CRM promotion UI and empty states were rechecked: the form shows Vietnamese labels and the empty state has no “Nhập dữ liệu để thử” prompt. All-route smoke: 137 routes, 106 empty screens with a working first action, 0 browser page errors; a simulated daily-evaluation API failure showed a localized retry state and recovered.
- EasyUp logo and contact details were fetched from the public production brand API and used only on a disposable local database. The local print test verified the real PNG logo, center name, address, hotline, and website. Public production checks were GET-only.
- Local parent and teacher workflows passed again. Demo teacher and parent role screens remain unknown: the manager session is available, but supplied role logins return a generic authentication error; both matching account records are marked active. Public demo login page and public product descriptions do not prove role parity.
- Deployment remains open. Production `/app.js` (`3805c41931a6b297da0a1683a0e5502c49e39044a10b62903ee7296e3fdfec28`) differs from current `main` (`static/app.js` `d92ea33dc97576d0e0224cb52ec077f6255f2e020f6794c61a9d03af48e6ccae`); `/modules/parent_portal.js` returns 404. Key-only SSH still returns `Permission denied (publickey,password)`, the local SSH agent is unavailable, and ORCA has no VPS terminal. No deploy workflow exists.
- Detailed evidence and screenshots: `docs/qa/crm-workflow-20261222/`, `docs/qa/easyup-brand-role-recheck-20261222/`, `docs/qa/all-route-render-smoke-20261222/`. Do not mark app-wide parity or deployment complete.

## Recheck after role and invoice verification — 2026-12-22

- Re-ran `python3 test_all.py`: **453/453 PASS** (110 root, 315 `tests/`, 28 `modules/tests/`). The invoice browser regression is part of this suite and passed on its disposable local server/database. Its assertions cover the EasyUp name/logo/contact details on invoice print, amount and debt totals, class link, create/edit, and reload. The branded print screenshot in `docs/qa/easyup-brand-role-recheck-20261222/screenshots/easyup-invoice-print.png` was visually reviewed.
- Re-ran `node tests/browser/parent-portal.mjs`: **PASS** for staff account creation/edit, parent login, linked-child portal, four sections, reload/logout, and 390px layout. Re-ran `node tests/browser/attendance-session-teacher-workflow.mjs`: **PASS** for assigned-session attendance, homework/departure save and reload, out-of-scope denial, and 390px mobile roster. These are local disposable-data results, not exact demo parity.
- Fresh read-only production GETs: `/api/health` 200; `/api/brand` 200 with `name=Hệ thống anh ngữ Quốc tế EasyUp English`, requested address/hotline/website and PNG logo. Production `/app.js` SHA-256 is `3805c41931a6b297da0a1683a0e5502c49e39044a10b62903ee7296e3fdfec28`; current `main` `static/app.js` SHA-256 is `d92ea33dc97576d0e0224cb52ec077f6255f2e020f6794c61a9d03af48e6ccae`. `/modules/parent_portal.js` still returns 404. Branding is present in production, but the parent portal bundle from current `main` is not.
- Demo role recheck: the login form exposes username and password only (no center-code field). The supplied teacher and parent credentials both return the generic login failure and remain on the login screen. Exact demo role UI and permission parity remain **UNKNOWN**. Public descriptions for [CenterOnline for Parents](https://play.google.com/store/apps/details?hl=vi&id=vn.omt.centeronline), [CO Teacher](https://play.google.com/store/apps/details?hl=es_HN&id=vn.omt.centeronline.teacher), and [teacher/parent roles](https://center.edu.vn/details/32/vai-tro-cua-centeronline-doi-voi-giao-vien-phu-huynh-cua-trung-tam) list additional capabilities such as parent messaging, absence requests and support. The local parent portal has no matching workflows; these remain explicit gaps pending authenticated reference evidence and an agreed workflow.
- Read-only manager-side check of `/center/teacher` and `/center/parent/index` found records matching the supplied teacher username and parent phone; both are marked `Kích hoạt`. Their login attempts still fail generically, so the exact cause is unresolved. No password was reset. The demo class-list headers match the 10 labels in the local class screenshot; a fresh local browser rerun passed list/detail, paging, search, empty-state, reload, and all four course follow-up route actions. Demo row data was not retained; its temporary screenshot was deleted after visual comparison.
- ORCA orchestration check for `run_08ba98fd0331` / `term_b378d292-2c4c-4fda-8782-2f706116c6d4` returned `No messages`; the local audit terminal remains live. No demo, workspace or production database was mutated. The test suite refreshed some tracked screenshots as a side effect; those files were restored to their committed versions after visual inspection.
- VPS deployment is still blocked: ORCA has no authenticated VPS terminal in the current session, no SSH host/environment is saved, and no native Terminal window is open. At recheck, `main` and `origin/main` were at `f79b8ce76ee875beda94a28e7df63e98e35b0da7`; this documentation-only update does not alter runtime. No new code fix was indicated by these reruns, and this session did not deploy the newer parent portal to production.

## Customer follow-up — login heading and multi-group staff permissions — 2026-12-22

- Based on the latest customer feedback, the login center-name heading now uses the intended 21–30 px range; the previous `.login-card h1` rule had overridden the smaller brand-title rule.
- The staff create form now uses checkboxes for permission groups. Admin can select multiple groups; staff managers see only groups they already hold, with `Quản lý trung tâm` selected by default. Server-side role validation remains unchanged.
- Focused browser evidence: [`customer-feedback-login-permissions-20261222/report.md`](../qa/customer-feedback-login-permissions-20261222/report.md). It records desktop/mobile screenshots, admin and manager create flows, saved-role API read-back after reload, and 390 px layout checks.
- Verification: focused browser flow passed; `tests.test_staff_permission_groups` passed 8/8; `python3 test_all.py` passed 453/453; JavaScript syntax and diff checks passed. The suite refreshed ten unrelated tracked screenshots; those were restored.
- Commit `98cffbd` is now on `origin/main`; it includes the login-title sizing and staff permission-checkbox fixes, focused browser evidence, and screenshots. Local verification passed again (browser flow, staff permission tests 8/8, syntax and diff checks). No production or demo database was mutated. Whole-app/demo parity and production deployment remain open.
- Fresh ORCA demo review: the manager session is authenticated, but both supplied teacher/parent logins still fail generically in an isolated profile. A Google Drive video preview now plays; the sampled CRM frame does not show role portals, and the separate download is blocked by Drive's high-traffic quota. No demo mutation was made.
- Public Google Play references show teacher attendance/menu screens and parent login/home/class-post/account screens. Store descriptions add teacher communication/notices and parent messaging, absence requests and support. These are product references only; local exact demo parity remains unverified, with parent messaging/absence/support/profile listed as open gaps.
- Fresh read-only production GETs still show `/api/brand` with EasyUp name/address/hotline/website/logo, but `/app.js` hash `3805c41931a6b297da0a1683a0e5502c49e39044a10b62903ee7296e3fdfec28` differs from the local candidate, and `/modules/parent_portal.js` returns 404. Production is not running the current portal release.

## Follow-up — edit existing staff permission groups — 2026-12-22

- Fixed the staff edit gap found in the release handoff: Admin can now update permission groups for an existing `STAFF` account. The edit form loads current groups; the API validates allowed names, requires Admin, preserves optimistic concurrency, and writes changed groups to the audit event. Staff managers cannot modify groups, and `BRANCH_MANAGER` targets cannot receive staff groups.
- Main commit: `7d1761ab940c2612a04cb636d48a6f724c2d7d75` (`fix(auth): allow admin to edit staff permissions`), pushed and confirmed at `origin/main`.
- Verification: `tests.test_staff_permission_groups` **9/9 PASS**; Playwright create/edit/save/reload workflow **PASS** on disposable SQLite; `node --check` and `git diff --check` **PASS**. Screenshots and exact steps are in [`customer-feedback-login-permissions-20261222/report.md`](../qa/customer-feedback-login-permissions-20261222/report.md).
- Sent durable VPS handoff `msg_11aa717d6edb` requesting deployment of this exact commit and production asset/health verification. Production deployment is **not yet confirmed**. The whole-app parity matrix remains incomplete; the live demo's staff permission edit UI also remains unverified.

## Current continuation checkpoint — 2026-12-22

This dated status supersedes earlier deployment and asset notes in the historical entries above. The objective remains active; B1–B6, CUST1–CUST4 and A15–A19/C8/V11 are not closed as a group.

- **Workspace ownership:** current clean checkout is `/private/tmp/center-edu-class-list-detail-20261222`, branch `codex/class-list-detail-link-20261222`. At checkpoint start, `HEAD`, freshly fetched `origin/main`, and GitHub API all resolved to `37c6289114cddaeec8b90d62afb7d5b44f1a5c19`. The older `/Users/nam/orca/workspaces/center-edu-rebuild/class-create-demo-parity-20261208` checkout has uncommitted work and was left untouched.
- **Coverage ledger:** all 25 CSV rows parse with the expected 10 columns and unique IDs. The second historical `TRN-003` row was renamed `TRN-007`; no other references depended on the duplicate ID.
- **Production release:** read-only SSH wrapper confirmed `/srv/center-edu/current` points to release `37c6289114cddaeec8b90d62afb7d5b44f1a5c19` and `center-edu.service` is active. Public `/api/health` returned 200. Cache-busted `/app.js`, `/app.css`, `/modules/training_routes.js` and `/modules/parent_portal.js` each returned 200 and matched that commit. Previous release notes saying the parent module was 404 are stale.
- **CUST1 — live login heading:** PASS at desktop 1440×900 (30 px), tablet 768×1024 (23.04 px), and mobile 390×844 (21 px). Logo loaded, document width equalled the viewport, and Playwright saw no page errors. Screenshots are in `docs/qa/customer-feedback-login-permissions-20261222/screenshots/06-live-production-login-desktop.png` and `07-live-production-login-mobile.png`.
- **CUST2 — multi-permission create/edit:** local disposable browser test PASS, including create/edit/reload; `python3 -m unittest tests.test_staff_permission_groups -v` passed 9/9. Production assets are current, but authenticated production save/reload and permission enforcement remain untested. No existing real staff account was changed.
- **B1 — EasyUp identity:** production `/api/brand` GET returned the requested name, address, hotline, website and PNG logo; login rendered the logo. Exact equality to the original chat image cannot be rechecked from this workspace because that attachment is not available here.
- **B2 — invoices:** local disposable invoice create/edit/print test and A4 brand screenshot are documented in `docs/qa/center-brand-invoice-20261222/report.md`. Live print/PDF for an owned QA invoice is still open; no invoice or payment was changed in this continuation.
- **B3 — teacher/parent:** local teacher and parent implementation evidence remains in the QA reports. The supplied demo teacher/parent credentials previously returned the generic login error; no blind retry was made. The production parent module is present, but authenticated EasyUp teacher and parent login, scoping and role actions remain open.
- **B4/B5 — whole-app UI and motion:** the screen-by-screen visual/motion audit is still open. A shared reduced-motion rule was added locally and the focused browser test verifies reduced and default preferences. This candidate is not yet pushed/deployed. No claim is made for all CRUD animations or all responsive screens.
- **TRN-006 — class creation:** current-main disposable Playwright passed class creation, roster transition, weekly schedule edit, syllabus, reschedule/cancel/replace history and clean console. Production `training_routes.js` is present and matches main; no live class was created in this continuation.
- **B6/CUST4 — next publish:** the release agent owns VPS actions; this chat owns source, tests and main publication. ORCA accepted a status receipt for the already deployed 37c (`msg_51cc839739d2`) at the live terminal mailbox; no agent acknowledgement has arrived. The next release message must contain the exact tested commit, focused regressions and limitations; confirm the agent's release receipt, then recheck public hashes/health before continuing another batch.
- **Data boundary in this continuation:** public GETs, route snapshots and disposable local tests only. No workspace, demo, or production database mutation was made.
- **Checkpoint storage:** the Notion MCP/skills tool was not available in this host session and the guide URL could not be opened by the web reader. This repository checkpoint and `MATRIX.csv` are the durable project record; do not claim a Notion update.

## Continuation checkpoint — rehydrated 2026-12-22

The same full-app goal remains `active`; no replacement goal was created. Scope remains the existing CRM/admissions → student/class → training → finance/contracts/invoices/debt/reports audit, every menu and role, responsive UI/motion, EasyUp brand/print, and teacher/parent flows. Customer requests B1–B6, CUST1–CUST4 and A15–A19/C8/V11 remain acceptance items; this checkpoint is not a completion claim.

- **Clean source pin:** this checkout `/private/tmp/center-edu-class-list-detail-20261222` is clean at `2af7ed5a3af0f6e2e3935322eaa503d4c7f6f6f0`; freshly fetched `origin/main` and GitHub API `main` match. The old checkout `/Users/nam/orca/workspaces/center-edu-rebuild/class-create-demo-parity-20261208` and its uncommitted changes were left untouched.
- **Current live read:** EasyUp `/api/health` returned `ok: true`. A cache-busted public `/app.css` returned 200 and SHA-256 `27edfce33c50c34804463b4006d1d80da545c44ed32f75a933eb5be0bf16f811`, matching main. `/api/brand` returned the supplied EasyUp name, address, hotline and website plus a PNG logo.
- **CUST1/MOTION-001:** independent public Playwright checked 1440×900 and 390×844 after waiting for responsive CSS to settle. Login heading was 30 px/21 px, logo loaded, page width equalled viewport, and there were 0 page errors. Under reduced motion, test-element animation/transition durations were `1e-05s` and scrolling was `auto`; with default preference both durations stayed `1s`. New screenshots: `docs/qa/customer-feedback-login-permissions-20261222/screenshots/09-live-production-login-desktop.png` and `10-live-production-login-mobile-reduced-motion.png`. Reduced-motion CSS is deployed; full-app animation and CRUD loading feedback remain open.
- **All-route smoke:** a fresh temporary production-bootstrap SQLite run exited 0 on 137/137 routes, with 106 empty screens offering a working first entry point and 0 page errors. The browser check also asserts that no modal backdrop remains after navigation/Escape. The temporary DB and sidecars were cleaned. This verifies route rendering and entry only, not complete CRUD per route.
- **CUST2/RBAC-001:** focused staff permission unit tests passed 9/9 in this continuation; local browser create/edit/reload evidence remains in the report. Production multi-permission UI was opened with synthetic unsaved selections and canceled; no production account was changed. Authenticated live save/reload, revocation and role enforcement remain open.
- **B1/B2:** brand settings are present live and local A4 invoice creation/print tests pass. Live print/PDF using an owned QA invoice has not been performed in this continuation; no production invoice or payment was changed.
- **B3:** local teacher and parent workflows remain evidenced in their QA reports. Supplied teacher/parent demo sign-ins previously returned a generic error, so exact reference role flows remain `UNKNOWN`; live EasyUp teacher/parent login, scoping and downstream role actions remain open.
- **Next work:** continue the remaining invoice print path, live permission save/reload and role checks, then menu-by-menu UI, CRUD, mobile and motion acceptance. Preserve the release-only VPS agent as the sole deployment writer; send each tested runtime commit via ORCA mail, record its receipt and independently recheck public hashes/flows.
- **CUST1 candidate after this checkpoint:** the public 30 px desktop title was reduced locally to about 26 px at 1440 while the 390 px mobile title remains 21 px. `customer-feedback-login-permissions.mjs` passed again, including staff multi-group create/reload, motion settings, and mobile overflow checks on disposable SQLite. It is not yet published; capture live post-release screenshots and verify public CSS hash before marking CUST1 deployed.
- **Tooling:** the user selected automatic gstack updates. `auto_upgrade` is enabled, but the attempted GitHub fetch failed with `fatal: pack has 12769 unresolved deltas`; gstack code was not changed. The Notion MCP/`notion-get-enabled-skills` tool was unavailable, so no Notion update is claimed.

## Continuation checkpoint — live login and invoice verification — 2026-12-22

- **Main/source:** freshly fetched `origin/main` and this checkout both resolve to `f13d3dcea7eb22a27aca060a66ff78185170b339`. The older dirty checkout remains untouched.
- **Release receipt:** the only VPS release agent reports f13 deployed with a pre-release online SQLite integrity-checked backup, active service, internal/public health success, exact public CSS hash, and no DB mutation. Receipt: `/Users/nam/Documents/ChatGPT/AI Agentic OS 2/edu-customer-followup-20261222/release-receipt.md`.
- **Independent production UI check:** cache-busted `/api/health` returned `ok: true`; public `/app.css` SHA-256 `ed5299e53b258f57b76f6a90141e9f98b6de7b46b314dada710987fa5aa825be` matches this checkout. Fresh Playwright pages at 1440×900 and 390×844 measured the EasyUp login heading at 25.92px and 21px, loaded the logo, had no horizontal overflow and emitted 0 page errors. Screenshots: `docs/qa/customer-feedback-login-permissions-20261222/screenshots/11-live-production-login-desktop.png` and `12-live-production-login-mobile.png`.
- **Finance/browser check:** `tests/browser/finance-bill-workflow.mjs` passed against a separate temporary local SQLite database. It used the real PNG from the public brand GET only as a local fixture; verified brand save/reload, invoice class/amount/discount, split cash/bank payment, due amount, create/print/edit/detail/reload and the branded A4 output. Visually reviewed screenshots are in `docs/qa/finance-bill-workflow-20261222/screenshots/`. Test DB, sidecars and temporary logo copy were removed. Live invoice/PDF creation remains untested.
- **Current acceptance:** CUST-001 title sizing is now verified and the ledger updated. FIN-001 remains open for live print/PDF, exact demo parity, role boundaries and broader debt/revenue flows. TCH-001, PRT-001, RBAC-001, all-menu CRUD/responsive/motion acceptance and the overall demo parity goal remain open. No production business records were changed.
- **Next:** continue teacher/parent and permission workflows plus remaining P0 menu paths; use disposable data; preserve the release agent as the sole VPS writer. Before each runtime release, test and push the exact commit, send it to the release agent, await its receipt, then independently check production.

## Continuation checkpoint — app-management and role workflows — 2026-12-22

- **Local app access:** `tests/browser/app-management-invoice-workflow.mjs` passed on disposable SQLite. It verified registration → activation → linked fee invoice → partial/full payment sync → lock/unlock, unlinked delete, staff role actions and 0 horizontal overflow at 390px. Evidence: `docs/qa/easyup-role-app-recheck-20261222/app-management/`.
- **Local parent:** `tests/browser/parent-portal.mjs` passed parent CRUD/password update, linked-child-only portal access, four sections, reload/logout and mobile. Evidence: `docs/qa/easyup-role-app-recheck-20261222/parent/`.
- **Local teacher:** `tests/browser/attendance-session-teacher-workflow.mjs` passed assigned-session attendance, homework/departure persistence, scoped API denial on an unassigned date, and mobile save/reload. Evidence: `docs/qa/easyup-role-app-recheck-20261222/teacher/`.
- **Reference boundary:** all three checks used isolated local records and do not prove exact demo UI/permission parity. Previously supplied demo teacher/parent logins returned generic authentication errors. Messaging, absence and support remain unknown in the demo. Current teacher, parent, app-management and whole-app acceptance remain open until the reference behavior and live role access can be verified.
- **Delegation:** user-requested Claude adapter is marked disabled in the provider registry; no substitute provider was selected. Work continued directly in this checkout. The VPS deploy agent remains the sole deploy writer.
- **Public registration safety:** fresh local regression passed on a temporary database; public `/public-registration.js` returned HTTP 200 and matched `static/public-registration.js` at SHA-256 `67d85a81143b9530b7109c492c1b4953c1d26fe2f8e9b8c39ba831c1cb1d5d9d`. No production/demo writes occurred. Other rich-text surfaces and broad security review remain open.

## Follow-up — app-management loading copy — 2026-12-22

- Visual review of `07-create-invoice-saving.png` caught a real defect: the shared action confirmation showed the deletion loading label while creating an app-fee invoice.
- Fixed the shared helper to take a pending label per operation. App-fee invoice create, lock, unlock and delete now show distinct correct labels. The browser regression deliberately delays local requests and asserts the button spinner, disabled state and exact label; full app-management flow passed again on disposable SQLite with 0px mobile overflow.
- Evidence: `docs/qa/easyup-action-feedback-fix-20261222/report.md` and its four pending-state screenshots. This is a runtime candidate in the current checkout; it is not yet on `main` or production. Whole-app CRUD loading labels remain open.

## Release checkpoint — app-management loading copy — 2026-12-23

- **Source:** clean checkout and `origin/main` were both `6c260a382b63752273d67f19a163bcff51150137` before release. The previous dirty checkout remains untouched.
- **Release agent:** ORCA mail `msg_92986186f473`; completion status `msg_eaef6ff6d0c2`. The agent reports exact SHA deployed, online SQLite backup integrity pass at `/var/lib/center-edu-backups/pre-6c260a382b63752273d67f19a163bcff51150137-20261223.sqlite3` (`0600`), active service, internal/public health pass, and no DB restore or business-record writes.
- **Independent live check:** `https://easyupenglish.edu.vn/api/health` HTTP 200, `ok: true`; cache-busted `/app.js` HTTP 200 with SHA-256 `fdb871f166d7b97c3ce2189f4b178b3a515b482d8494296065b86a35b9bdae61`, matching this checkout. This proves the candidate asset is served, not the rest of whole-app acceptance.
- **Next:** continue B1–B6/CUST1–CUST4 and the existing route/role ledger. Live invoice print, live staff permission save/revoke, EasyUp teacher/parent role actions, exact teacher/parent demo parity, remaining screens/CRUD/responsive/motion checks remain open. The release agent remains the only VPS writer; each runtime batch needs focused evidence, an agent receipt, and an independent live check.

## Follow-up — Finance invoice print-only — 2026-12-23

- **Demo comparison:** read-only `/finance/bill/index` DOM showed a direct print link on each invoice row. EasyUp admin had only confirm/edit actions, while the form's `Lưu & In` submits a write before printing.
- **Read-only print comparison:** demo print showed invoice/customer/contact/parent details, itemized course/class, due schedule, taxes, amount-in-words, payment methods and signatures. Current local bill storage has no supported contact/parent, tax, amount-in-words or signature fields; do not claim full template parity or invent these values.
- **Local fix:** Admin/Staff rows now expose accessible `In hóa đơn`, using the existing GET invoice detail and print handler. The A4 view includes the EasyUp brand, invoice and contract codes, customer, class/course lines, payment due dates/notes, payment methods and totals. No API contract or read/write permission changed; Sale's existing View/Print actions remain.
- **Proof:** fresh isolated SQLite browser flow and `python3 -m unittest tests.test_finance_bill_workflow -v` passed **8/8**. Print-only produces no POST and leaves confirmation status, total, paid amount, note and lines unchanged. Chromium generated a one-page local A4 PDF; its rendered page was checked with all output visible. After release, the agent reported an integrity-checked online DB backup, active service and health pass. Independent GET health and app.js/app.css hashes match commit `2a6e7b6`; live print-only on owned QA invoice `HD-MXGD6CF3` returned its detail with no write observed, and Orca PDF produced a one-page live A4 file. Local and live screenshots/PDFs are in `docs/qa/finance-bill-print-only-20261223/`. Temporary local server, DB and generated test password were cleaned.
- **Status:** commit `2a6e7b6769129b23d5b702c06e37d1ca3e53a5a0` is on `main` and live. Keep `FIN-001` and whole-app acceptance open for the unmodeled demo print fields and broader Finance/role workflows.

## Follow-up — live staff multi-role enforcement — 2026-12-23

- Created one synthetic staff account on `QA EasyUp LIVE01 Branch` with CRM and Training groups. The production create UI stated that multiple groups may be selected; the saved list showed both. No real staff account or customer record was changed.
- An isolated browser profile logged in successfully. CRM opened with the synthetic QA prospect, Training opened with the QA course filter, and a read-only `GET /api/finance/bills` returned `403` without reading its body.
- Admin removed Training from only this QA user. After reload, `/training/class` showed the access-denied page and CRM remained available. Admin then removed CRM, cleared the temporary department text, and locked the account. The staff list showed no groups and `Ngừng hoạt động`; reloading the QA session returned it to login.
- Evidence and screenshots: `docs/qa/permission-role-production-20261223/report.md` and `01-before-create.png` through `04-disabled-account.png`. The temporary generated password file was removed. One synthetic account remains locked with no groups; no hard delete or direct database write was used.
- The unfiltered Training list also showed `EASYUP-KINDY 1A` while QA branch was selected. The page help says the selector applies to writes and exports, and normal STAFF class-list GETs omit `branch_id`; this matches current app behavior and is not evidence of a branch-scope defect. Demo cross-branch read semantics remain unknown.
- **Status:** live multi-group create/edit/reload and basic enforcement are now verified. `RBAC-001` remains `IN_PROGRESS` for live demo permission-edit parity, invalid-group/staff-manager/optimistic-conflict checks, and the branch-mapping question. No runtime code changed in this batch, so no VPS deploy was needed. Continue the whole-app route/role and UI parity audit.

## Follow-up — class create hours default — 2026-12-23

- **Finding:** the demo first-step reference fills total hours from the selected course. Local `syncCourseCount` populated sessions, fee method and evaluation but did not map `course.hours` to the class form, leaving “Số giờ” blank.
- **Fix:** the existing course-sync path now initializes and updates hours until the user edits that field; subsequent course changes preserve the user's value. No new API or DB field was added.
- **Proof:** the existing Playwright class workflow passed on a disposable SQLite DB before the regression was added. The new regression reproduced the blank `''` twice for a course configured with `6` hours, then passed after the fix for initial fill, course switch, preserving manual `8`, and the persisted class response. The surrounding two-day schedule, retry, roster, syllabus, reschedule/cancel/replace and mobile assertions passed with a clean browser console.
- **Screenshots/report:** `docs/qa/class-hours-default-20261223/report.md` and its `screenshots/` folder; demo reference remains `docs/qa/class-create-demo-parity-20261208/screenshots/demo-reference/class-create-step1-20261208.png`.
- **Release:** runtime change is still local on the audit branch, not on `main` or production. Production class save was not performed. After commit/push, send only the tested SHA to the existing release agent and independently recheck the served training asset and live form before marking this release verified.
- **Remaining goal:** whole-app acceptance is still active. Keep CRM/admissions, class management, training, finance/debt/reports, all roles and permissions, EasyUp brand/print, teacher/parent portals, responsive screens, loading/notification feedback and demo parity open until separately tested.

## Follow-up — session reset and release checkpoint — 2026-12-23

- **Correction to the class-hours release note above:** production is serving commit `811f673c8b12e70e3a63467bc2d4cc6d5502042e`. Independent GET checks returned HTTP 200/`ok: true`; SHA-256 for `/app.js` (`ea1a0fe71c18829c9197c14833d4398a4465a6e8111251eade1e9879d6e867a9`), `/app.css` (`7df8a9f8201a371cf2da747235b22b23423d7847c2a08b99ba929c2c9e8e1f34`) and `/modules/training_routes.js` (`82cf2b956fe39e27a62713b77531a65465d6fd4827ce8a1964592e31924e42d1`) matched this checkout. No production class was created during this check. `TRN-006` stays `IN_PROGRESS` until the save/roster journey is exercised against production.
- **New live customer-flow defect and release:** the account dropdown remained open after logout and covered staff row actions for the next login. `resetSessionState()` now closes any open `.avatar-menu`; the exact regression first failed (`true`, expected `false`) and passed after the fix locally and in a production browser session. Commit `32c8f1a6c122a5482445026626f642140a511676` is on `main` and live. Public `/api/health` returned `ok: true`, and `/app.js` SHA-256 `9647f5267a4fe308c53099b8d97c54cf1362a89c744509e405498102017a1849` matches the candidate.
- **Evidence:** `docs/qa/easyup-account-menu-reset-20261223/report.md`; local before/after screenshots `06-account-menu-open-before-logout.png` / `07-account-menu-closed-after-login.png`; clipped production screenshots `production-menu-open-before-logout.png` / `production-menu-closed-after-login.png`. Customer brand and staff-role evidence is in `docs/qa/easyup-customer-followup-20261223/report.md`.
- **Live QA record boundary:** one synthetic staff test account remains as a locked QA row with no permission groups; the supported UI/API offers no hard-delete action. The test account is disabled and cannot log in. No real account, student, invoice or payment was changed.
- **Release route:** after the local browser and unit proofs pass, publish the tested commit to `main`, then send that exact SHA to the existing VPS release agent. Independently recheck public health and served asset hashes before marking deployment. Do not write to the production database as part of the logout fix.
- **Remaining goal:** continue all open app areas in the matrix, including admissions/CRM, class create/edit/roster, training, finance and reports, permissions, teacher/parent role parity, print details, responsive states, CRUD loading/errors/popups and motion. Whole-app acceptance remains active.

## Continuation — class create course parity — 2026-12-23

- **Demo:** read-only form check at `/training/class/create` confirmed a new class starts with `Chọn khóa học` and blank session/hour totals. Selecting a course fills its defaults while leaving both totals editable. Existing demo reference screenshot shows a selected course with 10 sessions and 20 hours.
- **Fix:** local EasyUp no longer preselects the first course or locks the session count. It fills both totals after explicit selection, refreshes untouched values on course change, and preserves user-edited session/hour totals.
- **Proof:** browser class-flow check passed on disposable SQLite; 23 focused class schedule/management tests passed. Screenshots were inspected for the local empty form, selected course, two-weekly-slot form and saved roster entry point. The demo screenshot is a read-only fresh form. No demo/production business write occurred.
- **Current status:** changes remain uncommitted on the audit branch. The immediately prior `origin/main` is `ed0cbf4`; this session did not touch the old checkout. Production class create/save is still open because no supported delete action was found on the demo, so no live test class was created. Send the exact tested commit to the sole release agent only after this batch is committed and pushed; independently verify the live asset and read-only form after release.
- **Remaining goal:** full application parity and acceptance stays active. Continue the other open matrix rows after this release; do not report the entire app as complete based on this class-form correction.

## Release correction — class create course parity — 2026-12-23

- **Release:** the exact tested commit `2fdcc802e8e5200f62c288003a985104d12d9dc1` is on `origin/main` and production. The VPS agent reports backup integrity pass (`0600`, 946176 bytes, `/var/lib/center-edu-backups/pre-2fdcc802e8e5200f62c288003a985104d12d9dc1-20261223.sqlite3`), active service, internal/public health pass and no business-record writes or DB restore.
- **Independent live verification:** public `/api/health` returned `ok: true`; `/modules/training_routes.js` SHA-256 `c3d9493b7c0694b494668b089d2f8551059337d4f2f8a9feaa00b21251c147d6` matches this checkout. Authenticated read-only production form showed the `Chọn khóa học` placeholder and blank session/hour totals, with zero class POSTs and zero page errors. Screenshot: `docs/qa/class-create-demo-parity-20261223/screenshots/production-class-create-form.png`.
- **Brand requirement:** current public `/api/brand` returns `Hệ thống anh ngữ Quốc tế EasyUp English`, `175 Ngọc chi, Vĩnh Thanh, Hà Nội`, `0867678896`, `https://www.easyupenglish.edu.vn`, and a configured logo. Existing local/live invoice-print evidence is in `docs/qa/finance-bill-print-only-20261223/`; no new invoice was created for this check.
- **Reference-video boundary:** the supplied Drive file is titled as the CenterOnline recording, but Drive shows 3.5 GB and a virus-scan download warning. It was not downloaded or inspected; teacher/parent demo role workflows remain unknown. The prior admin-side account check found those demo accounts active, but their sign-ins failed generically; no password was reset.
- **Still open:** no live class save/enrollment was performed because no supported demo delete action was found. Keep `TRN-006` and overall acceptance open, and continue remaining menu, CRUD, role, responsive, loading/error and motion checks.

## Full Python suite — 2026-12-23

- `python3 test_all.py` passed **454/454**: 110 root tests, 316 under `tests/`, and 28 under `modules/tests/`.
- The suite ran with `CENTER_EDU_DB` pointed at a temporary directory and a disposable bootstrap password. The directory and database were removed on exit. No workspace, demo or production DB was opened by this run.
- This is broad Python regression evidence. It does not close route-by-route browser CRUD, teacher/parent demo parity, full production write flows, responsive acceptance or animation acceptance.

## Current continuation checkpoint — after ORCA resume — 2026-12-23

- The thread goal remains active. Current checkout `d2badbd47b368be785426b78fb96c7ca8df143f6`, `origin/main` and remote `main` match. ORCA returned `No messages` for the supplied run/terminal.
- The customer login-title and multi-permission fixes are already present in live assets: public health is 200, and live `/app.css` SHA-256 matches the current checkout. Current public DOM confirms the full EasyUp name, loaded logo, 25.92 px desktop heading and no horizontal overflow at 1440 px. Existing seven live viewport screenshots remain in `docs/qa/customer-feedback-login-permissions-20261223/live/`.
- Re-ran `tests.test_staff_permission_groups` (**9/9**) and the customer login/permission browser workflow (**PASS**) with disposable local data. Re-ran the class create/roster/schedule browser workflow (**PASS**) and focused class Python tests (**23/23**). Fresh local screenshots and exact limitations are in `docs/qa/goal-recheck-20261223/report.md`.
- No live class create or enrollment was attempted: the app has no supported class-delete path, so a production QA class would remain as a permanent record. Existing live student/class data was left untouched.
- Teacher/parent demo login still has no authenticated evidence; the previously supplied credentials returned generic failures, and no retry was made. Role parity, print-field gaps, all remaining menu/CRUD flows, responsive/error/loading states and motion remain open in `MATRIX.csv`.
- The public DOM measurement succeeded, but Orca screenshot capture timed out twice. No new live PNG is claimed; the previously committed live screenshots remain available. No runtime change or deployment was required in this evidence-only continuation.

## Follow-up — shared request feedback and mobile overlap — 2026-12-23

- Inspected the shared `window.fetch` wrapper and five authenticated-shell fetch call sites: their app API requests use same-origin `/api/...` paths and receive the request feedback banner. The public registration form uses a separate shell and custom submit handler.
- A new isolated Playwright test found a real UI defect: failed mutations kept a rotating spinner, and at a fresh 390×844 viewport the panel began at y=72 px while the header ended at y=98.5 px, covering header controls.
- Fixed terminal feedback states to show a static check/warning mark and stop spinning. Mobile feedback now starts at y=112 px (also accounting for the 8 px entry motion) and has `pointer-events:none`.
- `tests/browser/shared-request-feedback.mjs` passed against a temporary SQLite database with a mocked endpoint: POST/DELETE/GET/error, desktop/mobile placement, reduced motion `0s`, default spinner `0.7s`, no page errors. Evidence and four inspected screenshots: `docs/qa/shared-request-feedback-20261223/report.md`.
- **Release status:** this line was superseded by the release receipt recorded below; do not treat the old local-only state as current.
- **Remaining goal:** this verifies the shared transport-level banner, not every route-specific submit lock, popup, CRUD path, teacher/parent demo flow or full motion/responsive design. Keep MOTION-001 and whole-app acceptance in progress; continue the remaining matrix rows.

## Follow-up — public registration submit and mobile labels — 2026-12-23

- The public registration HTML is a separate shell, so the authenticated-app request banner did not cover its POST. Added a disabled busy state with a short spinner and `aria-busy`; the error message remains available and the button returns to “Gửi” for retry. The spinner stops under `prefers-reduced-motion`.
- Wrapped all five required labels, including address, so the required marker stays on the same line at mobile width.
- `tests/browser/registration-form-workflow.mjs` passed with local disposable SQLite data: create admin form/course/branch, public form rendering, forced 503, restored retry state, successful retry, reload count, and resulting CRM lead. It checks one write on successful retry, five required-marker positions, 390 px overflow, both motion settings and zero browser errors. Four inspected local screenshots: `docs/qa/public-registration-feedback-20261223/report.md`.
- No reference-demo submission or record write was made. This local workflow does not establish demo parity.
- **Remaining goal:** all other menu/action, role, print, responsive and motion checks remain open.

## Release receipt — shared request feedback — 2026-12-23

- ORCA confirmed exact release of `f18443d1d0fcae374fd464b4f78e211288767bca` from previous production `2fdcc802e8e5200f62c288003a985104d12d9dc1`. The mode-0600 pre-release SQLite backup was reported intact; service active; internal and public health checks passed; no business data write or restore.
- Independent public GET confirmed `/api/health` 200 and `/app.css` SHA-256 `0b25c5501ae494174fcd45c815094c497d781483a734c810e275a94440b13984`, matching the tested release commit.

## Current checkpoint — 2026-12-23

- Commit `cee97e1fbca8ef65ab581900423aa9992bf47c06` is on `origin/main` and was deployed exactly after `f18443d1d0fcae374fd464b4f78e211288767bca`. Release agent reports mode-0600 SQLite backup integrity PASS, active service, internal/public health PASS, no database restore and no business-record writes. Independent public GET returned `/api/health` 200; SHA-256 matched local `static/public-registration.js` (`d3341a37c1b26a47114b8d5e81d0040e245ab8485070e17ecac1c6b5cae708b5`), CSS (`edb9ccabfbef767f0f6d9c8e2de7008036f8ca7e3e516736e8cc2e36d8811ec7`) and HTML (`0fdb0a88462e8f03a45a0e73947e27a549d5c3fb2d88cbc4acaa92a40bff122d`). Receipt path: `/Users/nam/Documents/ChatGPT/AI Agentic OS 2/edu-customer-followup-20261222/release-receipt.md`.
- Public registration now has a tested accessible submit state, error retry and mobile label layout. This batch is **deployed**; its isolated local workflow and screenshots are in `docs/qa/public-registration-feedback-20261223/report.md`.
- One read-only login attempt was made for each supplied teacher/parent demo account using isolated browser profiles; both produced the generic credential error and neither portal opened. No demo records were touched. Current evidence and screenshots are in `docs/qa/demo-role-login-recheck-20261223/report.md`; role parity remains UNKNOWN.
- All earlier scope stays active: CRM and admissions, student/class transitions, training, contracts/invoices/debt/reports, all menu CRUD and role boundaries, printed details, responsive behavior and motion. Customer center branding and the EasyUp logo on printed invoices are implemented and were previously tested locally and production-read-only; full demo print parity is still open for extra contact/VAT/amount-in-words/signature fields.
- A fresh read-only demo class-list snapshot confirms ten matching columns and status-plus-session-progress text in the last status cell. The local class list previously omitted the status label; it is now added, and the “all states” route displays “Tất cả” instead of an active-only chip. Focused evidence is in `docs/qa/class-list-pagination-20261222/report.md`; test release is pending.

## Reference login entry-point observation — 2026-12-23

- Read-only Orca browser snapshot of `https://demo.center.edu.vn/login` returned HTTP 200 and showed account/password inputs, remember-account checkbox and login button; no center-code input is visible. Screenshot and exact profile/limits: `docs/qa/demo-role-entry-20261223/report.md`.
- A direct Python HTTP GET to the same URL returned 403, while the browser page loaded. No teacher/parent credentials were retried and no demo records were accessed or modified. The submitted teacher/parent auth failures remain unexplained; role workflow parity stays UNKNOWN.
- The full Python regression rerun during the loader fix passed **454/454** on a temporary database, in addition to the new Playwright request-feedback check. The full-app objective remains active.

## Follow-up — class student wizard step — 2026-12-23

- **Demo comparison:** the saved reference [`class-students-step-20261209.png`](../qa/class-create-demo-parity-20261208/screenshots/demo-reference/class-students-step-20261209.png) shows step 3 “Học viên” active with a roster and completion actions. Local schedule save had skipped the stepper and opened the ordinary roster route; the new browser regression failed while waiting for `?wizard=class-create` and logged the actual URL without it.
- **Fix:** after saving both weekly slots, local flow opens the roster as step 3. It shows completed class/schedule steps, student search, enroll action, Back to class detail, and Finish to the ordinary roster. Enroll shows a disabled busy label and spinner; reduced motion disables the animation. No schema, API or permission scope changed.
- **Proof:** `tests/browser/customer-feedback-class-flow.mjs` PASS on a fresh disposable SQLite DB, including create, 2-day schedule, recovery from schedule failure, step 3, search, enrollment, back/finish, later schedule edit, syllabus and reschedule/cancel/replace; browser console clean. `tests.test_training_supervision` + `tests.test_enrollment`: **21/21 PASS**. Full `python3 test_all.py`: **454/454 PASS** (110 root, 316 `tests/`, 28 `modules/tests/`). JS syntax and diff checks PASS.
- **Screenshots/report:** `docs/qa/class-student-wizard-20261223/report.md` with reviewed desktop/mobile step 3, roster after enroll, class list and mobile schedule edit.
- **Limits/release:** local step 3 uses the richer roster tabs/fields; demo has a parent column, but the current roster API does not expose parent names and is also available to teacher/student roles. Parent data remains untouched pending a demonstrated safe role projection. Exact commit `2e13db3b7401eb0f94e0bf857dcad2ef1b0c3714` is on `origin/main` and production; live synthetic-QA create, schedule, enrollment, reload, finish and class-list checks are recorded below. Whole-app parity remains open.
- **Active goal:** retain whole-app scope and keep TRN-006 plus all remaining route, role, print, responsive, motion and teacher/parent parity open in `MATRIX.csv`.

## Production confirmation — class create and enrollment — 2026-12-23

- Rechecked the deployed `2e13db3` wizard on production with synthetic QA data only. Created class `QA-LIVE-WIZARD-20261223-01`, saved two weekly slots (Monday/Thursday 18:00–19:30), enrolled the QA learner `QA-EASYUP-20261209-LIVE01-LEAD`, hard-reloaded step 3, and confirmed class, enrollment, dates and schedule persisted.
- “Hoàn tất” opened the ordinary roster. The class list then showed the QA class with one learner, 04–28/01/2027 and both weekly slots. ORCA browser returned HTTP 200 for wizard, ordinary roster and class-list routes. Production screenshots and exact record identifiers are in `docs/qa/class-student-wizard-20261223/report.md` and its `screenshots/production/` folder.
- This is a deliberately retained synthetic QA fixture; no real customer data or direct database writes were used. It was not deleted because there is no supported delete action in the verified flow.
- TRN-006 remains `IN_PROGRESS`: core save/enroll/reload works live, while exact demo roster columns and the rest of route, role, responsive, finance, teacher/parent and whole-app parity remain open.

## Motion audit follow-up — route spinner coverage — 2026-12-23

- A read-only scout suggested homework and evaluation spinners missed reduced-motion. Independent source inspection found the later global rule in `static/app.css:1118-1129` already applies to all elements and pseudo-elements, making animation duration 0.01ms and iteration count 1. The report's suspected runtime defect is a false positive; no CSS change was needed.
- Expanded `tests/browser/customer-feedback-login-permissions.mjs` to assert reduced and default motion for parent, homework, evaluation, shared button and class-wizard loading indicators. `node --check` and the full disposable-browser login/permission workflow passed with the motion checks at 390×844. The disposable SQLite DB was removed by the test.
- This is test coverage only and does not require deployment. Whole-app route-specific loading, popup, responsive and motion acceptance remains open in `MATRIX.csv`.

## Follow-up — class detail branch label — 2026-12-23

- The isolated class-create browser flow reproduced a production-visible display bug: a class saved in `Chi nhánh QA` had no `branch_name` in `GET /api/classes/{id}`, so class detail fell back to `—`. Class branch ownership is stored in `bm_entity_scopes`, not the `classes` row.
- `class_detail` now projects the branch id/name through a tenant-qualified join. Existing `require_entity_scope` still controls access. The class flow screenshot and report are in `docs/qa/class-detail-branch-display-20261223/`.
- Local proof: browser class flow PASS; `tests.test_r19c_class_management` + `tests.test_class_weekly_slots` 15/15 PASS; login/multi-permission browser flow PASS; `git diff --check` PASS. The branch manager gets its assigned class detail and a 404 for an out-of-scope class.
- Commit `d47c28bd609c4b7b451c45608e00c425c5428917` is on `origin/main` and the single VPS release agent confirmed that exact active SHA. The agent verified a mode-0600 online SQLite backup with integrity PASS and active service/internal/public health.
- Independent live verification on `https://easyupenglish.edu.vn/training/class/detail/3` reloaded the existing synthetic class `QA-LIVE-WIZARD-20261223-01`; the branch changed from `—` to `QA EasyUp LIVE01 Branch`. Public `/api/health` returned `ok: true`. Before/after screenshots are in `docs/qa/class-detail-branch-display-20261223/screenshots/`.
- `TRN-008` is LIVE_PASS for branch projection and assigned/unassigned branch access. The whole-app parity goal remains active; this does not close other training, teacher/parent, CRM, finance or visual rows.

## Teacher navigation follow-up — 2026-12-23

- **Finding:** local teacher route policy exposed CRM/Sale navigation while both corresponding screen APIs returned 403. This gave teachers visible links to screens the role could not open.
- **Fix:** `modules/permissions.py` now limits teacher read routes to home, training, training reports, teacher reports and profile. API-side checks were not weakened. A direct CRM URL renders the existing access-denied card.
- **Proof:** focused permission suite **10/10 PASS**; `python3 test_all.py` **455/455 PASS** (110 root, 317 `tests/`, 28 `modules/tests/`); isolated teacher Playwright workflow **PASS**, including assigned-session attendance, homework, departure, reload and 390px mobile. Both forbidden APIs return 403 as expected. Screenshots: `docs/qa/easyup-teacher-live-20261223/`.
- **Data boundary:** Playwright used a temporary bootstrap SQLite database and deletes it in `finally`. No demo, workspace or production database write was performed. Ten unrelated screenshots regenerated by the full test runner were restored.
- **Release/live:** commit `5b5bbb3178dbeac655212bc07a573c2422fdeb45` was pushed to `origin/main`. ORCA receipt `msg_c9954f0195a7` reports this exact SHA deployed after `d47c28b`; mode-0600 SQLite backup integrity PASS, service active, internal/public health PASS, no DB restore or business-data write. An independent public `GET /api/health` returned HTTP 200. Health has no release-ID field, so exact active SHA remains agent-reported. No authenticated teacher account was changed for live checking.
- **Limits:** the supplied teacher demo login has previously failed generically, so exact demo teacher navigation/features remain UNKNOWN. Whole-app acceptance remains active.

## Full route, responsive and role recheck — 2026-12-23

- Re-ran CRM post-save on a fresh disposable SQLite DB: PASS for the 10 recorded checks, including Admin follow-up/contract/invoice conversion, Sale CRM actions and financial denial, reload persistence, delete boundary, and responsive action-menu bounds. Six fresh screenshots are preserved in `docs/qa/easyup-route-responsive-20261223/screenshots/`.
- Re-ran local teacher and parent browser workflows on their own temporary SQLite DBs: both PASS. Teacher assigned-session attendance/homework/departure, denial outside assignment and mobile; parent linked-child portal/account CRUD/password/filters, four sections, reload/logout and mobile. All relevant fresh screenshots are preserved beside the report.
- Navigated all 137 local admin routes at six widths (360, 390, 430, 768, 1280, 1440): 822 checks, no document/body overflow above 2 px, route failures, JS errors or stale modal. Captured 82 settled route screenshots at 390 and 1440 px. A separate 137-route request pass found no API HTTP 400+, request failures, page errors or feedback loader remaining visible after 5 seconds.
- Independent public GETs: EasyUp health HTTP 200; cache-busted `app.js` and `app.css` match this checkout byte-for-byte. No demo/production database writes and no runtime changes; no VPS deploy needed for this docs-only evidence.
- **Reference limits:** teacher and parent demo credentials were not retried after earlier generic failures. Public login has username/password fields and no visible center-code field. The shared 71-minute, 3.76-GB video was only sparsely sampled at 0/10/20/30 minutes; it showed public product, CRM and finance screens, not authenticated teacher/parent flows. Official Google Play pages list broader teacher and parent capabilities, but do not prove demo web behavior. Leave/replacement, messaging, test grading and lesson-content editing remain UNKNOWN/unverified locally against the demo; see the QA report for the exact evidence boundary.
- Full evidence: `docs/qa/easyup-route-responsive-20261223/report.md` and `summary.json`. Continue the same whole-app goal. Teacher/parent reference parity, remaining CRUD/roles, finance print fields, report formulas, settings, and whole-app motion/accessibility remain open.

## Finance transfer workflow recheck — 2026-12-23

- `tests/browser/finance-transfer-parity.mjs` passed against an isolated temporary SQLite DB with 12 synthetic contract transfers and a mocked item-transfer row. It checked latest-navigation ownership while requests were delayed, search, five-row default, 5/5/2 pagination, CSV export, one accessible print action per row, four print layouts, observed item-transfer headers and row projection, 11-column class-move history, 390 px containment, and zero browser errors.
- The first page-2 screenshot captured a sticky header midway down the full-page image because the browser had scrolled to pagination. The test helper now returns to scroll position zero before each capture; a second full run passed and the corrected 14 screenshots were visually reviewed. Selected evidence is in `docs/qa/finance-transfer-workflow-20261223/report.md`. The responsive table scrolls within the page region without document overflow.
- The test fixture database is removed by its cleanup path. No reference-demo or production records were written. This is a local UI check and does not close finance role/demo parity, debt/revenue semantics or the missing invoice print fields recorded under `FIN-001`.
- No runtime source changed; no VPS deployment was needed.

## Report workflows recheck — 2026-12-23

- Four local report browser tests passed. The learning-registration report recovered from a simulated fetch failure with localized retry guidance, kept branch/class filtering consistent, translated the entered date range to ISO request values, and preserved the values after a delayed screen update. CRM care-center/group/sale tabs and grouped headers matched the recorded reference structure. Finance debt showed 36 UI columns and matching CSV header tail. Learning-registration/student-pause stable columns (12/10) and teacher-hours date columns matched their filters.
- New evidence and four failure/recovery/filter screenshots: `docs/qa/report-workflows-20261223/report.md`. The 390/1440 debt screenshots link to the fresh all-route captures.
- The browser runs used local temporary SQLite databases, cleaned after each run. These results do not establish report formulas or exact live demo parity. `REP-001` stays IN_PROGRESS; no runtime source changed.

## CRM bulk-transfer mobile action fix — 2026-12-23

- The bulk-transfer dialog previously put its action row in the same long scroll area as the selectable prospects and assignment fields. At 390 × 844 the `Hủy` / `Lưu thay đổi` row could sit below the visible form. The dialog now scrolls fields separately and keeps the action/error footer visible.
- Playwright passes on both Admin CRM and Sale route entry points; verifies the footer bounds and Save button remain within the mobile viewport after scrolling. Admin moves two synthetic leads to another branch/Sale; reload preserves both assignments and each care history. A CRM permission-group account can reassign within scope; Sale-only cannot see the bulk action, cannot edit branch/owner, and direct writes return 403. Loading, CSV scope, mobile width and zero page errors also pass. Python API tests 4/4 PASS; JS syntax checks PASS.
- Nine screenshots and test details are in `docs/qa/crm-bulk-transfer-ux-20261223/report.md`. A fresh disposable SQLite DB and random passwords were removed after the run; no demo or production writes.
- Full Python suite after both runtime fixes: **455/455 PASS** (110 root, 317 under `tests/`, 28 under `modules/tests/`). CRM browser/API and class-list browser regressions pass on isolated fixtures.
- Runtime deployment is pending the tested commit and independent production check. Demo transfer parity and `CRM-001` remain open.

## Class status filter refresh — 2026-12-23

- Selecting a class-study status rebuilt the entire class list and detached the active checkbox. This prevented reliable consecutive selections in the multi-select filter.
- The class list now updates only its table during filter refresh, leaving the current filter controls and open menu mounted through loading, success, and error states.
- `tests/browser/class-list-pagination.mjs` passes the prior class-list checks and a regression sequence that adds `Chưa học`, removes `Đang học`, keeps the menu open, and shows only the synthetic planned class. The disposable database is removed in `finally`; no demo or production records were changed. `node --check` passes for the renderer and test. Full Python suite after the change: **455/455 PASS**.
- Screenshot and full evidence are in `docs/qa/class-list-pagination-20261223/report.md`. Exact demo status-filter semantics remain open under `TRN-001`.
- The CRM mobile footer fix and this class-filter fix are awaiting the final full test run and release to the VPS agent.

## Correction — class filter and CRM transfer release — 2026-12-23

- The pending status above is superseded. The tested commit `30eb9a7d08142f4db1f2d997bfe584d68e847be8` is on `origin/main` and the sole VPS agent confirms the exact commit deployed after `5b5bbb3178dbeac655212bc07a573c2422fdeb45`.
- The agent reports a mode-0600 online SQLite backup integrity PASS, active service, successful internal/public health checks, and no production business-record writes or database restore.
- Independent public GETs on this continuation returned `/api/health` HTTP 200 with `ok: true`. Served SHA-256 values match this checkout for `/app.js` (`e2c16738d6ec469137677a0038e079d5193450c395857c1aa2cbe5812e99da6a`), `/app.css` (`38f42f4e9ca133538b1b402f6a0b844d2719a40e0d17df4ff8c586e441ef891c`), `/modules/training_routes.js` (`515e62870b38e58fdcf63dcf847c1930420c27d28ddaac2c0ed99db4b8c7beaf`), and `/modules/crm_potential_actions.js` (`eef5b90bd70216398756d65a38770ef2c2b4e050dab3e4d7758a2909f0c4a472`).
- The class-list filter and CRM mobile action fixes are deployed. Their isolated Playwright evidence and the **455/455** Python suite result are recorded in `docs/qa/class-list-pagination-20261223/` and `docs/qa/crm-bulk-transfer-ux-20261223/`.
- The thread goal remains active. `TRN-001` and `CRM-001` stay `IN_PROGRESS` for exact demo semantics/parity and broader role/route behavior; no overall completion claim is made.
- The latest ORCA check for run `run_08ba98fd0331` / terminal `term_f18a724b-1e89-407a-8288-34058875344e` returned `No messages`. Next work continues the open teacher/parent reference role evidence and remaining app/role matrix items without mutating customer/demo data.

## Local teacher/parent and motion recheck — 2026-12-23

- Re-ran `tests/browser/customer-feedback-login-permissions.mjs`, `tests/browser/attendance-session-teacher-workflow.mjs`, and `tests/browser/parent-portal.mjs`; all three passed. Each used a separate temporary SQLite DB and its cleanup path. No workspace, demo or production DB was used.
- The reduced-motion test verified the parent, homework, evaluation, button and class-wizard indicators stop repeating, transitions/animated scrolling are disabled, and default spinner animation remains present. This is computed-style coverage; it does not claim that each pending state was mounted in the test.
- The teacher flow saved assigned-session attendance/homework/departure and verified the unassigned-date denial; the parent flow preserved linked-child scope across reload and exercised its four sections. Selected 390 px synthetic screenshots are stored in `docs/qa/role-motion-recheck-20261223/`.
- Read-only later samples of the supplied Drive video at 40:26, 60:43, 1:06:40 and 1:10:00 showed management screens (course detail, class schedule/lesson content, daily evaluation and staff permissions). They do not establish teacher/parent portal behavior; no further demo sign-in attempt was made.
- `TCH-001`, `PRT-001`, and `MOTION-001` remain `IN_PROGRESS`. Authenticated demo role parity, route-by-route pending states, and whole-app motion acceptance are still open.

## App-management recheck — 2026-12-23

- `tests/browser/app-management-invoice-workflow.mjs` passed again on a disposable local SQLite DB: registration, activation, app-fee invoice, partial/full payment sync, lock/unlock, unlinked delete, Sale action guard, error retry and action-specific pending labels. The 390 px page had 0 px document overflow.
- Five selected synthetic screenshots were visually reviewed and preserved in `docs/qa/app-management-recheck-20261223/`.
- No demo, workspace or production DB was used. `APP-001` remains `IN_PROGRESS` because exact demo app-management parity is still UNKNOWN; no runtime change or deploy was made.

## CRM post-save action discoverability — 2026-12-23

- The prospect row had a visible `Thao tác ▾` control beneath the customer name and a duplicate `⋯` control in a trailing column. Removed the duplicate so each editable row has one clearly labeled trigger; the existing role-filtered menu is unchanged.
- Local Playwright on a fresh disposable SQLite DB passed the full CRM post-save workflow. It now asserts one visible action trigger for both Admin and Sale, and continues to verify reload persistence, CRM actions, contract/student/guardian conversion, invoice, Sale financial denial and desktop/mobile menu bounds. JS syntax checks passed; no browser/console errors.
- Commit `43378ddfa8792eb7a14f6d2e15d5f57815838556` is on `origin/main` and deployed exactly after `b517ca168c66375a3d8ab23534b2c2bb6698f366`. The release agent confirmed online backup integrity, mode `0600`, active service and internal/public health; independent GET health was `200`, and served `/app.js` SHA matched the candidate.
- After reload of the authenticated production CRM tab, the existing synthetic QA row had one `Thao tác ▾` trigger and its existing 11-item Admin menu opened. No production record was written. Screenshots: `docs/qa/crm-action-discovery-20261223/screenshots/01-admin-post-save-actions.png` and `02-live-after-deploy.png`; full report is in the same folder.
- **Limits:** production check covers one Admin QA row; local tests cover Admin and Sale. Exact demo parity and the cause of an individual user's earlier missing menu remain unproven. The overall goal remains active.

## Invoice print and finance recheck — 2026-12-23

- Re-ran `tests.test_finance_bill_workflow`: **8/8 PASS** using temporary SQLite. The browser flow used the current public EasyUp logo only as a local fixture. The reviewed invoice print-view image is `docs/qa/finance-bill-print-only-20261223/screenshots/06-local-print-recheck-with-easyup-logo.png`; the separate Chromium PDF evidence establishes A4 page geometry.
- The current invoice print shows EasyUp branding, invoice/contract, student, course/class, due schedule, payment methods, total, paid and debt. No production invoice/payment/brand setting was changed.
- The bill stores `customer_type`/`customer_id`; linked student/lead records do have contact and guardian fields, but the bill-detail API does not project them to print. The exact source/policy for parent contact remains open because this would put personal contact details into an external-facing invoice. VAT, amount-in-words and signatures remain unmodeled and do not get guessed.
- `FIN-001` remains `IN_PROGRESS`; no runtime change or deploy was made in this finance recheck.

## Center settings CRUD recheck — 2026-12-23

- Local Playwright `tests/browser/center-settings-crud.mjs` passed on a disposable SQLite DB: classroom create/update/reload/delete and holiday create/update/reload/delete through UI; 390 px document overflow was 0 px on both screens. Static holiday contract and HTTP CRUD persistence tests passed. Screenshots 01–15 and the evidence boundary are in `docs/qa/center-settings-crud-20261223/`.
- Read-only demo inspection at `/center/holiday/index` confirmed `Sửa` and `Xóa` on each visible row. No demo rows were modified. The local holiday config had omitted delete although its versioned handler was already present; the config now enables `edit-delete`.
- The shared W6 form renderer now respects date fields and maps ISO / legacy `dd/mm/yyyy` values to native date inputs on edit. The browser test checks both date controls and the persisted ISO values after editing.
- `SET-001` stays `IN_PROGRESS`: classroom demo parity, other center settings, role coverage and complete workflow parity remain open. The screenshots in this slice use the default local Center EDU shell; EasyUp brand/print evidence remains in its separate report.
- The tested runtime commit `b517ca168c66375a3d8ab23534b2c2bb6698f366` is on `origin/main` and the release owner reports it deployed with an online integrity-checked backup, healthy service, and public static assets matching the commit. This independent follow-up verified the live holiday empty state and blank Date/DateTime form read-only; it did not write production data. Release owner remains the only VPS operator. Workspace, demo and production databases were not modified; local test DB was disposable.
- Live screenshot: `docs/qa/center-settings-crud-20261223/screenshots/16-live-production-holiday-empty.png`. The native calendar popup, production CRUD and classroom demo parity remain unverified.

## CRM promotion form live check — 2026-12-23

- Opened the EasyUp production `/crm/discount` create form read-only. It displays Vietnamese field labels and the expected empty state; no raw schema keys from the customer screenshot appear. The generated code was not submitted; the form was canceled and no production record changed.
- Public `app.js` SHA-256 `e2c16738d6ec469137677a0038e079d5193450c395857c1aa2cbe5812e99da6a` matches the local file. Screenshot: `docs/qa/crm-discount-production-base-20261207/screenshots/14-easyup-live-create-form-20261223.png`.
- The reported raw-label defect is verified fixed in the served UI. Local disposable create/edit/validation/mobile evidence is in the existing CRM discount form report. Live CRUD and full role/demo parity remain open under `CRM-006`.

## Register-learning report live check — 2026-12-23

- On EasyUp production, `/report/training/register_learning` resolved and rendered 3 rows; the loading indicator was hidden and no `Failed to fetch` text was visible. The 12 table headings matched the demo route exactly. Student row data was not inspected or captured.
- On the authenticated demo admin session, the same route rendered those 12 headings and 0 rows under the current filter; no fetch-failure text was visible. The empty demo screenshot is `docs/qa/report-workflows-20261223/screenshots/report-register-learning-demo-readonly-20261223.png`.
- This does not explain the historical localhost failure. Local simulated failure/retry remains covered by Playwright; report formulas, full filter/role parity and exports remain open in `REP-001`.

## Continuation checkpoint — 2026-12-23

- ORCA check for run `run_08ba98fd0331` / terminal `term_f18a724b-1e89-407a-8288-34058875344e` returned `No messages` in this continuation.
- The checkout began at `41aa127ad274cc572ea300cb754bcf11c93eff92`, matching freshly fetched `origin/main`. Tested commit `d27bf72577279de0da74b01987927a53759ac7a4` is now on `origin/main` and is live in production.
- The README-prescribed `python3 test_all.py` passed **455/455**: 110 tests in the root, 317 in `tests/`, and 28 in `modules/tests/`. `CENTER_EDU_DB` was pointed at a disposable temporary path for the run; the temporary directory was removed. The suite rewrote 10 tracked screenshot fixtures; those files were restored to the clean pre-run contents. No workspace, demo or production DB was opened by the suite.
- The release agent reported deployment from prior `43378ddfa8792eb7a14f6d2e15d5f57815838556`, integrity-checked backup `/var/lib/center-edu-backups/pre-d27bf72577279de0da74b01987927a53759ac7a4-20261223.sqlite3`, valid rollback target, active service and internal/public health PASS. The agent receipt is `msg_bd53abb086c9`.
- Independent controller verification: public `/api/health` returned HTTP 200 and `ok: true`; the served `training_routes.js` SHA-256 is `46e2803b31c84c0ee8779b1dc6414260c6240d772e885dff396ae1b498c18696`, matching the candidate. On the live class list, choosing `Chưa học` closed the menu and restored focus; 3 rows remained. Choosing `Tất cả` restored the initial filter state. No production business data changed and no live rows/screenshots were retained.
- Full goal remains active. Demo teacher/parent sign-ins previously returned the same generic login error; the existing QA report says not to retry without new authentication evidence. Exact demo role behavior remains UNKNOWN. The remaining matrix still includes unverified demo parity, finance print fields not represented in the local model, report formulas, other settings, route/role CRUD, and route-by-route motion.

## App management production UI check — 2026-12-23

- Used the existing EasyUp QA browser profile, signed in with the previously supplied admin account, and loaded `/center/app-management`. The page displayed the `Quản lý app` heading, all six expected table headers, and an empty state under the selected QA branch. No visible stuck loader, fetch error, or desktop horizontal overflow remained.
- Opened the blank `Thêm đăng ký` modal, read labels/defaults and date-picker affordances, captured `docs/qa/app-management-recheck-20261223/screenshots/18-live-app-management-create-form.png`, then canceled. No student was selected, no form was submitted, and no production business record was written.
- The UI exposes the requested app registration fields in production; local create/payment/lock workflow evidence remains in `docs/qa/app-management-recheck-20261223/report.md`. Production persistence and exact demo app-management parity remain UNKNOWN; `APP-001` remains IN_PROGRESS.

## Training class status filter demo check and UI alignment — 2026-12-23

- Read-only authenticated demo route `/training/class` showed a 29-class summary, 10 first-page rows and the status options `Tất cả`, `Chưa học`, `Đang học`, `Sắp kết thúc`, `Đã xong`, `Bị hủy`, and `Chưa có lịch học`. The separate learner-status filter stayed `Đang học`.
- With that learner-status filter, the demo showed 29 for `Tất cả`, 29 with `Tất cả` plus `Chưa học`, 0 for `Chưa học` alone, and 9 for `Đang học` alone. The status dropdown closed after selecting an option. The filter was returned to its default before leaving.
- The current demo sample cannot resolve union/intersection semantics for `Chưa học`; no data rows were captured because the route contains live class/teacher details. No demo data was changed. Local and live class-list refresh preserve selected filters but close the status menu after each selection and return focus to its trigger. Disposable Playwright verified the full flow and screenshot: `docs/qa/class-list-pagination-20261223/screenshots/class-list-multi-status-filter.png`. Production health and served asset hash independently match the release. `TRN-001` remains IN_PROGRESS.

## CRM form save feedback — 2026-12-23

- Local raw-customer create/edit and care-history forms now guard duplicate submits, disable controls during the request, expose `aria-busy`, and show a spinner with `Đang lưu…`. Error responses restore controls and show an inline retryable message.
- Visual review caught the loading button falling back to low-contrast disabled colors because the popup is outside `.crm-customer-view`. A modal-scoped selector now keeps the primary color; the shared button spinner also stops when the user requests reduced motion.
- Focused disposable Playwright passed delayed create/edit/follow-up, repeated-submit prevention, reload persistence, simulated HTTP 500 recovery, computed button colors, reduced-motion behavior, 390 px modal fit, and zero page errors. Evidence and synthetic screenshots: `docs/qa/crm-customer-views-loading-20261223/report.md`.
- Commit `62da990ea5761c5694c998b2ee8e66d06dd69d9a` is on `main` and deployed by the sole release agent. The agent reported integrity-checked backup `/var/lib/center-edu-backups/pre-62da990ea5761c5694c998b2ee8e66d06dd69d9a-20261223.sqlite3`, rollback target present, active service and internal/public health PASS. Receipt: `msg_17e39cf02f1c`.
- Independent read-only GET `/api/health` returned HTTP 200/`ok: true`; `/app.css` and `/modules/crm_customer_views.js` returned HTTP 200 with hashes matching this commit. The native browser host was unavailable, so authenticated live pending-state UI and demo parity are still UNKNOWN; no production CRUD was attempted. Full evidence: `docs/qa/crm-customer-views-loading-20261223/report.md`.
- Continue with the remaining whole-app audit. The released CRM form behavior is locally tested and its assets are live, but do not mark CRM demo parity or whole-app acceptance complete. If browser access becomes available, verify the authenticated pending UI without submitting a production write.

## CRM raw list CRUD feedback — 2026-12-23

- Continued the CRM audit and found transfer, bulk delete, single-row delete and CSV import did not show local pending UI; duplicate browser events were not explicitly guarded. The shared modal had an unnamed dialog role.
- Local fix extends the common pending helper to list actions, adds `Đang chuyển…`/`Đang xóa…`/`Đang nhập…`, busy semantics and in-flight guards, and names each modal from its visible heading.
- Focused disposable Playwright now passes delayed transfer/import/bulk-delete/single-delete with duplicate suppression, persistence, plus the prior create/edit/history/error/reduced-motion/390px checks. Evidence and four screenshots: `docs/qa/crm-raw-action-feedback-20261223/report.md`.
- Commit `98f42bc73f33f3bd5a97c7bd8bf36bb27d354329` is on `main` and deployed. The release agent reports an integrity-checked backup at `/var/lib/center-edu-backups/pre-98f42bc73f33f3bd5a97c7bd8bf36bb27d354329-20261223.sqlite3`, rollback present, active service and internal/public health PASS; receipt `msg_db44ac3428fe`.
- Independent read-only GET `/api/health` returned HTTP 200/`ok: true`. `/app.css` and `/modules/crm_customer_views.js` returned HTTP 200 with hashes matching the candidate. The browser host remains unavailable, so authenticated live pending UI and demo parity are UNKNOWN. Evidence: `docs/qa/crm-raw-action-feedback-20261223/report.md`.
- Continue all other CRM, finance, training, role, report and portal gaps. This slice is deployed and asset-verified, but do not mark its live UI or exact demo parity complete. No production CRUD or DB restore occurred.

## CRM generated-route action feedback — 2026-12-23

- **ORCA status:** latest check for run `run_08ba98fd0331` / bound terminal `term_f18a724b-1e89-407a-8288-34058875344e` returned `No messages`. No fresh deployment receipt arrived.
- **Source pin:** current checkout is `/private/tmp/center-edu-class-list-detail-20261222`, branch `codex/class-list-detail-link-20261222`; `HEAD` and freshly fetched `origin/main` are both `d56eb92cf0edb04d9155489cbba8e4da8680685f` before this uncommitted slice. Existing older checkout remains untouched.
- **Current uncommitted source:** shared `static/modules/action_feedback.js`; imports/usage in CRM raw views, potential actions and W3 CRM routes; global fetch feedback now yields only when the helper's `data-local-request-feedback` marker is present; focused browser coverage extended for W3 create/edit/delete.
- **Verification:** `tests/browser/crm-customer-views-loading.mjs` passed against its own disposable SQLite database. Raw transfer/import/single/bulk delete and create/edit/care-history checks passed; W3 pending-enrollment create recovered from a simulated 500, then create/edit/delete passed delayed requests, duplicate suppression and DB read-back. `tests/browser/shared-request-feedback.mjs` also passed for global POST/DELETE/GET/error states, desktop/mobile placement and default/reduced motion when no local component owns feedback. JS syntax and `git diff --check` passed. Screenshots 07–09 in `docs/qa/crm-raw-action-feedback-20261223/screenshots/` were visually reviewed at 390 px and show one local indicator without the global overlay covering modal fields.
- **Release state:** local only; this checkout has not yet been committed/pushed/deployed for this slice. Do not report CRM-009 as live. The active database, demo and production business data were not opened/written by this test.
- **Next steps:** diff and CSV review, commit/push `main`, send the exact tested SHA through the already authorized ORCA release-agent route, check this bound terminal for receipt and independently GET production health/assets after deploy. Authenticated live CRM UI remains UNKNOWN because the browser host was unavailable.
- **Full goal remains active:** keep A1–A10 and original full workflow acceptance open. Newly pinned customer scope includes B1–B6 and CUST1–CUST4 in the handoff files referenced from `docs/qa/whole-app-audit-20261223/acceptance.md`. After this CRM slice, prioritize CUST1 login-heading size and CUST2/CUST3 multi-permission edit/enforcement, then B1/B2 EasyUp center identity and invoice print; continue teacher/parent, routes/roles, responsive/motion and financial/report flows. Do not mark whole-app or exact demo parity accepted.

## CRM prospect “Thêm lớp học” continuation — 2026-12-29

- **FACT (CHECKOUT):** `/private/tmp/center-edu-class-list-detail-20261222` is a directory but not a Git checkout. The active Git worktree is `/private/tmp/center-edu-whole-app-20261229`, branch `codex/easyup-whole-app-20261229`, at `aca305bcc4bf028b27c8012ed87bfbbe91497dee`, equal to `origin/main` when checked. Pre-existing screenshot/PDF modifications in that worktree were left alone.
- **FACT (LOCAL CHANGE):** The CRM prospect menu now includes the demo-observed `Thêm lớp học` action behind the existing finance permission. It guides users with no contract to the prefilled contract form, selects among multiple unassigned contracts, delegates class assignment to the existing versioned endpoint, and explains when contracts are already linked to a class. The existing modal now shows class-loading/empty/error state and disables duplicate saves.
- **FACT (LOCAL PASS):** `CENTER_EDU_EVIDENCE_DIR=/private/tmp/easyup-crm-postsave-add-class.9n7vFB python3 -m unittest tests.test_crm_postsave_browser -v` passed 1/1 in 40.845 seconds on a disposable production-bootstrap SQLite DB. It covered the CRM post-save regression plus the class action, reload persistence, already-linked guard, Sale/Finance permission boundary and duplicate-submit protection. See `docs/qa/crm-postsave-add-class-20261229/report.md`.
- **FACT (VISUAL):** Five newly captured dialog-only images were reviewed; the dialogs no longer include unrelated CRM rows behind the overlay. They are in `docs/qa/crm-postsave-add-class-20261229/screenshots/`.
- **FACT (REFERENCE SCOPE):** The prior authenticated demo observation recorded `Thêm lớp học` in the prospect action menu. This continuation did not revisit or mutate the demo, so no new demo workflow result is claimed.
- **RELEASE:** Runtime commit `ae467c2235ab01263886b54576eaccfd0e16ab48` was pushed to `origin/main` and independently read back with `git ls-remote`. Before release, public health returned `ok: true` and served `/app.js` plus `/app.css` hashes matched the prior `aca305b` runtime. VPS deployment and authenticated live CRM UI for `ae467c2` remain pending; do not mark this slice live or whole-app acceptance complete.
- **NEXT:** finish the tested-slice diff review and exact-file commit; send its exact SHA through the already authorized sole release-owner route; verify receipt and public served hashes after deployment; then continue the open B1–B6, CUST1–CUST4, A15–A19, C8, V11 and route/role/finance/report/teacher-parent/mobile-motion ledger.
