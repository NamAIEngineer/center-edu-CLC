import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import net from 'node:net';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.CENTER_EDU_TEST_BROWSER_MODULE || '/Users/nam/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const root = process.cwd();
const dir = mkdtempSync(join(tmpdir(), 'center-edu-timetable-matrix-'));
const password = 'timetable-matrix-disposable-test';
const probe = net.createServer();
await new Promise(resolve => probe.listen(0, '127.0.0.1', resolve));
const port = probe.address().port;
await new Promise(resolve => probe.close(resolve));
const base = `http://127.0.0.1:${port}`;
const server = spawn('python3', ['app.py', '--host', '127.0.0.1', '--port', String(port), '--db', join(dir, 'test.sqlite3')], {
  cwd: root, env: { ...process.env, CENTER_EDU_DEMO_PASSWORD: password }, stdio: ['ignore', 'pipe', 'pipe'],
});
let serverOutput = '';
server.stdout.on('data', chunk => { serverOutput += String(chunk); });
server.stderr.on('data', chunk => { serverOutput += String(chunk); });
let browser;
const captureDir = process.env.CENTER_EDU_VISUAL_CAPTURE_DIR || '';

async function waitForServer() {
  for (let attempt = 0; attempt < 80; attempt++) {
    if (server.exitCode !== null) throw new Error(`Server exited: ${serverOutput}`);
    try { if ((await fetch(base)).status === 200) return; } catch { /* startup */ }
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error(`Server did not start: ${serverOutput}`);
}

async function capture(page, filename) {
  if (!captureDir) return;
  await page.locator('#request-feedback').waitFor({ state: 'hidden' });
  mkdirSync(captureDir, { recursive: true });
  await page.screenshot({ path: join(captureDir, filename), fullPage: true });
}

function isoDay(offset) {
  const date = new Date();
  date.setHours(12, 0, 0, 0);
  date.setDate(date.getDate() - ((date.getDay() + 6) % 7) + offset);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

try {
  await waitForServer();
  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await page.goto(base);
  await page.locator('[name=login]').fill('admin');
  await page.locator('[name=password]').fill(password);
  await page.locator('button[type=submit]').click();
  await page.locator('#main-view:not([hidden])').waitFor();

  const records = await page.evaluate(async ({ suffix, monday, wednesday, nextMonday }) => {
    const branch = (await api('/api/branch-manager/branches', { method: 'POST', body: { code: `TM-BRANCH-${suffix}`, name: `QA Branch ${suffix}` } })).data;
    const teacher = (await api('/api/teachers', { method: 'POST', body: {
      full_name: `QA Teacher ${suffix}`, username: `tm_teacher_${suffix}`, email: `tm_teacher_${suffix}@example.test`, password: 'Timetable_Teacher_123!', branch_id: branch.id,
    } })).data;
    const courseA = (await api('/api/courses', { method: 'POST', body: { code: `TM-COURSE-A-${suffix}`, name: `QA Course A ${suffix}`, sessions_count: 8, daily_evaluation: `QA Daily Evaluation A ${suffix}` } })).data;
    const courseB = (await api('/api/courses', { method: 'POST', body: { code: `TM-COURSE-B-${suffix}`, name: `QA Course B ${suffix}`, sessions_count: 8, daily_evaluation: `QA Daily Evaluation B ${suffix}` } })).data;
    const roomA = (await api('/api/classrooms', { method: 'POST', body: { code: `TM-A-${suffix}`, name: `QA Room A ${suffix}` } })).data;
    const roomB = (await api('/api/classrooms', { method: 'POST', body: { code: `TM-B-${suffix}`, name: `QA Room B ${suffix}` } })).data;
    const classA = (await api('/api/classes', { method: 'POST', body: { course_id: courseA.id, code: `TM-CLASS-A-${suffix}`, name: `QA Class A ${suffix}`, teacher_id: teacher.id, branch_id: branch.id, status: 'OPEN' } })).data;
    const classB = (await api('/api/classes', { method: 'POST', body: { course_id: courseB.id, code: `TM-CLASS-B-${suffix}`, name: `QA Class B ${suffix}`, branch_id: branch.id, status: 'OPEN' } })).data;
    await api('/api/timetable', { method: 'POST', body: { class_id: classA.id, session_date: monday, start_time: '18:30', end_time: '20:00', classroom_id: roomA.id, room: roomA.name } });
    await api('/api/timetable', { method: 'POST', body: { class_id: classA.id, session_date: wednesday, start_time: '18:30', end_time: '20:00', classroom_id: roomA.id, room: roomA.name } });
    await api('/api/timetable', { method: 'POST', body: { class_id: classB.id, session_date: monday, start_time: '17:00', end_time: '18:00', classroom_id: roomB.id, room: roomB.name } });
    await api('/api/timetable', { method: 'POST', body: { class_id: classA.id, session_date: nextMonday, start_time: '18:30', end_time: '20:00', classroom_id: roomA.id, room: roomA.name } });
    return { roomA: roomA.name, roomB: roomB.name, classA: classA.code, classB: classB.code, teacher: teacher.full_name, courseA: courseA.name, courseB: courseB.name };
  }, { suffix: String(Date.now()), monday: isoDay(0), wednesday: isoDay(2), nextMonday: isoDay(7) });

  await page.evaluate(() => navigate('/training/timetable'));
  const matrix = page.locator('#screen .timetable-matrix-card');
  await matrix.waitFor();
  const day = page.locator('#screen select[name=day]');
  assert.equal(await day.count(), 1, 'weekday filter is a dropdown like the reference');
  assert.equal(await day.evaluate(select => select.multiple), true, 'weekday filter accepts multiple days');
  assert.deepEqual(await day.locator('option').allTextContents(), ['Chọn thứ', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'Chủ nhật']);
  const headers = await matrix.locator('thead th').allTextContents();
  assert.ok(headers.includes(records.roomA) && headers.includes(records.roomB), 'both persisted QA rooms have independent columns');
  assert.ok(await matrix.locator('thead th').count() >= 4, 'matrix has date/time and persisted room columns');
  assert.equal(await matrix.locator('.timetable-matrix-session').count(), 3);
  assert.ok((await matrix.innerText()).includes(records.classA));
  assert.ok((await matrix.innerText()).includes(records.classB));
  await capture(page, '01-week-matrix.png');

  const week = page.locator('#screen select[name=week]');
  const weekOptions = await week.locator('option').evaluateAll(items => items.map(option => ({ value: option.value, label: option.textContent })));
  const weekLabel = date => `${date.slice(8, 10)}/${date.slice(5, 7)}`;
  const currentWeek = weekOptions.find(option => option.label.includes(weekLabel(isoDay(0))));
  const nextWeek = weekOptions.find(option => option.label.includes(weekLabel(isoDay(7))));
  assert.ok(currentWeek && nextWeek, 'week choices include both fixture weeks');
  await week.selectOption(nextWeek.value);
  await page.waitForFunction(() => document.querySelectorAll('#screen .timetable-matrix-session').length === 1);
  assert.equal(await matrix.locator('.timetable-matrix-session strong').innerText(), records.classA);
  await capture(page, '05-week-filter.png');
  await week.selectOption(currentWeek.value);
  await page.waitForFunction(() => document.querySelectorAll('#screen .timetable-matrix-session').length === 3);

  const dayToggle = page.getByRole('button', { name: 'Chọn thứ' });
  await dayToggle.click();
  await page.getByRole('checkbox', { name: 'Thứ 2', exact: true }).check();
  await page.getByRole('checkbox', { name: 'Thứ 4', exact: true }).check();
  await page.waitForFunction(() => document.querySelectorAll('#screen .timetable-matrix-session').length === 3);
  assert.equal(await matrix.locator('.timetable-matrix-session').count(), 3, 'multiple weekdays combine with OR semantics');
  await page.keyboard.press('Escape');
  assert.equal(await dayToggle.getAttribute('aria-expanded'), 'false', 'Escape closes the weekday menu');
  assert.equal(await dayToggle.evaluate(button => button === document.activeElement), true, 'Escape restores focus to the weekday control');
  assert.equal(await matrix.locator('tbody th[scope=row]').first().innerText(), 'Thứ 2\n' + isoDay(0).split('-').reverse().join('/'));
  await capture(page, '02-multiple-weekdays.png');

  const room = page.locator('#screen select[name=room]');
  assert.equal(await room.evaluate(select => select.multiple), true, 'room filter accepts multiple rooms');
  const roomOption = await room.locator('option').evaluateAll((options, name) => options.find(option => option.textContent.includes(name))?.value, records.roomB);
  assert.ok(roomOption, 'synthetic room is present in the dropdown');
  const roomAToggle = page.getByRole('button', { name: 'Chọn phòng học' });
  await roomAToggle.click();
  await page.getByRole('checkbox', { name: new RegExp(records.roomA) }).check();
  await page.getByRole('checkbox', { name: new RegExp(records.roomB) }).check();
  await page.waitForFunction(() => document.querySelectorAll('#screen .timetable-matrix-session').length === 3);
  assert.equal(await matrix.locator('.timetable-matrix-session').count(), 3, 'multiple rooms combine with OR semantics');
  await page.getByRole('checkbox', { name: new RegExp(records.roomA) }).uncheck();
  await page.waitForFunction(() => document.querySelectorAll('#screen .timetable-matrix-session').length === 1);
  assert.equal(await matrix.locator('.timetable-matrix-session strong').innerText(), records.classB);
  await capture(page, '03-weekday-and-room-filter.png');

  await page.reload();
  await matrix.waitFor();
  await page.waitForFunction(() => document.querySelectorAll('#screen .timetable-matrix-session').length === 3);
  const teacher = page.locator('#screen select[name=teacher]');
  await teacher.selectOption({ label: records.teacher });
  await page.waitForFunction(() => document.querySelectorAll('#screen .timetable-matrix-session').length === 2);
  assert.deepEqual((await matrix.locator('.timetable-matrix-session strong').allTextContents()).sort(), [records.classA, records.classA].sort());
  await capture(page, '06-teacher-filter.png');

  await teacher.selectOption('');
  const course = page.locator('#screen select[name=course]');
  await course.selectOption({ label: records.courseA });
  await page.waitForFunction(() => document.querySelectorAll('#screen .timetable-matrix-session').length === 2);
  assert.ok((await matrix.innerText()).includes(records.classA));
  assert.equal((await matrix.innerText()).includes(records.classB), false);
  await course.selectOption('');
  const classCode = page.locator('#screen select[name=class_code]');
  await classCode.selectOption({ label: records.classB });
  await page.waitForFunction(() => document.querySelectorAll('#screen .timetable-matrix-session').length === 1);
  assert.equal(await matrix.locator('.timetable-matrix-session strong').innerText(), records.classB);
  await capture(page, '07-course-class-filters.png');

  await classCode.selectOption('');
  const sessionNumber = page.locator('#screen input[name=session_number]');
  await sessionNumber.fill('2');
  await sessionNumber.press('Enter');
  await page.waitForFunction(() => document.querySelectorAll('#screen .timetable-matrix-session').length === 1);
  assert.equal(await matrix.locator('.timetable-matrix-session strong').innerText(), records.classA);
  const timeFrom = page.locator('#screen input[name=time_from]');
  const timeTo = page.locator('#screen input[name=time_to]');
  await sessionNumber.fill('');
  await timeFrom.fill('18:00');
  await timeFrom.press('Enter');
  await page.waitForFunction(() => document.querySelectorAll('#screen .timetable-matrix-session').length === 2);
  await timeFrom.fill('');
  await timeTo.fill('18:00');
  await timeTo.press('Enter');
  await page.waitForFunction(() => document.querySelectorAll('#screen .timetable-matrix-session').length === 1);
  assert.equal(await matrix.locator('.timetable-matrix-session strong').innerText(), records.classB);
  await capture(page, '08-time-and-session-filters.png');

  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Excel' }).click();
  const download = await downloadPromise;
  assert.equal(download.suggestedFilename(), 'timetable.csv');

  await page.setViewportSize({ width: 390, height: 844 });
  const menuToggle = page.locator('#sidebar-toggle');
  const sidebar = page.locator('#sidebar');
  await page.waitForTimeout(250);
  if (await menuToggle.isVisible() && !(await sidebar.evaluate(element => element.classList.contains('collapsed')))) {
    await menuToggle.click();
  }
  await page.waitForFunction(() => {
    const element = document.querySelector('#sidebar');
    return element.classList.contains('collapsed') && element.getBoundingClientRect().right <= 0;
  });
  const mobile = await page.evaluate(() => ({ overflow: document.documentElement.scrollWidth > innerWidth, tableOverflowsInsideCard: document.querySelector('#screen .table-wrap')?.scrollWidth > document.querySelector('#screen .table-wrap')?.clientWidth, sidebarVisible: document.querySelector('#sidebar').getBoundingClientRect().right > 0 }));
  assert.equal(mobile.overflow, false, 'matrix scrolls within its container on mobile');
  assert.equal(mobile.tableOverflowsInsideCard, true, 'room matrix remains horizontally scrollable inside its table card');
  assert.equal(mobile.sidebarVisible, false, 'mobile navigation drawer is closed in the capture');
  await capture(page, '04-mobile-matrix.png');
  assert.deepEqual(errors, [], `browser errors: ${errors.join(' | ')}`);
  console.log('PASS timetable matrix: week/teacher/course/class/session/time filters, multi-day/room filters, CSV, mobile containment');
} finally {
  if (browser) await browser.close();
  server.kill('SIGTERM');
  await new Promise(resolve => server.once('exit', resolve));
  rmSync(dir, { recursive: true, force: true });
}
