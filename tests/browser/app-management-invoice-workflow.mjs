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
const captureDir = resolve(process.env.CENTER_EDU_VISUAL_CAPTURE_DIR || join(appRoot, 'docs/qa/app-management-invoice-20261207'));
const dir = mkdtempSync(join(tmpdir(), 'center-edu-app-management-'));
const password = 'app-management-disposable-test-only';
const staffPassword = 'sale-management-disposable-only';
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
  await page.evaluate(() => Promise.all(
    document.getAnimations({ subtree: true })
      .filter(animation => animation.animationName?.startsWith('easyup-'))
      .map(animation => animation.finished.catch(() => undefined)),
  ));
  await page.screenshot({ path: join(captureDir, name), fullPage });
};
const waitForToastToClose = page => page.waitForFunction(() => !document.querySelector('#toast')?.classList.contains('show'), null, { timeout: 6000 });
let browser;

try {
  for (let attempt = 0; attempt < 100; attempt++) {
    if (server.exitCode !== null) throw new Error(`Disposable server exited: ${serverOutput}`);
    try { if ((await fetch(base)).status === 200) break; } catch { /* startup */ }
    await new Promise(resolveDelay => setTimeout(resolveDelay, 100));
    if (attempt === 99) throw new Error(`Disposable server did not start: ${serverOutput}`);
  }

  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', error => errors.push(`page: ${error.message}`));
  const onConsole = message => { if (message.type() === 'error') errors.push(`console: ${message.text()}`); };
  page.on('console', onConsole);
  const onResponse = response => {
    if (response.url().startsWith(base) && response.status() >= 400) errors.push(`http ${response.status()}: ${new URL(response.url()).pathname}`);
  };
  page.on('response', onResponse);
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  await page.locator('[name=login]').fill('admin');
  await page.locator('[name=password]').fill(password);
  await page.locator('button[type=submit]').click();
  await page.locator('#main-view:not([hidden])').waitFor();

  const fixtures = await page.evaluate(async ({ staffPassword }) => {
    const branch = (await CenterEdu.api('/api/branch-manager/branches', { method: 'POST', body: {
      code: 'APP-MGMT-QA', name: 'Chi nhánh kiểm thử quản lý app',
    } })).data;
    const first = (await CenterEdu.api('/api/students', { method: 'POST', body: {
      student_code: 'APP-MGMT-QA-01', full_name: 'Học viên phí app kiểm thử', email: 'app-mgmt-01@example.test', branch_id: branch.id,
    } })).data;
    const second = (await CenterEdu.api('/api/students', { method: 'POST', body: {
      student_code: 'APP-MGMT-QA-02', full_name: 'Học viên đăng ký app chưa hóa đơn', email: 'app-mgmt-02@example.test', branch_id: branch.id,
    } })).data;
    const staff = (await CenterEdu.api('/api/staff', { method: 'POST', body: {
      username: 'app_mgmt_sale', email: 'app-mgmt-sale@example.test', fullname: 'Sale quản lý app kiểm thử',
      password: staffPassword, roles: ['Quản lý trung tâm', 'Nhân viên sale'], branch_id: branch.id,
    } })).data;
    const today = new Date();
    const date = (delta=0) => {
      const value = new Date(today.getFullYear(), today.getMonth(), today.getDate()+delta);
      return `${value.getFullYear()}-${String(value.getMonth()+1).padStart(2,'0')}-${String(value.getDate()).padStart(2,'0')}`;
    };
    return { branch, first, second, staff, today: date(), expiry: date(365) };
  }, { staffPassword });
  assert.ok(fixtures.branch.id && fixtures.first.id && fixtures.second.id && fixtures.staff.id);

  await page.goto(`${base}/center/app-management`, { waitUntil: 'networkidle' });
  await page.locator('#app-add').waitFor();
  assert.equal(await page.getByRole('heading', { name: 'Quản lý app', exact: true }).isVisible(), true, 'app management should show a visible screen title');
  await page.getByText('Chưa có dữ liệu', { exact: false }).first().waitFor();
  await save(page, '01-empty-screen.png');
  await page.locator('#app-add').click();
  const create = page.locator('.modal-backdrop form');
  await create.locator('[name=student_id]').selectOption(String(fixtures.first.id));
  await create.locator('[name=start_date]').fill(fixtures.today);
  await create.locator('[name=end_date]').fill(fixtures.expiry);
  await create.locator('[name=fee_amount]').fill('300000');
  await save(page, '02-create-registration-form.png');
  await page.route('**/api/app-registrations', async route => {
    if (route.request().method() === 'POST') await new Promise(resolveDelay => setTimeout(resolveDelay, 500));
    await route.continue();
  });
  await create.locator('.form-actions .primary').click();
  await create.locator('.form-actions .primary[aria-busy="true"]').waitFor();
  assert.ok(await create.locator('.button-spinner').count(), 'registration save should show a loading spinner');
  await save(page, '03-registration-saving.png');
  await create.waitFor({ state: 'detached' });
  await page.unroute('**/api/app-registrations');
  const firstRow = page.locator('#screen table tbody tr').filter({ hasText: 'Học viên phí app kiểm thử' });
  await firstRow.waitFor();
  await waitForToastToClose(page);
  await save(page, '04-registration-created.png');

  await page.getByRole('button', { name: 'Mở app' }).click();
  const enableDialog = page.getByRole('dialog', { name: 'Mở quyền truy cập app' });
  await enableDialog.waitFor();
  await save(page, '05-enable-confirmation.png');
  await enableDialog.getByRole('button', { name: 'Mở app' }).click();
  await firstRow.getByText('Hoạt động').waitFor();
  await waitForToastToClose(page);

  await page.getByRole('button', { name: 'Tạo hóa đơn' }).click();
  const invoiceDialog = page.getByRole('dialog', { name: 'Tạo hóa đơn phí app' });
  await invoiceDialog.waitFor();
  assert.match(await invoiceDialog.innerText(), /300\.000 VND/);
  await save(page, '06-create-invoice-confirmation.png');
  const appInvoiceRoute = url => new URL(url).pathname.endsWith('/invoice');
  await page.route(appInvoiceRoute, async route => {
    await new Promise(resolveDelay => setTimeout(resolveDelay, 450));
    await route.continue();
  });
  const invoiceResponse = page.waitForResponse(response => new URL(response.url()).pathname.endsWith('/invoice') && response.request().method() === 'POST');
  const createInvoiceButton = invoiceDialog.getByRole('button', { name: 'Tạo hóa đơn' });
  await createInvoiceButton.click();
  await invoiceDialog.locator('.action-confirm:disabled').waitFor();
  assert.ok(await invoiceDialog.locator('.button-spinner').count(), 'invoice confirmation should show a loading spinner');
  assert.equal((await invoiceDialog.locator('.action-confirm').innerText()).trim(), 'Đang tạo hóa đơn…', 'invoice action should show an accurate loading label');
  await save(page, '07-create-invoice-saving.png');
  const invoiceResult = await invoiceResponse;
  assert.equal(invoiceResult.status(), 201, `create invoice failed: ${await invoiceResult.text()}`);
  await page.unroute(appInvoiceRoute);
  await invoiceDialog.waitFor({ state: 'detached' });
  const invoiceCode = await page.evaluate(async studentId => (await CenterEdu.api('/api/app-registrations')).data.find(row => Number(row.student_id) === studentId)?.invoice_code, fixtures.first.id);
  assert.match(invoiceCode, /^APP-/);
  await firstRow.getByText(invoiceCode).waitFor();
  await firstRow.getByText('Chờ thu phí').waitFor();
  await waitForToastToClose(page);
  await save(page, '08-linked-invoice-pending.png');
  await page.reload({ waitUntil: 'networkidle' });
  await page.locator('#screen table tbody tr').filter({ hasText: invoiceCode }).waitFor();

  await page.evaluate(() => navigate('/finance/bill/index'));
  const billRow = page.locator('#screen table tbody tr').filter({ hasText: invoiceCode });
  await billRow.waitFor();
  await billRow.getByRole('button', { name: invoiceCode }).click();
  const billDialog = page.locator('.finance-bill-dialog');
  await billDialog.waitFor();
  await billDialog.locator('[data-payment="bank_transfer"]').fill('100000');
  assert.match(await billDialog.locator('.finance-bill-summary').innerText(), /100\.000 VND/);
  await save(page, '09-invoice-payment-edit.png');
  await billDialog.getByRole('button', { name: 'Lưu hóa đơn', exact: true }).click();
  await billDialog.waitFor({ state: 'detached' });
  const confirmResponse = page.waitForResponse(response => new URL(response.url()).pathname.endsWith('/confirm') && response.request().method() === 'POST');
  await billRow.getByRole('button', { name: 'Xác nhận' }).click();
  const confirmed = await confirmResponse;
  assert.equal(confirmed.status(), 200, `confirm invoice failed: ${await confirmed.text()}`);
  await page.evaluate(() => navigate('/center/app-management'));
  const refreshedFirstRow = page.locator('#screen table tbody tr').filter({ hasText: 'Học viên phí app kiểm thử' });
  await refreshedFirstRow.getByText('Thu một phần').waitFor();
  await refreshedFirstRow.getByText('200.000 VND').waitFor();
  await waitForToastToClose(page);
  await save(page, '10-partially-paid.png');

  await page.evaluate(() => navigate('/finance/bill/index'));
  const paidBillRow = page.locator('#screen table tbody tr').filter({ hasText: invoiceCode });
  await paidBillRow.getByRole('button', { name: invoiceCode }).click();
  const paidDialog = page.locator('.finance-bill-dialog');
  await paidDialog.waitFor();
  await paidDialog.locator('[data-payment="cash"]').fill('200000');
  await paidDialog.getByRole('button', { name: 'Lưu hóa đơn', exact: true }).click();
  await paidDialog.waitFor({ state: 'detached' });
  await page.evaluate(() => navigate('/center/app-management'));
  const paidRow = page.locator('#screen table tbody tr').filter({ hasText: 'Học viên phí app kiểm thử' });
  await paidRow.getByText('Đã thu').waitFor();
  await paidRow.getByText('Còn 0 VND').waitFor();
  await waitForToastToClose(page);
  await save(page, '11-fully-paid.png');

  await paidRow.getByRole('button', { name: 'Sửa đăng ký của Học viên phí app kiểm thử' }).click();
  const edit = page.locator('.modal-backdrop form');
  const visibleFeeAmount = edit.locator('label').filter({ hasText: /^Phí đăng ký \(VND\)/ }).locator('input:not([type=hidden])');
  const visibleFeeDueDate = edit.locator('label').filter({ hasText: /^Hạn thu phí/ }).locator('input:not([type=hidden])');
  await visibleFeeAmount.waitFor();
  assert.equal(await visibleFeeAmount.isDisabled(), true, 'linked invoice amount is locked in registration');
  assert.equal(await visibleFeeDueDate.isDisabled(), true, 'linked invoice due date is locked in registration');
  await save(page, '12-linked-registration-edit.png');
  await edit.getByRole('button', { name: 'Hủy' }).click();
  const delayedRegistrationAction = async route => {
    const { pathname } = new URL(route.request().url());
    if (/^\/api\/app-registrations\/\d+$/.test(pathname) && ['POST', 'DELETE'].includes(route.request().method())) {
      await new Promise(resolveDelay => setTimeout(resolveDelay, 350));
    }
    await route.continue();
  };
  await page.route('**/api/app-registrations/**', delayedRegistrationAction);
  await page.getByRole('button', { name: 'Khóa app' }).click();
  const lockDialog = page.getByRole('dialog', { name: 'Khóa quyền truy cập app' });
  await lockDialog.waitFor();
  await save(page, '13-lock-confirmation.png');
  await lockDialog.getByRole('button', { name: 'Khóa app' }).click();
  await lockDialog.locator('.action-confirm:disabled').waitFor();
  assert.equal((await lockDialog.locator('.action-confirm').innerText()).trim(), 'Đang khóa app…', 'lock action should show an accurate loading label');
  await save(page, '18-lock-saving.png');
  await paidRow.getByText('Chưa kích hoạt').waitFor();
  await waitForToastToClose(page);
  await page.getByRole('button', { name: 'Mở app' }).click();
  const unlockDialog = page.getByRole('dialog', { name: 'Mở quyền truy cập app' });
  await unlockDialog.waitFor();
  await unlockDialog.getByRole('button', { name: 'Mở app' }).click();
  await unlockDialog.locator('.action-confirm:disabled').waitFor();
  assert.equal((await unlockDialog.locator('.action-confirm').innerText()).trim(), 'Đang mở app…', 'unlock action should show an accurate loading label');
  await save(page, '19-unlock-saving.png');
  await paidRow.getByText('Hoạt động').waitFor();

  await page.locator('#app-add').click();
  const secondCreate = page.locator('.modal-backdrop form');
  await secondCreate.locator('[name=student_id]').selectOption(String(fixtures.second.id));
  await secondCreate.locator('[name=start_date]').fill(fixtures.today);
  await secondCreate.locator('[name=end_date]').fill(fixtures.expiry);
  await secondCreate.locator('[name=fee_amount]').fill('0');
  await secondCreate.getByRole('button', { name: 'Lưu' }).click();
  await secondCreate.waitFor({ state: 'detached' });
  const secondRow = page.locator('#screen table tbody tr').filter({ hasText: 'Học viên đăng ký app chưa hóa đơn' });
  await secondRow.waitFor();
  await secondRow.getByText('Không thu phí', { exact: true }).waitFor();
  const zeroFeeInvoiceButton = secondRow.getByRole('button', { name: 'Tạo hóa đơn' });
  assert.equal(await zeroFeeInvoiceButton.isDisabled(), true, 'a zero-fee registration must not create an invoice');
  const disabledInvoiceStyle = await zeroFeeInvoiceButton.evaluate(button => ({ background: getComputedStyle(button).backgroundColor, cursor: getComputedStyle(button).cursor }));
  assert.ok(disabledInvoiceStyle.background !== 'rgba(0, 0, 0, 0)' && disabledInvoiceStyle.cursor === 'not-allowed', 'a disabled zero-fee invoice action must look unavailable');
  await save(page, '21-zero-fee-no-invoice.png');
  await secondRow.getByRole('button', { name: 'Xóa đăng ký của Học viên đăng ký app chưa hóa đơn' }).click();
  const deleteDialog = page.getByRole('dialog', { name: 'Xóa đăng ký app' });
  await deleteDialog.waitFor();
  await save(page, '14-delete-confirmation.png');
  await deleteDialog.getByRole('button', { name: 'Xóa' }).click();
  await deleteDialog.locator('.action-confirm:disabled').waitFor();
  assert.equal((await deleteDialog.locator('.action-confirm').innerText()).trim(), 'Đang xóa…', 'delete action should show an accurate loading label');
  await save(page, '20-delete-saving.png');
  await secondRow.waitFor({ state: 'detached' });
  await waitForToastToClose(page);
  await page.reload({ waitUntil: 'networkidle' });
  await page.locator('#screen table tbody tr').filter({ hasText: 'Học viên phí app kiểm thử' }).waitFor();
  assert.equal(await page.locator('#screen table tbody tr').filter({ hasText: 'Học viên đăng ký app chưa hóa đơn' }).count(), 0);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForFunction(() => document.querySelector('#sidebar')?.getBoundingClientRect().right <= 0.5, null, { timeout: 1000 });
  assert.equal(await page.getByRole('heading', { name: 'Quản lý app', exact: true }).isVisible(), true, 'app management title should remain visible on mobile');
  const mobileLayout = await page.evaluate(() => {
    const sidebar = document.querySelector('#sidebar').getBoundingClientRect();
    const screen = document.querySelector('#screen').getBoundingClientRect();
    return {
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      sidebarRight: sidebar.right,
      screenLeft: screen.left,
      menuExpanded: document.querySelector('#sidebar-toggle')?.getAttribute('aria-expanded') === 'true',
    };
  });
  assert.ok(mobileLayout.overflow <= 1, `mobile app-management screen overflows horizontally by ${mobileLayout.overflow}px`);
  assert.ok(!mobileLayout.menuExpanded && mobileLayout.sidebarRight <= mobileLayout.screenLeft + 1, `mobile navigation should not cover app-management content: ${JSON.stringify(mobileLayout)}`);
  await save(page, '15-mobile-paid-registration.png', false);
  await page.locator('#app-add').focus();
  await page.keyboard.press('Tab');
  const keyboardActionScroll = await page.evaluate(() => {
    const action = document.activeElement;
    const wrap = action?.closest('.table-wrap');
    const viewport = wrap?.getBoundingClientRect();
    const button = action?.getBoundingClientRect();
    return {
      actionClass: action?.className || '',
      actionLabel: action?.getAttribute('aria-label') || action?.innerText.trim() || '',
      scrollLeft: wrap?.scrollLeft ?? 0,
      actionVisible: !!viewport && !!button && button.left >= viewport.left - 1 && button.right <= viewport.right + 1,
    };
  });
  assert.match(keyboardActionScroll.actionClass, /app-edit/, `Tab from Add should reach the first row action: ${JSON.stringify(keyboardActionScroll)}`);
  assert.ok(keyboardActionScroll.scrollLeft > 0 && keyboardActionScroll.actionVisible, `keyboard focus should scroll the mobile table to the focused action: ${JSON.stringify(keyboardActionScroll)}`);
  await save(page, '23-mobile-action-keyboard-reachable.png', false);
  const mobileActionScroll = await page.locator('.app-management-table .table-wrap').evaluate(wrap => {
    const action = wrap.querySelector('tbody tr button.app-toggle');
    if (!action) return { scrollable: false, actionVisibleAfterScroll: false };
    const before = wrap.scrollLeft;
    wrap.scrollLeft = wrap.scrollWidth;
    const viewport = wrap.getBoundingClientRect();
    const button = action.getBoundingClientRect();
    return {
      scrollable: wrap.scrollWidth > wrap.clientWidth && wrap.scrollLeft > before,
      actionVisibleAfterScroll: button.left >= viewport.left - 1 && button.right <= viewport.right + 1,
      scrollLeft: wrap.scrollLeft,
      maxScroll: wrap.scrollWidth - wrap.clientWidth,
    };
  });
  assert.ok(mobileActionScroll.scrollable, `mobile app table should have an independent horizontal scroll range: ${JSON.stringify(mobileActionScroll)}`);
  assert.ok(mobileActionScroll.actionVisibleAfterScroll, `mobile app actions should be reachable at the right end of the table: ${JSON.stringify(mobileActionScroll)}`);
  await save(page, '22-mobile-actions-reachable.png', false);
  await page.setViewportSize({ width: 1440, height: 960 });
  assert.deepEqual(errors, []);

  await page.evaluate(() => CenterEdu.api('/api/auth/logout', { method: 'POST' }));
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.locator('[name=login]').fill('app_mgmt_sale');
  await page.locator('[name=password]').fill(staffPassword);
  await page.locator('button[type=submit]').click();
  await page.locator('#main-view:not([hidden])').waitFor();
  await page.goto(`${base}/center/app-management`, { waitUntil: 'networkidle' });
  await page.locator('#screen table tbody tr').filter({ hasText: 'Học viên phí app kiểm thử' }).waitFor();
  assert.equal(await page.locator('.app-invoice').count(), 0, 'sale with center access must not see a finance invoice write action');
  await save(page, '16-sale-role-actions.png');
  page.off('response', onResponse);
  page.off('console', onConsole);
  const denied = await page.evaluate(async invoiceCode => {
    const registration = (await CenterEdu.api('/api/app-registrations')).data.find(row => row.invoice_code === invoiceCode);
    try { await CenterEdu.api(`/api/app-registrations/${registration.id}/invoice`, { method: 'POST', body: { version: registration.version } }); return null; }
    catch (error) { return { status: error.status, code: error.code }; }
  }, invoiceCode);
  assert.equal(denied?.status, 403);
  assert.equal(await page.locator('.app-edit').count(), 1);

  await page.route('**/api/app-registrations**', route => route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ ok: false, error: { code: 'QA_TEMPORARY_FAILURE', message: 'Temporary test failure' } }) }));
  await page.goto(`${base}/center/app-management`, { waitUntil: 'networkidle' });
  await page.locator('#app-retry').waitFor();
  assert.equal(await page.getByRole('heading', { name: 'Quản lý app', exact: true }).isVisible(), true, 'app management title should remain visible on load error');
  await page.getByRole('alert').getByText('Không thể tải danh sách quản lý app.').waitFor();
  await save(page, '17-load-error-retry.png');
  await page.unroute('**/api/app-registrations**');
  await page.locator('#app-retry').click();
  await page.locator('#screen table tbody tr').filter({ hasText: 'Học viên phí app kiểm thử' }).waitFor();
  console.log(JSON.stringify({ result: 'PASS', flow: 'register -> activate -> create linked app-fee invoice -> partial/full payment sync -> lock/unlock -> delete unlinked -> staff action permission -> mobile keyboard action reachability', mobileOverflow: mobileLayout.overflow, invoiceCode, keyboardActionScroll, screenshots: captureDir }));
} finally {
  if (browser) await browser.close();
  server.kill('SIGTERM');
  rmSync(dir, { recursive: true, force: true });
}
