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
const dir = mkdtempSync(join(tmpdir(), 'center-edu-feedback-login-permissions-'));
const adminPassword = 'feedback-disposable-admin';
const staffPassword = 'feedback-disposable-staff';
const probe = net.createServer();
await new Promise(resolve => probe.listen(0, '127.0.0.1', resolve));
const port = probe.address().port;
await new Promise(resolve => probe.close(resolve));
const base = `http://127.0.0.1:${port}`;
const server = spawn('python3', ['app.py', '--host', '127.0.0.1', '--port', String(port), '--db', join(dir, 'feedback.sqlite3')], {
  cwd: root,
  env: { ...process.env, CENTER_EDU_DEMO_PASSWORD: adminPassword },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let serverOutput = '';
server.stdout.on('data', chunk => { serverOutput += String(chunk); });
server.stderr.on('data', chunk => { serverOutput += String(chunk); });
const evidence = process.env.CENTER_EDU_VISUAL_CAPTURE_DIR || join(root, 'docs/qa/customer-feedback-login-permissions-20261222/screenshots');
let browser;

async function waitForServer() {
  for (let attempt = 0; attempt < 100; attempt++) {
    if (server.exitCode !== null) throw new Error(`Temporary server exited: ${serverOutput}`);
    try { if ((await fetch(`${base}/api/health`)).ok) return; } catch { /* startup */ }
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error(`Temporary server did not start: ${serverOutput}`);
}

async function screenshot(page, name) {
  await page.locator('#request-feedback').waitFor({ state: 'hidden' });
  await page.waitForFunction(() => !document.querySelector('#toast')?.classList.contains('show'));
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

  const title = page.locator('#login-brand-name');
  const desktopTitleSize = await title.evaluate(element => parseFloat(getComputedStyle(element).fontSize));
  assert.ok(Math.abs(desktopTitleSize - 25.92) < 0.1, `desktop login heading should be about 26px, got ${desktopTitleSize}px`);
  await screenshot(page, '01-login-desktop.png');
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(await title.evaluate(element => getComputedStyle(element).fontSize), '21px', 'mobile login heading should stay at the readable 21px floor');
  await screenshot(page, '02-login-mobile.png');

  await page.emulateMedia({ reducedMotion: 'reduce' });
  const readLoadingMotion = () => page.evaluate(() => {
    const classes = ['parent-spinner', 'homework-spinner', 'homework-spinner homework-spinner-light', 'evaluation-loading-dot', 'button-spinner'];
    const animations = Object.fromEntries(classes.map(className => {
      const probe = document.createElement('span');
      probe.className = className;
      document.body.append(probe);
      const style = getComputedStyle(probe);
      const result = { duration: style.animationDuration, iterations: style.animationIterationCount, name: style.animationName };
      probe.remove();
      return [className, result];
    }));
    const wizard = document.createElement('div');
    wizard.className = 'training-wizard-actions';
    wizard.innerHTML = '<button class="is-loading"></button>';
    document.body.append(wizard);
    const wizardStyle = getComputedStyle(wizard.querySelector('button'), '::after');
    animations['training-wizard-actions .is-loading::after'] = {
      duration: wizardStyle.animationDuration,
      iterations: wizardStyle.animationIterationCount,
      name: wizardStyle.animationName,
    };
    wizard.remove();
    const probe = document.createElement('div');
    probe.style.transition = 'opacity 5s ease';
    document.body.append(probe);
    const transitionDuration = getComputedStyle(probe).transitionDuration;
    probe.remove();
    return { animations, transitionDuration, scrollBehavior: getComputedStyle(document.documentElement).scrollBehavior };
  });
  const reducedMotion = await readLoadingMotion();
  for (const [selector, style] of Object.entries(reducedMotion.animations)) {
    assert.ok(parseFloat(style.duration) < 0.001, `reduced-motion should shorten ${selector} animation, got ${style.duration}`);
    assert.equal(style.iterations, '1', `reduced-motion should stop repeating ${selector}`);
  }
  assert.ok(parseFloat(reducedMotion.transitionDuration) < 0.001, 'reduced-motion should shorten component transitions');
  assert.equal(reducedMotion.scrollBehavior, 'auto', 'reduced-motion should disable animated scrolling');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const defaultMotion = await readLoadingMotion();
  const expectedDurations = {
    'parent-spinner': '0.8s',
    'homework-spinner': '0.7s',
    'homework-spinner homework-spinner-light': '0.7s',
    'evaluation-loading-dot': '0.7s',
    'button-spinner': '0.65s',
    'training-wizard-actions .is-loading::after': '0.65s',
  };
  for (const [selector, duration] of Object.entries(expectedDurations)) {
    assert.equal(defaultMotion.animations[selector].duration, duration, `default ${selector} animation should remain unchanged`);
    assert.equal(defaultMotion.animations[selector].iterations, 'infinite', `default ${selector} spinner should remain continuous`);
  }
  assert.equal(defaultMotion.transitionDuration, '5s', 'default component transition should remain unchanged');

  await page.locator('[name=login]').fill('admin');
  await page.locator('[name=password]').fill(adminPassword);
  await page.locator('#login-form button[type=submit]').click();
  await page.locator('#main-view:not([hidden])').waitFor();
  await page.evaluate(() => navigate('/center/staff'));
  await page.locator('#add-staff').waitFor();
  await page.locator('#add-staff').click();

  const dialog = page.locator('.modal-backdrop');
  await dialog.waitFor();
  const roleInputs = dialog.locator('.staff-permission-options input[type=checkbox]');
  assert.equal(await roleInputs.count(), 7, 'admin should be able to grant each of the seven permission groups');
  await page.getByLabel('Quản lý trung tâm').check();
  await page.getByLabel('Quản lý tài chính').check();
  await page.getByLabel('Quản lý khách hàng tiềm năng').check();
  assert.equal(await dialog.locator('[name=roles]:checked').count(), 3, 'three permission groups must stay selected through ordinary independent clicks');
  await screenshot(page, '02-admin-create-three-groups-selected.png');

  const suffix = String(Date.now());
  const managerUsername = `QA-MANAGER-${suffix}`;
  await dialog.locator('[name=fullname]').fill('Nhân viên kiểm thử quyền');
  await dialog.locator('[name=email]').fill(`qa-perm-${suffix}@example.test`);
  await dialog.locator('[name=username]').fill(managerUsername);
  await dialog.locator('[name=password]').fill(staffPassword);
  await dialog.locator('[name=code]').fill(`QA-MANAGER-${suffix}`);
  await dialog.locator('form button.primary').click();
  await dialog.waitFor({ state: 'detached' });
  const expectedRoles = ['Quản lý khách hàng tiềm năng', 'Quản lý tài chính', 'Quản lý trung tâm'];
  const manager = await page.evaluate(async login => (await CenterEdu.api('/api/staff')).data.find(item => item.username === login), managerUsername);
  assert.ok(manager?.id, 'admin should save a staff account with multiple permission groups');
  assert.deepEqual([...manager.roles].sort(), [...expectedRoles].sort(), 'both administrator-selected groups should be stored by the API');
  const managerRow = page.locator('tr').filter({ hasText: managerUsername });
  await managerRow.waitFor();
  await page.setViewportSize({ width: 1440, height: 1000 });
  await managerRow.locator('button.small-action.staff-edit').click();
  const editDialog = page.locator('.modal-backdrop');
  await editDialog.waitFor();
  const editRoles = editDialog.locator('.staff-permission-options input[type=checkbox]');
  assert.equal(await editRoles.count(), 7, 'admin should be able to edit permission groups for an existing staff account');
  assert.deepEqual(await editDialog.locator('[name=roles]:checked').evaluateAll(items => items.map(item => item.value).sort()), [...expectedRoles].sort(), 'existing permission groups should be loaded as selected');
  await screenshot(page, '03-admin-edit-existing-staff-permissions.png');
  await editDialog.getByLabel('Quản lý tài chính').uncheck();
  await editDialog.getByLabel('Quản lý khách hàng tiềm năng').uncheck();
  await editDialog.locator('form button.primary').click();
  await editDialog.waitFor({ state: 'detached' });
  let managerAfterEdit = await page.evaluate(async login => (await CenterEdu.api('/api/staff')).data.find(item => item.username === login), managerUsername);
  const remainingRoles = ['Quản lý trung tâm'];
  assert.deepEqual(managerAfterEdit.roles, remainingRoles, 'admin edit should persist the selected group change');
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.locator('#main-view:not([hidden])').waitFor();
  await page.evaluate(() => navigate('/center/staff'));
  managerAfterEdit = await page.evaluate(async login => (await CenterEdu.api('/api/staff')).data.find(item => item.username === login), managerUsername);
  assert.deepEqual(managerAfterEdit.roles, remainingRoles, 'edited groups should survive a browser reload');
  await page.locator('tr').filter({ hasText: managerUsername }).waitFor();
  await screenshot(page, '05-admin-list-after-permission-edit.png');

  await page.locator('.avatar-menu summary').click();
  assert.equal(await page.locator('.avatar-menu').evaluate(menu => menu.open), true, 'the account menu should open before logout');
  await screenshot(page, '06-account-menu-open-before-logout.png');
  await page.locator('#logout').click();
  await page.locator('#login-view:not([hidden])').waitFor();
  await page.goto(`${base}/login`, { waitUntil: 'domcontentloaded' });
  await page.locator('#login-view:not([hidden])').waitFor();
  await page.locator('[name=login]').fill(managerUsername);
  await page.locator('[name=password]').fill(staffPassword);
  await page.locator('#login-form button[type=submit]').click();
  await page.locator('#main-view:not([hidden])').waitFor();
  await page.waitForURL(url => url.pathname !== '/login');
  await page.waitForFunction(() => {
    const screen = document.querySelector('#screen');
    return screen?.children.length > 0 && !screen.querySelector('.empty')?.textContent?.includes('Đang tải dữ liệu…');
  });
  assert.notEqual(new URL(page.url()).pathname, '/login', 'staff login should replace the non-app /login route with a route allowed by its saved permissions');
  assert.equal(await page.locator('.access-denied').count(), 0, 'staff login should render the allowed landing route instead of access denied');
  assert.equal(await page.locator('.avatar-menu').evaluate(menu => menu.open), false, 'the account menu should close after logout and stay closed for the next user');
  await screenshot(page, '07-account-menu-closed-after-login.png');
  await page.evaluate(() => navigate('/center/staff'));
  await page.locator('#add-staff').waitFor();
  await page.locator('#add-staff').click();
  const managerDialog = page.locator('.modal-backdrop');
  const managerOptions = managerDialog.locator('.staff-permission-options input[type=checkbox]');
  const managerGroups = await managerOptions.evaluateAll(items => items.map(item => item.value));
  assert.deepEqual(managerGroups, ['Quản lý trung tâm'], 'staff managers should only receive permission groups they currently hold');
  await managerDialog.getByLabel('Quản lý trung tâm').check();
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390, 'mobile permission form should not overflow horizontally');
  await screenshot(page, '03-staff-create-multi-permission-mobile.png');
  await page.setViewportSize({ width: 1440, height: 1000 });
  const employeeUsername = `QA-STAFF-${suffix}`;
  await managerDialog.locator('[name=fullname]').fill('Nhân viên tổng hợp kiểm thử');
  await managerDialog.locator('[name=email]').fill(`qa-staff-${suffix}@example.test`);
  await managerDialog.locator('[name=username]').fill(employeeUsername);
  await managerDialog.locator('[name=password]').fill('feedback-disposable-employee');
  await managerDialog.locator('[name=code]').fill(`QA-STAFF-${suffix}`);
  await managerDialog.locator('form button.primary').click();
  await managerDialog.waitFor({ state: 'detached' });

  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.locator('#main-view:not([hidden])').waitFor();
  await page.evaluate(() => navigate('/center/staff'));
  await page.locator('tr').filter({ hasText: employeeUsername }).waitFor();
  const persisted = await page.evaluate(async login => (await CenterEdu.api('/api/staff')).data.find(item => item.username === login), employeeUsername);
  assert.ok(persisted?.id, 'manager should save another staff account');
  assert.deepEqual(persisted.roles, remainingRoles, 'manager-selected groups should persist across reload');
  assert.equal(errors.length, 0, `browser page errors: ${errors.join('; ')}`);
  await screenshot(page, '04-staff-list-after-save.png');
  console.log(`PASS login heading and multi-permission staff create/reload; screenshots: ${evidence}`);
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
