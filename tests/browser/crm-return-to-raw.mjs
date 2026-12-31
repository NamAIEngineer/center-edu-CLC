import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import net from 'node:net';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.CENTER_EDU_TEST_BROWSER_MODULE || '/Users/nam/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const dir = mkdtempSync(join(tmpdir(), 'center-edu-crm-return-'));
const captureDir = process.env.CENTER_EDU_VISUAL_CAPTURE_DIR;
const password = randomBytes(24).toString('base64url');
const salePassword = randomBytes(24).toString('base64url');
const probe = net.createServer();
await new Promise(resolve => probe.listen(0, '127.0.0.1', resolve));
const port = probe.address().port;
await new Promise(resolve => probe.close(resolve));
const base = `http://127.0.0.1:${port}`;
const server = spawn('python3', ['app.py', '--host', '127.0.0.1', '--port', String(port), '--db', join(dir, 'test.sqlite3'), '--production-bootstrap'], {
  cwd: process.cwd(), env: { ...process.env, CENTER_EDU_ADMIN_PASSWORD: password }, stdio: ['ignore', 'pipe', 'pipe'],
});
let serverOutput = '';
server.stdout.on('data', chunk => { serverOutput += String(chunk); });
server.stderr.on('data', chunk => { serverOutput += String(chunk); });
let browser;
const errors = [];
const shot = async (page, name) => {
  if (!captureDir) return;
  mkdirSync(captureDir, { recursive: true });
  await page.screenshot({ path: join(captureDir, name), fullPage: true, animations: 'disabled' });
};
const login = async (page, username, secret) => {
  await page.goto(base);
  await page.locator('[name=login]').fill(username);
  await page.locator('[name=password]').fill(secret);
  await page.locator('button[type=submit]').click();
  await page.locator('#main-view:not([hidden])').waitFor();
};
const lead = async (page, data) => page.evaluate(async data => (await window.CenterEdu.api('/api/potential-customers', { method: 'POST', body: data })).data, data);

