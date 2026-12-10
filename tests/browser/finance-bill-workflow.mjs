import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.CENTER_EDU_TEST_BROWSER_MODULE || '/Users/nam/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const base = process.env.CENTER_EDU_TEST_BASE;
const password = process.env.CENTER_EDU_TEST_PASSWORD;
if (!base || !password || !['127.0.0.1', 'localhost'].includes(new URL(base).hostname)) throw new Error('Use a disposable local production database');

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage();
page.setDefaultTimeout(10000);
try {
  await page.goto(base);
  await page.locator('[name=login]').fill('admin');
  await page.locator('[name=password]').fill(password);
  await page.locator('button[type=submit]').click();
  await page.locator('#main-view:not([hidden])').waitFor();
  await page.evaluate(() => navigate('/finance/bill/index'));
  await page.locator('#add-finance-bill').click();
  const emptyDialog = page.getByRole('dialog', { name: 'Tạo hóa đơn' });
  await emptyDialog.waitFor();
  const customerOptionCount = await emptyDialog.locator('[name=customer_id] option').count();
  assert.equal(await emptyDialog.locator('.finance-bill-onboarding').isVisible(), customerOptionCount <= 1);
  await emptyDialog.getByRole('button', { name: 'Hủy' }).click();
  const suffix = String(Date.now());
  const branchId = await page.evaluate(async suffix =>
    (await api('/api/branch-manager/branches', { method: 'POST', body: { code: `BILL-${suffix}`, name: 'Billing Center' } })).data.id,
  suffix);
  await page.reload();
  await page.locator('#main-view:not([hidden])').waitFor();
  await page.locator('#branch-manager-scope select').selectOption(String(branchId));
  const studentId = await page.evaluate(async suffix => {
    const student = (await api('/api/students', { method: 'POST', body: {
      student_code: `BILL-HV-${suffix}`, full_name: 'AUDIT Invoice Student', email: `bill-${suffix}@example.test`, branch_id: document.querySelector('#branch-manager-scope select').value,
    } })).data;
    const course = (await api('/api/courses', { method: 'POST', body: {
      code: `BILL-COURSE-${suffix}`, name: 'AUDIT Invoice Course', level: 'A1', sessions_count: 8,
      hours: 12, fee_method: 'Theo khóa', fee: 500000, unit: 'Khóa', branch_id: document.querySelector('#branch-manager-scope select').value,
    } })).data;
    const classroom = (await api('/api/classes', { method: 'POST', body: {
      course_id: course.id, code: `BILL-CLASS-${suffix}`, name: 'AUDIT Invoice Class', status: 'OPEN', branch_id: document.querySelector('#branch-manager-scope select').value,
    } })).data;
    return { studentId: student.id, courseId: course.id, classId: classroom.id, classCode: classroom.code };
  }, suffix);
  await page.evaluate(() => navigate('/finance/bill/index'));
  await page.locator('#add-finance-bill').click();
  const dialog = page.getByRole('dialog', { name: 'Tạo hóa đơn' });
  await dialog.waitFor();
  await dialog.locator('[name=invoice_code]').fill(`BILL-UI-${suffix}`);
  await dialog.locator('[name=customer_id]').selectOption(String(studentId.studentId));
  const line = dialog.locator('.finance-bill-lines tbody tr').first();
  await line.locator('.bill-catalog').selectOption(`COURSE:${studentId.courseId}`);
  await line.locator('.bill-class').selectOption(String(studentId.classId));
  await line.locator('.bill-description').fill('Học phí thử');
  await line.locator('.bill-quantity').fill('2');
  await line.locator('.bill-price').fill('500000');
  await line.locator('.bill-discount').fill('100000');
  await dialog.locator('[data-payment=cash]').fill('300000');
  await dialog.locator('[data-payment=bank_transfer]').fill('200000');
  await dialog.locator('.finance-bill-add-due').click();
  await dialog.locator('.bill-due-date').fill('15/12/2026');
  await dialog.locator('.bill-due-amount').fill('400000');
  assert.match(await dialog.locator('[data-total]').innerText(), /900\.000/);
  assert.match(await dialog.locator('[data-debt]').innerText(), /400\.000/);
  const screenshotPath = process.env.CENTER_EDU_TEST_SCREENSHOT || `/tmp/center-edu-invoice-class-${suffix}.png`;
  await page.locator('#request-feedback').waitFor({ state: 'hidden' });
  await dialog.evaluate(el => { el.scrollTop = 0; });
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: screenshotPath, fullPage: true });
  await page.evaluate(() => { window.__billPrintCount = 0; window.print = () => { window.__billPrintCount += 1; }; });
  await dialog.getByRole('button', { name: 'Tạo & In hóa đơn' }).click();
  await dialog.waitFor({ state: 'detached' });
  assert.equal(await page.evaluate(() => window.__billPrintCount), 1);
  const created = await page.evaluate(async code => (await api('/api/finance/bills')).data.find(x => x.invoice_code === code), `BILL-UI-${suffix}`);
  assert.ok(created);
  const detail = await page.evaluate(async id => (await api(`/api/finance/bills/${id}`)).data, created.id);
  assert.equal(detail.total_amount, 900000);
  assert.equal(detail.payment_amount, 500000);
  assert.equal(detail.lines.length, 1);
  assert.equal(detail.lines[0].class_id, studentId.classId);
  assert.equal(detail.lines[0].class_code, studentId.classCode);
  assert.equal(detail.class_code, studentId.classCode);
  assert.equal(detail.due_dates[0].amount, 400000);
  await page.reload();
  await page.locator('#screen table tbody tr', { hasText: `BILL-UI-${suffix}` }).waitFor();
  await page.locator('.finance-bill-edit').filter({ hasText: `BILL-UI-${suffix}` }).first().click();
  const edit = page.getByRole('dialog', { name: 'Sửa hóa đơn' });
  await edit.waitFor();
  assert.equal(await edit.locator('.bill-description').inputValue(), 'Học phí thử');
  assert.equal(await edit.locator('.bill-class').inputValue(), String(studentId.classId));
  await edit.locator('.bill-description').fill('Học phí cập nhật');
  await edit.getByRole('button', { name: 'Lưu hóa đơn' }).click();
  await edit.waitFor({ state: 'detached' });
  const updated = await page.evaluate(async id => (await api(`/api/finance/bills/${id}`)).data, created.id);
  assert.equal(updated.lines[0].description, 'Học phí cập nhật');
  assert.equal(updated.lines[0].class_id, studentId.classId);
  await page.evaluate(async id => financeBillViewModal(id), created.id);
  const detailTable = page.locator('.finance-bill-line-table').last();
  await detailTable.waitFor();
  assert.equal(await detailTable.locator('tbody tr').first().locator('td').nth(1).innerText(), 'AUDIT Invoice Class');
  await page.screenshot({ path: screenshotPath.replace('.png', '-view.png'), fullPage: true });
  console.log(`PASS invoice UI: class link, lines, payments, due date, totals, print, create/edit/reload; screenshot=${screenshotPath}`);
} finally {
  await browser.close();
}
