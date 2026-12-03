import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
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
  const course = await page.evaluate(async () => {
    const created = (await CenterEdu.api('/api/courses', { method: 'POST', body: { code: 'FEEDBACK-UI', name: 'Feedback UI', sessions_count: 3 } })).data;
    await CenterEdu.api(`/api/courses/${created.id}/syllabus/sessions`, { method: 'POST', body: { session_number: 1, title: 'Bài chào hỏi', content: 'Nội dung buổi đầu' } });
    return created;
  });
  await page.evaluate(() => navigate('/training/class/create'));
  const form = page.locator('.training-create-wizard');
  await form.waitFor();
  assert.equal(await form.locator('[name=fullname]').count(), 0);
  await form.locator('[name=code]').fill('Lớp phản hồi');
  await form.locator('[name=course_id]').selectOption(String(course.id));
  await form.locator('[name=open_at]').fill('2026-12-01');
  await form.getByRole('tab', { name: '2. Lịch học' }).click();
  await form.locator('[name=weekly_days][value="1"]').check();
  await form.locator('[name=weekly_days][value="3"]').check();
  await form.locator('[name=weekly_start_time]').fill('18:30');
  await form.locator('[name=weekly_end_time]').fill('20:00');
  await form.locator('[name=weekly_end_time]').dispatchEvent('change');
  assert.equal(await form.locator('[name=close_at]').inputValue(), '2026-12-09');
  await form.locator('.training-wizard-actions button[type=submit]').click();
  await form.locator('.form-success').waitFor();
  const classes = await page.evaluate(async () => (await CenterEdu.api('/api/classes')).data);
  const classroom = classes.find(row => row.code === 'LỚP PHẢN HỒI');
  assert.ok(classroom, 'saved class is missing');
  assert.equal(classroom.end_date, '2026-12-09');
  await page.goto(`${base}/training/class?study_status=all`);
  const row = page.locator('#screen tr').filter({ hasText: /Lớp phản hồi/i }).first();
  await row.waitFor();
  await row.getByRole('button', { name: 'Chi tiết lớp học' }).click();
  const detail = page.locator(`[data-class-detail-for="${classroom.id}"]`);
  await detail.getByText('Giáo án buổi 1: Bài chào hỏi').waitFor();
  assert.equal(await detail.locator('.training-class-session-row').count(), 3);
  await detail.locator('.training-class-lifecycle').getByRole('button', { name: 'Sửa' }).click();
  const edit = detail.locator('.training-class-edit-form');
  await edit.waitFor();
  assert.equal(await edit.locator('[name=end_date]').isEditable(), false);
  assert.equal(await edit.locator('[name=weekly_days]:not(:disabled)').count(), 0);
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
  assert.deepEqual(errors, []);
  console.log('PASS course syllabus maps to weekly class; calculated end, reschedule/cancel/replace history, clean browser console');
} finally {
  if (browser) await browser.close();
  server.kill('SIGTERM');
  rmSync(dir, { recursive: true, force: true });
}
