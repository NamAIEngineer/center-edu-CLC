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
          columns: [
            { key: 'ten_hoc_vien', label: 'Tên học viên' },
            { key: 'ma_hoc_vien', label: 'Mã học viên' },
            { key: 'lop_hoc', label: 'Lớp học' },
            { key: 'khoa_hoc', label: 'Khóa học' },
            { key: 'ngay_dang_ky', label: 'Ngày đăng ký' },
            { key: 'so_buoi', label: 'Số buổi' },
            { key: 'trang_thai', label: 'Trạng thái' },
            { key: 'ghi_chu', label: 'Ghi chú' },
          ],
          filters: [
            { name: 'filter_1', type: 'select', options: ['Trung tâm CenterOnline - Demo'] },
            { name: 'filter_2', type: 'select', options: ['Chọn lớp học'] },
            { name: 'filter_3', type: 'select', options: ['Chọn trạng thái', 'Tất cả', 'Đang học'] },
            { name: 'tim_trong_bang', type: 'text', placeholder: 'Tìm trong bảng...' },
            { name: 'from_date', type: 'text', placeholder: 'From date' },
            { name: 'to_date', type: 'text', placeholder: 'To date' },
          ],
          rows: [{ ten_hoc_vien: 'QA report filter fixture', ma_hoc_vien: 'QA-REPORT-1', lop_hoc: 'QA-CLASS-A', khoa_hoc: 'QA course', ngay_dang_ky: '2026-12-25', so_buoi: 24, trang_thai: 'Đang học', ghi_chu: 'Synthetic report row' }],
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
  await page.setViewportSize({ width: 1440, height: 900 });
  const desktopHeaderDirection = await page.locator('#screen .report-route-report-training-register-learning .page-head').evaluate(element => getComputedStyle(element).flexDirection);
  assert.equal(desktopHeaderDirection, 'row', 'desktop report title and actions should remain on one row');
  if (process.env.CENTER_EDU_VISUAL_CAPTURE_DIR) {
    await page.screenshot({ path: join(process.env.CENTER_EDU_VISUAL_CAPTURE_DIR, 'report-register-learning-loaded-desktop-1440.png'), fullPage: true });
  }
  await page.setViewportSize({ width: 390, height: 844 });
  const mobileHeaderMetrics = await page.locator('#screen .report-route-report-training-register-learning .page-head').evaluate(element => {
    const title = element.querySelector('h1').getBoundingClientRect();
    const actions = element.querySelector('.page-actions');
    const actionRects = [...actions.children].map(child => child.getBoundingClientRect());
    return {
      direction: getComputedStyle(element).flexDirection,
      titleBottom: title.bottom,
      actionsTop: actions.getBoundingClientRect().top,
      actionHeights: actionRects.map(rect => rect.height),
      pageWidth: document.documentElement.scrollWidth,
      viewportWidth: window.innerWidth,
    };
  });
  assert.equal(mobileHeaderMetrics.direction, 'column', 'mobile report actions should move below the title');
  assert.ok(mobileHeaderMetrics.actionsTop >= mobileHeaderMetrics.titleBottom - 1, 'mobile report actions must not squeeze beside or overlap the title');
  assert.ok(mobileHeaderMetrics.actionHeights.every(height => height <= 40), 'short report actions must remain single-line controls on mobile');
  assert.ok(mobileHeaderMetrics.pageWidth <= mobileHeaderMetrics.viewportWidth, 'the mobile report header must not widen the document');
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
  const reportScroll = page.locator('#screen .report-table-scroll');
  const reportScrollMetrics = await reportScroll.evaluate(element => ({
    scrollWidth: element.scrollWidth,
    clientWidth: element.clientWidth,
    role: element.getAttribute('role'),
    label: element.getAttribute('aria-label'),
    tabIndex: element.tabIndex,
  }));
  assert.ok(reportScrollMetrics.scrollWidth > reportScrollMetrics.clientWidth, 'the register-learning report must keep wide columns in its own mobile scroll region');
  assert.equal(reportScrollMetrics.role, 'region');
  assert.match(reportScrollMetrics.label, /cuộn ngang để xem thêm cột/);
  assert.equal(reportScrollMetrics.tabIndex, 0);
  assert.equal(await page.locator('.report-register-scroll-hint').isVisible(), true, 'mobile report users need a visible horizontal-scroll hint');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'the loaded report must not create page-level horizontal overflow');
  await reportScroll.scrollIntoViewIfNeeded();
  const scrollBox = await reportScroll.boundingBox();
  assert.ok(scrollBox, 'the report scroll region should have a visible mobile box');
  if (process.env.CENTER_EDU_VISUAL_CAPTURE_DIR) {
    await page.screenshot({ path: join(process.env.CENTER_EDU_VISUAL_CAPTURE_DIR, 'report-register-learning-table-mobile-390.png'), fullPage: true });
  }
  await page.mouse.move(scrollBox.x + Math.min(120, scrollBox.width / 2), scrollBox.y + Math.min(20, scrollBox.height / 2));
  await page.mouse.wheel(500, 0);
  await page.waitForTimeout(50);
  assert.ok(await reportScroll.evaluate(element => element.scrollLeft > 0), 'a horizontal wheel gesture should reveal more report columns');
  await reportScroll.evaluate(element => { element.scrollLeft = 0; });
  await reportScroll.scrollIntoViewIfNeeded();
  const touchBox = await reportScroll.boundingBox();
  assert.ok(touchBox, 'the report scroll region should remain visible before a touch swipe');
  const touchSession = await page.context().newCDPSession(page);
  await touchSession.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
  const touchX = Math.min(touchBox.x + touchBox.width - 16, 380);
  const touchY = touchBox.y + Math.min(20, touchBox.height / 2);
  await touchSession.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: touchX, y: touchY, id: 1 }] });
  await touchSession.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: touchX - 130, y: touchY, id: 1 }] });
  await touchSession.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: touchX - 240, y: touchY, id: 1 }] });
  await touchSession.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(100);
  assert.ok(await reportScroll.evaluate(element => element.scrollLeft > 0), 'a touch swipe should reveal more report columns on mobile');
  await reportScroll.evaluate(element => { element.scrollLeft = 0; });
  await touchSession.detach();
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await page.waitForTimeout(50);
  assert.deepEqual(pageErrors, []);
  if (process.env.CENTER_EDU_VISUAL_CAPTURE_DIR) {
    await page.screenshot({ path: join(process.env.CENTER_EDU_VISUAL_CAPTURE_DIR, 'report-register-learning-recovered.png'), fullPage: true });
    await page.screenshot({ path: join(process.env.CENTER_EDU_VISUAL_CAPTURE_DIR, 'report-register-learning-class-filter.png'), fullPage: true });
  }
  console.log('PASS simulated report network failure shows Vietnamese recovery guidance; retry restores the report; touch and wheel gestures scroll the mobile table internally');
} finally {
  if (browser) await browser.close();
  server.kill('SIGTERM');
  rmSync(dir, { recursive: true, force: true });
}
