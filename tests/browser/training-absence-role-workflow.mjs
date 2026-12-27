import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.CENTER_EDU_TEST_BROWSER_MODULE || '/Users/nam/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const base = process.env.CENTER_EDU_TEST_BASE;
const adminPassword = process.env.CENTER_EDU_TEST_PASSWORD;
const teacherLogin = process.env.CENTER_EDU_TEST_TEACHER_LOGIN;
const teacherPassword = process.env.CENTER_EDU_TEST_TEACHER_PASSWORD;
const assignedStudent = process.env.CENTER_EDU_TEST_ASSIGNED_STUDENT;
const assignedClass = process.env.CENTER_EDU_TEST_ASSIGNED_CLASS;
const assignedClassOption = process.env.CENTER_EDU_TEST_ASSIGNED_CLASS_OPTION;
const otherStudent = process.env.CENTER_EDU_TEST_OTHER_STUDENT;
const evidence = resolve(process.env.CENTER_EDU_VISUAL_CAPTURE_DIR || '/tmp/center-edu-training-absence-role-workflow');
if (!base || !adminPassword || !teacherLogin || !teacherPassword || !assignedStudent || !assignedClass || !assignedClassOption || !otherStudent) {
  throw new Error('Disposable local API and synthetic role fixture variables are required');
}
if (!['127.0.0.1', 'localhost'].includes(new URL(base).hostname)) throw new Error('Use a disposable local database');
mkdirSync(evidence, { recursive: true });

const browser = await chromium.launch({ headless: true });
const errors = [];
const login = async (page, username, password) => {
  await page.goto(base);
  await page.locator('[name=login]').fill(username);
  await page.locator('[name=password]').fill(password);
  await page.locator('button[type=submit]').click();
  await page.locator('#main-view:not([hidden])').waitFor();
};
const openAbsence = async (page) => {
  await page.evaluate(() => navigate('/training/absent-v2'));
  await page.locator('#screen h1').filter({ hasText: 'Xin nghỉ' }).waitFor();
  await page.locator('#screen .table-card tbody tr').first().waitFor();
  await page.waitForTimeout(1100);
};
try {
  const adminPage = await browser.newPage({ viewport: { width: 1440, height: 960 } });
  adminPage.on('pageerror', error => errors.push(error.message));
  await login(adminPage, 'admin', adminPassword);
  await openAbsence(adminPage);
  const adminTable = await adminPage.locator('#screen .table-card table').innerText();
  assert.ok(adminTable.includes(assignedStudent), 'the saved absence row should display the linked student name');
  assert.ok(adminTable.includes(assignedClass), 'the saved absence row should display the linked class');
  assert.ok(adminTable.includes('Chưa phê duyệt'), 'new absence requests should show their pending status');
  assert.ok(!adminTable.includes('14:15') && !adminTable.includes('Thứ 6'), 'the renderer must not invent a timetable slot');
  await adminPage.screenshot({ path: join(evidence, 'admin-absence-list-linked-labels.png'), fullPage: true });

  await adminPage.getByRole('button', { name: 'Thêm mới' }).click();
  const modal = adminPage.locator('.training-mutation-modal');
  await modal.waitFor();
  await modal.locator('select[name=student_id]').selectOption({ label: assignedStudent });
  await modal.locator('select[name=class_id]').selectOption({ label: assignedClassOption });
  await modal.locator('input[name=from_date]').fill('2026-12-30');
  await modal.locator('input[name=to_date]').fill('2026-12-31');
  await modal.locator('[name=reason]').fill('Browser created QA absence');
  await adminPage.screenshot({ path: join(evidence, 'admin-absence-create-form.png'), fullPage: true });
  const [saveResponse] = await Promise.all([
    adminPage.waitForResponse(response => response.url().endsWith('/api/generated/screens')
      && response.request().method() === 'POST'),
    modal.locator('button[type=submit]').click(),
  ]);
  assert.equal(saveResponse.status(), 201, await saveResponse.text());
  await adminPage.getByText('Browser created QA absence', { exact: false }).waitFor();
  await adminPage.waitForTimeout(1050);
  const savedTable = await adminPage.locator('#screen .table-card table').innerText();
  assert.ok(savedTable.includes('30/12/2026 - 31/12/2026') || savedTable.includes('2026-12-30 - 2026-12-31'));
  await adminPage.screenshot({ path: join(evidence, 'admin-absence-after-save.png'), fullPage: true });

  const staffContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const staffPage = await staffContext.newPage();
  staffPage.on('pageerror', error => errors.push(error.message));
  await login(staffPage, teacherLogin, teacherPassword);
  await openAbsence(staffPage);
  const staffTable = await staffPage.locator('#screen .table-card table').innerText();
  assert.ok(staffTable.includes(assignedStudent), 'teacher-capable staff should see their assigned class absence');
  assert.ok(!staffTable.includes(otherStudent), 'teacher-capable staff must not see another teacher\'s class');
  assert.equal(await staffPage.getByRole('button', { name: 'Thêm mới' }).count(), 0,
    'a teacher plus Sale account without a training write group must not see a dead-end create action');
  assert.equal(await staffPage.locator('.modal-backdrop').count(), 0);
  const mobileTable = staffPage.locator('#screen .table-card .table-wrap');
  assert.equal(await mobileTable.getAttribute('role'), 'region');
  assert.equal(await mobileTable.getAttribute('tabindex'), '0');
  assert.ok(await mobileTable.evaluate(element => element.scrollWidth > element.clientWidth),
    'the narrow screen should keep readable table columns inside a horizontal scroll region');
  await mobileTable.evaluate(element => { element.scrollLeft = 0; });
  await mobileTable.focus();
  await staffPage.keyboard.press('ArrowRight');
  assert.ok(await mobileTable.evaluate(element => element.scrollLeft > 0),
    'keyboard users should be able to scroll the focused table region horizontally');
  await mobileTable.evaluate(element => { element.scrollLeft = 0; element.blur(); });
  assert.equal(await staffPage.locator('#screen .training-status-summary').evaluate(element =>
    getComputedStyle(element).gridTemplateColumns.split(' ').length), 2,
  'the five status summaries should use a readable two-column layout on mobile');
  assert.equal(await staffPage.getByText('Vuốt ngang bảng để xem đủ thông tin').count(), 1);
  assert.equal(await staffPage.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true,
    'the screen must remain vertically usable without widening the document');
  await staffPage.screenshot({ path: join(evidence, 'sale-teacher-mobile-scoped-list.png'), fullPage: true });
  await staffPage.setViewportSize({ width: 768, height: 900 });
  assert.equal(await staffPage.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true,
    'the tablet layout must not create document-level horizontal overflow');
  await staffContext.close();
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ result: 'PASS', flow: 'linked absence labels -> create -> reload render -> teacher-class scope -> hide unauthorized action', screenshots: evidence }));
} finally {
  await browser.close();
}
