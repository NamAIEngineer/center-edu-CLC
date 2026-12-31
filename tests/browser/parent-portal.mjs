import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import net from 'node:net';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.CENTER_EDU_TEST_BROWSER_MODULE || '/Users/nam/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const root = process.cwd();
const dir = mkdtempSync(join(tmpdir(), 'center-edu-parent-portal-'));
const dbPath = join(dir, 'parent.sqlite3');
const password = 'parent-portal-disposable-admin';
const parentPassword = 'parent-portal-browser-test';
const centerISODate = date => {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(date).map(part => [part.type, part.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
};
const shiftISODate = (value, days) => {
  const date = new Date(`${value}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};
const centerToday = centerISODate(new Date());
const firstSessionDate = shiftISODate(centerToday, 2);
const secondSessionDate = shiftISODate(centerToday, 3);
const probe = net.createServer();
await new Promise(resolve => probe.listen(0, '127.0.0.1', resolve));
const port = probe.address().port;
await new Promise(resolve => probe.close(resolve));
const base = `http://127.0.0.1:${port}`;
const server = spawn('python3', ['app.py', '--host', '127.0.0.1', '--port', String(port), '--db', dbPath], {
  cwd: root,
  env: { ...process.env, CENTER_EDU_DEMO_PASSWORD: password },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let serverOutput = '';
server.stdout.on('data', chunk => { serverOutput += String(chunk); });
server.stderr.on('data', chunk => { serverOutput += String(chunk); });
const evidence = process.env.CENTER_EDU_VISUAL_CAPTURE_DIR || join(root, 'docs/qa/parent-portal-20261222/screenshots');
let browser;

async function waitForServer() {
  for (let attempt = 0; attempt < 100; attempt++) {
    if (server.exitCode !== null) throw new Error(`Temporary server exited: ${serverOutput}`);
    try { if ((await fetch(`${base}/api/health`)).ok) return; } catch { /* startup */ }
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error(`Temporary server did not start: ${serverOutput}`);
}

async function login(page, username, secret) {
  await page.locator('[name=login]').fill(username);
  await page.locator('[name=password]').fill(secret);
  await page.locator('#login-form button[type=submit]').click();
  await page.locator('#main-view:not([hidden])').waitFor();
}

async function screenshot(page, name) {
  await page.locator('#request-feedback').waitFor({ state: 'hidden' });
  mkdirSync(evidence, { recursive: true });
  await page.screenshot({ path: join(evidence, name), fullPage: true, animations: 'disabled' });
}

try {
  await waitForServer();
  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  await login(page, 'admin', password);
  const midnightBoundary = await page.evaluate(() => CenterEdu.helpers.centerTodayISO(new Date('2026-12-31T17:30:00Z')));
  assert.equal(midnightBoundary, '2027-01-01', 'the center business date must remain Jan 1 at 00:30 Vietnam time');

  const brandName = 'Hệ thống anh ngữ Quốc tế EasyUp English';
  const brandLogo = process.env.CENTER_EDU_TEST_BRAND_LOGO_PATH
    ? `data:image/png;base64,${readFileSync(process.env.CENTER_EDU_TEST_BRAND_LOGO_PATH).toString('base64')}`
    : '';
  const savedBrand = await page.evaluate(async logo => (await CenterEdu.api('/api/brand', { method: 'POST', body: {
    name: 'Hệ thống anh ngữ Quốc tế EasyUp English',
    address: '175 Ngọc chi, Vĩnh Thanh, Hà Nội',
    hotline: '0867678896',
    website: 'www.easyupenglish.edu.vn',
    ...(logo ? { logo_data: logo } : {}),
  } })).data, brandLogo);
  assert.equal(savedBrand.name, brandName, 'the isolated tenant should save the EasyUp center name');
  assert.equal(savedBrand.website, 'https://www.easyupenglish.edu.vn');

  const created = await page.evaluate(async () => {
    const branches = (await CenterEdu.api('/api/branch-manager/branches')).data || [];
    const branch = branches[0];
    if (!branch) throw new Error('The isolated customer fixture must provide a branch');
    const suffix = crypto.randomUUID().replaceAll('-', '').slice(0, 10);
    const students = [];
    for (const [index, fullName] of ['Học viên cổng phụ huynh Một', 'Học viên cổng phụ huynh Hai', 'Học viên chưa liên kết'].entries()) {
      let response;
      try {
        response = await CenterEdu.api('/api/students', { method: 'POST', body: {
          student_code: `PARENT-PORTAL-CHILD-${suffix}-${index + 1}`, full_name: fullName,
          email: `parent-portal-child-${suffix}-${index + 1}@example.test`, branch_id: branch.id,
        } });
      } catch (error) {
        throw new Error(`Could not create isolated parent child fixture ${index + 1}: ${error.message}`);
      }
      const student = response.data;
      students.push(student);
    }
    return { students: students.map(student => ({ id: student.id, full_name: student.full_name, student_code: student.student_code })),
      studentId: students[0].id, studentName: students[0].full_name, studentCode: students[0].student_code,
      secondStudentId: students[1].id, secondStudentName: students[1].full_name, unlinkedStudentId: students[2].id,
      branchId: branch.id,
      code: `PARENT-PORTAL-${suffix}`, username: `PARENT-PORTAL-${suffix}` };
  });

  const learningFixture = await page.evaluate(async ({ branchId, studentId, sessionDate }) => {
    const course = (await CenterEdu.api('/api/courses', { method: 'POST', body: {
      code: `PARENT-COURSE-${Date.now()}`, name: 'Khóa học cổng phụ huynh', sessions_count: 2,
      daily_evaluation: 'Đánh giá cổng phụ huynh',
    } })).data;
    const classroom = (await CenterEdu.api('/api/classes', { method: 'POST', body: {
      course_id: course.id, code: `PARENT-CLASS-${Date.now()}`, name: 'Lớp phụ huynh kiểm thử',
      status: 'OPEN', branch_id: branchId,
    } })).data;
    await CenterEdu.api(`/api/classes/${classroom.id}/enrollments`, { method: 'POST', body: { student_id: studentId } });
    const session = (await CenterEdu.api('/api/timetable', { method: 'POST', body: {
      class_id: classroom.id, session_date: sessionDate, start_time: '18:00', end_time: '19:30', room: 'QA Parent Room',
    } })).data;
    return { classId: classroom.id, sessionId: session.id, sessionDate };
  }, { branchId: created.branchId, studentId: created.studentId, sessionDate: firstSessionDate });

  const dateBoundaryFixture = await page.evaluate(async ({ classId, today, yesterday }) => {
    const previous = (await CenterEdu.api('/api/timetable', { method: 'POST', body: {
      class_id: classId, session_date: yesterday, start_time: '16:00', end_time: '17:00', room: 'QA Boundary Yesterday Room',
    } })).data;
    const current = (await CenterEdu.api('/api/timetable', { method: 'POST', body: {
      class_id: classId, session_date: today, start_time: '18:00', end_time: '19:00', room: 'QA Boundary Today Room',
    } })).data;
    return { previousId: previous.id, currentId: current.id };
  }, { classId: learningFixture.classId, today: centerToday, yesterday: shiftISODate(centerToday, -1) });

  const secondLearningFixture = await page.evaluate(async ({ branchId, studentId, sessionDate }) => {
    const course = (await CenterEdu.api('/api/courses', { method: 'POST', body: {
      code: `PARENT-COURSE-TWO-${Date.now()}`, name: 'Khóa học phụ huynh thứ hai', sessions_count: 2,
      daily_evaluation: 'Đánh giá phụ huynh thứ hai',
    } })).data;
    const classroom = (await CenterEdu.api('/api/classes', { method: 'POST', body: {
      course_id: course.id, code: `PARENT-CLASS-TWO-${Date.now()}`, name: 'Lớp phụ huynh thứ hai kiểm thử',
      status: 'OPEN', branch_id: branchId,
    } })).data;
    await CenterEdu.api(`/api/classes/${classroom.id}/enrollments`, { method: 'POST', body: { student_id: studentId } });
    const session = (await CenterEdu.api('/api/timetable', { method: 'POST', body: {
      class_id: classroom.id, session_date: sessionDate, start_time: '17:00', end_time: '18:00', room: 'QA Parent Room Two',
    } })).data;
    return { classId: classroom.id, sessionId: session.id, sessionDate };
  }, { branchId: created.branchId, studentId: created.secondStudentId, sessionDate: secondSessionDate });

  execFileSync('python3', ['-c', `
import sqlite3, sys
from datetime import date, timedelta
db = sqlite3.connect(sys.argv[1])
student_id, class_id, session_id = map(int, sys.argv[2:5])
admin_id = int(db.execute("SELECT id FROM users WHERE username='admin'").fetchone()[0])
yesterday = (date.today() - timedelta(days=1)).isoformat()
today = date.today().isoformat()
db.execute("INSERT INTO attendance(class_id,student_id,session_date,status,marked_by) VALUES(?,?,?,?,?)", (class_id, student_id, yesterday, 'PRESENT', admin_id))
db.execute("INSERT INTO evaluations(class_id,student_id,session_date,status,score,note,marked_by) VALUES(?,?,?,'PUBLISHED',?,?,?)", (class_id, student_id, yesterday, 8.5, 'QA parent evaluation', admin_id))
cursor = db.execute("INSERT INTO tests(class_id,name,test_date,max_score,status) VALUES(?,?,?,?,?)", (class_id, 'QA parent test', today, 10, 'CLOSED'))
db.execute("INSERT INTO test_results(test_id,student_id,score,note,marked_by) VALUES(?,?,?,?,?)", (cursor.lastrowid, student_id, 9, 'QA parent result', admin_id))
db.execute("INSERT INTO homework(class_id,title,description,due_date,status,created_by) VALUES(?,?,?,?,?,?)", (class_id, 'QA parent homework', 'Read unit 1', sys.argv[5], 'OPEN', admin_id))
db.execute("INSERT INTO homework_submissions(session_id,student_id,answer,submitted_at,score,attachment_name) VALUES(?,?,?,?,?,?)", (session_id, student_id, 'Private QA answer', today, 8, 'answer.pdf'))
db.execute("INSERT INTO class_post_events(class_id,author_id,content,status,posted_at) VALUES(?,?,?,'PUBLISHED',?)", (class_id, admin_id, 'QA class notice for linked parent', today))
db.execute("INSERT INTO class_post_events(class_id,author_id,content,status,posted_at) VALUES(?,?,?,'DRAFT',?)", (class_id, admin_id, 'QA draft must stay hidden', today))
db.commit()
db.close()
`, dbPath, String(created.studentId), String(learningFixture.classId), String(learningFixture.sessionId), learningFixture.sessionDate], { stdio: 'ignore' });

  await page.evaluate(() => navigate('/center/parent/index'));
  await page.locator('.w6-people-screen').waitFor();
  await page.locator('[data-w6-action="create"]').click();
  const parentForm = page.locator('.w6-form-card form');
  await parentForm.waitFor();
  await parentForm.locator('[name=fullname]').fill('Phụ huynh kiểm thử');
  await parentForm.locator('[name=username]').fill(created.username);
  await parentForm.locator('[name=password]').fill(parentPassword);
  await parentForm.locator('[name=code]').fill(created.code);
  await parentForm.locator('[name=source_type]').fill('Học viên');
  await parentForm.locator('[name=source_id]').fill('QA-REFERRAL-001');
  await parentForm.locator('[name=branch_id]').selectOption(String(created.branchId));
  const studentPicker = parentForm.locator('.w6-compact-multi');
  await studentPicker.locator('summary').click();
  for (const student of created.students.slice(0, 2)) {
    await studentPicker.locator('.w6-compact-options label')
      .filter({ hasText: `${student.full_name} (${student.student_code})` }).locator('input').check();
  }
  assert.deepEqual(
    await page.locator('.w6-filter-strip input,.w6-filter-strip select').evaluateAll(items => items.map(item => item.name)),
    ['q', 'status', 'source_type', 'source', 'student_count', 'student_table_length'],
    'dedicated parent filter names must survive generated-screen normalization',
  );
  await screenshot(page, '00-parent-account-create-form.png');
  await parentForm.locator('button[type=submit]').click();
  const parentRow = page.locator('tr[data-record-id]').filter({ hasText: created.username });
  try {
    await parentRow.waitFor();
  } catch {
    const error = await page.locator('.w6-form-card .w6-form-error').innerText().catch(() => '');
    await screenshot(page, '00-parent-account-create-error.png').catch(() => {});
    throw new Error(`Parent account create did not save: ${error || 'row did not appear'}; server: ${serverOutput}`);
  }
  const parentRecord = await page.evaluate(async username => (await CenterEdu.api('/api/parents'))?.data?.find(item => item.username === username), created.username);
  assert.ok(parentRecord?.id, 'parent account created through the management screen');
  assert.deepEqual([...parentRecord.student_ids].sort((a, b) => a - b), [created.studentId, created.secondStudentId].sort((a, b) => a - b));
  assert.equal(parentRecord.password, '', 'the list response must not expose a password');
  assert.equal(Object.hasOwn(parentRecord, 'password_hash'), false, 'the list response must not expose a password hash');

  await parentRow.locator('.row-action').first().click();
  const editParentForm = page.locator('.w6-form-card form');
  await editParentForm.waitFor();
  const parentPasswordReset = 'parent-portal-browser-reset';
  await editParentForm.locator('[name=fullname]').fill('Phụ huynh kiểm thử đã cập nhật');
  await editParentForm.locator('[name=password]').fill(parentPasswordReset);
  await screenshot(page, '01-parent-account-edit-password.png');
  await editParentForm.locator('button[type=submit]').click();
  try {
    await editParentForm.waitFor({ state: 'detached', timeout: 8000 });
  } catch {
    const error = await editParentForm.locator('.w6-form-error').innerText().catch(() => '');
    throw new Error(`Parent account edit did not save: ${error || 'form remained open'}`);
  }
  await page.locator('tr[data-record-id]').filter({ hasText: 'Phụ huynh kiểm thử đã cập nhật' }).waitFor();
  const updatedParent = await page.evaluate(async id => (await CenterEdu.api(`/api/parents/${id}`)).data, parentRecord.id);
  assert.equal(updatedParent.fullname, 'Phụ huynh kiểm thử đã cập nhật');
  assert.equal(updatedParent.password, '', 'the detail response must not expose a password');

  const statusFilter = page.locator('.w6-filter-strip select[name=status]');
  await statusFilter.selectOption({ label: 'Đang khóa' });
  await page.locator('tr[data-record-id]').filter({ hasText: created.username }).waitFor({ state: 'detached' });
  await statusFilter.selectOption({ label: 'Hoạt động' });
  await page.locator('tr[data-record-id]').filter({ hasText: created.username }).waitFor();
  await page.locator('.w6-filter-strip select[name=source_type]').selectOption({ label: 'Học viên' });
  await page.locator('tr[data-record-id]').filter({ hasText: created.username }).waitFor();
  await page.locator('.w6-filter-strip input[name=source]').fill('QA-REFERRAL-001');
  await page.locator('tr[data-record-id]').filter({ hasText: created.username }).waitFor();
  await page.locator('.w6-filter-strip select[name=student_count]').selectOption({ label: 'Phụ huynh có 1 học viên' });
  await page.locator('tr[data-record-id]').filter({ hasText: created.username }).waitFor({ state: 'detached' });
  await page.locator('.w6-filter-strip select[name=student_count]').selectOption({ label: 'Phụ huynh có nhiều học viên' });
  await page.locator('tr[data-record-id]').filter({ hasText: created.username }).waitFor();
  await page.locator('.w6-filter-strip select[name=student_count]').selectOption({ label: 'Tất cả' });
  await page.locator('tr[data-record-id]').filter({ hasText: created.username }).waitFor();
  await screenshot(page, '02-parent-list-after-filters.png');

  const logoutResponse = await page.evaluate(async () => (await CenterEdu.api('/api/auth/logout', { method: 'POST', body: {} })).ok);
  assert.equal(logoutResponse, true, 'admin session should end before parent sign-in');
  const fixedCenterMidnight = Date.parse(`${centerToday}T00:30:00+07:00`);
  await page.addInitScript(fixedNow => {
    const NativeDate = Date;
    class FixedDate extends NativeDate {
      constructor(...args) { super(...(args.length ? args : [fixedNow])); }
      static now() { return fixedNow; }
      static parse(value) { return NativeDate.parse(value); }
      static UTC(...args) { return NativeDate.UTC(...args); }
    }
    window.Date = FixedDate;
  }, fixedCenterMidnight);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.locator('#login-view:not([hidden])').waitFor();
  await login(page, created.username, parentPasswordReset);
  await page.locator('.parent-welcome').waitFor();
  assert.equal(await page.locator('.parent-app-header').count(), 1);
  assert.equal((await page.locator('.parent-brand').innerText()).includes(brandName), true, 'parent portal should use the saved center identity');
  if (brandLogo) assert.equal(await page.locator('.parent-brand img').evaluate(image => image.complete && image.naturalWidth > 0), true, 'parent portal should load the saved EasyUp logo');
  assert.equal(await page.locator('.parent-contact b').innerText(), '0867678896', 'parent portal should expose the configured support hotline');
  assert.match(await page.locator('.parent-footer').innerText(), /www\.easyupenglish\.edu\.vn/, 'parent portal footer should use the configured website');
  assert.equal(await page.locator('.topbar').isVisible(), false, 'parent should not see the staff toolbar');
  assert.equal(await page.locator('.sidebar').isVisible(), false, 'parent should not see staff navigation');
  const childSelect = page.locator('#parent-child-select');
  await childSelect.locator('option').nth(1).waitFor({ state: 'attached' });
  assert.equal(await childSelect.isEnabled(), true, 'a parent linked to multiple children should be able to switch profiles');
  const childOptions = await childSelect.locator('option').evaluateAll(options => options.map(option => ({ id: Number(option.value), name: option.textContent.trim() })));
  assert.deepEqual(childOptions.map(option => option.id).sort((a, b) => a - b), [created.studentId, created.secondStudentId].sort((a, b) => a - b));
  assert.equal(childOptions.some(option => option.id === created.unlinkedStudentId), false, 'unlinked student must not be exposed in the child picker');
  const switchChild = async studentId => {
    const id = String(studentId);
    const previousId = await childSelect.inputValue();
    if (previousId !== id) {
      const responsePromise = page.waitForResponse(response => {
        const url = new URL(response.url());
        return url.pathname === `/api/parent/children/${id}/dashboard`;
      });
      await childSelect.selectOption(id);
      const response = await responsePromise;
      assert.equal(response.status(), 200, `parent dashboard request for child ${id} should succeed`);
      const payload = await response.json();
      assert.equal(Number(payload?.data?.student?.id), Number(id), `parent dashboard should return the selected child ${id}`);
      return payload.data;
    }
    await childSelect.selectOption(id);
    await page.waitForFunction(expectedId => {
      const select = document.querySelector('#parent-child-select');
      const content = document.querySelector('.parent-portal-content');
      return select?.value === expectedId && content?.getAttribute('aria-busy') === 'false';
    }, id);
    return null;
  };
  const firstDashboard = await switchChild(created.studentId);
  if (firstDashboard) assert.ok(firstDashboard.sessions.some(session => session.room === 'QA Parent Room'), 'first child dashboard should contain the first class schedule');
  await page.getByRole('heading', { name: `Chào ${created.studentName}` }).waitFor();
  await page.locator('.parent-class-list').getByText('Lớp phụ huynh kiểm thử', { exact: true }).waitFor();
  const upcomingPanel = page.locator('.parent-dashboard-grid > .parent-panel').first();
  await upcomingPanel.getByText('QA Boundary Today Room', { exact: false }).waitFor();
  assert.equal(await upcomingPanel.getByText('QA Boundary Yesterday Room', { exact: false }).count(), 0, 'the previous Vietnam business date must not appear in upcoming sessions after midnight');
  await screenshot(page, '01-parent-overview-vn-midnight-boundary.png');
  await screenshot(page, '01-parent-overview-desktop.png');

  await page.getByRole('tab', { name: 'Lịch học' }).click();
  const previousDayInSchedule = page.locator('.parent-list .parent-row').filter({ hasText: 'QA Boundary Yesterday Room' });
  await previousDayInSchedule.waitFor();
  await page.getByRole('tab', { name: 'Tổng quan' }).click();
  await page.locator('.parent-welcome').waitFor();

  const secondDashboard = await switchChild(created.secondStudentId);
  if (secondDashboard) assert.ok(secondDashboard.sessions.some(session => session.room === 'QA Parent Room Two'), 'second child dashboard should contain the second class schedule');
  await page.getByRole('heading', { name: `Chào ${created.secondStudentName}` }).waitFor();
  await page.locator('.parent-class-list').getByText('Lớp phụ huynh thứ hai kiểm thử', { exact: true }).waitFor();
  assert.equal(await page.locator('.parent-class-list').getByText('Lớp phụ huynh kiểm thử', { exact: true }).count(), 0, 'the previous child dashboard must not remain visible after switching');
  await screenshot(page, '01b-parent-second-child-overview.png');
  await page.getByRole('tab', { name: 'Lịch học' }).click();
  await page.waitForFunction(() => document.querySelector('[data-parent-tab="schedule"][role="tab"]')?.getAttribute('aria-selected') === 'true');
  const secondChildSessionRow = page.locator('.parent-row').filter({ hasText: 'Lớp phụ huynh thứ hai kiểm thử' });
  await secondChildSessionRow.waitFor();
  assert.match(await secondChildSessionRow.innerText(), /Phòng QA Parent Room Two/, 'the second child schedule should show its assigned room');
  assert.equal(await page.locator('.parent-row').filter({ hasText: 'Lớp phụ huynh kiểm thử' }).count(), 0, 'the selected child schedule must not include the sibling session');
  assert.equal(await page.locator('[data-parent-tab="home"][role="tab"]').getAttribute('aria-selected'), 'false', 'the overview tab must not remain selected while the schedule is shown');
  await screenshot(page, '02b-parent-second-child-schedule.png');
  const firstDashboardAfterSwitch = await switchChild(created.studentId);
  assert.ok(firstDashboardAfterSwitch?.sessions.some(session => session.room === 'QA Parent Room'), 'switching back should load the first child schedule from the dashboard API');
  await page.waitForFunction(() => document.querySelector('[data-parent-tab="schedule"][role="tab"]')?.getAttribute('aria-selected') === 'true');
  const firstChildSessionRow = page.locator('.parent-row').filter({ hasText: 'Phòng QA Parent Room' });
  await firstChildSessionRow.waitFor();
  assert.match(await firstChildSessionRow.innerText(), /Phòng QA Parent Room/, 'switching back should show the first child assigned room');
  assert.equal(await page.locator('.parent-row').filter({ hasText: 'Lớp phụ huynh thứ hai kiểm thử' }).count(), 0, 'switching back must load only the first child schedule');
  await screenshot(page, '02c-parent-first-child-schedule-after-switch-back.png');

  await page.getByRole('heading', { name: 'Các buổi học' }).waitFor();
  await page.getByText('QA Parent Room').waitFor();
  await screenshot(page, '02-parent-schedule-desktop.png');
  await page.getByRole('tab', { name: 'Kết quả học tập' }).click();
  await page.getByRole('heading', { name: 'Điểm danh và kết quả' }).waitFor();
  await page.getByText('QA parent evaluation').waitFor();
  await page.getByText('QA parent test').waitFor();
  await page.getByText('QA parent homework').waitFor();
  await page.getByText('QA parent result').waitFor();
  await screenshot(page, '03-parent-progress-desktop.png');
  await page.getByRole('tab', { name: 'Thông báo lớp' }).click();
  await page.getByRole('heading', { name: 'Thông báo lớp' }).waitFor();
  await page.getByText('QA class notice for linked parent').waitFor();
  assert.equal(await page.getByText('QA draft must stay hidden').count(), 0, 'draft class notices are hidden from parents');
  await screenshot(page, '04-parent-updates-desktop.png');

  await page.getByRole('tab', { name: 'Xin nghỉ' }).click();
  await page.getByRole('heading', { name: 'Xin nghỉ' }).waitFor();
  const absenceForm = page.locator('[data-parent-absence-form]');
  await absenceForm.locator('select[name=class_id]').selectOption(String(learningFixture.classId));
  await absenceForm.locator('input[name=from_date]').fill(learningFixture.sessionDate);
  await absenceForm.locator('input[name=to_date]').fill(learningFixture.sessionDate);
  await absenceForm.locator('textarea[name=reason]').fill('QA parent mobile absence request');
  await screenshot(page, '06-parent-absence-request-filled.png');
  const absenceResponsePromise = page.waitForResponse(response => {
    const url = new URL(response.url());
    return url.pathname === `/api/parent/children/${created.studentId}/absence-requests` && response.request().method() === 'POST';
  });
  await absenceForm.getByRole('button', { name: 'Gửi yêu cầu xin nghỉ' }).click();
  const absenceResponse = await absenceResponsePromise;
  assert.equal(absenceResponse.status(), 201, 'linked parent should submit an absence request');
  await page.getByText('Đã gửi yêu cầu xin nghỉ. Trung tâm sẽ cập nhật trạng thái tại đây.').waitFor();
  await page.getByText('QA parent mobile absence request').waitFor();
  await page.getByText('Chưa phê duyệt', { exact: true }).waitFor();
  await screenshot(page, '07-parent-absence-request-after-submit.png');
  await switchChild(created.secondStudentId);
  assert.equal(await page.getByText('QA parent mobile absence request').count(), 0, 'absence requests must stay scoped to the selected linked child');
  await switchChild(created.studentId);
  await page.getByText('QA parent mobile absence request').waitFor();

  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.locator('.parent-welcome').waitFor();
  assert.equal(await page.locator('#login-view').isVisible(), false, 'parent session should survive a page reload');
  await switchChild(created.studentId);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('tab', { name: 'Tổng quan' }).click();
  await page.locator('.parent-welcome').waitFor();
  const overviewWidths = await page.evaluate(() => ({ viewport: window.innerWidth, document: document.documentElement.scrollWidth, body: document.body.scrollWidth }));
  assert.ok(overviewWidths.document <= overviewWidths.viewport && overviewWidths.body <= overviewWidths.viewport, `parent mobile overview overflows horizontally: ${JSON.stringify(overviewWidths)}`);
  await screenshot(page, '05-parent-overview-mobile.png');
  await page.getByRole('tab', { name: 'Xin nghỉ' }).click();
  await page.getByRole('heading', { name: 'Xin nghỉ' }).waitFor();
  const widths = await page.evaluate(() => ({ viewport: window.innerWidth, document: document.documentElement.scrollWidth, body: document.body.scrollWidth }));
  assert.ok(widths.document <= widths.viewport && widths.body <= widths.viewport, `parent mobile absence request view overflows horizontally: ${JSON.stringify(widths)}`);
  await screenshot(page, '08-parent-absence-request-mobile.png');

  await page.getByRole('button', { name: 'Đăng xuất' }).click();
  await page.locator('#login-view:not([hidden])').waitFor();
  assert.equal(errors.length, 0, `browser errors: ${errors.join('; ')}`);

  const staffPage = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  staffPage.setDefaultTimeout(10000);
  const staffErrors = [];
  staffPage.on('pageerror', error => staffErrors.push(error.message));
  await staffPage.goto(base, { waitUntil: 'domcontentloaded' });
  await login(staffPage, 'admin', password);
  await staffPage.evaluate(() => navigate('/training/absent-v2'));
  const pendingRequestRow = staffPage.locator('tr').filter({ hasText: 'QA parent mobile absence request' });
  await pendingRequestRow.waitFor();
  const creatorLabel = await pendingRequestRow.locator('.training-status-meta').innerText();
  assert.match(creatorLabel, /^Phụ huynh\b/, `staff should see the parent as the pending request origin, got: ${creatorLabel}`);
  await screenshot(staffPage, '09-staff-pending-parent-request-origin.png');
  assert.equal(staffErrors.length, 0, `staff browser errors: ${staffErrors.join('; ')}`);
  console.log(`Parent portal browser flow PASS: linked child ${created.studentName}; parent submission/status/reload, staff pending-origin label, logout and 390px mobile layout verified. Screenshots: ${evidence}`);
} finally {
  if (browser) await browser.close();
  server.kill('SIGTERM');
  await new Promise(resolve => {
    if (server.exitCode !== null) return resolve();
    server.once('exit', resolve);
    setTimeout(() => { server.kill('SIGKILL'); resolve(); }, 4000).unref();
  });
  rmSync(dir, { recursive: true, force: true });
}
