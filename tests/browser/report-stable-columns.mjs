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

  await page.evaluate(() => navigate('/report/teacher/sth/index'));
  await page.getByRole('heading', { name: 'Thống kê giờ dạy giáo viên', exact: true }).waitFor();
  const vietnamDate = Object.fromEntries(new Intl.DateTimeFormat('en', {
    timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date()).filter(part => part.type !== 'literal').map(part => [part.type, part.value]));
  const expectedFrom = `01-${vietnamDate.month}-${vietnamDate.year}`;
  const expectedTo = `${vietnamDate.day}-${vietnamDate.month}-${vietnamDate.year}`;
  const fromDate = page.locator('#screen [name="from_date"]');
  const toDate = page.locator('#screen [name="to_date"]');
  await fromDate.waitFor();
  await page.waitForFunction(({ from, to }) => (
    document.querySelector('#screen [name="from_date"]')?.value === from
    && document.querySelector('#screen [name="to_date"]')?.value === to
  ), { from: expectedFrom, to: expectedTo });
  assert.equal(await fromDate.inputValue(), expectedFrom, 'teacher-hours start filter defaults to the first day of this month');
  assert.equal(await toDate.inputValue(), expectedTo, 'teacher-hours end filter defaults to today in Vietnam');
  const teacherHeaders = (await page.locator('#screen [data-report-table] thead th').allTextContents()).map(value => value.trim());
  assert.equal(teacherHeaders[9], `01/${vietnamDate.month}/${vietnamDate.year}`, 'first data column uses the visible start date');
  assert.equal(teacherHeaders.at(-1), `${vietnamDate.day}/${vietnamDate.month}/${vietnamDate.year}`, 'last data column uses the visible end date');
  console.log('PASS /report/teacher/sth/index: visible date filters match dynamic report date columns');
} finally {
  await browser.close();
}
