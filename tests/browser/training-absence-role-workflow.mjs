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
const managerLogin = process.env.CENTER_EDU_TEST_MANAGER_LOGIN;
const managerPassword = process.env.CENTER_EDU_TEST_MANAGER_PASSWORD;
const assignedStudent = process.env.CENTER_EDU_TEST_ASSIGNED_STUDENT;
const assignedClass = process.env.CENTER_EDU_TEST_ASSIGNED_CLASS;
const assignedClassOption = process.env.CENTER_EDU_TEST_ASSIGNED_CLASS_OPTION;
const otherStudent = process.env.CENTER_EDU_TEST_OTHER_STUDENT;
const evidence = resolve(process.env.CENTER_EDU_VISUAL_CAPTURE_DIR || '/tmp/center-edu-training-absence-role-workflow');
if (!base || !adminPassword || !teacherLogin || !teacherPassword || !managerLogin || !managerPassword || !assignedStudent || !assignedClass || !assignedClassOption || !otherStudent) {
  throw new Error('Disposable local API and synthetic role fixture variables are required');
}
if (!['127.0.0.1', 'localhost'].includes(new URL(base).hostname)) throw new Error('Use a disposable local database');
mkdirSync(evidence, { recursive: true });

const browser = await chromium.launch({ headless: true });
const errors = [];
const absenceStatuses = ['Chưa phê duyệt', 'Đồng ý', 'Từ chối', 'Hủy', 'Nhận thông tin'];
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
const settleAnimations = locator => locator.evaluate(element => Promise.all(
  element.getAnimations({ subtree: true }).map(animation => animation.finished.catch(() => undefined)),
));
const changeAbsenceStatus = async (page, row, nextStatus, { captureLoading = false, expectedStatus = 200 } = {}) => {
  const control = row.locator('select[data-action="absence-status"]');
  assert.equal(await control.inputValue(), '', 'the status selector must start on its neutral prompt');
  const current = (await row.locator('.status-chip').innerText()).trim();
  const options = await control.locator('option').evaluateAll(items =>
    items.map(item => item.value).filter(Boolean));
  assert.deepEqual(options, absenceStatuses.filter(status => status !== current),
    `the transition menu should offer every demo status except the current state (${current})`);
  assert.ok(options.includes(nextStatus), `${nextStatus} should be available from ${current}`);
  const responsePromise = page.waitForResponse(result =>
    /\/api\/training\/absence\/\d+\/status$/.test(result.url())
    && result.request().method() === 'POST');
  await control.selectOption({ label: nextStatus });
  if (captureLoading) {
    await control.waitFor({ state: 'visible' });
    assert.equal(await control.isDisabled(), true, 'duplicate status changes are disabled while saving');
    assert.equal(await control.getAttribute('aria-busy'), 'true');
    await row.locator('.training-absence-status-spinner').waitFor({ state: 'visible' });
    await page.screenshot({ path: join(evidence, 'manager-absence-status-saving.png'), fullPage: true });
  }
  const response = await responsePromise;
  assert.equal(response.status(), expectedStatus, await response.text());
  if (expectedStatus === 200) {
    await row.locator('.status-chip').filter({ hasText: nextStatus }).waitFor();
  } else {
    await control.waitFor({ state: 'visible' });
    assert.equal(await control.isDisabled(), false, 'the control is restored after a failed save');
    assert.equal(await control.inputValue(), '', 'the failed selection is not left looking saved');
    await page.locator('#screen .training-absence-feedback').filter({ hasText: 'QA simulated status failure' }).waitFor();
    await page.screenshot({ path: join(evidence, 'manager-absence-status-error.png'), fullPage: true });
  }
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
  assert.ok(adminTable.includes('18:00 - 19:30'), 'the absence row should show the real timetable time');
  assert.ok(adminTable.includes('Thứ Hai, 28/12/2026'), 'the absence row should show the real weekday and date');
  assert.ok(!adminTable.includes('20:00 - 21:00'), 'cancelled timetable rows must not appear as absence occurrences');
  await adminPage.screenshot({ path: join(evidence, 'admin-absence-list-linked-labels.png'), fullPage: true });

  await adminPage.getByRole('button', { name: 'Thêm mới' }).click();
  const modal = adminPage.locator('.training-mutation-modal');
  await modal.waitFor();
  await modal.locator('select[name=student_id]').selectOption({ label: assignedStudent });
  await modal.locator('select[name=class_id]').selectOption({ label: assignedClassOption });
  await modal.locator('input[name=from_date]').fill('2026-12-30');
  await modal.locator('input[name=to_date]').fill('2026-12-31');
  await modal.locator('[name=reason]').fill('Browser created QA absence');
  await settleAnimations(modal);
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
  assert.ok(savedTable.includes('Thứ Tư, 30/12/2026') && savedTable.includes('Thứ Năm, 31/12/2026'));
  assert.ok(savedTable.includes('18:00 - 19:30'));
  await adminPage.screenshot({ path: join(evidence, 'admin-absence-after-save.png'), fullPage: true });

  const managerPage = await browser.newPage({ viewport: { width: 1440, height: 960 } });
  managerPage.on('pageerror', error => errors.push(error.message));
  await login(managerPage, managerLogin, managerPassword);
  await openAbsence(managerPage);
  assert.equal(await managerPage.getByRole('button', { name: 'Thêm mới' }).count(), 1,
    'the training manager group can create absence requests');
  const createdRow = managerPage.locator('#screen .table-card tbody tr').filter({ hasText: 'Browser created QA absence' });
  const statusControl = createdRow.locator('select[data-action="absence-status"]');
  assert.equal(await statusControl.count(), 1, 'training managers can change the absence workflow status');
  await managerPage.route('**/api/training/absence/*/status', async route => {
    await route.fulfill({
      status: 503,
      contentType: 'application/json',
      body: JSON.stringify({ error: { code: 'QA_STATUS_SAVE_FAILURE', message: 'QA simulated status failure' } }),
    });
  });
  await changeAbsenceStatus(managerPage, createdRow, 'Nhận thông tin', { expectedStatus: 503 });
  await managerPage.unroute('**/api/training/absence/*/status');
  await managerPage.route('**/api/training/absence/*/status', async route => {
    await new Promise(resolve => setTimeout(resolve, 350));
    await route.continue();
  });
  await changeAbsenceStatus(managerPage, createdRow, 'Nhận thông tin', { captureLoading: true });
  await managerPage.unroute('**/api/training/absence/*/status');
  await managerPage.waitForTimeout(1100);
  await managerPage.screenshot({ path: join(evidence, 'manager-absence-info-status.png'), fullPage: true });
  await changeAbsenceStatus(managerPage, createdRow, 'Hủy');
  await managerPage.waitForTimeout(1100);
  await managerPage.screenshot({ path: join(evidence, 'manager-absence-cancel-status.png'), fullPage: true });
  await changeAbsenceStatus(managerPage, createdRow, 'Chưa phê duyệt');
  await changeAbsenceStatus(managerPage, createdRow, 'Đồng ý');
  const approvedRow = managerPage.locator('#screen .table-card tbody tr').filter({ hasText: 'Browser created QA absence' });
  await approvedRow.locator('.status-chip').filter({ hasText: 'Đồng ý' }).waitFor();
  await managerPage.locator('#request-feedback').waitFor({ state: 'hidden' });
  await managerPage.waitForTimeout(1100);
  await managerPage.screenshot({ path: join(evidence, 'manager-absence-approved.png'), fullPage: true });

  await approvedRow.locator('textarea[aria-label="Bình luận xin nghỉ"]').fill('Đã liên hệ gia đình học viên');
  await approvedRow.locator('input[aria-label="Tệp đính kèm bình luận xin nghỉ"]').setInputFiles({
    name: 'browser-absence-note.pdf', mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4\nSynthetic browser QA attachment\n'),
  });
  const [commentResponse] = await Promise.all([
    managerPage.waitForResponse(response => /\/api\/training\/absence\/\d+\/comment$/.test(response.url())),
    approvedRow.getByRole('button', { name: 'Gửi bình luận' }).click(),
  ]);
  assert.equal(commentResponse.status(), 200, await commentResponse.text());
  const commentedRow = managerPage.locator('#screen .table-card tbody tr').filter({ hasText: 'Browser created QA absence' });
  await commentedRow.getByText('Đã liên hệ gia đình học viên', { exact: true }).waitFor();
  await commentedRow.getByRole('button', { name: /Tải tệp: browser-absence-note\.pdf/ }).waitFor();
  const [attachmentDownload] = await Promise.all([
    managerPage.waitForEvent('download'),
    commentedRow.getByRole('button', { name: /Tải tệp: browser-absence-note\.pdf/ }).click(),
  ]);
  assert.equal(attachmentDownload.suggestedFilename(), 'browser-absence-note.pdf');
  await managerPage.waitForTimeout(1100);
  await managerPage.screenshot({ path: join(evidence, 'admin-absence-with-attachment.png'), fullPage: true });
  await commentedRow.getByRole('button', { name: /Lịch sử xử lý xin nghỉ/ }).click();
  const historyDialog = managerPage.getByRole('dialog', { name: 'Lịch sử xử lý xin nghỉ' });
  await historyDialog.getByText('Đồng ý', { exact: false }).waitFor();
  await historyDialog.getByText('Đã liên hệ gia đình học viên', { exact: true }).waitFor();
  await historyDialog.getByRole('button', { name: /Tải tệp: browser-absence-note\.pdf/ }).waitFor();
  await managerPage.locator('#request-feedback').waitFor({ state: 'hidden' });
  await managerPage.waitForTimeout(300);
  await managerPage.screenshot({ path: join(evidence, 'manager-absence-history-modal.png'), fullPage: true });
  await historyDialog.getByRole('button', { name: 'Đóng' }).click();

  const rejectRow = managerPage.locator('#screen .table-card tbody tr').filter({ hasText: 'Browser fixture 2' });
  await changeAbsenceStatus(managerPage, rejectRow, 'Từ chối');
  let rejectedRow = managerPage.locator('#screen .table-card tbody tr').filter({ hasText: 'Browser fixture 2' });
  await rejectedRow.locator('.status-chip').filter({ hasText: 'Từ chối' }).waitFor();
  await managerPage.locator('#request-feedback').waitFor({ state: 'hidden' });
  await managerPage.waitForTimeout(1100);
  await managerPage.screenshot({ path: join(evidence, 'manager-absence-rejected.png'), fullPage: true });
  const resetRow = managerPage.locator('#screen .table-card tbody tr').filter({ hasText: 'Browser fixture 2' });
  await changeAbsenceStatus(managerPage, resetRow, 'Chưa phê duyệt');
  rejectedRow = managerPage.locator('#screen .table-card tbody tr').filter({ hasText: 'Browser fixture 2' });
  await rejectedRow.locator('.status-chip').filter({ hasText: 'Chưa phê duyệt' }).waitFor();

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
  assert.equal(await staffPage.locator('.training-absence-transition').count(), 0,
    'teacher plus Sale can read assigned absence rows but cannot approve them');
  assert.equal(await staffPage.locator('[data-action="absence-comment"]').count(), 0,
    'teacher plus Sale cannot add manager-only absence comments');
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
  console.log(JSON.stringify({ result: 'PASS', flow: 'linked labels -> admin create -> training-manager status/comment/history actions -> teacher scope and read-only controls', screenshots: evidence }));
} finally {
  await browser.close();
}
