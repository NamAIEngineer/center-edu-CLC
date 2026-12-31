import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.CENTER_EDU_TEST_BROWSER_MODULE || '/Users/nam/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const base = process.env.CENTER_EDU_TEST_BASE;
const password = process.env.CENTER_EDU_TEST_PASSWORD;
if (!base || !password || !['localhost', '127.0.0.1'].includes(new URL(base).hostname)) {
  throw new Error('Set CENTER_EDU_TEST_BASE and CENTER_EDU_TEST_PASSWORD for a disposable local server');
}

const marker = `QA-DASHBOARD-PROMOTION-${Date.now()}`;
const displayName = 'Ưu đãi kiểm thử';
const today = new Date();
const iso = date => new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const startDate = iso(today);
const end = new Date(today); end.setDate(end.getDate() + 7);
const endDate = iso(end);
const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  await page.locator('[name=login]').fill('admin');
  await page.locator('[name=password]').fill(password);
  await page.locator('button[type=submit]').click();
  await page.locator('#main-view:not([hidden])').waitFor();
  const created = await page.evaluate(async payload => window.CenterEdu.api('/api/generated/screens', { method: 'POST', body: payload }), {
    route: '/crm/discount',
    data: { code: marker, name: displayName, start_date: startDate, end_date: endDate, status: 'Hoạt động', discount_value: 0, discount_type: 'VND' },
  });
  assert.ok(created?.data?.id, 'temporary active promotion should be created through the local API');
  const suffix = String(Date.now());
  const fixtures = await page.evaluate(async payload => {
    const contract = await window.CenterEdu.api('/api/finance/contracts', { method: 'POST', body: payload.contract });
    const bill = await window.CenterEdu.api('/api/finance/bills', { method: 'POST', body: payload.bill });
    return { contract: contract.data, bill: bill.data };
  }, {
    contract: { contract_code: `QA-DASH-CONTRACT-${suffix}`, package_name: 'QA dashboard chart', created_date: startDate, total_amount: 900000, paid_amount: 150000, contract_status: 'ACTIVE' },
    bill: { invoice_code: `QA-DASH-BILL-${suffix}`, contract_code: `QA-DASH-CONTRACT-${suffix}`, customer_name: 'QA dashboard chart', payment_amount: 125000, invoice_date: startDate },
  });
  assert.ok(fixtures.contract?.id && fixtures.bill?.id, 'temporary contract and bill should persist through their APIs');
  await page.evaluate(async id => window.CenterEdu.api(`/api/finance/bills/${id}/confirm`, { method: 'POST', body: {} }), fixtures.bill.id);
  await page.evaluate(() => {
    window.history.pushState({}, '', '/dashboard/finance');
    window.dispatchEvent(new PopStateEvent('popstate'));
  });
  await page.locator('.finance-dashboard-promotions').getByText(displayName, { exact: false }).waitFor();
  const totalText = await page.locator('.finance-dashboard-promo-summary').locator('strong').first().innerText();
  assert.ok(Number(totalText) >= 1, 'active promotion summary should include the new offer');
  await page.locator('.finance-dashboard-chart [data-month]').nth(2).waitFor();
  await page.locator('.finance-dashboard-chart rect[data-chart-series="collected_vnd"]').first().waitFor();
  assert.equal(await page.locator('.finance-dashboard-chart [data-month]').count(), 3, 'chart should use the three recent calendar months');
  assert.equal(await page.locator('.finance-dashboard-chart rect[data-chart-series="estimated_revenue_vnd"]').count(), 1);
  assert.equal(await page.locator('.finance-dashboard-chart rect[data-chart-series="collected_vnd"]').count(), 1);
  assert.equal(await page.locator('.finance-dashboard-chart rect[data-chart-series="debt_vnd"]').count(), 1);
  assert.equal(await page.locator('.finance-dashboard-chart circle').count(), 3, 'target spline should have one point per month');
  assert.equal(await page.locator('.finance-dashboard-chart circle title').evaluateAll(nodes => nodes.every(node => node.textContent.includes('0 VND'))), true, 'annual target should not be guessed as a monthly target');
  assert.match(await page.locator('.finance-dashboard-contract').innerText(), /Hợp đồng\s+1[\s\S]*Tiền hợp đồng\s+900\.000 VND[\s\S]*Hóa đơn\s+1/);
  await page.locator('.finance-dashboard-legend [data-series="debt_vnd"]').click();
  assert.equal(await page.locator('.finance-dashboard-chart rect[data-chart-series="debt_vnd"]').evaluateAll(nodes => nodes.filter(node => getComputedStyle(node).display === 'none').length), 1);
  await page.locator('.finance-dashboard-legend [data-series="debt_vnd"]').click();
  await page.locator('.finance-dashboard-legend [data-series="target_vnd"]').click();
  assert.equal(await page.locator('.finance-dashboard-chart g[data-chart-series="target_vnd"]').evaluate(node => getComputedStyle(node).display), 'none', 'target spline should toggle with its legend control');
  await page.locator('.finance-dashboard-legend [data-series="target_vnd"]').click();
  await page.locator('.toast').waitFor({ state: 'hidden', timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(300);
  const screenshot = process.env.CENTER_EDU_PROMO_SCREENSHOT;
  if (screenshot) {
    await page.locator('.request-feedback').waitFor({ state: 'hidden' });
    await page.waitForFunction(() => !document.querySelector('#screen.route-content-enter'));
    fs.mkdirSync(path.dirname(screenshot), { recursive: true });
    await page.screenshot({ path: screenshot, fullPage: true });
  }
  const mobilePage = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await mobilePage.goto(base, { waitUntil: 'domcontentloaded' });
  await mobilePage.locator('[name=login]').fill('admin');
  await mobilePage.locator('[name=password]').fill(password);
  await mobilePage.locator('button[type=submit]').click();
  await mobilePage.locator('#main-view:not([hidden])').waitFor();
  await mobilePage.evaluate(() => navigate('/dashboard/finance'));
  await mobilePage.locator('.finance-dashboard-chart').waitFor();
  await mobilePage.locator('.finance-dashboard-promotions').getByText(displayName, { exact: false }).waitFor();
  const mobileLayout = await mobilePage.evaluate(() => {
    const chart = document.querySelector('.finance-dashboard-chart');
    const card = chart?.closest('.card');
    const rect = card?.getBoundingClientRect();
    return {
      viewport: window.innerWidth,
      document: document.documentElement.scrollWidth,
      chartVisible: Boolean(chart?.getClientRects().length),
      cardLeft: rect?.left ?? null,
      cardRight: rect?.right ?? null,
    };
  });
  assert.equal(mobileLayout.viewport, 390);
  assert.equal(mobileLayout.document, 390, 'populated finance dashboard must not overflow at mobile width');
  assert.equal(mobileLayout.chartVisible, true, 'finance chart should remain visible on mobile');
  assert.ok(mobileLayout.cardLeft >= 0 && mobileLayout.cardRight <= 391, 'chart card must remain inside the mobile viewport');
  const mobileScreenshot = process.env.CENTER_EDU_PROMO_MOBILE_SCREENSHOT;
  if (mobileScreenshot) {
    await mobilePage.locator('.request-feedback').waitFor({ state: 'hidden' });
    await mobilePage.waitForFunction(() => !document.querySelector('#screen.route-content-enter'));
    fs.mkdirSync(path.dirname(mobileScreenshot), { recursive: true });
    await mobilePage.screenshot({ path: mobileScreenshot, fullPage: true });
  }
  console.log('Finance dashboard promotion projection and populated 390px layout PASS.');
} finally {
  await browser.close();
}
