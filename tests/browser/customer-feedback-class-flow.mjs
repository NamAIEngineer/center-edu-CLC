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
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, locale: 'vi-VN' });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  const capture = async (filename, fullPage = true) => {
    if (!process.env.CENTER_EDU_VISUAL_CAPTURE_DIR) return;
    await page.locator('.request-feedback').waitFor({ state: 'hidden' });
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(100);
    mkdirSync(process.env.CENTER_EDU_VISUAL_CAPTURE_DIR, { recursive: true });
    await page.screenshot({ path: join(process.env.CENTER_EDU_VISUAL_CAPTURE_DIR, filename), fullPage });
  };
  const capturePending = async filename => {
    if (!process.env.CENTER_EDU_VISUAL_CAPTURE_DIR) return;
    mkdirSync(process.env.CENTER_EDU_VISUAL_CAPTURE_DIR, { recursive: true });
    await page.screenshot({ path: join(process.env.CENTER_EDU_VISUAL_CAPTURE_DIR, filename), fullPage: true });
  };
  await page.goto(base);
  await page.locator('[name=login]').fill('admin');
  await page.locator('[name=password]').fill(password);
  await page.locator('button[type=submit]').click();
  await page.locator('#main-view:not([hidden])').waitFor();
  await page.waitForFunction(() => !document.querySelector('#branch-manager-scope')?.hidden);
  await page.setViewportSize({ width: 390, height: 844 });
  const mobileHeader = await page.evaluate(() => ({
    documentWidth: document.documentElement.scrollWidth,
    branchScope: (() => {
      const element = document.querySelector('#branch-manager-scope');
      const rect = element.getBoundingClientRect();
      return { hidden: element.hidden, left: rect.left, right: rect.right, width: rect.width };
    })(),
    actions: [...document.querySelector('.topbar-actions').children].map(element => {
      const rect = element.getBoundingClientRect();
      return { label: element.getAttribute('aria-label') || element.title || element.className, left: rect.left, right: rect.right };
    }),
  }));
  assert.equal(mobileHeader.documentWidth, 390, `mobile shell must not overflow: ${JSON.stringify(mobileHeader)}`);
  assert.equal(mobileHeader.branchScope.hidden, false);
  assert.ok(mobileHeader.branchScope.left >= 0 && mobileHeader.branchScope.right <= 390, `branch selector is clipped: ${JSON.stringify(mobileHeader.branchScope)}`);
  assert.ok(mobileHeader.actions.every(item => item.left >= 0 && item.right <= 390), `header actions are clipped: ${JSON.stringify(mobileHeader.actions)}`);
  await capture('dashboard-mobile-header.png');
  await page.setViewportSize({ width: 1440, height: 1000 });
  const setup = await page.evaluate(async () => {
    const created = (await CenterEdu.api('/api/courses', { method: 'POST', body: { code: 'FEEDBACK-UI', name: 'Feedback UI', sessions_count: 3, hours: 6, fee_method: 'Theo khóa', daily_evaluation: 'Đánh giá chuẩn' } })).data;
    const alternateCourse = (await CenterEdu.api('/api/courses', { method: 'POST', body: { code: 'FEEDBACK-ALT', name: 'Feedback UI alternate', sessions_count: 5, hours: 10, fee_method: 'Theo khóa', daily_evaluation: 'Đánh giá chuẩn' } })).data;
    await CenterEdu.api(`/api/courses/${created.id}/syllabus/sessions`, { method: 'POST', body: { session_number: 1, title: 'Bài chào hỏi', content: 'Nội dung buổi đầu' } });
    const roomA = (await CenterEdu.api('/api/classrooms', { method: 'POST', body: { code: 'R-A', name: 'Phòng kiểm thử trùng tên' } })).data;
    const roomB = (await CenterEdu.api('/api/classrooms', { method: 'POST', body: { code: 'R-B', name: 'Phòng kiểm thử trùng tên' } })).data;
    for (const suffix of ['C', 'D', 'E', 'F', 'G']) {
      await CenterEdu.api('/api/classrooms', { method: 'POST', body: { code: `R-${suffix}`, name: `Phòng kiểm thử ${suffix}` } });
    }
    const branch = (await CenterEdu.api('/api/branch-manager/branches')).data[0];
    const student = (await CenterEdu.api('/api/students', { method: 'POST', body: {
      student_code: 'FEEDBACK-STUDENT', full_name: 'Học viên kiểm thử', parent1_name: 'Phụ huynh kiểm thử', email: 'class-feedback@example.test', branch_id: branch.id,
    } })).data;
    const studentAfterFilter = (await CenterEdu.api('/api/students', { method: 'POST', body: {
      student_code: 'FEEDBACK-STUDENT-2', full_name: 'Học viên sau lọc', email: 'class-feedback-2@example.test', branch_id: branch.id,
    } })).data;
    const teacherA = (await CenterEdu.api('/api/teachers', { method: 'POST', body: {
      full_name: 'Giáo viên kiểm thử A', username: 'feedback_teacher_a', email: 'feedback-teacher-a@example.test', password: 'feedback-class-disposable-test',
    } })).data;
    const teacherB = (await CenterEdu.api('/api/teachers', { method: 'POST', body: {
      full_name: 'Giáo viên kiểm thử B', username: 'feedback_teacher_b', email: 'feedback-teacher-b@example.test', password: 'feedback-class-disposable-test',
    } })).data;
    const teacherC = (await CenterEdu.api('/api/teachers', { method: 'POST', body: {
      full_name: 'Trợ giảng kiểm thử C', username: 'feedback_teacher_c', email: 'feedback-teacher-c@example.test', password: 'feedback-class-disposable-test',
    } })).data;
    const sessionSlotA = (await CenterEdu.api('/api/session-slots', { method: 'POST', body: {
      code: 'QA-CLASS-MONDAY', name: 'Lịch Thứ Hai', start_time: '18:30', end_time: '20:00', day_of_weeks: [1],
    } })).data;
    const sessionSlotB = (await CenterEdu.api('/api/session-slots', { method: 'POST', body: {
      code: 'QA-CLASS-WEDNESDAY', name: 'Lịch Thứ Tư', start_time: '17:00', end_time: '18:30', day_of_weeks: [3],
    } })).data;
    const sessionSlotC = (await CenterEdu.api('/api/session-slots', { method: 'POST', body: {
      code: 'QA-CLASS-TUESDAY', name: 'Lịch Thứ Ba', start_time: '18:00', end_time: '19:30', day_of_weeks: [2],
    } })).data;
    const sessionSlotD = (await CenterEdu.api('/api/session-slots', { method: 'POST', body: {
      code: 'QA-CLASS-THURSDAY', name: 'Lịch Thứ Năm', start_time: '16:00', end_time: '17:30', day_of_weeks: [4],
    } })).data;
    return { course: created, alternateCourse, student, studentAfterFilter, roomA, roomB, branch, teacherA, teacherB, teacherC, sessionSlotA, sessionSlotB, sessionSlotC, sessionSlotD };
  });
  await page.evaluate(() => navigate('/center/student/index'));
  await page.waitForFunction(() => CenterEdu.state.route === '/center/student/index');
  await page.locator('#add-student').waitFor();
  await capture('student-list-before-create.png');
  await page.locator('#add-student').click();
  const studentDialog = page.locator('.modal-backdrop').filter({ hasText: 'Thêm học viên' });
  await studentDialog.waitFor();
  const uiStudentCode = 'FEEDBACK-STUDENT-UI';
  await studentDialog.locator('[name=student_code]').fill(uiStudentCode);
  await studentDialog.locator('[name=full_name]').fill('Học viên nhập từ UI');
  await studentDialog.locator('[name=email]').fill('feedback-student-ui@example.test');
  let studentCreatePosts = 0;
  await page.route('**/api/students', async route => {
    if (route.request().method() === 'POST') {
      studentCreatePosts += 1;
      await new Promise(resolve => setTimeout(resolve, 350));
    }
    await route.continue();
  });
  const studentCreated = page.waitForResponse(response => new URL(response.url()).pathname === '/api/students' && response.request().method() === 'POST');
  await studentDialog.getByRole('button', { name: 'Lưu học viên', exact: true }).click();
  const studentCreatePending = studentDialog.getByRole('button', { name: 'Đang lưu…', exact: true });
  await studentCreatePending.waitFor();
  assert.equal(await studentCreatePending.isDisabled(), true);
  assert.equal(await studentCreatePending.getAttribute('aria-busy'), 'true');
  assert.equal(await studentCreatePending.locator('.button-spinner').count(), 1);
  await capturePending('student-create-pending.png');
  await studentDialog.locator('form').dispatchEvent('submit');
  await new Promise(resolve => setTimeout(resolve, 50));
  assert.equal(studentCreatePosts, 1, 'a repeated student create submit must send only one POST');
  assert.equal((await studentCreated).status(), 201);
  await page.unroute('**/api/students');
  const studentRow = page.locator('#screen table tbody tr').filter({ hasText: uiStudentCode });
  await studentRow.waitFor();
  await capture('student-created-from-ui.png');
  await page.reload({ waitUntil: 'networkidle' });
  const persistedStudentRow = page.locator('#screen table tbody tr').filter({ hasText: uiStudentCode });
  await persistedStudentRow.waitFor();
  const studentId = await persistedStudentRow.locator('.student-edit').getAttribute('data-id');
  await persistedStudentRow.locator('.student-edit').click();
  const editStudentDialog = page.locator('.modal-backdrop').filter({ hasText: 'Sửa học viên' });
  await editStudentDialog.waitFor();
  await editStudentDialog.locator('[name=full_name]').fill('Học viên UI đã sửa');
  let studentUpdatePosts = 0;
  await page.route(`**/api/students/${studentId}`, async route => {
    if (route.request().method() === 'POST') {
      studentUpdatePosts += 1;
      if (studentUpdatePosts === 1) {
        await route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ ok: false, error: { message: 'Tạm thời chưa cập nhật học viên, hãy thử lại.' } }) });
        return;
      }
      await new Promise(resolve => setTimeout(resolve, 700));
    }
    await route.continue();
  });
  await editStudentDialog.getByRole('button', { name: 'Lưu', exact: true }).click();
  await editStudentDialog.locator('.modal-error').getByText('Tạm thời chưa cập nhật học viên, hãy thử lại.', { exact: true }).waitFor();
  const studentRetry = editStudentDialog.getByRole('button', { name: 'Lưu', exact: true });
  assert.equal(await studentRetry.isDisabled(), false);
  assert.equal(await studentRetry.getAttribute('aria-busy'), null);
  assert.equal(await studentRetry.locator('.button-spinner').count(), 0);
  await capture('student-save-error-retry-ready.png');
  const studentUpdated = page.waitForResponse(response => new URL(response.url()).pathname === `/api/students/${studentId}` && response.request().method() === 'POST');
  await studentRetry.click();
  const studentUpdatePending = editStudentDialog.getByRole('button', { name: 'Đang lưu…', exact: true });
  await studentUpdatePending.waitFor();
  assert.equal(await studentUpdatePending.getAttribute('aria-busy'), 'true');
  assert.equal(await studentUpdatePending.locator('.button-spinner').count(), 1);
  assert.equal(await editStudentDialog.locator('.modal-error').innerText(), '', 'a retry should clear the previous student error while saving');
  await capturePending('student-update-pending.png');
  assert.equal((await studentUpdated).status(), 200);
  await page.unroute(`**/api/students/${studentId}`);
  const updatedStudentRow = page.locator('#screen table tbody tr').filter({ hasText: uiStudentCode });
  await updatedStudentRow.waitFor();
  assert.match(await updatedStudentRow.innerText(), /Học viên UI đã sửa/);
  await capture('student-updated-from-ui.png');
  await page.reload({ waitUntil: 'networkidle' });
  const persistedUpdatedStudentRow = page.locator('#screen table tbody tr').filter({ hasText: uiStudentCode });
  await persistedUpdatedStudentRow.waitFor();
  assert.match(await persistedUpdatedStudentRow.innerText(), /Học viên UI đã sửa/);

  await page.route('**/api/students/preview', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ ok: true, data: { headers: ['Mã học viên', 'Họ tên', 'Email'], rows: [{ 'Mã học viên': 'FEEDBACK-IMPORT', 'Họ tên': 'Học viên CSV', Email: 'feedback-import@example.test' }], errors: [], valid_count: 1, count: 1 } }),
  }));
  let importPosts = 0;
  let releaseImport;
  let signalImportStart;
  const importStarted = new Promise(resolve => { signalImportStart = resolve; });
  await page.route('**/api/students/import', async route => {
    if (route.request().method() !== 'POST') return route.continue();
    importPosts += 1;
    if (importPosts === 1) {
      await route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ ok: false, error: { message: 'Tạm thời chưa nhập được học viên, hãy thử lại.' } }) });
      return;
    }
    signalImportStart();
    await new Promise(resolve => { releaseImport = resolve; });
    await route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ ok: true, data: { count: 1 } }) });
  });
  await page.locator('#import-students').click();
  await page.locator('#student-upload').setInputFiles({ name: 'feedback-students.csv', mimeType: 'text/csv', buffer: Buffer.from('Mã học viên,Họ tên,Email\\nFEEDBACK-IMPORT,Học viên CSV,feedback-import@example.test') });
  const importDialog = page.locator('.modal-backdrop').filter({ hasText: 'Xem trước upload học viên' });
  await importDialog.waitFor();
  const importSubmit = importDialog.getByRole('button', { name: 'Lưu', exact: true });
  await importSubmit.click();
  await importDialog.locator('.import-save-error').getByText('Tạm thời chưa nhập được học viên, hãy thử lại.', { exact: true }).waitFor();
  assert.equal(await importSubmit.isDisabled(), false);
  await capture('student-import-error-retry-ready.png');
  await importSubmit.click();
  await importStarted;
  const importPending = importDialog.getByRole('button', { name: 'Đang nhập…', exact: true });
  await importPending.waitFor();
  assert.equal(await importPending.getAttribute('aria-busy'), 'true');
  assert.equal(await importPending.locator('.button-spinner').count(), 1);
  assert.equal(await importDialog.locator('.import-save-error').isHidden(), true, 'a retry should hide the previous import error while saving');
  await capturePending('student-import-pending.png');
  await importDialog.locator('.confirm-student-import').dispatchEvent('click');
  assert.equal(importPosts, 2, 'a repeated import click while pending must not send another POST');
  releaseImport();
  await importDialog.waitFor({ state: 'detached' });
  await page.getByText('Đã nhập 1 học viên', { exact: true }).waitFor();
  await page.unroute('**/api/students/preview');
  await page.unroute('**/api/students/import');

  await page.evaluate(() => navigate('/training/class?study_status=all'));
  const addClass = page.getByRole('button', { name: 'Thêm mới', exact: true });
  await addClass.waitFor();
  let failCourseRead = true;
  await page.route('**/api/courses', async route => {
    if (route.request().method() === 'GET' && failCourseRead) {
      failCourseRead = false;
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: false, error: { message: 'Danh sách khóa học tạm thời không tải được' } }) });
      return;
    }
    await route.continue();
  });
  const emptySessionSlotsRoute = route => route.request().method() === 'GET' ? route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ ok: true, data: [] }),
  }) : route.continue();
  const sessionSlotsRequest = '**/api/session-slots*';
  await page.route(sessionSlotsRequest, emptySessionSlotsRoute);
  const emptyRoomsRoute = route => route.request().method() === 'GET' ? route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ ok: true, data: [] }),
  }) : route.continue();
  const roomsRequest = '**/api/classrooms*';
  await page.route(roomsRequest, emptyRoomsRoute);
  await capture('class-list-before-create.png');
  await addClass.click();
  await page.waitForURL(/\/training\/class\/create$/);
  const loadError = page.locator('.training-class-reference-error');
  await loadError.waitFor();
  assert.match(await loadError.innerText(), /Không thể tải khóa học, giáo viên, phòng học hoặc ca học/);
  assert.doesNotMatch(await loadError.innerText(), /failed to fetch/i);
  assert.equal(await page.locator('.training-create-wizard').count(), 0, 'do not show an empty class form when required references failed');
  await capture('class-reference-load-error.png');
  await page.unroute('**/api/courses');
  await page.getByRole('button', { name: 'Thử tải lại' }).click();
  const manualForm = page.locator('.training-create-wizard');
  await manualForm.waitFor();
  assert.equal(await manualForm.locator('[data-schedule-mode="manual"]').count(), 2, 'empty active Ca học configuration should expose two manual schedule entries');
  assert.equal(await manualForm.locator('[name="weekly_session_slot"]').count(), 0, 'manual entry should not require an unavailable configured slot');
  assert.equal(await manualForm.locator('[name="weekly_day"]').count(), 2, 'manual entry should use a weekday dropdown');
  assert.equal(await manualForm.locator('[name="weekly_start_time"]').first().getAttribute('type'), 'time');
  assert.match(await manualForm.locator('.training-wizard-panel').nth(1).innerText(), /Chưa có ca học đang hoạt động.*chọn thứ và nhập giờ trực tiếp/s);
  await manualForm.locator('[name=course_id]').selectOption(String(setup.course.id));
  await manualForm.locator('[name=number_of_session]').fill('5');
  await manualForm.locator('[name=name]').fill('Lớp lịch nhập trực tiếp');
  await manualForm.locator('[name=code]').fill('FEEDBACK-MANUAL-SLOTS');
  await manualForm.locator('[name=open_at]').fill('2027-01-04');
  await manualForm.locator('[name=teacher_id]').selectOption(String(setup.teacherA.id));
  await manualForm.locator('.training-wizard-actions button[type=submit]').click();
  const manualSlots = manualForm.locator('[data-weekly-slot]');
  await manualSlots.first().waitFor({ state: 'visible' });
  await manualSlots.nth(0).locator('[name=weekly_day]').selectOption('1');
  await manualSlots.nth(0).locator('[name=weekly_start_time]').fill('18:00');
  await manualSlots.nth(0).locator('[name=weekly_end_time]').fill('19:30');
  await manualSlots.nth(0).locator('[name=weekly_room_label]').fill('Phòng QA nhập tay A');
  await manualSlots.nth(0).locator('[name=weekly_teacher_id]').selectOption(String(setup.teacherA.id));
  await manualSlots.nth(1).locator('[name=weekly_day]').selectOption('3');
  await manualSlots.nth(1).locator('[name=weekly_start_time]').fill('17:00');
  await manualSlots.nth(1).locator('[name=weekly_end_time]').fill('18:30');
  await manualSlots.nth(1).locator('[name=weekly_room_label]').fill('Phòng QA nhập tay B');
  await manualSlots.nth(1).locator('[name=weekly_teacher_id]').selectOption(String(setup.teacherB.id));
  await page.setViewportSize({ width: 390, height: 844 });
  const manualLayout = await page.evaluate(() => ({
    width: document.documentElement.scrollWidth,
    entries: document.querySelectorAll('.training-create-wizard [data-schedule-mode="manual"]').length,
  }));
  assert.equal(manualLayout.width, 390, `manual weekly schedule should fit mobile: ${JSON.stringify(manualLayout)}`);
  assert.equal(manualLayout.entries, 2);
  assert.equal(await manualSlots.locator('[name=weekly_room]').count(), 0, 'empty room inventory should allow a room name instead of an empty select');
  await manualSlots.nth(1).locator('[name=weekly_room_label]').blur();
  await capture('class-schedule-manual-fallback-mobile.png');
  await page.setViewportSize({ width: 1440, height: 1000 });
  await manualForm.locator('.training-wizard-actions button[type=submit]').click();
  await page.waitForURL(/\/training\/class\/student\/list\/\d+\?wizard=class-create$/);
  const manualClassId = Number(new URL(page.url()).pathname.match(/\/student\/list\/(\d+)$/)?.[1]);
  const manualSessions = await page.evaluate(async id => (await CenterEdu.api(`/api/classes/${id}/sessions`)).data, manualClassId);
  assert.equal(manualSessions.length, 5, 'manual fallback should generate the requested session count');
  assert.deepEqual(manualSessions.map(item => item.session_slot_id ?? null), [null, null, null, null, null], 'manual fallback should not invent configured slot IDs');
  assert.deepEqual(manualSessions.map(item => item.classroom_id ?? null), [null, null, null, null, null], 'manual room entry should not invent configured room IDs');
  assert.deepEqual(manualSessions.map(item => item.room), ['Phòng QA nhập tay A', 'Phòng QA nhập tay B', 'Phòng QA nhập tay A', 'Phòng QA nhập tay B', 'Phòng QA nhập tay A']);
  assert.deepEqual(manualSessions.map(item => item.start_time), ['18:00', '17:00', '18:00', '17:00', '18:00']);
  assert.deepEqual(manualSessions.map(item => item.teacher_id), [setup.teacherA.id, setup.teacherB.id, setup.teacherA.id, setup.teacherB.id, setup.teacherA.id]);
  await page.goto(`${base}/training/class?study_status=all&edit=${manualClassId}`);
  const manualEdit = page.locator('.training-class-edit-form');
  await manualEdit.waitFor();
  const manualEditRows = manualEdit.locator('[data-weekly-slot]');
  assert.equal(await manualEditRows.count(), 2);
  assert.equal(await manualEdit.locator('[data-schedule-mode="manual"]').count(), 2, 'schedule edit should stay editable when no configured Ca học exists');
  assert.deepEqual(await manualEditRows.locator('[name=weekly_room_label]').evaluateAll(nodes => nodes.map(node => node.value)), ['Phòng QA nhập tay A', 'Phòng QA nhập tay B']);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(150);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390, 'manual schedule edit should fit mobile');
  await capture('class-schedule-manual-edit-mobile.png');
  await page.setViewportSize({ width: 1440, height: 1000 });
  await manualEditRows.nth(0).locator('[name=weekly_day]').selectOption('2');
  await manualEditRows.nth(0).locator('[name=weekly_start_time]').fill('18:15');
  await manualEdit.locator('[name=effective_from]').fill('2027-01-11');
  const manualScheduleResponse = page.waitForResponse(response => response.request().method() === 'POST'
    && new URL(response.url()).pathname === `/api/classes/${manualClassId}/schedule`);
  await manualEdit.getByRole('button', { name: 'Lưu' }).click();
  const savedManualScheduleResponse = await manualScheduleResponse;
  const savedManualScheduleBody = await savedManualScheduleResponse.json();
  assert.equal(savedManualScheduleResponse.status(), 200, `manual schedule save should return HTTP 200: ${JSON.stringify(savedManualScheduleBody)}`);
  assert.equal(savedManualScheduleBody.ok, true, `manual schedule save should succeed: ${JSON.stringify(savedManualScheduleBody)}`);
  await manualEdit.waitFor({ state: 'detached' });
  const manualEditError = await manualEdit.count() ? await manualEdit.locator('[role=alert]').innerText() : '';
  assert.equal(manualEditError, '', 'manual schedule edit should save without validation or server errors');
  const editedManualSessions = await page.evaluate(async id => (await CenterEdu.api(`/api/classes/${id}/sessions`)).data, manualClassId);
  const futureManualSessions = editedManualSessions.filter(item => item.session_date >= '2027-01-11' && item.status === 'SCHEDULED');
  assert.equal(futureManualSessions.length, 3, 'manual weekly schedule edit should regenerate the remaining course sessions');
  assert.equal(futureManualSessions.find(item => item.start_time === '18:15')?.room, 'Phòng QA nhập tay A');
  assert.ok(futureManualSessions.some(item => item.room === 'Phòng QA nhập tay B'));
  await page.evaluate(() => navigate('/training/class?study_status=all'));
  await addClass.waitFor();
  await page.unroute(sessionSlotsRequest, emptySessionSlotsRoute);
  await page.unroute(roomsRequest, emptyRoomsRoute);
  await addClass.click();
  await page.waitForURL(/\/training\/class\/create$/);
  const form = page.locator('.training-create-wizard');
  await form.waitFor();
  await capture('class-create-opened-from-list.png');
  await capture('class-reference-load-recovered.png');
  assert.equal(await form.locator('.training-class-create-steps').count(), 1, 'class wizard should use its dedicated progress stepper');
  assert.equal(await form.locator('.training-class-step-icon').count(), 3, 'the three wizard steps should use visual icons while keeping accessible labels');
  assert.equal(await form.locator('.training-class-create-steps').evaluate(node => getComputedStyle(node, '::before').height), '4px', 'class stepper should show the connecting progress line');
  assert.equal(await page.locator('.training-class-create-title').count(), 1, 'class title should use the demo-sized header treatment');
  assert.equal(await form.locator('.training-class-info-panel').count(), 1);
  assert.equal(await form.locator('.training-wizard-actions button[type=submit]').innerText(), 'Lưu & đi tiếp', 'first step action should match the demo label');
  assert.equal(await form.locator('[name=fullname]').count(), 0);
  assert.equal(await form.getByRole('tab', { name: '2. Lịch học' }).isDisabled(), true, 'future steps cannot be opened before completing the current step');
  assert.equal(await form.locator('[name=course_id]').inputValue(), '', 'course should remain explicitly unselected like the demo');
  assert.equal(await form.locator('[name=number_of_session]').inputValue(), '', 'session count should wait for an explicitly selected course');
  assert.equal(await form.locator('[name=number_of_hours]').inputValue(), '', 'hours should wait for an explicitly selected course');
  await form.locator('[name=course_id]').selectOption(String(setup.course.id));
  assert.equal(await form.locator('[name=number_of_session]').inputValue(), '3', 'selected course should initialize its session count');
  assert.equal(await form.locator('[name=number_of_session]').isEditable(), true, 'session count should remain editable like the demo');
  assert.equal(await form.locator('[name=number_of_hours]').inputValue(), '6', 'hours should initialize from the selected course');
  await form.locator('[name=course_id]').selectOption(String(setup.alternateCourse.id));
  assert.equal(await form.locator('[name=number_of_session]').inputValue(), '5', 'session count should follow the selected course');
  assert.equal(await form.locator('[name=number_of_hours]').inputValue(), '10', 'hours should follow a changed course while still untouched');
  await form.locator('[name=course_id]').selectOption(String(setup.course.id));
  assert.equal(await form.locator('[name=number_of_hours]').inputValue(), '6', 'hours should follow the selected course while still untouched');
  await form.locator('[name=number_of_session]').fill('4');
  assert.equal(await form.locator('[name=number_of_session]').inputValue(), '4', 'session count should accept a user override');
  await form.locator('[name=number_of_hours]').fill('8');
  await form.locator('[name=course_id]').selectOption(String(setup.alternateCourse.id));
  assert.equal(await form.locator('[name=number_of_session]').inputValue(), '4', 'changing course should preserve a session count already entered by the user');
  assert.equal(await form.locator('[name=number_of_hours]').inputValue(), '8', 'changing course should preserve an hours value already entered by the user');
  await form.locator('[name=course_id]').selectOption(String(setup.course.id));
  await form.locator('[name=number_of_session]').fill('3');
  await form.locator('[name=name]').fill('Lớp phản hồi');
  await form.locator('[name=teacher_id]').selectOption(String(setup.teacherA.id));
  const classCode = await form.locator('[name=code]').inputValue();
  assert.match(classCode, /^LOP-PHAN-HOI-[A-Z0-9]+$/, 'class code should be prefilled and distinct from the class name');
  assert.match(await form.locator('.training-wizard-field:has([name="name"])').innerText(), /\*/);
  assert.equal(await form.locator('[name=center_label]').isDisabled(), false);
  assert.equal(await form.locator('[name=center_label]').isEditable(), false);
  await form.locator('[name=primary_manager]').fill('CM kiểm thử chính');
  await form.locator('[name=secondary_manager]').fill('CM kiểm thử phụ');
  await form.locator('[name=course_id]').selectOption(String(setup.course.id));
  const demoFieldRows = await form.evaluate(node => {
    const top = name => Math.round(node.querySelector(`.training-wizard-field:has([name="${name}"])`).getBoundingClientRect().top);
    return {
      sessionAndHours: [top('number_of_session'), top('number_of_hours')],
      teacherSessionCounts: [top('number_of_session_vietnam_teacher'), top('number_of_session_foreign_teacher')],
      capacityAndNote: [top('max_student'), top('note')],
      noteBounds: (() => {
        const capacity = node.querySelector('.training-wizard-field:has([name="max_student"])').getBoundingClientRect();
        const note = node.querySelector('.training-wizard-field:has([name="note"])').getBoundingClientRect();
        const panel = node.querySelector('.training-class-info-panel').getBoundingClientRect();
        return { capacityLeft: capacity.left, noteLeft: note.left, noteWidth: note.width, panelWidth: panel.width };
      })(),
    };
  });
  assert.equal(demoFieldRows.sessionAndHours[0], demoFieldRows.sessionAndHours[1], 'session count and total hours should share the demo row');
  assert.equal(demoFieldRows.teacherSessionCounts[0], demoFieldRows.teacherSessionCounts[1], 'teacher session counts should share the demo row');
  assert.equal(demoFieldRows.capacityAndNote[0], demoFieldRows.capacityAndNote[1], 'capacity and notes should share the demo row');
  assert.ok(demoFieldRows.noteBounds.noteLeft > demoFieldRows.noteBounds.capacityLeft, 'notes should stay in the right column beside capacity');
  assert.ok(demoFieldRows.noteBounds.noteWidth < demoFieldRows.noteBounds.panelWidth * 0.65, 'notes should not expand across both desktop columns');
  assert.equal(await form.locator('[name=daily_evaluation]').evaluate(node => node.tagName), 'SELECT');
  assert.equal(await form.locator('[name=daily_evaluation]').evaluate(node => node.required), true, 'daily evaluation is required on the demo class form');
  assert.equal(await form.locator('[name=daily_evaluation]').inputValue(), 'Đánh giá chuẩn');
  const absenceLimit = form.locator('[name=absence_max_sessions_class]');
  assert.equal(await absenceLimit.getAttribute('min'), '1');
  assert.equal(await absenceLimit.getAttribute('max'), '1000');
  assert.equal(await absenceLimit.evaluate(node => node.required), false, 'the demo absence threshold is optional');
  assert.match(await form.locator('.training-wizard-field:has([name="absence_max_sessions_class"])').innerText(), /Để trống: theo số buổi của khóa học.*50%.*Lần 1.*Lần 2/);
  await absenceLimit.fill('2');
  assert.equal(await form.locator('[name=type_cost][value="0"]').isChecked(), true);
  assert.equal(await form.locator('[name=open_at]').getAttribute('type'), 'date', 'date inputs should keep the browser calendar picker');
  assert.equal(await form.locator('[name=open_at]').locator('xpath=..').locator('.training-date-display').innerText(), 'dd/mm/yyyy');
  await form.locator('[name=open_at]').fill('2026-12-01');
  assert.equal(await form.locator('[name=open_at]').locator('xpath=..').locator('.training-date-display').innerText(), '01/12/2026', 'date display should match the demo’s fixed Vietnamese format');
  await form.locator('[name=open_at]').evaluate(node => node.blur());
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(250);
  const mobileForm = await page.evaluate(() => ({
    documentWidth: document.documentElement.scrollWidth,
    scrollY: window.scrollY,
    form: (() => { const rect = document.querySelector('.training-create-wizard').getBoundingClientRect(); return { left: rect.left, right: rect.right }; })(),
    steps: [...document.querySelectorAll('.training-wizard-steps [role="tab"]')].map(node => {
      const rect = node.getBoundingClientRect();
      return { text: node.textContent, left: rect.left, right: rect.right, top: rect.top, hidden: node.hidden, selected: node.getAttribute('aria-selected') };
    }),
  }));
  assert.equal(mobileForm.documentWidth, 390, `class create page must not overflow on mobile: ${JSON.stringify(mobileForm)}`);
  assert.equal(mobileForm.scrollY, 0, 'mobile screenshot should show the top of the form');
  assert.ok(mobileForm.form.left >= 0 && mobileForm.form.right <= 390, `class create form is clipped on mobile: ${JSON.stringify(mobileForm.form)}`);
  assert.equal(mobileForm.steps.length, 3);
  assert.equal(mobileForm.steps.filter(step => step.selected === 'true').length, 1);
  assert.ok(Math.max(...mobileForm.steps.map(step => step.top)) - Math.min(...mobileForm.steps.map(step => step.top)) <= 1, `mobile stepper should stay on one row: ${JSON.stringify(mobileForm.steps)}`);
  const mobileField = await form.locator('.training-class-info-panel .training-wizard-field').first().evaluate(field => {
    const caption = field.querySelector('span').getBoundingClientRect();
    const control = field.querySelector('input,select,textarea').getBoundingClientRect();
    return { captionBottom: caption.bottom, controlTop: control.top };
  });
  assert.ok(mobileField.captionBottom <= mobileField.controlTop, `mobile class field should stack its label above the input: ${JSON.stringify(mobileField)}`);
  await capture('class-mobile-create-step.png', false);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.evaluate(() => window.scrollTo(0, 0));
  const desktopField = await form.locator('.training-class-info-panel .training-wizard-field').first().evaluate(field => {
    const caption = field.querySelector('span').getBoundingClientRect();
    const control = field.querySelector('input,select,textarea').getBoundingClientRect();
    return { captionRight: caption.right, controlLeft: control.left };
  });
  assert.ok(desktopField.captionRight < desktopField.controlLeft, `desktop class fields should place labels beside inputs like the demo: ${JSON.stringify(desktopField)}`);
  const desktopRadio = await form.locator('.training-class-info-panel .training-wizard-radio-group').evaluate(field => {
    const caption = field.querySelector('legend').getBoundingClientRect();
    const options = field.querySelector('.training-wizard-radio-options').getBoundingClientRect();
    return { captionRight: caption.right, optionsLeft: options.left };
  });
  assert.ok(desktopRadio.captionRight < desktopRadio.optionsLeft, `desktop fee-method label should sit beside its options: ${JSON.stringify(desktopRadio)}`);
  await capture('class-info-viewport.png', false);
  await capture('class-info.png');
  await form.locator('[name=daily_evaluation]').selectOption('');
  await form.locator('.training-wizard-actions button[type=submit]').click();
  await form.getByRole('alert').getByText('Hãy chọn bài đánh giá hàng ngày').waitFor();
  assert.equal((await page.evaluate(async () => (await CenterEdu.api('/api/classes')).data)).some(row => row.code === classCode), false, 'a class without daily evaluation must not be persisted');
  await capture('class-daily-evaluation-required.png');
  await form.locator('[name=daily_evaluation]').selectOption('Đánh giá chuẩn');
  assert.equal(await form.getByRole('alert').isHidden(), true, 'choosing a daily evaluation should clear validation feedback');
  let rejectDuplicateOnce = true;
  await page.route('**/api/classes', async route => {
    if (route.request().method() === 'POST' && new URL(route.request().url()).pathname === '/api/classes' && rejectDuplicateOnce) {
      rejectDuplicateOnce = false;
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: false, error: { code: 'DUPLICATE_CLASS', message: 'class code must be unique' } }) });
      return;
    }
    await route.continue();
  });
  await form.locator('.training-wizard-actions button[type=submit]').click();
  await form.getByRole('alert').getByText('Mã lớp này đã được sử dụng. Hãy sửa mã lớp rồi lưu lại.').waitFor();
  assert.doesNotMatch(await form.getByRole('alert').innerText(), /class code must be unique/i);
  await capture('class-duplicate-code-error.png');
  await page.unroute('**/api/classes');
  await form.locator('.training-wizard-actions button[type=submit]').click();
  await page.waitForFunction(() => document.querySelector('[aria-label="2. Lịch học"]')?.getAttribute('aria-selected') === 'true');
  assert.equal(await form.locator('.training-wizard-actions button[type=submit]').innerText(), 'Lưu & đi tiếp', 'schedule step action should match the demo label');
  const savedClassAfterStepOne = (await page.evaluate(async () => (await CenterEdu.api('/api/classes')).data)).find(row => row.code === classCode);
  assert.ok(savedClassAfterStepOne, 'step 1 must persist the class before moving to schedule setup');
  const savedClassDetail = await page.evaluate(async id => (await CenterEdu.api(`/api/classes/${id}`)).data, savedClassAfterStepOne.id);
  assert.equal(savedClassDetail.branch_name, setup.branch.name, 'class detail must return the persisted branch name');
  assert.equal(savedClassDetail.absence_max_sessions_class, 2, 'the optional absence limit should persist with the class');
  assert.equal((await page.evaluate(async id => (await CenterEdu.api(`/api/classes/${id}/sessions`)).data, savedClassAfterStepOne.id)).length, 0, 'no timetable should exist before step 2 is saved');
  const slots = form.locator('[data-weekly-slot]');
  assert.equal(await slots.count(), 2);
  assert.equal(await form.locator('[name=weekly_teacher_id]').count(), 2);
  assert.equal(await form.locator('[data-weekly-teacher-assignment]').count(), 2, 'each weekly lesson should start with one primary teacher assignment');
  assert.deepEqual(await form.locator('[name=weekly_teacher_id]').evaluateAll(nodes => nodes.map(node => node.value)), [String(setup.teacherA.id), String(setup.teacherA.id)], 'class-level teacher should seed both weekly lesson assignments');
  for (const slot of await slots.all()) {
    const duplicateRoomLabels = await slot.locator('[name=weekly_room] option').allTextContents();
    assert.ok(duplicateRoomLabels.some(label => label.includes(`${setup.roomA.code} — ${setup.roomA.name}`)));
    assert.ok(duplicateRoomLabels.some(label => label.includes(`${setup.roomB.code} — ${setup.roomB.name}`)));
  }
  await slots.nth(0).locator('[name=weekly_session_slot]').selectOption(`slot:1:${setup.sessionSlotA.id}`);
  await slots.nth(0).locator('[name=weekly_room]').selectOption(String(setup.roomA.id));
  await slots.nth(1).locator('[name=weekly_session_slot]').selectOption(`slot:1:${setup.sessionSlotA.id}`);
  await slots.nth(1).locator('[name=weekly_room]').selectOption(String(setup.roomB.id));
  await slots.nth(1).locator('[name=weekly_teacher_id]').selectOption(String(setup.teacherB.id));
  await slots.nth(0).getByRole('button', { name: '+ Thêm giáo viên' }).click();
  const slot0TeacherAssignments = slots.nth(0).locator('[data-weekly-teacher-assignment]');
  await slot0TeacherAssignments.nth(0).locator('[name=weekly_assignment_start_time]').fill('18:30');
  await slot0TeacherAssignments.nth(0).locator('[name=weekly_assignment_end_time]').fill('19:15');
  await slot0TeacherAssignments.nth(1).locator('[name=weekly_teacher_id]').selectOption(String(setup.teacherB.id));
  await slot0TeacherAssignments.nth(1).locator('[name=weekly_assignment_start_time]').fill('19:15');
  await slot0TeacherAssignments.nth(1).locator('[name=weekly_assignment_end_time]').fill('20:00');
  await slot0TeacherAssignments.nth(1).locator('[name=weekly_assignment_note]').fill('Luyện tập');
  await slots.nth(0).getByRole('button', { name: '+ Thêm trợ giảng' }).click();
  const slot0AssistantAssignment = slots.nth(0).locator('[data-weekly-teacher-assignment]').nth(2);
  await slot0AssistantAssignment.locator('[name=weekly_assignment_type]').selectOption('ASSISTANT');
  await slot0AssistantAssignment.locator('[name=weekly_teacher_id]').selectOption(String(setup.teacherC.id));
  await slot0AssistantAssignment.locator('[name=weekly_assignment_start_time]').fill('18:45');
  await slot0AssistantAssignment.locator('[name=weekly_assignment_end_time]').fill('19:45');
  await slot0AssistantAssignment.locator('[name=weekly_assignment_note]').fill('Hỗ trợ lớp');
  await form.locator('.training-wizard-actions button[type=submit]').click();
  await form.getByRole('alert').getByText(/hai thứ khác nhau/i).waitFor();
  await slots.nth(1).locator('[name=weekly_session_slot]').selectOption(`slot:3:${setup.sessionSlotB.id}`);
  assert.equal(await form.getByRole('alert').isHidden(), true, 'correcting the duplicate weekday should clear stale feedback');
  await slots.nth(1).locator('[name=weekly_teacher_id]').selectOption('');
  await form.locator('.training-wizard-actions button[type=submit]').click();
  await form.getByRole('alert').getByText(/chọn giáo viên/i).waitFor();
  await slots.nth(1).locator('[name=weekly_teacher_id]').selectOption(String(setup.teacherB.id));
  assert.equal(await form.getByRole('alert').isHidden(), true, 'selecting a teacher should clear the missing-teacher feedback');
  await slots.nth(1).locator('[name=weekly_end_time]').dispatchEvent('change');
  assert.equal(await form.locator('[name=close_at]').inputValue(), '2026-12-09');
  assert.equal(await form.getByRole('alert').isVisible(), false, 'correcting the second weekday should clear the stale validation message');
  if (process.env.CENTER_EDU_VISUAL_CAPTURE_DIR) {
    await capture('class-schedule.png');
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(250);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390, 'the two-day schedule with multiple teacher intervals should fit mobile');
    await capture('class-schedule-mobile.png');
    await page.setViewportSize({ width: 1440, height: 1000 });
  }
  let rejectScheduleOnce = true;
  const schedulePath = `**/api/classes/${savedClassAfterStepOne.id}/schedule`;
  await page.route(schedulePath, async route => {
    if (route.request().method() === 'POST' && rejectScheduleOnce) {
      rejectScheduleOnce = false;
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: false, error: { code: 'TEMPORARY_ERROR', message: 'Lịch kiểm thử chưa sẵn sàng.' } }) });
      return;
    }
    await route.continue();
  });
  await form.locator('.training-wizard-actions button[type=submit]').click();
  await form.getByRole('alert').getByText('Lịch kiểm thử chưa sẵn sàng.').waitFor();
  assert.equal((await page.evaluate(async id => (await CenterEdu.api(`/api/classes/${id}/sessions`)).data, savedClassAfterStepOne.id)).length, 0, 'a failed schedule save must leave the already-saved class available for retry');
  await capture('class-schedule-save-error.png');
  await page.unroute(schedulePath);
  await form.locator('.training-wizard-actions button[type=submit]').click();
  await page.waitForURL(new RegExp(`/training/class/student/list/${savedClassAfterStepOne.id}\\?wizard=class-create$`));
  await page.locator('.training-class-create-steps').waitFor();
  assert.equal(await page.locator('.screen-title h1').innerText(), 'Tạo lớp học');
  assert.equal(await page.locator('.screen-title h1').isVisible(), true);
  assert.equal(await page.locator('.training-class-create-steps .training-class-wizard-step[aria-selected="true"]').getAttribute('aria-label'), '3. Học viên', 'saving the two weekly sessions should open the student roster as step 3 of the class wizard');
  assert.equal(await page.locator('.training-class-create-steps .training-class-wizard-step[data-state="complete"]').count(), 2, 'the class and schedule steps should be marked complete');
  const savedWeeklySessions = await page.evaluate(async id => (await CenterEdu.api(`/api/classes/${id}/sessions`)).data, savedClassAfterStepOne.id);
  assert.ok(savedWeeklySessions.some(item => item.assistant_teacher_id === setup.teacherC.id && item.assistant_teacher === setup.teacherC.full_name), 'created weekly lessons must persist assistant identity and display name');
  assert.ok(savedWeeklySessions.some(item => item.assistant_teacher_id == null), 'assistant remains optional on a different weekly lesson');
  const multipleTeacherSession = savedWeeklySessions.find(item => item.teacher_assignments?.length === 3);
  assert.ok(multipleTeacherSession, 'the weekly lesson must retain two primary teachers and an assistant');
  assert.deepEqual(multipleTeacherSession.teacher_assignments.map(item => [item.assignment_type, item.start_time, item.end_time, item.note]), [
    ['PRIMARY', '18:30', '19:15', ''], ['PRIMARY', '19:15', '20:00', 'Luyện tập'], ['ASSISTANT', '18:45', '19:45', 'Hỗ trợ lớp'],
  ]);
  await capture('class-students-step-after-schedule-save.png');
  await page.getByRole('button', { name: 'Hoàn tất' }).waitFor();
  await page.locator('#enroll-student').waitFor();
  assert.equal(await page.locator('.class-student-roster').count(), 1, 'saving the weekly schedule should open the class roster directly, like the demo student step');
  await capture('class-students-step.png');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(150);
  const studentStepMobile = await page.evaluate(() => ({ width: document.documentElement.scrollWidth, stepper: (() => { const box = document.querySelector('.training-class-create-steps').getBoundingClientRect(); return { left: box.left, right: box.right }; })() }));
  assert.equal(studentStepMobile.width, 390, `student wizard step must fit mobile: ${JSON.stringify(studentStepMobile)}`);
  assert.ok(studentStepMobile.stepper.left >= 0 && studentStepMobile.stepper.right <= 390, `student wizard stepper is clipped: ${JSON.stringify(studentStepMobile)}`);
  await capture('class-students-step-mobile.png');
  await page.setViewportSize({ width: 1440, height: 1000 });
  const classes = await page.evaluate(async () => (await CenterEdu.api('/api/classes')).data);
  const classroom = classes.find(row => row.code === classCode);
  assert.ok(classroom, 'saved class is missing');
  assert.ok(classroom.teacher_names.includes(setup.teacherA.full_name) && classroom.teacher_names.includes(setup.teacherB.full_name), 'class list should display every primary teacher assigned to recurring sessions');
  assert.equal(classroom.name, 'Lớp phản hồi');
  assert.equal(Number(classroom.hours), 8, 'the manually entered hours should persist with the saved class');
  assert.equal(classroom.primary_manager, 'CM kiểm thử chính');
  assert.equal(classroom.secondary_manager, 'CM kiểm thử phụ');
  assert.equal(classroom.daily_evaluation, 'Đánh giá chuẩn');
  assert.equal(classroom.end_date, '2026-12-09');
  const createdSessions = await page.evaluate(async id => (await CenterEdu.api(`/api/classes/${id}/sessions`)).data, classroom.id);
  assert.deepEqual(createdSessions.map(item => item.classroom_id), [setup.roomB.id, setup.roomA.id, setup.roomB.id]);
  assert.deepEqual(createdSessions.map(item => item.room), ['Phòng kiểm thử trùng tên', 'Phòng kiểm thử trùng tên', 'Phòng kiểm thử trùng tên']);
  assert.deepEqual(createdSessions.map(item => item.teacher_id), [setup.teacherB.id, setup.teacherA.id, setup.teacherB.id], 'each weekly slot must save its selected teacher across recurring dates');
  assert.deepEqual(createdSessions.map(item => item.session_slot_id), [setup.sessionSlotB.id, setup.sessionSlotA.id, setup.sessionSlotB.id], 'each recurring session must persist the configured Ca học');
  let roster = await page.evaluate(async id => (await CenterEdu.api(`/api/classes/${id}/students`)).data, classroom.id);
  assert.equal(roster.rows.length, 0, 'new class should open its empty roster before enrollment');
  await page.getByRole('button', { name: 'Quay lại' }).click();
  await page.waitForURL(new RegExp(`/training/class/detail/${classroom.id}$`));
  await page.locator('#class-detail-edit').waitFor();
  const detailText = await page.locator('.class-detail-screen .detail-grid').innerText();
  assert.match(detailText, new RegExp(`Trung tâm \/ chi nhánh\\s+${setup.branch.name}`), 'class details should display the saved branch name');
  await capture('class-detail-branch.png');
  await page.goto(`${base}/training/class/student/list/${classroom.id}?wizard=class-create`);
  await page.locator('#enroll-student').waitFor();
  assert.deepEqual(await page.locator('.class-student-roster thead th').allTextContents(), ['No.', 'Học viên', 'Phụ huynh', 'Bắt đầu', 'Số buổi', 'Hành động']);
  assert.equal(await page.locator('.enrollment-tabs').count(), 0, 'the class-create wizard should match the demo roster without the normal status tabs');
  await page.locator('#enroll-student').click();
  const enrollment = page.locator('.modal-backdrop').filter({ hasText: 'Ghi danh học viên' });
  await enrollment.locator('[name=student_id]').selectOption(String(setup.student.id));
  await enrollment.locator('[name=start_date]').fill('2026-12-01');
  await enrollment.locator('[name=sessions_count]').fill('3');
  await enrollment.locator('[name=schedule]').fill('1,3');
  let releaseEnrollment;
  let signalEnrollmentStart;
  const enrollmentStarted = new Promise(resolve => { signalEnrollmentStart = resolve; });
  let enrollmentPosts = 0;
  await page.route(`**/api/classes/${classroom.id}/enrollments`, async route => {
    if (route.request().method() === 'POST') {
      enrollmentPosts += 1;
      if (enrollmentPosts === 1) {
        await route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ ok: false, error: { message: 'Tạm thời chưa ghi danh được học viên, hãy thử lại.' } }) });
        return;
      }
      signalEnrollmentStart();
      await new Promise(resolve => { releaseEnrollment = resolve; });
    }
    await route.continue();
  });
  const enrollmentSubmit = enrollment.getByRole('button', { name: 'Lưu', exact: true });
  await enrollmentSubmit.click();
  await enrollment.locator('.modal-error').getByText('Tạm thời chưa ghi danh được học viên, hãy thử lại.', { exact: true }).waitFor();
  assert.equal(await enrollmentSubmit.isDisabled(), false);
  await capture('enrollment-save-error-retry-ready.png');
  await enrollmentSubmit.click();
  await enrollmentStarted;
  await page.waitForFunction(() => document.querySelector('.modal-backdrop .training-wizard-actions button[type="submit"]')?.disabled);
  const pendingEnrollment = page.locator('.modal-backdrop .training-wizard-actions button[type="submit"]');
  assert.equal(await pendingEnrollment.isDisabled(), true);
  assert.equal(await pendingEnrollment.innerText(), 'Đang ghi danh…');
  assert.equal(await enrollment.locator('.modal-error').innerText(), '', 'a retry should clear the previous enrollment error while saving');
  const enrollmentSpinner = pendingEnrollment.locator('.button-spinner');
  assert.equal(await enrollmentSpinner.count(), 1);
  assert.equal(await enrollmentSpinner.evaluate(node => getComputedStyle(node).animationDuration), '0.65s');
  assert.equal(await enrollmentSpinner.evaluate(node => getComputedStyle(node).animationName), 'center-edu-spin');
  await capturePending('enrollment-pending.png');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  assert.equal(await enrollmentSpinner.evaluate(node => getComputedStyle(node).animationName), 'none');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  releaseEnrollment();
  await page.locator('.class-student-roster [data-student-row]').filter({ hasText: 'Học viên kiểm thử' }).waitFor();
  assert.equal(await page.locator('.class-student-roster [data-student-row] td').nth(2).innerText(), 'Phụ huynh kiểm thử');
  await page.unroute(`**/api/classes/${classroom.id}/enrollments`);
  roster = await page.evaluate(async id => (await CenterEdu.api(`/api/classes/${id}/students`)).data, classroom.id);
  assert.ok(roster.rows.some(item => item.student_id === setup.student.id));
  const enrolled = roster.rows.find(item => item.student_id === setup.student.id);
  assert.equal(enrolled.start_date, '2026-12-01');
  assert.equal(enrolled.sessions_count, 3);
  assert.equal(enrolled.schedule, '1,3');
  await page.reload();
  assert.equal(await page.locator('.training-class-create-steps .training-class-wizard-step[aria-selected="true"]').getAttribute('aria-label'), '3. Học viên', 'the active student step should survive a page reload');
  await page.locator('.class-student-roster [data-student-row]').filter({ hasText: 'Học viên kiểm thử' }).waitFor();
  const studentSearch = page.locator('#class-student-search');
  await studentSearch.fill('Học viên kiểm thử');
  await page.locator('.class-student-roster [data-student-row]').filter({ hasText: 'Học viên kiểm thử' }).waitFor();
  await studentSearch.fill('khong-co-hoc-vien-nay');
  await page.getByText('Không tìm thấy học viên.', { exact: true }).waitFor();
  await studentSearch.fill('');
  await capture('class-roster-after-enroll.png');
  await page.setViewportSize({ width: 390, height: 844 });
  const mobileWizardRoster = await page.evaluate(() => {
    const table = document.querySelector('.class-student-roster');
    return { documentWidth: document.documentElement.scrollWidth, viewportWidth: innerWidth, clientWidth: table.clientWidth, contentWidth: table.scrollWidth, overflowX: getComputedStyle(table).overflowX };
  });
  assert.equal(mobileWizardRoster.documentWidth, 390, `wizard page must not overflow on mobile: ${JSON.stringify(mobileWizardRoster)}`);
  assert.ok(mobileWizardRoster.contentWidth > mobileWizardRoster.clientWidth, `the roster must remain horizontally scrollable on mobile: ${JSON.stringify(mobileWizardRoster)}`);
  assert.match(mobileWizardRoster.overflowX, /auto|scroll/);
  assert.equal(await page.locator('.class-student-roster-scroll-hint').isVisible(), true, 'mobile roster should explain horizontal scrolling');
  await capture('class-roster-mobile-after-enroll.png');
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.getByRole('button', { name: 'Hoàn tất' }).click();
  await page.waitForURL(new RegExp(`/training/class/student/list/${classroom.id}$`));
  assert.equal(await page.locator('.training-class-create-steps').count(), 0, 'finishing the wizard should leave the student roster as its normal screen');
  await page.goto(`${base}/training/class?study_status=all`);
  const row = page.locator('#screen tr').filter({ hasText: /Lớp phản hồi/i }).first();
  await row.waitFor();
  const weeklySchedule = await row.locator('td').nth(5).innerText();
  assert.match(weeklySchedule, /18:30 - 20:00 Thứ 2/);
  assert.match(weeklySchedule, /17:00 - 18:30 Thứ 4/);
  await capture('class-list-after-save.png');
  await row.getByRole('button', { name: 'Học viên' }).click();
  await page.waitForURL(new RegExp(`/training/class/student/list/${classroom.id}$`));
  await page.getByText('Học viên kiểm thử').first().waitFor();
  await page.locator('#breadcrumb').getByText(`Học viên lớp ${classCode}`).waitFor();
  await page.getByText('Thứ 2, Thứ 4').first().waitFor();
  await page.locator('.request-feedback').waitFor({ state: 'hidden' });
  await capture('class-roster-after-save.png');
  await page.locator('[data-enroll-status="DROPPED"]').click();
  await page.getByText('Chưa có học viên.', { exact: true }).waitFor();
  assert.equal(await page.locator('.class-student-roster [data-student-row]').count(), 0, 'the old status filter should show no enrolled students');
  await page.locator('#enroll-student').click();
  const normalEnrollment = page.locator('.modal-backdrop').filter({ hasText: 'Ghi danh học viên' });
  await normalEnrollment.locator('[name=student_id]').selectOption(String(setup.studentAfterFilter.id));
  await normalEnrollment.locator('[name=start_date]').fill('2026-12-02');
  await normalEnrollment.locator('[name=sessions_count]').fill('2');
  await normalEnrollment.locator('[name=schedule]').fill('1,3');
  let failRosterRefresh = true;
  await page.route(`**/api/classes/${classroom.id}/students*`, async route => {
    if (route.request().method() === 'GET' && failRosterRefresh) {
      failRosterRefresh = false;
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: false, error: { message: 'Tạm lỗi tải danh sách QA' } }) });
      return;
    }
    await route.continue();
  });
  await normalEnrollment.getByRole('button', { name: 'Lưu', exact: true }).click();
  await page.locator('#class-student-refresh-error').waitFor();
  assert.match(await page.locator('#class-student-refresh-error').innerText(), /Đã ghi danh thành công, nhưng danh sách chưa tải được/);
  await capture('class-roster-refresh-error.png');
  await page.locator('#class-student-retry').click();
  await page.locator('.class-student-roster [data-student-row]').filter({ hasText: 'Học viên sau lọc' }).waitFor();
  assert.equal(await page.locator('.class-student-roster [data-student-row]').count(), 2, 'successful enrollment should switch to the full roster even after saving from another status tab');
  assert.equal(await page.locator('[data-enroll-status=""]').getAttribute('class').then(value => value.includes('active')), true);
  assert.equal(await page.locator('[data-enroll-status="ENROLLED"]').innerText(), 'Đang học (2)');
  await page.unroute(`**/api/classes/${classroom.id}/students*`);
  await page.reload();
  await page.waitForFunction(() => document.querySelectorAll('.class-student-roster [data-student-row]').length === 2);
  assert.equal(await page.locator('.class-student-roster [data-student-row]').count(), 2, 'both enrollments should remain after reload');
  await capture('class-roster-after-filtered-enrollment-reload.png');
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
  await capture('class-detail-after-reschedule.png');
  const sessions = await page.evaluate(async id => (await CenterEdu.api(`/api/classes/${id}/sessions`)).data, classroom.id);
  assert.equal(sessions.length, 4);
  assert.equal(sessions.filter(row => row.session_number === 1).length, 2);
  assert.equal(sessions.filter(row => row.session_number === 1 && row.status === 'CANCELLED').length, 1);
  const afterMove = page.locator(`[data-class-detail-for="${classroom.id}"]`);
  await afterMove.waitFor();
  await afterMove.locator('.training-class-session-row').first().waitFor();
  await capture('class-detail-reopened-after-reschedule.png');
  const second = afterMove.locator('.training-class-session-row').filter({ hasText: 'Buổi 2' }).first();
  await second.getByRole('button', { name: 'Hủy buổi' }).click();
  await afterMove.getByRole('button', { name: 'Xác nhận hủy' }).click();
  const cancelledSession = afterMove.locator('.training-class-session-row').filter({ hasText: 'Buổi 2' }).first();
  await cancelledSession.getByRole('button', { name: 'Thay thế buổi' }).waitFor();
  await capture('class-detail-after-cancel.png');
  await afterMove.locator('.training-class-session-row').filter({ hasText: 'Buổi 2' }).getByRole('button', { name: 'Thay thế buổi' }).click();
  const replacement = afterMove.locator('.training-session-action-form');
  await replacement.locator('[name=session_date]').fill('2026-12-10');
  await replacement.getByRole('button', { name: 'Lưu buổi' }).click();
  await afterMove.locator('.training-class-session-row').filter({ hasText: 'Buổi 2' }).first().waitFor();
  const finalSessions = await page.evaluate(async id => (await CenterEdu.api(`/api/classes/${id}/sessions`)).data, classroom.id);
  assert.equal(finalSessions.filter(item => item.session_number === 2).length, 2);
  assert.equal(finalSessions.filter(item => item.session_number === 2 && item.status === 'SCHEDULED').length, 1);
  await capture('class-detail-after-replacement.png');
  const finalClass = await page.evaluate(async id => (await CenterEdu.api(`/api/classes/${id}`)).data, classroom.id);
  assert.equal(finalClass.end_date, '2026-12-10');
  const futureClass = await page.evaluate(async ({ courseId, roomA, roomB, teacherA, teacherB, teacherC }) => (await CenterEdu.api('/api/classes/workflow', { method: 'POST', body: {
    course_id: courseId, code: 'FEEDBACK-FUTURE', name: 'Feedback Future', start_date: '2099-01-01',
    absence_max_sessions_class: 6,
    teacher_id: teacherA,
    weekly_slots: [
      { weekday: 1, start_time: '18:00', end_time: '19:30', classroom_id: roomA, teacher_assignments: [
        { teacher_id: teacherA, assignment_type: 'PRIMARY', start_time: '18:00', end_time: '18:45', note: 'Nền tảng' },
        { teacher_id: teacherB, assignment_type: 'PRIMARY', start_time: '18:45', end_time: '19:30', note: 'Luyện tập' },
        { teacher_id: teacherC, assignment_type: 'ASSISTANT', start_time: '18:15', end_time: '19:15', note: 'Hỗ trợ lớp' },
      ] },
      { weekday: 3, start_time: '17:00', end_time: '18:30', classroom_id: roomB, teacher_id: teacherB },
    ], sessions: [], student_ids: [],
  } })).data.class, { courseId: setup.course.id, roomA: setup.roomA.id, roomB: setup.roomB.id, teacherA: setup.teacherA.id, teacherB: setup.teacherB.id, teacherC: setup.teacherC.id });
  await page.goto(`${base}/training/class?study_status=all&edit=${futureClass.id}`);
  const futureEdit = page.locator('.training-class-edit-form');
  await futureEdit.waitFor();
  assert.equal(await futureEdit.locator('[name=absence_max_sessions_class]').inputValue(), '6', 'class edit should reload the configured absence limit');
  const futureSlots = futureEdit.locator('[data-weekly-slot]');
  assert.equal(await futureSlots.nth(0).locator('[data-weekly-teacher-assignment]').count(), 3, 'class edit should reload both primary teachers and the assistant');
  assert.deepEqual(await futureSlots.nth(0).locator('[name=weekly_assignment_note]').evaluateAll(nodes => nodes.map(node => node.value)), ['Nền tảng', 'Luyện tập', 'Hỗ trợ lớp']);
  assert.equal(await futureSlots.nth(0).locator('[data-weekly-teacher-assignment]').nth(2).locator('[name=weekly_assignment_type]').inputValue(), 'ASSISTANT');
  assert.equal(await futureSlots.nth(0).locator('[data-weekly-teacher-assignment]').nth(2).locator('[name=weekly_teacher_id]').inputValue(), String(setup.teacherC.id));
  assert.equal(await futureSlots.nth(1).locator('[data-weekly-teacher-assignment]').count(), 1, 'class edit should leave the other lesson assistant optional');
  if (process.env.CENTER_EDU_VISUAL_CAPTURE_DIR) {
    await capture('class-edit.png');
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(250);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390, 'class edit with teacher assignments should fit mobile');
    await capture('class-edit-mobile.png');
    await page.setViewportSize({ width: 1440, height: 1000 });
  }
  await futureEdit.locator('[data-weekly-slot]').nth(0).locator('[name=weekly_session_slot]').selectOption(`slot:2:${setup.sessionSlotC.id}`);
  await futureEdit.locator('[data-weekly-slot]').nth(1).locator('[name=weekly_session_slot]').selectOption(`slot:4:${setup.sessionSlotD.id}`);
  await futureEdit.locator('[name=absence_max_sessions_class]').fill('7');
  await futureEdit.locator('[data-weekly-slot]').nth(0).locator('[name=weekly_room]').selectOption(String(setup.roomB.id));
  await futureEdit.locator('[data-weekly-slot]').nth(1).locator('[name=weekly_room]').selectOption(String(setup.roomA.id));
  await futureSlots.nth(1).getByRole('button', { name: '+ Thêm trợ giảng' }).click();
  await futureSlots.nth(1).locator('[data-weekly-teacher-assignment]').nth(1).locator('[name=weekly_teacher_id]').selectOption(String(setup.teacherC.id));
  await futureEdit.locator('[name=effective_from]').fill('2099-01-01');
  await futureEdit.getByRole('button', { name: 'Lưu' }).click();
  await futureEdit.waitFor({ state: 'detached' });
  const futureDetail = await page.evaluate(async id => (await CenterEdu.api(`/api/classes/${id}`)).data, futureClass.id);
  assert.equal(futureDetail.absence_max_sessions_class, 7, 'class edit should persist the changed absence limit after reload');
  const futureSessions = await page.evaluate(async id => (await CenterEdu.api(`/api/classes/${id}/sessions`)).data, futureClass.id);
  const editedMultiTeacherSession = futureSessions.find(item => item.status === 'SCHEDULED' && item.teacher_assignments?.length === 3);
  assert.ok(editedMultiTeacherSession, 'class schedule edit should preserve all three teacher assignments');
  assert.deepEqual(editedMultiTeacherSession.teacher_assignments.map(item => [item.assignment_type, item.start_time, item.end_time, item.note]), [
    ['PRIMARY', '18:00', '18:45', 'Nền tảng'], ['PRIMARY', '18:45', '19:30', 'Luyện tập'], ['ASSISTANT', '18:15', '19:15', 'Hỗ trợ lớp'],
  ]);
  assert.deepEqual(futureSessions.filter(item => item.status === 'SCHEDULED').map(item => new Date(`${item.session_date}T00:00:00Z`).getUTCDay()), [4, 2, 4]);
  assert.equal(futureSessions.find(item => item.start_time === '16:00')?.classroom_id, setup.roomA.id);
  assert.equal(futureSessions.find(item => item.start_time === '16:00')?.room, setup.roomA.name);
  assert.deepEqual(futureSessions.filter(item => item.status === 'SCHEDULED').map(item => item.teacher_id), [setup.teacherB.id, setup.teacherA.id, setup.teacherB.id], 'editing recurring slots must preserve each assigned teacher');
  assert.deepEqual(futureSessions.filter(item => item.status === 'SCHEDULED').map(item => item.assistant_teacher_id), [setup.teacherC.id, setup.teacherC.id, setup.teacherC.id], 'editing recurring slots must persist optional assistant assignments');
  assert.deepEqual(futureSessions.filter(item => item.status === 'SCHEDULED').map(item => item.session_slot_id), [setup.sessionSlotD.id, setup.sessionSlotC.id, setup.sessionSlotD.id], 'editing recurring slots must persist the newly selected Ca học');
  await page.evaluate(() => navigate('/training/timetable'));
  const matrix = page.locator('.timetable-matrix-card table');
  await matrix.waitFor();
  assert.equal(await matrix.locator('thead th').count(), 11, 'seven configured rooms, two manual room labels and two fixed columns should appear in the test timetable');
  assert.equal(await matrix.locator('thead th[data-classroom-id]').count(), 7, 'same-name room records must remain separate room identities');
  assert.equal(await matrix.locator('thead th[data-room-key^="legacy:"]').count(), 2, 'manually entered room labels should remain distinct legacy timetable lanes');
  const futureWeeks = await page.evaluate(async classId => {
    const sessions = (await CenterEdu.api(`/api/classes/${classId}/sessions`)).data.filter(item => item.status === 'SCHEDULED');
    const format = value => `${value.slice(8, 10)}/${value.slice(5, 7)}`;
    const starts = new Set(sessions.map(item => {
      const date = new Date(`${item.session_date}T00:00:00`);
      date.setDate(date.getDate() - ((date.getDay() + 6) % 7));
      return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    }));
    const values = [...document.querySelectorAll('select[name=week] option')].map(option => option.value);
    return [...starts].sort().map(start => {
      const endDate = new Date(`${start}T00:00:00`);
      endDate.setDate(endDate.getDate() + 6);
      const end = `${endDate.getFullYear()}-${String(endDate.getMonth() + 1).padStart(2, '0')}-${String(endDate.getDate()).padStart(2, '0')}`;
      const suffix = `♦ ${start.slice(0, 4)} (${format(start)} - ${format(end)})`;
      return { start, value: values.find(value => value.endsWith(suffix)) };
    }).filter(Boolean);
  }, futureClass.id);
  assert.ok(futureWeeks.length >= 2, 'timetable should offer both saved future lesson weeks');
  const duplicateHeaders = matrix.locator('thead th[data-classroom-id]').filter({ hasText: setup.roomA.name });
  assert.equal(await duplicateHeaders.count(), 2);
  assert.ok((await duplicateHeaders.allTextContents()).some(label => label.includes(`${setup.roomA.code} — ${setup.roomA.name}`)));
  assert.ok((await duplicateHeaders.allTextContents()).some(label => label.includes(`${setup.roomB.code} — ${setup.roomB.name}`)));
  for (const { start, value } of futureWeeks) {
    assert.ok(value, `timetable should expose the saved week starting ${start}`);
    const expectedRooms = futureSessions.filter(item => {
      if (item.status !== 'SCHEDULED') return false;
      const date = new Date(`${item.session_date}T00:00:00Z`);
      const offset = (date.getUTCDay() + 6) % 7;
      date.setUTCDate(date.getUTCDate() - offset);
      return date.toISOString().slice(0, 10) === start;
    }).map(item => `classroom:${item.classroom_id}`).sort();
    await page.locator('select[name=week]').selectOption(value);
    await page.waitForFunction(({ classCode, count }) => [...document.querySelectorAll('.timetable-matrix-session strong')]
      .filter(node => node.textContent === classCode).length === count, { classCode: 'FEEDBACK-FUTURE', count: expectedRooms.length });
    const placements = await page.evaluate(classCode => [...document.querySelectorAll('.timetable-matrix-session')]
      .filter(node => node.querySelector('strong')?.textContent === classCode)
      .map(card => card.closest('td')?.dataset.roomKey || '').sort(), 'FEEDBACK-FUTURE');
    assert.deepEqual(placements, expectedRooms, `matrix must place sessions for ${start} into room ID columns despite duplicate labels`);
    if (start === futureWeeks[0].start) await capture('timetable-duplicate-room-identities.png');
  }
  assert.equal(studentUpdatePosts, 2, 'the first student save fails once and the retry succeeds once');
  assert.equal(importPosts, 2, 'the first import fails once and the retry succeeds once');
  assert.equal(enrollmentPosts, 2, 'the first enrollment fails once and the retry succeeds once');
  const expectedRetryError = 'Failed to load resource: the server responded with a status of 503 (Service Unavailable)';
  assert.equal(errors.filter(error => error === expectedRetryError).length, 3, 'only the three deliberate retry simulations should reach the browser console');
  assert.deepEqual(errors.filter(error => error !== expectedRetryError), []);
  console.log('PASS student CRUD pending/retry, class create/enrollment, schedule and roster workflows; only deliberate retry 503 observed');
} finally {
  if (browser) await browser.close();
  server.kill('SIGTERM');
  rmSync(dir, { recursive: true, force: true });
}
