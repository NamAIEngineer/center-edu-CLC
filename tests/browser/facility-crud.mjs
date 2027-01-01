import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.CENTER_EDU_TEST_BROWSER_MODULE || '/Users/nam/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const artifactDir = path.resolve(process.env.CENTER_EDU_VISUAL_CAPTURE_DIR || path.join(os.tmpdir(), 'easyup-facility-crud'));
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'center-edu-facility-browser-'));
const database = path.join(temporary, 'isolated.sqlite3');
const testPassword = 'QA-Only-Facility-20270101';
const suffix = Date.now().toString(36).toUpperCase();
const firstName = `QA room ${suffix} first`;
const secondName = `QA room ${suffix} second`;
const defaultName = `QA room ${suffix} default`;
const editedName = `QA room ${suffix} edited`;
const serverScript = [
  'import json, sys, threading',
  'from pathlib import Path',
  'from app import create_server',
  "server = create_server(Path(sys.argv[1]), '127.0.0.1', 0)",
  'threading.Thread(target=server.serve_forever, daemon=True).start()',
  "print(json.dumps({'port': server.server_port}), flush=True)",
  'threading.Event().wait()',
].join('\n');

function startServer() {
  return new Promise((resolve, reject) => {
    const child = spawn('python3', ['-u', '-c', serverScript, database], {
      cwd: process.cwd(),
      env: { ...process.env, CENTER_EDU_DEMO_PASSWORD: testPassword },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let buffer = '';
    let stderr = '';
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', chunk => { stderr += chunk; });
    child.once('error', reject);
    child.stdout.on('data', chunk => {
      buffer += chunk;
      const newline = buffer.indexOf('\n');
      if (newline < 0) return;
      try { resolve({ child, fixture: JSON.parse(buffer.slice(0, newline)), stderr: () => stderr }); }
      catch (error) { child.kill('SIGTERM'); reject(new Error(`${stderr}\n${error.message}`)); }
    });
    setTimeout(() => {
      if (!child.killed && !buffer.includes('\n')) {
        child.kill('SIGTERM');
        reject(new Error(`isolated server did not start: ${stderr}`));
      }
    }, 15000).unref();
  });
}

fs.mkdirSync(artifactDir, { recursive: true });
const { child, fixture, stderr } = await startServer();
let browser;
const errors = [];
let deliberateFailureIssued = false;
let expectedConsoleFailures = 0;
const screenshots = [];

try {
  const base = `http://127.0.0.1:${fixture.port}`;
  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 980 }, locale: 'vi-VN' });
  page.setDefaultTimeout(10000);
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() !== 'error') return;
    if (deliberateFailureIssued && /503 \(Service Unavailable\)/.test(message.text())) expectedConsoleFailures += 1;
    else errors.push(message.text());
  });
  const capture = async (name, pending = false) => {
    if (!pending) {
      const feedback = page.locator('.request-feedback');
      if (await feedback.count()) await feedback.waitFor({ state: 'hidden' });
    }
    await page.waitForTimeout(pending ? 80 : 350);
    await page.screenshot({ path: path.join(artifactDir, name), fullPage: true });
    screenshots.push(name);
  };
  await page.goto(`${base}/setup/facility`, { waitUntil: 'networkidle' });
  await page.locator('#login-form [name="login"]').fill('admin');
  await page.locator('#login-form [name="password"]').fill(testPassword);
  await page.locator('#login-form button[type="submit"]').click();
  await page.locator('#main-view:not([hidden])').waitFor();
  await page.locator('#screen .screen-head h1').waitFor({ state: 'attached' });
  assert.equal(await page.locator('#screen .screen-head h1').innerText(), 'Cơ sở vật chất');
  assert.match(await page.locator('#breadcrumb').innerText(), /Cơ sở vật chất/);
  assert.equal(await page.evaluate(() => window.CENTER_EDU_REFERENCE_NAV?.['Thiết lập']?.some(item => item.route === '/setup/facility')), true);
  assert.match(await page.locator('#screen').innerText(), /Chưa có dữ liệu\./);
  assert.equal(await page.getByRole('button', { name: 'Thêm phòng' }).count(), 1);
  assert.equal(await page.getByRole('button', { name: 'Xuất Excel' }).count(), 1);
  await page.locator('[data-group="Thiết lập"] .nav-rail-item').click();
  const facilityMenuItem = page.locator('.nav-item[data-route="/setup/facility"]');
  await facilityMenuItem.waitFor();
  assert.equal(await facilityMenuItem.innerText(), 'Cơ sở vật chất');
  await facilityMenuItem.click();
  await page.locator('#screen .screen-head h1').waitFor({ state: 'attached' });
  await capture('01-empty-list-desktop.png');

  await page.getByRole('button', { name: 'Thêm phòng' }).click();
  let dialog = page.locator('.modal-backdrop').last();
  await dialog.getByRole('heading', { name: 'Thêm phòng' }).waitFor();
  const addRoomTrigger = page.getByRole('button', { name: 'Thêm phòng' });
  assert.equal(await dialog.locator('[role="dialog"][aria-modal="true"]').count(), 1, 'generated forms must expose an accessible modal dialog');
  await page.waitForFunction(() => document.activeElement?.name === 'name');
  await dialog.locator('form [type="submit"]').focus();
  await page.keyboard.press('Tab');
  assert.equal(await dialog.locator('.facility-modal-close').evaluate(button => button === document.activeElement), true, 'Tab from the final action must cycle inside the dialog');
  const closeButtons = dialog.getByRole('button', { name: 'Đóng' });
  assert.equal(await closeButtons.count(), 2, 'facility form must expose header and footer close controls');
  await closeButtons.first().click();
  await dialog.waitFor({ state: 'detached' });
  assert.equal(await addRoomTrigger.evaluate(button => button === document.activeElement), true, 'closing the header button must restore focus');
  await addRoomTrigger.click();
  dialog = page.locator('.modal-backdrop').last();
  await dialog.getByRole('heading', { name: 'Thêm phòng' }).waitFor();
  await dialog.getByRole('button', { name: 'Đóng' }).last().click();
  await dialog.waitFor({ state: 'detached' });
  assert.equal(await addRoomTrigger.evaluate(button => button === document.activeElement), true, 'closing the footer button must restore focus');
  await addRoomTrigger.click();
  dialog = page.locator('.modal-backdrop').last();
  await dialog.getByRole('heading', { name: 'Thêm phòng' }).waitFor();
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'detached' });
  assert.equal(await addRoomTrigger.evaluate(button => button === document.activeElement), true, 'Escape must close the modal and restore focus');
  await addRoomTrigger.click();
  dialog = page.locator('.modal-backdrop').last();
  await dialog.getByRole('heading', { name: 'Thêm phòng' }).waitFor();
  await dialog.click({ position: { x: 4, y: 4 } });
  await dialog.waitFor({ state: 'detached' });
  assert.equal(await addRoomTrigger.evaluate(button => button === document.activeElement), true, 'backdrop close must restore focus');
  await addRoomTrigger.click();
  dialog = page.locator('.modal-backdrop').last();
  await dialog.getByRole('heading', { name: 'Thêm phòng' }).waitFor();
  assert.equal(await dialog.locator('[role="dialog"]').count(), 1);
  assert.equal(await dialog.getByRole('button', { name: 'Đóng' }).count(), 2);
  assert.equal(await dialog.locator('[name="name"]').getAttribute('required'), '');
  assert.match(await dialog.locator('label').first().innerText(), /Tên phòng\/khu vực\s+\*/);
  assert.equal(await dialog.locator('[name="display_order"]').inputValue(), '0');
  assert.equal(await dialog.locator('[name="display_order"]').getAttribute('min'), '0');
  assert.equal(await dialog.evaluate(node => getComputedStyle(node.querySelector('.form-grid')).gridTemplateColumns.split(/\s+/).length), 1);
  assert.equal(await dialog.locator('text=Số nhỏ hiện trước, mặc định 0').count(), 1);
  await capture('02-add-room-form.png');
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
  await capture('03-add-room-form-mobile.png');
  await page.setViewportSize({ width: 1440, height: 980 });

  let postCount = 0;
  await page.route('**/api/generated/screens', async route => {
    if (route.request().method() !== 'POST' || ++postCount !== 1) return route.continue();
    deliberateFailureIssued = true;
    await new Promise(resolve => setTimeout(resolve, 350));
    await route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ ok: false, error: { code: 'QA_TEMPORARY', message: 'Lỗi tạm thời để kiểm tra nút thử lại.' } }) });
  });
  await dialog.locator('[name="name"]').fill(firstName);
  await dialog.locator('[name="display_order"]').fill('8');
  await dialog.locator('[name="note"]').fill('Ghi chú kiểm thử');
  const form = dialog.locator('form');
  await form.locator('[type="submit"]').click();
  const pendingSave = dialog.getByRole('button', { name: 'Đang lưu…' });
  await pendingSave.waitFor();
  assert.equal(await pendingSave.isDisabled(), true);
  assert.equal(await pendingSave.getAttribute('aria-busy'), 'true');
  assert.equal(await pendingSave.locator('.button-spinner').count(), 1);
  await capture('04-save-pending.png', true);
  await form.dispatchEvent('submit');
  await dialog.locator('.modal-error').filter({ hasText: 'Lỗi tạm thời' }).waitFor();
  assert.equal(postCount, 1, 'a repeated form submit while saving must not send a second request');
  const retryButton = dialog.getByRole('button', { name: 'Lưu' });
  assert.equal(await retryButton.isEnabled(), true);
  assert.equal(await retryButton.getAttribute('aria-busy'), null);
  await capture('05-save-error-retry-ready.png');

  const createdResponse = page.waitForResponse(response => new URL(response.url()).pathname === '/api/generated/screens' && response.request().method() === 'POST' && response.status() === 201);
  await retryButton.click();
  await createdResponse;
  await page.unroute('**/api/generated/screens');
  await page.locator('#screen table tbody tr').filter({ hasText: firstName }).waitFor();
  assert.equal(postCount, 2);
  await capture('06-first-room-saved.png');

  const addRoom = async (name, order) => {
    await page.getByRole('button', { name: 'Thêm phòng' }).click();
    const currentDialog = page.locator('.modal-backdrop').last();
    await currentDialog.locator('[name="name"]').fill(name);
    if (order !== null) await currentDialog.locator('[name="display_order"]').fill(String(order));
    await currentDialog.getByRole('button', { name: 'Lưu' }).click();
    await currentDialog.waitFor({ state: 'detached' });
    await page.locator('#screen table tbody tr').filter({ hasText: name }).waitFor();
  };
  await addRoom(secondName, 1);
  await addRoom(defaultName, null);
  await page.reload({ waitUntil: 'networkidle' });
  await page.locator('#screen .screen-head h1').waitFor({ state: 'attached' });
  const orderedNames = await page.locator('#screen table tbody tr').allInnerTexts();
  assert.ok(orderedNames[0].includes(defaultName), `default order 0 must be shown first: ${JSON.stringify(orderedNames)}`);
  assert.ok(orderedNames[1].includes(secondName), `order 1 must be shown second: ${JSON.stringify(orderedNames)}`);
  assert.ok(orderedNames[2].includes(firstName), `order 8 must be shown last: ${JSON.stringify(orderedNames)}`);
  assert.equal(await page.locator('#screen table .generated-edit').count(), 3);
  assert.equal(await page.locator('#screen table .generated-delete').count(), 3);
  await capture('07-reload-order-and-actions.png');

  const firstRow = page.locator('#screen table tbody tr').filter({ hasText: firstName });
  await firstRow.locator('.generated-edit').click();
  dialog = page.locator('.modal-backdrop').last();
  await dialog.getByRole('heading', { name: 'Sửa thông tin' }).waitFor();
  await dialog.locator('[name="name"]').fill(editedName);
  await dialog.locator('[name="display_order"]').fill('0');
  await dialog.locator('[name="note"]').fill('Ghi chú đã sửa');
  await dialog.getByRole('button', { name: 'Lưu' }).click();
  await dialog.waitFor({ state: 'detached' });
  await page.locator('#screen table tbody tr').filter({ hasText: editedName }).waitFor();
  await page.reload({ waitUntil: 'networkidle' });
  await page.locator('#screen table tbody tr').filter({ hasText: editedName }).waitFor();
  await capture('08-edit-reload.png');

  const search = page.locator('.filter-strip input').first();
  await search.fill(editedName);
  assert.equal(await page.locator('#screen table tbody tr').count(), 1);
  assert.equal(await page.locator('#screen table tbody tr').filter({ hasText: editedName }).count(), 1);
  await search.fill('no matching facility');
  assert.match(await page.locator('#screen table tbody').innerText(), /Chưa có dữ liệu\./);
  await search.fill('');

  const downloadEvent = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Xuất Excel' }).click();
  const download = await downloadEvent;
  assert.equal(download.suggestedFilename(), 'generated-screen.csv');

  let deleteCount = 0;
  await page.route('**/api/generated/screens/**', async route => {
    if (route.request().method() === 'DELETE') {
      deleteCount += 1;
      await new Promise(resolve => setTimeout(resolve, 300));
    }
    await route.continue();
  });
  const deleteRow = page.locator('#screen table tbody tr').filter({ hasText: secondName });
  await deleteRow.locator('.generated-delete').click();
  const confirm = page.locator('.modal-backdrop').last();
  await confirm.getByRole('heading', { name: 'Xác nhận xóa' }).waitFor();
  const deleting = confirm.getByRole('button', { name: 'Đang xóa…' });
  const deleteRequest = page.waitForResponse(response => response.request().method() === 'DELETE' && response.status() === 200);
  await confirm.getByRole('button', { name: 'Xóa', exact: true }).click();
  await deleting.waitFor();
  assert.equal(await deleting.isDisabled(), true);
  await deleteRequest;
  await confirm.waitFor({ state: 'detached' });
  await page.unroute('**/api/generated/screens/**');
  assert.equal(deleteCount, 1);
  assert.equal(await page.locator('#screen table tbody tr').filter({ hasText: secondName }).count(), 0);
  await capture('09-delete-result.png');

  // Keep the generated action column scoped to the routes that previously
  // exposed it, plus this facility screen. A synthetic in-memory API response
  // gives the unrelated route an action column and a row without writing data.
  const guardedRoutes = ['/center/staff', '/center/parent/index', '/center/holiday/index', '/report/center/birth_day/index'];
  for (const routeName of guardedRoutes) {
    await page.route('**/api/generated/screens?route=*', async route => {
      if (new URL(route.request().url()).searchParams.get('route') !== routeName) return route.continue();
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, data: {
        spec: { route: routeName, title: 'Kiểm tra phạm vi thao tác', columns: [{ label: 'Hành động', key: 'action' }], filters: [], buttons: [] },
        records: [{ id: 'qa-synthetic-action-row', data: {}, display_data: {} }],
      } }) });
    });
    const actionState = await page.evaluate(async route => {
      const shared = window.CenterEdu.state;
      const previousRoute = shared.route;
      // referenceScreen uses the shared #generated-add selector while wiring
      // controls. Hide the live facility button so this synthetic render does
      // not attach test-only handlers to the real form flow.
      const liveAddButton = document.querySelector('#generated-add');
      if (liveAddButton) liveAddButton.id = 'qa-held-generated-add';
      shared.route = route;
      const host = document.createElement('section');
      document.body.append(host);
      try {
        await window.referenceScreen(host);
        return { edits: host.querySelectorAll('.generated-edit').length, deletes: host.querySelectorAll('.generated-delete').length };
      } finally {
        host.remove();
        shared.route = previousRoute;
        if (liveAddButton) liveAddButton.id = 'generated-add';
      }
    }, routeName);
    await page.unroute('**/api/generated/screens?route=*');
    assert.deepEqual(actionState, { edits: 0, deletes: 0 }, `unrelated route must not gain generated CRUD actions: ${routeName}`);
  }

  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForFunction(() => !document.querySelector('#toast')?.classList.contains('show'));
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
  await page.getByRole('button', { name: 'Thêm phòng' }).click();
  const mobileDialog = page.locator('.modal-backdrop').last();
  await mobileDialog.getByRole('heading', { name: 'Thêm phòng' }).waitFor();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
  await capture('10-mobile-create-dialog.png');
  await mobileDialog.getByRole('button', { name: 'Đóng' }).last().click();

  assert.deepEqual(errors, [], `browser errors: ${JSON.stringify(errors)}`);
  assert.equal(expectedConsoleFailures, 1, 'the only failed HTTP response must be the deliberate retry fixture');
  console.log(JSON.stringify({ pass: true, route: '/setup/facility', screenshots, postCount, deleteCount, mobileDocumentWidth: 390, expectedConsoleFailures, pageErrors: errors, serverWarnings: stderr() }, null, 2));
} finally {
  await browser?.close();
  if (!child.killed) child.kill('SIGTERM');
  fs.rmSync(temporary, { recursive: true, force: true });
}
