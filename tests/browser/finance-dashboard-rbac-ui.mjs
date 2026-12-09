import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.CENTER_EDU_TEST_BROWSER_MODULE || '/Users/nam/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const base = process.env.CENTER_EDU_TEST_BASE;
const password = process.env.CENTER_EDU_TEST_PASSWORD;
if (!base || !password || !['localhost', '127.0.0.1'].includes(new URL(base).hostname)) {
  throw new Error('Set CENTER_EDU_TEST_BASE and CENTER_EDU_TEST_PASSWORD for a disposable local server');
}

const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const financeRequests = [];
  page.on('request', request => {
    if (new URL(request.url()).pathname === '/api/dashboard/finance') financeRequests.push(request.url());
  });
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  await page.locator('[name=login]').fill('admin');
  await page.locator('[name=password]').fill(password);
  await page.locator('button[type=submit]').click();
  await page.locator('#main-view:not([hidden])').waitFor();
  await page.evaluate(() => {
    window.CenterEdu.state.user.role = 'STAFF';
    window.CenterEdu.state.policy = { allowed_routes: ['/dashboard/crm'], allowed_actions: ['read'] };
    window.history.pushState({}, '', '/dashboard/crm');
    window.dispatchEvent(new PopStateEvent('popstate'));
  });
  financeRequests.length = 0;
  await page.getByText('Cần quyền Quản lý tài chính để xem các số liệu trên bảng điều khiển.').waitFor();
  await page.waitForLoadState('networkidle');
  assert.deepEqual(financeRequests, [], 'CRM-only staff UI must not request finance totals');

  const errorPage = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await errorPage.goto(base, { waitUntil: 'domcontentloaded' });
  await errorPage.locator('[name=login]').fill('admin');
  await errorPage.locator('[name=password]').fill(password);
  await errorPage.locator('button[type=submit]').click();
  await errorPage.locator('#main-view:not([hidden])').waitFor();
  await errorPage.evaluate(() => {
    window.history.pushState({}, '', '/dashboard/finance');
    window.dispatchEvent(new PopStateEvent('popstate'));
  });
  await errorPage.locator('.finance-dashboard-grid').waitFor();
  await errorPage.evaluate(async () => {
    const module = await import('/modules/finance_dashboard.js');
    const host = {};
    module.register(host);
    window.__dashboardRetryCount = 0;
    const context = {
      state: { user: { role: 'ADMIN' } },
      api: async () => {
        window.__dashboardRetryCount += 1;
        if (window.__dashboardRetryCount === 1) throw new TypeError('Failed to fetch');
        return { data: { today_contract_count: 0, today_contract_amount_vnd: 0, today_bill_count: 0, monthly_chart: [], active_promotions: [] } };
      },
    };
    const testRoot = document.createElement('div');
    testRoot.id = 'finance-network-error-test';
    Object.assign(testRoot.style, {
      position: 'fixed', top: '100px', left: '50%', transform: 'translateX(-50%)',
      width: 'min(720px, calc(100vw - 32px))', padding: '20px', zIndex: '100000',
      background: '#fff', border: '1px solid #d9dfeb', boxShadow: '0 8px 28px #17203333',
    });
    document.body.append(testRoot);
    await host.renderFinanceDashboard(testRoot, context);
  });
  const networkMessage = 'Không kết nối được máy chủ. Kiểm tra kết nối rồi thử tải lại.';
  const testRoot = errorPage.locator('#finance-network-error-test');
  await testRoot.getByRole('alert').getByText(networkMessage).waitFor();
  assert.equal(await errorPage.getByText('Failed to fetch', { exact: false }).count(), 0, 'raw browser network error must stay hidden');
  const errorScreenshot = process.env.CENTER_EDU_ERROR_SCREENSHOT;
  if (errorScreenshot) {
    mkdirSync(dirname(errorScreenshot), { recursive: true });
    await errorPage.screenshot({ path: errorScreenshot, fullPage: true });
  }
  await testRoot.locator('[data-retry]').click();
  await testRoot.locator('.finance-dashboard-grid').waitFor();
  assert.equal(await errorPage.evaluate(() => window.__dashboardRetryCount), 2, 'retry should make a fresh API request');
  console.log('Finance dashboard UI boundary PASS: CRM-only staff receives no finance data; failed loads show localized retry feedback and retry recovers.');
} finally {
  await browser.close();
}
