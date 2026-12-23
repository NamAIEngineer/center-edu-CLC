import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { mkdtempSync, rmSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import net from 'node:net';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.CENTER_EDU_TEST_BROWSER_MODULE || '/Users/nam/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
let base = process.env.CENTER_EDU_TEST_BASE;
let password = process.env.CENTER_EDU_TEST_PASSWORD;
const captureDir = process.env.CENTER_EDU_VISUAL_CAPTURE_DIR
  || join(process.cwd(), 'docs/qa/whole-app-audit-20261224/screenshots/timetable-multi-teacher-20261224');
if (base && !['127.0.0.1', 'localhost'].includes(new URL(base).hostname)) throw new Error('Use a disposable local database');
await mkdir(captureDir, { recursive: true });

let ownedDir;
let server;
let serverOutput = '';
if (!base || !password) {
  ownedDir = mkdtempSync(join(tmpdir(), 'center-edu-timetable-teacher-browser-'));
  const probe = net.createServer();
  await new Promise(resolve => probe.listen(0, '127.0.0.1', resolve));
  const port = probe.address().port;
  await new Promise(resolve => probe.close(resolve));
  base = `http://127.0.0.1:${port}`;
  password = 'timetable-disposable-test-20261224';
  server = spawn('python3', ['app.py', '--host', '127.0.0.1', '--port', String(port), '--db', join(ownedDir, 'test.sqlite3'), '--production-bootstrap'], {
    cwd: process.cwd(),
    env: { ...process.env, CENTER_EDU_ADMIN_PASSWORD: password, CENTER_EDU_INITIAL_BRANCH_CODE: 'QA', CENTER_EDU_INITIAL_BRANCH_NAME: 'Chi nhánh QA' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  server.stdout.on('data', chunk => { serverOutput += String(chunk); });
  server.stderr.on('data', chunk => { serverOutput += String(chunk); });
  for (let attempt = 0; attempt < 80; attempt += 1) {
    if (server.exitCode !== null) throw new Error(`Disposable test server exited: ${serverOutput}`);
    try { if ((await fetch(base)).status === 200) break; } catch { /* server startup */ }
    await new Promise(resolve => setTimeout(resolve, 100));
    if (attempt === 79) throw new Error(`Disposable test server did not start: ${serverOutput}`);
  }
}

let browser;
browser = await chromium.launch({ headless: true });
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
    const teacherC = (await api('/api/teachers', { method: 'POST', body: {
      full_name: `QA Teacher C ${suffix}`, username: `qa_tt_c_${suffix}`, email: `qa_tt_c_${suffix}@example.test`, password: 'Disposable_QA_1123#', branch_id: branch.id,
    } })).data;
    const course = (await api('/api/courses', { method: 'POST', body: {
      code: `QA-TT-COURSE-${suffix}`, name: `QA timetable course ${suffix}`,
      daily_evaluation: 'QA timetable daily evaluation',
    } })).data;
    const klass = (await api('/api/classes', { method: 'POST', body: { course_id: course.id, code: `QA-TT-CLASS-${suffix}`, status: 'OPEN', teacher_id: teacherA.id, branch_id: branch.id } })).data;
    const session = (await api('/api/timetable', { method: 'POST', body: {
      class_id: klass.id, session_date: sessionDate, start_time: '18:00', end_time: '19:00', room: `QA room ${suffix}`,
      teacher_assignments: [
        { teacher_id: teacherA.id, assignment_type: 'PRIMARY', start_time: '18:00', end_time: '18:30', note: 'Phần nền tảng' },
        { teacher_id: teacherB.id, assignment_type: 'PRIMARY', start_time: '18:30', end_time: '19:00', note: 'Phần luyện tập' },
        { teacher_id: teacherC.id, assignment_type: 'ASSISTANT', start_time: '18:15', end_time: '18:45', note: 'Hỗ trợ lớp' },
      ],
    } })).data;
    return { teacherA, teacherB, teacherC, klass, session, sessionDate };
  });

  await page.goto(`${base}/training/timetable`);
  const edit = page.locator(`#screen .timetable-edit[data-id="${fixture.session.id}"]`);
  await edit.waitFor({ state: 'visible' });
  await edit.click();
  const dialog = page.locator('.modal');
  await dialog.getByRole('heading', { name: 'Sửa buổi học' }).waitFor();
  const assignmentRows = dialog.locator('[data-teacher-assignment]');
  assert.equal(await assignmentRows.count(), 3, 'existing primary and assistant teacher assignments should load together');
  const teacherSelect = assignmentRows.nth(0).locator('select[aria-label="Giáo viên được phân công"]');
  assert.equal(await teacherSelect.isVisible(), true);
  assert.equal(await teacherSelect.inputValue(), String(fixture.teacherA.id));
  await page.screenshot({ path: join(captureDir, '01-timetable-edit-teacher-before.png') });

  await assignmentRows.nth(1).locator('[name=assignment_note]').fill('Phần luyện tập đã cập nhật');
  await page.screenshot({ path: join(captureDir, '02-timetable-edit-teacher-selected.png') });
  await dialog.getByRole('button', { name: 'Lưu' }).click();
  await page.getByText('Đã cập nhật buổi học').waitFor();
  await page.reload();
  const saved = await page.evaluate(async id => (await api('/api/timetable')).data.find(row => String(row.id) === String(id)), fixture.session.id);
  assert.equal(saved.teacher_id, fixture.teacherA.id, 'the first primary teacher should remain the compatibility teacher after editing another assignment');
  assert.deepEqual(saved.teacher_assignments.map(item => [item.teacher_id, item.assignment_type, item.note]), [
    [fixture.teacherA.id, 'PRIMARY', 'Phần nền tảng'],
    [fixture.teacherB.id, 'PRIMARY', 'Phần luyện tập đã cập nhật'],
    [fixture.teacherC.id, 'ASSISTANT', 'Hỗ trợ lớp'],
  ], 'every teacher interval and note should persist after reload');
  await page.locator(`#screen .timetable-edit[data-id="${fixture.session.id}"]`).click();
  await page.locator('.modal').getByRole('heading', { name: 'Sửa buổi học' }).waitFor();
  assert.equal(await page.locator('.modal [data-teacher-assignment]').count(), 3);
  assert.equal(await page.locator('.modal [data-teacher-assignment]').nth(1).locator('[name=assignment_note]').inputValue(), 'Phần luyện tập đã cập nhật');
  await page.screenshot({ path: join(captureDir, '03-timetable-edit-teacher-after-reload.png') });
  await page.getByRole('button', { name: 'Hủy', exact: true }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(id => window.timetableEditModal(id), fixture.session.id);
  const mobileModal = page.locator('.modal');
  await mobileModal.waitFor();
  const modalBounds = await mobileModal.boundingBox();
  const selectBounds = await mobileModal.locator('.timetable-teacher-assignment select').first().boundingBox();
  const mobileScroll = await mobileModal.evaluate(node => ({ clientHeight: node.clientHeight, scrollHeight: node.scrollHeight }));
  assert.ok(modalBounds && modalBounds.width <= 390, 'edit form should fit a 390px viewport');
  assert.ok(selectBounds && selectBounds.x >= 0 && selectBounds.x + selectBounds.width <= 390, 'teacher selector should remain visible on mobile');
  assert.ok(mobileScroll.scrollHeight > mobileScroll.clientHeight, 'the full multi-teacher edit form should remain reachable by scrolling on mobile');
  await page.screenshot({ path: join(captureDir, '04-timetable-edit-teacher-mobile-390.png') });
  await mobileModal.evaluate(node => { node.scrollTop = node.scrollHeight; });
  await mobileModal.getByRole('button', { name: 'Lưu' }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: join(captureDir, '05-timetable-edit-teacher-mobile-bottom-390.png') });
  assert.equal(await mobileModal.getByRole('button', { name: 'Lưu' }).isVisible(), true, 'the save action should be reachable at the end of the mobile modal');
  await page.getByRole('button', { name: 'Hủy', exact: true }).click();
  assert.deepEqual(pageErrors, [], 'the schedule edit flow should not raise browser errors');
  console.log(JSON.stringify({ result: 'PASS', flow: 'multi-teacher timetable edit -> preserve intervals and notes -> save -> reload -> mobile view', sessionId: fixture.session.id, classCode: fixture.klass.code, date: fixture.sessionDate, screenshots: captureDir }));
} finally {
  await browser?.close();
  if (server && server.exitCode === null) server.kill('SIGTERM');
  if (ownedDir) rmSync(ownedDir, { recursive: true, force: true });
}
