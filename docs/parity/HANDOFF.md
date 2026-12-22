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
