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
  let failedReportRequests = 0;
  page.on('pageerror', error => pageErrors.push(error.message));
  await page.route('**/api/reports/run?route=%2Freport%2Ftraining%2Fregister_learning*', async route => {
    if (failReportRequests) {
      failedReportRequests += 1;
      await route.abort('failed');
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
  assert.ok(failedReportRequests > 0, 'the browser network failure must be injected for this test');
  await page.waitForFunction(() => document.querySelector('#request-feedback')?.hidden === true, null, { timeout: 3000 });
  if (process.env.CENTER_EDU_VISUAL_CAPTURE_DIR) {
    mkdirSync(process.env.CENTER_EDU_VISUAL_CAPTURE_DIR, { recursive: true });
    await page.screenshot({ path: join(process.env.CENTER_EDU_VISUAL_CAPTURE_DIR, 'report-register-learning-network-error.png'), fullPage: true });
  }

  failReportRequests = false;
  await reportError.getByRole('button', { name: 'Thử lại' }).click();
  await page.locator('#screen .report-route-report-training-register-learning h1').waitFor();
  await page.locator('#screen .report-route-status[role=alert]').waitFor({ state: 'detached' });
  assert.match(await page.locator('#screen').innerText(), /Báo cáo đăng ký học học viên/);
  assert.match(await page.locator('#screen').innerText(), /Không có dữ liệu\.|Chưa có dữ liệu/);
  assert.deepEqual(pageErrors, []);
  if (process.env.CENTER_EDU_VISUAL_CAPTURE_DIR) {
    await page.screenshot({ path: join(process.env.CENTER_EDU_VISUAL_CAPTURE_DIR, 'report-register-learning-recovered.png'), fullPage: true });
  }
  console.log('PASS simulated report network failure shows Vietnamese recovery guidance; retry reloads and restores report');
} finally {
  if (browser) await browser.close();
  server.kill('SIGTERM');
  rmSync(dir, { recursive: true, force: true });
}
