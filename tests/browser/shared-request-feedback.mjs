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
const dir = mkdtempSync(join(tmpdir(), 'center-edu-request-feedback-'));
const probe = net.createServer();
await new Promise(resolve => probe.listen(0, '127.0.0.1', resolve));
const port = probe.address().port;
await new Promise(resolve => probe.close(resolve));
const base = `http://127.0.0.1:${port}`;
const server = spawn('python3', ['app.py', '--host', '127.0.0.1', '--port', String(port), '--db', join(dir, 'feedback.sqlite3')], {
  cwd: root,
  env: { ...process.env, CENTER_EDU_DEMO_PASSWORD: 'feedback-disposable-admin' },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let serverOutput = '';
server.stdout.on('data', chunk => { serverOutput += String(chunk); });
server.stderr.on('data', chunk => { serverOutput += String(chunk); });
const evidence = process.env.CENTER_EDU_VISUAL_CAPTURE_DIR || join(root, 'docs/qa/shared-request-feedback-20261223/screenshots');
let browser;

async function waitForServer() {
  for (let attempt = 0; attempt < 100; attempt++) {
    if (server.exitCode !== null) throw new Error(`Temporary server exited: ${serverOutput}`);
    try { if ((await fetch(`${base}/api/health`)).ok) return; } catch { /* startup */ }
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error(`Temporary server did not start: ${serverOutput}`);
}

async function capture(page, name) {
  mkdirSync(evidence, { recursive: true });
  await page.screenshot({ path: join(evidence, name), fullPage: true });
}

try {
  await waitForServer();
  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  const panel = page.locator('#request-feedback');
  await panel.waitFor({ state: 'attached' });
  await page.locator('#login-form [name=login]').fill('admin');
  await page.locator('#login-form [name=password]').fill('feedback-disposable-admin');
  await page.locator('#login-form button[type=submit]').click();
  await page.locator('#main-view:not([hidden])').waitFor();
  await panel.waitFor({ state: 'hidden' });

  const releases = new Map();
  const mockRequests = async target => target.route('**/api/__qa_feedback__*', async route => {
    const url = new URL(route.request().url());
    const kind = url.searchParams.get('case');
    if (kind === 'error') {
      await new Promise(resolve => releases.set(kind, resolve));
      return route.fulfill({ status: 500, contentType: 'application/json', body: '{"ok":false,"error":{"message":"QA mocked failure"}}' });
    }
    await new Promise(resolve => releases.set(kind, resolve));
    return route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true,"data":{}}' });
  });
  await mockRequests(page);

  const startRequest = (target, kind, method) => target.evaluate(({ kind, method }) => fetch(`/api/__qa_feedback__?case=${kind}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    ...(method === 'GET' ? {} : { body: '{}' }),
  }).then(async response => ({ status: response.status, payload: await response.json() })), { kind, method });
  const waitForState = (target, state) => target.waitForFunction(value => {
    const element = document.querySelector('#request-feedback');
    return element && !element.hidden && element.dataset.state === value;
  }, state);

  const postResult = startRequest(page, 'create', 'POST');
  await waitForState(page, 'loading');
  assert.equal(await panel.locator('.request-feedback-label').textContent(), 'Đang lưu dữ liệu');
  assert.equal(await panel.getAttribute('role'), 'status');
  assert.equal(await panel.getAttribute('aria-live'), 'polite');
  await capture(page, '01-create-pending-desktop.png');
  releases.get('create')();
  assert.equal((await postResult).status, 200);
  await waitForState(page, 'done');
  assert.equal(await panel.locator('.request-feedback-label').textContent(), 'Đã lưu thay đổi');
  assert.equal(await panel.locator('.request-feedback-spinner').evaluate(node => getComputedStyle(node).animationDuration), '0s', 'success state should stop spinning');
  assert.equal(await panel.locator('.request-feedback-spinner').evaluate(node => getComputedStyle(node, '::before').content), '"✓"', 'success state should show a check mark');
  await capture(page, '02-create-complete-desktop.png');

  const deleteResult = startRequest(page, 'delete', 'DELETE');
  await waitForState(page, 'loading');
  assert.equal(await panel.locator('.request-feedback-label').textContent(), 'Đang xóa dữ liệu');
  releases.get('delete')();
  assert.equal((await deleteResult).status, 200);
  await waitForState(page, 'done');
  assert.equal(await panel.locator('.request-feedback-label').textContent(), 'Đã xóa dữ liệu');

  const mobilePage = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const mobileErrors = [];
  mobilePage.on('pageerror', error => mobileErrors.push(error.message));
  await mobilePage.goto(base, { waitUntil: 'domcontentloaded' });
  await mobilePage.locator('#login-form [name=login]').fill('admin');
  await mobilePage.locator('#login-form [name=password]').fill('feedback-disposable-admin');
  await mobilePage.locator('#login-form button[type=submit]').click();
  await mobilePage.locator('#main-view:not([hidden])').waitFor();
  const mobilePanel = mobilePage.locator('#request-feedback');
  await mobilePanel.waitFor({ state: 'hidden' });
  await mockRequests(mobilePage);
  const getResult = startRequest(mobilePage, 'list', 'GET');
  await waitForState(mobilePage, 'loading');
  assert.equal(await mobilePanel.locator('.request-feedback-label').textContent(), 'Đang tải dữ liệu');
  await mobilePage.waitForTimeout(260);
  const mobileBox = await mobilePanel.boundingBox();
  const mobileHeader = await mobilePage.locator('.topbar').boundingBox();
  assert.ok(mobileBox && mobileBox.x >= 0 && mobileBox.x + mobileBox.width <= 390, 'request feedback must stay inside the mobile viewport');
  assert.ok(mobileHeader && mobileBox && mobileBox.y >= mobileHeader.y + mobileHeader.height, 'mobile request feedback must not cover the header or its controls');
  await capture(mobilePage, '03-list-pending-mobile.png');
  releases.get('list')();
  assert.equal((await getResult).status, 200);
  await mobilePanel.waitFor({ state: 'hidden' });

  const errorResult = startRequest(mobilePage, 'error', 'POST');
  await waitForState(mobilePage, 'loading');
  releases.get('error')();
  assert.equal((await errorResult).status, 500);
  await waitForState(mobilePage, 'error');
  assert.equal(await mobilePanel.locator('.request-feedback-label').textContent(), 'Không thể hoàn tất thao tác');
  assert.equal(await mobilePanel.locator('.request-feedback-spinner').evaluate(node => getComputedStyle(node).animationDuration), '0s', 'error state should stop spinning');
  assert.equal(await mobilePanel.locator('.request-feedback-spinner').evaluate(node => getComputedStyle(node, '::before').content), '"!"', 'error state should use a warning mark instead of a spinner');
  await mobilePage.waitForTimeout(260);
  await capture(mobilePage, '04-mutation-error-mobile.png');

  await mobilePage.emulateMedia({ reducedMotion: 'reduce' });
  await mobilePanel.evaluate(node => { node.hidden = false; node.dataset.state = 'loading'; });
  const reduced = await mobilePanel.locator('.request-feedback-spinner').evaluate(node => getComputedStyle(node).animationDuration);
  assert.ok(parseFloat(reduced) < 0.001, `reduced motion should stop request spinner animation, got ${reduced}`);
  await mobilePage.emulateMedia({ reducedMotion: 'no-preference' });
  const normal = await mobilePanel.locator('.request-feedback-spinner').evaluate(node => getComputedStyle(node).animationDuration);
  assert.equal(normal, '0.7s', 'normal motion should preserve the short request spinner');
  assert.deepEqual(errors, [], `browser errors: ${errors.join('; ')}`);
  assert.deepEqual(mobileErrors, [], `mobile browser errors: ${mobileErrors.join('; ')}`);
  console.log(JSON.stringify({ ok: true, requests: ['POST success', 'DELETE success', 'GET success', 'POST error'], viewport: '1440x900 + fresh 390x844', mobileHeaderBottom: mobileHeader?.y + mobileHeader?.height, feedbackTop: mobileBox?.y, mobileHeaderOverlap: !!(mobileHeader && mobileBox && mobileBox.y < mobileHeader.y + mobileHeader.height), reducedMotion: reduced, defaultMotion: normal, pageErrors: [...errors, ...mobileErrors], screenshots: evidence }));
} finally {
  if (browser) await browser.close();
  server.kill('SIGTERM');
  await new Promise(resolve => server.once('exit', resolve)).catch(() => {});
  rmSync(dir, { recursive: true, force: true });
}
