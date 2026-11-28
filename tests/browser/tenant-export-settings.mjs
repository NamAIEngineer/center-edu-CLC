import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.CENTER_EDU_TEST_BROWSER_MODULE || '/Users/nam/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const base = process.env.CENTER_EDU_TEST_BASE;
const password = process.env.CENTER_EDU_TEST_PASSWORD;
if (!base || !password) throw new Error('CENTER_EDU_TEST_BASE and CENTER_EDU_TEST_PASSWORD are required');
if (!['127.0.0.1', 'localhost'].includes(new URL(base).hostname)) throw new Error('Use a disposable local database');

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.setDefaultTimeout(10000);
try {
  await page.goto(base);
  await page.locator('[name=login]').fill('admin');
  await page.locator('[name=password]').fill(password);
  await page.locator('button[type=submit]').click();
  await page.locator('#main-view:not([hidden])').waitFor();
  await page.evaluate(() => navigate('/tenant/config_excel'));
  const row = page.locator('[data-w6-tenant-report][data-report-route="/report/training/attendance"]');
  const toggle = row.locator('[data-w6-tenant-toggle]');
  await toggle.waitFor();
  assert.equal(await toggle.isChecked(), true);
  assert.deepEqual((await page.locator('.w6-tenant-config thead th').allTextContents()).map(text => text.trim()),
    ['No.', 'Báo cáo', 'Tắt/bật excel báo cáo', 'Tất cả', '']);

  await toggle.uncheck({ force: true });
  await page.waitForFunction(() => document.querySelector('[data-report-route="/report/training/attendance"] [data-w6-tenant-toggle]')?.checked === false);
  await page.reload();
  await page.locator('#main-view:not([hidden])').waitFor();
  await page.evaluate(() => navigate('/tenant/config_excel'));
  await row.locator('[data-w6-tenant-toggle]').waitFor();
  assert.equal(await row.locator('[data-w6-tenant-toggle]').isChecked(), false);
  const exportUrl = `${base}/api/reports/export?route=%2Freport%2Ftraining%2Fattendance`;
  assert.equal((await page.request.get(exportUrl)).status(), 403);

  await page.evaluate(() => navigate('/report/training/attendance'));
  const excel = page.locator('#screen a[href*="/api/reports/export"], #screen #export-report').first();
  await excel.waitFor();
  await excel.click();
  await page.locator('#toast.show').getByText('Xuất Excel đang tắt cho báo cáo này.').waitFor();
  await page.evaluate(() => navigate('/tenant/config_excel'));
  await row.locator('[data-w6-tenant-toggle]').waitFor();

  const master = page.locator('[data-w6-tenant-master="true"]');
  await master.check({ force: true });
  await page.waitForFunction(() => document.querySelector('[data-report-route="/report/training/attendance"] [data-w6-tenant-toggle]')?.checked === true);
  assert.equal((await page.request.get(exportUrl)).status(), 200);
  console.log('PASS tenant Excel toggle, reload, download gate, and master switch');
} finally {
  await browser.close();
}
