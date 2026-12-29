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
    await page.screenshot({ path: join(captureDir, 'easyup-debt-report-desktop-20261229.png'), fullPage: true });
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
  const disclosure = mobilePage.locator('#screen [data-finance-filter-disclosure]');
  assert.equal(await disclosure.count(), 1, 'the long mobile debt filter should be grouped into one disclosure');
  assert.equal(await disclosure.evaluate(element => element.open), false, 'the long filter starts collapsed on mobile');
  const summary = disclosure.locator('summary');
  assert.equal(await summary.isVisible(), true, 'the collapsed filter has a visible keyboard-accessible control');
  const debtFilterCount = await disclosure.locator('.finance-report-filter-fields input, .finance-report-filter-fields select').count();
  assert.ok(debtFilterCount >= 10, `the debt route should retain its full filter set (${debtFilterCount})`);
  assert.ok((await summary.innerText()).includes(`${debtFilterCount} tiêu chí`));
  if (captureDir) {
    await mobilePage.screenshot({ path: join(captureDir, 'easyup-debt-report-mobile-collapsed-20261229.png'), fullPage: true });
  }
  await summary.focus();
  await mobilePage.keyboard.press('Enter');
  assert.equal(await disclosure.evaluate(element => element.open), true, 'the filter can be expanded with the keyboard');
  assert.equal(await disclosure.locator('.finance-report-filter-fields input:visible, .finance-report-filter-fields select:visible').count(), debtFilterCount);
  const search = disclosure.locator('input[name="tim_trong_bang"]');
  await search.fill('QA-REPORT-20261229');
  await mobilePage.locator('#request-feedback').waitFor({ state: 'hidden' });
  await mobilePage.waitForFunction(() => {
    const details = document.querySelector('#screen [data-finance-filter-disclosure]');
    return details?.open && /1 đang dùng/.test(details.querySelector('[data-finance-filter-count]')?.textContent || '');
  });
  if (captureDir) {
    await mobilePage.screenshot({ path: join(captureDir, 'easyup-debt-report-mobile-active-filter-20261229.png'), fullPage: true });
  }
  const expandedOverflow = await mobilePage.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert.equal(expandedOverflow, 0, 'expanding the long filter must keep page-level overflow at zero');
  for (const [width, expectedColumns] of [[390, 1], [768, 2], [1024, 4], [1280, 6]]) {
    await mobilePage.setViewportSize({ width, height: 844 });
    const columns = await mobilePage.locator('#screen .finance-report-filter-fields').evaluate(element =>
      getComputedStyle(element).gridTemplateColumns.split(' ').filter(Boolean).length);
    assert.equal(columns, expectedColumns, `the filter grid should use ${expectedColumns} column(s) at ${width}px`);
    const pageOverflow = await mobilePage.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert.equal(pageOverflow, 0, `the filter grid must not overflow the page at ${width}px`);
  }

  await mobilePage.setViewportSize({ width: 390, height: 844 });
  await mobilePage.evaluate(() => navigate('/report/finance/student_finance'));
  await mobilePage.locator('#screen [data-report-table] thead th').first().waitFor();
  const studentDisclosure = mobilePage.locator('#screen [data-finance-filter-disclosure]');
  assert.equal(await studentDisclosure.count(), 1, 'student-finance uses the same long-filter disclosure');
  assert.equal(await studentDisclosure.evaluate(element => element.open), false);
  const studentFilterCount = await studentDisclosure.locator('.finance-report-filter-fields input, .finance-report-filter-fields select').count();
  assert.ok(studentFilterCount >= 10, `student-finance should retain its full filter set (${studentFilterCount})`);
  await studentDisclosure.locator('summary').click();
  assert.equal(await studentDisclosure.locator('.finance-report-filter-fields input:visible, .finance-report-filter-fields select:visible').count(), studentFilterCount);
  await mobilePage.emulateMedia({ reducedMotion: 'reduce' });
  const chevronTransition = await studentDisclosure.locator('.finance-report-filter-chevron').evaluate(element => getComputedStyle(element).transitionDuration);
  const transitionSeconds = Math.max(...chevronTransition.split(',').map(value => Number.parseFloat(value) || 0));
  assert.ok(transitionSeconds <= 0.00001, 'filter disclosure motion stays at or below the app-wide 0.01ms reduced-motion limit');
  await mobileContext.close();
  console.log('PASS finance debt: 36 UI columns, four CSV tail headers, and mobile filter disclosure works on debt and student finance');
} finally {
  await browser.close();
}
