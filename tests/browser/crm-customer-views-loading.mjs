import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import net from 'node:net';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.CENTER_EDU_TEST_BROWSER_MODULE || '/Users/nam/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const dir = mkdtempSync(join(tmpdir(), 'center-edu-crm-customer-loading-'));
const password = randomBytes(32).toString('base64url');
const captureDir = process.env.CENTER_EDU_VISUAL_CAPTURE_DIR;
const probe = net.createServer();
await new Promise(resolve => probe.listen(0, '127.0.0.1', resolve));
const port = probe.address().port;
await new Promise(resolve => probe.close(resolve));
const base = `http://127.0.0.1:${port}`;
const server = spawn('python3', ['app.py', '--host', '127.0.0.1', '--port', String(port), '--db', join(dir, 'test.sqlite3'), '--production-bootstrap'], {
  cwd: process.cwd(),
  env: { ...process.env, CENTER_EDU_ADMIN_PASSWORD: password },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let serverOutput = '';
server.stdout.on('data', chunk => { serverOutput += String(chunk); });
server.stderr.on('data', chunk => { serverOutput += String(chunk); });
let browser;
const pageErrors = [];
const captureLoading = async (page, name) => {
  if (!captureDir) return;
  mkdirSync(captureDir, { recursive: true });
  await page.screenshot({ path: join(captureDir, name), fullPage: true });
};

try {
  let ready = false;
  for (let attempt = 0; attempt < 100; attempt += 1) {
    if (server.exitCode !== null) throw new Error(`Server exited: ${serverOutput}`);
    try {
      if ((await fetch(base)).status === 200) { ready = true; break; }
    } catch { /* server is starting */ }
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  if (!ready) throw new Error(`Server did not start: ${serverOutput}`);

  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  page.setDefaultTimeout(10000);
  page.on('pageerror', error => pageErrors.push(error.message));
  await page.goto(base);
  await page.locator('[name=login]').fill('admin');
  await page.locator('[name=password]').fill(password);
  await page.locator('button[type=submit]').click();
  await page.locator('#main-view:not([hidden])').waitFor();

  const customer = await page.evaluate(async () => {
    const branch = (await window.CenterEdu.api('/api/branch-manager/branches', { method: 'POST', body: {
      code: `QA-CRM-LOADING-${Date.now()}`, name: 'QA CRM loading branch',
    } })).data;
    return (await window.CenterEdu.api('/api/potential-customers', { method: 'POST', body: {
      full_name: 'QA CRM loading linked customer', phone: '0000000000', sale_owner: 'QA Sale', branch_id: branch.id,
    } })).data;
  });

  await page.goto(`${base}/crm/customer/raw`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Tạo khách hàng', exact: true }).click();
  const createDialog = page.locator('.crm-customer-modal');
  await createDialog.waitFor();
  await createDialog.locator('[name=full_name]').fill('QA CRM raw loading');
  let releaseRawCreate;
  let rawCreateIntercepted;
  const rawCreateInterceptedPromise = new Promise(resolve => { rawCreateIntercepted = resolve; });
  let rawCreateRequests = 0;
  await page.route('**/api/generated/screens', async route => {
    if (route.request().method() !== 'POST') return route.continue();
    rawCreateRequests += 1;
    rawCreateIntercepted();
    await new Promise(resolve => { releaseRawCreate = resolve; });
    await route.continue();
  });
  await createDialog.locator('[type=submit]').click();
  const rawCreateSave = createDialog.locator('[type=submit]');
  await rawCreateSave.waitFor();
  await rawCreateInterceptedPromise;
  await page.waitForFunction(() => {
    const button = document.querySelector('.crm-customer-modal [type=submit]');
    return button?.disabled && button.classList.contains('is-loading') && button.getAttribute('aria-busy') === 'true';
  });
  assert.match(await rawCreateSave.innerText(), /Đang lưu/);
  assert.equal(await rawCreateSave.locator('.button-spinner').count(), 1);
  const pendingButtonStyle = await rawCreateSave.evaluate(button => ({
    background: getComputedStyle(button).backgroundColor,
    color: getComputedStyle(button).color,
  }));
  assert.deepEqual(pendingButtonStyle, { background: 'rgb(104, 105, 220)', color: 'rgb(255, 255, 255)' }, 'disabled saving button keeps readable brand contrast');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  assert.equal(await rawCreateSave.locator('.button-spinner').evaluate(spinner => getComputedStyle(spinner).animationName), 'none', 'spinner respects reduced-motion preference');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  assert.equal(await createDialog.locator('form').getAttribute('aria-busy'), 'true');
  assert.equal(await createDialog.locator('[data-close]').isDisabled(), true, 'cancel is disabled while the create request is pending');
  await captureLoading(page, '01-raw-customer-saving.png');
  await createDialog.locator('form').evaluate(form => form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
  assert.equal(rawCreateRequests, 1, 'a repeated submit is ignored while raw customer creation is pending');
  releaseRawCreate();
  await createDialog.waitFor({ state: 'detached' });
  await page.unroute('**/api/generated/screens');
  let rawRow = page.locator('#screen tbody tr').filter({ hasText: 'QA CRM raw loading' });
  await rawRow.waitFor();

  await rawRow.getByRole('button', { name: 'Sửa' }).click();
  const editDialog = page.locator('.crm-customer-modal');
  await editDialog.waitFor();
  await editDialog.locator('[name=full_name]').fill('QA CRM raw loading updated');
  let releaseRawEdit;
  let rawEditIntercepted;
  const rawEditInterceptedPromise = new Promise(resolve => { rawEditIntercepted = resolve; });
  await page.route('**/api/generated/screens/*', async route => {
    if (route.request().method() !== 'POST') return route.continue();
    rawEditIntercepted();
    await new Promise(resolve => { releaseRawEdit = resolve; });
    await route.continue();
  });
  await editDialog.locator('[type=submit]').click();
  const rawEditSave = editDialog.locator('[type=submit]');
  await rawEditInterceptedPromise;
  await page.waitForFunction(() => {
    const button = document.querySelector('.crm-customer-modal [type=submit]');
    return button?.disabled && button.classList.contains('is-loading') && button.getAttribute('aria-busy') === 'true';
  });
  assert.match(await rawEditSave.innerText(), /Đang lưu/);
  assert.equal(await rawEditSave.locator('.button-spinner').count(), 1);
  releaseRawEdit();
  await editDialog.waitFor({ state: 'detached' });
  await page.unroute('**/api/generated/screens/*');
  rawRow = page.locator('#screen tbody tr').filter({ hasText: 'QA CRM raw loading updated' });
  await rawRow.waitFor();

  await page.getByRole('tab', { name: 'Lịch sử chăm sóc' }).click();
  await page.getByRole('button', { name: 'Tạo lịch sử chăm sóc', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Tạo lịch sử chăm sóc', exact: true }).click();
  const historyDialog = page.locator('.crm-customer-modal');
  await historyDialog.waitFor();
  await historyDialog.locator('[name=id]').selectOption(String(customer.id));
  await historyDialog.locator('[name=note]').fill('QA CRM busy indicator and duplicate prevention');
  let releaseHistory;
  let historyIntercepted;
  const historyInterceptedPromise = new Promise(resolve => { historyIntercepted = resolve; });
  let historyRequests = 0;
  await page.route('**/api/potential-customers/*/followups', async route => {
    if (route.request().method() !== 'POST') return route.continue();
    historyRequests += 1;
    historyIntercepted();
    await new Promise(resolve => { releaseHistory = resolve; });
    await route.continue();
  });
  await historyDialog.locator('[type=submit]').click();
  const historySave = historyDialog.locator('[type=submit]');
  await historyInterceptedPromise;
  await page.waitForFunction(() => {
    const button = document.querySelector('.crm-customer-modal [type=submit]');
    return button?.disabled && button.classList.contains('is-loading') && button.getAttribute('aria-busy') === 'true';
  });
  assert.match(await historySave.innerText(), /Đang lưu/);
  assert.equal(await historySave.locator('.button-spinner').count(), 1);
  assert.equal(await historyDialog.locator('form').getAttribute('aria-busy'), 'true');
  assert.equal(await historyDialog.locator('[data-close]').isDisabled(), true, 'cancel is disabled while the care-history request is pending');
  await captureLoading(page, '02-care-history-saving.png');
  await historyDialog.locator('form').evaluate(form => form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
  assert.equal(historyRequests, 1, 'a repeated submit is ignored while care history is pending');
  releaseHistory();
  await historyDialog.waitFor({ state: 'detached' });
  await page.unroute('**/api/potential-customers/*/followups');
  await page.getByText('QA CRM busy indicator and duplicate prevention', { exact: true }).waitFor();
  await page.reload({ waitUntil: 'networkidle' });
  await page.getByText('QA CRM busy indicator and duplicate prevention', { exact: true }).waitFor();
  const followupCount = await page.evaluate(async id => (await window.CenterEdu.api(`/api/potential-customers/${id}`)).data.followups
    .filter(item => item.note === 'QA CRM busy indicator and duplicate prevention').length, customer.id);
  assert.equal(followupCount, 1, 'only one care-history item was saved after repeated submit');

  await page.getByRole('button', { name: 'Tạo lịch sử chăm sóc', exact: true }).click();
  const failedDialog = page.locator('.crm-customer-modal');
  await failedDialog.waitFor();
  await failedDialog.locator('[name=id]').selectOption(String(customer.id));
  await failedDialog.locator('[name=note]').fill('QA expected failure, no record saved');
  await page.route('**/api/potential-customers/*/followups', async route => {
    if (route.request().method() !== 'POST') return route.continue();
    await route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ ok: false, error: { message: 'QA simulated save failure' } }) });
  });
  await failedDialog.locator('[type=submit]').click();
  await failedDialog.getByRole('alert').filter({ hasText: 'QA simulated save failure' }).waitFor();
  const recoveredSave = failedDialog.locator('[type=submit]');
  assert.equal(await recoveredSave.isEnabled(), true, 'failed save re-enables retry');
  assert.equal(await recoveredSave.getAttribute('aria-busy'), null);
  assert.equal(await recoveredSave.locator('.button-spinner').count(), 0);
  assert.equal(await failedDialog.locator('[data-close]').isEnabled(), true, 'failure restores the cancel action');
  assert.equal(await failedDialog.locator('form').getAttribute('aria-busy'), null);
  await page.setViewportSize({ width: 390, height: 844 });
  const mobileLayout = await page.evaluate(() => ({
    overflow: document.documentElement.scrollWidth - innerWidth,
    dialog: document.querySelector('.crm-customer-modal').getBoundingClientRect().toJSON(),
  }));
  assert.ok(mobileLayout.overflow <= 1, `history modal overflows at 390 px: ${JSON.stringify(mobileLayout)}`);
  assert.ok(mobileLayout.dialog.left >= 0 && mobileLayout.dialog.right <= 390, `history modal exceeds the mobile viewport: ${JSON.stringify(mobileLayout)}`);
  await failedDialog.locator('[data-close]').click();
  assert.deepEqual(pageErrors, []);
  console.log('PASS CRM raw create/edit and care history: submit spinners, aria-busy, duplicate prevention, error recovery, reload, zero page errors');
} finally {
  await browser?.close();
  server.kill('SIGTERM');
  await new Promise(resolve => server.once('exit', resolve));
  rmSync(dir, { recursive: true, force: true });
}
