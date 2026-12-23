import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.CENTER_EDU_TEST_BROWSER_MODULE || '/Users/nam/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const base = process.env.CENTER_EDU_TEST_BASE;
const password = process.env.CENTER_EDU_TEST_PASSWORD;
const captureDir = process.env.CENTER_EDU_VISUAL_CAPTURE_DIR;
if (!base || !password || !captureDir || !['127.0.0.1', 'localhost'].includes(new URL(base).hostname)) throw new Error('Use a disposable local database and capture directory');
await mkdir(captureDir, { recursive: true });

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.setDefaultTimeout(10000);
const pageErrors = [];
page.on('pageerror', error => pageErrors.push(error.message));
try {
  await page.goto(base);
  await page.locator('[name=login]').fill('admin');
  await page.locator('[name=password]').fill(password);
  await page.locator('button[type=submit]').click();
  await page.locator('#main-view:not([hidden])').waitFor();

  const fixture = await page.evaluate(async () => {
    const suffix = String(Date.now());
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const sessionDate = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, '0')}-${String(tomorrow.getDate()).padStart(2, '0')}`;
    const branch = (await api('/api/branch-manager/branches', { method: 'POST', body: { code: `QA-TT-${suffix}`, name: `QA timetable ${suffix}` } })).data;
    const teacherA = (await api('/api/teachers', { method: 'POST', body: {
      full_name: `QA Teacher A ${suffix}`, username: `qa_tt_a_${suffix}`, email: `qa_tt_a_${suffix}@example.test`, password: 'Disposable_QA_1123#', branch_id: branch.id,
    } })).data;
    const teacherB = (await api('/api/teachers', { method: 'POST', body: {
      full_name: `QA Teacher B ${suffix}`, username: `qa_tt_b_${suffix}`, email: `qa_tt_b_${suffix}@example.test`, password: 'Disposable_QA_1123#', branch_id: branch.id,
    } })).data;
    const course = (await api('/api/courses', { method: 'POST', body: { code: `QA-TT-COURSE-${suffix}`, name: `QA timetable course ${suffix}` } })).data;
    const klass = (await api('/api/classes', { method: 'POST', body: { course_id: course.id, code: `QA-TT-CLASS-${suffix}`, status: 'OPEN', teacher_id: teacherA.id, branch_id: branch.id } })).data;
    const session = (await api('/api/timetable', { method: 'POST', body: {
      class_id: klass.id, session_date: sessionDate, start_time: '18:00', end_time: '19:00', room: `QA room ${suffix}`, teacher_id: teacherA.id,
    } })).data;
    return { teacherA, teacherB, klass, session, sessionDate };
  });

  await page.goto(`${base}/training/timetable`);
  const edit = page.locator(`#screen .timetable-edit[data-id="${fixture.session.id}"]`);
  await edit.waitFor({ state: 'visible' });
  await edit.click();
  const dialog = page.locator('.modal');
  await dialog.getByRole('heading', { name: 'Sửa buổi học' }).waitFor();
  const teacherSelect = dialog.locator('select[name=teacher_id]');
  assert.equal(await teacherSelect.isVisible(), true);
  assert.equal(await teacherSelect.inputValue(), String(fixture.teacherA.id));
  await page.screenshot({ path: join(captureDir, '01-timetable-edit-teacher-before.png') });

  await teacherSelect.selectOption(String(fixture.teacherB.id));
  await page.screenshot({ path: join(captureDir, '02-timetable-edit-teacher-selected.png') });
  await dialog.getByRole('button', { name: 'Lưu' }).click();
  await page.getByText('Đã cập nhật buổi học').waitFor();
  await page.reload();
  const saved = await page.evaluate(async id => (await api('/api/timetable')).data.find(row => String(row.id) === String(id)), fixture.session.id);
  assert.equal(saved.teacher_id, fixture.teacherB.id, 'teacher reassignment should persist after reload');
  assert.equal(saved.teacher, fixture.teacherB.full_name);
  await page.locator(`#screen .timetable-edit[data-id="${fixture.session.id}"]`).click();
  assert.equal(await page.locator('.modal select[name=teacher_id]').inputValue(), String(fixture.teacherB.id));
  await page.screenshot({ path: join(captureDir, '03-timetable-edit-teacher-after-reload.png') });
  await page.getByRole('button', { name: 'Hủy', exact: true }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(id => window.timetableEditModal(id), fixture.session.id);
  const mobileModal = page.locator('.modal');
  await mobileModal.waitFor();
  const modalBounds = await mobileModal.boundingBox();
  const selectBounds = await mobileModal.locator('select[name=teacher_id]').boundingBox();
  assert.ok(modalBounds && modalBounds.width <= 390, 'edit form should fit a 390px viewport');
  assert.ok(selectBounds && selectBounds.x >= 0 && selectBounds.x + selectBounds.width <= 390, 'teacher selector should remain visible on mobile');
  await page.screenshot({ path: join(captureDir, '04-timetable-edit-teacher-mobile-390.png') });
  await page.getByRole('button', { name: 'Hủy', exact: true }).click();
  assert.deepEqual(pageErrors, [], 'the schedule edit flow should not raise browser errors');
  console.log(JSON.stringify({ result: 'PASS', flow: 'timetable edit -> reassign teacher -> save -> reload -> reopen', sessionId: fixture.session.id, classCode: fixture.klass.code, date: fixture.sessionDate, screenshots: captureDir }));
} finally {
  await browser.close();
}
