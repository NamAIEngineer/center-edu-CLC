# Live staff multi-role and enforcement QA

Date: 2026-12-23
Environment: `https://easyupenglish.edu.vn`
Scope: one synthetic staff account on `QA EasyUp LIVE01 Branch` only.

## Result

The production UI accepted and persisted more than one permission group on a newly created staff account. An isolated browser profile logged in successfully and could open the CRM and Training areas. The Finance bills API returned `403` for this account. After Admin removed the Training group, reloading `/training/class` showed “Bạn không có quyền truy cập màn hình này”, while the CRM menu remained available. Admin then removed CRM permission and locked the synthetic account; the staff list showed no permission groups and “Ngừng hoạt động”, and reloading the QA browser session returned it to the login form.

## Steps and observations

1. Admin opened the staff list with `QA EasyUp LIVE01 Branch` selected. The list was empty before the test.
2. Created `QA Role Audit 20261223`, code `QA-RBAC-20261223`, username `qa_rbac_20261223`, and email `qa-rbac-20261223@example.invalid`. The create form explicitly showed “Có thể chọn nhiều nhóm quyền”. Selected `Quản lý khách hàng tiềm năng` and `Quản lý đào tạo`; the saved list displayed both.
3. Logged in through a separate isolated browser profile. CRM opened and showed the synthetic QA prospect. Training opened; after filtering to `QA-EASYUP-20261209-LIVE01 Course`, the list showed the synthetic QA class.
4. A read-only `GET /api/finance/bills` returned HTTP `403`; the response body was not read.
5. Admin edited only the synthetic account and removed `Quản lý đào tạo`. The list showed `Quản lý khách hàng tiềm năng`. Reloading the QA session on `/training/class` displayed the access-denied screen; CRM remained in the menu.
6. Admin removed the remaining CRM permission, cleared the temporary department text, and set the account to locked. The list showed no groups and “Ngừng hoạt động”. Reloading the QA session returned it to the login form.

## Screenshots

- `01-before-create.png` — synthetic account form with both groups selected; password is masked.
- `02-created-two-roles.png` — saved account showing both groups.
- `03-training-qa-role-access.png` — Training list filtered to the QA course.
- `04-disabled-account.png` — account locked with no groups.

## Boundaries and remaining questions

- No real staff account or customer record was changed. The test email uses the reserved `.invalid` domain; no outbound message was sent.
- One synthetic account remains in the staff list, locked and with no groups. It was not hard-deleted.
- While the QA branch was selected, the unfiltered class list also showed `EASYUP-KINDY 1A` alongside the QA class. The page's branch-selector help says this selection applies to writes and exports, and the class list GET has no branch query parameter for a normal `STAFF` account. This matches the current app's stated behavior; it is not evidence of a branch-scope defect. Demo cross-branch read semantics remain unknown.
- This closes the live multi-group save, edit, reload and basic enforcement portion of `RBAC-001`. Demo permission-edit parity, invalid-group and staff-manager rejection, optimistic conflict handling, and broader role coverage remain open.
- No runtime files changed in this batch; this is QA evidence only and does not need VPS deployment.
