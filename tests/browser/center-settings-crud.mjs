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
  await page.waitForFunction(() => [...document.querySelectorAll('.modal-backdrop .modal')].every(modal => Number(getComputedStyle(modal).opacity) >= 0.99));
  mkdirSync(captureDir, { recursive: true });
  await page.screenshot({ path: join(captureDir, name), fullPage });
};
const delay = ms => new Promise(resolveDelay => setTimeout(resolveDelay, ms));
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
  let classroomCreatePosts = 0;
  await page.route('**/api/classrooms', async route => {
    if (route.request().method() === 'POST') {
      classroomCreatePosts += 1;
      await delay(350);
    }
    await route.continue();
  });
  const classroomCreate = page.waitForResponse(response => new URL(response.url()).pathname === '/api/classrooms' && response.request().method() === 'POST');
  await classroomDialog.getByRole('button', { name: 'Lưu', exact: true }).click();
  const classroomCreatePending = classroomDialog.getByRole('button', { name: 'Đang lưu…', exact: true });
  await classroomCreatePending.waitFor();
  assert.equal(await classroomCreatePending.isDisabled(), true);
  assert.equal(await classroomCreatePending.getAttribute('aria-busy'), 'true');
  assert.equal(await classroomCreatePending.locator('.button-spinner').count(), 1);
  await save(page, '03-classroom-create-pending.png');
  await classroomDialog.locator('form').dispatchEvent('submit');
  await delay(50);
  assert.equal(classroomCreatePosts, 1, 'a repeated submit must not send a second classroom create request');
  assert.equal((await classroomCreate).status(), 201);
  await page.unroute('**/api/classrooms');
  const classroomRow = page.locator('#screen table tbody tr').filter({ hasText: classroomCode });
  await classroomRow.waitFor();
  await waitForToastToClose(page);
  await save(page, '04-classroom-created.png');

  await page.reload({ waitUntil: 'networkidle' });
  await page.locator('#screen table tbody tr').filter({ hasText: classroomCode }).waitFor();
  const persistedRow = page.locator('#screen table tbody tr').filter({ hasText: classroomCode });
  const classroomId = await persistedRow.locator('.classroom-edit').getAttribute('data-id');
  await persistedRow.locator('.classroom-edit').click();
  const editClassroomDialog = page.locator('.modal-backdrop').filter({ hasText: 'Chỉnh sửa phòng học' });
  await editClassroomDialog.waitFor();
  await editClassroomDialog.locator('[name=name]').fill('Phòng kiểm thử đã sửa');
  await save(page, '05-classroom-edit-form.png');
  let classroomUpdatePosts = 0;
  await page.route(`**/api/classrooms/${classroomId}`, async route => {
    if (route.request().method() === 'POST') {
      classroomUpdatePosts += 1;
      if (classroomUpdatePosts === 1) {
        await route.abort('failed');
        return;
      }
      await delay(300);
    }
    await route.continue();
  });
  await editClassroomDialog.getByRole('button', { name: 'Cập nhật', exact: true }).click();
  const classroomUpdateError = editClassroomDialog.locator('.modal-error');
  await classroomUpdateError.getByText('Không kết nối được máy chủ.', { exact: false }).waitFor();
  const classroomRetryButton = editClassroomDialog.getByRole('button', { name: 'Cập nhật', exact: true });
  assert.equal(await classroomRetryButton.isDisabled(), false);
  assert.equal(await classroomRetryButton.getAttribute('aria-busy'), null);
  assert.equal(await classroomRetryButton.locator('.button-spinner').count(), 0);
  await save(page, '06-classroom-save-error-retry-ready.png');
  const classroomUpdate = page.waitForResponse(response => new URL(response.url()).pathname === `/api/classrooms/${classroomId}` && response.request().method() === 'POST');
  await classroomRetryButton.click();
  const classroomUpdatePending = editClassroomDialog.getByRole('button', { name: 'Đang lưu…', exact: true });
  await classroomUpdatePending.waitFor();
  assert.equal(await classroomUpdatePending.getAttribute('aria-busy'), 'true');
  assert.equal(await classroomUpdatePending.locator('.button-spinner').count(), 1);
  assert.equal((await classroomUpdate).status(), 200);
  await page.unroute(`**/api/classrooms/${classroomId}`);
  await page.getByText('Phòng kiểm thử đã sửa', { exact: true }).waitFor();
  await waitForToastToClose(page);
  await save(page, '07-classroom-updated.png');
  await page.reload({ waitUntil: 'networkidle' });
  await page.getByText('Phòng kiểm thử đã sửa', { exact: true }).waitFor();
  const deleteRow = page.locator('#screen table tbody tr').filter({ hasText: classroomCode });
  await deleteRow.locator('.classroom-delete').click();
  const deleteDialog = page.getByRole('dialog');
  await deleteDialog.waitFor();
  await save(page, '08-classroom-delete-confirmation.png');
  const deleteResponse = page.waitForResponse(response => response.url().includes('/api/classrooms/') && response.request().method() === 'DELETE');
  await deleteDialog.getByRole('button', { name: 'Xóa', exact: true }).click();
  assert.equal((await deleteResponse).status(), 200);
  await deleteRow.waitFor({ state: 'detached' });
  await save(page, '09-classroom-deleted.png');

  await page.goto(`${base}/center/holiday/index`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Thêm mới', exact: true }).waitFor();
  await save(page, '10-holiday-list.png');
  await page.getByRole('button', { name: 'Thêm mới', exact: true }).click();
  const holidayDialog = page.getByRole('dialog', { name: 'Tạo mới lịch nghỉ' });
  await holidayDialog.waitFor();
  const notificationField = holidayDialog.locator('.w6-checkbox-field');
  const notificationCheckbox = holidayDialog.getByRole('checkbox', { name: 'Gửi thông báo' });
  assert.equal(await notificationCheckbox.count(), 1, 'notification checkbox should expose its visible label as the accessible name');
  const notificationLayout = await notificationField.evaluate(label => {
    const caption = label.querySelector('span').getBoundingClientRect();
    const control = label.querySelector('input[type="checkbox"]').getBoundingClientRect();
    return { display: getComputedStyle(label).display, width: control.width, deltaY: Math.abs(caption.top - control.top) };
  });
  assert.equal(notificationLayout.display, 'flex');
  assert.equal(Math.round(notificationLayout.width), 18);
  assert.ok(notificationLayout.deltaY <= 2, `notification caption and checkbox should share one row, vertical delta ${notificationLayout.deltaY}px`);
  const statusField = holidayDialog.locator('.w6-radio-field');
  assert.equal(await statusField.locator('legend').innerText(), 'Trạng thái');
  assert.equal(await holidayDialog.getByRole('radio', { name: 'Kích hoạt' }).count(), 1);
  assert.equal(await holidayDialog.getByRole('radio', { name: 'Đã khóa' }).count(), 1);
  const statusLayout = await statusField.evaluate(fieldset => {
    const inputs = [...fieldset.querySelectorAll('input[type="radio"]')];
    const first = inputs[0].getBoundingClientRect();
    const second = inputs[1].getBoundingClientRect();
    return { display: getComputedStyle(fieldset).display, firstWidth: first.width, secondWidth: second.width, deltaY: Math.abs(first.top - second.top) };
  });
  assert.equal(statusLayout.display, 'flex');
  assert.equal(Math.round(statusLayout.firstWidth), 16);
  assert.equal(Math.round(statusLayout.secondWidth), 16);
  assert.ok(statusLayout.deltaY <= 2, `radio options should share one row at desktop width, vertical delta ${statusLayout.deltaY}px`);
  const holidayName = 'QA Holiday Settings 2026-12-23';
  await holidayDialog.getByLabel('Tên lịch nghỉ').fill(holidayName);
  await holidayDialog.getByLabel('Từ ngày').fill('2027-01-10');
  await holidayDialog.getByLabel('Đến hết ngày').fill('2027-01-11');
  await holidayDialog.getByLabel('Mô tả').fill('Dữ liệu tổng hợp, DB tạm');
  await holidayDialog.getByLabel('Thông báo', { exact: true }).fill('Kiểm thử CRUD');
  assert.equal(await holidayDialog.locator('[name=start_date]').getAttribute('type'), 'date');
  assert.equal(await holidayDialog.locator('[name=end_date]').getAttribute('type'), 'date');
  await holidayDialog.locator('input[name=status][value="Kích hoạt"]').check();
  await save(page, '11-holiday-create-form.png');
  let holidayCreatePosts = 0;
  await page.route('**/api/generated/screens', async route => {
    if (route.request().method() === 'POST' && new URL(route.request().url()).pathname === '/api/generated/screens') {
      holidayCreatePosts += 1;
      await delay(350);
    }
    await route.continue();
  });
  const holidayCreate = page.waitForResponse(response => new URL(response.url()).pathname === '/api/generated/screens' && response.request().method() === 'POST');
  await holidayDialog.getByRole('button', { name: 'Lưu', exact: true }).click();
  const holidayCreatePending = holidayDialog.getByRole('button', { name: 'Đang lưu…', exact: true });
  await holidayCreatePending.waitFor();
  assert.equal(await holidayCreatePending.isDisabled(), true);
  assert.equal(await holidayCreatePending.getAttribute('aria-busy'), 'true');
  assert.equal(await holidayCreatePending.locator('.button-spinner').count(), 1);
  await save(page, '12-holiday-create-pending.png');
  await holidayDialog.locator('form').dispatchEvent('submit');
  await delay(50);
  assert.equal(holidayCreatePosts, 1, 'a repeated submit must not send a second holiday create request');
  assert.equal((await holidayCreate).status(), 201);
  await page.unroute('**/api/generated/screens');
  let holidayRow = page.locator('.w6-table-card tbody tr').filter({ hasText: holidayName });
  await holidayRow.waitFor();
  await waitForToastToClose(page);
  await save(page, '13-holiday-created.png');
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
  await save(page, '14-holiday-edit-form.png');
  let holidayUpdatePosts = 0;
  await page.route('**/api/generated/screens/**', async route => {
    if (route.request().method() === 'POST') {
      holidayUpdatePosts += 1;
      if (holidayUpdatePosts === 1) {
        await route.abort('failed');
        return;
      }
      await delay(300);
    }
    await route.continue();
  });
  await editHolidayDialog.getByRole('button', { name: 'Lưu', exact: true }).click();
  const holidayUpdateError = editHolidayDialog.locator('.w6-form-error');
  await holidayUpdateError.getByText('Không kết nối được máy chủ.', { exact: false }).waitFor();
  const holidayRetryButton = editHolidayDialog.getByRole('button', { name: 'Lưu', exact: true });
  assert.equal(await holidayRetryButton.isDisabled(), false);
  assert.equal(await holidayRetryButton.getAttribute('aria-busy'), null);
  assert.equal(await holidayRetryButton.locator('.button-spinner').count(), 0);
  await save(page, '15-holiday-save-error-retry-ready.png');
  const holidayUpdate = page.waitForResponse(response => new URL(response.url()).pathname.startsWith('/api/generated/screens/') && response.request().method() === 'POST');
  await holidayRetryButton.click();
  const holidayUpdatePending = editHolidayDialog.getByRole('button', { name: 'Đang lưu…', exact: true });
  await holidayUpdatePending.waitFor();
  assert.equal(await holidayUpdatePending.getAttribute('aria-busy'), 'true');
  assert.equal(await holidayUpdatePending.locator('.button-spinner').count(), 1);
  assert.equal((await holidayUpdate).status(), 200);
  await page.unroute('**/api/generated/screens/**');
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
  await save(page, '16-holiday-updated-after-reload.png');

  await page.setViewportSize({ width: 390, height: 844 });
  const holidayOverflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert.equal(holidayOverflow, 0, `holiday settings overflow mobile viewport by ${holidayOverflow}px`);
  const holidayScrollRegionLabel = 'Bảng Lịch nghỉ, cuộn ngang để xem các cột còn lại';
  const holidayScrollRegion = page.getByRole('region', { name: holidayScrollRegionLabel, exact: true });
  assert.equal(await holidayScrollRegion.getAttribute('tabindex'), '0');
  await holidayScrollRegion.focus();
  assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('aria-label')), holidayScrollRegionLabel);
  await page.getByText('Vuốt ngang bảng để xem các cột còn lại.', { exact: true }).waitFor();
  const holidayScrollBefore = await holidayScrollRegion.evaluate(element => ({ clientWidth: element.clientWidth, scrollWidth: element.scrollWidth }));
  assert.ok(holidayScrollBefore.scrollWidth > holidayScrollBefore.clientWidth, 'holiday columns should scroll inside the named region on mobile');
  await holidayScrollRegion.hover();
  await page.mouse.wheel(450, 0);
  await page.waitForFunction(() => {
    const region = document.querySelector('[aria-label="Bảng Lịch nghỉ, cuộn ngang để xem các cột còn lại"]');
    return region?.scrollLeft > 0;
  });
  await save(page, '17-holiday-mobile-populated-scroll.png');
  await page.getByRole('button', { name: 'Thêm mới', exact: true }).click();
  const mobileHolidayDialog = page.getByRole('dialog', { name: 'Tạo mới lịch nghỉ' });
  await mobileHolidayDialog.waitFor();
  const mobileHolidayOverflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert.equal(mobileHolidayOverflow, 0, `holiday form popup overflows mobile viewport by ${mobileHolidayOverflow}px`);
  const mobileHolidayControls = await mobileHolidayDialog.evaluate(dialog => {
    const checkbox = dialog.querySelector('.w6-checkbox-field input[type="checkbox"]');
    const checkboxCaption = dialog.querySelector('.w6-checkbox-field span').getBoundingClientRect();
    const checkboxRect = checkbox.getBoundingClientRect();
    const radios = [...dialog.querySelectorAll('.w6-radio-field input[type="radio"]')].map(input => input.getBoundingClientRect());
    return {
      checkboxWidth: checkboxRect.width,
      checkboxDeltaY: Math.abs(checkboxCaption.top - checkboxRect.top),
      radioWidths: radios.map(rect => rect.width),
      radioDeltaY: Math.abs(radios[0].top - radios[1].top),
    };
  });
  assert.equal(Math.round(mobileHolidayControls.checkboxWidth), 18);
  assert.ok(mobileHolidayControls.checkboxDeltaY <= 2);
  assert.deepEqual(mobileHolidayControls.radioWidths.map(Math.round), [16, 16]);
  assert.ok(mobileHolidayControls.radioDeltaY <= 2, `radio options should share one row on mobile, vertical delta ${mobileHolidayControls.radioDeltaY}px`);
  const mobilePopup = mobileHolidayDialog.locator('.modal');
  const mobilePopupMetrics = await mobilePopup.evaluate(dialog => ({ clientHeight: dialog.clientHeight, scrollHeight: dialog.scrollHeight }));
  assert.ok(mobilePopupMetrics.scrollHeight > mobilePopupMetrics.clientHeight, 'long holiday form should use its own scrollable popup on mobile');
  await save(page, '21-holiday-mobile-create-form.png');
  const mobileHolidaySaveButton = mobileHolidayDialog.getByRole('button', { name: 'Lưu', exact: true });
  await mobileHolidaySaveButton.scrollIntoViewIfNeeded();
  assert.equal(await mobileHolidaySaveButton.isVisible(), true);
  const mobilePopupAfterScroll = await mobilePopup.evaluate(dialog => ({ scrollTop: dialog.scrollTop, pageScrollTop: document.documentElement.scrollTop }));
  assert.ok(mobilePopupAfterScroll.scrollTop > 0, 'mobile form actions should be reachable by scrolling within the popup');
  assert.equal(mobilePopupAfterScroll.pageScrollTop, 0, 'scrolling the popup should not move the document');
  await save(page, '22-holiday-mobile-create-form-actions.png');
  await mobileHolidayDialog.getByRole('button', { name: 'Hủy', exact: true }).click();
  await page.setViewportSize({ width: 1440, height: 960 });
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
  await save(page, '18-holiday-deleted.png');

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${base}/setup/classroom`, { waitUntil: 'networkidle' });
  const classroomOverflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert.equal(classroomOverflow, 0, `classroom settings overflow mobile viewport by ${classroomOverflow}px`);
  await save(page, '14-classroom-mobile.png');
  await page.goto(`${base}/center/holiday/index`, { waitUntil: 'networkidle' });
  const holidayEmptyOverflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert.equal(holidayEmptyOverflow, 0, `empty holiday settings overflow mobile viewport by ${holidayEmptyOverflow}px`);
  await save(page, '20-holiday-mobile-empty.png');

  assert.deepEqual(errors, [], `browser errors: ${errors.join('; ')}`);
  console.log(JSON.stringify({
    result: 'PASS',
    classroom: 'create, update, reload persistence, delete through UI',
    holiday: 'create, update, reload persistence and delete through UI',
    holidayNotificationCheckbox: `labeled inline checkbox (${notificationLayout.width}px, vertical delta ${notificationLayout.deltaY}px)`,
    holidayStatusRadio: `accessible inline radio options (${statusLayout.firstWidth}px, vertical delta ${statusLayout.deltaY}px)`,
    loading: 'create/update pending feedback, one request on duplicate submit, and retry after network failure',
    holidayMobileTable: 'named focusable horizontal scroll region, populated row, mobile hint and no page overflow',
    holidayMobilePopup: 'single-column controls, no document overflow, internal scroll reaches Save without scrolling the page',
    mobileWidth: 390,
    classroomOverflow,
    holidayOverflow,
    holidayEmptyOverflow,
    classroomCreatePosts,
    classroomUpdatePosts,
    holidayCreatePosts,
    holidayUpdatePosts,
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
