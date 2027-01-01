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
const dir = mkdtempSync(join(tmpdir(), 'center-edu-crm-customer-loading-'));
const password = randomBytes(32).toString('base64url');
const captureDir = process.env.CENTER_EDU_VISUAL_CAPTURE_DIR;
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
const pageErrors = [];
const captureLoading = async (page, name) => {
  if (!captureDir) return;
  mkdirSync(captureDir, { recursive: true });
  await page.screenshot({ path: join(captureDir, name), fullPage: true });
};
const waitForIntercept = async (promise, action) => {
  let timer;
  try {
    await Promise.race([
      promise,
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(`Timed out waiting for ${action} request interception`)), 10000);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
};

try {
  let ready = false;
  for (let attempt = 0; attempt < 100; attempt += 1) {
    if (server.exitCode !== null) throw new Error(`Server exited: ${serverOutput}`);
    try {
      if ((await fetch(base)).status === 200) { ready = true; break; }
    } catch { /* server is starting */ }
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  if (!ready) throw new Error(`Server did not start: ${serverOutput}`);

  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  page.setDefaultTimeout(10000);
  page.on('pageerror', error => pageErrors.push(error.message));
  await page.goto(base);
  await page.locator('[name=login]').fill('admin');
  await page.locator('[name=password]').fill(password);
  await page.locator('button[type=submit]').click();
  await page.locator('#main-view:not([hidden])').waitFor();

  const customer = await page.evaluate(async () => {
    const branch = (await window.CenterEdu.api('/api/branch-manager/branches', { method: 'POST', body: {
      code: `QA-CRM-LOADING-${Date.now()}`, name: 'QA CRM loading branch',
    } })).data;
    const sale = (await window.CenterEdu.api('/api/staff', { method: 'POST', body: {
      fullname: 'QA Sale', username: `qa_sale_${Date.now()}`, email: `qa_sale_${Date.now()}@example.test`,
      password: 'CustomerViewsQA123', branch_id: branch.id, roles: ['Nhân viên sale'],
    } })).data;
    return (await window.CenterEdu.api('/api/potential-customers', { method: 'POST', body: {
      full_name: 'QA CRM loading linked customer', phone: '0000000000', sale_owner_user_id: sale.id, branch_id: branch.id,
    } })).data;
  });

  await page.goto(`${base}/crm/customer/raw`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Tạo khách hàng', exact: true }).click();
  const createDialog = page.locator('.crm-customer-modal');
  await createDialog.waitFor();
  await createDialog.locator('[name=customer_code]').fill(`QA-CRM-LOADING-${Date.now()}`);
  await createDialog.locator('[name=full_name]').fill('QA CRM raw loading');
  await createDialog.locator('[name=source]').fill('QA synthetic source');
  await createDialog.locator('[name=sale_owner]').fill('QA Sale');
  let releaseRawCreate;
  let rawCreateIntercepted;
  const rawCreateInterceptedPromise = new Promise(resolve => { rawCreateIntercepted = resolve; });
  let rawCreateRequests = 0;
  await page.route('**/api/generated/screens', async route => {
    if (route.request().method() !== 'POST') return route.continue();
    rawCreateRequests += 1;
    rawCreateIntercepted();
    await new Promise(resolve => { releaseRawCreate = resolve; });
    await route.continue();
  });
  await createDialog.locator('[type=submit]').click();
  const rawCreateSave = createDialog.locator('[type=submit]');
  await rawCreateSave.waitFor();
  await waitForIntercept(rawCreateInterceptedPromise, 'raw customer create');
  await page.waitForFunction(() => {
    const button = document.querySelector('.crm-customer-modal [type=submit]');
    return button?.disabled && button.classList.contains('is-loading') && button.getAttribute('aria-busy') === 'true';
  });
  assert.match(await rawCreateSave.innerText(), /Đang lưu/);
  assert.equal(await rawCreateSave.locator('.button-spinner').count(), 1);
  const pendingButtonStyle = await rawCreateSave.evaluate(button => ({
    background: getComputedStyle(button).backgroundColor,
    color: getComputedStyle(button).color,
  }));
  assert.deepEqual(pendingButtonStyle, { background: 'rgb(104, 105, 220)', color: 'rgb(255, 255, 255)' }, 'disabled saving button keeps readable brand contrast');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  assert.equal(await rawCreateSave.locator('.button-spinner').evaluate(spinner => getComputedStyle(spinner).animationName), 'none', 'spinner respects reduced-motion preference');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  assert.equal(await createDialog.locator('form').getAttribute('aria-busy'), 'true');
  assert.equal(await createDialog.locator('[data-close]').isDisabled(), true, 'cancel is disabled while the create request is pending');
  await captureLoading(page, '01-raw-customer-saving.png');
  await createDialog.locator('form').evaluate(form => form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
  assert.equal(rawCreateRequests, 1, 'a repeated submit is ignored while raw customer creation is pending');
  releaseRawCreate();
  await createDialog.waitFor({ state: 'detached' });
  await page.unroute('**/api/generated/screens');
  let rawRow = page.locator('#screen tbody tr').filter({ hasText: 'QA CRM raw loading' });
  await rawRow.waitFor();

  await rawRow.getByRole('button', { name: 'Sửa' }).click();
  const editDialog = page.locator('.crm-customer-modal');
  await editDialog.waitFor();
  await editDialog.locator('[name=full_name]').fill('QA CRM raw loading updated');
  let releaseRawEdit;
  let rawEditIntercepted;
  const rawEditInterceptedPromise = new Promise(resolve => { rawEditIntercepted = resolve; });
  await page.route('**/api/generated/screens/*', async route => {
    if (route.request().method() !== 'POST') return route.continue();
    rawEditIntercepted();
    await new Promise(resolve => { releaseRawEdit = resolve; });
    await route.continue();
  });
  await editDialog.locator('[type=submit]').click();
  const rawEditSave = editDialog.locator('[type=submit]');
  await waitForIntercept(rawEditInterceptedPromise, 'raw customer edit');
  await page.waitForFunction(() => {
    const button = document.querySelector('.crm-customer-modal [type=submit]');
    return button?.disabled && button.classList.contains('is-loading') && button.getAttribute('aria-busy') === 'true';
  });
  assert.match(await rawEditSave.innerText(), /Đang lưu/);
  assert.equal(await rawEditSave.locator('.button-spinner').count(), 1);
  releaseRawEdit();
  await editDialog.waitFor({ state: 'detached' });
  await page.unroute('**/api/generated/screens/*');
  rawRow = page.locator('#screen tbody tr').filter({ hasText: 'QA CRM raw loading updated' });
  await rawRow.waitFor();

  await page.getByRole('button', { name: 'Chuyển khách hàng', exact: true }).click();
  const transferDialog = page.getByRole('dialog', { name: 'Chuyển khách hàng' });
  await transferDialog.waitFor();
  await transferDialog.locator('[data-transfer-destination]').selectOption('sale');
  await transferDialog.locator('[data-transfer-source]').selectOption(String(await rawRow.getAttribute('data-id')));
  await transferDialog.locator('[data-transfer-add]').click();
  await transferDialog.locator('[name=sale_owner]').selectOption({ label: 'QA Sale' });
  let releaseTransfer;
  let transferIntercepted;
  const transferInterceptedPromise = new Promise(resolve => { transferIntercepted = resolve; });
  let transferRequests = 0;
  await page.route('**/api/generated/screens/*', async route => {
    if (route.request().method() !== 'POST') return route.continue();
    transferRequests += 1;
    transferIntercepted();
    await new Promise(resolve => { releaseTransfer = resolve; });
    await route.continue();
  });
  await transferDialog.locator('[data-transfer-save]').click();
  const transferSave = transferDialog.locator('[data-transfer-save]');
  await waitForIntercept(transferInterceptedPromise, 'raw customer transfer');
  await page.waitForFunction(() => {
    const button = document.querySelector('.crm-customer-modal [data-transfer-save]');
    return button?.disabled && button.classList.contains('is-loading') && button.getAttribute('aria-busy') === 'true';
  });
  assert.match(await transferSave.innerText(), /Đang chuyển/);
  assert.equal(await transferDialog.locator('form').getAttribute('aria-busy'), 'true');
  await captureLoading(page, '03-raw-customer-transferring.png');
  await transferDialog.locator('form').evaluate(form => form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
  assert.equal(transferRequests, 1, 'repeated submit does not duplicate a raw-customer transfer');
  releaseTransfer();
  await transferDialog.waitFor({ state: 'detached' });
  await page.unroute('**/api/generated/screens/*');
  rawRow = page.locator('#screen tbody tr').filter({ hasText: 'QA CRM raw loading updated' });
  await rawRow.getByText('QA Sale', { exact: true }).waitFor();

  await rawRow.locator('[data-select-row]').check();
  let releaseBulkDelete;
  let bulkDeleteIntercepted;
  const bulkDeleteInterceptedPromise = new Promise(resolve => { bulkDeleteIntercepted = resolve; });
  let bulkDeleteRequests = 0;
  await page.route('**/api/generated/screens/*', async route => {
    if (route.request().method() !== 'DELETE') return route.continue();
    bulkDeleteRequests += 1;
    bulkDeleteIntercepted();
    await new Promise(resolve => { releaseBulkDelete = resolve; });
    await route.continue();
  });
  page.once('dialog', dialog => dialog.accept());
  await page.locator('[data-delete-selected]').click();
  const bulkDelete = page.locator('[data-delete-selected]');
  await waitForIntercept(bulkDeleteInterceptedPromise, 'raw customer bulk delete');
  await page.waitForFunction(() => {
    const button = document.querySelector('[data-delete-selected]');
    return button?.disabled && button.classList.contains('is-loading') && button.getAttribute('aria-busy') === 'true';
  });
  assert.match(await bulkDelete.innerText(), /Đang xóa/);
  assert.equal(await page.locator('.crm-customer-view').getAttribute('aria-busy'), 'true');
  await captureLoading(page, '04-raw-customers-bulk-deleting.png');
  await bulkDelete.evaluate(button => button.dispatchEvent(new MouseEvent('click', { bubbles: true })));
  assert.equal(bulkDeleteRequests, 1, 'repeated click does not duplicate a bulk delete');
  releaseBulkDelete();
  await rawRow.waitFor({ state: 'detached' });
  await page.unroute('**/api/generated/screens/*');

  let releaseImport;
  let importIntercepted;
  const importInterceptedPromise = new Promise(resolve => { importIntercepted = resolve; });
  let importRequests = 0;
  await page.route('**/api/generated/screens', async route => {
    if (route.request().method() !== 'POST') return route.continue();
    importRequests += 1;
    importIntercepted();
    await new Promise(resolve => { releaseImport = resolve; });
    await route.continue();
  });
  await page.locator('[data-file]').setInputFiles({
    name: 'qa-crm-import.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('Họ và tên,Nhân viên sale\nQA CRM imported raw,QA Sale\n'),
  });
  await waitForIntercept(importInterceptedPromise, 'raw customer import');
  const importButton = page.locator('[data-upload]');
  await page.waitForFunction(() => {
    const button = document.querySelector('[data-upload]');
    return button?.disabled && button.classList.contains('is-loading') && button.getAttribute('aria-busy') === 'true';
  });
  assert.match(await importButton.innerText(), /Đang nhập/);
  assert.equal(await page.locator('.crm-customer-view').getAttribute('aria-busy'), 'true');
  await captureLoading(page, '05-raw-customer-importing.png');
  await page.locator('[data-file]').setInputFiles({
    name: 'qa-crm-import-duplicate.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('Họ và tên,Nhân viên sale\nQA CRM duplicate attempt,QA Sale\n'),
  });
  assert.equal(importRequests, 1, 'disabled file input and import guard prevent an overlapping upload');
  releaseImport();
  const importedRow = page.locator('#screen tbody tr').filter({ hasText: 'QA CRM imported raw' });
  await importedRow.waitFor();
  await page.unroute('**/api/generated/screens');

  let releaseSingleDelete;
  let singleDeleteIntercepted;
  const singleDeleteInterceptedPromise = new Promise(resolve => { singleDeleteIntercepted = resolve; });
  let singleDeleteRequests = 0;
  await page.route('**/api/generated/screens/*', async route => {
    if (route.request().method() !== 'DELETE') return route.continue();
    singleDeleteRequests += 1;
    singleDeleteIntercepted();
    await new Promise(resolve => { releaseSingleDelete = resolve; });
    await route.continue();
  });
  page.once('dialog', dialog => dialog.accept());
  await importedRow.locator('[data-delete]').click();
  const singleDelete = importedRow.locator('[data-delete]');
  await waitForIntercept(singleDeleteInterceptedPromise, 'raw customer delete');
  await page.waitForFunction(() => {
    const button = document.querySelector('[data-delete]');
    return button?.disabled && button.classList.contains('is-loading') && button.getAttribute('aria-busy') === 'true';
  });
  assert.match(await singleDelete.innerText(), /Đang xóa/);
  await captureLoading(page, '06-raw-customer-deleting.png');
  await singleDelete.evaluate(button => button.dispatchEvent(new MouseEvent('click', { bubbles: true })));
  assert.equal(singleDeleteRequests, 1, 'repeated click does not duplicate an individual delete');
  releaseSingleDelete();
  await importedRow.waitFor({ state: 'detached' });
  await page.unroute('**/api/generated/screens/*');

  await page.getByRole('tab', { name: 'Lịch sử chăm sóc' }).click();
  await page.getByRole('button', { name: 'Tạo lịch sử chăm sóc', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Tạo lịch sử chăm sóc', exact: true }).click();
  const historyDialog = page.locator('.crm-customer-modal');
  await historyDialog.waitFor();
  await historyDialog.locator('[name=id]').selectOption(String(customer.id));
  await historyDialog.locator('[name=note]').fill('QA CRM busy indicator and duplicate prevention');
  let releaseHistory;
  let historyIntercepted;
  const historyInterceptedPromise = new Promise(resolve => { historyIntercepted = resolve; });
  let historyRequests = 0;
  await page.route('**/api/potential-customers/*/followups', async route => {
    if (route.request().method() !== 'POST') return route.continue();
    historyRequests += 1;
    historyIntercepted();
    await new Promise(resolve => { releaseHistory = resolve; });
    await route.continue();
  });
  await historyDialog.locator('[type=submit]').click();
  const historySave = historyDialog.locator('[type=submit]');
  await waitForIntercept(historyInterceptedPromise, 'care history create');
  await page.waitForFunction(() => {
    const button = document.querySelector('.crm-customer-modal [type=submit]');
    return button?.disabled && button.classList.contains('is-loading') && button.getAttribute('aria-busy') === 'true';
  });
  assert.match(await historySave.innerText(), /Đang lưu/);
  assert.equal(await historySave.locator('.button-spinner').count(), 1);
  assert.equal(await historyDialog.locator('form').getAttribute('aria-busy'), 'true');
  assert.equal(await historyDialog.locator('[data-close]').isDisabled(), true, 'cancel is disabled while the care-history request is pending');
  await captureLoading(page, '02-care-history-saving.png');
  await historyDialog.locator('form').evaluate(form => form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
  assert.equal(historyRequests, 1, 'a repeated submit is ignored while care history is pending');
  releaseHistory();
  await historyDialog.waitFor({ state: 'detached' });
  await page.unroute('**/api/potential-customers/*/followups');
  await page.getByText('QA CRM busy indicator and duplicate prevention', { exact: true }).waitFor();
  await page.reload({ waitUntil: 'networkidle' });
  await page.getByText('QA CRM busy indicator and duplicate prevention', { exact: true }).waitFor();
  const followupCount = await page.evaluate(async id => (await window.CenterEdu.api(`/api/potential-customers/${id}`)).data.followups
    .filter(item => item.note === 'QA CRM busy indicator and duplicate prevention').length, customer.id);
  assert.equal(followupCount, 1, 'only one care-history item was saved after repeated submit');

  await page.getByRole('button', { name: 'Tạo lịch sử chăm sóc', exact: true }).click();
  const failedDialog = page.locator('.crm-customer-modal');
  await failedDialog.waitFor();
  await failedDialog.locator('[name=id]').selectOption(String(customer.id));
  await failedDialog.locator('[name=note]').fill('QA expected failure, no record saved');
  await page.route('**/api/potential-customers/*/followups', async route => {
    if (route.request().method() !== 'POST') return route.continue();
    await route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ ok: false, error: { message: 'QA simulated save failure' } }) });
  });
  await failedDialog.locator('[type=submit]').click();
  await failedDialog.getByRole('alert').filter({ hasText: 'QA simulated save failure' }).waitFor();
  const recoveredSave = failedDialog.locator('[type=submit]');
  assert.equal(await recoveredSave.isEnabled(), true, 'failed save re-enables retry');
  assert.equal(await recoveredSave.getAttribute('aria-busy'), null);
  assert.equal(await recoveredSave.locator('.button-spinner').count(), 0);
  assert.equal(await failedDialog.locator('[data-close]').isEnabled(), true, 'failure restores the cancel action');
  assert.equal(await failedDialog.locator('form').getAttribute('aria-busy'), null);
  await page.setViewportSize({ width: 390, height: 844 });
  const mobileLayout = await page.evaluate(() => ({
    overflow: document.documentElement.scrollWidth - innerWidth,
    dialog: document.querySelector('.crm-customer-modal').getBoundingClientRect().toJSON(),
  }));
  assert.ok(mobileLayout.overflow <= 1, `history modal overflows at 390 px: ${JSON.stringify(mobileLayout)}`);
  assert.ok(mobileLayout.dialog.left >= 0 && mobileLayout.dialog.right <= 390, `history modal exceeds the mobile viewport: ${JSON.stringify(mobileLayout)}`);
  await failedDialog.locator('[data-close]').click();

  await page.evaluate(() => navigate('/crm/pending_enrollment/index'));
  await page.locator('#screen .w3-add').click();
  const w3CreateDialog = page.locator('.modal-backdrop').last();
  await w3CreateDialog.waitFor();
  const w3CreateField = w3CreateDialog.locator('form input:not([type="submit"])').first();
  const w3FieldName = await w3CreateField.getAttribute('name');
  await w3CreateField.fill('QA W3 pending state');
  await w3CreateDialog.locator('[name=center_name]').fill('QA branch');
  await w3CreateDialog.locator('[name=created_by]').fill('QA admin');
  await w3CreateDialog.locator('[name=status]').selectOption({ index: 1 });
  let w3CreateRequests = 0;
  let releaseW3Create;
  let w3CreateIntercepted;
  const w3CreateInterceptedPromise = new Promise(resolve => { w3CreateIntercepted = resolve; });
  await page.route('**/api/generated/screens', async route => {
    if (route.request().method() !== 'POST') return route.continue();
    w3CreateRequests += 1;
    if (w3CreateRequests === 1) {
      return route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: { message: 'QA simulated W3 save failure' } }) });
    }
    w3CreateIntercepted();
    await new Promise(resolve => { releaseW3Create = resolve; });
    await route.continue();
  });
  await w3CreateDialog.locator('[type=submit]').click();
  await w3CreateDialog.getByRole('alert').filter({ hasText: 'QA simulated W3 save failure' }).waitFor();
  const w3CreateSave = w3CreateDialog.locator('[type=submit]');
  assert.equal(await w3CreateSave.isEnabled(), true, 'W3 create re-enables after a failed request');
  assert.equal(await w3CreateSave.getAttribute('aria-busy'), null);
  assert.equal(await w3CreateField.isEnabled(), true);
  assert.equal(await w3CreateDialog.locator('form').getAttribute('data-local-request-feedback'), null, 'failed request restores the local-feedback marker');
  await w3CreateSave.click();
  await waitForIntercept(w3CreateInterceptedPromise, 'generic screen create');
  await page.waitForFunction(() => {
    const button = document.querySelector('.modal-backdrop [type="submit"]');
    return button?.disabled && button.classList.contains('is-loading') && button.getAttribute('aria-busy') === 'true';
  });
  assert.match(await w3CreateSave.innerText(), /Đang lưu/);
  assert.equal(await w3CreateDialog.locator('.w3-close').isDisabled(), true, 'W3 create disables cancel while the request is pending');
  assert.equal(await w3CreateDialog.locator('form').getAttribute('data-local-request-feedback'), 'true');
  assert.equal(await page.locator('#request-feedback').isVisible(), false, 'global request feedback stays out of the way when a local modal owns the pending state');
  await captureLoading(page, '07-w3-record-creating.png');
  await w3CreateDialog.locator('form').evaluate(form => form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
  assert.equal(w3CreateRequests, 2, 'a repeated W3 create submit is ignored');
  releaseW3Create();
  await w3CreateDialog.waitFor({ state: 'detached' });
  await page.unroute('**/api/generated/screens');
  const w3Record = await page.evaluate(async ({field, value}) => (await window.CenterEdu.api('/api/generated/screens?route=%2Fcrm%2Fpending_enrollment%2Findex')).data.records.find(record => record.data[field] === value), {field: w3FieldName, value: 'QA W3 pending state'});
  assert.ok(w3Record?.id, 'W3 create persists the submitted record');

  await page.locator(`.w3-edit[data-id="${w3Record.id}"]`).click();
  const w3EditDialog = page.getByRole('dialog', { name: 'Sửa thông tin' });
  await w3EditDialog.waitFor();
  await w3EditDialog.locator(`[name="${w3FieldName}"]`).fill('QA W3 pending state updated');
  let w3EditRequests = 0;
  let releaseW3Edit;
  let w3EditIntercepted;
  const w3EditInterceptedPromise = new Promise(resolve => { w3EditIntercepted = resolve; });
  await page.route('**/api/generated/screens/*', async route => {
    if (route.request().method() !== 'POST') return route.continue();
    w3EditRequests += 1;
    w3EditIntercepted();
    await new Promise(resolve => { releaseW3Edit = resolve; });
    await route.continue();
  });
  await w3EditDialog.locator('[type=submit]').click();
  const w3EditSave = w3EditDialog.locator('[type=submit]');
  await waitForIntercept(w3EditInterceptedPromise, 'generic screen edit');
  await page.waitForFunction(() => {
    const button = document.querySelector('.modal-backdrop [type="submit"]');
    return button?.disabled && button.classList.contains('is-loading') && button.getAttribute('aria-busy') === 'true';
  });
  assert.match(await w3EditSave.innerText(), /Đang lưu/);
  await w3EditDialog.locator('form').evaluate(form => form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
  assert.equal(w3EditRequests, 1, 'a repeated W3 edit submit is ignored');
  await captureLoading(page, '08-w3-record-editing.png');
  releaseW3Edit();
  await w3EditDialog.waitFor({ state: 'detached' });
  await page.unroute('**/api/generated/screens/*');
  let w3RecordData = await page.evaluate(async id => (await window.CenterEdu.api('/api/generated/screens?route=%2Fcrm%2Fpending_enrollment%2Findex')).data.records.find(record => String(record.id) === String(id)), w3Record.id);
  assert.equal(w3RecordData.data[w3FieldName], 'QA W3 pending state updated', 'W3 edit persists the updated record');

  await page.locator(`.w3-delete[data-id="${w3Record.id}"]`).click();
  const w3DeleteDialog = page.getByRole('dialog', { name: 'Xóa bản ghi?' });
  await w3DeleteDialog.waitFor();
  let w3DeleteRequests = 0;
  let releaseW3Delete;
  let w3DeleteIntercepted;
  const w3DeleteInterceptedPromise = new Promise(resolve => { w3DeleteIntercepted = resolve; });
  await page.route('**/api/generated/screens/*', async route => {
    if (route.request().method() !== 'DELETE') return route.continue();
    w3DeleteRequests += 1;
    w3DeleteIntercepted();
    await new Promise(resolve => { releaseW3Delete = resolve; });
    await route.continue();
  });
  const w3DeleteConfirm = w3DeleteDialog.locator('[data-delete-confirm]');
  await w3DeleteConfirm.click();
  await waitForIntercept(w3DeleteInterceptedPromise, 'generic screen delete');
  await page.waitForFunction(() => {
    const button = document.querySelector('.crm-delete-modal [data-delete-confirm]');
    return button?.disabled && button.classList.contains('is-loading') && button.getAttribute('aria-busy') === 'true';
  });
  assert.match(await w3DeleteConfirm.innerText(), /Đang xóa/);
  assert.equal(await w3DeleteDialog.locator('[data-delete-cancel]').isDisabled(), true, 'W3 delete disables cancel while the request is pending');
  assert.equal(await page.locator('#request-feedback').isVisible(), false, 'global request feedback does not cover the pending delete dialog');
  await captureLoading(page, '09-w3-record-deleting.png');
  await w3DeleteConfirm.evaluate(button => button.dispatchEvent(new MouseEvent('click', { bubbles: true })));
  assert.equal(w3DeleteRequests, 1, 'a repeated W3 delete click is ignored');
  releaseW3Delete();
  await w3DeleteDialog.waitFor({ state: 'detached' });
  await page.unroute('**/api/generated/screens/*');
  w3RecordData = await page.evaluate(async () => (await window.CenterEdu.api('/api/generated/screens?route=%2Fcrm%2Fpending_enrollment%2Findex')).data.records);
  assert.equal(w3RecordData.some(record => String(record.id) === String(w3Record.id)), false, 'W3 delete hides the owned test record');
  assert.deepEqual(pageErrors, []);
  console.log('PASS CRM raw and generic W3 CRUD: pending states, duplicate prevention, error recovery, persistence, reduced motion, mobile, zero page errors');
} finally {
  await browser?.close();
  server.kill('SIGTERM');
  await new Promise(resolve => server.once('exit', resolve));
  rmSync(dir, { recursive: true, force: true });
}
