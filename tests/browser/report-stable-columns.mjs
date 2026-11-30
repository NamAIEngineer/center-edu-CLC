import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.CENTER_EDU_TEST_BROWSER_MODULE || '/Users/nam/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const base = process.env.CENTER_EDU_TEST_BASE;
const password = process.env.CENTER_EDU_TEST_PASSWORD;
if (!base || !password) throw new Error('CENTER_EDU_TEST_BASE and CENTER_EDU_TEST_PASSWORD are required');
if (!['127.0.0.1', 'localhost'].includes(new URL(base).hostname)) throw new Error('Use a disposable local database');

const expected = {
  '/report/training/register_learning': ['No.', 'Tên học viên', 'Trường học', 'Đã học/ Số buổi ghi danh', 'Số buổi đăng ký', 'Ngày đăng ký học', 'Lớp đăng ký', 'Mã lớp', 'Khóa học đăng ký', 'Trạng thái', 'Ngày bắt đầu học', 'Ngày kết thúc'],
  '/report/training/student_pause': ['No.', 'Tên học viên', 'Số buổi đã học/ Số buổi ghi danh', 'Số buổi đăng ký', 'Ngày đăng ký học', 'Lớp đăng ký', 'Mã lớp', 'Khóa học đăng ký', 'Ngày bắt đầu học', 'Ngày kết thúc'],
};
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage();
page.setDefaultTimeout(10000);
try {
  await page.goto(base);
  await page.locator('[name=login]').fill('admin');
  await page.locator('[name=password]').fill(password);
  await page.locator('button[type=submit]').click();
  await page.locator('#main-view:not([hidden])').waitFor();
  for (const [route, labels] of Object.entries(expected)) {
    await page.evaluate(target => navigate(target), route);
    await page.locator('#screen [data-report-table] thead th').first().waitFor();
    const headers = await page.locator('#screen [data-report-table] thead th').allTextContents();
    assert.deepEqual(headers.map(value => value.trim()), labels);
    const csv = await page.evaluate(async target => {
      const response = await fetch(`/api/reports/export?route=${encodeURIComponent(target)}`);
      if (!response.ok) throw new Error(`Export returned ${response.status}`);
      return (await response.text()).split(/\r?\n/)[0];
    }, route);
    assert.deepEqual(csv.replace(/^\uFEFF/, '').split(','), labels);
    console.log(`PASS ${route}: ${labels.length} stable UI and CSV columns`);
  }
} finally {
  await browser.close();
}
