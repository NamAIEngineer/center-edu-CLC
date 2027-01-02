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
async function captureAfterRouteSettles(targetPage, filename) {
  if (!captureDir) return;
  await targetPage.waitForTimeout(280);
  await targetPage.waitForFunction(() => {
    const screen = document.querySelector('#screen');
    return !screen || (!screen.classList.contains('route-content-enter')
      && screen.getAnimations().every(animation => animation.playState === 'finished' || animation.playState === 'idle'));
  }, null, { timeout: 3000 });
  await targetPage.screenshot({ path: join(captureDir, filename), fullPage: true });
}
function reportRow(targetPage, contractCode) {
  return targetPage.locator('#screen [data-report-table] tbody tr').filter({ hasText: contractCode });
}
function csvColumnCount(line) {
  let count = 1;
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    if (line[index] === '"') {
      if (quoted && line[index + 1] === '"') index += 1;
      else quoted = !quoted;
    } else if (line[index] === ',' && !quoted) count += 1;
  }
  return count;
}
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage();
page.setDefaultTimeout(10000);
try {
  await page.goto(base);
  await page.locator('[name=login]').fill('admin');
  await page.locator('[name=password]').fill(password);
  await page.locator('button[type=submit]').click();
  await page.locator('#main-view:not([hidden])').waitFor();
  const fixture = await page.evaluate(async suffix => {
    const branch = (await CenterEdu.api('/api/branch-manager/branches')).data[0];
    if (!branch) throw new Error('The disposable report fixture needs a branch');
    const records = [];
    for (const [key, contractDate, invoiceDate] of [
      ['MATCH', '2026-12-01', '2026-11-30'],
      ['OUTSIDE', '2026-11-30', '2026-12-01'],
    ]) {
      const student = (await CenterEdu.api('/api/students', { method: 'POST', body: {
        student_code: `QA-REPORT-${key}-${suffix}`, full_name: `Học viên báo cáo ${key} ${suffix}`,
        email: `qa-report-${key}-${suffix}@example.test`, branch_id: branch.id,
      } })).data;
      const contractCode = `QA-REPORT-${key}-${suffix}`;
      await CenterEdu.api('/api/finance/contracts', { method: 'POST', body: {
        contract_code: contractCode, customer_type: 'STUDENT', student_id: student.id,
        account_id: student.id, created_date: contractDate, total_amount: 500000,
        paid_amount: 100000, payment_status: 'PARTIAL', contract_status: 'ACTIVE',
      } });
      await CenterEdu.api('/api/finance/bills', { method: 'POST', body: {
        invoice_code: `INV-${contractCode}`, contract_code: contractCode,
        customer_type: 'STUDENT', customer_id: student.id, customer_name: student.full_name,
        invoice_date: invoiceDate, total_amount: 500000, payment_amount: 100000,
        payment_method: 'cash',
        lines: [{ description: 'QA invoice line', quantity: 1, unit_price: 500000 }],
        payments: [{ method: 'cash', amount: 100000 }], due_dates: [],
      } });
      records.push(contractCode);
    }
    return { matchingContract: records[0], outsideContract: records[1] };
  }, String(Date.now()));
  await page.evaluate(() => navigate('/report/finance/debt'));
  await page.locator('#screen [data-report-table] thead th').first().waitFor();
  const headers = (await page.locator('#screen [data-report-table] thead th').allTextContents()).map(text => text.trim());
  assert.equal(headers.length, 39);
  assert.deepEqual(headers.slice(-4), expectedTail);
  await reportRow(page, fixture.matchingContract).waitFor();
  await reportRow(page, fixture.outsideContract).waitFor();
  await page.locator('#request-feedback').waitFor({ state: 'hidden' });

  const response = await page.request.get(`${base}/api/reports/export?route=%2Freport%2Ffinance%2Fdebt`);
  assert.equal(response.status(), 200);
  const csvHeader = (await response.text()).split(/\r?\n/)[0];
  assert.equal(csvColumnCount(csvHeader), 39, 'the debt CSV uses the same 39 columns as the table');
  for (const label of expectedTail) assert.ok(csvHeader.includes(label), `CSV is missing ${label}`);
  if (captureDir) mkdirSync(captureDir, { recursive: true });
  await captureAfterRouteSettles(page, 'easyup-debt-report-desktop.png');

  for (const [name, value] of [['from_date_bill', '30/11/2026'], ['to_date_bill', '30/11/2026']]) {
    const control = page.locator(`#screen input[name="${name}"]`);
    await control.fill(value);
    await control.press('Tab');
    await reportRow(page, fixture.matchingContract).waitFor();
  }
  await reportRow(page, fixture.outsideContract).waitFor({ state: 'detached' });
  await captureAfterRouteSettles(page, 'easyup-debt-report-invoice-date-filtered-desktop.png');
  const exportHref = await page.locator('#screen .report-export').getAttribute('data-export-href');
  assert.ok(exportHref, 'the filtered finance report must expose its current CSV export URL');
  const filteredCsv = await page.request.get(new URL(exportHref, base).toString());
  assert.equal(filteredCsv.status(), 200);
  const csvText = await filteredCsv.text();
  assert.ok(csvText.includes(fixture.matchingContract), 'filtered CSV should contain the invoice-date match');
  assert.ok(!csvText.includes(fixture.outsideContract), 'filtered CSV should exclude the other invoice date');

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
  await captureAfterRouteSettles(mobilePage, 'easyup-debt-report-mobile-collapsed.png');
  await summary.focus();
  await mobilePage.keyboard.press('Enter');
  assert.equal(await disclosure.evaluate(element => element.open), true, 'the filter can be expanded with the keyboard');
  assert.equal(await disclosure.locator('.finance-report-filter-fields input:visible, .finance-report-filter-fields select:visible').count(), debtFilterCount);
  const search = disclosure.locator('input[name="tim_trong_bang"]');
  await search.fill(`INV-${fixture.matchingContract}`);
  await reportRow(mobilePage, fixture.matchingContract).waitFor();
  await reportRow(mobilePage, fixture.outsideContract).waitFor({ state: 'detached' });
  await mobilePage.locator('#request-feedback').waitFor({ state: 'hidden' });
  await mobilePage.waitForFunction(() => {
    const details = document.querySelector('#screen [data-finance-filter-disclosure]');
    return details?.open && /1 đang dùng/.test(details.querySelector('[data-finance-filter-count]')?.textContent || '');
  });
  await captureAfterRouteSettles(mobilePage, 'easyup-debt-report-mobile-filter-open.png');
  const expandedOverflow = await mobilePage.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert.equal(expandedOverflow, 0, 'expanding the long filter must keep page-level overflow at zero');
  for (const [width, expectedColumns] of [[390, 1], [768, 2], [1024, 4], [1280, 4], [1440, 4]]) {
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
  await captureAfterRouteSettles(mobilePage, 'easyup-student-finance-mobile-collapsed.png');
  const studentFilterCount = await studentDisclosure.locator('.finance-report-filter-fields input, .finance-report-filter-fields select').count();
  assert.ok(studentFilterCount >= 10, `student-finance should retain its full filter set (${studentFilterCount})`);
  await studentDisclosure.locator('summary').click();
  assert.equal(await studentDisclosure.locator('.finance-report-filter-fields input:visible, .finance-report-filter-fields select:visible').count(), studentFilterCount);
  await captureAfterRouteSettles(mobilePage, 'easyup-student-finance-mobile-filter-open.png');
  await mobilePage.emulateMedia({ reducedMotion: 'reduce' });
  const chevronTransition = await studentDisclosure.locator('.finance-report-filter-chevron').evaluate(element => getComputedStyle(element).transitionDuration);
  const transitionSeconds = Math.max(...chevronTransition.split(',').map(value => Number.parseFloat(value) || 0));
  assert.ok(transitionSeconds <= 0.00001, 'filter disclosure motion stays at or below the app-wide 0.01ms reduced-motion limit');
  await mobileContext.close();

  await page.evaluate(() => navigate('/report/finance/student_finance'));
  await page.locator('#screen [data-report-table] thead th').first().waitFor();
  const studentFinanceHeaders = (await page.locator('#screen [data-report-table] thead th').allTextContents()).map(text => text.trim());
  assert.equal(studentFinanceHeaders.length, 42);
  assert.deepEqual(studentFinanceHeaders.slice(8, 15), [
    'Đã Đóng', 'Chờ duyệt', 'Số tiền phải thu', 'Còn nợ', 'Nợ xấu', 'Thu dư', 'Gói học phí',
  ]);
  assert.deepEqual(studentFinanceHeaders.slice(-4), ['Học nợ', 'Ví CO', 'Tiến độ học', 'Trạng thái học phí']);
  const studentCsvResponse = await page.request.get(`${base}/api/reports/export?route=%2Freport%2Ffinance%2Fstudent_finance`);
  assert.equal(studentCsvResponse.status(), 200);
  const studentCsvHeader = (await studentCsvResponse.text()).split(/\r?\n/)[0];
  assert.equal(csvColumnCount(studentCsvHeader), 42, 'the student-finance CSV uses the same 42 columns as the table');
  await captureAfterRouteSettles(page, 'easyup-student-finance-desktop.png');
  console.log('PASS finance reports: 39 debt columns, 42 student-finance columns, CSV headers, and mobile filter disclosure');
} finally {
  await browser.close();
}
