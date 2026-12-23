import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import net from 'node:net';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.CENTER_EDU_TEST_BROWSER_MODULE || '/Users/nam/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const appRoot = resolve(process.env.CENTER_EDU_APP_ROOT || process.cwd());
const captureDir = resolve(process.env.CENTER_EDU_VISUAL_CAPTURE_DIR || join(appRoot, 'docs/qa/center-settings-crud-20261223/screenshots'));
const dir = mkdtempSync(join(tmpdir(), 'center-edu-settings-'));
const password = 'center-settings-disposable-test-only';
const probe = net.createServer();
await new Promise(resolveListen => probe.listen(0, '127.0.0.1', resolveListen));
const port = probe.address().port;
const base = `http://127.0.0.1:${port}`;
await new Promise(resolveClose => probe.close(resolveClose));
const server = spawn('python3', [join(appRoot, 'app.py'), '--host', '127.0.0.1', '--port', String(port), '--db', join(dir, 'test.sqlite3'), '--production-bootstrap'], {
  cwd: appRoot,
  env: { ...process.env, CENTER_EDU_ADMIN_PASSWORD: password },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let serverOutput = '';
server.stdout.on('data', chunk => { serverOutput += String(chunk); });
server.stderr.on('data', chunk => { serverOutput += String(chunk); });
const save = async (page, name, fullPage = true) => {
  mkdirSync(captureDir, { recursive: true });
  await page.screenshot({ path: join(captureDir, name), fullPage });
};
const waitForToastToClose = page => page.waitForFunction(() => !document.querySelector('#toast')?.classList.contains('show'), null, { timeout: 6000 });
let browser;

try {
  for (let attempt = 0; attempt < 100; attempt++) {
    if (server.exitCode !== null) throw new Error(`Disposable server exited: ${serverOutput}`);
    try { if ((await fetch(base)).status === 200) break; } catch { /* wait for startup */ }
    await new Promise(resolveDelay => setTimeout(resolveDelay, 100));
    if (attempt === 99) throw new Error(`Disposable server did not start: ${serverOutput}`);
  }

  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', error => errors.push(`page: ${error.message}`));
  page.on('response', response => {
    if (response.url().startsWith(base) && response.status() >= 400) errors.push(`http ${response.status()}: ${new URL(response.url()).pathname}`);
  });
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  await page.locator('[name=login]').fill('admin');
  await page.locator('[name=password]').fill(password);
  await page.locator('button[type=submit]').click();
  await page.locator('#main-view:not([hidden])').waitFor();

  await page.goto(`${base}/setup/classroom`, { waitUntil: 'networkidle' });
  await page.locator('.classroom-create').waitFor();
  await save(page, '01-classroom-list.png');
  await page.locator('.classroom-create').click();
  const classroomDialog = page.locator('.modal-backdrop').filter({ hasText: 'Thêm mới phòng học' });
  await classroomDialog.waitFor();
  const classroomCode = 'QA-SETTINGS-20261223';
  await classroomDialog.locator('[name=code]').fill(classroomCode);
  await classroomDialog.locator('[name=name]').fill('Phòng kiểm thử Thiết lập');
  await classroomDialog.locator('[name=capacity]').fill('12');
  await classroomDialog.locator('[name=description]').fill('Dữ liệu tổng hợp, DB tạm');
  await save(page, '02-classroom-create-form.png');
  const classroomCreate = page.waitForResponse(response => new URL(response.url()).pathname === '/api/classrooms' && response.request().method() === 'POST');
  await classroomDialog.getByRole('button', { name: 'Lưu', exact: true }).click();
  assert.equal((await classroomCreate).status(), 201);
  const classroomRow = page.locator('#screen table tbody tr').filter({ hasText: classroomCode });
  await classroomRow.waitFor();
  await waitForToastToClose(page);
  await save(page, '03-classroom-created.png');

  await page.reload({ waitUntil: 'networkidle' });
  await page.locator('#screen table tbody tr').filter({ hasText: classroomCode }).waitFor();
  const persistedRow = page.locator('#screen table tbody tr').filter({ hasText: classroomCode });
  const classroomId = await persistedRow.locator('.classroom-edit').getAttribute('data-id');
  await persistedRow.locator('.classroom-edit').click();
  const editClassroomDialog = page.locator('.modal-backdrop').filter({ hasText: 'Chỉnh sửa phòng học' });
  await editClassroomDialog.waitFor();
  await editClassroomDialog.locator('[name=name]').fill('Phòng kiểm thử đã sửa');
  await save(page, '04-classroom-edit-form.png');
  const classroomUpdate = page.waitForResponse(response => new URL(response.url()).pathname === `/api/classrooms/${classroomId}` && response.request().method() === 'POST');
  await editClassroomDialog.getByRole('button', { name: 'Cập nhật', exact: true }).click();
  assert.equal((await classroomUpdate).status(), 200);
  await page.getByText('Phòng kiểm thử đã sửa', { exact: true }).waitFor();
  await waitForToastToClose(page);
  await save(page, '05-classroom-updated.png');
  await page.reload({ waitUntil: 'networkidle' });
  await page.getByText('Phòng kiểm thử đã sửa', { exact: true }).waitFor();
  const deleteRow = page.locator('#screen table tbody tr').filter({ hasText: classroomCode });
  await deleteRow.locator('.classroom-delete').click();
  const deleteDialog = page.getByRole('dialog');
  await deleteDialog.waitFor();
  await save(page, '06-classroom-delete-confirmation.png');
  const deleteResponse = page.waitForResponse(response => response.url().includes('/api/classrooms/') && response.request().method() === 'DELETE');
  await deleteDialog.getByRole('button', { name: 'Xóa', exact: true }).click();
  assert.equal((await deleteResponse).status(), 200);
  await deleteRow.waitFor({ state: 'detached' });
  await save(page, '07-classroom-deleted.png');

  await page.goto(`${base}/center/holiday/index`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Thêm mới', exact: true }).waitFor();
  await save(page, '08-holiday-list.png');
  await page.getByRole('button', { name: 'Thêm mới', exact: true }).click();
  const holidayDialog = page.getByRole('dialog', { name: 'Tạo mới lịch nghỉ' });
  await holidayDialog.waitFor();
  const holidayName = 'QA Holiday Settings 2026-12-23';
  await holidayDialog.getByLabel('Tên lịch nghỉ').fill(holidayName);
  await holidayDialog.getByLabel('Từ ngày').fill('2027-01-10');
  await holidayDialog.getByLabel('Đến hết ngày').fill('2027-01-11');
  await holidayDialog.getByLabel('Mô tả').fill('Dữ liệu tổng hợp, DB tạm');
  await holidayDialog.getByLabel('Thông báo', { exact: true }).fill('Kiểm thử CRUD');
  assert.equal(await holidayDialog.locator('[name=start_date]').getAttribute('type'), 'date');
  assert.equal(await holidayDialog.locator('[name=end_date]').getAttribute('type'), 'date');
  await holidayDialog.locator('input[name=status][value="Kích hoạt"]').check();
  await save(page, '09-holiday-create-form.png');
  const holidayCreate = page.waitForResponse(response => new URL(response.url()).pathname === '/api/generated/screens' && response.request().method() === 'POST');
  await holidayDialog.getByRole('button', { name: 'Lưu', exact: true }).click();
  assert.equal((await holidayCreate).status(), 201);
  let holidayRow = page.locator('.w6-table-card tbody tr').filter({ hasText: holidayName });
  await holidayRow.waitFor();
  await waitForToastToClose(page);
  await save(page, '10-holiday-created.png');
  await page.reload({ waitUntil: 'networkidle' });
  holidayRow = page.locator('.w6-table-card tbody tr').filter({ hasText: holidayName });
  await holidayRow.waitFor();
  await holidayRow.getByRole('button', { name: 'Sửa' }).click();
  const editHolidayDialog = page.getByRole('dialog', { name: 'Sửa lịch nghỉ' });
  await editHolidayDialog.waitFor();
  assert.equal(await editHolidayDialog.locator('[name=start_date]').getAttribute('type'), 'date');
  assert.equal(await editHolidayDialog.locator('[name=start_date]').inputValue(), '2027-01-10');
  assert.equal(await editHolidayDialog.locator('[name=end_date]').inputValue(), '2027-01-11');
  await editHolidayDialog.getByLabel('Thông báo', { exact: true }).fill('Đã sửa và lưu lại');
  await editHolidayDialog.getByLabel('Đến hết ngày').fill('2027-01-12');
  await save(page, '11-holiday-edit-form.png');
  const holidayUpdate = page.waitForResponse(response => new URL(response.url()).pathname.startsWith('/api/generated/screens/') && response.request().method() === 'POST');
  await editHolidayDialog.getByRole('button', { name: 'Lưu', exact: true }).click();
  assert.equal((await holidayUpdate).status(), 200);
  holidayRow = page.locator('.w6-table-card tbody tr').filter({ hasText: holidayName });
  await holidayRow.waitFor();
  await waitForToastToClose(page);
  await page.reload({ waitUntil: 'networkidle' });
  holidayRow = page.locator('.w6-table-card tbody tr').filter({ hasText: holidayName });
  await holidayRow.waitFor();
  const persistedHoliday = await page.evaluate(async name => {
    const payload = await CenterEdu.api(`/api/generated/screens?route=${encodeURIComponent('/center/holiday/index')}`);
    return payload.data.records.find(record => record.data?.name === name)?.data || null;
  }, holidayName);
  assert.equal(persistedHoliday?.notice, 'Đã sửa và lưu lại');
  assert.equal(persistedHoliday?.start_date, '2027-01-10');
  assert.equal(persistedHoliday?.end_date, '2027-01-12');
  const holidayDeleteButton = holidayRow.locator('[data-w6-row-action="delete"]');
  assert.equal(await holidayDeleteButton.count(), 1, 'holiday row should expose the reference delete action');
  await save(page, '12-holiday-updated-after-reload.png');
  const holidayDelete = page.waitForResponse(response => new URL(response.url()).pathname.startsWith('/api/generated/screens/') && response.request().method() === 'DELETE');
  page.once('dialog', async dialog => {
    assert.match(dialog.message(), /Xóa lịch nghỉ/);
    await dialog.accept();
  });
  await holidayDeleteButton.click();
  assert.equal((await holidayDelete).status(), 200);
  await holidayRow.waitFor({ state: 'detached' });
  await page.locator('.w6-table-card tbody tr').filter({ hasText: 'Không tìm thấy dữ liệu' }).waitFor();
  await page.waitForFunction(() => document.getElementById('request-feedback')?.hidden === true);
  await save(page, '13-holiday-deleted.png');

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${base}/setup/classroom`, { waitUntil: 'networkidle' });
  const classroomOverflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert.equal(classroomOverflow, 0, `classroom settings overflow mobile viewport by ${classroomOverflow}px`);
  await save(page, '14-classroom-mobile.png');
  await page.goto(`${base}/center/holiday/index`, { waitUntil: 'networkidle' });
  const holidayOverflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert.equal(holidayOverflow, 0, `holiday settings overflow mobile viewport by ${holidayOverflow}px`);
  await save(page, '15-holiday-mobile.png');

  assert.deepEqual(errors, [], `browser errors: ${errors.join('; ')}`);
  console.log(JSON.stringify({
    result: 'PASS',
    classroom: 'create, update, reload persistence, delete through UI',
    holiday: 'create, update, reload persistence and delete through UI',
    mobileWidth: 390,
    classroomOverflow,
    holidayOverflow,
    screenshots: captureDir,
  }, null, 2));
} finally {
  if (browser) await browser.close();
  if (server.exitCode === null) {
    server.kill('SIGTERM');
    await new Promise(resolveExit => {
      if (server.exitCode !== null) resolveExit();
      else server.once('exit', resolveExit);
    });
  }
  rmSync(dir, { recursive: true, force: true });
}
