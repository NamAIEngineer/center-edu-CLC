import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.CENTER_EDU_TEST_BROWSER_MODULE || '/Users/nam/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const base = process.env.CENTER_EDU_TEST_BASE;
const password = process.env.CENTER_EDU_TEST_PASSWORD;
if (!base || !password || !['127.0.0.1', 'localhost'].includes(new URL(base).hostname)) throw new Error('Use a disposable local database');

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage();
page.setDefaultTimeout(10000);
try {
  await page.goto(base);
  await page.locator('[name=login]').fill('admin');
  await page.locator('[name=password]').fill(password);
  await page.locator('button[type=submit]').click();
  await page.locator('#branch-first-setup').waitFor();
  await page.goto(`${base}/crm/potential/index`, { waitUntil: 'networkidle' });
  await page.locator('#add-potential').waitFor({ state: 'visible' });
  await page.locator('#add-potential').click();
  const customer = page.locator('.modal-backdrop').filter({ hasText: 'Tạo khách hàng tiềm năng' });
  await customer.locator('[name=full_name]').fill('Khách thử chi nhánh đầu tiên');
  await customer.locator('[name=phone]').fill('0900000001');
  assert.equal(await customer.locator('.form-actions .primary').isDisabled(), true);
  assert.match(await customer.locator('.potential-branch-hint').innerText(), /Chưa có chi nhánh/);
  await customer.locator('.potential-create-branch').click();
  const branch = page.getByRole('dialog', { name: 'Tạo chi nhánh' });
  await branch.locator('[name=code]').fill('AUDIT-BRANCH-1');
  await branch.locator('[name=name]').fill('Chi nhánh thử 1');
  await branch.getByRole('button', { name: 'Lưu chi nhánh' }).click();
  await branch.waitFor({ state: 'detached' });
  assert.equal(await customer.locator('[name=full_name]').inputValue(), 'Khách thử chi nhánh đầu tiên');
  assert.equal(await customer.locator('[name=phone]').inputValue(), '0900000001');
  assert.equal(await customer.locator('.form-actions .primary').isEnabled(), true);
  const firstBranchId = await customer.locator('[name=branch_id]').last().inputValue();
  assert.ok(firstBranchId);
  await customer.locator('.form-actions .primary').click();
  await customer.waitFor({ state: 'detached' });
  await page.reload({ waitUntil: 'networkidle' });
  await page.locator('#screen table tbody tr', { hasText: 'Khách thử chi nhánh đầu tiên' }).waitFor();
  const created = await page.evaluate(async () => (await (await fetch('/api/potential-customers')).json()).data);
  assert.equal(created.find(row => row.full_name === 'Khách thử chi nhánh đầu tiên')?.branch_id, Number(firstBranchId));

  const second = await page.evaluate(async () => (await window.CenterEdu.api('/api/branch-manager/branches', { method: 'POST', body: { code: 'AUDIT-BRANCH-2', name: 'Chi nhánh thử 2' } })).data);
  assert.ok(second?.id);
  await page.evaluate(() => document.dispatchEvent(new Event('center-edu:branches-changed')));
  await page.locator('#branch-manager-scope select option').filter({ hasText: 'Chi nhánh thử 2' }).waitFor({ state: 'attached' });
  await page.locator('#branch-manager-scope select').selectOption(String(second.id));
  await page.locator('#add-potential').click();
  const secondCustomer = page.locator('.modal-backdrop').filter({ hasText: 'Tạo khách hàng tiềm năng' });
  assert.equal(await secondCustomer.locator('select[name=branch_id]').inputValue(), '');
  await secondCustomer.locator('[name=full_name]').fill('Khách thử chi nhánh thứ hai');
  await secondCustomer.locator('select[name=branch_id]').selectOption(String(second.id));
  await secondCustomer.locator('.form-actions .primary').click();
  await secondCustomer.waitFor({ state: 'detached' });
  const afterSecond = await page.evaluate(async () => (await (await fetch('/api/potential-customers')).json()).data);
  assert.equal(afterSecond.find(row => row.full_name === 'Khách thử chi nhánh thứ hai')?.branch_id, second.id);

  await page.route('**/api/branch-manager/scope', route => route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ ok: false, error: { message: 'service unavailable' } }) }), { times: 1 });
  await page.locator('#add-potential').click();
  await page.waitForFunction(() => document.querySelector('#toast')?.textContent.includes('Không tải được danh sách chi nhánh'));
  assert.equal(await page.locator('.modal-backdrop').count(), 0);
  console.log('PASS potential customer first branch, selected branch, scope failure');
} finally {
  await browser.close();
}
