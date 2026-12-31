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
const dir = mkdtempSync(join(tmpdir(), 'center-edu-motion-policy-'));
const password = 'motion-policy-disposable-admin';
const captureDir = process.env.CENTER_EDU_VISUAL_CAPTURE_DIR || join(root, 'docs/qa/easyup-motion-20261226/screenshots');
const probe = net.createServer();
await new Promise(resolve => probe.listen(0, '127.0.0.1', resolve));
const port = probe.address().port;
await new Promise(resolve => probe.close(resolve));
const base = `http://127.0.0.1:${port}`;
const server = spawn('python3', ['app.py', '--host', '127.0.0.1', '--port', String(port), '--db', join(dir, 'motion.sqlite3'), '--production-bootstrap'], {
  cwd: root,
  env: { ...process.env, CENTER_EDU_ADMIN_PASSWORD: password },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let serverOutput = '';
server.stdout.on('data', chunk => { serverOutput += String(chunk); });
server.stderr.on('data', chunk => { serverOutput += String(chunk); });
let browser;

async function waitForServer() {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    if (server.exitCode !== null) throw new Error(`Temporary server exited: ${serverOutput}`);
    try { if ((await fetch(`${base}/api/health`)).ok) return; } catch { /* startup */ }
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error(`Temporary server did not start: ${serverOutput}`);
}

async function login(page) {
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  await page.locator('[name=login]').fill('admin');
  await page.locator('[name=password]').fill(password);
  await page.locator('#login-form button[type=submit]').click();
  await page.locator('#main-view:not([hidden])').waitFor();
}

async function capture(page, name) {
  await page.locator('#request-feedback').waitFor({ state: 'hidden' });
  await page.waitForTimeout(220);
  mkdirSync(captureDir, { recursive: true });
  await page.screenshot({ path: join(captureDir, name), animations: 'allow' });
}

async function assertDialogEndFieldReachable(dialog, viewportLabel) {
  const geometry = await dialog.evaluate(async node => {
    const actions = node.querySelector('.form-actions');
    const controls = [...node.querySelectorAll('form input:not([type="hidden"]):not([type="radio"]):not([type="checkbox"]), form select, form textarea')]
      .filter(control => control.getClientRects().length && !actions?.contains(control));
    node.scrollTop = node.scrollHeight;
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const last = controls.at(-1);
    const fieldBottom = last?.getBoundingClientRect().bottom;
    const actionsTop = actions?.getBoundingClientRect().top;
    return {
      scrollable: node.scrollHeight > node.clientHeight,
      atBottom: node.scrollTop >= node.scrollHeight - node.clientHeight - 1,
      lastField: last?.closest('label')?.innerText.trim() || last?.name || '',
      fieldBottom,
      actionsTop,
    };
  });
  assert.equal(geometry.scrollable, true, `${viewportLabel}: long create form should scroll`);
  assert.equal(geometry.atBottom, true, `${viewportLabel}: modal should reach its end`);
  assert.ok(geometry.fieldBottom <= geometry.actionsTop, `${viewportLabel}: last field ${geometry.lastField} is covered by the sticky actions (${geometry.fieldBottom} > ${geometry.actionsTop})`);
  return geometry;
}

try {
  await waitForServer();
  browser = await chromium.launch({ headless: true });

  const normal = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  normal.setDefaultTimeout(10000);
  const pageErrors = [];
  const businessWrites = [];
  let trackWrites = false;
  normal.on('pageerror', error => pageErrors.push(error.message));
  normal.on('request', request => {
    if (trackWrites && !['GET', 'HEAD', 'OPTIONS'].includes(request.method())) {
      businessWrites.push(`${request.method()} ${new URL(request.url()).pathname}`);
    }
  });
  await normal.goto(base, { waitUntil: 'domcontentloaded' });
  const emptyBrandLoginLogo = normal.locator('.login-logo');
  assert.equal(await emptyBrandLoginLogo.getAttribute('hidden'), '', 'an empty center brand should hide the reference login logo wrapper');
  assert.equal(await emptyBrandLoginLogo.locator('img').getAttribute('src'), null, 'an empty center brand should not retain the reference login image');
  assert.equal((await normal.locator('#login-brand-name').innerText()).trim(), 'Center EDU');
  if (process.env.CENTER_EDU_VISUAL_CAPTURE_DIR) {
    mkdirSync(captureDir, { recursive: true });
    await normal.screenshot({ path: join(captureDir, '00-empty-tenant-login-desktop.png'), fullPage: true });
  }
  await normal.locator('[name=login]').fill('admin');
  await normal.locator('[name=password]').fill(password);
  await normal.locator('#login-form button[type=submit]').click();
  await normal.locator('#main-view:not([hidden])').waitFor();
  assert.equal(await normal.locator('.brand-mark').isVisible(), false, 'an empty center brand should not show the old reference shell logo');
  assert.equal(await normal.locator('.brand-mark img').getAttribute('src'), null, 'an empty center brand should not retain the reference shell image');
  trackWrites = true;
  await normal.evaluate(() => {
    window.__routeMotionCalls = [];
    const original = animateRouteContent;
    animateRouteContent = screen => {
      window.__routeMotionCalls.push({ present: !!screen, current: screen === document.querySelector('#screen'), before: screen?.className });
      original(screen);
      window.__routeMotionCalls.at(-1).after = screen?.className;
      window.__routeMotionCalls.at(-1).animationName = screen ? getComputedStyle(screen).animationName : '';
      window.__routeMotionCalls.at(-1).display = screen ? getComputedStyle(screen).display : '';
      window.__routeMotionCalls.at(-1).duration = screen ? getComputedStyle(screen).animationDuration : '';
    };
  });
  await normal.evaluate(() => navigate('/crm/potential/index'));
  const routeMotion = await normal.evaluate(() => window.__routeMotionCalls[0]);
  assert.equal(routeMotion.present, true, 'route transition invokes the animation helper');
  assert.equal(routeMotion.current, true, 'route transition animates the active screen');
  assert.match(routeMotion.after, /route-content-enter/);
  assert.equal(routeMotion.animationName, 'easyup-route-enter');
  assert.equal(routeMotion.duration, '0.18s');
  await normal.locator('#add-potential').waitFor({ state: 'visible' });
  await normal.waitForTimeout(300);
  assert.equal(await normal.locator('#screen').evaluate(screen => screen.classList.contains('route-content-enter')), false, 'route entrance class is removed after animation');
  await capture(normal, '01-route-entry-desktop.png');

  await normal.evaluate(() => render());
  assert.equal(await normal.locator('#screen').evaluate(screen => screen.classList.contains('route-content-enter')), false, 'a same-route data render does not replay route entrance');

  await normal.locator('#add-potential').click();
  const dialog = normal.locator('.modal-backdrop .modal').last();
  await dialog.waitFor({ state: 'visible' });
  const modalMotion = await normal.locator('.modal-backdrop').last().evaluate(backdrop => ({
    backdrop: getComputedStyle(backdrop).animationName,
    dialog: getComputedStyle(backdrop.querySelector('.modal')).animationName,
  }));
  assert.deepEqual(modalMotion, { backdrop: 'easyup-modal-backdrop-enter', dialog: 'easyup-modal-enter' });
  await capture(normal, '02-create-dialog-entry-desktop.png');
  await assertDialogEndFieldReachable(dialog, 'desktop');
  await capture(normal, '02b-create-dialog-end-desktop.png');
  await dialog.getByRole('button', { name: 'Hủy' }).click();
  await normal.locator('.modal-backdrop').waitFor({ state: 'detached' });

  const trainingGroup = normal.locator('#reference-nav .nav-rail-group[data-group="Đào tạo"]');
  await trainingGroup.locator('.nav-rail-item').hover();
  const flyout = trainingGroup.locator('.nav-flyout');
  await flyout.waitFor({ state: 'visible' });
  assert.equal(await flyout.evaluate(node => getComputedStyle(node).animationName), 'easyup-flyout-enter');
  await capture(normal, '03-training-flyout-entry-desktop.png');

  await normal.mouse.move(700, 30);
  await normal.locator('.topbar-icon[title="Thông báo"]').click();
  const notifications = normal.locator('.notification-dropdown');
  await notifications.waitFor({ state: 'visible' });
  assert.equal(await notifications.evaluate(node => getComputedStyle(node).animationName), 'easyup-dropdown-enter');
  await capture(normal, '04-notification-dropdown-entry-desktop.png');
  await normal.keyboard.press('Escape');
  await notifications.waitFor({ state: 'detached' });

  const avatarSummary = normal.locator('.avatar-menu summary');
  await avatarSummary.click();
  const avatarDropdown = normal.locator('.avatar-dropdown');
  await avatarDropdown.waitFor({ state: 'visible' });
  assert.equal(await avatarDropdown.evaluate(node => getComputedStyle(node).animationName), 'easyup-dropdown-enter');
  assert.deepEqual(await avatarDropdown.locator('.avatar-head b, .avatar-head small').evaluateAll(nodes => nodes.map(node => getComputedStyle(node).display)), ['block', 'block'], 'account name and role are shown on separate lines');
  await capture(normal, '05-account-dropdown-entry-desktop.png');
  await avatarSummary.click();
  assert.deepEqual(pageErrors, [], `browser page errors: ${pageErrors.join('; ')}`);
  assert.deepEqual(businessWrites, [], `no business records should be changed: ${businessWrites.join('; ')}`);
  await normal.close();

  const reducedContext = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  const reduced = await reducedContext.newPage();
  reduced.setDefaultTimeout(10000);
  reduced.on('pageerror', error => pageErrors.push(error.message));
  await login(reduced);
  await reduced.evaluate(() => navigate('/crm/potential/index'));
  await reduced.locator('#add-potential').waitFor({ state: 'visible' });
  assert.equal(await reduced.locator('#screen').evaluate(screen => screen.classList.contains('route-content-enter')), false, 'route entrance is skipped for reduced motion');
  await reduced.locator('#add-potential').click();
  const reducedDialog = reduced.locator('.modal-backdrop .modal').last();
  await reducedDialog.waitFor({ state: 'visible' });
  assert.equal(await reduced.locator('.modal-backdrop').last().evaluate(node => getComputedStyle(node).animationName), 'none');
  assert.equal(await reducedDialog.evaluate(node => getComputedStyle(node).animationName), 'none');
  await capture(reduced, '04-reduced-motion-dialog-mobile.png');
  await assertDialogEndFieldReachable(reducedDialog, '390px mobile');
  await capture(reduced, '04b-reduced-motion-dialog-end-mobile.png');
  await reduced.getByRole('button', { name: 'Hủy' }).click();
  await reduced.locator('.modal-backdrop').waitFor({ state: 'detached' });
  await reduced.locator('#sidebar-toggle').click();
  await reduced.locator('#reference-nav .nav-rail-group[data-group="Đào tạo"] .nav-rail-item').click();
  const reducedFlyout = reduced.locator('#reference-nav .nav-rail-group[data-group="Đào tạo"] .nav-flyout');
  await reducedFlyout.waitFor({ state: 'visible' });
  assert.equal(await reducedFlyout.evaluate(node => getComputedStyle(node).animationName), 'none');
  await reduced.locator('#reference-nav .nav-rail-group[data-group="Đào tạo"] .nav-rail-item').click();
  await reduced.mouse.move(200, 30);
  await reduced.locator('.topbar-icon[title="Thông báo"]').click();
  const reducedNotifications = reduced.locator('.notification-dropdown');
  await reducedNotifications.waitFor({ state: 'visible' });
  assert.equal(await reducedNotifications.evaluate(node => getComputedStyle(node).animationName), 'none');
  await reduced.keyboard.press('Escape');
  await reducedNotifications.waitFor({ state: 'detached' });
  await reduced.locator('.avatar-menu summary').click();
  assert.equal(await reduced.locator('.avatar-dropdown').evaluate(node => getComputedStyle(node).animationName), 'none');
  assert.deepEqual(pageErrors, [], `browser page errors: ${pageErrors.join('; ')}`);
  await reducedContext.close();

  console.log(JSON.stringify({
    status: 'PASS',
    checks: [
      'route entry animates once and clears',
      'same-route render does not replay route animation',
      'create modal backdrop and dialog animate',
      'training navigation flyout animates',
      'notification and account dropdowns animate',
      'reduced-motion disables route, modal, flyout, notification, and account dropdown animation',
      'dialog end fields remain reachable above sticky actions at desktop and 390px mobile',
      'account name and role display on separate lines',
      'no business writes and no browser page errors',
    ],
    screenshots: captureDir,
  }, null, 2));
} finally {
  await browser?.close();
  server.kill('SIGTERM');
  await new Promise(resolve => {
    if (server.exitCode !== null) return resolve();
    const timer = setTimeout(resolve, 4000);
    server.once('exit', () => { clearTimeout(timer); resolve(); });
  });
  if (server.exitCode === null) server.kill('SIGKILL');
  rmSync(dir, { recursive: true, force: true });
}
