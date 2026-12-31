import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import net from 'node:net';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.CENTER_EDU_TEST_BROWSER_MODULE || '/Users/nam/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const appRoot = resolve(process.env.CENTER_EDU_APP_ROOT || process.cwd());
const mode = process.env.CENTER_EDU_ASSESSMENT_MODE || 'after';
const captureDir = resolve(process.env.CENTER_EDU_VISUAL_CAPTURE_DIR || join(appRoot, 'docs/qa/training-assessment-route-fix-20261207', mode));
const dir = mkdtempSync(join(tmpdir(), 'center-edu-assessment-browser-'));
const password = 'assessment-disposable-test-only';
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
const settleMobileSidebar = async page => {
  await page.waitForFunction(() => {
    const sidebar = document.querySelector('#sidebar');
    const toggle = document.querySelector('#sidebar-toggle');
    return sidebar?.classList.contains('collapsed') && toggle?.getAttribute('aria-expanded') === 'false' &&
      sidebar.getBoundingClientRect().right <= 1;
  }, null, { timeout: 2000 });
};
const waitForToastToClose = page => page.waitForFunction(() => !document.querySelector('#toast')?.classList.contains('show'), null, { timeout: 5000 });
let browser;

try {
  for (let attempt = 0; attempt < 100; attempt++) {
    if (server.exitCode !== null) throw new Error(`Disposable server exited: ${serverOutput}`);
    try { if ((await fetch(base)).status === 200) break; } catch { /* startup */ }
    await new Promise(resolveDelay => setTimeout(resolveDelay, 100));
    if (attempt === 99) throw new Error(`Disposable server did not start: ${serverOutput}`);
  }

  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', error => errors.push(`page: ${error.message}`));
  page.on('console', message => { if (message.type() === 'error') errors.push(`console: ${message.text()}`); });
  const onResponse = response => {
    if (response.url().startsWith(base) && response.status() >= 400) errors.push(`http ${response.status()}: ${new URL(response.url()).pathname}`);
  };
  page.on('response', onResponse);
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  await page.locator('[name=login]').fill('admin');
  await page.locator('[name=password]').fill(password);
  await page.locator('button[type=submit]').click();
  await page.locator('#main-view:not([hidden])').waitFor();

  if (mode === 'baseline') {
    for (const [route, name] of [['/training/test', 'test-empty-before.png'], ['/training/homework', 'homework-empty-before.png']]) {
      await page.goto(`${base}${route}`, { waitUntil: 'networkidle' });
      await page.locator('#screen .training-observed-filters').waitFor();
      assert.equal(await page.locator('#screen table').count(), 0, `${route} unexpectedly rendered a data table`);
      assert.equal(await page.locator('#screen button').filter({ hasText: /Tạo bài kiểm tra|Tạo bài tập/ }).count(), 0, `${route} unexpectedly exposed create`);
      await save(page, name);
    }
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({ result: 'PASS baseline reproduced', routes: 2, screenshots: captureDir }));
  } else {
    await page.goto(`${base}/training/test`, { waitUntil: 'networkidle' });
    await page.locator('#test-prerequisite').waitFor();
    assert.equal(await page.locator('#test-prerequisite').innerText(), 'Tạo khóa học trước');
    await page.getByRole('heading', { name: 'Kiểm tra' }).waitFor({ state: 'visible' });
    await save(page, 'test-first-run-prerequisite.png');
    await page.goto(`${base}/training/homework`, { waitUntil: 'networkidle' });
    await page.locator('#homework-prerequisite').waitFor();
    assert.equal(await page.locator('#homework-prerequisite').innerText(), 'Tạo khóa học trước');
    await page.getByRole('heading', { name: 'Bài tập về nhà' }).waitFor({ state: 'visible' });
    await save(page, 'homework-first-run-prerequisite.png');

    await page.locator('#homework-prerequisite').click();
    await page.waitForURL('**/training/course');
    const setup = await page.evaluate(async () => {
      const branch = (await CenterEdu.api('/api/branch-manager/branches', { method: 'POST', body: { code: 'ASSESSMENT-QA', name: 'Chi nhánh kiểm thử bài tập' } })).data;
      const course = (await CenterEdu.api('/api/courses', { method: 'POST', body: { code: 'ASSESSMENT-QA', name: 'Khóa kiểm thử', sessions_count: 4, hours: 6, fee_method: 'BY_COURSE', fee: 0, daily_evaluation: 'Đánh giá hàng ngày' } })).data;
      const student = (await CenterEdu.api('/api/students', { method: 'POST', body: { student_code: 'ASSESSMENT-QA-01', full_name: 'Học viên kiểm thử bài tập', email: 'assessment@example.test', branch_id: branch.id } })).data;
      const classInfo = (await CenterEdu.api('/api/classes/workflow', { method: 'POST', body: {
        branch_id: branch.id, course_id: course.id, code: 'ASSESSMENT-QA-CLASS', name: 'Lớp kiểm thử bài tập',
        start_date: '2027-01-04', weekly_slots: [
          { weekday: 1, start_time: '18:00', end_time: '19:30', room: 'QA-01' },
          { weekday: 3, start_time: '18:00', end_time: '19:30', room: 'QA-01' },
        ], sessions: [], student_ids: [student.id],
      } })).data;
      return { branch, course, student, classroom: classInfo.class };
    });
    assert.ok(setup.classroom?.id);

    await page.goto(`${base}/training/test`, { waitUntil: 'networkidle' });
    await page.locator('#screen table thead').waitFor();
    assert.match(await page.locator('#screen').innerText(), /Chưa có dữ liệu/);
    await save(page, 'test-empty-with-create-action.png');
    await page.setViewportSize({ width: 390, height: 844 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth <= 1), 'test empty screen overflows on mobile');
    await settleMobileSidebar(page);
    await save(page, 'test-empty-mobile.png');
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.locator('#add-test').click();
    const testForm = page.locator('.modal-backdrop').filter({ hasText: 'Tạo bài kiểm tra' });
    await testForm.waitFor();
    await save(page, 'test-create-form.png');
    await page.setViewportSize({ width: 390, height: 844 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth <= 1), 'test create form overflows on mobile');
    await settleMobileSidebar(page);
    await save(page, 'test-create-form-mobile.png');
    await page.setViewportSize({ width: 1440, height: 900 });
    await testForm.locator('[name=class_id]').selectOption(String(setup.classroom.id));
    await testForm.locator('[name=name]').fill('Bài kiểm tra kiểm thử');
    await testForm.locator('[name=test_date]').fill('2027-01-02');
    await testForm.locator('[name=max_score]').fill('10');
    await testForm.locator('.form-actions .primary').click();
    await testForm.waitFor({ state: 'detached' });
    const testRow = page.locator('#screen table tbody tr').filter({ hasText: 'Bài kiểm tra kiểm thử' });
    await testRow.waitFor();
    await waitForToastToClose(page);
    await save(page, 'test-created-row.png');
    await page.reload({ waitUntil: 'networkidle' });
    await page.locator('#screen table tbody tr').filter({ hasText: 'Bài kiểm tra kiểm thử' }).waitFor();
    const testId = await page.evaluate(async () => (await CenterEdu.api('/api/tests')).data.find(row => row.name === 'Bài kiểm tra kiểm thử')?.id);
    assert.ok(testId);
    await page.locator('#test-status-filter').selectOption('OPEN');
    await page.waitForTimeout(220);
    await page.waitForLoadState('networkidle');
    await testRow.waitFor();
    await page.locator('#test-class-filter').selectOption('ASSESSMENT-QA-CLASS');
    await page.waitForTimeout(220);
    await page.waitForLoadState('networkidle');
    await testRow.waitFor();
    await save(page, 'test-filtered-row.png');
    await page.locator(`.test-results[data-id="${testId}"]`).click();
    const results = page.locator('.modal-backdrop').filter({ hasText: 'Bài kiểm tra kiểm thử · kết quả' });
    await results.waitFor();
    await save(page, 'test-results-form.png');
    await page.setViewportSize({ width: 390, height: 844 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth <= 1), 'test result form overflows on mobile');
    await settleMobileSidebar(page);
    await save(page, 'test-results-form-mobile.png');
    await page.setViewportSize({ width: 1440, height: 900 });
    await results.locator(`[name="score_${setup.student.id}"]`).fill('8.5');
    await results.locator(`[name="note_${setup.student.id}"]`).fill('Đã chấm kiểm thử');
    await results.locator('.form-actions .primary').click();
    await results.waitFor({ state: 'detached' });
    const savedScore = await page.evaluate(async testId => (await CenterEdu.api(`/api/tests/${testId}/results`)).data.results[0]?.score, testId);
    assert.equal(savedScore, 8.5);
    await page.locator('#screen table tbody tr').filter({ hasText: 'Bài kiểm tra kiểm thử' }).waitFor();
    await waitForToastToClose(page);
    await save(page, 'test-results-saved.png');

    await page.goto(`${base}/training/homework`, { waitUntil: 'networkidle' });
    await page.getByRole('tab', { name: 'Quản lý bài tập' }).click();
    await page.locator('#add-homework').click();
    const homeworkForm = page.locator('.modal-backdrop').filter({ hasText: 'Tạo bài tập' });
    await homeworkForm.waitFor();
    await save(page, 'homework-create-form.png');
    await page.setViewportSize({ width: 390, height: 844 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth <= 1), 'homework create form overflows on mobile');
    await settleMobileSidebar(page);
    await save(page, 'homework-create-form-mobile.png');
    await page.setViewportSize({ width: 1440, height: 900 });
    await homeworkForm.locator('[name=class_id]').selectOption(String(setup.classroom.id));
    await homeworkForm.locator('[name=title]').fill('Bài tập kiểm thử');
    await homeworkForm.locator('[name=due_date]').fill('2027-01-08');
    await homeworkForm.locator('[name=status]').selectOption('OPEN');
    await homeworkForm.locator('[name=description]').fill('Mô tả bài tập kiểm thử');
    await homeworkForm.locator('.form-actions .primary').click();
    await homeworkForm.waitFor({ state: 'detached' });
    await page.locator('#screen table tbody tr').filter({ hasText: 'Bài tập kiểm thử' }).waitFor();
    await waitForToastToClose(page);
    await save(page, 'homework-created-row.png');
    await page.reload({ waitUntil: 'networkidle' });
    await page.getByRole('tab', { name: 'Quản lý bài tập' }).click();
    const homeworkRow = page.locator('#screen table tbody tr').filter({ hasText: 'Bài tập kiểm thử' });
    await homeworkRow.waitFor();
    await page.locator('#homework-status-filter').selectOption('OPEN');
    await page.waitForTimeout(200);
    await page.waitForLoadState('networkidle');
    await homeworkRow.waitFor();
    await save(page, 'homework-filtered-row.png');

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    assert.ok(overflow <= 1, `horizontal overflow ${overflow}px`);
    assert.deepEqual(errors, []);

    page.off('response', onResponse);
    const homeworkFailure = '**/api/homework';
    await page.route(homeworkFailure, route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: false, error: { code: 'QA_FAILURE', message: 'temporary test failure' } }) }));
    await page.goto(`${base}/training/homework`, { waitUntil: 'networkidle' });
    await page.getByRole('tab', { name: 'Quản lý bài tập' }).click();
    await page.locator('#homework-assignment-retry').waitFor();
    await page.getByRole('alert').getByText('Không thể tải danh sách bài tập.').waitFor();
    await save(page, 'homework-load-error-retry.png');
    await page.unroute(homeworkFailure);
    await page.locator('#homework-assignment-retry').click();
    await page.locator('#add-homework').waitFor();
    page.on('response', onResponse);
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({ result: 'PASS', class: setup.classroom.code, testId, savedScore, homework: 'created and persisted', screenshots: captureDir }));
  }
} finally {
  if (browser) await browser.close();
  server.kill('SIGTERM');
  rmSync(dir, { recursive: true, force: true });
}
