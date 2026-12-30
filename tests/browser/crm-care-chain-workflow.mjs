import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { randomBytes } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import net from 'node:net';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.CENTER_EDU_TEST_BROWSER_MODULE || '/Users/nam/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const workDir = mkdtempSync(join(tmpdir(), 'center-edu-crm-care-chain-'));
const captureDir = process.env.CENTER_EDU_VISUAL_CAPTURE_DIR || join(tmpdir(), 'center-edu-crm-care-chain-captures');
const password = randomBytes(32).toString('base64url');
const salePassword = randomBytes(24).toString('base64url');
mkdirSync(captureDir, { recursive: true });

const probe = net.createServer();
await new Promise(resolve => probe.listen(0, '127.0.0.1', resolve));
const port = probe.address().port;
await new Promise(resolve => probe.close(resolve));
const base = `http://127.0.0.1:${port}`;
const server = spawn('python3', ['app.py', '--host', '127.0.0.1', '--port', String(port), '--db', join(workDir, 'test.sqlite3'), '--production-bootstrap'], {
  cwd: process.cwd(), env: { ...process.env, CENTER_EDU_ADMIN_PASSWORD: password }, stdio: ['ignore', 'pipe', 'pipe'],
});
let serverOutput = '';
server.stdout.on('data', chunk => { serverOutput += String(chunk); });
server.stderr.on('data', chunk => { serverOutput += String(chunk); });
let browser;
const shot = (page, name) => page.screenshot({ path: join(captureDir, name), fullPage: true, animations: 'disabled' });
const leadName = 'CRM care chain synthetic QA';

