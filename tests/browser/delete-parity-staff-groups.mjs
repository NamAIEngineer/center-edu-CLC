import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.CENTER_EDU_TEST_BROWSER_MODULE || '/Users/nam/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const base = process.env.CENTER_EDU_TEST_BASE;
const password = process.env.CENTER_EDU_TEST_PASSWORD;
if (!base || !password || !['127.0.0.1', 'localhost'].includes(new URL(base).hostname)) {
  throw new Error('Use a disposable local database');
}

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage();
try {
  await page.goto(base);
  await page.locator('[name=login]').fill('admin');
  await page.locator('[name=password]').fill(password);
  await page.locator('button[type=submit]').click();
  await page.locator('#main-view:not([hidden])').waitFor();

  const suffix = Date.now();
  const fixtures = [
    {
      route: '/finance/spend/index', resource: 'finance/spends', selector: '.finance-spend-delete',
      searchSelector: '#finance-spend-query', searchValue: `PC-UI-${suffix}`,
      body: { code: `PC-UI-${suffix}`, spend_date: '2026-11-30', center_id: 'test',
        center_name: 'Test Center', content: 'UI delete test', category: 'Vận hành',
        amount_vnd: 1000, payment_method: 'cash' },
    },
    {
      route: '/finance/reserve', resource: 'finance/reserves', selector: '.finance-reserve-delete',
      searchSelector: '#finance-reserve-query', searchValue: `BL-UI-${suffix}`,
      body: { reserve_code: `BL-UI-${suffix}`, student_name: 'UI Student',
        reserve_date: '2026-11-30', amount_or_days: 1, contract_code: `CTR-UI-${suffix}` },
    },
    {
      route: '/training/pending_enrollment/index', resource: 'pending-enrollments',
      selector: '.pending-delete', body: { customer_name: `UI Pending ${suffix}`, phone: '0900000000' },
    },
  ];
  for (const fixture of fixtures) {
    const created = await page.evaluate(async ({ resource, body }) =>
      (await window.CenterEdu.api(`/api/${resource}`, { method: 'POST', body })).data,
    fixture);
    await page.goto(base + fixture.route);
    const remove = page.locator(`${fixture.selector}[data-id="${created.id}"]`);
    if (fixture.searchSelector) {
      await page.locator(fixture.searchSelector).fill(fixture.searchValue);
    }
    try { await remove.waitFor({ timeout: 5000 }); }
    catch (error) {
      console.log('route debug', fixture.route, page.url(), (await page.locator('body').innerText()).slice(0, 1000));
      throw error;
    }
    assert.equal(await remove.getAttribute('data-updated-at'), created.updated_at);
    if (fixture.resource === 'pending-enrollments') {
      await page.locator('tr', { has: remove }).locator('.pending-edit').click();
      const form = page.locator('form.modal-backdrop');
      await form.locator('[name=notes]').fill('Edited in UI');
      await form.getByRole('button', { name: 'Lưu' }).click();
      await form.waitFor({ state: 'detached' });
      const saved = await page.evaluate(async id =>
        (await window.CenterEdu.api(`/api/pending-enrollments/${id}`)).data, created.id);
      assert.equal(saved.notes, 'Edited in UI');
      await remove.waitFor();
    }
    await remove.click();
    const dialog = page.getByRole('dialog', { name: /Xóa/ });
    await dialog.waitFor();
    await dialog.getByRole('button', { name: 'Hủy' }).click();
    assert.equal(await remove.count(), 1, 'Cancel must keep the row');
    await remove.click();
    await page.getByRole('dialog', { name: /Xóa/ }).getByRole('button', { name: 'Xóa' }).click();
    await remove.waitFor({ state: 'detached' });
    const result = await page.evaluate(async ({ resource, id }) => {
      const response = await fetch(`/api/${resource}/${id}`);
      return response.status;
    }, { resource: fixture.resource, id: created.id });
    assert.equal(result, 404, `${fixture.resource} must be deleted`);
  }

  await page.goto(base + '/center/staff');
  await page.getByRole('button', { name: 'Thêm nhân viên' }).click();
  const names = await page.locator('.modal-backdrop input[name=roles]').evaluateAll(items => items.map(item => item.value));
  assert.deepEqual(names, [
    'Quản lý khách hàng tiềm năng', 'Hỗ trợ khách hàng', 'Quản lý tài chính',
    'Nhân viên sale', 'Quản lý trung tâm', 'Giám đốc trung tâm', 'Quản lý đào tạo',
    'Đào tạo không ghi danh', 'Giáo viên',
  ]);
  assert.equal(await page.locator('.staff-permission-options input[type=checkbox]').count(), 9);
  await page.getByLabel('Quản lý trung tâm').check();
  await page.getByLabel('Quản lý tài chính').check();
  assert.equal(await page.locator('.staff-permission-options input:checked').count(), 2);
  console.log('PASS UI edit/delete confirmation and multi-select staff permission groups');
} finally {
  await browser.close();
}
