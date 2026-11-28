import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.CENTER_EDU_TEST_BROWSER_MODULE || '/Users/nam/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const base = process.env.CENTER_EDU_TEST_BASE;
const password = process.env.CENTER_EDU_TEST_PASSWORD;
if (!base || !password) throw new Error('CENTER_EDU_TEST_BASE and CENTER_EDU_TEST_PASSWORD are required');
if (!['127.0.0.1', 'localhost'].includes(new URL(base).hostname)) throw new Error('Use a disposable local database');

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage();
page.setDefaultTimeout(10000);
try {
  await page.goto(base);
  await page.locator('[name=login]').fill('admin');
  await page.locator('[name=password]').fill(password);
  await page.locator('button[type=submit]').click();
  await page.locator('#main-view:not([hidden])').waitFor();

  await page.evaluate(() => navigate('/crm/customer_test'));
  await page.locator('#screen table thead th').first().waitFor();
  let headers = (await page.locator('#screen table thead th').allTextContents()).map(x => x.trim());
  assert.deepEqual(headers, ['No.', 'Khách hàng', 'Phụ huynh', 'Ngày hẹn test', 'Điểm test', 'Nhân viên sale', 'Thời gian', 'Xác nhận', 'Công cụ']);

  await page.locator('#add-customer-test').click();
  const form = page.locator('.modal-backdrop form');
  await form.locator('[name=customer_name]').fill('AUDIT-LOCAL-TEST-1128');
  await form.locator('[name=test_date]').fill('29/11/2026');
  await form.getByRole('button', { name: 'Lưu' }).click();
  await page.locator('#screen table tbody tr', { hasText: 'AUDIT-LOCAL-TEST-1128' }).waitFor();
  const test = await page.evaluate(async () => (await api('/api/customer-tests')).data.find(x => x.customer_name === 'AUDIT-LOCAL-TEST-1128'));
  assert.equal(test.confirmation_status, '');
  await page.evaluate(async id => api(`/api/customer-tests/${id}`, { method: 'POST', body: { confirmation_status: 'CONFIRMED' } }), test.id);

  await page.evaluate(() => navigate('/sale/customer_test'));
  await page.locator('#screen table thead th').first().waitFor();
  headers = (await page.locator('#screen table thead th').allTextContents()).map(x => x.trim());
  assert.deepEqual(headers, ['No.', 'Khách hàng', 'Phụ huynh', 'Ngày hẹn test', 'Điểm test', 'Nhân viên sale', 'Ghi chú', 'Xác nhận', 'Hoạt động']);
  await page.locator('#screen table tbody tr', { hasText: 'AUDIT-LOCAL-TEST-1128' }).getByText('Đã xác nhận').waitFor();

  await page.evaluate(() => navigate('/crm/customer_test'));
  const row = page.locator('#screen table tbody tr', { hasText: 'AUDIT-LOCAL-TEST-1128' });
  await row.getByText('Đã xác nhận').waitFor();
  await row.locator('.customer-test-delete').click();
  const dialog = page.getByRole('dialog', { name: 'Xác nhận xóa lịch hẹn' });
  await dialog.getByText(/Bạn có chắc chắn muốn xóa lịch hẹn này không\s*\?/).waitFor();
  await dialog.getByRole('button', { name: 'Xóa' }).click();
  await row.waitFor({ state: 'detached' });
  await page.reload();
  await page.locator('#main-view:not([hidden])').waitFor();
  await page.evaluate(() => navigate('/crm/customer_test'));
  assert.equal(await page.locator('#screen table tbody tr', { hasText: 'AUDIT-LOCAL-TEST-1128' }).count(), 0);
  console.log('PASS customer test: 9 columns in CRM/Sale, confirmation badge, delete popup and reload');
} finally {
  await browser.close();
}
