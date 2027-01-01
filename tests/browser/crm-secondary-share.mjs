import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.CENTER_EDU_TEST_BROWSER_MODULE || '/Users/nam/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const base = process.env.CENTER_EDU_TEST_BASE;
const password = process.env.CENTER_EDU_TEST_PASSWORD;
const evidence = process.env.CENTER_EDU_EVIDENCE_DIR;
if (!base || !password || !evidence || !['127.0.0.1', 'localhost'].includes(new URL(base).hostname)) {
  throw new Error('Use a disposable local database and an external evidence directory');
}
mkdirSync(evidence, { recursive: true });

const browser = await chromium.launch({ headless: true });
const errors = [];
const shot = async (page, name) => {
  await page.locator('#request-feedback').waitFor({ state: 'hidden', timeout: 5000 }).catch(() => {});
  await page.waitForFunction(() => !document.querySelector('#toast')?.classList.contains('show'), null, { timeout: 6000 }).catch(() => {});
  mkdirSync(evidence, { recursive: true });
  await page.screenshot({ path: join(evidence, name), fullPage: true, animations: 'disabled' });
};
const login = async (page, username, userPassword) => {
  await page.goto(base);
  await page.locator('[name=login]').fill(username);
  await page.locator('[name=password]').fill(userPassword);
  await page.locator('button[type=submit]').click();
  await page.locator('.sidebar').waitFor();
  await page.locator('#screen').waitFor();
};
try {
  const admin = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  admin.setDefaultTimeout(10000);
  admin.on('pageerror', error => errors.push(error.message));
  admin.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await login(admin, 'admin', password);
  const fixtures = await admin.evaluate(async () => {
    const branch = (await window.CenterEdu.api('/api/branch-manager/branches', {
      method: 'POST', body: { code: 'CRM-SHARE-UI', name: 'CRM Share UI QA' },
    })).data;
    const makeStaff = async (full_name, username, roles) => (await window.CenterEdu.api('/api/staff', {
      method: 'POST', body: {
        fullname: full_name, username, email: `${username}@example.test`, password: 'CrmShareUiQA123',
        branch_id: branch.id, roles,
      },
    })).data;
    const primary = await makeStaff('Primary Sale QA', 'crm_share_ui_primary', ['Nhân viên sale']);
    const secondary = await makeStaff('Secondary Sale QA', 'crm_share_ui_secondary', ['Nhân viên sale']);
    const manager = await makeStaff('CRM Manager QA', 'crm_share_ui_manager', ['Quản lý khách hàng tiềm năng']);
    const lead = (await window.CenterEdu.api('/api/potential-customers', {
      method: 'POST', body: {
        full_name: 'Shared CRM Browser QA', phone: '0900000011', branch_id: branch.id,
        sale_owner_user_id: primary.id,
      },
    })).data;
    return { branch, primary, secondary, manager, lead };
  });
  assert.ok(fixtures.lead.id && fixtures.secondary.id && fixtures.manager.id);

  const managerPage = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  managerPage.setDefaultTimeout(10000);
  managerPage.on('pageerror', error => errors.push(error.message));
  managerPage.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await login(managerPage, 'crm_share_ui_manager', 'CrmShareUiQA123');
  await managerPage.goto(`${base}/crm/potential/index`, { waitUntil: 'networkidle' });
  const managerRow = managerPage.locator('#screen table tbody tr', { hasText: 'Shared CRM Browser QA' }).first();
  await managerRow.waitFor({ state: 'visible' });
  await managerRow.locator('.potential-action-inline').click();
  const managerMenu = managerPage.getByRole('menu', { name: 'Thao tác với Shared CRM Browser QA' });
  const managerActions = await managerMenu.getByRole('menuitem').allTextContents();
  assert.ok(managerActions.includes('Chia sẻ khách hàng'), 'CRM manager should have a dedicated share action');
  await shot(managerPage, 'crm-share-manager-actions.png');
  await managerMenu.getByRole('menuitem', { name: 'Chia sẻ khách hàng', exact: true }).click();
  const shareDialog = managerPage.getByRole('dialog', { name: 'Chia sẻ khách hàng' });
  await shareDialog.waitFor({ state: 'visible' });
  const choices = await shareDialog.locator('.crm-discount-scope-option').allTextContents();
  assert.deepEqual(choices.map(value => value.trim()), ['Secondary Sale QA'], 'only other active Sale accounts in the same branch should be offered');
  await shot(managerPage, 'crm-share-manager-dialog-desktop.png');

  await managerPage.setViewportSize({ width: 390, height: 844 });
  const dialogBox = await shareDialog.boundingBox();
  assert.ok(dialogBox && dialogBox.x >= 0 && dialogBox.x + dialogBox.width <= 391, `share dialog should fit a 390px viewport: ${JSON.stringify(dialogBox)}`);
  const noOverflow = await managerPage.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
  assert.ok(noOverflow, 'share dialog should not create horizontal overflow on mobile');
  await shot(managerPage, 'crm-share-manager-dialog-mobile.png');

  await shareDialog.getByLabel('Secondary Sale QA').check();
  const sharePath = `/api/potential-customers/${fixtures.lead.id}/shares`;
  const shareRoute = url => new URL(url).pathname === sharePath;
  await managerPage.route(shareRoute, async route => {
    await new Promise(resolve => setTimeout(resolve, 350));
    await route.continue();
  });
  const shareResponsePromise = managerPage.waitForResponse(response =>
    new URL(response.url()).pathname === sharePath && response.request().method() === 'POST');
  const saveButton = shareDialog.locator('button[type="submit"]');
  await saveButton.click();
  assert.equal(await saveButton.textContent(), 'Đang lưu…', 'saving feedback should appear immediately');
  assert.equal(await saveButton.isDisabled(), true, 'repeat submission should be disabled while saving');
  await shot(managerPage, 'crm-share-manager-saving.png');
  const shareResponse = await shareResponsePromise;
  assert.equal(shareResponse.status(), 200);
  await shareDialog.waitFor({ state: 'detached' });
  await managerPage.unroute(shareRoute);
  const savedDetail = await managerPage.evaluate(async id => (await window.CenterEdu.api(`/api/potential-customers/${id}`)).data, fixtures.lead.id);
  assert.deepEqual(savedDetail.shared_sale_user_ids, [fixtures.secondary.id]);
  assert.equal(savedDetail.sale_assistant, 'Secondary Sale QA');
  const savedRow = managerPage.locator('#screen table tbody tr', { hasText: 'Shared CRM Browser QA' }).first();
  await savedRow.getByText('Secondary Sale QA').waitFor({ state: 'visible' });
  const assistantFilters = await managerPage.locator('#potential-assistant-filter option').allTextContents();
  assert.ok(assistantFilters.includes('Secondary Sale QA'), 'shared Sale should appear in the Sale phụ filter');
  await shot(managerPage, 'crm-share-manager-saved.png');
  await managerPage.locator('#potential-assistant-filter').selectOption({ label: 'Secondary Sale QA' });
  const filterResponsePromise = managerPage.waitForResponse(response => {
    const url = new URL(response.url());
    return url.pathname === '/api/potential-customers' && url.searchParams.get('sale_assistant') === 'Secondary Sale QA';
  });
  await managerPage.locator('#potential-filter-apply').click();
  const filterResponse = await filterResponsePromise;
  const filteredData = (await filterResponse.json()).data;
  assert.deepEqual(filteredData.map(row => row.id), [fixtures.lead.id]);
  await managerPage.locator('#screen table tbody tr', { hasText: 'Shared CRM Browser QA' }).first().waitFor({ state: 'visible' });
  assert.equal(await managerPage.locator('#screen table tbody tr').count(), 1, 'Sale phụ filter should return the shared prospect');

  await managerPage.reload({ waitUntil: 'networkidle' });
  const reloadedRow = managerPage.locator('#screen table tbody tr', { hasText: 'Shared CRM Browser QA' }).first();
  await reloadedRow.locator('.potential-action-inline').click();
  await managerPage.getByRole('menuitem', { name: 'Chia sẻ khách hàng', exact: true }).click();
  const reopenedDialog = managerPage.getByRole('dialog', { name: 'Chia sẻ khách hàng' });
  assert.equal(await reopenedDialog.getByLabel('Secondary Sale QA').isChecked(), true, 'share selection should persist after reload');
  await managerPage.keyboard.press('Escape');
  await reopenedDialog.waitFor({ state: 'detached' });

  const salePage = await browser.newPage({ viewport: { width: 390, height: 844 } });
  salePage.setDefaultTimeout(10000);
  salePage.on('pageerror', error => errors.push(error.message));
  salePage.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await login(salePage, 'crm_share_ui_secondary', 'CrmShareUiQA123');
  await salePage.goto(`${base}/sale/potential/index`, { waitUntil: 'networkidle' });
  const saleRow = salePage.locator('#screen table tbody tr', { hasText: 'Shared CRM Browser QA' }).first();
  await saleRow.waitFor({ state: 'visible' });
  await saleRow.locator('.potential-action-inline').click();
  const saleMenu = salePage.getByRole('menu', { name: 'Thao tác với Shared CRM Browser QA' });
  const saleActions = await saleMenu.getByRole('menuitem').allTextContents();
  assert.ok(saleActions.includes('Thêm lịch sử chăm sóc nhanh'), 'shared Sale should see the CRM care action');
  assert.ok(saleActions.includes('Sửa thông tin'), 'shared Sale should see the CRM edit action');
  for (const forbidden of ['Chia sẻ khách hàng', 'Chuyển khách hàng', 'Xóa hồ sơ', 'Tạo hợp đồng', 'Tạo hóa đơn đóng trước', 'Thêm lớp học']) {
    assert.ok(!saleActions.includes(forbidden), `shared Sale should not see ${forbidden}`);
  }
  await shot(salePage, 'crm-share-secondary-actions-mobile.png');
  await saleMenu.getByRole('menuitem', { name: 'Thêm lịch sử chăm sóc nhanh', exact: true }).click();
  const careDialog = salePage.getByRole('dialog', { name: 'Ghi nhận chăm sóc' });
  await careDialog.locator('[name=note]').fill('Secondary Sale đã chăm sóc hồ sơ được chia sẻ');
  await shot(salePage, 'crm-share-secondary-care-mobile.png');
  const followupPath = `/api/potential-customers/${fixtures.lead.id}/followups`;
  const followupResponsePromise = salePage.waitForResponse(response =>
    new URL(response.url()).pathname === followupPath && response.request().method() === 'POST');
  await careDialog.getByRole('button', { name: 'Lưu', exact: true }).click();
  assert.equal((await followupResponsePromise).status(), 201);
  await careDialog.waitFor({ state: 'detached' });
  const caredDetail = await salePage.evaluate(async id => (await window.CenterEdu.api(`/api/potential-customers/${id}`)).data, fixtures.lead.id);
  assert.ok(caredDetail.followups.some(row => row.note === 'Secondary Sale đã chăm sóc hồ sơ được chia sẻ'));
  await salePage.reload({ waitUntil: 'networkidle' });
  const persisted = await salePage.evaluate(async id => (await window.CenterEdu.api(`/api/potential-customers/${id}`)).data, fixtures.lead.id);
  assert.deepEqual(persisted.shared_sale_user_ids, [fixtures.secondary.id]);
  assert.ok(persisted.followups.some(row => row.note === 'Secondary Sale đã chăm sóc hồ sơ được chia sẻ'));
  await shot(salePage, 'crm-share-secondary-reloaded-mobile.png');

  assert.deepEqual(errors, [], `browser errors: ${errors.join(' | ')}`);
  console.log(JSON.stringify({
    status: 'PASS',
    scope: 'CRM secondary Sale sharing UI and persistence',
    checks: [
      'CRM manager opens a same-branch multi-select share dialog',
      'share modal fits desktop and mobile without horizontal overflow',
      'save shows loading feedback and blocks duplicate submission',
      'share selection and assistant label persist after reload',
      'shared Sale can use CRM edit and care actions',
      'shared Sale does not receive share, transfer, delete, contract, invoice, or class actions',
      'shared Sale care history persists after reload',
    ],
    screenshots: [
      'crm-share-manager-actions.png', 'crm-share-manager-dialog-desktop.png',
      'crm-share-manager-dialog-mobile.png', 'crm-share-manager-saving.png',
      'crm-share-manager-saved.png', 'crm-share-secondary-actions-mobile.png',
      'crm-share-secondary-care-mobile.png', 'crm-share-secondary-reloaded-mobile.png',
    ],
  }));
  await salePage.close();
  await managerPage.close();
  await admin.close();
} finally {
  await browser.close();
}
