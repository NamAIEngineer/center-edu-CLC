import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import net from 'node:net';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.CENTER_EDU_TEST_BROWSER_MODULE || '/Users/nam/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const dir = mkdtempSync(join(tmpdir(), 'center-edu-item-category-'));
const evidence = process.env.CENTER_EDU_EVIDENCE_DIR || join(process.cwd(), 'docs/qa/finance-item-category-crud-20261207/screenshots');
const password = 'item-category-disposable-test';
mkdirSync(evidence, { recursive: true });
const probe = net.createServer();
await new Promise(resolve => probe.listen(0, '127.0.0.1', resolve));
const port = probe.address().port;
await new Promise(resolve => probe.close(resolve));
const base = `http://127.0.0.1:${port}`;
const server = spawn('python3', ['app.py', '--host', '127.0.0.1', '--port', String(port), '--db', join(dir, 'test.sqlite3'), '--production-bootstrap'], {
  cwd: process.cwd(),
  env: { ...process.env, CENTER_EDU_ADMIN_PASSWORD: password, CENTER_EDU_INITIAL_BRANCH_CODE: 'QA', CENTER_EDU_INITIAL_BRANCH_NAME: 'Chi nhánh QA' },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let serverOutput = '';
server.stdout.on('data', chunk => { serverOutput += String(chunk); });
server.stderr.on('data', chunk => { serverOutput += String(chunk); });
let browser;

try {
  for (let attempt = 0; attempt < 80; attempt++) {
    if (server.exitCode !== null) throw new Error(`Disposable server exited: ${serverOutput}`);
    try { if ((await fetch(base)).status === 200) break; } catch { /* wait for startup */ }
    await new Promise(resolve => setTimeout(resolve, 100));
    if (attempt === 79) throw new Error(`Disposable server did not start: ${serverOutput}`);
  }
  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 }, locale: 'vi-VN', timezoneId: 'Asia/Ho_Chi_Minh' });
  await page.addInitScript(() => { window.print = () => { window.__printTriggered = true; }; });
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  const capture = async (name, waitForIdle = true) => {
    if (waitForIdle) {
      await page.locator('#request-feedback').waitFor({ state: 'hidden', timeout: 5000 });
      await page.waitForFunction(() => !document.querySelector('#toast')?.classList.contains('show'), null, { timeout: 5000 });
    }
    await page.evaluate(() => Promise.all(
      document.getAnimations({ subtree: true })
        .filter(animation => animation.animationName?.startsWith('easyup-'))
        .map(animation => animation.finished.catch(() => undefined)),
    ));
    await page.screenshot({ path: join(evidence, name), fullPage: true });
  };

  await page.goto(base);
  await page.locator('[name=login]').fill('admin');
  await page.locator('[name=password]').fill(password);
  await page.locator('button[type=submit]').click();
  await page.locator('#main-view:not([hidden])').waitFor();
  await page.evaluate(() => navigate('/finance/category'));
  await page.locator('#screen .table-wrap').waitFor();
  await page.locator('#screen td.empty').waitFor();
  assert.equal(await page.locator('#add-finance-item-category').innerText(), 'Thêm danh mục');
  assert.doesNotMatch(await page.locator('#screen').innerText(), /nhập dữ liệu để thử/i);
  await capture('01-empty-category-screen.png');

  await page.locator('#add-finance-item-category').click();
  let modal = page.locator('.modal').last();
  await modal.getByRole('heading', { name: 'Thêm danh mục vật phẩm' }).waitFor();
  const selectedBranchName = await page.locator('#branch-manager-scope select option:checked').innerText();
  const categoryBranch = modal.locator('[name=branch]');
  const branchValue = await categoryBranch.locator('option').filter({ hasText: selectedBranchName }).getAttribute('value');
  assert.ok(branchValue, 'the category form must offer the branch selected in the app header');
  assert.equal(await categoryBranch.inputValue(), selectedBranchName, 'new category defaults to the selected branch');
  await modal.locator('[name=name]').fill('Danh mục QA');
  await modal.locator('[name=branch]').selectOption(branchValue);
  await modal.locator('[name=description]').fill('Danh mục tạo trong cơ sở thử tạm');
  await capture('02-category-create-form.png');

  let releaseCategory;
  let categoryStarted;
  const categoryRequestStarted = new Promise(resolve => { categoryStarted = resolve; });
  const categoryGate = new Promise(resolve => { releaseCategory = resolve; });
  await page.route('**/api/finance/item-categories', async route => {
    if (route.request().method() === 'POST') { categoryStarted(); await categoryGate; }
    await route.continue();
  });
  const categoryResponsePromise = page.waitForResponse(response => response.url().endsWith('/api/finance/item-categories') && response.request().method() === 'POST');
  await modal.getByRole('button', { name: 'Lưu' }).click();
  await categoryRequestStarted;
  const pendingSave = modal.getByRole('button', { name: /Đang lưu/ });
  await pendingSave.locator('.button-spinner').waitFor();
  assert.equal(await pendingSave.isDisabled(), true, 'category save disables duplicate submits while waiting');
  await capture('03-category-saving.png', false);
  releaseCategory();
  const categoryResponse = await categoryResponsePromise;
  assert.equal(categoryResponse.status(), 201);
  const createdCategory = (await categoryResponse.json()).data;
  await page.unroute('**/api/finance/item-categories');
  const categoryRow = () => page.locator('#screen tbody tr').filter({ hasText: 'Danh mục QA' });
  await categoryRow().waitFor();
  assert.match(createdCategory.code, /^CT-[A-F0-9]{8}$/);
  await capture('04-category-created.png');

  await page.getByRole('tab', { name: 'Vật phẩm', exact: true }).click();
  await page.locator('#add-finance-item').click();
  modal = page.locator('.modal').last();
  await modal.getByRole('heading', { name: 'Thêm vật phẩm' }).waitFor();
  const itemForm = modal.locator('form');
  assert.equal(await itemForm.locator('[name=unit]').inputValue(), 'cái', 'a clean database should have a usable default unit');
  assert.ok(await itemForm.locator('[name=unit] option').count() >= 6, 'unit choices should be available before any item exists');
  assert.equal(await itemForm.locator('[name=branch]').inputValue(), selectedBranchName, 'new inventory items default to the selected branch');
  assert.ok(await itemForm.locator('[name=category_id] option').evaluateAll(options => options.some(option => option.textContent.includes('Danh mục QA'))));
  assert.equal(await itemForm.locator('[name=course_ids]').evaluate(node => node.required), false, 'course association is optional for a first inventory item');
  await itemForm.locator('[name=code]').fill('QA-ITEM-001');
  await itemForm.locator('[name=fullname]').fill('Sách kiểm thử danh mục');
  await itemForm.locator('[name=category_id]').selectOption(String(createdCategory.id));
  await itemForm.locator('[name=quantity]').fill('3');
  await itemForm.locator('[name=sale_price]').fill('50000');
  await capture('05-first-item-form.png');

  let releaseItem;
  let itemStarted;
  const itemRequestStarted = new Promise(resolve => { itemStarted = resolve; });
  const itemGate = new Promise(resolve => { releaseItem = resolve; });
  await page.route('**/api/finance/items', async route => {
    if (route.request().method() === 'POST') { itemStarted(); await itemGate; }
    await route.continue();
  });
  const itemResponsePromise = page.waitForResponse(response => response.url().endsWith('/api/finance/items') && response.request().method() === 'POST');
  await modal.getByRole('button', { name: 'Tạo mới' }).click();
  await itemRequestStarted;
  const pendingItemSave = modal.getByRole('button', { name: /Đang lưu/ });
  await pendingItemSave.locator('.button-spinner').waitFor();
  assert.equal(await pendingItemSave.isDisabled(), true);
  await capture('06-first-item-saving.png', false);
  releaseItem();
  const itemResponse = await itemResponsePromise;
  assert.equal(itemResponse.status(), 201);
  const createdItem = (await itemResponse.json()).data;
  await page.unroute('**/api/finance/items');
  const itemRow = () => page.locator('#screen tbody tr').filter({ hasText: 'QA-ITEM-001' });
  await itemRow().waitFor();
  assert.equal(createdItem.category_id, createdCategory.id);
  assert.equal(createdItem.unit, 'cái');
  assert.equal(createdItem.branch, selectedBranchName, 'inventory item is saved to the selected branch');
  await capture('07-first-item-created.png');

  await page.getByRole('tab', { name: 'Phiếu nhập kho', exact: true }).click();
  await page.locator('#add-finance-item-inbound').click();
  modal = page.locator('.modal').last();
  assert.equal(await modal.locator('[name=branch]').inputValue(), selectedBranchName, 'stock intake defaults to the selected branch');
  await modal.locator('[name=voucher_date]').fill(new Date().toISOString().slice(0, 10));
  await modal.locator('[name=reason]').fill('Nhập bổ sung QA');
  await modal.locator('[name=item_id]').selectOption(String(createdItem.id));
  await modal.locator('[name=quantity]').fill('2');
  await modal.locator('[name=unit_price]').fill('12000');
  await capture('12-stock-intake-branch-default.png');
  let releaseInbound;
  let inboundStarted;
  const inboundRequestStarted = new Promise(resolve => { inboundStarted = resolve; });
  const inboundGate = new Promise(resolve => { releaseInbound = resolve; });
  await page.route('**/api/finance/item-inbounds', async route => {
    if (route.request().method() === 'POST') { inboundStarted(); await inboundGate; }
    await route.continue();
  });
  const inboundResponsePromise = page.waitForResponse(response => response.url().endsWith('/api/finance/item-inbounds') && response.request().method() === 'POST');
  await modal.getByRole('button', { name: 'Lưu' }).click();
  await inboundRequestStarted;
  const pendingInboundSave = modal.getByRole('button', { name: /Đang lưu/ });
  await pendingInboundSave.locator('.button-spinner').waitFor();
  assert.equal(await pendingInboundSave.isDisabled(), true, 'inbound save prevents duplicate submissions');
  await capture('14-stock-intake-saving.png', false);
  releaseInbound();
  const inboundResponse = await inboundResponsePromise;
  assert.equal(inboundResponse.status(), 201);
  const inboundVoucher = (await inboundResponse.json()).data;
  await page.unroute('**/api/finance/item-inbounds');
  const inboundRow = () => page.locator('#screen tbody tr').filter({ hasText: inboundVoucher.reason }).filter({ hasText: 'Sách kiểm thử danh mục' });
  await inboundRow().waitFor();
  await capture('15-stock-intake-created.png');
  const waitForInboundFilter = () => page.waitForResponse(response => new URL(response.url()).pathname === '/api/finance/item-inbounds' && response.request().method() === 'GET');
  let filterResponse = waitForInboundFilter();
  await page.locator('#finance-voucher-query').fill(createdItem.fullname);
  assert.equal((await filterResponse).status(), 200);
  filterResponse = waitForInboundFilter();
  await page.locator('#finance-voucher-creator').selectOption(String(inboundVoucher.created_by));
  assert.equal((await filterResponse).status(), 200);
  filterResponse = waitForInboundFilter();
  await page.locator('#finance-voucher-reason').selectOption('Nhập bổ sung QA');
  assert.equal((await filterResponse).status(), 200);
  filterResponse = waitForInboundFilter();
  await page.locator('#finance-voucher-date-from').fill(inboundVoucher.voucher_date);
  assert.equal((await filterResponse).status(), 200);
  filterResponse = waitForInboundFilter();
  await page.locator('#finance-voucher-date-to').fill(inboundVoucher.voucher_date);
  assert.equal((await filterResponse).status(), 200);
  filterResponse = waitForInboundFilter();
  await page.locator('#finance-voucher-date').fill(inboundVoucher.voucher_date);
  assert.equal((await filterResponse).status(), 200);
  await inboundRow().waitFor();
  assert.equal(await page.locator('#screen tbody tr').count(), 1, 'inbound filters narrow results by item name, creator, reason and all date controls');
  await capture('27-stock-intake-filtered.png');
  await page.getByRole('tab', { name: 'Vật phẩm', exact: true }).click();
  await page.getByRole('tab', { name: 'Phiếu nhập kho', exact: true }).click();
  await inboundRow().waitFor();
  assert.equal(await page.locator('#screen tbody tr').count(), 1, 'reopening the voucher tab restores its unfiltered list');
  await capture('28-stock-intake-reset.png');
  await page.getByRole('tab', { name: 'Vật phẩm', exact: true }).click();
  await itemRow().waitFor();
  assert.equal((await itemRow().locator('td').nth(7).innerText()).trim(), '5', 'inbound changes on-hand stock');

  await page.getByRole('tab', { name: 'Phiếu nhập kho', exact: true }).click();
  await inboundRow().getByRole('button', { name: 'Sửa' }).click();
  modal = page.locator('.modal').last();
  await modal.getByRole('heading', { name: 'Cập nhật phiếu nhập kho' }).waitFor();
  assert.equal(await modal.locator('[name=quantity]').inputValue(), '2');
  await modal.locator('[name=quantity]').fill('3');
  await capture('20-stock-intake-edit-form.png');
  let releaseInboundUpdate;
  let inboundUpdateStarted;
  const inboundUpdateRequestStarted = new Promise(resolve => { inboundUpdateStarted = resolve; });
  const inboundUpdateGate = new Promise(resolve => { releaseInboundUpdate = resolve; });
  await page.route('**/api/finance/item-inbounds/*', async route => {
    if (route.request().method() === 'POST') { inboundUpdateStarted(); await inboundUpdateGate; }
    await route.continue();
  });
  const inboundUpdateResponsePromise = page.waitForResponse(response => response.url().endsWith(`/api/finance/item-inbounds/${inboundVoucher.id}`) && response.request().method() === 'POST');
  await modal.getByRole('button', { name: 'Lưu' }).click();
  await inboundUpdateRequestStarted;
  const pendingInboundUpdate = modal.getByRole('button', { name: /Đang lưu/ });
  await pendingInboundUpdate.locator('.button-spinner').waitFor();
  assert.equal(await pendingInboundUpdate.isDisabled(), true, 'inbound update prevents duplicate submissions');
  await capture('21-stock-intake-edit-saving.png', false);
  releaseInboundUpdate();
  const inboundUpdateResponse = await inboundUpdateResponsePromise;
  assert.equal(inboundUpdateResponse.status(), 200);
  assert.equal((await inboundUpdateResponse.json()).data.quantity, 3);
  await page.unroute('**/api/finance/item-inbounds/*');
  await inboundRow().waitFor();
  await capture('22-stock-intake-edited.png');
  await page.getByRole('tab', { name: 'Vật phẩm', exact: true }).click();
  await itemRow().waitFor();
  assert.equal((await itemRow().locator('td').nth(7).innerText()).trim(), '6', 'inbound quantity edit adjusts stock by the delta');

  await page.getByRole('tab', { name: 'Phiếu nhập kho', exact: true }).click();
  await inboundRow().getByRole('button', { name: 'Xóa' }).click();
  modal = page.locator('.modal').last();
  await modal.getByRole('heading', { name: 'Xóa phiếu nhập kho' }).waitFor();
  assert.match(await modal.innerText(), /số lượng đã nhập sẽ được trừ khỏi tồn kho/i);
  await capture('23-stock-intake-delete-confirmation.png');
  let releaseInboundDelete;
  let inboundDeleteStarted;
  const inboundDeleteRequestStarted = new Promise(resolve => { inboundDeleteStarted = resolve; });
  const inboundDeleteGate = new Promise(resolve => { releaseInboundDelete = resolve; });
  await page.route('**/api/finance/item-inbounds/*', async route => {
    if (route.request().method() === 'DELETE') { inboundDeleteStarted(); await inboundDeleteGate; }
    await route.continue();
  });
  const inboundDeleteResponsePromise = page.waitForResponse(response => response.url().endsWith(`/api/finance/item-inbounds/${inboundVoucher.id}`) && response.request().method() === 'DELETE');
  await modal.getByRole('button', { name: 'Xóa' }).click();
  await inboundDeleteRequestStarted;
  const pendingInboundDelete = modal.getByRole('button', { name: /Đang xóa/ });
  await pendingInboundDelete.locator('.button-spinner').waitFor();
  await capture('24-stock-intake-delete-saving.png', false);
  releaseInboundDelete();
  const inboundDeleteResponse = await inboundDeleteResponsePromise;
  assert.equal(inboundDeleteResponse.status(), 200);
  assert.equal((await inboundDeleteResponse.json()).data.quantity_reversed, 3);
  await page.unroute('**/api/finance/item-inbounds/*');
  await inboundRow().waitFor({ state: 'detached' });
  await capture('25-stock-intake-deleted.png');
  await page.getByRole('tab', { name: 'Vật phẩm', exact: true }).click();
  await itemRow().waitFor();
  assert.equal((await itemRow().locator('td').nth(7).innerText()).trim(), '3', 'deleting an unused inbound voucher reverses its quantity');
  await capture('26-stock-after-intake-delete.png');

  await page.getByRole('tab', { name: 'Phiếu xuất kho', exact: true }).click();
  await page.locator('#add-finance-item-export').click();
  modal = page.locator('.modal').last();
  assert.equal(await modal.locator('[name=branch]').inputValue(), selectedBranchName, 'stock export defaults to the selected branch');
  await capture('13-stock-export-branch-default.png');
  await modal.locator('[name=export_date]').fill(new Date().toISOString().slice(0, 16));
  await modal.locator('[name=reason]').fill('Xuất thử nghiệm QA');
  await modal.locator('[name=customer_name]').fill('Khách kiểm thử');
  await modal.locator('[name=invoice_code]').fill('QA-INV-001');
  await modal.locator('[name=item_id]').selectOption(String(createdItem.id));
  await modal.locator('[name=quantity]').fill('4');
  await modal.locator('[name=unit_price]').fill('50000');
  const rejectedExportPromise = page.waitForResponse(response => response.url().endsWith('/api/finance/item-exports') && response.request().method() === 'POST');
  await modal.getByRole('button', { name: 'Lưu' }).click();
  const rejectedExport = await rejectedExportPromise;
  assert.equal(rejectedExport.status(), 400, 'export over available stock must be rejected');
  await modal.locator('.modal-error').getByText(/tồn kho/i).waitFor();
  const expectedStockConflict = errors.findIndex(error => /Failed to load resource: the server responded with a status of 400 \(Bad Request\)/i.test(error));
  if (expectedStockConflict >= 0) errors.splice(expectedStockConflict, 1);
  await capture('16-stock-export-overstock-rejected.png');
  await modal.locator('[name=quantity]').fill('1');
  let releaseExport;
  let exportStarted;
  const exportRequestStarted = new Promise(resolve => { exportStarted = resolve; });
  const exportGate = new Promise(resolve => { releaseExport = resolve; });
  await page.route('**/api/finance/item-exports', async route => {
    if (route.request().method() === 'POST') { exportStarted(); await exportGate; }
    await route.continue();
  });
  const exportResponsePromise = page.waitForResponse(response => response.url().endsWith('/api/finance/item-exports') && response.request().method() === 'POST');
  await modal.getByRole('button', { name: 'Lưu' }).click();
  await exportRequestStarted;
  const pendingExportSave = modal.getByRole('button', { name: /Đang lưu/ });
  await pendingExportSave.locator('.button-spinner').waitFor();
  assert.equal(await pendingExportSave.isDisabled(), true, 'export save prevents duplicate submissions');
  await capture('17-stock-export-saving.png', false);
  releaseExport();
  const exportResponse = await exportResponsePromise;
  assert.equal(exportResponse.status(), 201);
  const exportVoucher = (await exportResponse.json()).data;
  await page.unroute('**/api/finance/item-exports');
  const exportRow = () => page.locator('#screen tbody tr').filter({ hasText: 'Xuất thử nghiệm QA' }).filter({ hasText: 'Khách kiểm thử' });
  await exportRow().waitFor();
  await capture('18-stock-export-created.png');
  await exportRow().getByRole('button', { name: 'Xem phiếu xuất kho' }).click();
  modal = page.locator('.modal').last();
  await modal.getByRole('heading', { name: 'Chi tiết phiếu xuất kho' }).waitFor();
  assert.match(await modal.innerText(), /Khách kiểm thử/);
  assert.match(await modal.innerText(), /Xuất thử nghiệm QA/);
  await capture('31-stock-export-detail.png');
  await modal.getByRole('button', { name: 'Đóng' }).click();
  await exportRow().getByRole('button', { name: 'In phiếu xuất kho' }).click();
  assert.equal(await page.evaluate(() => window.__printTriggered), true, 'print action opens the browser print flow');
  assert.match(await page.locator('#finance-bill-print').evaluate(node => node.textContent), /Sách kiểm thử danh mục/);
  await page.locator('#finance-bill-print').evaluate(node => node.remove());
  const waitForExportFilter = () => page.waitForResponse(response => new URL(response.url()).pathname === '/api/finance/item-exports' && response.request().method() === 'GET');
  filterResponse = waitForExportFilter();
  await page.locator('#finance-voucher-query').fill(exportVoucher.export_code);
  assert.equal((await filterResponse).status(), 200);
  filterResponse = waitForExportFilter();
  await page.locator('#finance-voucher-customer').fill('Khách kiểm thử');
  assert.equal((await filterResponse).status(), 200);
  filterResponse = waitForExportFilter();
  await page.locator('#finance-voucher-status').selectOption('Đã xuất kho');
  assert.equal((await filterResponse).status(), 200);
  filterResponse = waitForExportFilter();
  await page.locator('#finance-voucher-reason').selectOption('Xuất thử nghiệm QA');
  assert.equal((await filterResponse).status(), 200);
  const exportDate = exportVoucher.export_date.slice(0, 10);
  filterResponse = waitForExportFilter();
  await page.locator('#finance-voucher-date-from').fill(exportDate);
  assert.equal((await filterResponse).status(), 200);
  filterResponse = waitForExportFilter();
  await page.locator('#finance-voucher-date-to').fill(exportDate);
  assert.equal((await filterResponse).status(), 200);
  await exportRow().waitFor();
  assert.equal(await page.locator('#screen tbody tr').count(), 1, 'export filters narrow results by text, customer, status, reason and date');
  await capture('29-stock-export-filtered.png');

  await page.getByRole('tab', { name: 'Vật phẩm', exact: true }).click();
  await page.reload({ waitUntil: 'networkidle' });
  await itemRow().getByRole('button', { name: 'Sửa' }).waitFor();
  assert.equal((await itemRow().locator('td').nth(7).innerText()).trim(), '2', 'outbound changes on-hand stock and persists after reload');
  await capture('19-stock-balance-after-reload.png');

  await page.getByRole('tab', { name: 'Danh mục vật phẩm', exact: true }).click();
  await categoryRow().getByRole('button', { name: 'Sửa' }).click();
  modal = page.locator('.modal').last();
  await modal.getByRole('heading', { name: 'Sửa danh mục vật phẩm' }).waitFor();
  await modal.locator('[name=name]').fill('Danh mục QA đã sửa');
  await capture('08-category-edit-form.png');
  await modal.getByRole('button', { name: 'Lưu' }).click();
  const renamedCategoryRow = page.locator('#screen tbody tr').filter({ hasText: 'Danh mục QA đã sửa' });
  await renamedCategoryRow.waitFor();
  await page.getByRole('tab', { name: 'Vật phẩm', exact: true }).click();
  await page.locator('#screen tbody tr').filter({ hasText: 'Danh mục QA đã sửa' }).waitFor();
  await capture('09-category-rename-reflects-on-item.png');

  await page.getByRole('tab', { name: 'Danh mục vật phẩm', exact: true }).click();
  page.once('dialog', dialog => dialog.accept());
  const blockedDelete = page.waitForResponse(response => response.url().includes(`/api/finance/item-categories/${createdCategory.id}`) && response.request().method() === 'DELETE');
  await renamedCategoryRow.getByRole('button', { name: 'Xóa' }).click();
  const blockedDeleteResponse = await blockedDelete;
  assert.equal(blockedDeleteResponse.status(), 409, 'used categories cannot be deleted while inventory references them');
  assert.match(await page.locator('#toast').innerText(), /đang được vật phẩm sử dụng/i);
  const expectedConflictConsoleError = errors.indexOf('Failed to load resource: the server responded with a status of 409 (Conflict)');
  if (expectedConflictConsoleError >= 0) errors.splice(expectedConflictConsoleError, 1);
  await capture('10-category-delete-protected.png');

  await page.locator('#add-finance-item-category').click();
  modal = page.locator('.modal').last();
  await modal.locator('[name=name]').fill('Danh mục QA chưa dùng');
  await modal.locator('[name=branch]').selectOption(branchValue);
  const unusedResponsePromise = page.waitForResponse(response => response.url().endsWith('/api/finance/item-categories') && response.request().method() === 'POST');
  await modal.getByRole('button', { name: 'Lưu' }).click();
  const unusedResponse = await unusedResponsePromise;
  assert.equal(unusedResponse.status(), 201);
  const unusedCategory = (await unusedResponse.json()).data;
  const unusedRow = page.locator('#screen tbody tr').filter({ hasText: 'Danh mục QA chưa dùng' });
  await unusedRow.waitFor();
  page.once('dialog', dialog => dialog.accept());
  const deleteResponsePromise = page.waitForResponse(response => response.url().endsWith(`/api/finance/item-categories/${unusedCategory.id}`) && response.request().method() === 'DELETE');
  await unusedRow.getByRole('button', { name: 'Xóa' }).click();
  const deleted = await deleteResponsePromise;
  assert.equal(deleted.status(), 200);
  await unusedRow.waitFor({ state: 'detached' });
  await capture('11-unused-category-deleted.png');
  assert.deepEqual(errors, [], `browser errors: ${errors.join('; ')}`);
  console.log(JSON.stringify({ status: 'PASS', route: '/finance/category + /finance/item', checks: ['empty category first action', 'selected-branch defaults for category, item and stock forms', 'category create/loading', 'first-item usable unit/category defaults', 'item create/loading/reload', 'inbound create/loading/listing/stock increase', 'inbound item-name/creator/reason/date-range/exact-date filters and reset by reopening tab', 'inbound edit/loading/delta adjustment', 'inbound delete confirmation/loading/reversal', 'outbound text/customer/status/reason/date filters', 'outbound detail and print actions', 'outbound overstock rejection and error feedback', 'outbound save/loading/listing/stock decrease after reload', 'category edit updates linked item', 'delete protection', 'unused category delete'], screenshots: ['01-empty-category-screen.png','02-category-create-form.png','03-category-saving.png','04-category-created.png','05-first-item-form.png','06-first-item-saving.png','07-first-item-created.png','08-category-edit-form.png','09-category-rename-reflects-on-item.png','10-category-delete-protected.png','11-unused-category-deleted.png','12-stock-intake-branch-default.png','13-stock-export-branch-default.png','14-stock-intake-saving.png','15-stock-intake-created.png','16-stock-export-overstock-rejected.png','17-stock-export-saving.png','18-stock-export-created.png','19-stock-balance-after-reload.png','20-stock-intake-edit-form.png','21-stock-intake-edit-saving.png','22-stock-intake-edited.png','23-stock-intake-delete-confirmation.png','24-stock-intake-delete-saving.png','25-stock-intake-deleted.png','26-stock-after-intake-delete.png','27-stock-intake-filtered.png','28-stock-intake-reset.png','29-stock-export-filtered.png','31-stock-export-detail.png'] }));
} finally {
  await browser?.close();
  if (server.exitCode === null) {
    server.kill('SIGTERM');
    await new Promise(resolve => server.once('exit', resolve));
  }
  rmSync(dir, { recursive: true, force: true });
}
