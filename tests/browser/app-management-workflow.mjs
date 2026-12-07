import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import net from 'node:net';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.CENTER_EDU_TEST_BROWSER_MODULE || '/Users/nam/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const dir = mkdtempSync(join(tmpdir(), 'center-edu-app-management-browser-'));
const screenshotDir = join(process.cwd(), 'docs/qa/app-management-invoice-lock-20261207/screenshots');
const password = 'app-management-disposable-test';
mkdirSync(screenshotDir, { recursive: true });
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
    if (attempt === 79) throw new Error('Disposable server did not start');
  }
  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  const capture = async filename => {
    await page.locator('.request-feedback').waitFor({ state: 'hidden' }).catch(() => {});
    await page.screenshot({ path: join(screenshotDir, filename), fullPage: true });
  };

  await page.goto(base);
  await page.locator('[name=login]').fill('admin');
  await page.locator('[name=password]').fill(password);
  await page.locator('button[type=submit]').click();
  await page.locator('#main-view:not([hidden])').waitFor();
  const student = await page.evaluate(async () => {
    const branch = (await CenterEdu.api('/api/branch-manager/branches')).data[0];
    return (await CenterEdu.api('/api/students', { method: 'POST', body: {
      student_code: 'APP-UI-001', full_name: 'Học viên app thử', email: 'app-ui@example.test', phone: '0900000011', branch_id: branch.id,
    } })).data;
  });
  assert.ok(student.id > 0);
  await page.evaluate(() => navigate('/center/app-management'));
  await page.locator('#app-add').waitFor();
  assert.equal(await page.getByText('Nhập dữ liệu để thử').count(), 0, 'customer-facing empty states must not expose the test-data prompt');
  assert.equal(await page.locator('#screen .empty-data-trigger').count(), 0, 'the empty table must not duplicate the visible create action');
  await capture('01-app-management-empty.png');

  await page.locator('#app-add').click();
  const create = page.locator('.modal-backdrop form');
  await create.locator('[name=student_id]').selectOption(String(student.id));
  await create.locator('[name=start_date]').fill('2026-01-01');
  await create.locator('[name=end_date]').fill('2027-12-31');
  await create.locator('[name=fee_amount]').fill('50000');
  await create.locator('[name=fee_due_date]').fill('2026-12-31');
  const feeStatusField = create.locator('label').filter({ hasText: 'Tình trạng thu phí' });
  assert.equal(await feeStatusField.locator('select').isDisabled(), true, 'fee status is derived from its linked app-fee invoice');
  assert.match(await feeStatusField.innerText(), /đồng bộ từ hóa đơn/i);
  await capture('02-app-registration-create-form.png');
  await create.getByRole('button', { name: 'Lưu' }).click();
  const row = page.locator('#screen table tbody tr', { hasText: 'Học viên app thử' });
  await row.waitFor();
  await row.getByText('Chờ thu phí').waitFor();
  await capture('03-app-registration-created.png');

  page.once('dialog', dialog => dialog.accept());
  await row.getByRole('button', { name: 'Tạo hóa đơn phí app' }).click();
  const invoiceDialog = page.getByRole('dialog');
  await invoiceDialog.getByRole('heading', { name: /Hóa đơn APPFEE-/ }).waitFor();
  await invoiceDialog.getByText('Phí đăng ký app').first().waitFor();
  await invoiceDialog.getByText('Tổng tiền: 50.000 VND').waitFor();
  await capture('04-app-fee-invoice-created.png');
  await invoiceDialog.getByRole('button', { name: 'Đóng' }).click();
  await row.locator('.app-fee-invoice-open').first().waitFor();
  await row.getByText('Chờ thu phí').waitFor();
  await capture('05-app-fee-invoice-linked.png');

  await page.getByRole('button', { name: 'Sửa đăng ký của Học viên app thử' }).click();
  const edit = page.locator('.modal-backdrop form');
  await edit.locator('[name=status]').selectOption('ACTIVE');
  assert.equal(await edit.locator('label').filter({ hasText: 'Tình trạng thu phí' }).locator('select').isDisabled(), true, 'invoice-linked fee status must be read-only');
  assert.equal(await edit.locator('label').filter({ hasText: 'Phí đăng ký (VND)' }).locator('input').first().isDisabled(), true, 'invoice-linked fee amount must be read-only');
  assert.equal(await edit.locator('label').filter({ hasText: 'Hạn thu phí' }).locator('input').first().isDisabled(), true, 'invoice-linked due date must be read-only');
  await capture('06-app-registration-activation-form.png');
  await edit.getByRole('button', { name: 'Lưu' }).click();
  await row.getByText('Hoạt động').waitFor();
  await capture('07-app-activated.png');

  const payment = await page.evaluate(async () => {
    const registration = (await CenterEdu.api('/api/app-registrations')).data.find(item => item.student_code === 'APP-UI-001');
    const invoice = (await CenterEdu.api(`/api/finance/bills/${registration.fee_invoice_id}`)).data;
    const updated = (await CenterEdu.api(`/api/finance/bills/${invoice.id}`, { method: 'POST', body: {
      version: invoice.version,
      invoice_code: invoice.invoice_code,
      confirmation_status: invoice.confirmation_status,
      customer_type: 'STUDENT',
      customer_id: registration.student_id,
      lines: invoice.lines.map(line => ({ description: line.description, quantity: line.quantity, unit_price: line.unit_price, discount: line.discount, catalog_item_id: line.catalog_item_id })),
      payments: [{ method: 'bank_transfer', amount: 50000 }],
      due_dates: [],
    } })).data;
    await render();
    return { invoiceId: updated.id, paid: updated.payment_amount };
  });
  assert.ok(payment.invoiceId > 0);
  assert.equal(payment.paid, 50000);
  await row.getByText('Đã thu').waitFor();
  await page.getByText('50.000 VND').first().waitFor();
  await capture('08-app-fee-paid-and-synced.png');

  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(200);
  await capture('09-app-management-mobile.png');
  assert.deepEqual(errors, [], `browser errors: ${errors.join('; ')}`);
  console.log('PASS app management UI: create registration, create linked app-fee invoice, activate, sync payment, responsive capture; 0 browser errors');
} finally {
  await browser?.close();
  if (server.exitCode === null) {
    server.kill('SIGTERM');
    await new Promise(resolve => server.once('exit', resolve));
  }
  rmSync(dir, { recursive: true, force: true });
}
