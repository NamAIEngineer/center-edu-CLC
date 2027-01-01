import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import net from 'node:net';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.CENTER_EDU_TEST_BROWSER_MODULE || '/Users/nam/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const dir = mkdtempSync(join(tmpdir(), 'center-edu-a10-session-teacher-'));
const dbPath = join(dir, 'test.sqlite3');
const password = 'a10-session-teacher-disposable';
const timezoneId = 'Asia/Ho_Chi_Minh';
const localDate = (date, offsetDays = 0) => {
  const formatter = new Intl.DateTimeFormat('en', { timeZone: timezoneId, year: 'numeric', month: '2-digit', day: '2-digit' });
  const parts = Object.fromEntries(formatter.formatToParts(date).filter(part => part.type !== 'literal').map(part => [part.type, part.value]));
  const shifted = new Date(Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day) + offsetDays, 12));
  const result = Object.fromEntries(formatter.formatToParts(shifted).filter(part => part.type !== 'literal').map(part => [part.type, part.value]));
  return `${result.year}-${result.month}-${result.day}`;
};
const referenceNow = new Date();
const assignedDate = localDate(referenceNow);
const cancelledDate = localDate(referenceNow, 1);
const outsideDate = localDate(referenceNow, 2);
const captureDir = process.env.CENTER_EDU_VISUAL_CAPTURE_DIR;
if (captureDir) mkdirSync(captureDir, { recursive: true });
const probe = net.createServer();
await new Promise(resolve => probe.listen(0, '127.0.0.1', resolve));
const port = probe.address().port;
await new Promise(resolve => probe.close(resolve));
const base = `http://127.0.0.1:${port}`;
const server = spawn('python3', ['app.py', '--host', '127.0.0.1', '--port', String(port), '--db', dbPath, '--production-bootstrap'], {
  cwd: process.cwd(),
  env: { ...process.env, CENTER_EDU_ADMIN_PASSWORD: password, CENTER_EDU_INITIAL_BRANCH_CODE: 'A10', CENTER_EDU_INITIAL_BRANCH_NAME: 'A10 QA' },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let output = '';
server.stdout.on('data', chunk => { output += String(chunk); });
server.stderr.on('data', chunk => { output += String(chunk); });
let browser;
try {
  for (let attempt = 0; attempt < 100; attempt++) {
    if (server.exitCode !== null) throw new Error(`Server exited: ${output}`);
    try { if ((await fetch(base)).status === 200) break; } catch { /* server starting */ }
    await new Promise(resolve => setTimeout(resolve, 100));
    if (attempt === 99) throw new Error(`Server did not start: ${output}`);
  }
  browser = await chromium.launch({ headless: true });
  const errors = [];
  const failedApiResponses = [];
  const observePage = page => {
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => {
      if (message.type() === 'error' && !/Failed to load resource: the server responded with a status of 403 \(Forbidden\)/.test(message.text())) errors.push(message.text());
    });
    page.on('response', response => {
      const url = new URL(response.url());
      if (url.pathname.startsWith('/api/') && response.status() >= 400) failedApiResponses.push({ status: response.status(), url: url.href });
    });
  };
  const admin = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  observePage(admin);
  const login = async (page, username) => {
    await page.goto(base);
    await page.locator('[name=login]').fill(username);
    await page.locator('[name=password]').fill(password);
    await page.locator('button[type=submit]').click();
    await page.locator('#main-view:not([hidden])').waitFor();
  };
  const api = (page, path, options = {}) => page.evaluate(({ path, options }) => CenterEdu.api(path, options), { path, options });

  await login(admin, 'admin');
  const brandName = 'Hệ thống anh ngữ Quốc tế EasyUp English';
  const brandLogo = process.env.CENTER_EDU_TEST_BRAND_LOGO_PATH
    ? `data:image/png;base64,${readFileSync(process.env.CENTER_EDU_TEST_BRAND_LOGO_PATH).toString('base64')}`
    : '';
  const savedBrand = await api(admin, '/api/brand', { method: 'POST', body: {
    name: brandName, address: '175 Ngọc chi, Vĩnh Thanh, Hà Nội', hotline: '0867678896',
    website: 'www.easyupenglish.edu.vn', ...(brandLogo ? { logo_data: brandLogo } : {}),
  } });
  assert.equal(savedBrand.data?.name, brandName, 'the isolated tenant should save the EasyUp center identity');
  assert.equal(savedBrand.data?.website, 'https://www.easyupenglish.edu.vn');
  const assertEasyUpBrand = async page => {
    const logo = page.locator('.brand-mark img');
    assert.equal(await logo.getAttribute('alt'), brandName, 'teacher shell should expose the configured center name');
    assert.equal(await page.locator('.center-selector').getAttribute('aria-label'), `Trung tâm: ${brandName}`);
    if (brandLogo) assert.equal(await logo.evaluate(image => image.complete && image.naturalWidth > 0), true, 'teacher shell should load the saved EasyUp logo');
  };
  const primary = (await api(admin, '/api/teachers', { method: 'POST', body: {
    full_name: 'A10 Giáo viên chính', username: 'a10_primary', email: 'a10-primary@example.test', password,
  } })).data;
  const assigned = (await api(admin, '/api/teachers', { method: 'POST', body: {
    full_name: 'A10 Giáo viên buổi học', username: 'a10_session', email: 'a10-session@example.test', password,
  } })).data;
  const course = (await api(admin, '/api/courses', { method: 'POST', body: {
    code: 'A10-SESSION-TEACHER', name: 'A10 kiểm tra điểm danh', sessions_count: 2,
    daily_evaluation: 'A10 đánh giá điểm danh',
  } })).data;
  const branch = (await api(admin, '/api/branch-manager/branches')).data[0];
  assert.ok(branch?.id, 'production-bootstrap must create the QA branch');
  const student = (await api(admin, '/api/students', { method: 'POST', body: {
    student_code: 'A10-SESSION-STUDENT', full_name: 'A10 Học viên điểm danh',
    email: 'a10-session-student@example.test', phone: '0900000010', branch_id: branch.id,
  } })).data;
  const unmarkedStudent = (await api(admin, '/api/students', { method: 'POST', body: {
    student_code: 'A10-SESSION-UNMARKED', full_name: 'A10 Học viên chưa điểm danh',
    email: 'a10-session-unmarked@example.test', phone: '0900000012', branch_id: branch.id,
  } })).data;
  const classroom = (await api(admin, '/api/classes', { method: 'POST', body: {
    course_id: course.id, code: 'A10-SESSION-CLASS', name: 'Lớp kiểm tra giáo viên theo buổi',
    status: 'OPEN', teacher_id: primary.id,
  } })).data;
  const completedClass = (await api(admin, '/api/classes', { method: 'POST', body: {
    course_id: course.id, code: 'A10-SESSION-COMPLETED', name: 'Lớp đã học kiểm tra filter',
    status: 'COMPLETED', teacher_id: assigned.id,
  } })).data;
  const primaryOnlyClass = (await api(admin, '/api/classes', { method: 'POST', body: {
    course_id: course.id, code: 'A10-PRIMARY-ONLY', name: 'Lớp chỉ phân công giáo viên chính',
    status: 'OPEN', teacher_id: primary.id,
  } })).data;
  await api(admin, `/api/classes/${classroom.id}/enrollments`, { method: 'POST', body: { student_id: student.id } });
  await api(admin, `/api/classes/${classroom.id}/enrollments`, { method: 'POST', body: { student_id: unmarkedStudent.id } });
  const assignedSession = (await api(admin, '/api/timetable', { method: 'POST', body: {
    class_id: classroom.id, session_date: assignedDate, start_time: '09:00', end_time: '10:00', room: 'A10 Room',
  } })).data;
  const cancelledSession = (await api(admin, '/api/timetable', { method: 'POST', body: {
    class_id: classroom.id, session_date: cancelledDate, start_time: '09:00', end_time: '10:00', room: 'A10 Room',
  } })).data;
  const unassignedSession = (await api(admin, '/api/timetable', { method: 'POST', body: {
    class_id: classroom.id, session_date: outsideDate, start_time: '09:00', end_time: '10:00', room: 'A10 Room',
  } })).data;
  await api(admin, `/api/timetable/${cancelledSession.id}/cancel`, { method: 'POST', body: {} });
  execFileSync('python3', ['-c',
    'import sqlite3,sys; db=sqlite3.connect(sys.argv[1]); db.execute("UPDATE timetable_sessions SET teacher_id=? WHERE id=?", (int(sys.argv[2]), int(sys.argv[3]))); db.commit(); db.close()',
    dbPath, String(assigned.id), String(assignedSession.id),
  ], { stdio: 'ignore' });

  const staffTeacher = (await api(admin, '/api/staff', { method: 'POST', body: {
    fullname: 'A10 Nhân viên có quyền giáo viên', username: 'a10_staff_teacher',
    email: 'a10-staff-teacher@example.test', password, branch_id: branch.id, roles: ['Giáo viên'],
  } })).data;
  const staffStudent = (await api(admin, '/api/students', { method: 'POST', body: {
    student_code: 'A10-STAFF-TEACHER-STUDENT', full_name: 'A10 Học viên của nhân viên giáo viên',
    email: 'a10-staff-teacher-student@example.test', phone: '0900000011', branch_id: branch.id,
  } })).data;
  const staffClass = (await api(admin, '/api/classes', { method: 'POST', body: {
    course_id: course.id, code: 'A10-STAFF-TEACHER-CLASS', name: 'Lớp dành cho nhân viên có quyền giáo viên',
    status: 'OPEN', teacher_id: staffTeacher.id, branch_id: branch.id,
  } })).data;
  await api(admin, `/api/classes/${staffClass.id}/enrollments`, { method: 'POST', body: { student_id: staffStudent.id } });
  const staffSession = (await api(admin, '/api/timetable', { method: 'POST', body: {
    class_id: staffClass.id, session_date: assignedDate, start_time: '11:00', end_time: '12:00', room: 'A10 Staff Room',
  } })).data;

  const teacher = await browser.newPage({ viewport: { width: 1440, height: 1000 }, locale: 'vi-VN', timezoneId });
  observePage(teacher);
  const screenshot = async name => {
    if (!captureDir) return;
    await teacher.locator('.request-feedback').waitFor({ state: 'hidden' }).catch(() => {});
    await teacher.waitForFunction(() => !document.querySelector('#screen.route-content-enter'));
    await teacher.screenshot({ path: join(captureDir, name), fullPage: true });
  };
  await login(teacher, 'a10_session');
  await assertEasyUpBrand(teacher);
  const teacherNavigation = await teacher.locator('#reference-nav').innerText();
  assert.doesNotMatch(teacherNavigation, /CRM|Sale/, 'teacher navigation must not offer CRM/Sale routes rejected by their APIs');
  const deniedBusinessRoutes = await teacher.evaluate(async routes => Promise.all(routes.map(async route => {
    const response = await fetch(`/api/screen-specs?route=${encodeURIComponent(route)}`);
    return response.status;
  })), ['/crm/potential/index', '/sale/potential/index']);
  assert.deepEqual(deniedBusinessRoutes, [403, 403], 'the hidden CRM/Sale routes remain denied at the API boundary');
  await screenshot('00-teacher-navigation-permissions.png');
  await teacher.evaluate(() => navigate('/crm/potential/index'));
  await teacher.locator('.access-denied').getByRole('heading', { name: 'Bạn không có quyền truy cập màn hình này' }).waitFor();
  const deniedBreadcrumb = await teacher.locator('#breadcrumb').innerText();
  assert.match(deniedBreadcrumb, /Trang chủ\s*-\s*Truy cập bị từ chối/, 'denied routes should have a generic breadcrumb');
  assert.doesNotMatch(deniedBreadcrumb, /Khách hàng tiềm năng|Khách hàng thô|Lịch sử chăm sóc/, 'denied routes must not retain CRM navigation labels');
  assert.match(await teacher.title(), /Truy cập bị từ chối/, 'denied routes should use a generic document title');
  await screenshot('00b-teacher-crm-route-denied.png');
  await teacher.evaluate(id => navigate(`/training/class/detail/${id}`), completedClass.id);
  const assignedClassDetail = teacher.locator('.class-detail-screen');
  await assignedClassDetail.waitFor({ state: 'visible' });
  assert.match(await assignedClassDetail.innerText(), new RegExp(completedClass.code));
  await teacher.evaluate(id => navigate(`/training/class/detail/${id}`), primaryOnlyClass.id);
  const crossClassDenied = teacher.locator('.class-detail-access-denied');
  await crossClassDenied.getByRole('heading', { name: 'Không thể mở lớp học' }).waitFor();
  assert.match(await crossClassDenied.innerText(), /Bạn không có quyền truy cập lớp học này/);
  assert.doesNotMatch(await crossClassDenied.innerText(), new RegExp(primaryOnlyClass.code), 'the denied screen must not reveal the other class name');
  const deniedClassBreadcrumb = await teacher.locator('#breadcrumb').innerText();
  assert.match(deniedClassBreadcrumb, /Trang chủ\s*-\s*Chi tiết lớp học/, 'a forbidden class detail should keep a useful Vietnamese route label');
  assert.doesNotMatch(deniedClassBreadcrumb, /Academic Operations|Center EDU/, 'the breadcrumb must not expose the generic fallback in place of the center brand');
  assert.equal(await teacher.title(), 'Chi tiết lớp học', 'the browser title should use the dynamic route label');
  await assertEasyUpBrand(teacher);
  assert.ok(failedApiResponses.some(item => item.status === 403 && new URL(item.url).pathname === `/api/classes/${primaryOnlyClass.id}`), 'the API must continue to deny the foreign class');
  await screenshot('00c-teacher-cross-class-denied-vietnamese.png');
  await crossClassDenied.getByRole('button', { name: 'Về danh sách lớp' }).click();
  await teacher.waitForURL('**/training/class');
  await teacher.evaluate(() => navigate('/training/attendance'));
  const rosterCard = teacher.locator('.attendance-roster-card');
  await rosterCard.waitFor({ state: 'visible' });
  assert.equal(await rosterCard.count(), 1, 'attendance route renders one roster card after login navigation');
  const studyStatus = teacher.locator('select[name="attendance_class_status"]');
  const classSelect = teacher.locator('select[name="attendance_class"]');
  const sessionSelect = teacher.locator('select[name="attendance_session"]');
  assert.equal(await studyStatus.inputValue(), 'OPEN', 'attendance defaults to active classes like the reference');
  let classValues = await classSelect.locator('option').evaluateAll(options => options.map(option => option.value));
  assert.ok(classValues.includes(String(classroom.id)), 'active class is available in the default class filter');
  assert.ok(!classValues.includes(String(completedClass.id)), 'completed class is excluded from the active filter');
  await screenshot('00-attendance-active-class-filter.png');
  await studyStatus.selectOption('COMPLETED');
  classValues = await classSelect.locator('option').evaluateAll(options => options.map(option => option.value));
  assert.ok(classValues.includes(String(completedClass.id)), 'completed class appears when the completed filter is selected');
  assert.ok(!classValues.includes(String(classroom.id)), 'active class is excluded from the completed filter');
  await screenshot('00-attendance-completed-class-filter.png');
  await studyStatus.selectOption('ALL');
  classValues = await classSelect.locator('option').evaluateAll(options => options.map(option => option.value));
  assert.ok(classValues.includes(String(classroom.id)) && classValues.includes(String(completedClass.id)), 'all filter shows active and completed classes');
  await studyStatus.selectOption('OPEN');
  await classSelect.selectOption(String(classroom.id));
  await sessionSelect.selectOption(String(assignedSession.id));
  assert.equal(await sessionSelect.locator('option[value="' + cancelledSession.id + '"]').count(), 0, 'cancelled sessions are excluded from the session filter');
  assert.equal(await sessionSelect.locator('option[value="' + unassignedSession.id + '"]').count(), 0, 'a teacher cannot choose a session assigned to another teacher');
  const deniedRosterResponse = await teacher.evaluate(async ({ classId, sessionDate }) => {
    const response = await fetch(`/api/classes/${classId}/students?status=ENROLLED&session_date=${encodeURIComponent(sessionDate)}`);
    return response.status;
  }, { classId: classroom.id, sessionDate: outsideDate });
  assert.equal(deniedRosterResponse, 403, 'the API also denies a teacher requesting another teacher’s session directly');
  const studentRow = rosterCard.locator('tbody tr[data-student-id="' + student.id + '"]');
  const unmarkedStudentRow = rosterCard.locator('tbody tr[data-student-id="' + unmarkedStudent.id + '"]');
  assert.equal(await rosterCard.locator('thead th', { hasText: 'Phụ huynh' }).count(), 0, 'teacher roster must not expose guardian fields when the API omits them');
  await studentRow.waitFor();
  await unmarkedStudentRow.waitFor();
  assert.match(await studentRow.innerText(), /Chưa điểm danh/, 'a student without a saved mark starts unmarked');
  assert.match(await unmarkedStudentRow.innerText(), /Chưa điểm danh/, 'every unmarked student starts without an attendance record');
  const bulkAttendanceButton = rosterCard.getByRole('button', { name: 'Điểm danh', exact: true });
  assert.equal(await bulkAttendanceButton.isDisabled(), true, 'the bulk action stays disabled until a learner is selected');
  await rosterCard.getByLabel('Chọn ' + student.full_name).check();
  await rosterCard.getByLabel('Chọn ' + unmarkedStudent.full_name).check();
  assert.equal(await bulkAttendanceButton.isEnabled(), true, 'the bulk action enables after selecting learners');
  assert.match(await rosterCard.locator('.attendance-selected-count').innerText(), /2 học viên/);
  await bulkAttendanceButton.click();
  const bulkDialog = teacher.getByRole('dialog', { name: 'Điểm danh học viên' });
  assert.equal(await bulkDialog.locator('.attendance-mark-student').count(), 2, 'bulk edit opens one editable section per selected learner');
  assert.match(await bulkDialog.innerText(), new RegExp(student.full_name));
  assert.match(await bulkDialog.innerText(), new RegExp(unmarkedStudent.full_name));
  await bulkDialog.getByRole('button', { name: 'Hủy' }).click();
  await screenshot('01-session-teacher-roster.png');

  await unmarkedStudentRow.getByRole('button', { name: new RegExp('Điểm danh ' + unmarkedStudent.full_name) }).click();
  const invalidDialog = teacher.getByRole('dialog', { name: 'Điểm danh học viên' });
  await invalidDialog.waitFor();
  await invalidDialog.getByRole('combobox', { name: 'Bài tập về nhà ' + unmarkedStudent.full_name }).selectOption('PARTIAL');
  await invalidDialog.getByRole('button', { name: 'Lưu điểm danh' }).click();
  await invalidDialog.getByRole('alert').filter({ hasText: 'Chọn trạng thái điểm danh cho từng học viên.' }).waitFor();
  const invalidAttendance = (await api(admin, '/api/attendance?class_id=' + classroom.id + '&date_from=' + assignedDate + '&date_to=' + assignedDate)).data;
  assert.deepEqual(invalidAttendance, [], 'homework-only edits must not create a fabricated attendance record');
  await invalidDialog.getByRole('button', { name: 'Hủy' }).click();

  await studentRow.getByRole('button', { name: new RegExp('Điểm danh ' + student.full_name) }).click();
  const attendanceDialog = teacher.getByRole('dialog', { name: 'Điểm danh học viên' });
  await attendanceDialog.locator('input[name="attendance_status_' + student.id + '"][value="PRESENT"]').check();
  await attendanceDialog.getByRole('combobox', { name: 'Bài tập về nhà ' + student.full_name }).selectOption('PARTIAL');
  await attendanceDialog.getByLabel('Ghi chú điểm danh ' + student.full_name).fill('A10 homework check');
  let releaseAttendanceSave;
  let markAttendanceSavePaused;
  const attendanceSavePaused = new Promise(resolve => { markAttendanceSavePaused = resolve; });
  const attendanceSaveRelease = new Promise(resolve => { releaseAttendanceSave = resolve; });
  await teacher.route('**/api/attendance**', async route => {
    if (route.request().method() === 'POST') {
      markAttendanceSavePaused();
      await attendanceSaveRelease;
    }
    await route.continue();
  });
  await attendanceDialog.getByRole('button', { name: 'Lưu điểm danh' }).click();
  const savingButton = attendanceDialog.getByRole('button', { name: 'Đang lưu…' });
  await savingButton.waitFor();
  assert.equal(await savingButton.getAttribute('aria-busy'), 'true', 'the save action exposes its pending state');
  await screenshot('02-session-teacher-saving.png');
  releaseAttendanceSave();
  await rosterCard.getByRole('status').filter({ hasText: 'Đã lưu điểm danh cho 1 học viên.' }).waitFor();
  await teacher.unroute('**/api/attendance**');
  const savedAttendance = (await api(admin, '/api/attendance?class_id=' + classroom.id + '&date_from=' + assignedDate + '&date_to=' + assignedDate)).data;
  assert.deepEqual(savedAttendance.map(row => Number(row.student_id)), [Number(student.id)], 'saving one selected student must not create attendance for the unmarked student');
  assert.match(await rosterCard.locator('tbody tr[data-student-id="' + student.id + '"]').innerText(), /Đúng giờ/);
  assert.match(await rosterCard.locator('tbody tr[data-student-id="' + student.id + '"]').innerText(), /Chưa xác định/);
  assert.match(await rosterCard.locator('tbody tr[data-student-id="' + student.id + '"] td[data-label="Thời gian"]').innerText(), /\d{2}:\d{2}/, 'the roster shows when the latest attendance change was saved');
  await screenshot('02-session-teacher-saved.png');

  await teacher.reload();
  await teacher.locator('#main-view:not([hidden])').waitFor();
  const reloadedCard = teacher.locator('.attendance-roster-card');
  await reloadedCard.waitFor({ state: 'visible' });
  assert.equal(await reloadedCard.count(), 1, 'attendance route renders once after reload');
  await classSelect.selectOption(String(classroom.id));
  await sessionSelect.selectOption(String(assignedSession.id));
  const reloadedStudentRow = reloadedCard.locator('tbody tr[data-student-id="' + student.id + '"]');
  const reloadedUnmarkedStudentRow = reloadedCard.locator('tbody tr[data-student-id="' + unmarkedStudent.id + '"]');
  await reloadedStudentRow.waitFor();
  await reloadedUnmarkedStudentRow.waitFor();
  assert.match(await reloadedStudentRow.innerText(), /Đúng giờ/);
  assert.match(await reloadedStudentRow.innerText(), /Hoàn thành một phần/);
  assert.match(await reloadedStudentRow.innerText(), /A10 homework check/);
  assert.match(await reloadedUnmarkedStudentRow.innerText(), /Chưa điểm danh/, 'reload must preserve an unmarked attendance state');
  const historyDetails = teacher.locator('.attendance-history-details');
  await historyDetails.locator('summary').click();
  const homeworkFilter = historyDetails.locator('select[name="attendance_homework"]');
  await homeworkFilter.selectOption('PARTIAL');
  await teacher.locator('.attendance-log-card').getByText(student.full_name).waitFor();
  await screenshot('03-homework-filter-after-reload.png');

  await teacher.evaluate(() => navigate('/training/attendance/departure'));
  const departureCard = teacher.locator('.attendance-departure-card');
  const departureClass = departureCard.locator('select[aria-label="Lớp học"]');
  const departureSession = departureCard.locator('select[aria-label="Buổi học"]');
  await departureClass.selectOption(String(classroom.id));
  await departureSession.selectOption(String(assignedSession.id));
  const departureRow = teacher.locator('.attendance-departure-table tbody tr').filter({ hasText: student.full_name });
  await departureRow.waitFor();
  assert.equal(await departureSession.locator(`option[value="${cancelledSession.id}"]`).count(), 0, 'cancelled sessions are excluded');
  await screenshot('04-departure-assigned-session.png');
  await departureRow.getByRole('button', { name: new RegExp(`Điểm danh về: ${student.full_name}`) }).click();
  const departureDialog = teacher.getByRole('dialog', { name: 'Điểm danh về' });
  await departureDialog.getByLabel('Học sinh đã về').check();
  await departureDialog.getByRole('button', { name: 'Lưu' }).click();
  await departureCard.getByRole('status').filter({ hasText: 'Đã lưu điểm danh về.' }).waitFor();
  await screenshot('05-departure-saved.png');
  await teacher.reload();
  await teacher.locator('#main-view:not([hidden])').waitFor();
  const departureAfterReload = teacher.locator('.attendance-departure-card');
  await departureAfterReload.waitFor({ state: 'visible' });
  assert.equal(await departureAfterReload.count(), 1, 'departure route renders once after reload');
  await departureAfterReload.locator('select[aria-label="Lớp học"]').selectOption(String(classroom.id));
  await departureAfterReload.locator('select[aria-label="Buổi học"]').selectOption(String(assignedSession.id));
  await teacher.locator('.attendance-departure-table tbody tr').filter({ hasText: 'Học sinh đã về' }).waitFor();

  await teacher.evaluate(() => navigate('/training/attendance'));
  const attendanceAfterDeparture = teacher.locator('.attendance-roster-card tbody tr[data-student-id="' + student.id + '"]');
  await teacher.locator('select[name="attendance_class"]').selectOption(String(classroom.id));
  await teacher.locator('select[name="attendance_session"]').selectOption(String(assignedSession.id));
  await attendanceAfterDeparture.waitFor();
  assert.match(await attendanceAfterDeparture.innerText(), /Học sinh đã về/, 'arrival roster reads back departure state from the shared attendance record');
  await screenshot('05b-arrival-shows-departure-state.png');

  await teacher.evaluate(() => navigate('/training/attendance'));
  const deniedCard = teacher.locator('.attendance-roster-card');
  await deniedCard.waitFor({ state: 'visible' });
  await teacher.locator('select[name="attendance_class"]').selectOption(String(classroom.id));
  const deniedTeacherSessions = await teacher.locator('select[name="attendance_session"] option').evaluateAll(options => options.map(option => option.value));
  assert.ok(!deniedTeacherSessions.includes(String(unassignedSession.id)), 'unassigned sessions cannot be selected in the teacher UI');
  await screenshot('06-unassigned-date-denied.png');

  const primaryPage = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  observePage(primaryPage);
  await login(primaryPage, 'a10_primary');
  await primaryPage.evaluate(id => navigate(`/training/class/detail/${id}`), primaryOnlyClass.id);
  const primaryClassDetail = primaryPage.locator('.class-detail-screen');
  await primaryClassDetail.waitFor({ state: 'visible' });
  assert.match(await primaryClassDetail.innerText(), new RegExp(primaryOnlyClass.code));
  await primaryPage.evaluate(id => navigate(`/training/class/detail/${id}`), completedClass.id);
  const reverseCrossClassDenied = primaryPage.locator('.class-detail-access-denied');
  await reverseCrossClassDenied.getByRole('heading', { name: 'Không thể mở lớp học' }).waitFor();
  assert.match(await reverseCrossClassDenied.innerText(), /Bạn không có quyền truy cập lớp học này/);
  assert.ok(failedApiResponses.some(item => item.status === 403 && new URL(item.url).pathname === `/api/classes/${completedClass.id}`), 'the API must deny the other teacher in the reverse direction');
  await reverseCrossClassDenied.getByRole('button', { name: 'Về danh sách lớp' }).click();
  await primaryPage.waitForURL('**/training/class');
  await primaryPage.evaluate(() => navigate('/training/attendance'));
  const primaryCard = primaryPage.locator('.attendance-roster-card');
  await primaryPage.locator('select[name="attendance_class"]').selectOption(String(classroom.id));
  await primaryPage.locator('select[name="attendance_session"]').selectOption(String(unassignedSession.id));
  const primaryStudentRow = primaryCard.locator(`tbody tr[data-student-id="${student.id}"]`);
  await primaryStudentRow.waitFor();
  await primaryStudentRow.getByRole('button', { name: new RegExp('Điểm danh ' + student.full_name) }).click();
  const primaryDialog = primaryPage.getByRole('dialog', { name: 'Điểm danh học viên' });
  await primaryDialog.getByLabel('Đi muộn').check();
  await primaryDialog.getByLabel('Ghi chú điểm danh ' + student.full_name).fill('A10 primary assigned session');
  await primaryDialog.getByRole('button', { name: 'Lưu điểm danh' }).click();
  await primaryCard.getByRole('status').filter({ hasText: 'Đã lưu điểm danh cho 1 học viên.' }).waitFor();

  const staffTeacherPage = await browser.newPage({ viewport: { width: 1440, height: 1000 }, locale: 'vi-VN', timezoneId });
  observePage(staffTeacherPage);
  const staffTeacherScreenshot = async name => {
    if (!captureDir) return;
    await staffTeacherPage.locator('.request-feedback').waitFor({ state: 'hidden' }).catch(() => {});
    await staffTeacherPage.screenshot({ path: join(captureDir, name), fullPage: true });
  };
  await login(staffTeacherPage, 'a10_staff_teacher');
  await assertEasyUpBrand(staffTeacherPage);
  await staffTeacherPage.locator('#reference-nav .nav-rail-group').first().waitFor({ state: 'attached' });
  const staffTeacherNav = await staffTeacherPage.locator('#reference-nav').innerText();
  assert.match(staffTeacherNav, /Đào tạo|Lớp học|Điểm danh/, 'staff teacher permission should expose training navigation');
  assert.doesNotMatch(staffTeacherNav, /CRM|Sale|Tài chính/, 'teacher-only staff should not gain other staff modules');
  assert.equal(await staffTeacherPage.evaluate(() => CenterEdu.state.user.role), 'STAFF', 'teacher permission must not change the account role');
  assert.deepEqual(await staffTeacherPage.evaluate(() => CenterEdu.state.user.permission_groups), ['Giáo viên']);
  await staffTeacherPage.evaluate(() => navigate('/training/attendance'));
  const staffAttendance = staffTeacherPage.locator('.attendance-roster-card');
  await staffAttendance.waitFor({ state: 'visible' });
  const staffClassSelect = staffTeacherPage.locator('select[name="attendance_class"]');
  const staffSessionSelect = staffTeacherPage.locator('select[name="attendance_session"]');
  const staffClassOptions = await staffClassSelect.locator('option').evaluateAll(options => options.map(option => option.value));
  assert.ok(staffClassOptions.includes(String(staffClass.id)), 'assigned staff-teacher class should be selectable');
  assert.ok(!staffClassOptions.includes(String(classroom.id)), 'another teacher class must not be selectable');
  await staffClassSelect.selectOption(String(staffClass.id));
  await staffSessionSelect.selectOption(String(staffSession.id));
  await staffAttendance.getByText(staffStudent.full_name).waitFor();
  assert.equal(await staffAttendance.getByText(student.full_name).count(), 0, 'another teacher roster must stay hidden');
  await staffTeacherScreenshot('10-staff-teacher-assigned-roster.png');
  const staffStudentRow = staffAttendance.locator(`tbody tr[data-student-id="${staffStudent.id}"]`);
  await staffStudentRow.getByRole('button', { name: new RegExp('Điểm danh ' + staffStudent.full_name) }).click();
  const staffDialog = staffTeacherPage.getByRole('dialog', { name: 'Điểm danh học viên' });
  await staffDialog.getByLabel('Đúng giờ').check();
  await staffDialog.getByLabel('Ghi chú điểm danh ' + staffStudent.full_name).fill('A10 staff teacher attendance');
  await staffDialog.getByRole('button', { name: 'Lưu điểm danh' }).click();
  await staffAttendance.getByRole('status').filter({ hasText: 'Đã lưu điểm danh cho 1 học viên.' }).waitFor();
  await staffTeacherScreenshot('11-staff-teacher-attendance-saved.png');
  await staffTeacherPage.reload();
  await staffTeacherPage.locator('#main-view:not([hidden])').waitFor();
  await staffTeacherPage.evaluate(() => navigate('/training/attendance'));
  const staffAttendanceReloaded = staffTeacherPage.locator('.attendance-roster-card');
  await staffTeacherPage.locator('select[name="attendance_class"]').selectOption(String(staffClass.id));
  await staffTeacherPage.locator('select[name="attendance_session"]').selectOption(String(staffSession.id));
  await staffAttendanceReloaded.getByText(staffStudent.full_name).waitFor();
  const reloadedStaffRow = staffAttendanceReloaded.locator(`tbody tr[data-student-id="${staffStudent.id}"]`);
  assert.match(await reloadedStaffRow.innerText(), /Đúng giờ/);
  assert.match(await reloadedStaffRow.innerText(), /A10 staff teacher attendance/);
  await staffTeacherScreenshot('12-staff-teacher-attendance-reloaded.png');

  const mobileTeacher = await browser.newPage({ viewport: { width: 390, height: 844 }, locale: 'vi-VN', timezoneId });
  observePage(mobileTeacher);
  const mobileScreenshot = async name => {
    if (!captureDir) return;
    await mobileTeacher.locator('.request-feedback').waitFor({ state: 'hidden' }).catch(() => {});
    await mobileTeacher.evaluate(() => window.scrollTo(0, 0));
    await mobileTeacher.waitForTimeout(100);
    await mobileTeacher.screenshot({ path: join(captureDir, name), fullPage: true });
  };
  await login(mobileTeacher, 'a10_session');
  await assertEasyUpBrand(mobileTeacher);
  await mobileTeacher.evaluate(() => navigate('/training/attendance'));
  const mobileCard = mobileTeacher.locator('.attendance-roster-card');
  await mobileTeacher.locator('select[name="attendance_class"]').selectOption(String(classroom.id));
  await mobileTeacher.locator('select[name="attendance_session"]').selectOption(String(assignedSession.id));
  await mobileCard.getByText(student.full_name).waitFor();
  await mobileTeacher.locator('.attendance-history-details summary').click();
  await mobileTeacher.locator('.attendance-log-card').waitFor();
  const mobileLayout = await mobileTeacher.evaluate(() => {
    const table = document.querySelector('.attendance-roster-card .table-wrap table');
    const wrap = table?.parentElement;
    const historyTable = document.querySelector('.attendance-log-card .table-wrap table');
    const historyWrap = historyTable?.parentElement;
    return {
      viewportWidth: innerWidth,
      documentWidth: document.documentElement.scrollWidth,
      tableWidth: table?.getBoundingClientRect().width || 0,
      wrapWidth: wrap?.clientWidth || 0,
      codeWidth: table?.querySelector('tbody td[data-label="Mã học viên"]')?.getBoundingClientRect().width || 0,
      cellLabels: [...(table?.querySelectorAll('tbody tr') || [])].map(row => [...row.querySelectorAll('td')].map(cell => cell.dataset.label)),
      historyTableWidth: historyTable?.getBoundingClientRect().width || 0,
      historyWrapWidth: historyWrap?.clientWidth || 0,
      historyLabels: [...(historyTable?.querySelectorAll('tbody tr:first-child td') || [])].map(cell => cell.dataset.label),
    };
  });
  assert.equal(mobileLayout.viewportWidth, 390, 'mobile screenshot uses a 390px viewport');
  assert.equal(mobileLayout.documentWidth, mobileLayout.viewportWidth, 'attendance view does not overflow the phone page');
  assert.ok(mobileLayout.tableWidth <= mobileLayout.wrapWidth + 1, 'roster fits its visible phone card without hidden table columns');
  assert.ok(mobileLayout.codeWidth > 100, `student codes keep enough width for readable wrapping: ${JSON.stringify(mobileLayout)}`);
  assert.deepEqual(mobileLayout.cellLabels, [
    ['Chọn', 'No.', 'Mã học viên', 'Học viên', 'Trạng thái', 'Bài tập về nhà', 'Điểm danh về', 'Ghi chú', 'Thời gian', 'Thao tác'],
    ['Chọn', 'No.', 'Mã học viên', 'Học viên', 'Trạng thái', 'Bài tập về nhà', 'Điểm danh về', 'Ghi chú', 'Thời gian', 'Thao tác'],
  ], 'each mobile roster field, including selection and row action, has an accessible label');
  assert.ok(mobileLayout.historyTableWidth <= mobileLayout.historyWrapWidth + 1, 'attendance history fits its visible phone card without clipped columns');
  assert.deepEqual(mobileLayout.historyLabels, ['Ngày', 'Lớp', 'Học viên', 'Điểm danh', 'Bài tập về nhà', 'Ghi chú'], 'each stacked history field has a visible label');
  await mobileScreenshot('07-mobile-attendance-roster.png');
  const mobileStudentRow = mobileCard.locator('tbody tr').filter({ hasText: student.full_name });
  await mobileStudentRow.getByRole('button', { name: new RegExp('Sửa điểm danh ' + student.full_name) }).click();
  const mobileDialog = mobileTeacher.getByRole('dialog', { name: 'Điểm danh học viên' });
  await mobileDialog.getByLabel('Đi muộn').check();
  await mobileDialog.getByLabel('Ghi chú điểm danh ' + student.full_name).fill('A10 mobile attendance edit');
  const mobileDialogLayout = await mobileDialog.evaluate(panel => {
    const bounds = panel.getBoundingClientRect();
    return { width: innerWidth, height: innerHeight, left: bounds.left, right: bounds.right, top: bounds.top, bottom: bounds.bottom, scrollHeight: panel.scrollHeight, clientHeight: panel.clientHeight };
  });
  assert.ok(mobileDialogLayout.left >= 0 && mobileDialogLayout.right <= mobileDialogLayout.width,
    `attendance dialog fits the mobile width: ${JSON.stringify(mobileDialogLayout)}`);
  assert.ok(mobileDialogLayout.top >= 0 && mobileDialogLayout.bottom <= mobileDialogLayout.height,
    `attendance dialog stays inside the mobile viewport: ${JSON.stringify(mobileDialogLayout)}`);
  assert.ok(mobileDialogLayout.scrollHeight >= mobileDialogLayout.clientHeight,
    `attendance dialog content remains reachable by scrolling: ${JSON.stringify(mobileDialogLayout)}`);
  await mobileScreenshot('07-mobile-attendance-dialog.png');
  await mobileDialog.getByRole('button', { name: 'Lưu điểm danh' }).click();
  await mobileCard.getByRole('status').filter({ hasText: 'Đã lưu điểm danh cho 1 học viên.' }).waitFor();
  await mobileScreenshot('08-mobile-attendance-saved.png');
  await mobileTeacher.reload();
  await mobileTeacher.locator('#main-view:not([hidden])').waitFor();
  await mobileTeacher.evaluate(() => navigate('/training/attendance'));
  const mobileAfterReload = mobileTeacher.locator('.attendance-roster-card');
  await mobileTeacher.locator('select[name="attendance_class"]').selectOption(String(classroom.id));
  await mobileTeacher.locator('select[name="attendance_session"]').selectOption(String(assignedSession.id));
  const mobileStudentReloaded = mobileAfterReload.locator('tbody tr').filter({ hasText: student.full_name });
  const mobileUnmarkedReloaded = mobileAfterReload.locator('tbody tr').filter({ hasText: unmarkedStudent.full_name });
  await mobileStudentReloaded.waitFor();
  await mobileUnmarkedReloaded.waitFor();
  assert.match(await mobileStudentReloaded.innerText(), /Đi muộn/);
  assert.match(await mobileStudentReloaded.innerText(), /A10 mobile attendance edit/);
  assert.match(await mobileUnmarkedReloaded.innerText(), /Chưa điểm danh/, 'the mobile view also preserves the unmarked state');
  await mobileScreenshot('09-mobile-attendance-reloaded.png');

  const expectedDeniedRequests = failedApiResponses.map(({ status, url }) => {
    const responseUrl = new URL(url);
    const route = responseUrl.searchParams.get('route');
    const sessionDate = responseUrl.searchParams.get('session_date');
    return `${status} ${responseUrl.pathname}${route ? `?route=${route}` : sessionDate ? `?session_date=${sessionDate}` : ''}`;
  }).sort();
  assert.deepEqual(expectedDeniedRequests, [
    `403 /api/classes/${classroom.id}/students?session_date=${outsideDate}`,
    `403 /api/classes/${primaryOnlyClass.id}`,
    `403 /api/classes/${completedClass.id}`,
    '403 /api/screen-specs?route=/crm/potential/index',
    '403 /api/screen-specs?route=/sale/potential/index',
  ].sort(), 'only the intentionally denied teacher business routes and out-of-assignment roster request may fail');
  assert.deepEqual(errors, [], 'unexpected browser errors');
  console.log('PASS A10 teacher class access stays scoped in both directions with Vietnamese recovery; attendance/homework/departure persist; the 390px roster displays and saves every labeled field after reload');
} finally {
  if (browser) await browser.close();
  server.kill('SIGTERM');
  rmSync(dir, { recursive: true, force: true });
}
