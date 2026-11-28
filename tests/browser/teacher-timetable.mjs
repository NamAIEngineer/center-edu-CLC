import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.CENTER_EDU_TEST_BROWSER_MODULE || '/Users/nam/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const base = process.env.CENTER_EDU_TEST_BASE;
const password = process.env.CENTER_EDU_TEST_PASSWORD;
if (!base || !password || !['127.0.0.1', 'localhost'].includes(new URL(base).hostname)) throw new Error('Use a disposable local database');

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ acceptDownloads: true });
page.setDefaultTimeout(10000);
try {
  await page.goto(base);
  await page.locator('[name=login]').fill('admin');
  await page.locator('[name=password]').fill(password);
  await page.locator('button[type=submit]').click();
  await page.locator('#main-view:not([hidden])').waitFor();
  const suffix = String(Date.now());
  const teacherName = `AUDIT Teacher ${suffix}`;
  await page.evaluate(async ({ suffix, teacherName }) => {
    const branch = (await api('/api/branch-manager/branches', { method: 'POST', body: { code: `AUDIT-BR-${suffix}`, name: 'Audit branch' } })).data;
    const teacher = (await api('/api/teachers', { method: 'POST', body: {
      full_name: teacherName, username: `audit_teacher_${suffix}`, email: `audit_${suffix}@example.test`, password: 'TemporaryTeacher_1129#', branch_id: branch.id,
    } })).data;
    const course = (await api('/api/courses', { method: 'POST', body: { code: `AUDIT-COURSE-${suffix}`, name: 'Audit course' } })).data;
    const klass = (await api('/api/classes', { method: 'POST', body: { course_id: course.id, code: `AUDIT-CLASS-${suffix}`, teacher_id: teacher.id, status: 'OPEN', branch_id: branch.id } })).data;
    await api('/api/timetable', { method: 'POST', body: { class_id: klass.id, session_date: '2026-11-28', start_time: '09:00', end_time: '10:00', room: `Audit room ${suffix}` } });
  }, { suffix, teacherName });

  await page.evaluate(() => navigate('/training/timetable'));
  const teacherButton = page.getByRole('button', { name: 'TKB GV' });
  await teacherButton.waitFor();
  assert.equal(await teacherButton.isDisabled(), false);
  await teacherButton.click();
  await page.getByText('Tổng số buổi: 0').waitFor();
  await page.locator('#screen select[aria-label="Giáo viên"]').selectOption({ label: teacherName });
  await page.getByText('Tổng số buổi: 1').waitFor();
  assert.equal(await page.locator('#screen table thead th').count(), 8);
  await page.getByText('Audit room').waitFor();
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Excel' }).click();
  const download = await downloadPromise;
  assert.equal(download.suggestedFilename(), 'timetable-teacher.csv');
  await page.reload();
  await page.getByText('Tổng số buổi: 0').waitFor();
  assert.equal(await page.locator('#screen select[aria-label="Giáo viên"] option', { hasText: teacherName }).count(), 1);
  await page.locator('#screen select[aria-label="Giáo viên"]').selectOption({ label: teacherName });
  await page.getByText('Tổng số buổi: 1').waitFor();
  assert.equal(await page.locator('#screen table thead th').first().evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(74, 158, 214)');
  await page.evaluate(() => navigate('/center/teacher'));
  assert.equal(await page.locator('#screen').evaluate(el => el.classList.contains('training-teacher-timetable-screen')), false);
  console.log('PASS teacher timetable: link, persisted session, week grid, CSV, reload');
} finally {
  await browser.close();
}
