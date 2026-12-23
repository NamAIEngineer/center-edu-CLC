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
const dir = mkdtempSync(join(tmpdir(), 'center-edu-route-owner-'));
const password = 'route-owner-disposable-admin';
const probe = net.createServer();
await new Promise(resolve => probe.listen(0, '127.0.0.1', resolve));
const port = probe.address().port;
await new Promise(resolve => probe.close(resolve));
const base = `http://127.0.0.1:${port}`;
const server = spawn('python3', ['app.py', '--host', '127.0.0.1', '--port', String(port), '--db', join(dir, 'route-owner.sqlite3')], {
  cwd: root,
  env: { ...process.env, CENTER_EDU_DEMO_PASSWORD: password },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let serverOutput = '';
server.stdout.on('data', chunk => { serverOutput += String(chunk); });
server.stderr.on('data', chunk => { serverOutput += String(chunk); });
const evidence = process.env.CENTER_EDU_VISUAL_CAPTURE_DIR;
let browser;

async function waitForServer() {
  for (let attempt = 0; attempt < 100; attempt++) {
    if (server.exitCode !== null) throw new Error(`Temporary server exited: ${serverOutput}`);
    try { if ((await fetch(`${base}/api/health`)).ok) return; } catch { /* startup */ }
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error(`Temporary server did not start: ${serverOutput}`);
}

try {
  await waitForServer();
  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  const writes = [];
  let trackBusinessWrites = false;
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => {
    if (trackBusinessWrites && !['GET', 'HEAD', 'OPTIONS'].includes(request.method())) writes.push(`${request.method()} ${new URL(request.url()).pathname}`);
  });
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  await page.locator('[name=login]').fill('admin');
  await page.locator('[name=password]').fill(password);
  await page.locator('#login-form button[type=submit]').click();
  await page.locator('#main-view:not([hidden])').waitFor();
  trackBusinessWrites = true;

  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.evaluate(() => navigate('/training/pending_enrollment/index'));
    await page.waitForFunction(() => document.querySelector('#screen')?.dataset.trainingObservedRoute === '/training/pending_enrollment/index');
    await page.evaluate(() => navigate('/crm/potential/index'));
    const createButton = page.locator('#add-potential');
    await createButton.waitFor({ state: 'visible' });
    // Wait beyond the delayed training-control reconciliation timers.
    await page.waitForTimeout(1900);
    await createButton.waitFor({ state: 'visible' });
    assert.equal(await page.locator('#screen .potential-filters').count(), 1, 'CRM keeps its own filter strip after leaving Training');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width, `${width}px CRM page should not overflow horizontally`);
    if (evidence) {
      mkdirSync(evidence, { recursive: true });
      await page.screenshot({ path: join(evidence, `crm-potential-after-training-${width}.png`), fullPage: true });
    }
    await createButton.click();
    const dialog = page.locator('.modal-backdrop [role=dialog], .modal-backdrop .modal').first();
    await dialog.waitFor({ state: 'visible' });
    assert.match(await dialog.innerText(), /Tạo khách hàng tiềm năng/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width, `${width}px CRM create form should fit the viewport`);
    if (evidence) await page.screenshot({ path: join(evidence, `crm-create-form-after-training-${width}.png`), fullPage: true });
    await dialog.getByRole('button', { name: 'Hủy' }).click();
    await page.locator('.modal-backdrop').waitFor({ state: 'detached' });
  }
  assert.deepEqual(errors, [], `browser page errors: ${errors.join('; ')}`);
  assert.deepEqual(writes, [], `no business writes expected after login: ${writes.join('; ')}`);
  console.log(`PASS route ownership across Training -> CRM at 1440/390px; delayed callbacks preserved the prospect create action; no business writes or page errors${evidence ? `; screenshots: ${evidence}` : ''}`);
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
