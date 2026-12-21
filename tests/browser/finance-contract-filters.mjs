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
  await page.locator('#main-view:not([hidden])').waitFor();
  const suffix = String(Date.now());
  const fixture = await page.evaluate(async suffix => {
    const promotion = (await api('/api/generated/screens', { method: 'POST', body: {
      route: '/crm/discount', data: { code: `QA-${suffix}`, discount_name: `QA Promotion ${suffix}`, start_date: '2026-11-30' },
    } })).data;
    const contract = (await api('/api/finance/contracts', { method: 'POST', body: {
      contract_code: `QA-CONTRACT-${suffix}`, created_date: '2026-11-30', total_amount: 100,
      discount_id: promotion.id, status_learning: 1,
    } })).data;
    return { promotionId: String(promotion.id), contractCode: contract.contract_code };
  }, suffix);

  for (const route of ['/finance/contract', '/sale/contract']) {
    await page.evaluate(route => navigate(route), route);
    await page.locator('#finance-contract-filter-apply').waitFor();
    await page.locator('#screen').getByText(fixture.contractCode, { exact: true }).waitFor();
    const options = await page.locator('#finance-contract-discount-select option').allTextContents();
    assert.ok(options.some(label => label.includes(`QA Promotion ${suffix}`)), route);
    await page.evaluate(({ promotionId }) => {
      const learning = document.querySelector('#finance-contract-course-status-select');
      const discount = document.querySelector('#finance-contract-discount-select');
      for (const option of learning.options) option.selected = option.value === '1';
      for (const option of discount.options) option.selected = option.value === promotionId;
      learning.dispatchEvent(new Event('change', { bubbles: true }));
      discount.dispatchEvent(new Event('change', { bubbles: true }));
    }, fixture);
    const response = page.waitForResponse(r => r.url().includes('/api/finance/contracts?') && r.url().includes('status_learning=1') && r.url().includes(`discount_id=${fixture.promotionId}`));
    await page.locator('#finance-contract-filter-apply').click();
    assert.equal((await response).status(), 200, route);
    await page.locator('#screen').getByText(fixture.contractCode, { exact: true }).waitFor();
    if (route === '/finance/contract') await page.waitForFunction(() => document.querySelector('.contract-summary strong')?.textContent.trim() === '1');
    await page.evaluate(() => {
      const learning = document.querySelector('#finance-contract-course-status-select');
      for (const option of learning.options) option.selected = option.value === '0';
      learning.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await page.locator('#screen').getByText(fixture.contractCode, { exact: true }).waitFor({ state: 'detached' });
    if (route === '/finance/contract') await page.waitForFunction(() => document.querySelector('.contract-summary strong')?.textContent.trim() === '0');
    if (route === '/finance/contract') await page.locator('#finance-contract-filter-clear').click();
    else await page.evaluate(() => {
      for (const id of ['finance-contract-course-status-select', 'finance-contract-discount-select']) {
        const select = document.getElementById(id);
        for (const option of select.options) option.selected = false;
        select.dispatchEvent(new Event('change', { bubbles: true }));
      }
    });
    await page.locator('#screen').getByText(fixture.contractCode, { exact: true }).waitFor();
  }
  const saleLogin = `sale_contract_${suffix}`;
  await page.evaluate(async ({ suffix, saleLogin }) => {
    const branch = (await api('/api/branch-manager/branches', { method: 'POST', body: {
      code: `SALE-${suffix}`, name: 'Sale contract QA',
    } })).data;
    await api('/api/staff', { method: 'POST', body: {
      fullname: 'Sale Contract QA', username: saleLogin, email: `${saleLogin}@example.test`,
      password: 'ContractSaleTest123', branch_id: branch.id, roles: ['Nhân viên sale'],
    } });
  }, { suffix, saleLogin });
  const salePage = await browser.newPage();
  await salePage.goto(base);
  await salePage.locator('[name=login]').fill(saleLogin);
  await salePage.locator('[name=password]').fill('ContractSaleTest123');
  await salePage.locator('button[type=submit]').click();
  await salePage.locator('#main-view:not([hidden])').waitFor();
  await salePage.evaluate(() => navigate('/sale/contract'));
  await salePage.locator('#finance-contract-filter-apply').waitFor();
  assert.ok((await salePage.locator('#finance-contract-discount-select option').allTextContents()).some(label => label.includes(`QA Promotion ${suffix}`)));
  assert.equal(await salePage.locator('#add-finance-contract').count(), 0, 'Sale-only staff may read contracts but cannot open the finance write form');
  if (process.env.CENTER_EDU_VISUAL_CAPTURE_DIR) {
    await salePage.locator('.request-feedback').waitFor({ state: 'hidden' });
    const { mkdirSync } = await import('node:fs');
    const { join } = await import('node:path');
    mkdirSync(process.env.CENTER_EDU_VISUAL_CAPTURE_DIR, { recursive: true });
    await salePage.screenshot({ path: join(process.env.CENTER_EDU_VISUAL_CAPTURE_DIR, 'sale-contract-read-only.png'), fullPage: true });
  }
  const saleWriteStatus = await salePage.evaluate(async () => {
    const response = await fetch('/api/finance/contracts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    return response.status;
  });
  assert.equal(saleWriteStatus, 403, 'the API must reject Sale-only contract writes');
  console.log('PASS contract filters: Finance filters, Sale read-only list, and finance write denial');
} finally {
  await browser.close();
}
