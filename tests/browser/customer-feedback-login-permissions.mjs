import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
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

  const rememberLogin = page.locator('#remember-login');
  assert.equal(await rememberLogin.isChecked(), false, 'remember account should start unchecked without a saved login');
  const rememberVisual = () => rememberLogin.evaluate(input => ({
    background: getComputedStyle(input).backgroundColor,
    border: getComputedStyle(input).borderColor,
    checkmark: getComputedStyle(input, '::after').content,
  }));
  const uncheckedRememberVisual = await rememberVisual();
  assert.equal(uncheckedRememberVisual.background, 'rgb(255, 255, 255)', 'unchecked remember account should look empty');
  assert.notEqual(uncheckedRememberVisual.border, 'rgba(0, 0, 0, 0)', 'unchecked remember account should have a visible border');
  assert.equal(uncheckedRememberVisual.checkmark, 'none', 'unchecked remember account should not show a checkmark');
  await screenshot(page, '00-login-remember-unchecked.png');
  await rememberLogin.check();
  const checkedRememberVisual = await rememberVisual();
  assert.equal(checkedRememberVisual.background, 'rgb(76, 135, 185)', 'checked remember account should use its selected color');
  assert.equal(checkedRememberVisual.checkmark, '"✓"', 'checked remember account should show a checkmark');
  await screenshot(page, '00-login-remember-checked.png');
  await rememberLogin.uncheck();

  await page.locator('[name=login]').fill('admin');
  await page.locator('[name=password]').fill(adminPassword);
  await page.locator('#login-form button[type=submit]').click();
  await page.locator('#main-view:not([hidden])').waitFor();
  let logoData = '';
  if (process.env.CENTER_EDU_TEST_BRAND_LOGO_PATH) {
    const extension = process.env.CENTER_EDU_TEST_BRAND_LOGO_PATH.split('.').pop().toLowerCase();
    const mime = extension === 'webp' ? 'image/webp' : extension === 'jpg' || extension === 'jpeg' ? 'image/jpeg' : 'image/png';
    logoData = `data:${mime};base64,${readFileSync(process.env.CENTER_EDU_TEST_BRAND_LOGO_PATH).toString('base64')}`;
  }
  const brand = await page.evaluate(async logo => (await CenterEdu.api('/api/brand', { method: 'POST', body: {
    name: 'Hệ thống anh ngữ Quốc tế EasyUp English',
    address: '175 Ngọc chi, Vĩnh Thanh, Hà Nội',
    hotline: '0867678896', website: 'www.easyupenglish.edu.vn',
    ...(logo ? { logo_data: logo } : {}),
  } })).data, logoData);
  assert.equal(brand.name, 'Hệ thống anh ngữ Quốc tế EasyUp English');
  assert.equal(brand.website, 'https://www.easyupenglish.edu.vn');
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.locator('#main-view:not([hidden])').waitFor();
  await page.locator('.avatar-menu summary').click();
  await page.locator('#logout').click();
  await page.locator('#login-view:not([hidden])').waitFor();

  const title = page.locator('#login-brand-name');
  assert.equal(await title.textContent(), 'Hệ thống anh ngữ Quốc tế EasyUp English', 'login heading should use the saved EasyUp center name');
  if (logoData) {
    assert.equal(await page.locator('.login-logo img').evaluate(image => image.complete && image.naturalWidth > 0), true, 'EasyUp logo should load on login');
    assert.equal(await page.locator('.brand-mark img').evaluate(image => image.complete && image.naturalWidth > 0), true, 'EasyUp logo should load in the staff header');
  }
  const desktopTitleSize = await title.evaluate(element => parseFloat(getComputedStyle(element).fontSize));
  assert.ok(Math.abs(desktopTitleSize - 25.92) < 0.1, `desktop login heading should be about 26px, got ${desktopTitleSize}px`);
  await screenshot(page, '01-login-desktop.png');
  await rememberLogin.check();
  await screenshot(page, '01-login-desktop-remember-checked.png');
  await rememberLogin.uncheck();
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(await title.evaluate(element => getComputedStyle(element).fontSize), '21px', 'mobile login heading should stay at the readable 21px floor');
  await screenshot(page, '02-login-mobile.png');
  for (const viewport of [
    { width: 360, height: 800 }, { width: 390, height: 667 }, { width: 390, height: 844 },
    { width: 430, height: 932 }, { width: 768, height: 1024 }, { width: 1280, height: 800 },
    { width: 1440, height: 900 },
  ]) {
    await page.setViewportSize(viewport);
    const layout = await page.evaluate(() => {
      const rect = selector => { const box = document.querySelector(selector).getBoundingClientRect(); return { left: box.left, right: box.right, top: box.top, bottom: box.bottom }; };
      return { documentWidth: document.documentElement.scrollWidth, title: rect('#login-brand-name'), logo: rect('.login-logo img'), button: rect('#login-form button[type="submit"]'), titleSize: parseFloat(getComputedStyle(document.querySelector('#login-brand-name')).fontSize) };
    });
    const expectedSize = Math.max(21, Math.min(26, viewport.width * 0.018));
    assert.ok(Math.abs(layout.titleSize - expectedSize) < 0.1, `login title size should stay compact at ${viewport.width}px`);
    assert.ok(layout.documentWidth <= viewport.width, `login should not overflow horizontally at ${viewport.width}px`);
    assert.ok(layout.logo.left >= 0 && layout.logo.right <= viewport.width, `EasyUp logo should fit at ${viewport.width}px`);
    assert.ok(layout.title.left >= 0 && layout.title.right <= viewport.width, `login title should fit at ${viewport.width}px`);
    assert.ok(layout.title.bottom < layout.button.top && layout.button.bottom <= viewport.height, `login button should remain visible below the title at ${viewport.width}x${viewport.height}`);
  }
  await page.setViewportSize({ width: 1440, height: 1000 });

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
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.evaluate(() => navigate('/center/staff'));
  await page.locator('#add-staff').waitFor();
  await page.locator('#add-staff').click();

  const dialog = page.locator('.modal-backdrop');
  await dialog.waitFor();
  await page.setViewportSize({ width: 1346, height: 640 });
  const shortViewportDialog = dialog.locator('[role="dialog"]');
  const shortViewportMetrics = await shortViewportDialog.evaluate(element => ({
    clientHeight: element.clientHeight,
    scrollHeight: element.scrollHeight,
    overflowY: getComputedStyle(element).overflowY,
    documentWidth: document.documentElement.scrollWidth,
  }));
  assert.equal(shortViewportMetrics.overflowY, 'auto', 'long staff forms should scroll within the modal on short viewports');
  assert.ok(shortViewportMetrics.scrollHeight > shortViewportMetrics.clientHeight, 'short viewport should exercise modal scrolling');
  assert.ok(shortViewportMetrics.documentWidth <= 1346, 'short staff modal should not widen the document');
  const shortViewportSave = dialog.locator('form button[type="submit"]');
  await shortViewportSave.scrollIntoViewIfNeeded();
  const shortViewportSaveVisible = await shortViewportSave.evaluate(element => {
    const rect = element.getBoundingClientRect();
    return rect.top >= 0 && rect.bottom <= innerHeight;
  });
  assert.equal(shortViewportSaveVisible, true, 'staff save action should be reachable by scrolling the modal');
  await screenshot(page, '02-admin-create-short-viewport-save-visible.png');
  await shortViewportDialog.evaluate(element => { element.scrollTop = 0; });
  await page.setViewportSize({ width: 1440, height: 1000 });
  assert.equal(await dialog.locator('[role="dialog"]').getAttribute('aria-modal'), 'true', 'staff form should announce itself as a modal dialog');
  assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('name')), 'fullname', 'opening the modal should move focus to its first field');
  await page.keyboard.press('Shift+Tab');
  assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('type')), 'submit', 'keyboard focus should wrap to the final dialog action');
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'detached' });
  assert.equal(await page.evaluate(() => document.activeElement?.id), 'add-staff', 'Escape should close the modal and restore focus to its opener');
  await page.locator('#add-staff').click();
  const roleInputs = dialog.locator('.staff-permission-options input[type=checkbox]');
  assert.equal(await roleInputs.count(), 9, 'admin should be able to grant each of the nine permission groups');
  await page.getByLabel('Quản lý trung tâm').check();
  await page.getByLabel('Quản lý tài chính').check();
  await page.getByLabel('Quản lý khách hàng tiềm năng').check();
  await page.getByLabel('Quản lý đào tạo').check();
  await page.getByLabel('Giám đốc trung tâm').check();
  await page.getByLabel('Giáo viên').check();
  assert.equal(await dialog.locator('[name=roles]:checked').count(), 6, 'six permission groups must stay selected through ordinary independent clicks');
  assert.match(await dialog.locator('.staff-permission-summary').textContent(), /6 nhóm quyền đã chọn/);
  await screenshot(page, '02-admin-create-six-groups-selected.png');

  await page.setViewportSize({ width: 390, height: 844 });
  await dialog.locator('.staff-permission-field').scrollIntoViewIfNeeded();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390, 'mobile permission form should not overflow horizontally');
  const mobilePermissionColumns = await dialog.locator('.staff-permission-options').evaluate(element => getComputedStyle(element).gridTemplateColumns.split(/\s+/).length);
  assert.equal(mobilePermissionColumns, 1, 'permission choices should be a single readable column on mobile');
  assert.equal(await dialog.locator('[name=roles]:checked').count(), 6, 'all admin-selected groups should remain selected after switching to mobile');
  const financePermission = dialog.getByLabel('Quản lý tài chính');
  await financePermission.uncheck();
  assert.equal(await dialog.locator('[name=roles]:checked').count(), 5, 'tapping one permission off should preserve the other mobile selections');
  await financePermission.check();
  assert.equal(await dialog.locator('[name=roles]:checked').count(), 6, 'tapping the permission back on should restore the independent selection');
  const supportPermission = dialog.getByLabel('Hỗ trợ khách hàng');
  await supportPermission.focus();
  await page.keyboard.press('Space');
  assert.equal(await dialog.locator('[name=roles]:checked').count(), 7, 'Space should select a focused permission without clearing existing choices');
  await page.keyboard.press('Space');
  assert.equal(await dialog.locator('[name=roles]:checked').count(), 6, 'Space should independently toggle the focused permission off');
  await screenshot(page, '03-admin-create-six-groups-mobile.png');

  const suffix = String(Date.now());
  const managerUsername = `QA-MANAGER-${suffix}`;
  await dialog.locator('[name=fullname]').fill('Nhân viên kiểm thử quyền');
  await dialog.locator('[name=email]').fill(`qa-perm-${suffix}@example.test`);
  await dialog.locator('[name=username]').fill(managerUsername);
  await dialog.locator('[name=password]').fill(staffPassword);
  await dialog.locator('[name=code]').fill(`QA-MANAGER-${suffix}`);
  let staffCreateRequests = 0;
  const staffApiRoute = '**/api/staff';
  await page.route(staffApiRoute, async route => {
    if (route.request().method() === 'POST') {
      staffCreateRequests++;
      await new Promise(resolve => setTimeout(resolve, 150));
    }
    await route.continue();
  });
  await dialog.locator('form button[type=submit]').evaluate(button => { button.click(); button.click(); });
  await dialog.waitFor({ state: 'detached' });
  await page.unroute(staffApiRoute);
  assert.equal(staffCreateRequests, 1, 'rapid repeated clicks should submit the staff form only once');
  const expectedRoles = ['Quản lý khách hàng tiềm năng', 'Quản lý tài chính', 'Quản lý trung tâm', 'Quản lý đào tạo', 'Giám đốc trung tâm', 'Giáo viên'];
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
  assert.equal(await editRoles.count(), 9, 'admin should be able to edit permission groups for an existing staff account');
  assert.deepEqual(await editDialog.locator('[name=roles]:checked').evaluateAll(items => items.map(item => item.value).sort()), [...expectedRoles].sort(), 'existing permission groups should be loaded as selected');
  await screenshot(page, '03-admin-edit-existing-staff-permissions.png');
  await editDialog.getByLabel('Quản lý tài chính').uncheck();
  await editDialog.getByLabel('Quản lý khách hàng tiềm năng').uncheck();
  await editDialog.getByLabel('Giám đốc trung tâm').uncheck();
  await editDialog.locator('form button.primary').click();
  await editDialog.waitFor({ state: 'detached' });
  let managerAfterEdit = await page.evaluate(async login => (await CenterEdu.api('/api/staff')).data.find(item => item.username === login), managerUsername);
  const remainingRoles = ['Quản lý trung tâm', 'Quản lý đào tạo', 'Giáo viên'];
  assert.deepEqual(managerAfterEdit.roles, remainingRoles, 'admin edit should persist the selected group change');
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.locator('#main-view:not([hidden])').waitFor();
  await page.evaluate(() => navigate('/center/staff'));
  managerAfterEdit = await page.evaluate(async login => (await CenterEdu.api('/api/staff')).data.find(item => item.username === login), managerUsername);
  assert.deepEqual(managerAfterEdit.roles, remainingRoles, 'edited groups should survive a browser reload');
  await page.locator('tr').filter({ hasText: managerUsername }).waitFor();
  await screenshot(page, '05-admin-list-after-permission-edit.png');

  const managerTargetUsername = `QA-MANAGED-${suffix}`;
  const managerTarget = await page.evaluate(async ({ username, branchId }) => (await CenterEdu.api('/api/staff', {
    method: 'POST',
    body: {
      fullname: 'Nhân viên thuộc quyền quản lý', username, email: `${username.toLowerCase()}@example.test`,
      password: 'ManagedStaffPassword123', branch_id: branchId, roles: ['Quản lý trung tâm'],
    },
  })).data, { username: managerTargetUsername, branchId: managerAfterEdit.branch_id });
  assert.ok(managerTarget?.id, 'admin should create a staff fixture inside the manager permission scope');

  const existingStaffContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const existingStaffPage = await existingStaffContext.newPage();
  existingStaffPage.setDefaultTimeout(10000);
  await existingStaffPage.goto(`${base}/login`, { waitUntil: 'domcontentloaded' });
  await existingStaffPage.locator('[name=login]').fill(managerUsername);
  await existingStaffPage.locator('[name=password]').fill(staffPassword);
  await existingStaffPage.locator('#login-form button[type=submit]').click();
  await existingStaffPage.locator('#main-view:not([hidden])').waitFor();
  await existingStaffPage.evaluate(() => navigate('/training/class'));
  assert.deepEqual(
    await existingStaffPage.evaluate(() => CenterEdu.state.user.permission_groups),
    remainingRoles,
    'a staff session should load the current groups before opening a permitted route',
  );
  assert.equal(await existingStaffPage.locator('.access-denied').count(), 0, 'training should open while its permission group is present');
  await existingStaffPage.evaluate(() => navigate('/center/staff'));
  await existingStaffPage.setViewportSize({ width: 390, height: 844 });
  const managerTargetRow = existingStaffPage.locator('tr').filter({ hasText: managerTargetUsername });
  await managerTargetRow.waitFor();
  await managerTargetRow.locator('button.small-action.staff-edit').click();
  const managerEditDialog = existingStaffPage.locator('.modal-backdrop');
  await managerEditDialog.waitFor();
  await existingStaffPage.waitForFunction(() => {
    const dialog = document.querySelector('.modal-backdrop [role="dialog"]');
    return dialog && Number.parseFloat(getComputedStyle(dialog).opacity) >= 0.99;
  });
  const managerEditRoles = managerEditDialog.locator('.staff-permission-options input[type=checkbox]');
  assert.equal(await managerEditRoles.count(), 3, 'a staff manager should only see the three permission groups currently granted to that account');
  assert.deepEqual(
    await managerEditDialog.locator('[name=roles]:checked').evaluateAll(items => items.map(item => item.value)),
    ['Quản lý trung tâm'],
    'the existing target permission must load as selected for an authorized manager edit',
  );
  assert.equal(await existingStaffPage.evaluate(() => document.documentElement.scrollWidth), 390, 'manager permission edit should fit a 390 px viewport');
  assert.equal(
    await managerEditDialog.locator('.staff-permission-options').evaluate(element => getComputedStyle(element).gridTemplateColumns.split(/\s+/).length),
    1,
    'manager permission choices should use one readable mobile column',
  );
  assert.equal(await managerEditDialog.getByLabel('Giám đốc trung tâm').count(), 0, 'the admin-only director permission must not be offered to staff managers');
  await screenshot(existingStaffPage, '11-manager-edit-multiple-permission-groups.png');
  await managerEditDialog.getByLabel('Quản lý đào tạo').check();
  await managerEditDialog.locator('form button.primary').click();
  await managerEditDialog.waitFor({ state: 'detached' });
  let managerTargetAfterEdit = await existingStaffPage.evaluate(async login => (await CenterEdu.api('/api/staff')).data.find(item => item.username === login), managerTargetUsername);
  assert.deepEqual(managerTargetAfterEdit.roles, ['Quản lý trung tâm', 'Quản lý đào tạo'], 'a manager edit should persist multiple groups held by the actor');
  await existingStaffPage.reload({ waitUntil: 'domcontentloaded' });
  await existingStaffPage.locator('#main-view:not([hidden])').waitFor();
  await existingStaffPage.evaluate(() => navigate('/center/staff'));
  managerTargetAfterEdit = await existingStaffPage.evaluate(async login => (await CenterEdu.api('/api/staff')).data.find(item => item.username === login), managerTargetUsername);
  assert.deepEqual(managerTargetAfterEdit.roles, ['Quản lý trung tâm', 'Quản lý đào tạo'], 'manager-assigned groups should persist across reload');
  await existingStaffPage.locator('tr').filter({ hasText: managerTargetUsername }).waitFor();
  await screenshot(existingStaffPage, '12-manager-multiple-groups-after-reload.png');
  await existingStaffPage.route('**/api/auth/me', route => route.fulfill({
    status: 503,
    contentType: 'application/json',
    body: JSON.stringify({ error: 'temporary authorization check failure' }),
  }));
  assert.equal(
    await existingStaffPage.evaluate(() => navigate('/training/class')),
    false,
    'navigation should stop when the server cannot verify current staff authorization',
  );
  assert.equal(await existingStaffPage.locator('.auth-verification-error').count(), 1, 'an authorization refresh failure should replace the previous screen with a safe error state');
  assert.equal(await existingStaffPage.locator('#screen input, #screen select, #screen table').count(), 0, 'an authorization refresh failure must clear protected screen controls');
  await screenshot(existingStaffPage, '10-auth-refresh-unavailable-fail-closed.png');
  assert.equal(await existingStaffPage.locator('#screen input, #screen select, #screen table').count(), 0, 'delayed route observers must not restore controls after an authorization check failure');
  await existingStaffPage.unroute('**/api/auth/me');
  await existingStaffPage.evaluate(() => navigate('/training/class'));
  assert.equal(await existingStaffPage.locator('.access-denied').count(), 0, 'a permitted route should recover after authorization verification succeeds');

  await page.locator('tr').filter({ hasText: managerUsername }).locator('button.small-action.staff-edit').click();
  const revokeDialog = page.locator('.modal-backdrop');
  await revokeDialog.waitFor();
  await revokeDialog.getByLabel('Quản lý đào tạo').uncheck();
  await revokeDialog.getByLabel('Giáo viên').uncheck();
  await revokeDialog.locator('form button.primary').click();
  await revokeDialog.waitFor({ state: 'detached' });
  const remainingRolesAfterRevocation = ['Quản lý trung tâm'];
  assert.deepEqual(
    await existingStaffPage.evaluate(() => navigate('/training/class').then(() => CenterEdu.state.user.permission_groups)),
    remainingRolesAfterRevocation,
    'an already logged-in staff session should refresh revoked groups before navigation',
  );
  assert.equal(await existingStaffPage.locator('#access-denied-title').textContent(), 'Bạn không có quyền truy cập màn hình này');
  assert.equal(
    await existingStaffPage.locator('#screen input, #screen select, #screen table').count(),
    0,
    'a denied route must not retain controls from the previously allowed screen',
  );
  await screenshot(existingStaffPage, '08-existing-session-after-training-permission-revoked.png');
  assert.equal(await existingStaffPage.locator('#screen input, #screen select, #screen table').count(), 0, 'delayed route observers must not restore controls after permission revocation');
  await existingStaffPage.evaluate(() => navigate('/center/staff'));
  await existingStaffPage.locator('#add-staff').waitFor();
  await existingStaffPage.goBack();
  await existingStaffPage.locator('#access-denied-title').waitFor();
  assert.equal(
    await existingStaffPage.locator('#screen input, #screen select, #screen table').count(),
    0,
    'browser history must recheck revoked permissions without restoring the protected screen controls',
  );
  await screenshot(existingStaffPage, '09-browser-back-after-training-permission-revoked.png');
  assert.equal(await existingStaffPage.locator('#screen input, #screen select, #screen table').count(), 0, 'delayed route observers must not restore controls after browser Back denies the route');
  await existingStaffContext.close();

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
  await managerDialog.waitFor({ state: 'visible' });
  await page.waitForFunction(() => {
    const dialog = document.querySelector('.modal-backdrop .modal');
    return dialog && Number.parseFloat(getComputedStyle(dialog).opacity) >= 0.99;
  });
  assert.equal(await managerDialog.locator('h2').innerText(), 'Thêm nhân viên', 'the mobile capture must show the staff form, not a denied route behind an overlay');
  const managerOptions = managerDialog.locator('.staff-permission-options input[type=checkbox]');
  const managerGroups = await managerOptions.evaluateAll(items => items.map(item => item.value));
  assert.deepEqual(managerGroups, remainingRolesAfterRevocation, 'staff managers should only receive groups they currently hold');
  assert.ok(!managerGroups.includes('Giám đốc trung tâm'), 'staff managers must not be offered the admin-only director group');
  await managerDialog.getByLabel('Quản lý trung tâm').check();
  assert.deepEqual(
    await managerDialog.locator('[name=roles]:checked').evaluateAll(items => items.map(item => item.value)),
    remainingRolesAfterRevocation,
    'staff managers should not regain a permission group revoked during the active session',
  );
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390, 'mobile permission form should not overflow horizontally');
  await screenshot(page, '13-manager-create-one-authorized-group-mobile.png');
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
  assert.deepEqual(persisted.roles, remainingRolesAfterRevocation, 'manager-selected groups should persist across reload and exclude the revoked group');

  await page.locator('.avatar-menu summary').click();
  await page.locator('#logout').click();
  await page.locator('#login-view:not([hidden])').waitFor();
  await page.locator('[name=login]').fill(managerUsername);
  await page.locator('[name=password]').fill(staffPassword);
  await page.locator('#login-form button[type=submit]').click();
  await page.locator('#main-view:not([hidden])').waitFor();
  await page.locator('.avatar-menu summary').click();
  await page.locator('#logout').click();
  await page.locator('#login-view:not([hidden])').waitFor();
  assert.equal(
    await page.locator('#login-form [name="password"]').inputValue(),
    '',
    'logout without a page reload must clear the password from the visible sign-in form',
  );
  assert.equal(errors.length, 0, `browser page errors: ${errors.join('; ')}`);
  await screenshot(page, '04-staff-list-after-save.png');
  console.log(`PASS compact login, admin and staff-manager multi-permission create/edit/reload, and active-session permission revocation; screenshots: ${evidence}`);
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