try {
  for (let attempt = 0; attempt < 80; attempt++) {
    if (server.exitCode !== null) throw new Error(`Server exited: ${serverOutput}`);
    try { if ((await fetch(base)).status === 200) break; } catch { /* startup */ }
    await new Promise(resolve => setTimeout(resolve, 100));
    if (attempt === 79) throw new Error(`Server did not start: ${serverOutput}`);
  }

  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', response => {
    if (response.url().startsWith(base) && response.status() >= 500) errors.push(`${response.status()} ${new URL(response.url()).pathname}`);
  });
  await page.goto(base);
  await page.locator('[name=login]').fill('admin');
  await page.locator('[name=password]').fill(password);
  await page.locator('button[type=submit]').click();
  await page.locator('#main-view:not([hidden])').waitFor();

  const fixture = await page.evaluate(async salePassword => {
    const request = async (path, options) => (await window.CenterEdu.api(path, options)).data;
    const branch = await request('/api/branch-manager/branches', { method: 'POST', body: {
      code: 'CRM-CARE-CHAIN-QA', name: 'Chi nhánh QA chuỗi chăm sóc',
    } });
    const sale = await request('/api/staff', { method: 'POST', body: {
      fullname: 'Sale Care Chain QA', username: 'sale_care_chain_ui_qa',
      email: 'sale-care-chain-ui@example.test', password: salePassword,
      branch_id: branch.id, roles: ['Nhân viên sale'],
    } });
    const course = await request('/api/courses', { method: 'POST', body: {
      code: 'QA-CRM-CARE-CHAIN-COURSE', name: 'Khóa học QA chuỗi chăm sóc',
      level: 'General', sessions_count: 1, hours: 1, fee: 0, active: true,
    } });
    const lead = await request('/api/potential-customers', { method: 'POST', body: {
      full_name: 'CRM care chain synthetic QA', customer_code: 'QA-CRM-CARE-CHAIN-01',
      phone: '0900000102', sale_owner_user_id: sale.id, branch_id: branch.id,
      care_course: course?.name || '',
    } });
    return { branch, sale, course, lead };
  }, salePassword);
  assert.ok(fixture.course?.id, 'browser fixture needs one active course');
  assert.equal(fixture.lead.care_chains.length, 1, 'a new prospect starts with one empty care chain like the demo');
  assert.equal(fixture.lead.care_chains[0].followups.length, 0);

  const delayCrudResponse = async route => {
    if (route.request().method() === 'POST') await new Promise(resolve => setTimeout(resolve, 250));
    await route.continue();
  };
  await page.route(`${base}/api/potential-customers/${fixture.lead.id}/care-chains`, delayCrudResponse);
  await page.route(`${base}/api/potential-customers/${fixture.lead.id}/followups`, delayCrudResponse);
  await page.goto(`${base}/crm/potential/index`, { waitUntil: 'networkidle' });
  let row = page.locator('#screen table tbody tr').filter({ hasText: leadName });
  await row.waitFor();

  const openNewChain = async () => {
    row = page.locator('#screen table tbody tr').filter({ hasText: leadName });
    await row.locator('.potential-action-inline').click();
    const menu = page.getByRole('menu', { name: `Thao tác với ${leadName}` });
    await menu.waitFor();
    await menu.getByRole('menuitem', { name: 'Tạo chuỗi mới', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: `Tạo chuỗi lịch sử chăm sóc của ${leadName}` });
    await dialog.waitFor();
    return dialog;
  };
  const saveChain = async (dialog, note) => {
    const responsePromise = page.waitForResponse(response => response.url().endsWith(`/api/potential-customers/${fixture.lead.id}/care-chains`) && response.request().method() === 'POST');
    await dialog.locator('.form-actions .primary').click();
    await dialog.locator('.form-actions .primary .button-spinner').waitFor();
    await shot(page, `saving-${note}.png`);
    const response = await responsePromise;
    assert.equal(response.status(), 201);
    await dialog.waitFor({ state: 'detached' });
    await page.waitForFunction(() => !document.querySelector('#toast')?.classList.contains('show'));
    return page.evaluate(async id => (await window.CenterEdu.api(`/api/potential-customers/${id}`)).data, fixture.lead.id);
  };
  const openQuickFollowup = async () => {
    row = page.locator('#screen table tbody tr').filter({ hasText: leadName });
    await row.locator('.potential-action-inline').click();
    const menu = page.getByRole('menu', { name: `Thao tác với ${leadName}` });
    await menu.waitFor();
    await menu.getByRole('menuitem', { name: 'Thêm lịch sử chăm sóc nhanh', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Ghi nhận chăm sóc' });
    await dialog.waitFor();
    return dialog;
  };
  const saveQuickFollowup = async dialog => {
    const responsePromise = page.waitForResponse(response => response.url().endsWith(`/api/potential-customers/${fixture.lead.id}/followups`) && response.request().method() === 'POST');
    await dialog.locator('.form-actions .primary').click();
    await dialog.locator('.form-actions .primary .button-spinner').waitFor();
    const response = await responsePromise;
    assert.equal(response.status(), 201);
    await dialog.waitFor({ state: 'detached' });
    return page.evaluate(async id => (await window.CenterEdu.api(`/api/potential-customers/${id}`)).data, fixture.lead.id);
  };

  let dialog = await openNewChain();
  await shot(page, '01-new-chain-form.png');
  assert.match(await dialog.locator('p.muted').innerText(), /đang có 1 chuỗi chăm sóc/);
  assert.equal(await dialog.locator('[name=create_follow_up]').isChecked(), false, 'the optional first care-history record starts unchecked');
  assert.equal(await dialog.locator('.potential-care-chain-fields').isVisible(), false, 'care-history fields stay hidden until the checkbox is selected');
  await dialog.locator('[name=create_follow_up]').check();
  assert.equal(await dialog.locator('.potential-care-chain-fields').isVisible(), true, 'selecting the checkbox reveals the first care-history form');
  assert.equal(await dialog.locator('[name=sale_owner_user_id]').inputValue(), String(fixture.sale.id));
  const today = new Date();
  const todayIso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  await dialog.locator('[name=action_at]').fill(todayIso);
  await dialog.locator('[name=action_type]').selectOption('CALL');
  await dialog.locator('[name=outcome]').fill('Đã tư vấn khóa học');
  await dialog.locator('[name=course_id]').selectOption(String(fixture.course.id));
  await dialog.locator('[name=classification]').selectOption('VIP');
  await dialog.locator('[name=satisfaction]').selectOption('5');
  await dialog.locator('[name=note]').fill('QA chuỗi chăm sóc mới');
  await shot(page, '02-new-chain-filled.png');
  let detail = await saveChain(dialog, 'new-chain');
  let newest = detail.followups[0];
  assert.equal(newest.care_chain_id, newest.id, 'the first event is the legacy-compatible root for a new chain');
  const firstChainId = newest.care_chain_record_id;
  assert.equal(detail.care_chains[0].id, firstChainId, 'the chain record and first care event are linked');
  assert.equal(detail.care_chains[0].followups.length, 1);
  assert.equal(newest.sale_owner_user_id, fixture.sale.id);
  assert.equal(newest.action_at, todayIso);
  assert.equal(newest.course_name, fixture.course.name);
  assert.equal(newest.classification, 'VIP');
  assert.equal(newest.satisfaction, 5);
  await page.reload({ waitUntil: 'networkidle' });
  row = page.locator('#screen table tbody tr').filter({ hasText: leadName });
  await row.waitFor();
  await row.locator('.potential-action-inline').click();
  const historyMenu = page.getByRole('menu', { name: `Thao tác với ${leadName}` });
  await historyMenu.getByRole('menuitem', { name: 'Lịch sử chăm sóc', exact: true }).click();
  const historyDialog = page.getByRole('dialog', { name: leadName });
  await historyDialog.waitFor();
  await historyDialog.getByText('Chuỗi chăm sóc 1', { exact: true }).waitFor();
  await historyDialog.getByText(/QA chuỗi chăm sóc mới/).waitFor();
  await historyDialog.evaluate(element => { element.scrollTop = element.scrollHeight; });
  await shot(page, '03-new-chain-after-reload.png');
  await historyDialog.getByRole('button', { name: 'Đóng' }).click();

  dialog = await openQuickFollowup();
  await dialog.locator('[name=action_type]').selectOption('MESSAGE');
  await dialog.locator('[name=outcome]').fill('Đã gửi lịch học');
  await dialog.locator('[name=next_follow_up_at]').fill('2026-12-30 14:30');
  await dialog.locator('[name=note]').fill('QA ghi chú nối chuỗi');
  await shot(page, '04-quick-followup-form.png');
  detail = await saveQuickFollowup(dialog);
  assert.equal(detail.followups[0].care_chain_record_id, firstChainId, 'quick care history appends to the active chain');
  assert.equal(detail.followups[0].care_chain_id, newest.care_chain_id, 'quick care history retains the legacy chain root');

  dialog = await openNewChain();
  await dialog.locator('[name=create_follow_up]').check();
  await dialog.locator('[name=action_at]').fill(todayIso);
  await dialog.locator('[name=action_type]').selectOption('APPOINTMENT');
  await dialog.locator('[name=outcome]').fill('Đã hẹn test');
  await dialog.locator('[name=course_id]').selectOption(String(fixture.course.id));
  await dialog.locator('[name=classification]').selectOption('Ít tiềm năng');
  await dialog.locator('[name=satisfaction]').selectOption('3');
  await dialog.locator('[name=note]').fill('QA chuỗi thứ hai');
  detail = await saveChain(dialog, 'second-chain');
  newest = detail.followups[0];
  assert.equal(newest.care_chain_id, newest.id);
  assert.notEqual(newest.care_chain_record_id, firstChainId);
  assert.equal(new Set(detail.followups.map(item => item.care_chain_record_id)).size, 2);
  assert.equal(detail.care_chains.length, 3, 'the default chain remains alongside two explicitly created chains');
  await page.reload({ waitUntil: 'networkidle' });
  row = page.locator('#screen table tbody tr').filter({ hasText: leadName });
  await row.waitFor();
  await row.locator('.potential-action-inline').click();
  const twoChainMenu = page.getByRole('menu', { name: `Thao tác với ${leadName}` });
  await twoChainMenu.getByRole('menuitem', { name: 'Lịch sử chăm sóc', exact: true }).click();
  const twoChainHistory = page.getByRole('dialog', { name: leadName });
  await twoChainHistory.waitFor();
  await twoChainHistory.getByText('Chuỗi chăm sóc 1', { exact: true }).waitFor();
  await twoChainHistory.getByText('Chuỗi chăm sóc 2', { exact: true }).waitFor();
  await twoChainHistory.getByText(/QA chuỗi thứ hai/).waitFor();
  await twoChainHistory.getByText(/QA ghi chú nối chuỗi/).waitFor();
  await twoChainHistory.evaluate(element => { element.scrollTop = element.scrollHeight; });
  await shot(page, '05-two-chains-after-reload.png');
  await twoChainHistory.getByRole('button', { name: 'Đóng' }).click();

  dialog = await openNewChain();
  await shot(page, '06-empty-chain-form.png');
  detail = await saveChain(dialog, 'empty-chain');
  const emptyChain = detail.care_chains[0];
  assert.equal(emptyChain.followups.length, 0, 'unchecked submit creates a persisted empty chain');
  assert.equal(detail.followups.length, 3, 'creating an empty chain leaves prior care records unchanged');
  await page.reload({ waitUntil: 'networkidle' });
  row = page.locator('#screen table tbody tr').filter({ hasText: leadName });
  await row.waitFor();
  await row.locator('.potential-action-inline').click();
  const emptyHistoryMenu = page.getByRole('menu', { name: `Thao tác với ${leadName}` });
  await emptyHistoryMenu.getByRole('menuitem', { name: 'Lịch sử chăm sóc', exact: true }).click();
  const emptyHistory = page.getByRole('dialog', { name: leadName });
  await emptyHistory.waitFor();
  await emptyHistory.getByText('Chuỗi chăm sóc 1', { exact: true }).waitFor();
  assert.equal(
    await emptyHistory.getByText('Chưa có hoạt động trong chuỗi này.', { exact: true }).count(),
    2,
    'the original default chain and the newly created empty chain both remain visible',
  );
  await emptyHistory.evaluate(element => { element.scrollTop = element.scrollHeight; });
  await shot(page, '07-empty-chain-after-reload.png');
  await emptyHistory.getByRole('button', { name: 'Đóng' }).click();

  await page.setViewportSize({ width: 390, height: 844 });
  dialog = await openNewChain();
  await shot(page, '08-mobile-empty-chain-form-390x844.png');
  assert.equal(await dialog.locator('.potential-care-chain-fields').isVisible(), false);
  await dialog.locator('[name=create_follow_up]').check();
  await dialog.locator('[name=action_at]').fill(todayIso);
  await dialog.locator('[name=action_type]').selectOption('CALL');
  await dialog.locator('[name=note]').fill('QA thao tác mobile');
  const mobile = await page.evaluate(() => ({ viewport: innerWidth, document: document.documentElement.scrollWidth, dialog: document.querySelector('.potential-care-chain-modal')?.getBoundingClientRect().width }));
  assert.ok(mobile.document <= mobile.viewport + 1, `care-chain modal should fit mobile viewport: ${JSON.stringify(mobile)}`);
  await assert.equal(await dialog.locator('.potential-care-chain-fields').isVisible(), true);
  await shot(page, '09-mobile-first-care-record-form-390x844.png');
  detail = await saveChain(dialog, 'mobile-chain');
  assert.equal(detail.followups[0].care_chain_id, detail.followups[0].id);
  assert.equal(detail.care_chains[0].followups[0].note, 'QA thao tác mobile');
  assert.deepEqual(errors, [], `browser errors: ${errors.join('; ')}`);
  console.log(JSON.stringify({ passed: true, careChains: 'create/append/reload/owner/fields/loading/mobile', mobile, screenshots: captureDir }));
} catch (error) {
  console.error(`CRM care-chain browser workflow failed: ${error.stack || error}\nServer output:\n${serverOutput}`);
  process.exitCode = 1;
} finally {
  await browser?.close();
  server.kill('SIGTERM');
  await new Promise(resolve => server.once('exit', resolve)).catch(() => {});
  rmSync(workDir, { recursive: true, force: true });
}
