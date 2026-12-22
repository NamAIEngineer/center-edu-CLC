import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import net from 'node:net';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.CENTER_EDU_TEST_BROWSER_MODULE || '/Users/nam/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const root = process.cwd();
const dir = mkdtempSync(join(tmpdir(), 'center-edu-parent-portal-'));
const password = 'parent-portal-disposable-admin';
const parentPassword = 'parent-portal-browser-test';
const probe = net.createServer();
await new Promise(resolve => probe.listen(0, '127.0.0.1', resolve));
const port = probe.address().port;
await new Promise(resolve => probe.close(resolve));
const base = `http://127.0.0.1:${port}`;
const server = spawn('python3', ['app.py', '--host', '127.0.0.1', '--port', String(port), '--db', join(dir, 'parent.sqlite3')], {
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
  await page.screenshot({ path: join(evidence, name), fullPage: true });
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

  const created = await page.evaluate(async parentPasswordValue => {
    const listed = (await CenterEdu.api('/api/students')).data || [];
    let student = listed[0];
    if (!student) student = (await CenterEdu.api('/api/students', { method: 'POST', body: {
      student_code: 'PARENT-PORTAL-CHILD', full_name: 'Học viên cổng phụ huynh', email: 'parent-portal-child@example.test',
    } })).data;
    const suffix = String(Date.now());
    const parent = (await CenterEdu.api('/api/parents', { method: 'POST', body: {
      code: `PARENT-PORTAL-${suffix}`, fullname: 'Phụ huynh kiểm thử', username: `PARENT-PORTAL-${suffix}`,
      password: parentPasswordValue, email: `parent-portal-${suffix}@example.test`, phone: '0340000099', student_ids: [student.id],
    } })).data;
    return { studentName: student.full_name, username: parent.username };
  }, parentPassword);

  const logoutResponse = await page.evaluate(async () => (await CenterEdu.api('/api/auth/logout', { method: 'POST', body: {} })).ok);
  assert.equal(logoutResponse, true, 'admin session should end before parent sign-in');
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.locator('#login-view:not([hidden])').waitFor();
  await login(page, created.username, parentPassword);
  await page.locator('.parent-welcome').waitFor();
  assert.equal(await page.locator('.parent-app-header').count(), 1);
  assert.equal(await page.locator('.topbar').isVisible(), false, 'parent should not see the staff toolbar');
  assert.equal(await page.locator('.sidebar').isVisible(), false, 'parent should not see staff navigation');
  await page.getByRole('heading', { name: `Chào ${created.studentName}` }).waitFor();
  await screenshot(page, '01-parent-overview-desktop.png');

  await page.getByRole('tab', { name: 'Lịch học' }).click();
  await page.getByRole('heading', { name: 'Các buổi học' }).waitFor();
  await screenshot(page, '02-parent-schedule-desktop.png');
  await page.getByRole('tab', { name: 'Kết quả học tập' }).click();
  await page.getByRole('heading', { name: 'Điểm danh và kết quả' }).waitFor();
  await screenshot(page, '03-parent-progress-desktop.png');
  await page.getByRole('tab', { name: 'Thông báo lớp' }).click();
  await page.getByRole('heading', { name: 'Thông báo lớp' }).waitFor();
  await screenshot(page, '04-parent-updates-desktop.png');

  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.locator('.parent-welcome').waitFor();
  assert.equal(await page.locator('#login-view').isVisible(), false, 'parent session should survive a page reload');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('tab', { name: 'Tổng quan' }).click();
  await page.locator('.parent-welcome').waitFor();
  const widths = await page.evaluate(() => ({ viewport: window.innerWidth, document: document.documentElement.scrollWidth, body: document.body.scrollWidth }));
  assert.ok(widths.document <= widths.viewport && widths.body <= widths.viewport, `parent mobile portal overflows horizontally: ${JSON.stringify(widths)}`);
  await screenshot(page, '05-parent-overview-mobile.png');

  await page.getByRole('button', { name: 'Đăng xuất' }).click();
  await page.locator('#login-view:not([hidden])').waitFor();
  assert.equal(errors.length, 0, `browser errors: ${errors.join('; ')}`);
  console.log(`Parent portal browser flow PASS: linked child ${created.studentName}; reload persistence, four sections, logout and 390px mobile layout verified. Screenshots: ${evidence}`);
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