try {
  let ready = false;
  for (let attempt = 0; attempt < 100; attempt += 1) {
    if (server.exitCode !== null) throw new Error(`Server exited: ${serverOutput}`);
    try { if ((await fetch(base)).status === 200) { ready = true; break; } } catch { /* startup */ }
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  if (!ready) throw new Error(`Server did not start: ${serverOutput}`);

  browser = await chromium.launch({ headless: true });
  const admin = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  admin.setDefaultTimeout(10000);
  admin.on('pageerror', error => errors.push(error.message));
  admin.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await login(admin, 'admin', password);
  const fixtures = await admin.evaluate(async ({ salePassword }) => {
    const branch = (await window.CenterEdu.api('/api/branch-manager/branches', { method: 'POST', body: {
      code: `CRM-RETURN-${Date.now()}`, name: 'CRM return QA',
    } })).data;
    const secondBranch = (await window.CenterEdu.api('/api/branch-manager/branches', { method: 'POST', body: {
      code: `CRM-RETURN-SECOND-${Date.now()}`, name: 'CRM return second QA',
    } })).data;
    const sale = (await window.CenterEdu.api('/api/staff', { method: 'POST', body: {
      fullname: 'QA Sale Return', username: `qa_return_${Date.now()}`, email: `qa_return_${Date.now()}@example.test`,
      password: salePassword, branch_id: branch.id, roles: ['Nhân viên sale'],
    } })).data;
    return { branchId: branch.id, secondBranchId: secondBranch.id, saleId: sale.id, saleUsername: sale.username };
  }, { salePassword });
  assert.ok(fixtures.saleId);
  await admin.evaluate(() => document.dispatchEvent(new Event('center-edu:branches-changed')));
  await admin.waitForFunction(branchId => [...document.querySelector('#branch-manager-scope select')?.options || []].some(option => option.value === String(branchId)), fixtures.secondBranchId);
  await admin.locator('#branch-manager-scope select').selectOption(String(fixtures.secondBranchId));

  await admin.goto(`${base}/crm/customer/raw`, { waitUntil: 'networkidle' });
  await admin.locator('[data-create]').click();
  const rawCreate = admin.getByRole('dialog', { name: 'Tạo khách hàng thô' });
  const generatedRawCode = await rawCreate.locator('[name=customer_code]').inputValue();
  assert.match(generatedRawCode, /^KH-TIEM-\d{8}-\d{4,}$/, 'new raw customers should show a generated code before save');
  await rawCreate.locator('[name=full_name]').fill('QA direct raw create selected branch');
  await rawCreate.locator('[name=gender]').selectOption('Nữ');
  await rawCreate.locator('[name=date_of_birth]').fill('2012-04-03');
  await rawCreate.locator('[name=identity_code]').fill('QA-RAW-ID-001');
  await rawCreate.locator('[name=phone]').fill('0900007100');
  await rawCreate.locator('[name=email]').fill('raw.profile.qa@example.test');
  await rawCreate.locator('[name=zalo]').fill('qa-raw-zalo');
  await rawCreate.locator('[name=facebook]').fill('qa-raw-facebook');
  await rawCreate.locator('[name=skype]').fill('qa-raw-skype');
  await rawCreate.locator('[name=city]').selectOption('Hà Nội');
  await rawCreate.locator('[name=district]').selectOption('Phường Long Biên');
  await rawCreate.locator('[name=address]').fill('Địa chỉ thử nghiệm trên raw form');
  await rawCreate.locator('[name=birth_place]').fill('Hà Nội');
  await rawCreate.locator('[name=source]').fill('QA website');
  await rawCreate.locator('[name=note]').fill('Synthetic full profile form');
  await rawCreate.evaluate(modal => modal.scrollTo(0, 0));
  await shot(admin, '09-admin-raw-create-full-profile-selected-branch-1440x1000.png');
  let rawCreatePayload;
  await admin.route('**/api/generated/screens', async route => {
    if (route.request().method() === 'POST') rawCreatePayload = route.request().postDataJSON();
    await route.continue();
  });
  await rawCreate.getByRole('button', { name: 'Lưu', exact: true }).click();
  await rawCreate.waitFor({ state: 'detached' });
  await admin.unroute('**/api/generated/screens');
  assert.equal(rawCreatePayload?.route, '/crm/customer/raw');
  assert.equal(rawCreatePayload?.branch_id, fixtures.secondBranchId, 'raw create must send the selected top-level branch');
  assert.equal(rawCreatePayload?.auto_customer_code, true, 'an untouched suggestion must be reserved again when saving');
  assert.equal(rawCreatePayload?.data?.customer_code, generatedRawCode);
  assert.equal(rawCreatePayload?.data?.gender, 'Nữ');
  assert.equal(rawCreatePayload?.data?.identity_code, 'QA-RAW-ID-001');
  assert.equal(rawCreatePayload?.data?.zalo, 'qa-raw-zalo');
  assert.equal(rawCreatePayload?.data?.facebook, 'qa-raw-facebook');
  assert.equal(rawCreatePayload?.data?.skype, 'qa-raw-skype');
  assert.equal(rawCreatePayload?.data?.city, 'Hà Nội');
  assert.equal(rawCreatePayload?.data?.district, 'Phường Long Biên');
  assert.equal(rawCreatePayload?.data?.address, 'Địa chỉ thử nghiệm trên raw form');
  assert.equal(rawCreatePayload?.data?.birth_place, 'Hà Nội');
  await admin.locator('#screen tbody tr').filter({ hasText: 'QA direct raw create selected branch' }).waitFor();
  await admin.reload({ waitUntil: 'networkidle' });
  await admin.locator('#screen tbody tr').filter({ hasText: 'QA direct raw create selected branch' }).waitFor();
  await admin.locator('[data-create]').click();
  const manualCreate = admin.getByRole('dialog', { name: 'Tạo khách hàng thô' });
  await manualCreate.locator('[name=customer_code]').fill('QA-MANUAL-RAW-CODE-001');
  await manualCreate.locator('[name=full_name]').fill('QA manual raw code preserved');
  await manualCreate.locator('[name=source]').fill('QA manual source');
  await shot(admin, '13-admin-raw-manual-code-before-save-1440x1000.png');
  let manualCreatePayload;
  await admin.route('**/api/generated/screens', async route => {
    if (route.request().method() === 'POST') manualCreatePayload = route.request().postDataJSON();
    await route.continue();
  });
  await manualCreate.getByRole('button', { name: 'Lưu', exact: true }).click();
  await manualCreate.waitFor({ state: 'detached' });
  await admin.unroute('**/api/generated/screens');
  assert.equal(manualCreatePayload?.data?.customer_code, 'QA-MANUAL-RAW-CODE-001');
  assert.equal(manualCreatePayload?.auto_customer_code, undefined, 'manual customer codes should not be replaced with an auto-generated value');
  await admin.locator('#screen tbody tr').filter({ hasText: 'QA manual raw code preserved' }).waitFor();

  const rawSearch = admin.locator('.crm-customer-filters input');
  await rawSearch.fill('QA direct raw create selected branch');
  await admin.locator('[data-filter]').click();
  const filteredRawRow = admin.locator('#screen tbody tr').filter({ hasText: 'QA direct raw create selected branch' });
  await filteredRawRow.waitFor();
  assert.equal(await admin.locator('#screen tbody tr').count(), 1, 'raw customer filter should show the matching saved record');
  await shot(admin, '12-admin-raw-saved-record-filtered-1440x1000.png');
  await rawSearch.fill('QA record not present');
  await admin.locator('[data-filter]').click();
  assert.match(await admin.locator('#screen tbody').innerText(), /Không tìm thấy dữ liệu!/);
  await rawSearch.fill('QA direct raw create selected branch');
  await admin.locator('[data-filter]').click();
  await admin.locator('#screen tbody tr').filter({ hasText: 'QA direct raw create selected branch' }).locator('[data-edit]').click();
  const rawEdit = admin.getByRole('dialog', { name: 'Sửa khách hàng thô' });
  await rawEdit.waitFor();
  assert.equal(await rawEdit.locator('[name=customer_code]').inputValue(), generatedRawCode);
  assert.equal(await rawEdit.locator('[name=gender]').inputValue(), 'Nữ');
  assert.equal(await rawEdit.locator('[name=address]').inputValue(), 'Địa chỉ thử nghiệm trên raw form');
  await rawEdit.getByRole('button', { name: 'Hủy', exact: true }).click();

  const adminLead = await lead(admin, {
    full_name: 'QA Admin Return CRM', phone: '0900007101', email: 'admin.return.qa@example.test',
    date_of_birth: '2012-04-03', note: 'Synthetic source note', branch_id: fixtures.branchId,
    sale_owner_user_id: fixtures.saleId, source: 'QA form', source_type: 'QA website',
  });
  await admin.evaluate(async id => {
    await window.CenterEdu.api(`/api/potential-customers/${id}/followups`, { method: 'POST', body: {
      action_type: 'CALL', outcome: 'Chưa quyết định', note: 'QA care history retained',
    } });
  }, adminLead.id);

  await admin.goto(`${base}/crm/potential/index`, { waitUntil: 'networkidle' });
  const adminRow = admin.locator('#screen tbody tr').filter({ hasText: adminLead.full_name }).first();
  await adminRow.waitFor();
  await adminRow.locator('.potential-action-inline').click();
  const menu = admin.getByRole('menu', { name: `Thao tác với ${adminLead.full_name}` });
  await menu.getByRole('menuitem', { name: 'Từ bỏ khách', exact: true }).click();
  const dialog = admin.getByRole('dialog', { name: 'Từ bỏ khách hàng tiềm năng?' });
  await dialog.waitFor();
  assert.match(await dialog.innerText(), /lịch sử chăm sóc được giữ nguyên/i);
  await shot(admin, '01-admin-return-confirmation-1440x1000.png');
  await dialog.getByRole('button', { name: 'Hủy', exact: true }).click();
  await dialog.waitFor({ state: 'detached' });
  assert.equal((await admin.evaluate(async id => (await window.CenterEdu.api('/api/potential-customers')).data.some(row => row.id === id), adminLead.id)), true, 'cancel keeps the active prospect');

  await adminRow.locator('.potential-action-inline').click();
  await admin.getByRole('menuitem', { name: 'Từ bỏ khách', exact: true }).click();
  const confirm = admin.getByRole('dialog', { name: 'Từ bỏ khách hàng tiềm năng?' });
  await confirm.locator('[name=note]').fill('Khách xin để lại liên hệ sau');
  await shot(admin, '02-admin-return-note-entered-1440x1000.png');
  let releaseReturn;
  let interceptedResolve;
  const intercepted = new Promise(resolve => { interceptedResolve = resolve; });
  let returnRequests = 0;
  await admin.route('**/api/potential-customers/*/return-to-raw', async route => {
    if (route.request().method() !== 'POST') return route.continue();
    returnRequests += 1;
    interceptedResolve();
    await new Promise(resolve => { releaseReturn = resolve; });
    await route.continue();
  });
  await confirm.getByRole('button', { name: 'Trả về', exact: true }).click();
  await intercepted;
  const saveButton = confirm.getByRole('button', { name: 'Đang trả về…', exact: true });
  assert.equal(await saveButton.isDisabled(), true);
  assert.equal(await saveButton.locator('.button-spinner').count(), 1);
  assert.equal(await confirm.getByRole('button', { name: 'Hủy', exact: true }).isDisabled(), true);
  await shot(admin, '03-admin-return-saving-1440x1000.png');
  await confirm.locator('form').evaluate(form => form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
  assert.equal(returnRequests, 1, 'a repeated submit does not create a second return request');
  releaseReturn();
  await admin.waitForURL('**/crm/customer/raw');
  await admin.unroute('**/api/potential-customers/*/return-to-raw');
  const returnedRow = admin.locator('#screen tbody tr').filter({ hasText: adminLead.full_name }).first();
  await returnedRow.waitFor();
  assert.match(await returnedRow.innerText(), /0900007101/);
  assert.match(await returnedRow.innerText(), /admin\.return\.qa@example\.test/);
  assert.match(await returnedRow.innerText(), /03\/04\/2012/);
  assert.match(await returnedRow.innerText(), /Bị trả lại/);
  await admin.locator('#request-feedback').waitFor({ state: 'hidden' });
  await admin.waitForFunction(() => !document.querySelector('#toast')?.classList.contains('show'), null, { timeout: 5000 });
  await shot(admin, '04-admin-returned-raw-row-1440x1000.png');
  await admin.reload({ waitUntil: 'networkidle' });
  const persistedRow = admin.locator('#screen tbody tr').filter({ hasText: adminLead.full_name }).first();
  await persistedRow.waitFor();
  await persistedRow.locator('[data-edit]').click();
  const edit = admin.getByRole('dialog').last();
  await edit.waitFor();
  assert.equal(await edit.locator('[name=phone]').inputValue(), '0900007101');
  assert.equal(await edit.locator('[name=email]').inputValue(), 'admin.return.qa@example.test');
  assert.equal(await edit.locator('[name=date_of_birth]').inputValue(), '2012-04-03');
  await shot(admin, '05-admin-returned-contact-edit-1440x1000.png');
  await edit.getByRole('button', { name: 'Hủy', exact: true }).click();

  const saleLead = await lead(admin, {
    full_name: 'QA Sale Return CRM', phone: '0900007102', email: 'sale.return.qa@example.test',
    date_of_birth: '2013-05-04', note: 'Synthetic Sale source note', branch_id: fixtures.branchId,
    sale_owner_user_id: fixtures.saleId, source: 'QA form', source_type: 'QA website',
  });
  const sale = await browser.newPage({ viewport: { width: 390, height: 844 } });
  sale.setDefaultTimeout(10000);
  sale.on('pageerror', error => errors.push(error.message));
  sale.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await login(sale, fixtures.saleUsername, salePassword);
  await sale.goto(`${base}/sale/potential/index`, { waitUntil: 'networkidle' });
  const saleAction = sale.getByRole('button', { name: `Thao tác với ${saleLead.full_name}`, exact: true });
  await saleAction.waitFor();
  await saleAction.click();
  const saleMenu = sale.getByRole('menu', { name: `Thao tác với ${saleLead.full_name}` });
  await saleMenu.getByRole('menuitem', { name: 'Từ bỏ khách', exact: true }).click();
  const saleDialog = sale.getByRole('dialog', { name: 'Từ bỏ khách hàng tiềm năng?' });
  await saleDialog.waitFor();
  const geometry = await saleDialog.boundingBox();
  assert.ok(geometry && geometry.x >= 0 && geometry.x + geometry.width <= 390 && geometry.y >= 0 && geometry.y + geometry.height <= 844, JSON.stringify(geometry));
  await shot(sale, '06-sale-return-dialog-mobile-390x844.png');
  await saleDialog.getByRole('button', { name: 'Trả về', exact: true }).click();
  await sale.waitForURL('**/crm/customer/raw');
  const saleRawRow = sale.locator('#screen tbody tr').filter({ hasText: saleLead.full_name }).first();
  await saleRawRow.waitFor();
  assert.match(await saleRawRow.innerText(), /0900007102/);
  await sale.locator('#request-feedback').waitFor({ state: 'hidden' }).catch(() => {});
  await sale.waitForFunction(() => !document.querySelector('#toast')?.classList.contains('show'), null, { timeout: 5000 }).catch(() => {});
  const mobileWidth = await sale.evaluate(() => {
    const table = document.querySelector('.crm-customer-table-wrap');
    return { viewport: innerWidth, body: document.body.scrollWidth, screen: document.querySelector('#screen').scrollWidth,
      tableClientWidth: table?.clientWidth ?? 0, tableScrollWidth: table?.scrollWidth ?? 0,
      tableOverflowX: table ? getComputedStyle(table).overflowX : '' };
  });
  assert.ok(mobileWidth.body <= mobileWidth.viewport + 1, JSON.stringify(mobileWidth));
  assert.ok(mobileWidth.tableScrollWidth > mobileWidth.tableClientWidth && ['auto', 'scroll'].includes(mobileWidth.tableOverflowX), JSON.stringify(mobileWidth));
  await shot(sale, '07-sale-returned-raw-mobile-390x844.png');

  await sale.goto(`${base}/crm/customer/raw`, { waitUntil: 'networkidle' });
  await sale.locator('[data-create]').click();
  const mobileRawForm = sale.getByRole('dialog', { name: 'Tạo khách hàng thô' });
  await mobileRawForm.waitFor();
  const mobileFormGeometry = await mobileRawForm.boundingBox();
  assert.ok(mobileFormGeometry && mobileFormGeometry.x >= 0 && mobileFormGeometry.x + mobileFormGeometry.width <= 390 && mobileFormGeometry.y >= 0 && mobileFormGeometry.y + mobileFormGeometry.height <= 844, JSON.stringify(mobileFormGeometry));
  await mobileRawForm.locator('[name=full_name]').fill('QA Sale mobile raw profile');
  await mobileRawForm.locator('[name=source]').fill('QA mobile source');
  await mobileRawForm.locator('[name=gender]').selectOption('Nam');
  await mobileRawForm.locator('[name=address]').fill('Mobile QA address');
  await mobileRawForm.evaluate(modal => modal.scrollTo(0, 0));
  await shot(sale, '10-sale-raw-create-mobile-390x844.png');
  await mobileRawForm.evaluate(modal => modal.scrollTo(0, modal.scrollHeight));
  await mobileRawForm.getByRole('button', { name: 'Lưu', exact: true }).waitFor({ state: 'visible' });
  await shot(sale, '11-sale-raw-create-mobile-save-390x844.png');
  await mobileRawForm.getByRole('button', { name: 'Lưu', exact: true }).click();
  await mobileRawForm.waitFor({ state: 'detached' });
  await sale.locator('#screen tbody tr').filter({ hasText: 'QA Sale mobile raw profile' }).waitFor();
  assert.ok(await sale.evaluate(() => document.body.scrollWidth <= innerWidth + 1));

  assert.deepEqual(errors, [], `browser errors: ${errors.join(' | ')}`);
  console.log(JSON.stringify({ status: 'PASS', scope: 'CRM return-to-raw', checks: ['Admin full raw-profile create sends selected branch and persists after reload/edit', 'Admin cancel and preserve prospect', 'Admin return with optional note and full profile retention', 'loading state and duplicate-submit prevention', 'owner Sale returns from Sale CRM to raw list', 'mobile full-profile raw create and no page-level overflow', 'zero browser errors'], screenshots: captureDir || null }));
} finally {
  await browser?.close();
  server.kill('SIGTERM');
  await new Promise(resolve => {
    if (server.exitCode !== null) return resolve();
    server.once('exit', resolve);
    setTimeout(() => { if (server.exitCode === null) server.kill('SIGKILL'); }, 2000).unref();
  });
  rmSync(dir, { recursive: true, force: true });
}
