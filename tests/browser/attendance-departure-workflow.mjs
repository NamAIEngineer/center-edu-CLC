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
const dir = mkdtempSync(join(tmpdir(), 'center-edu-attendance-departure-'));
const password = 'attendance-departure-disposable-test';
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
  if (filename !== '04-saving-departure.png') await page.locator('#request-feedback').waitFor({ state: 'hidden' });
  mkdirSync(captureDir, { recursive: true });
  await page.screenshot({ path: join(captureDir, filename), fullPage: true });
}

try {
  await waitForServer();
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
  await page.locator('#screen h1').waitFor();
  await page.locator('#request-feedback').waitFor({ state: 'hidden' });

  await page.evaluate(() => navigate('/training/attendance'));
  const initialRoster = page.locator('.attendance-roster-card').first();
  await initialRoster.waitFor();
  assert.equal(await page.locator('.attendance-roster-card').count(), 1, 'arrival screen owns one roster card');
  assert.equal(await page.getByRole('tab', { name: 'Điểm danh đến' }).getAttribute('aria-selected'), 'true');
  assert.equal(await page.getByRole('tab', { name: 'Điểm danh về' }).count(), 1);
  const arrival = page.locator('.attendance-roster-card');
  const classSelect = arrival.getByRole('combobox', { name: 'Lớp' });
  await classSelect.selectOption({ label: 'ENG-FND-01' });
  await arrival.getByLabel('Ngày').fill('2026-11-03');
  await arrival.getByRole('button', { name: 'Lưu điểm danh' }).click();
  await arrival.getByText('Đã lưu điểm danh.').waitFor();
  await capture(page, '01-arrival-saved.png');

  await page.getByRole('tab', { name: 'Điểm danh về' }).click();
  await page.locator('.attendance-departure-card').waitFor();
  const departure = page.locator('.attendance-departure-card');
  await departure.getByRole('combobox', { name: 'Lớp học' }).selectOption({ label: 'ENG-FND-01' });
  const sessionSelect = departure.getByRole('combobox', { name: 'Buổi học' });
  await page.waitForFunction(() => document.querySelector('.attendance-departure-card select[aria-label="Buổi học"]')?.options.length > 1);
  const sessionValue = await sessionSelect.locator('option').evaluateAll(options => options.find(option => option.textContent.includes('03/11/2026'))?.value);
  assert.ok(sessionValue, 'seeded class session appears in selector');
  await sessionSelect.selectOption(sessionValue);
  const studentRow = departure.locator('tbody tr').filter({ hasText: 'HV-0001' });
  await studentRow.waitFor();
  assert.match(await studentRow.innerText(), /Có mặt/);
  assert.match(await studentRow.innerText(), /Chưa xác định/);
  await capture(page, '02-departure-roster.png');

  await studentRow.getByRole('button', { name: /Điểm danh về:/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Điểm danh về' });
  await dialog.waitFor();
  await dialog.getByLabel('Học sinh đã về').check();
  await capture(page, '03-departure-dialog.png');

  await page.evaluate(() => {
    const originalFetch = window.fetch;
    window.__attendanceDepartureTestFetch = originalFetch;
    window.fetch = async (input, init) => {
      if (String(input).includes('/api/attendance/departure') && String(init?.method || 'GET').toUpperCase() === 'POST') {
        await new Promise(resolve => setTimeout(resolve, 350));
      }
      return originalFetch(input, init);
    };
  });
  await dialog.getByRole('button', { name: 'Lưu' }).click();
  const saveButton = dialog.getByRole('button', { name: /Đang lưu/ });
  await saveButton.waitFor();
  assert.equal(await saveButton.getAttribute('aria-busy'), 'true');
  await capture(page, '04-saving-departure.png');
  await page.evaluate(() => { if (window.__attendanceDepartureTestFetch) window.fetch = window.__attendanceDepartureTestFetch; });
  await departure.getByText('Đã lưu điểm danh về.').waitFor();
  assert.match(await studentRow.innerText(), /Học sinh đã về/);
  await capture(page, '05-departure-saved.png');

  await page.reload();
  await page.locator('#main-view:not([hidden])').waitFor();
  const reloaded = page.locator('.attendance-departure-card');
  await reloaded.waitFor();
  await reloaded.getByRole('combobox', { name: 'Lớp học' }).selectOption({ label: 'ENG-FND-01' });
  const reloadedSession = reloaded.getByRole('combobox', { name: 'Buổi học' });
  await page.waitForFunction(() => document.querySelector('.attendance-departure-card select[aria-label="Buổi học"]')?.options.length > 1);
  await reloadedSession.selectOption(await reloadedSession.locator('option').evaluateAll(options => options.find(option => option.textContent.includes('03/11/2026'))?.value));
  const reloadedRow = reloaded.locator('tbody tr').filter({ hasText: 'HV-0001' });
  await reloadedRow.waitFor();
  assert.match(await reloadedRow.innerText(), /Học sinh đã về/);

  await reloadedRow.getByRole('button', { name: /Cập nhật về:/ }).click();
  const editDialog = page.getByRole('dialog', { name: 'Điểm danh về' });
  await editDialog.getByLabel('Chưa xác định').check();
  await editDialog.getByRole('button', { name: 'Lưu' }).click();
  await reloaded.getByText('Đã lưu điểm danh về.').waitFor();
  assert.match(await reloadedRow.innerText(), /Chưa xác định/);

  await page.setViewportSize({ width: 390, height: 844 });
  const mobile = page.locator('.attendance-departure-card');
  await mobile.locator('tbody tr').filter({ hasText: 'HV-0001' }).waitFor();
  const mobileGeometry = await page.evaluate(() => {
    const rect = element => { const value = element.getBoundingClientRect(); return { left: value.left, right: value.right, width: value.width }; };
    const sidebar = document.querySelector('#sidebar');
    return { viewport: innerWidth, document: document.documentElement.scrollWidth, sidebar: rect(sidebar), sidebarClass: sidebar.className,
      sidebarTransform: getComputedStyle(sidebar).transform, content: rect(document.querySelector('.content')), screen: rect(document.querySelector('#screen')) };
  });
  assert.equal(mobileGeometry.document, 390, `mobile page width should not overflow: ${JSON.stringify(mobileGeometry)}`);
  await capture(page, '06-departure-mobile.png');
  assert.deepEqual(errors, []);
  console.log('PASS arrival-to-departure UI flow, save/loading/reload/update, mobile layout and no browser errors');
} finally {
  if (browser) await browser.close();
  server.kill('SIGTERM');
  rmSync(dir, { recursive: true, force: true });
}
