import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.CENTER_EDU_TEST_BROWSER_MODULE || '/Users/nam/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const base = process.env.CENTER_EDU_TEST_BASE;
const password = process.env.CENTER_EDU_TEST_PASSWORD;
if (!base || !password || !['127.0.0.1', 'localhost'].includes(new URL(base).hostname)) throw new Error('Use a disposable local database');

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
page.setDefaultTimeout(10000);
const errors=[];
const captureDir = process.env.CENTER_EDU_VISUAL_CAPTURE_DIR;
const shot = async (target, name) => {
  if (!captureDir) return;
  mkdirSync(captureDir, { recursive: true });
  await target.screenshot({ path: join(captureDir, name), fullPage: true });
};
page.on('pageerror', error => errors.push(error.message));
const get = path => page.evaluate(async path => (await (await fetch(path)).json()).data, path);
const menu = async action => {
  const row = page.locator('#screen table tbody tr', { hasText: 'Khách thử sau lưu' }).first();
  await row.locator('.potential-action-inline').click();
  const popup = page.getByRole('menu', { name: 'Thao tác với Khách thử sau lưu' });
  await popup.getByRole('menuitem', { name: action, exact: true }).click();
};
const close = async () => { await page.locator('.modal-backdrop .close-modal').last().click(); };
const assertMenuGeometry = async (width, height) => {
  await page.setViewportSize({ width, height });
  await page.locator('#screen table tbody tr .potential-action-inline').first().click();
  const geometry = await page.evaluate(() => {
    const menu = document.querySelector('.potential-action-menu').getBoundingClientRect();
    const trigger = document.querySelector('.potential-action-inline').getBoundingClientRect();
    const sidebar = document.querySelector('.sidebar').getBoundingClientRect();
    return { menu: { left: menu.left, right: menu.right, top: menu.top, bottom: menu.bottom },
      trigger: { top: trigger.top, bottom: trigger.bottom }, sidebarRight: sidebar.right,
      viewportWidth: innerWidth, viewportHeight: innerHeight };
  });
  assert.ok(geometry.menu.left >= geometry.sidebarRight - 1, JSON.stringify(geometry));
  assert.ok(geometry.menu.right <= geometry.viewportWidth + 1, JSON.stringify(geometry));
  assert.ok(geometry.menu.top >= 0 && geometry.menu.bottom <= geometry.viewportHeight + 1, JSON.stringify(geometry));
  assert.ok(geometry.menu.top >= geometry.trigger.bottom - 1 || geometry.menu.bottom <= geometry.trigger.top + 1, JSON.stringify(geometry));
  await page.getByRole('menuitem', { name: 'Đăng ký học thử' }).waitFor({ state: 'visible' });
  await shot(page, `post-save-menu-${width}x${height}.png`);
  await page.keyboard.press('Escape');
};
try {
  await page.goto(base);
  await page.locator('[name=login]').fill('admin');
  await page.locator('[name=password]').fill(password);
  await page.locator('button[type=submit]').click();
  await page.locator('#branch-first-setup').waitFor();
  const branch = await page.evaluate(async () => (await window.CenterEdu.api('/api/branch-manager/branches', { method: 'POST', body: { code: 'POSTSAVE-1', name: 'Chi nhánh thử' } })).data);
  assert.ok(branch.id);
  await page.goto(`${base}/crm/potential/index`, { waitUntil: 'networkidle' });
  await page.locator('#add-potential').click();
  const create = page.locator('.modal-backdrop').filter({ hasText: 'Tạo khách hàng tiềm năng' });
  await create.locator('[name=full_name]').fill('Khách thử sau lưu');
  await create.locator('[name=phone]').fill('0900000002');
  await create.locator('[name=sale_owner]').fill('Sale Post Save QA');
  await create.locator('.form-actions .primary').click();
  await create.waitFor({ state: 'detached' });
  await page.reload({ waitUntil: 'networkidle' });
  const row = page.locator('#screen table tbody tr', { hasText: 'Khách thử sau lưu' }).first();
  await row.locator('.potential-action-inline').waitFor({ state: 'visible' });
  await shot(page, 'lead-row-after-reload.png');
  const lead = (await get('/api/potential-customers')).find(x => x.full_name === 'Khách thử sau lưu');
  assert.ok(lead?.id);

  await row.locator('.potential-action-inline').click();
  const actionLabels = await page.getByRole('menu', { name: 'Thao tác với Khách thử sau lưu' }).getByRole('menuitem').allTextContents();
  for (const expected of ['Thêm lịch sử chăm sóc nhanh','Lịch sử chăm sóc','Đăng ký học thử','Thêm lịch hẹn test','Thêm điểm test','Tạo hợp đồng','Đăng ký chờ lớp','Tạo hóa đơn đóng trước','Lịch sử cuộc gọi','Sửa hồ sơ','Xóa hồ sơ']) assert.ok(actionLabels.includes(expected), expected);
  await shot(page, 'post-save-actions-desktop.png');
  await page.keyboard.press('Escape');
  await assertMenuGeometry(848, 650);
  await assertMenuGeometry(414, 700);
  await page.setViewportSize({ width: 1280, height: 800 });

  await menu('Thêm lịch sử chăm sóc nhanh');
  const care = page.locator('.modal-backdrop').filter({ hasText: 'Ghi nhận chăm sóc' });
  await shot(page, 'quick-care-form.png');
  await care.locator('[name=note]').fill('Đã gọi tư vấn');
  await care.locator('.form-actions .primary').click();
  await care.waitFor({ state: 'detached' });
  await menu('Lịch sử chăm sóc');
  assert.match(await page.locator('.modal-backdrop').last().innerText(), /Đã gọi tư vấn/);
  await close();

  await menu('Đăng ký học thử');
  const trial = page.locator('.modal-backdrop').filter({ hasText: 'Tạo đăng ký học thử' });
  await shot(page, 'trial-registration-form.png');
  assert.equal(await trial.locator('[name=potential_customer_id]').inputValue(), String(lead.id));
  await trial.locator('[name=trial_date]').fill('05/12/2026');
  await trial.locator('.form-actions .primary').click();
  await trial.waitFor({ state: 'detached' });
  assert.equal((await get('/api/potential-customers')).find(x => x.id === lead.id).trial_status, 'Đã đăng ký học thử');

  await menu('Thêm lịch hẹn test');
  const appointment = page.locator('.modal-backdrop').filter({ hasText: 'Tạo lịch hẹn test' });
  assert.equal(await appointment.locator('[name=potential_customer_id]').inputValue(), String(lead.id));
  await appointment.locator('[name=test_date]').fill('06/12/2026');
  await appointment.locator('.form-actions .primary').click();
  await appointment.waitFor({ state: 'detached' });
  assert.equal((await get('/api/potential-customers')).find(x => x.id === lead.id).test_appointment, '2026-12-06');

  await menu('Thêm điểm test');
  const score = page.locator('.modal-backdrop').filter({ hasText: 'Thêm điểm test' });
  await score.locator('[name=test_score]').fill('8.5');
  await score.locator('.form-actions .primary').click();
  await score.waitFor({ state: 'detached' });
  assert.equal((await get('/api/potential-customers')).find(x => x.id === lead.id).test_score, 8.5);
  await menu('Thêm lịch hẹn test');
  const followupTest = page.locator('.modal-backdrop').filter({ hasText: 'Tạo lịch hẹn test' });
  await followupTest.locator('[name=test_date]').fill('07/12/2026');
  await followupTest.locator('.form-actions .primary').click();
  await followupTest.waitFor({ state: 'detached' });
  assert.equal((await get('/api/potential-customers')).find(x => x.id === lead.id).test_score, 8.5);

  await menu('Đăng ký chờ lớp');
  const pending = page.locator('.modal-backdrop').filter({ hasText: 'Tạo đăng ký chờ lớp' });
  assert.equal(await pending.locator('[name=customer_name]').inputValue(), 'Khách thử sau lưu');
  await pending.locator('.form-actions .primary').click();
  await pending.waitFor({ state: 'detached' });
  assert.ok((await get('/api/pending-enrollments')).some(x => x.customer_name === 'Khách thử sau lưu'));

  await menu('Tạo hợp đồng');
  const contract = page.locator('.modal-backdrop').filter({ hasText: 'Tạo hợp đồng' });
  await shot(page, 'lead-contract-form.png');
  assert.equal(await contract.locator('[name=customer_type]').inputValue(), 'LEAD');
  assert.equal(await contract.locator('[name=account_id]').inputValue(), String(lead.id));
  await contract.locator('[name=contract_code]').fill('POSTSAVE-CONTRACT-1');
  await contract.locator('[name=created_date]').fill('01/12/2026');
  await contract.locator('.form-actions .primary').click();
  await contract.waitFor({ state: 'detached' });
  const savedContract = (await get('/api/finance/contracts')).find(x => x.contract_code === 'POSTSAVE-CONTRACT-1');
  assert.equal(savedContract?.customer_type, 'LEAD');
  assert.equal(savedContract?.account_id, lead.id);
  assert.equal(savedContract?.student_name, 'Khách thử sau lưu');

  await menu('Tạo hóa đơn đóng trước');
  const bill = page.locator('.modal-backdrop').filter({ hasText: 'Tạo hóa đơn' });
  await shot(page, 'lead-invoice-form.png');
  await bill.locator('[name=invoice_code]').fill('POSTSAVE-BILL-1');
  await bill.locator('.bill-description').first().fill('Học phí thử');
  await bill.locator('.bill-price').first().fill('100000');
  await bill.getByRole('button', { name: 'Tạo hóa đơn', exact: true }).click();
  await bill.waitFor({ state: 'detached' });
  const savedBill = (await get('/api/finance/bills')).find(x => x.invoice_code === 'POSTSAVE-BILL-1');
  assert.equal(savedBill?.customer_type, 'LEAD');
  assert.equal(savedBill?.customer_id, lead.id);

  await menu('Lịch sử cuộc gọi');
  const calls = page.locator('.modal-backdrop').filter({ hasText: 'Lịch sử cuộc gọi' });
  await calls.getByRole('button', { name: 'Ghi log cuộc gọi' }).click();
  const call = page.locator('.modal-backdrop').filter({ hasText: 'Ghi log cuộc gọi' });
  assert.equal(await call.locator('[name=potential_customer_id]').inputValue(), String(lead.id));
  await call.locator('[name=note]').fill('Đã gọi xác nhận');
  await call.locator('.form-actions .primary').click();
  await call.waitFor({ state: 'detached' });
  await menu('Lịch sử cuộc gọi');
  assert.match(await page.locator('.modal-backdrop').last().innerText(), /Đã gọi xác nhận/);
  await close();

  await menu('Sửa hồ sơ');
  await page.locator('.modal-backdrop').filter({ hasText: 'Sửa khách hàng tiềm năng' }).waitFor();
  await close();
  await page.evaluate(async branchId => window.CenterEdu.api('/api/staff', { method: 'POST', body: {
    fullname: 'Sale Post Save QA', username: 'sale_postsave_qa', email: 'sale_postsave_qa@example.test',
    password: 'SalePostSaveTest123', branch_id: branchId, roles: ['Nhân viên sale'],
  } }), branch.id);
  const salePage = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  salePage.on('pageerror', error => errors.push(error.message));
  await salePage.goto(base);
  await salePage.locator('[name=login]').fill('sale_postsave_qa');
  await salePage.locator('[name=password]').fill('SalePostSaveTest123');
  await salePage.locator('button[type=submit]').click();
  await salePage.goto(`${base}/sale/potential/index`, { waitUntil: 'networkidle' });
  const saleRow = salePage.locator('#screen table tbody tr', { hasText: 'Khách thử sau lưu' }).first();
  await saleRow.locator('.potential-action-inline').click();
  const saleActionLabels = await salePage.getByRole('menu', { name: 'Thao tác với Khách thử sau lưu' }).getByRole('menuitem').allTextContents();
  for (const expected of ['Thêm lịch sử chăm sóc nhanh','Lịch sử chăm sóc','Đăng ký học thử','Thêm lịch hẹn test','Thêm điểm test','Đăng ký chờ lớp','Lịch sử cuộc gọi','Sửa hồ sơ','Xóa hồ sơ']) assert.ok(saleActionLabels.includes(expected), expected);
  for (const denied of ['Tạo hợp đồng','Tạo hóa đơn đóng trước']) assert.ok(!saleActionLabels.includes(denied), denied);
  await shot(salePage, 'sale-actions-menu.png');
  await salePage.keyboard.press('Escape');
  assert.equal((await salePage.evaluate(async () => {
    const results = [];
    for (const path of ['/api/finance/contracts','/api/finance/bills']) {
      try { await window.CenterEdu.api(path); results.push(200); } catch (error) { results.push(error.status); }
    }
    return results;
  })).join(','), '200,200');
  const saleFinancialWriteStatuses = await salePage.evaluate(async ({contractId,billId}) => {
    const requests = [
      ['/api/finance/contracts', 'POST'], [`/api/finance/contracts/${contractId}`, 'POST'],
      ['/api/finance/bills', 'POST'], [`/api/finance/bills/${billId}`, 'POST'],
      [`/api/finance/contracts/${contractId}`, 'DELETE'], [`/api/finance/bills/${billId}`, 'DELETE'],
    ];
    const statuses=[];
    for (const [path,method] of requests) {
      try { await window.CenterEdu.api(path, {method,body:{}}); statuses.push(200); }
      catch (error) { statuses.push(error.status); }
    }
    return statuses;
  }, { contractId: savedContract.id, billId: savedBill.id });
  assert.deepEqual(saleFinancialWriteStatuses, [403,403,403,403,403,403]);

  await page.evaluate(async branchId => window.CenterEdu.api('/api/staff', { method: 'POST', body: {
    fullname: 'Finance Sale Post Save QA', username: 'finance_sale_postsave_qa', email: 'finance_sale_postsave_qa@example.test',
    password: 'FinanceSalePostSave123', branch_id: branchId, roles: ['Nhân viên sale','Quản lý tài chính'],
  } }), branch.id);
  const financeSalePage = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  financeSalePage.on('pageerror', error => errors.push(error.message));
  await financeSalePage.goto(base);
  await financeSalePage.locator('[name=login]').fill('finance_sale_postsave_qa');
  await financeSalePage.locator('[name=password]').fill('FinanceSalePostSave123');
  await financeSalePage.locator('button[type=submit]').click();
  await financeSalePage.goto(`${base}/sale/potential/index`, { waitUntil: 'networkidle' });
  const financeSaleRow = financeSalePage.locator('#screen table tbody tr', { hasText: 'Khách thử sau lưu' }).first();
  await financeSaleRow.locator('.potential-action-inline').click();
  const financeActionLabels = await financeSalePage.getByRole('menu', { name: 'Thao tác với Khách thử sau lưu' }).getByRole('menuitem').allTextContents();
  assert.ok(financeActionLabels.includes('Tạo hợp đồng'));
  assert.ok(financeActionLabels.includes('Tạo hóa đơn đóng trước'));
  await shot(financeSalePage, 'finance-authorized-actions-menu.png');
  await financeSalePage.close();

  await saleRow.locator('.potential-action-inline').click();
  await shot(salePage, 'sale-actions-menu-after-reopen.png');
  await salePage.getByRole('menuitem', { name: 'Thêm lịch sử chăm sóc nhanh' }).click();
  const saleCare = salePage.locator('.modal-backdrop').filter({ hasText: 'Ghi nhận chăm sóc' });
  await saleCare.locator('[name=note]').fill('Sale đã chăm sóc');
  await saleCare.locator('.form-actions .primary').click();
  await saleCare.waitFor({ state: 'detached' });
  await shot(salePage, 'sale-care-saved.png');
  await salePage.close();
  await page.reload({ waitUntil: 'networkidle' });
  assert.equal((await get('/api/potential-customers')).find(x => x.id === lead.id).test_score, 8.5);
  await menu('Xóa hồ sơ');
  const deletion = page.getByRole('dialog', { name: 'Xác nhận xóa khách hàng tiềm năng' });
  await deletion.getByRole('button', { name: 'Xóa' }).click();
  await deletion.waitFor({ state: 'detached' });
  assert.equal((await get('/api/potential-customers')).some(x => x.id === lead.id), false);
  assert.equal((await get('/api/finance/contracts')).find(x => x.contract_code === 'POSTSAVE-CONTRACT-1')?.student_name, 'Khách thử sau lưu');
  assert.deepEqual(errors, []);
  console.log('PASS CRM lead post-save actions and persisted follow-up, trial, test, score, pending, contract, bill, call');
} finally {
  await browser.close();
}
