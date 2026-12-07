import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import net from 'node:net';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.CENTER_EDU_TEST_BROWSER_MODULE || '/Users/nam/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const dir = mkdtempSync(join(tmpdir(), 'center-edu-feedback-class-browser-'));
const password = 'feedback-class-disposable-test';
const probe = net.createServer();
await new Promise(resolve => probe.listen(0, '127.0.0.1', resolve));
const port = probe.address().port;
await new Promise(resolve => probe.close(resolve));
const base = `http://127.0.0.1:${port}`;
const server = spawn('python3', ['app.py', '--host', '127.0.0.1', '--port', String(port), '--db', join(dir, 'test.sqlite3'), '--production-bootstrap'], {
  cwd: process.cwd(),
  env: { ...process.env, CENTER_EDU_ADMIN_PASSWORD: password, CENTER_EDU_INITIAL_BRANCH_CODE: 'QA', CENTER_EDU_INITIAL_BRANCH_NAME: 'Chi nhánh QA' },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let serverOutput = '';
server.stdout.on('data', chunk => { serverOutput += String(chunk); });
server.stderr.on('data', chunk => { serverOutput += String(chunk); });
let browser;
try {
  for (let attempt = 0; attempt < 80; attempt++) {
    if (server.exitCode !== null) throw new Error(`Server exited: ${serverOutput}`);
    try { if ((await fetch(base)).status === 200) break; } catch { /* startup */ }
    await new Promise(resolve => setTimeout(resolve, 100));
    if (attempt === 79) throw new Error(`Server did not start: ${serverOutput}`);
  }
  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await page.goto(base);
  await page.locator('[name=login]').fill('admin');
  await page.locator('[name=password]').fill(password);
  await page.locator('button[type=submit]').click();
  await page.locator('#main-view:not([hidden])').waitFor();
  const setup = await page.evaluate(async () => {
    const created = (await CenterEdu.api('/api/courses', { method: 'POST', body: { code: 'FEEDBACK-UI', name: 'Feedback UI', sessions_count: 3 } })).data;
    await CenterEdu.api(`/api/courses/${created.id}/syllabus/sessions`, { method: 'POST', body: { session_number: 1, title: 'Bài chào hỏi', content: 'Nội dung buổi đầu' } });
    const branch = (await CenterEdu.api('/api/branch-manager/branches')).data[0];
    const student = (await CenterEdu.api('/api/students', { method: 'POST', body: {
      student_code: 'FEEDBACK-STUDENT', full_name: 'Học viên kiểm thử', email: 'class-feedback@example.test', branch_id: branch.id,
    } })).data;
    return { course: created, student };
  });
  await page.evaluate(() => navigate('/training/class/create'));
  const form = page.locator('.training-create-wizard');
  await form.waitFor();
  assert.equal(await form.locator('[name=fullname]').count(), 0);
  await form.locator('[name=code]').fill('Lớp phản hồi');
  await form.locator('[name=course_id]').selectOption(String(setup.course.id));
  await form.locator('[name=open_at]').fill('2026-12-01');
  if (process.env.CENTER_EDU_VISUAL_CAPTURE_DIR) {
    mkdirSync(process.env.CENTER_EDU_VISUAL_CAPTURE_DIR, { recursive: true });
    await page.screenshot({ path: join(process.env.CENTER_EDU_VISUAL_CAPTURE_DIR, 'class-info.png'), fullPage: true });
  }
  await form.locator('.training-wizard-actions button[type=submit]').click();
  assert.equal(await form.getByRole('tab', { name: '2. Lịch học' }).getAttribute('aria-selected'), 'true');
  const slots = form.locator('[data-weekly-slot]');
  assert.equal(await slots.count(), 2);
  await slots.nth(0).locator('[name=weekly_day]').selectOption('1');
  await slots.nth(0).locator('[name=weekly_start_time]').fill('18:30');
  await slots.nth(0).locator('[name=weekly_end_time]').fill('20:00');
  await slots.nth(1).locator('[name=weekly_day]').selectOption('1');
  await slots.nth(1).locator('[name=weekly_start_time]').fill('17:00');
  await slots.nth(1).locator('[name=weekly_end_time]').fill('18:30');
  await form.locator('.training-wizard-actions button[type=submit]').click();
  await form.getByRole('alert').getByText(/hai thứ khác nhau/i).waitFor();
  await slots.nth(1).locator('[name=weekly_day]').selectOption('3');
  await slots.nth(1).locator('[name=weekly_end_time]').dispatchEvent('change');
  assert.equal(await form.locator('[name=close_at]').inputValue(), '2026-12-09');
  assert.equal(await form.getByRole('alert').isVisible(), false, 'correcting the second weekday should clear the stale validation message');
  if (process.env.CENTER_EDU_VISUAL_CAPTURE_DIR) {
    mkdirSync(process.env.CENTER_EDU_VISUAL_CAPTURE_DIR, { recursive: true });
    await page.screenshot({ path: join(process.env.CENTER_EDU_VISUAL_CAPTURE_DIR, 'class-schedule.png'), fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(250);
    await page.screenshot({ path: join(process.env.CENTER_EDU_VISUAL_CAPTURE_DIR, 'class-schedule-mobile.png'), fullPage: true });
    await page.setViewportSize({ width: 1440, height: 900 });
  }
  await form.locator('.training-wizard-actions button[type=submit]').click();
  assert.equal(await form.getByRole('tab', { name: '3. Học viên' }).getAttribute('aria-selected'), 'true');
  await form.locator(`[name=student_ids][value="${setup.student.id}"]`).check();
  if (process.env.CENTER_EDU_VISUAL_CAPTURE_DIR) {
    await page.screenshot({ path: join(process.env.CENTER_EDU_VISUAL_CAPTURE_DIR, 'class-students-step.png'), fullPage: true });
  }
  await form.locator('.training-wizard-actions button[type=submit]').click();
  await page.waitForURL(/\/training\/class\?study_status=all/);
  const classes = await page.evaluate(async () => (await CenterEdu.api('/api/classes')).data);
  const classroom = classes.find(row => row.code === 'LỚP PHẢN HỒI');
  assert.ok(classroom, 'saved class is missing');
  assert.equal(classroom.end_date, '2026-12-09');
  const roster = await page.evaluate(async id => (await CenterEdu.api(`/api/classes/${id}/students`)).data, classroom.id);
  assert.ok(roster.rows.some(item => item.student_id === setup.student.id));
  const enrolled = roster.rows.find(item => item.student_id === setup.student.id);
  assert.equal(enrolled.start_date, '2026-12-01');
  assert.equal(enrolled.sessions_count, 3);
  assert.equal(enrolled.schedule, '1,3');
  const row = page.locator('#screen tr').filter({ hasText: /Lớp phản hồi/i }).first();
  await row.waitFor();
  if (process.env.CENTER_EDU_VISUAL_CAPTURE_DIR) {
    await page.screenshot({ path: join(process.env.CENTER_EDU_VISUAL_CAPTURE_DIR, 'class-list-after-save.png'), fullPage: true });
  }
  await row.getByRole('button', { name: 'Học viên' }).click();
  await page.waitForURL(new RegExp(`/training/class/student/list/${classroom.id}$`));
  await page.getByText('Học viên kiểm thử').first().waitFor();
  await page.locator('#breadcrumb').getByText('Học viên lớp LỚP PHẢN HỒI').waitFor();
  await page.getByText('Thứ 2, Thứ 4').first().waitFor();
  await page.locator('.request-feedback').waitFor({ state: 'hidden' });
  if (process.env.CENTER_EDU_VISUAL_CAPTURE_DIR) {
    await page.screenshot({ path: join(process.env.CENTER_EDU_VISUAL_CAPTURE_DIR, 'class-roster-after-save.png'), fullPage: true });
  }
  await page.goto(`${base}/training/class?study_status=all`);
  const restoredRow = page.locator('#screen tr').filter({ hasText: /Lớp phản hồi/i }).first();
  await restoredRow.waitFor();
  await restoredRow.getByRole('button', { name: 'Chi tiết lớp học' }).click();
  const detail = page.locator(`[data-class-detail-for="${classroom.id}"]`);
  await detail.getByText('Giáo án buổi 1: Bài chào hỏi').waitFor();
  assert.equal(await detail.locator('.training-class-session-row').count(), 3);
  await detail.locator('.training-class-lifecycle').getByRole('button', { name: 'Sửa' }).click();
  const edit = detail.locator('.training-class-edit-form');
  await edit.waitFor();
  assert.equal(await edit.locator('[name=end_date]').isEditable(), false);
  assert.equal(await edit.locator('[name=weekly_day]:not(:disabled)').count(), 2);
  await edit.getByRole('button', { name: 'Hủy' }).click();
  await detail.getByRole('button', { name: 'Dời buổi' }).first().click();
  const move = detail.locator('.training-session-action-form');
  await move.locator('[name=session_date]').fill('2026-12-03');
  await move.getByRole('button', { name: 'Lưu buổi' }).click();
  await page.locator(`#screen [data-class-detail-for="${classroom.id}"] .training-class-session-row`).first().waitFor();
  const sessions = await page.evaluate(async id => (await CenterEdu.api(`/api/classes/${id}/sessions`)).data, classroom.id);
  assert.equal(sessions.length, 4);
  assert.equal(sessions.filter(row => row.session_number === 1).length, 2);
  assert.equal(sessions.filter(row => row.session_number === 1 && row.status === 'CANCELLED').length, 1);
  await page.goto(`${base}/training/class?study_status=all`);
  await page.locator('#screen tr').filter({ hasText: /Lớp phản hồi/i }).first().getByRole('button', { name: 'Chi tiết lớp học' }).click();
  const afterMove = page.locator(`[data-class-detail-for="${classroom.id}"]`);
  const second = afterMove.locator('.training-class-session-row').filter({ hasText: 'Buổi 2' }).first();
  await second.getByRole('button', { name: 'Hủy buổi' }).click();
  await afterMove.getByRole('button', { name: 'Xác nhận hủy' }).click();
  await page.goto(`${base}/training/class?study_status=all`);
  await page.locator('#screen tr').filter({ hasText: /Lớp phản hồi/i }).first().getByRole('button', { name: 'Chi tiết lớp học' }).click();
  const afterCancel = page.locator(`[data-class-detail-for="${classroom.id}"]`);
  await afterCancel.locator('.training-class-session-row').filter({ hasText: 'Buổi 2' }).getByRole('button', { name: 'Thay thế buổi' }).click();
  const replacement = afterCancel.locator('.training-session-action-form');
  await replacement.locator('[name=session_date]').fill('2026-12-10');
  await replacement.getByRole('button', { name: 'Lưu buổi' }).click();
  const finalSessions = await page.evaluate(async id => (await CenterEdu.api(`/api/classes/${id}/sessions`)).data, classroom.id);
  assert.equal(finalSessions.filter(item => item.session_number === 2).length, 2);
  assert.equal(finalSessions.filter(item => item.session_number === 2 && item.status === 'SCHEDULED').length, 1);
  const finalClass = await page.evaluate(async id => (await CenterEdu.api(`/api/classes/${id}`)).data, classroom.id);
  assert.equal(finalClass.end_date, '2026-12-10');
  const futureClass = await page.evaluate(async courseId => (await CenterEdu.api('/api/classes/workflow', { method: 'POST', body: {
    course_id: courseId, code: 'FEEDBACK-FUTURE', name: 'Feedback Future', start_date: '2099-01-01',
    weekly_slots: [
      { weekday: 1, start_time: '18:00', end_time: '19:30', room: 'Liverpool' },
      { weekday: 3, start_time: '17:00', end_time: '18:30', room: 'Chelsea' },
    ], sessions: [], student_ids: [],
  } })).data.class, setup.course.id);
  await page.goto(`${base}/training/class?study_status=all&edit=${futureClass.id}`);
  const futureEdit = page.locator('.training-class-edit-form');
  await futureEdit.waitFor();
  if (process.env.CENTER_EDU_VISUAL_CAPTURE_DIR) {
    await page.screenshot({ path: join(process.env.CENTER_EDU_VISUAL_CAPTURE_DIR, 'class-edit.png'), fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(250);
    await page.screenshot({ path: join(process.env.CENTER_EDU_VISUAL_CAPTURE_DIR, 'class-edit-mobile.png'), fullPage: true });
    await page.setViewportSize({ width: 1440, height: 900 });
  }
  await futureEdit.locator('[data-weekly-slot]').nth(0).locator('[name=weekly_day]').selectOption('2');
  await futureEdit.locator('[data-weekly-slot]').nth(1).locator('[name=weekly_day]').selectOption('4');
  await futureEdit.locator('[data-weekly-slot]').nth(1).locator('[name=weekly_start_time]').fill('16:00');
  await futureEdit.locator('[data-weekly-slot]').nth(1).locator('[name=weekly_end_time]').fill('17:30');
  await futureEdit.locator('[name=effective_from]').fill('2099-01-01');
  await futureEdit.getByRole('button', { name: 'Lưu' }).click();
  await futureEdit.waitFor({ state: 'detached' });
  const futureSessions = await page.evaluate(async id => (await CenterEdu.api(`/api/classes/${id}/sessions`)).data, futureClass.id);
  assert.deepEqual(futureSessions.filter(item => item.status === 'SCHEDULED').map(item => new Date(`${item.session_date}T00:00:00Z`).getUTCDay()), [4, 2, 4]);
  assert.equal(futureSessions.find(item => item.start_time === '16:00')?.room, 'Chelsea');
  assert.deepEqual(errors, []);
  console.log('PASS class create, roster, weekly schedule edit, syllabus, reschedule/cancel/replace history, clean browser console');
} finally {
  if (browser) await browser.close();
  server.kill('SIGTERM');
  rmSync(dir, { recursive: true, force: true });
}
