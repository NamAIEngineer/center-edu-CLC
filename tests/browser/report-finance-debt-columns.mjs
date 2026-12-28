import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.CENTER_EDU_TEST_BROWSER_MODULE || '/Users/nam/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const base = process.env.CENTER_EDU_TEST_BASE;
const password = process.env.CENTER_EDU_TEST_PASSWORD;
const captureDir = process.env.CENTER_EDU_VISUAL_CAPTURE_DIR;
if (!base || !password) throw new Error('CENTER_EDU_TEST_BASE and CENTER_EDU_TEST_PASSWORD are required');
if (!['127.0.0.1', 'localhost'].includes(new URL(base).hostname)) throw new Error('Use a disposable local database');

const expectedTail = [
  'Số buổi đã học',
  'Số buổi ghi danh không hợp đồng',
  'Số buổi đăng ký (khởi tạo ban đầu, không hợp đồng)',
  'Ngày đăng ký học',
];
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage();
page.setDefaultTimeout(10000);
try {
  await page.goto(base);
  await page.locator('[name=login]').fill('admin');
  await page.locator('[name=password]').fill(password);
  await page.locator('button[type=submit]').click();
  await page.locator('#main-view:not([hidden])').waitFor();
  await page.evaluate(() => navigate('/report/finance/debt'));
  await page.locator('#screen [data-report-table] thead th').first().waitFor();
  const headers = (await page.locator('#screen [data-report-table] thead th').allTextContents()).map(text => text.trim());
  assert.equal(headers.length, 36);
  assert.deepEqual(headers.slice(-4), expectedTail);
  await page.locator('#request-feedback').waitFor({ state: 'hidden' });

  const response = await page.request.get(`${base}/api/reports/export?route=%2Freport%2Ffinance%2Fdebt`);
  assert.equal(response.status(), 200);
  const csvHeader = (await response.text()).split(/\r?\n/)[0];
  for (const label of expectedTail) assert.ok(csvHeader.includes(label), `CSV is missing ${label}`);
  if (captureDir) {
    mkdirSync(captureDir, { recursive: true });
    await page.screenshot({ path: join(captureDir, 'easyup-debt-report-desktop-latest-main-20261228.png'), fullPage: true });
  }

  const mobileContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const mobilePage = await mobileContext.newPage();
  mobilePage.setDefaultTimeout(10000);
  await mobilePage.goto(base);
  await mobilePage.locator('[name=login]').fill('admin');
  await mobilePage.locator('[name=password]').fill(password);
  await mobilePage.locator('button[type=submit]').click();
  await mobilePage.locator('#main-view:not([hidden])').waitFor();
  await mobilePage.evaluate(() => navigate('/report/finance/debt'));
  await mobilePage.locator('#screen [data-report-table] thead th').first().waitFor();
  await mobilePage.locator('#request-feedback').waitFor({ state: 'hidden' });
  const overflow = await mobilePage.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert.equal(overflow, 0, 'the debt report must not cause page-level horizontal overflow on mobile');
  if (captureDir) {
    await mobilePage.screenshot({ path: join(captureDir, 'easyup-debt-report-mobile-latest-main-20261228.png'), fullPage: true });
  }
  await mobileContext.close();
  console.log('PASS finance debt: 36 UI columns, four new CSV headers, and 390px layout without page overflow');
} finally {
  await browser.close();
}
