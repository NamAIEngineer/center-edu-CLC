import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import net from 'node:net';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.CENTER_EDU_TEST_BROWSER_MODULE || '/Users/nam/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const appRoot = resolve(process.env.CENTER_EDU_APP_ROOT || process.cwd());
const captureDir = resolve(process.env.CENTER_EDU_VISUAL_CAPTURE_DIR || join(appRoot, 'docs/qa/homework-session-check-20261208/screenshots'));
const dir = mkdtempSync(join(tmpdir(), 'center-edu-homework-browser-'));
const password = 'homework-disposable-test-only';
const probe = net.createServer();
await new Promise(resolveListen => probe.listen(0, '127.0.0.1', resolveListen));
const port = probe.address().port;
await new Promise(resolveClose => probe.close(resolveClose));
const base = `http://127.0.0.1:${port}`;
const server = spawn('python3', [join(appRoot, 'app.py'), '--host', '127.0.0.1', '--port', String(port), '--db', join(dir, 'test.sqlite3'), '--production-bootstrap'], {
  cwd: appRoot,
  env: { ...process.env, CENTER_EDU_ADMIN_PASSWORD: password },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let serverOutput = '';
server.stdout.on('data', chunk => { serverOutput += String(chunk); });
server.stderr.on('data', chunk => { serverOutput += String(chunk); });
const save = async (page, name) => {
  mkdirSync(captureDir, { recursive: true });
  await page.screenshot({ path: join(captureDir, name), fullPage: true });
};
const waitForRequestsToSettle = async page => {
  await page.locator('#request-feedback').waitFor({ state: 'hidden' });
  await page.waitForFunction(() => {
    const toast = document.querySelector('#toast');
    return !toast || (!toast.classList.contains('show') && Number(getComputedStyle(toast).opacity) === 0);
  });
};
let browser;

try {
  for (let attempt = 0; attempt < 100; attempt++) {
    if (server.exitCode !== null) throw new Error(`Disposable server exited: ${serverOutput}`);
    try { if ((await fetch(base)).status === 200) break; } catch { /* startup */ }
    await new Promise(resolveDelay => setTimeout(resolveDelay, 100));
    if (attempt === 99) throw new Error(`Disposable server did not start: ${serverOutput}`);
  }

  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', error => errors.push(`page: ${error.message}`));
  page.on('console', message => { if (message.type() === 'error') errors.push(`console: ${message.text()}`); });
  page.on('response', response => {
    if (response.url().startsWith(base) && response.url().includes('/api/') && response.status() >= 400) {
      errors.push(`http ${response.status()}: ${new URL(response.url()).pathname}`);
    }
  });
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  await page.locator('[name=login]').fill('admin');
  await page.locator('[name=password]').fill(password);
  await page.locator('button[type=submit]').click();
  await page.locator('#main-view:not([hidden])').waitFor();

  const api = (path, options = {}) => page.evaluate(({ path, options }) => CenterEdu.api(path, options), { path, options });
  const branch = (await api('/api/branch-manager/branches', { method: 'POST', body: {
    code: 'HOMEWORK-QA', name: 'Homework QA',
  } })).data;
  const course = (await api('/api/courses', { method: 'POST', body: {
    code: 'HOMEWORK-QA', name: 'Khóa kiểm thử bài tập', sessions_count: 4, hours: 6,
    daily_evaluation: 'Bài đánh giá QA',
  } })).data;
  await api(`/api/courses/${course.id}/syllabus/sessions`, { method: 'POST', body: {
    session_number: 1, title: 'Present Simple', content: 'Review the lesson',
  } });
  const lessonHomework = 'Bài tập lấy từ giáo án đã lưu của buổi 1.';
  await api(`/api/courses/${course.id}/lectures`, { method: 'POST', body: {
    session_number: 1, title: 'Giáo án buổi 1', homework: lessonHomework,
  } });
  const student = (await api('/api/students', { method: 'POST', body: {
    student_code: 'HOMEWORK-QA-01', full_name: 'Học viên kiểm thử bài tập',
    email: 'homework-qa@example.test', branch_id: branch.id,
  } })).data;
  const classroom = (await api('/api/classes', { method: 'POST', body: {
    course_id: course.id, code: 'HOMEWORK-QA-CLASS', name: 'Lớp kiểm thử bài tập', status: 'OPEN',
  } })).data;
  await api(`/api/classes/${classroom.id}/enrollments`, { method: 'POST', body: { student_id: student.id } });
  const session = (await api('/api/timetable', { method: 'POST', body: {
    class_id: classroom.id, session_date: '2099-10-01',
    start_time: '18:00', end_time: '19:30', room: 'QA-01',
  } })).data;
  assert.ok(session.id, 'QA session was created on the disposable database');
  const emptyHomeworkSession = (await api('/api/timetable', { method: 'POST', body: {
    class_id: classroom.id, session_date: '2099-10-08',
    start_time: '18:00', end_time: '19:30', room: 'QA-01',
  } })).data;
  assert.ok(emptyHomeworkSession.id, 'QA session without lesson homework was created');

  await page.goto(`${base}/training/homework`, { waitUntil: 'networkidle' });
  await page.getByRole('tab', { name: 'Bài tập theo buổi' }).waitFor();
  assert.equal(await page.locator('#breadcrumb .breadcrumb-current').innerText(), 'Bài tập về nhà');
  await page.locator('#homework-session-class').selectOption(String(classroom.id));
  await page.locator('#homework-session-select').selectOption(String(session.id));
  await page.locator('.homework-submission-table tbody tr').waitFor();
  assert.equal(await page.locator('.homework-submission-table tbody tr').count(), 1);
  assert.equal(await page.locator('#homework-session-select').inputValue(), String(session.id));
  assert.ok((await page.locator('.homework-submission-table').innerText()).includes(lessonHomework),
    'the saved lesson-plan homework must appear in the session roster');
  await page.reload({ waitUntil: 'networkidle' });
  await page.getByRole('tab', { name: 'Bài tập theo buổi' }).waitFor();
  await page.locator('#homework-session-class').selectOption(String(classroom.id));
  await page.locator('#homework-session-select').selectOption(String(session.id));
  await page.locator('.homework-submission-table tbody tr').waitFor();
  assert.ok((await page.locator('.homework-submission-table').innerText()).includes(lessonHomework),
    'the saved lesson-plan homework must remain visible after reload');
  await waitForRequestsToSettle(page);
  await save(page, 'homework-session-roster-with-plan.png');
  await page.locator('#homework-session-select').selectOption(String(emptyHomeworkSession.id));
  await page.getByText('Chưa nhập nội dung bài tập cho buổi này').waitFor();
  await save(page, 'homework-session-empty-content.png');
  await page.locator('#homework-session-select').selectOption(String(session.id));
  await page.getByText(lessonHomework).waitFor();

  await page.locator('#homework-student-search').fill('NO-MATCH-HOMEWORK-ROW');
  await page.getByText('Không có học viên khớp với bộ lọc của buổi học này.').waitFor();
  await save(page, 'homework-session-filtered-empty.png');
  await page.locator('#homework-student-search').fill('HOMEWORK-QA-01');
  await page.locator('.homework-submission-table tbody tr').waitFor();
  assert.equal(await page.locator('.homework-submission-table tbody tr').count(), 1);
  await waitForRequestsToSettle(page);

  await page.locator('.homework-comment').click();
  await page.getByRole('dialog', { name: /Trao đổi bài tập/ }).waitFor();
  await waitForRequestsToSettle(page);
  await save(page, 'homework-comment-empty.png');
  await page.locator('#homework-comment-body').fill('Nhớ xem lại phần từ vựng của buổi học.');
  await page.getByRole('button', { name: 'Gửi bình luận' }).click();
  await page.getByText('Nhớ xem lại phần từ vựng của buổi học.').waitFor();
  assert.equal((await api(`/api/homework/comments?session_id=${session.id}&student_id=${student.id}`)).data.length, 1);
  await waitForRequestsToSettle(page);
  await save(page, 'homework-comment-saved.png');
  await page.getByRole('button', { name: 'Đóng' }).click();

  await page.getByRole('tab', { name: 'Quản lý bài tập' }).click();
  await page.getByRole('button', { name: 'Tạo bài tập' }).waitFor();
  await page.getByRole('button', { name: 'Tạo bài tập' }).click();
  const assignmentDialog = page.locator('.modal-backdrop .modal').last();
  await assignmentDialog.getByRole('heading', { name: 'Tạo bài tập' }).waitFor();
  await assignmentDialog.locator('[name=class_id]').selectOption(String(classroom.id));
  await assignmentDialog.locator('[name=title]').fill('Bài tập kiểm thử giao diện');
  await assignmentDialog.locator('[name=due_date]').fill('01/10/2099');
  await waitForRequestsToSettle(page);
  await save(page, 'homework-assignment-create-form.png');
  await assignmentDialog.getByRole('button', { name: 'Lưu' }).click();
  await page.getByText('Đã tạo bài tập').waitFor();
  await page.getByText('Bài tập kiểm thử giao diện').waitFor();
  assert.ok((await api(`/api/homework?class=HOMEWORK-QA-CLASS`)).data.some(row => row.title === 'Bài tập kiểm thử giao diện'));
  await waitForRequestsToSettle(page);
  await save(page, 'homework-assignment-created.png');

  await page.getByRole('tab', { name: 'Bài tập theo buổi' }).click();
  await page.waitForTimeout(2700);
  assert.equal(await page.locator('.homework-scroll-hint').isVisible(), false, 'the mobile scroll hint should stay out of the desktop layout');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('.homework-submission-table').waitFor();
  await page.waitForTimeout(250);
  const overflow = await page.evaluate(() => {
    const wrapper = document.querySelector('.homework-table-wrap');
    const hint = document.querySelector('.homework-scroll-hint');
    const hintStyle = hint && getComputedStyle(hint);
    return {
      body: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      table: wrapper.scrollWidth - wrapper.clientWidth,
      role: wrapper.getAttribute('role'),
      label: wrapper.getAttribute('aria-label'),
      tabIndex: wrapper.tabIndex,
      hintVisible: Boolean(hint && hintStyle.display !== 'none' && hintStyle.visibility !== 'hidden'),
      hintText: hint?.innerText || '',
    };
  });
  assert.equal(overflow.body, 0, 'the homework page should not cause viewport horizontal overflow');
  assert.ok(overflow.table > 0, 'the wide roster should scroll inside its table container on mobile');
  assert.equal(overflow.role, 'region', 'screen readers should identify the homework table scroll region');
  assert.equal(overflow.tabIndex, 0, 'keyboard users should be able to focus the homework table scroll region');
  assert.match(overflow.label, /cuộn ngang để xem đầy đủ thông tin/);
  assert.equal(overflow.hintVisible, true, 'mobile users need a visible hint for the horizontally scrollable table');
  assert.match(overflow.hintText, /Vuốt ngang bảng/);
  await save(page, 'homework-session-mobile.png');
  const tableWrap = page.locator('.homework-table-wrap');
  await tableWrap.evaluate(node => { node.scrollLeft = 0; });
  await tableWrap.focus();
  await page.keyboard.press('ArrowRight');
  assert.ok(await tableWrap.evaluate(node => node.scrollLeft > 0), 'the focused homework table should scroll horizontally by keyboard');
  await save(page, 'homework-session-mobile-keyboard-scrolled.png');
  await page.keyboard.press('ArrowLeft');
  assert.equal(await tableWrap.evaluate(node => node.scrollLeft), 0, 'the focused homework table should scroll back to its first columns by keyboard');

  execFileSync('python3', ['-c', `
import sys
from pathlib import Path
from app import connect, password_hash
db = connect(Path(sys.argv[1]))
db.execute("INSERT INTO users(username,email,full_name,password_hash,role) VALUES(?,?,?,?, 'STUDENT')", (sys.argv[2], sys.argv[2] + '@example.test', sys.argv[3], password_hash(sys.argv[4])))
user_id = db.execute("SELECT last_insert_rowid()").fetchone()[0]
db.execute("UPDATE students SET user_id=? WHERE id=?", (user_id, int(sys.argv[5])))
db.commit()
db.close()
`, join(dir, 'test.sqlite3'), 'homework_student', 'Học viên kiểm thử bài tập', password, String(student.id)], { cwd: appRoot, stdio: 'pipe' });
  const learner = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  learner.setDefaultTimeout(10000);
  learner.on('pageerror', error => errors.push(`student page: ${error.message}`));
  learner.on('response', response => {
    if (response.url().startsWith(base) && response.url().includes('/api/') && response.status() >= 400) {
      errors.push(`student http ${response.status()}: ${new URL(response.url()).pathname}`);
    }
  });
  await learner.goto(base, { waitUntil: 'domcontentloaded' });
  await learner.locator('[name=login]').fill('homework_student');
  await learner.locator('[name=password]').fill(password);
  await learner.locator('button[type=submit]').click();
  await learner.locator('#main-view:not([hidden])').waitFor();
  await learner.goto(`${base}/training/homework`, { waitUntil: 'networkidle' });
  await learner.locator('#homework-session-class').selectOption(String(classroom.id));
  await learner.locator('#homework-session-select').selectOption(String(session.id));
  await learner.locator('.homework-submission-table tbody tr').waitFor();
  assert.equal(await learner.locator('.homework-submission-table tbody tr').count(), 1, 'student sees only their own row');
  assert.equal(await learner.locator('.homework-score-input').count(), 0, 'student cannot score submissions');
  await waitForRequestsToSettle(learner);
  await save(learner, 'homework-student-before-submit.png');
  await learner.locator('.homework-submit').click();
  const submissionDialog = learner.getByRole('dialog', { name: 'Nộp bài tập' });
  await submissionDialog.waitFor();
  await submissionDialog.locator('#homework-answer').fill('Câu trả lời của học viên QA.');
  await submissionDialog.locator('#homework-upload').setInputFiles({
    name: 'homework-answer.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\\nQA homework upload'),
  });
  await waitForRequestsToSettle(learner);
  await save(learner, 'homework-student-submit-form.png');
  await submissionDialog.getByRole('button', { name: 'Nộp bài' }).click();
  await learner.getByText('Đã nộp bài').waitFor();
  assert.equal(await learner.locator('.homework-submission-table tbody tr').count(), 1);
  assert.match(await learner.locator('.homework-submission-table').innerText(), /Câu trả lời của học viên QA/);
  assert.equal(await learner.locator('.homework-submit').innerText(), 'Cập nhật bài');
  await waitForRequestsToSettle(learner);
  await save(learner, 'homework-student-submitted.png');

  await learner.locator('.homework-submit').click();
  const updateDialog = learner.getByRole('dialog', { name: 'Cập nhật bài tập' });
  await updateDialog.waitFor();
  await updateDialog.locator('#homework-answer').fill('Câu trả lời đã cập nhật; giữ nguyên tệp PDF.');
  assert.equal(await updateDialog.locator('.homework-clear-file input').isChecked(), false);
  await waitForRequestsToSettle(learner);
  await save(learner, 'homework-student-update-form.png');
  const updateResponsePromise = learner.waitForResponse(response => {
    const request = response.request();
    return new URL(response.url()).pathname === '/api/homework/submit' && request.method() === 'POST';
  });
  await updateDialog.getByRole('button', { name: 'Lưu cập nhật' }).click();
  const updateResponse = await updateResponsePromise;
  assert.equal(updateResponse.status(), 200, await updateResponse.text());
  await learner.waitForFunction(() => document.querySelector('.homework-answer-cell')?.textContent.includes('Câu trả lời đã cập nhật; giữ nguyên tệp PDF.'));
  assert.match(await learner.locator('.homework-submission-table').innerText(), /Câu trả lời đã cập nhật; giữ nguyên tệp PDF/);
  assert.equal(await learner.locator('.homework-attachment').innerText(), 'homework-answer.pdf');
  const updatedSubmission = (await api(`/api/homework/submissions?session_id=${session.id}&submission_status=SUBMITTED`)).data[0];
  assert.equal(updatedSubmission.answer, 'Câu trả lời đã cập nhật; giữ nguyên tệp PDF.');
  assert.equal(updatedSubmission.attachment_name, 'homework-answer.pdf');
  await waitForRequestsToSettle(learner);
  await save(learner, 'homework-student-updated.png');

  const [download] = await Promise.all([
    learner.waitForEvent('download'),
    learner.locator('.homework-attachment').click(),
  ]);
  assert.equal(download.suggestedFilename(), 'homework-answer.pdf');
  await waitForRequestsToSettle(learner);

  await page.setViewportSize({ width: 1440, height: 960 });
  await page.goto(`${base}/training/homework`, { waitUntil: 'networkidle' });
  await page.locator('#homework-session-class').selectOption(String(classroom.id));
  await page.locator('#homework-session-select').selectOption(String(session.id));
  await page.locator('.homework-submission-table tbody tr').waitFor();
  await page.locator('.homework-score-input').fill('8.5');
  await page.locator('.homework-score-save').click();
  await page.getByText('Đã lưu điểm').waitFor();
  await page.locator('.homework-score-input').waitFor();
  assert.equal(await page.locator('.homework-score-input').inputValue(), '8.5');
  await waitForRequestsToSettle(page);
  await save(page, 'homework-session-scored.png');

  await learner.goto(`${base}/training/homework`, { waitUntil: 'networkidle' });
  await learner.locator('#homework-session-class').selectOption(String(classroom.id));
  await learner.locator('#homework-session-select').selectOption(String(session.id));
  await learner.locator('.homework-submission-table tbody tr').waitFor();
  assert.equal(await learner.locator('.homework-score-input').count(), 0);
  assert.match(await learner.locator('.homework-submission-table').innerText(), /8\.5/);
  await waitForRequestsToSettle(learner);
  await save(learner, 'homework-student-score-after-teacher-review.png');

  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ result: 'PASS', session: 'class -> lesson -> roster -> score -> comment', student: 'scope -> submit -> upload -> download', assignment: 'create -> reload persistence', mobileOverflow: overflow, screenshots: captureDir }));
} finally {
  if (browser) await browser.close();
  server.kill('SIGTERM');
  await new Promise(resolveStop => {
    if (server.exitCode !== null) return resolveStop();
    server.once('exit', resolveStop);
    setTimeout(resolveStop, 2000).unref();
  });
  rmSync(dir, { recursive: true, force: true });
}
