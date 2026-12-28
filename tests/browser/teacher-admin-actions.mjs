import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.CENTER_EDU_TEST_BROWSER_MODULE || '/Users/nam/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const base = process.env.CENTER_EDU_TEST_BASE;
const password = process.env.CENTER_EDU_TEST_PASSWORD;
if (!base || !password || !['127.0.0.1', 'localhost'].includes(new URL(base).hostname)) throw new Error('Use a disposable local database');

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage();
page.setDefaultTimeout(10000);
const evidenceDir = process.env.CENTER_EDU_VISUAL_CAPTURE_DIR;
const capture = async name => {
  if (!evidenceDir) return;
  await page.locator('#request-feedback').waitFor({ state: 'hidden', timeout: 4000 });
  await page.waitForFunction(() => !document.querySelector('#toast')?.classList.contains('show'), null, { timeout: 4000 });
  await page.waitForTimeout(250);
  mkdirSync(evidenceDir, { recursive: true });
  await page.screenshot({ path: join(evidenceDir, name), fullPage: true });
};
try {
  await page.goto(base);
  await page.locator('[name=login]').fill('admin');
  await page.locator('[name=password]').fill(password);
  await page.locator('button[type=submit]').click();
  await page.locator('#main-view:not([hidden])').waitFor();
  const suffix = String(Date.now());
  const fixture = await page.evaluate(async suffix => {
    const first = (await api('/api/branch-manager/branches', { method: 'POST', body: { code: `AUDIT-A-${suffix}`, name: 'Trung tâm A' } })).data;
    const second = (await api('/api/branch-manager/branches', { method: 'POST', body: { code: `AUDIT-B-${suffix}`, name: 'Trung tâm B' } })).data;
    const teacher = (await api('/api/teachers', { method: 'POST', body: {
      full_name: `AUDIT Teacher ${suffix}`, username: `audit_menu_${suffix}`, email: `audit_menu_${suffix}@example.test`, password: 'TemporaryTeacher_1129#', branch_id: first.id,
    } })).data;
    return { id: teacher.id, branchId: second.id };
  }, suffix);
  await page.evaluate(() => navigate('/center/teacher'));
  const row = page.locator(`#screen table tbody tr:has(.teacher-password[data-id="${fixture.id}"])`);
  await row.waitFor();
  await row.locator('summary').click();
  assert.deepEqual((await row.locator('.teacher-row-menu-list button').allTextContents()).map(x => x.trim()), ['Sửa', 'Khóa tài khoản', 'Đổi mật khẩu', 'Thêm trung tâm']);
  await capture('01-teacher-actions.png');
  await row.getByRole('button', { name: 'Đổi mật khẩu' }).click();
  const passwordDialog = page.getByRole('dialog', { name: 'Đổi mật khẩu' });
  await capture('02-change-password-dialog.png');
  await passwordDialog.getByLabel('Mật khẩu mới').fill('ChangedTeacher_1129#');
  await passwordDialog.getByRole('button', { name: 'Đổi mật khẩu' }).click();
  await passwordDialog.waitFor({ state: 'detached' });

  await row.locator('summary').click();
  await row.getByRole('button', { name: 'Thêm trung tâm' }).click();
  const moveDialog = page.getByRole('dialog', { name: /Chuyển giáo viên tới trung tâm/ });
  await moveDialog.locator('[name=branch_id]').selectOption(String(fixture.branchId));
  await moveDialog.locator('[name=department]').selectOption('Teacher');
  await moveDialog.locator('[name=position]').selectOption('Quản lý đào tạo');
  await capture('03-add-center-dialog.png');
  await moveDialog.getByRole('button', { name: 'Lưu' }).click();
  await moveDialog.waitFor({ state: 'detached' });
  const saved = await page.evaluate(async id => (await api('/api/teachers')).data.find(row => row.id === id), fixture.id);
  assert.equal(saved.branch_id, fixture.branchId);
  assert.equal(saved.department, 'Teacher');
  const classId = await page.evaluate(async ({ id, branchId, suffix }) => {
    const course = (await api('/api/courses', { method: 'POST', body: { code: `AUDIT-LOCK-${suffix}`, name: 'Audit lock course', daily_evaluation: 'Đánh giá khóa học QA' } })).data;
    return (await api('/api/classes', { method: 'POST', body: { course_id: course.id, code: `AUDIT-LOCK-CLASS-${suffix}`, teacher_id: id, branch_id: branchId, status: 'OPEN' } })).data.id;
  }, { id: fixture.id, branchId: fixture.branchId, suffix });
  await page.evaluate(() => navigate('/center/teacher'));
  await row.locator('summary').click();
  await row.getByRole('button', { name: 'Khóa tài khoản' }).click();
  const lockDialog = page.getByRole('dialog', { name: 'Khóa tài khoản' });
  await lockDialog.getByText('Hãy bỏ giáo viên khỏi các lớp liên quan trước khi khóa tài khoản.').waitFor();
  const blockedSave = lockDialog.getByRole('button', { name: 'Lưu' });
  assert.equal(await blockedSave.isDisabled(), true);
  assert.equal(await blockedSave.getAttribute('aria-describedby'), 'teacher-lock-guard');
  assert.match(await lockDialog.locator('#teacher-lock-guard').innerText(), /Hãy bỏ giáo viên khỏi các lớp liên quan/);
  const blockedSaveStyle = await blockedSave.evaluate(button => ({
    backgroundColor: getComputedStyle(button).backgroundColor,
    color: getComputedStyle(button).color,
    cursor: getComputedStyle(button).cursor,
  }));
  assert.deepEqual(blockedSaveStyle, {
    backgroundColor: 'rgb(234, 236, 240)',
    color: 'rgb(102, 112, 133)',
    cursor: 'not-allowed',
  }, 'a disabled save action must look unavailable, not like a usable primary action');
  await capture('04-lock-blocked-while-assigned.png');
  await lockDialog.getByRole('button', { name: 'Hủy' }).click();
  await page.evaluate(async id => api(`/api/classes/${id}`, { method: 'POST', body: { teacher_id: '' } }), classId);
  await page.evaluate(() => navigate('/center/teacher'));
  await row.locator('summary').click();
  await row.getByRole('button', { name: 'Khóa tài khoản' }).click();
  const allowedSave = lockDialog.getByRole('button', { name: 'Lưu' });
  assert.equal(await allowedSave.isDisabled(), false);
  assert.equal(await allowedSave.getAttribute('aria-describedby'), null);
  assert.equal(await allowedSave.getAttribute('class'), 'primary');
  assert.deepEqual(await allowedSave.evaluate(button => ({
    backgroundColor: getComputedStyle(button).backgroundColor,
    color: getComputedStyle(button).color,
    cursor: getComputedStyle(button).cursor,
  })), {
    backgroundColor: 'rgb(67, 97, 238)',
    color: 'rgb(255, 255, 255)',
    cursor: 'pointer',
  }, 'the primary action should return to its active appearance when its guard is cleared');
  await capture('05-lock-allowed-after-unassign.png');
  await lockDialog.getByRole('button', { name: 'Lưu' }).click();
  await lockDialog.waitFor({ state: 'detached' });
  const locked = await page.evaluate(async id => (await api('/api/teachers')).data.find(item => item.id === id), fixture.id);
  assert.equal(locked.active, 0);
  await page.reload();
  await page.locator(`#screen table tbody tr:has(.teacher-password[data-id="${fixture.id}"])`).waitFor();
  await capture('06-teacher-locked-after-reload.png');
  console.log('PASS teacher admin menu: password, center transfer, related-class lock guard, reload');
} finally {
  await browser.close();
}
