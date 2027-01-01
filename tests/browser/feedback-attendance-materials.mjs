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
const dir = mkdtempSync(join(tmpdir(), 'center-edu-feedback-a4-browser-'));
const password = 'feedback-a4-disposable-test';
const probe = net.createServer();
await new Promise((resolve) => probe.listen(0, '127.0.0.1', resolve));
const port = probe.address().port;
await new Promise((resolve) => probe.close(resolve));
const server = spawn('python3', ['app.py', '--host', '127.0.0.1', '--port', String(port), '--db', join(dir, 'test.sqlite3')], {
  cwd: root, env: { ...process.env, CENTER_EDU_DEMO_PASSWORD: password }, stdio: ['ignore', 'pipe', 'pipe'],
});
let serverOutput = '';
server.stdout.on('data', (chunk) => { serverOutput += String(chunk); });
server.stderr.on('data', (chunk) => { serverOutput += String(chunk); });
const base = `http://127.0.0.1:${port}`;
async function waitForServer() {
  for (let attempt = 0; attempt < 80; attempt++) {
    if (server.exitCode !== null) throw new Error(`Server exited: ${serverOutput}`);
    try { const response = await fetch(base); if (response.status === 200) return; } catch { /* startup */ }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`Server did not start: ${serverOutput}`);
}
let browser;
try {
  await waitForServer();
  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.setDefaultTimeout(10000);
  const errors = [];
  const capture = async name => {
    if (!process.env.CENTER_EDU_VISUAL_CAPTURE_DIR) return;
    await page.waitForFunction(() => document.querySelector('#request-feedback')?.hidden === true, null, { timeout: 8000 });
    await page.waitForTimeout(280);
    await page.waitForFunction(() => {
      const screen = document.querySelector('#screen');
      return !screen || (!screen.classList.contains('route-content-enter')
        && screen.getAnimations().every(animation => animation.playState === 'finished' || animation.playState === 'idle'));
    }, null, { timeout: 3000 });
    mkdirSync(process.env.CENTER_EDU_VISUAL_CAPTURE_DIR, { recursive: true });
    await page.screenshot({ path: join(process.env.CENTER_EDU_VISUAL_CAPTURE_DIR, name), fullPage: true });
  };
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  await page.goto(base);
  await page.locator('[name=login]').fill('admin');
  await page.locator('[name=password]').fill(password);
  await page.locator('button[type=submit]').click();
  await page.locator('#main-view:not([hidden])').waitFor();

  await page.evaluate(() => navigate('/training/elearn/topic'));
  await page.locator('#screen h1').filter({ hasText: 'Tài liệu' }).waitFor();
  await page.waitForFunction(() => document.querySelector('.material-list-card')?.innerText.includes('Chưa có tài liệu'));
  assert.match(await page.locator('.material-list-card').innerText(), /Chưa có tài liệu/);
  assert.equal(await page.locator('#reference-nav .nav-item[data-route="/training/elearn/topic"]').count(), 1);
  assert.equal(await page.locator('#reference-nav .nav-item[data-route="/training/homework"]').count(), 1);
  assert.equal(await page.locator('#reference-nav .nav-item[data-route="/training/daily-evaluation-v2"]').count(), 1);
  assert.equal(await page.locator('#reference-nav .nav-item[data-route="/setup/daily-evaluation"]').count(), 1);
  assert.equal(await page.locator('#reference-nav .nav-item[data-route="/report/training/daily_evaluation/index"]').count(), 1);
  assert.equal(await page.locator('#reference-nav .nav-item[data-route="/training/elearn/exam_first_test"]').count(), 0, 'the incomplete entrance-test document screen stays out of the menu until its workflow is aligned');
  const openFromMenu = async (groupName, route, heading) => {
    const group = page.locator(`#reference-nav .nav-rail-group[data-group="${groupName}"]`);
    await group.locator('.nav-rail-item').click();
    const item = group.locator(`.nav-item[data-route="${route}"]`);
    await item.waitFor({ state: 'visible' });
    const routeSlug = route.slice(1).replaceAll('/', '-').replaceAll('_', '-');
    await capture(`${routeSlug}-menu-open.png`);
    await item.click();
    await page.waitForFunction(target => location.pathname === target, route);
    await page.locator('#screen h1').filter({ hasText: heading }).waitFor();
    await page.waitForFunction(() => document.querySelector('#request-feedback')?.hidden === true, null, { timeout: 8000 });
    await capture(`${routeSlug}-screen.png`);
  };
  await openFromMenu('Đào tạo', '/training/daily-evaluation-v2', 'Đánh giá hàng ngày');
  await page.locator('#evaluation-class-status').waitFor();
  await page.locator('#evaluation-class-filter').waitFor();
  await page.locator('#evaluation-session-filter').waitFor();
  await openFromMenu('Đào tạo', '/training/homework', 'Bài tập về nhà');
  await page.locator('#screen [data-homework-tab="sessions"]').waitFor();
  await openFromMenu('Báo cáo', '/report/training/daily_evaluation/index', 'Báo cáo đánh giá hàng ngày');
  await page.locator('#screen .report-route-report-training-daily-evaluation-index').waitFor();
  assert.equal(await page.locator('#screen [role="alert"]').count(), 0, 'daily evaluation report must load from the menu');
  assert.deepEqual(await page.locator('#screen [data-report-table] thead th').allTextContents(), ['STT', 'Ngày', 'Lớp học', 'Họ tên học viên', 'Trạng thái', 'Điểm', 'Nhận xét']);
  await page.evaluate(() => navigate('/training/elearn/topic'));
  await page.locator('#screen h1').filter({ hasText: 'Tài liệu' }).waitFor();
  const name = `TEST-A4-BROWSER-${Date.now()}`;
  await page.locator('.material-toolbar button').click();
  const form = page.locator('.material-modal form');
  await form.locator('[name=name]').fill(name);
  await form.locator('[name=category]').selectOption('STARTER');
  await form.locator('[name=material_url]').fill('https://example.com/document');
  await form.getByRole('button', { name: 'Lưu' }).click();
  const row = page.locator('.material-list-card tr').filter({ hasText: name });
  await row.waitFor();
  assert.match(await row.innerText(), /Starter/);
  await row.getByRole('button', { name: 'Sửa' }).click();
  await page.locator('.material-modal [name=category]').selectOption('MOVERS');
  await page.locator('.material-modal').getByRole('button', { name: 'Lưu' }).click();
  await page.reload();
  const edited = page.locator('.material-list-card tr').filter({ hasText: name });
  await edited.waitFor();
  assert.match(await edited.innerText(), /Movers/);
  await edited.getByRole('button', { name: 'Xóa' }).click();
  await page.locator('.material-modal').getByRole('button', { name: 'Xóa' }).click();
  await edited.waitFor({ state: 'detached' });

  await page.evaluate(() => navigate('/training/attendance'));
  const roster = page.locator('.attendance-roster-card');
  await roster.waitFor();
  const classSelect = roster.getByRole('combobox', { name: 'Lớp' });
  const classId = await classSelect.locator('option').nth(1).getAttribute('value');
  await classSelect.selectOption(classId);
  await roster.getByLabel('Ngày').fill('2026-12-03');
  const homework = roster.locator('select[data-homework-index="0"]');
  await homework.waitFor();
  const attendance = roster.locator('select[data-roster-index="0"]');
  assert.equal(await roster.getByRole('button', { name: 'Lưu điểm danh' }).isDisabled(), true, 'an unmarked class starts without a saveable attendance record');
  await attendance.selectOption('PRESENT');
  await homework.selectOption('PARTIAL');
  await roster.getByRole('button', { name: 'Lưu điểm danh' }).click();
  await roster.getByText('Đã lưu điểm danh.').waitFor();
  assert.equal(await attendance.inputValue(), 'PRESENT');
  assert.equal(await roster.locator('select[data-homework-index="0"]').inputValue(), 'PARTIAL');
  assert.match(await page.locator('.attendance-log-card').innerText(), /Hoàn thành một phần/);
  await page.reload();
  const reloaded = page.locator('.attendance-roster-card');
  await reloaded.getByRole('combobox', { name: 'Lớp' }).selectOption(classId);
  await reloaded.getByLabel('Ngày').fill('2026-12-03');
  await reloaded.locator('select[data-homework-index="0"]').waitFor();
  assert.equal(await reloaded.locator('select[data-roster-index="0"]').inputValue(), 'PRESENT');
  assert.equal(await reloaded.locator('select[data-homework-index="0"]').inputValue(), 'PARTIAL');
  assert.deepEqual(errors, []);
  console.log('PASS menu navigation to daily evaluation, homework, and daily evaluation report; material CRUD/reload/delete; attendance completion save/reload; no console or page errors');
} finally {
  if (browser) await browser.close();
  server.kill('SIGTERM');
  rmSync(dir, { recursive: true, force: true });
}
