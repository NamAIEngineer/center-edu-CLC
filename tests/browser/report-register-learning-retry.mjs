import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import net from 'node:net';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.CENTER_EDU_TEST_BROWSER_MODULE || '/Users/nam/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const dir = mkdtempSync(join(tmpdir(), 'center-edu-report-register-retry-'));
const password = 'report-retry-disposable-test';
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
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, locale: 'vi-VN' });
  page.setDefaultTimeout(10000);
  const pageErrors = [];
  let failReportRequests = true;
  let mockReportRequests = false;
  let failedReportRequests = 0;
  page.on('pageerror', error => pageErrors.push(error.message));
  await page.route('**/api/branch-manager/scope', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ ok: true, data: { branches: [
      { id: 11, code: 'QA-A', name: 'Chi nhánh QA A' },
      { id: 12, code: 'QA-B', name: 'Chi nhánh QA B' },
    ] } }),
  }));
  await page.route('**/api/classes*', route => {
    const branchId = new URL(route.request().url()).searchParams.get('branch_id');
    const classes = branchId === '12'
      ? [{ id: 92, code: 'QA-CLASS-B', name: 'Lớp QA B' }]
      : [{ id: 91, code: 'QA-CLASS-A', name: 'Lớp QA A' }];
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, data: classes }) });
  });
  await page.route('**/api/reports/run?route=%2Freport%2Ftraining%2Fregister_learning*', async route => {
    if (failReportRequests) {
      failedReportRequests += 1;
      await route.abort('failed');
      return;
    }
    if (mockReportRequests) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ok: true, data: {
          route: '/report/training/register_learning',
          title: 'Báo cáo đăng ký học học viên',
          columns: [{ key: 'ten_hoc_vien', label: 'Tên học viên' }],
          filters: [
            { name: 'filter_1', type: 'select', options: ['Trung tâm CenterOnline - Demo'] },
            { name: 'filter_2', type: 'select', options: ['Chọn lớp học'] },
            { name: 'filter_3', type: 'select', options: ['Chọn trạng thái', 'Tất cả', 'Đang học'] },
            { name: 'tim_trong_bang', type: 'text', placeholder: 'Tìm trong bảng...' },
            { name: 'from_date', type: 'text', placeholder: 'From date' },
            { name: 'to_date', type: 'text', placeholder: 'To date' },
          ],
          rows: [{ ten_hoc_vien: 'QA report filter fixture' }],
          data_status: 'OBSERVED',
        } }),
      });
      return;
    }
    await route.continue();
  });

  await page.goto(base);
  await page.locator('[name=login]').fill('admin');
  await page.locator('[name=password]').fill(password);
  await page.locator('button[type=submit]').click();
  await page.locator('#main-view:not([hidden])').waitFor();
  await page.evaluate(() => navigate('/report/training/register_learning'));
  const reportError = page.locator('#screen .report-route-status[role=alert]');
  await reportError.waitFor();
  const errorText = (await reportError.innerText()).trim();
  assert.match(errorText, /Không kết nối được máy chủ\. Kiểm tra ứng dụng đang chạy rồi thử lại\./i);
  assert.doesNotMatch(errorText, /Failed to fetch/i);
  assert.equal(await reportError.getByRole('button', { name: 'Thử lại' }).count(), 1);
  assert.equal(await page.locator('#screen').evaluate(node => getComputedStyle(node).minHeight), '0px', 'the report panel should shrink to its error content');
  assert.ok(failedReportRequests > 0, 'the browser network failure must be injected for this test');
  await page.waitForFunction(() => document.querySelector('#request-feedback')?.hidden === true, null, { timeout: 3000 });
  if (process.env.CENTER_EDU_VISUAL_CAPTURE_DIR) {
    mkdirSync(process.env.CENTER_EDU_VISUAL_CAPTURE_DIR, { recursive: true });
    await page.screenshot({ path: join(process.env.CENTER_EDU_VISUAL_CAPTURE_DIR, 'report-register-learning-network-error.png'), fullPage: true });
  }

  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForFunction(() => document.querySelector('#sidebar')?.getBoundingClientRect().right <= 1);
  assert.equal(await page.locator('#sidebar-toggle').getAttribute('aria-expanded'), 'false', 'the mobile sidebar should settle closed before capture');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'the report error must not create page-level horizontal overflow on mobile');
  await reportError.getByRole('button', { name: 'Thử lại' }).waitFor({ state: 'visible' });
  if (process.env.CENTER_EDU_VISUAL_CAPTURE_DIR) {
    await page.screenshot({ path: join(process.env.CENTER_EDU_VISUAL_CAPTURE_DIR, 'report-register-learning-network-error-mobile-390.png'), fullPage: true });
  }

  failReportRequests = false;
  mockReportRequests = true;
  await reportError.getByRole('button', { name: 'Thử lại' }).click();
  await page.locator('#screen .report-route-report-training-register-learning h1').waitFor();
  await page.locator('#screen .report-route-status[role=alert]').waitFor({ state: 'detached' });
  assert.match(await page.locator('#screen').innerText(), /Báo cáo đăng ký học học viên/);
  await page.locator('#screen [data-report-table] tbody tr').first().waitFor();
  assert.equal(await page.locator('#screen [name="from_date"]').count(), 1);
  assert.equal(await page.locator('#screen [name="to_date"]').count(), 1);
  const dateParts = Object.fromEntries(new Intl.DateTimeFormat('en', {
    timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit',
  }).formatToParts(new Date()).filter(part => part.type !== 'literal').map(part => [part.type, part.value]));
  const monthEnd = new Date(Date.UTC(Number(dateParts.year), Number(dateParts.month), 0)).getUTCDate();
  assert.equal(await page.locator('#screen [name="from_date"]').inputValue(), `01/${dateParts.month}/${dateParts.year}`);
  assert.equal(await page.locator('#screen [name="to_date"]').inputValue(), `${String(monthEnd).padStart(2, '0')}/${dateParts.month}/${dateParts.year}`);
  const branchFilter = page.locator('#screen [name="filter_1"]');
  const classFilter = page.locator('#screen [name="filter_2"]');
  await page.waitForFunction(() => document.querySelector('#screen [name="filter_2"] option[value="91"]'));
  assert.equal(await branchFilter.inputValue(), '11');
  assert.equal(await classFilter.locator('option').nth(1).textContent(), 'QA-CLASS-A');
  const classResponse = page.waitForResponse(response => new URL(response.url()).pathname === '/api/reports/run');
  await classFilter.selectOption('91');
  const classResult = await classResponse;
  assert.equal(new URL(classResult.url()).searchParams.get('filter_2'), '91');
  if (process.env.CENTER_EDU_VISUAL_CAPTURE_DIR) {
    await page.screenshot({ path: join(process.env.CENTER_EDU_VISUAL_CAPTURE_DIR, 'report-register-learning-class-filter-selected.png'), fullPage: true });
  }
  const branchResponse = page.waitForResponse(response => new URL(response.url()).pathname === '/api/reports/run');
  await branchFilter.selectOption('12');
  const branchResult = await branchResponse;
  assert.equal(new URL(branchResult.url()).searchParams.get('filter_1'), '12');
  assert.equal(new URL(branchResult.url()).searchParams.has('filter_2'), false, 'switching branch clears a class that belongs to the previous branch');
  await page.waitForFunction(() => document.querySelector('#screen [name="filter_2"] option[value="92"]'));
  const fromDateResponse = page.waitForResponse(response => {
    const url = new URL(response.url());
    return url.pathname === '/api/reports/run';
  });
  await page.locator('#screen [name="from_date"]').fill('01/01/2020');
  await page.locator('#screen [name="from_date"]').press('Tab');
  const fromDateResult = await fromDateResponse;
  assert.equal(new URL(fromDateResult.url()).searchParams.get('from_date'), '2020-01-01');
  assert.equal(new URL(fromDateResult.url()).searchParams.has('filter_4'), false);
  const toDateResponse = page.waitForResponse(response => {
    const url = new URL(response.url());
    return url.pathname === '/api/reports/run';
  });
  await page.locator('#screen [name="to_date"]').fill('31/01/2020');
  await page.locator('#screen [name="to_date"]').press('Tab');
  const toDateResult = await toDateResponse;
  assert.equal(new URL(toDateResult.url()).searchParams.get('to_date'), '2020-01-31');
  await page.waitForTimeout(1100);
  assert.equal(await page.locator('#screen [name="from_date"]').inputValue(), '01/01/2020', 'delayed screen repair must not overwrite the user value');
  assert.equal(await page.locator('#screen [name="to_date"]').inputValue(), '31/01/2020', 'delayed screen repair must not overwrite the user value');
  assert.deepEqual(pageErrors, []);
  if (process.env.CENTER_EDU_VISUAL_CAPTURE_DIR) {
    await page.screenshot({ path: join(process.env.CENTER_EDU_VISUAL_CAPTURE_DIR, 'report-register-learning-recovered.png'), fullPage: true });
    await page.screenshot({ path: join(process.env.CENTER_EDU_VISUAL_CAPTURE_DIR, 'report-register-learning-class-filter.png'), fullPage: true });
  }
  console.log('PASS simulated report network failure shows Vietnamese recovery guidance; retry reloads and restores report');
} finally {
  if (browser) await browser.close();
  server.kill('SIGTERM');
  rmSync(dir, { recursive: true, force: true });
}
