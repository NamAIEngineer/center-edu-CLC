import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {spawn} from 'node:child_process';
import {mkdirSync, mkdtempSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import net from 'node:net';

const require = createRequire(import.meta.url);
const {chromium} = require(process.env.CENTER_EDU_TEST_BROWSER_MODULE || '/Users/nam/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const tempDir = mkdtempSync(join(tmpdir(), 'center-edu-notification-header-'));
const password = 'notification-header-disposable-test';
const evidenceDir = process.env.CENTER_EDU_VISUAL_CAPTURE_DIR;
const notificationTabs = [
  'Thông báo', 'Sự kiện', 'Xin nghỉ', 'Hỗ trợ KH', 'Lịch hẹn trễ', 'Ghi danh mới', 'Nhận KH',
  'Hợp đồng', 'Hóa đơn', 'Ghi danh', 'Lớp sắp KT', 'Bình luận', 'HV hết hạn bảo lưu',
];
const probe = net.createServer();
await new Promise(resolve => probe.listen(0, '127.0.0.1', resolve));
const port = probe.address().port;
await new Promise(resolve => probe.close(resolve));
const base = `http://127.0.0.1:${port}`;
const server = spawn('python3', [
  'app.py', '--host', '127.0.0.1', '--port', String(port), '--db', join(tempDir, 'notification-test.sqlite3'), '--production-bootstrap',
], {
  cwd: process.cwd(),
  env: {...process.env, CENTER_EDU_ADMIN_PASSWORD: password},
  stdio: ['ignore', 'pipe', 'pipe'],
});
let serverOutput = '';
server.stdout.on('data', chunk => { serverOutput += String(chunk); });
server.stderr.on('data', chunk => { serverOutput += String(chunk); });
let browser;
let page;
const errors = [];
const capture = async name => {
  if (!evidenceDir) return;
  mkdirSync(evidenceDir, {recursive: true});
  const requestFeedback = page.locator('#request-feedback');
  if (await requestFeedback.count()) await requestFeedback.waitFor({state: 'hidden'});
  const panel = page.locator('.notification-dropdown');
  if (await panel.count()) {
    await panel.evaluate(async node => {
      await Promise.all(node.getAnimations({subtree: true}).map(animation => animation.finished.catch(() => {})));
    });
  }
  await page.screenshot({path: join(evidenceDir, name), fullPage: false});
};

try {
  let ready = false;
  for (let attempt = 0; attempt < 100; attempt += 1) {
    if (server.exitCode !== null) throw new Error(`Notification test server exited: ${serverOutput}`);
    try {
      if ((await fetch(base)).status === 200) { ready = true; break; }
    } catch { /* wait for the isolated server */ }
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  if (!ready) throw new Error(`Notification test server did not start: ${serverOutput}`);

  browser = await chromium.launch({headless: true});
  page = await browser.newPage({viewport: {width: 1440, height: 900}});
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(base);
  await page.locator('[name=login]').fill('admin');
  await page.locator('[name=password]').fill(password);
  await page.locator('button[type=submit]').click();
  await page.locator('#main-view:not([hidden])').waitFor();

  const bell = page.locator('.topbar-icon[title="Thông báo"]');
  await bell.click();
  const panel = page.locator('.notification-dropdown');
  await panel.getByText('Không có thông báo.').waitFor();
  const panelIsOpen = async () => await panel.count() > 0 && await panel.isVisible();
  const ensurePanelOpen = async () => {
    if (await panelIsOpen()) return;
    await bell.click();
    await panel.waitFor({state: 'visible'});
  };
  const ensurePanelClosed = async () => {
    if (!(await panelIsOpen())) return;
    await bell.click();
    await panel.waitFor({state: 'detached'});
  };
  await page.waitForFunction(expected => {
    const tabs = [...document.querySelectorAll('.notification-dropdown [data-notification-tab]')];
    return tabs.length === expected && tabs.every(tab => tab.querySelector('span')?.textContent === '0');
  }, notificationTabs.length);
  assert.equal(await panel.getByRole('tab').count(), notificationTabs.length);
  assert.equal(await panel.getByRole('tabpanel').locator('button').count(), 0);
  assert.equal(await bell.locator('sup').innerText(), '0');
  assert.equal(await page.locator('.nav-badge').count(), 0);
  await capture('01-notifications-empty-desktop.png');

  await page.setViewportSize({width: 390, height: 844});
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await ensurePanelOpen();
  await page.waitForFunction(() => {
    const panel = document.querySelector('.notification-dropdown');
    return panel && getComputedStyle(panel).opacity === '1';
  });
  const mobileRect = await panel.boundingBox();
  assert.ok(mobileRect && mobileRect.width > 0 && mobileRect.x >= 0 && mobileRect.x + mobileRect.width <= 391, 'visible notification panel stays within the mobile viewport');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390, 'notification panel does not add horizontal page overflow');
  await capture('02-notifications-empty-mobile.png');
  await page.setViewportSize({width: 1440, height: 900});
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));

  const created = await page.evaluate(async () => CenterEdu.api('/api/pending-enrollments', {
    method: 'POST', body: {customer_name: 'AUDIT-HEADER-NOTIFICATION', phone: '0901234567'},
  }));
  assert.ok(created?.data?.id, 'isolated pending enrollment is created');
  await ensurePanelClosed();
  await ensurePanelOpen();
  const pendingTab = panel.getByRole('tab', {name: 'Ghi danh mới 1'});
  await pendingTab.waitFor();
  await pendingTab.click();
  await panel.getByText('AUDIT-HEADER-NOTIFICATION').waitFor();
  assert.equal(await panel.getByRole('tabpanel').locator('button').count(), 1);
  assert.equal(await panel.getByRole('tab', {name: 'Ghi danh 0'}).count(), 1);
  assert.equal(await bell.locator('sup').innerText(), '1');
  await capture('03-notification-count-and-pending-enrollment.png');

  await page.reload();
  await page.locator('#main-view:not([hidden])').waitFor();
  await bell.click();
  await panel.getByRole('tab', {name: 'Ghi danh mới 1'}).waitFor();
  await panel.getByRole('tab', {name: 'Ghi danh mới 1'}).click();
  await panel.getByText('AUDIT-HEADER-NOTIFICATION').waitFor();
  assert.equal(await bell.locator('sup').innerText(), '1');
  await capture('04-notification-after-reload.png');
  await panel.getByRole('button', {name: /AUDIT-HEADER-NOTIFICATION/}).click();
  await page.waitForURL(url => new URL(url).pathname === '/training/pending_enrollment/index');

  await page.route(url => {
    const requestUrl = new URL(url);
    return requestUrl.pathname === '/api/notifications' && requestUrl.searchParams.get('tab') === 'Hợp đồng';
  }, route => route.fulfill({
    status: 503, contentType: 'application/json', body: JSON.stringify({ok: false, error: {message: 'Không tải được hợp đồng'}}),
  }));
  await ensurePanelClosed();
  await ensurePanelOpen();
  await panel.getByRole('tab', {name: /Hợp đồng/}).click();
  await panel.getByRole('alert').filter({hasText: 'Không tải được hợp đồng'}).waitFor();
  assert.equal(await bell.locator('sup').innerText(), '—');
  await capture('05-notification-api-error.png');
  assert.deepEqual(errors, []);
  console.log('PASS notification header: isolated empty state, pending enrollment, reload, row navigation, mobile bounds, API error');
} catch (error) {
  await capture('00-notification-test-failure.png');
  throw error;
} finally {
  await browser?.close();
  if (server.exitCode === null && server.signalCode === null) {
    server.kill('SIGTERM');
    await new Promise(resolve => server.once('exit', resolve));
  }
  rmSync(tempDir, {recursive: true, force: true});
}
