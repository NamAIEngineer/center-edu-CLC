import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import net from 'node:net';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.CENTER_EDU_TEST_BROWSER_MODULE || '/Users/nam/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const dir = mkdtempSync(join(tmpdir(), 'center-edu-crm-bulk-transfer-'));
const password = randomBytes(32).toString('base64url');
const salePassword = randomBytes(24).toString('base64url');
const probe = net.createServer();
await new Promise(resolve => probe.listen(0, '127.0.0.1', resolve));
const port = probe.address().port;
await new Promise(resolve => probe.close(resolve));
const base = `http://127.0.0.1:${port}`;
const server = spawn('python3', ['app.py', '--host', '127.0.0.1', '--port', String(port), '--db', join(dir, 'test.sqlite3'), '--production-bootstrap'], {
  cwd: process.cwd(),
  env: { ...process.env, CENTER_EDU_ADMIN_PASSWORD: password },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let serverOutput = '';
server.stdout.on('data', chunk => { serverOutput += String(chunk); });
server.stderr.on('data', chunk => { serverOutput += String(chunk); });
let browser;
const captureDir = process.env.CENTER_EDU_VISUAL_CAPTURE_DIR;
const capture = async (page, name) => {
  if (!captureDir) return;
  await page.locator('.request-feedback').waitFor({ state: 'hidden' });
  mkdirSync(captureDir, { recursive: true });
  await page.evaluate(() => new Promise(resolve => {
    window.scrollTo(0, 0);
    requestAnimationFrame(() => requestAnimationFrame(resolve));
  }));
  await page.screenshot({ path: join(captureDir, name), fullPage: true, animations: 'disabled' });
};

try {
  for (let attempt = 0; attempt < 80; attempt++) {
    if (server.exitCode !== null) throw new Error(`Server exited: ${serverOutput}`);
    try { if ((await fetch(base)).status === 200) break; } catch { /* startup */ }
    await new Promise(resolve => setTimeout(resolve, 100));
    if (attempt === 79) throw new Error(`Server did not start: ${serverOutput}`);
  }
  browser = await chromium.launch({ headless: true });
  const adminPage = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  adminPage.setDefaultTimeout(10000);
  const errors = [];
  adminPage.on('pageerror', error => errors.push(error.message));
  await adminPage.goto(base);
  await adminPage.locator('[name=login]').fill('admin');
  await adminPage.locator('[name=password]').fill(password);
  await adminPage.locator('button[type=submit]').click();
  await adminPage.locator('#main-view:not([hidden])').waitFor();

  const fixture = await adminPage.evaluate(async salePassword => {
    const request = async (path, options) => (await window.CenterEdu.api(path, options)).data;
    const source = await request('/api/branch-manager/branches', { method: 'POST', body: { code: 'BULK-SRC', name: 'Chi nhánh nguồn QA' } });
    const target = await request('/api/branch-manager/branches', { method: 'POST', body: { code: 'BULK-DST', name: 'Chi nhánh đích QA' } });
    const sale = await request('/api/staff', { method: 'POST', body: {
      fullname: 'Sale Bulk QA', username: 'sale_bulk_qa', email: 'sale-bulk-qa@example.test',
      password: salePassword, branch_id: source.id, roles: ['Nhân viên sale'],
    } });
    const targetSale = await request('/api/staff', { method: 'POST', body: {
      fullname: 'Sale đích QA', username: 'sale_bulk_target_qa', email: 'sale-bulk-target-qa@example.test',
      password: salePassword, branch_id: source.id, roles: ['Nhân viên sale'],
    } });
    const afterSale = await request('/api/staff', { method: 'POST', body: {
      fullname: 'Sale QA sau Staff', username: 'sale_bulk_after_qa', email: 'sale-bulk-after-qa@example.test',
      password: salePassword, branch_id: source.id, roles: ['Nhân viên sale'],
    } });
    const leads = [];
    for (const name of ['Khách chuyển QA A', 'Khách chuyển QA B']) {
      leads.push(await request('/api/potential-customers', { method: 'POST', body: {
        full_name: name, phone: '0000000000', sale_owner_user_id: sale.id, branch_id: source.id,
      } }));
    }
    for (const lead of leads) await request(`/api/potential-customers/${lead.id}/followups`, { method: 'POST', body: {
      action_type: 'CALL', note: 'Lịch sử chăm sóc cần giữ lại', outcome: 'Đã liên hệ',
    } });
    const rowLead = await request('/api/potential-customers', { method: 'POST', body: {
      full_name: 'Khách chuyển từng dòng QA', phone: '0000000001', sale_owner_user_id: sale.id, branch_id: source.id,
    } });
    await request(`/api/potential-customers/${rowLead.id}/followups`, { method: 'POST', body: {
      action_type: 'CALL', note: 'Lịch sử dòng cần giữ lại', outcome: 'Đã liên hệ',
    } });
    const statusLead = await request('/api/potential-customers', { method: 'POST', body: {
      full_name: 'Khách hủy tư vấn QA', phone: '0000000002', sale_owner_user_id: sale.id, branch_id: source.id,
    } });
    const manager = await request('/api/staff', { method: 'POST', body: {
      fullname: 'CRM Manager Bulk QA', username: 'crm_bulk_manager_qa', email: 'crm-bulk-manager-qa@example.test',
      password: salePassword, branch_id: source.id, roles: ['Quản lý khách hàng tiềm năng'],
    } });
    return { source, target, leads, rowLead, statusLead, sale, targetSale, afterSale, manager };
  }, salePassword);
  assert.equal(fixture.leads.length, 2);

  await adminPage.goto(`${base}/sale/potential/index`, { waitUntil: 'networkidle' });
  const saleRouteTransferButton = adminPage.getByRole('button', { name: /Chuyển khách hàng/ });
  await saleRouteTransferButton.waitFor();
  const adminSaleExport = adminPage.waitForEvent('download');
  await adminPage.getByRole('button', { name: 'Excel', exact: true }).click();
  const adminSaleDownload = await adminSaleExport;
  assert.equal(adminSaleDownload.suggestedFilename(), 'potential-customers.csv');
  assert.equal(new URL(adminSaleDownload.url()).searchParams.get('scope'), 'sale');
  await capture(adminPage, 'crm-bulk-transfer-sale-admin-list.png');
  await saleRouteTransferButton.click();
  const saleRouteTransferDialog = adminPage.getByRole('dialog', { name: 'Chuyển khách hàng' });
  await saleRouteTransferDialog.waitFor();
  await saleRouteTransferDialog.getByRole('button', { name: 'Hủy' }).click();
  await saleRouteTransferDialog.waitFor({ state: 'detached' });

  await adminPage.goto(`${base}/crm/potential/index`, { waitUntil: 'networkidle' });
  const transferButton = adminPage.getByRole('button', { name: /Chuyển khách hàng/ });
  await transferButton.waitFor();
  const rowLead = adminPage.locator('#screen table tbody tr').filter({ hasText: 'Khách chuyển từng dòng QA' });
  await rowLead.locator('.potential-action-inline').click();
  const rowMenu = adminPage.getByRole('menu', { name: /Khách chuyển từng dòng QA/ });
  await rowMenu.waitFor();
  const rowTransferAction = rowMenu.getByRole('menuitem', { name: 'Chuyển khách hàng', exact: true });
  assert.equal(await rowTransferAction.count(), 1, 'CRM managers should have a row-level transfer action');
  await capture(adminPage, 'crm-row-transfer-menu.png');
  await rowTransferAction.click();
  const rowTransferDialog = adminPage.getByRole('dialog', { name: 'Chuyển khách hàng' });
  await rowTransferDialog.waitFor();
  const preselected = rowTransferDialog.locator('[data-transfer-selected] option');
  assert.equal(await preselected.count(), 1, 'the row action should preselect exactly one prospect');
  assert.equal(await preselected.first().getAttribute('value'), String(fixture.rowLead.id));
  await rowTransferDialog.locator('[name=sale_owner_user_id]').selectOption(String(fixture.targetSale.id));
  await rowTransferDialog.locator('[name=branch_id]').selectOption(String(fixture.target.id));
  await capture(adminPage, 'crm-row-transfer-prefilled.png');
  await rowTransferDialog.getByRole('button', { name: 'Lưu' }).click();
  await rowTransferDialog.waitFor({ state: 'detached' });
  const rowTransferred = await adminPage.evaluate(async id => (await window.CenterEdu.api(`/api/potential-customers/${id}`)).data, fixture.rowLead.id);
  assert.equal(rowTransferred.sale_owner_user_id, fixture.targetSale.id);
  assert.equal(rowTransferred.branch_id, fixture.target.id);
  assert.equal(rowTransferred.followups.length, 1);
  await capture(adminPage, 'crm-row-transfer-after-save.png');
  await adminPage.waitForFunction(() => !document.querySelector('#toast')?.classList.contains('show'), null, { timeout: 5000 });

  const rowStatus = rowLead.locator('.potential-status-toggle');
  await rowStatus.waitFor();
  await rowStatus.click();
  const statusMenu = adminPage.getByRole('menu', { name: 'Đổi trạng thái Khách chuyển từng dòng QA' });
  await statusMenu.waitFor();
  assert.equal(await statusMenu.getByRole('menuitem', { name: 'Đã hủy tư vấn', exact: true }).count(), 1);
  await capture(adminPage, 'crm-row-cancel-consultation-menu.png');
  const statusUrl = `${base}/api/potential-customers/${fixture.rowLead.id}`;
  await adminPage.route(statusUrl, async route => {
    if (route.request().method() === 'POST') await new Promise(resolve => setTimeout(resolve, 250));
    await route.continue();
  });
  const statusMutationResponse = adminPage.waitForResponse(response => response.url().endsWith(`/api/potential-customers/${fixture.rowLead.id}`) && response.request().method() === 'POST');
  await statusMenu.getByRole('menuitem', { name: 'Đã hủy tư vấn', exact: true }).click();
  await rowStatus.locator('.button-spinner').waitFor();
  if (captureDir) {
    mkdirSync(captureDir, { recursive: true });
    await adminPage.screenshot({ path: join(captureDir, 'crm-row-cancel-consultation-saving.png'), fullPage: true, animations: 'disabled' });
  }
  const statusMutation = await statusMutationResponse;
  await adminPage.unroute(statusUrl);
  const statusMutationBody = await statusMutation.json();
  assert.equal(statusMutationBody.ok, true, JSON.stringify(statusMutationBody));
  assert.equal(statusMutationBody.data.status, 'LOST');
  await adminPage.waitForFunction(async id => (await window.CenterEdu.api(`/api/potential-customers/${id}`)).data.status === 'LOST', fixture.rowLead.id);
  const cancelledRow = await adminPage.evaluate(async id => (await window.CenterEdu.api(`/api/potential-customers/${id}`)).data, fixture.rowLead.id);
  assert.equal(cancelledRow.status, 'LOST');
  await rowLead.locator('.potential-status-toggle').waitFor({ state: 'detached' });
  await adminPage.reload({ waitUntil: 'networkidle' });
  assert.equal(await rowLead.getByText('Đã hủy tư vấn', { exact: true }).count(), 1, 'the cancelled status must persist after reload');
  await capture(adminPage, 'crm-row-cancel-consultation-after-save.png');

  await adminPage.setViewportSize({ width: 390, height: 844 });
  await rowLead.locator('.potential-action-inline').click();
  const mobileRowMenu = adminPage.getByRole('menu', { name: /Khách chuyển từng dòng QA/ });
  const mobileRowTransfer = mobileRowMenu.getByRole('menuitem', { name: 'Chuyển khách hàng', exact: true });
  await mobileRowTransfer.waitFor();
  const mobileMenuBox = await adminPage.locator('.potential-action-menu').boundingBox();
  assert.ok(mobileMenuBox && mobileMenuBox.x >= 0 && mobileMenuBox.x + mobileMenuBox.width <= 390, `row menu fits mobile viewport: ${JSON.stringify(mobileMenuBox)}`);
  await capture(adminPage, 'crm-row-transfer-menu-mobile.png');
  await mobileRowTransfer.click();
  const mobileRowTransferDialog = adminPage.getByRole('dialog', { name: 'Chuyển khách hàng' });
  await mobileRowTransferDialog.waitFor();
  assert.equal(await mobileRowTransferDialog.locator('[data-transfer-selected] option').count(), 1);
  const mobileDialogBounds = await mobileRowTransferDialog.boundingBox();
  const mobileSaveBounds = await mobileRowTransferDialog.getByRole('button', { name: 'Lưu thay đổi' }).boundingBox();
  assert.ok(mobileDialogBounds && mobileDialogBounds.width <= 390 && mobileDialogBounds.x >= 0, `transfer dialog fits mobile width: ${JSON.stringify(mobileDialogBounds)}`);
  assert.ok(mobileSaveBounds && mobileSaveBounds.x + mobileSaveBounds.width <= 390, `mobile save action remains reachable: ${JSON.stringify(mobileSaveBounds)}`);
  await capture(adminPage, 'crm-row-transfer-prefilled-mobile.png');
  await mobileRowTransferDialog.getByRole('button', { name: 'Hủy' }).click();
  await mobileRowTransferDialog.waitFor({ state: 'detached' });
  await adminPage.setViewportSize({ width: 1440, height: 900 });

  await capture(adminPage, 'crm-bulk-transfer-list.png');
  await transferButton.click();
  const dialog = adminPage.getByRole('dialog', { name: 'Chuyển khách hàng' });
  await dialog.waitFor();
  const source = dialog.locator('[data-transfer-source]');
  await source.selectOption(fixture.leads.map(lead => String(lead.id)));
  await dialog.getByRole('button', { name: 'Thêm ›' }).click();
  await dialog.locator('[name=sale_owner_user_id]').selectOption(String(fixture.targetSale.id));
  await dialog.locator('[name=branch_id]').selectOption(String(fixture.target.id));
  assert.equal(await dialog.locator('[data-transfer-selected] option').count(), 2);
  await capture(adminPage, 'crm-bulk-transfer-form-desktop.png');

  await adminPage.setViewportSize({ width: 390, height: 844 });
  const mobileFit = await adminPage.evaluate(() => ({
    documentWidth: document.documentElement.scrollWidth,
    viewportWidth: innerWidth,
    dialog: document.querySelector('[role="dialog"]').getBoundingClientRect().toJSON(),
    footer: document.querySelector('.potential-transfer-footer').getBoundingClientRect().toJSON(),
    fields: (() => { const node = document.querySelector('.potential-transfer-fields'); return { scrollHeight: node.scrollHeight, clientHeight: node.clientHeight }; })(),
  }));
  assert.ok(mobileFit.documentWidth <= mobileFit.viewportWidth, JSON.stringify(mobileFit));
  assert.ok(mobileFit.dialog.left >= 0 && mobileFit.dialog.right <= mobileFit.viewportWidth, JSON.stringify(mobileFit));
  assert.ok(mobileFit.footer.top >= mobileFit.dialog.top && mobileFit.footer.bottom <= mobileFit.dialog.bottom, JSON.stringify(mobileFit));
  assert.ok(mobileFit.footer.bottom <= 844, JSON.stringify(mobileFit));
  assert.ok(mobileFit.fields.scrollHeight > mobileFit.fields.clientHeight, `long form fields must scroll separately from the footer: ${JSON.stringify(mobileFit)}`);
  await dialog.locator('[name=sale_owner_user_id]').scrollIntoViewIfNeeded();
  assert.equal(await dialog.locator('[name=sale_owner_user_id]').isVisible(), true);
  const saveBounds = await dialog.locator('[data-transfer-save]').boundingBox();
  assert.ok(saveBounds && saveBounds.y >= 0 && saveBounds.y + saveBounds.height <= 844, `save action remains visible after field scroll: ${JSON.stringify(saveBounds)}`);
  await capture(adminPage, 'crm-bulk-transfer-form-mobile.png');

  let releaseBulkTransfer;
  await adminPage.route('**/api/potential-customers/bulk-transfer', async route => {
    await new Promise(resolve => { releaseBulkTransfer = resolve; });
    await route.continue();
  });
  await dialog.getByRole('button', { name: 'Lưu' }).click();
  const saving = dialog.locator('[data-transfer-save].is-loading');
  await saving.waitFor();
  assert.equal(await saving.getAttribute('aria-busy'), 'true');
  await capture(adminPage, 'crm-bulk-transfer-loading.png');
  releaseBulkTransfer();
  await dialog.waitFor({ state: 'detached' });
  await adminPage.unroute('**/api/potential-customers/bulk-transfer');
  assert.match(await adminPage.locator('#toast').innerText(), /Đã chuyển 2 khách hàng/);

  await adminPage.reload({ waitUntil: 'networkidle' });
  const persisted = await adminPage.evaluate(async ids => {
    const rows = (await window.CenterEdu.api('/api/potential-customers')).data;
    const details = await Promise.all(ids.map(id => window.CenterEdu.api(`/api/potential-customers/${id}`)));
    return { rows: rows.filter(row => ids.includes(row.id)), details: details.map(response => response.data) };
  }, fixture.leads.map(lead => lead.id));
  assert.equal(persisted.rows.length, 2);
  for (const row of persisted.rows) {
    assert.equal(row.sale_owner, 'Sale đích QA');
    assert.equal(row.sale_owner_user_id, fixture.targetSale.id);
    assert.equal(row.branch_id, fixture.target.id);
  }
  for (const detail of persisted.details) assert.equal(detail.followups.length, 1);
  await capture(adminPage, 'crm-bulk-transfer-after-reload.png');

  await adminPage.locator('#screen table tbody tr').filter({ hasText: fixture.leads[0].full_name }).locator('.potential-action-inline').click();
  await adminPage.getByRole('menuitem', { name: 'Lịch sử chăm sóc', exact: true }).click();
  const history = adminPage.locator('.modal-backdrop').last();
  await history.getByText('Lịch sử chăm sóc cần giữ lại').waitFor();
  await capture(adminPage, 'crm-bulk-transfer-care-history-retained.png');

  const managerContext = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const managerPage = await managerContext.newPage();
  managerPage.setDefaultTimeout(10000);
  managerPage.on('pageerror', error => errors.push(error.message));
  await managerPage.goto(base);
  await managerPage.locator('[name=login]').fill('crm_bulk_manager_qa');
  await managerPage.locator('[name=password]').fill(salePassword);
  await managerPage.locator('button[type=submit]').click();
  await managerPage.locator('#main-view:not([hidden])').waitFor();
  await managerPage.goto(`${base}/crm/potential/index`, { waitUntil: 'networkidle' });
  const managerRow = managerPage.locator('#screen table tbody tr').filter({ hasText: 'Khách chuyển từng dòng QA' });
  assert.equal(await managerRow.locator('.potential-status-toggle').count(), 0, 'a CRM manager must not update another Sale owner status through the row shortcut');
  await managerRow.locator('.potential-action-inline').click();
  assert.equal(await managerPage.getByRole('menuitem', { name: 'Chuyển khách hàng', exact: true }).count(), 1);
  await managerPage.keyboard.press('Escape');
  await managerPage.getByRole('button', { name: /Chuyển khách hàng/ }).click();
  const managerDialog = managerPage.getByRole('dialog', { name: 'Chuyển khách hàng' });
  await managerDialog.waitFor();
  await managerDialog.locator('[data-transfer-source]').selectOption(String(fixture.leads[0].id));
  await managerDialog.getByRole('button', { name: 'Thêm ›' }).click();
  await managerDialog.locator('[name=sale_owner_user_id]').selectOption(String(fixture.afterSale.id));
  await managerDialog.locator('[name=branch_id]').selectOption(String(fixture.source.id));
  await managerDialog.getByRole('button', { name: 'Lưu' }).click();
  await managerDialog.waitFor({ state: 'detached' });
  const staffReassignment = await managerPage.evaluate(async id => (await window.CenterEdu.api(`/api/potential-customers/${id}`)).data, fixture.leads[0].id);
  assert.equal(staffReassignment.sale_owner, 'Sale QA sau Staff');
  assert.equal(staffReassignment.sale_owner_user_id, fixture.afterSale.id);
  assert.equal(staffReassignment.branch_id, fixture.source.id);
  assert.equal(staffReassignment.followups.length, 1);
  await capture(managerPage, 'crm-bulk-transfer-staff-after-save.png');
  await managerContext.close();

  const saleContext = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const salePage = await saleContext.newPage();
  salePage.setDefaultTimeout(10000);
  salePage.on('pageerror', error => errors.push(error.message));
  await salePage.goto(base);
  await salePage.locator('[name=login]').fill('sale_bulk_qa');
  await salePage.locator('[name=password]').fill(salePassword);
  await salePage.locator('button[type=submit]').click();
  await salePage.locator('#main-view:not([hidden])').waitFor();
  await salePage.goto(`${base}/sale/potential/index`, { waitUntil: 'networkidle' });
  assert.equal(await salePage.getByRole('button', { name: /Chuyển khách hàng/ }).count(), 0);
  const saleOnlyExport = salePage.waitForEvent('download');
  await salePage.getByRole('button', { name: 'Excel', exact: true }).click();
  const saleOnlyDownload = await saleOnlyExport;
  assert.equal(saleOnlyDownload.suggestedFilename(), 'potential-customers.csv');
  assert.equal(new URL(saleOnlyDownload.url()).searchParams.get('scope'), 'sale');
  const saleRow = salePage.locator('#screen table tbody tr').filter({ hasText: fixture.leads[0].full_name });
  await saleRow.locator('.potential-action-inline').click();
  assert.equal(await salePage.getByRole('menuitem', { name: 'Sửa hồ sơ', exact: true }).count(), 0);
  assert.equal(await salePage.getByRole('menuitem', { name: 'Chuyển khách hàng', exact: true }).count(), 0);
  assert.equal(await saleRow.locator('.potential-status-toggle').count(), 0, 'the previous Sale owner must not receive the status action after transfer');
  await capture(salePage, 'crm-bulk-transfer-sale-not-owner-actions.png');
  const statusSaleRow = salePage.locator('#screen table tbody tr').filter({ hasText: fixture.statusLead.full_name });
  await statusSaleRow.locator('.potential-status-toggle').waitFor();
  await salePage.setViewportSize({ width: 390, height: 844 });
  await statusSaleRow.locator('.potential-status-toggle').click();
  const saleStatusMenu = salePage.getByRole('menu', { name: 'Đổi trạng thái Khách hủy tư vấn QA' });
  await saleStatusMenu.waitFor();
  const statusMenuBounds = await saleStatusMenu.boundingBox();
  assert.ok(statusMenuBounds && statusMenuBounds.x >= 0 && statusMenuBounds.x + statusMenuBounds.width <= 390, `status menu fits mobile viewport: ${JSON.stringify(statusMenuBounds)}`);
  await capture(salePage, 'crm-row-cancel-consultation-menu-mobile.png');
  await saleStatusMenu.getByRole('menuitem', { name: 'Đã hủy tư vấn', exact: true }).click();
  await salePage.waitForFunction(async id => (await window.CenterEdu.api(`/api/potential-customers/${id}`)).data.status === 'LOST', fixture.statusLead.id);
  const saleCancelled = await salePage.evaluate(async id => (await window.CenterEdu.api(`/api/potential-customers/${id}`)).data, fixture.statusLead.id);
  assert.equal(saleCancelled.status, 'LOST', 'the assigned Sale owner can cancel consultation for their own prospect');
  await salePage.reload({ waitUntil: 'networkidle' });
  assert.equal(await statusSaleRow.getByText('Đã hủy tư vấn', { exact: true }).count(), 1, 'Sale status change must persist after reload');
  await capture(salePage, 'crm-row-cancel-consultation-after-save-mobile.png');
  const saleDenied = await salePage.evaluate(async id => {
    const results = [];
    for (const request of [
      () => window.CenterEdu.api('/api/potential-customers/bulk-transfer', { method: 'POST', body: { ids: [id], sale_owner_user_id: 999999, branch_id: 1 } }),
      () => window.CenterEdu.api(`/api/potential-customers/${id}`, { method: 'POST', body: { sale_owner: 'Unauthorized' } }),
      () => window.CenterEdu.api(`/api/potential-customers/${id}/followups`, { method: 'POST', body: { action_type: 'NOTE', note: 'Old owner denied' } }),
    ]) {
      try { await request(); results.push(0); } catch (error) { results.push(error.status || 0); }
    }
    return results;
  }, fixture.leads[0].id);
  assert.deepEqual(saleDenied, [403, 403, 403]);
  assert.deepEqual(errors, []);
  console.log('PASS CRM/Sale prospect UI: row and bulk transfer, owner-scoped cancel-consultation status, manager-only transfer, Sale-scope CSV, old-owner care denial, mobile fit, loading, reload and retained care history');
  await saleContext.close();
} finally {
  await browser?.close();
  server.kill('SIGTERM');
  await new Promise(resolve => server.once('exit', resolve));
  rmSync(dir, { recursive: true, force: true });
}
