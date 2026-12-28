import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import net from 'node:net';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.CENTER_EDU_TEST_BROWSER_MODULE || '/Users/nam/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const workDir = mkdtempSync(join(tmpdir(), 'center-edu-crm-revenue-'));
const captureDir = process.env.CENTER_EDU_VISUAL_CAPTURE_DIR || join(tmpdir(), 'center-edu-crm-revenue-captures');
const password = 'crm-revenue-disposable-test';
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
const shot = async (page, name) => page.screenshot({ path: join(captureDir, name), fullPage: true });
const today = new Date();
const todayIso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
const leadName = 'CRM appointment QA 20261222';
const revenueCode = 'REV-UI-QA-20261222';

try {
  for (let attempt = 0; attempt < 80; attempt++) {
    if (server.exitCode !== null) throw new Error(`Server exited: ${serverOutput}`);
    try { if ((await fetch(base)).status === 200) break; } catch { /* server is starting */ }
    await new Promise(resolve => setTimeout(resolve, 100));
    if (attempt === 79) throw new Error(`Server did not start: ${serverOutput}`);
  }

  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  page.setDefaultTimeout(8000);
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

  const branch = await page.evaluate(async () => {
    const branch = (await window.CenterEdu.api('/api/branch-manager/branches', { method: 'POST', body: {
      code: 'QA-CRM-REVENUE-20261222', name: 'Chi nhánh QA CRM',
    } })).data;
    document.dispatchEvent(new Event('center-edu:branches-changed'));
    return branch;
  });
  assert.ok(branch.id, 'isolated UI fixture needs one branch');
  await page.waitForFunction(branchId => [...document.querySelector('#branch-manager-scope select')?.options || []].some(option => option.value === String(branchId)), branch.id);
  await page.locator('#branch-manager-scope select').selectOption(String(branch.id));

  const created = await page.evaluate(async ({ leadName, todayIso, branchId }) => {
    const lead = (await window.CenterEdu.api('/api/potential-customers', { method: 'POST', body: {
      full_name: leadName, customer_code: 'QA-CRM-APPT-20261222', phone: '0900000022', status: 'CONTACTED', branch_id: Number(branchId),
    } })).data;
    const followup = (await window.CenterEdu.api(`/api/potential-customers/${lead.id}/followups`, { method: 'POST', body: {
      action_type: 'APPOINTMENT', outcome: 'Đã xử lý', note: 'QA appointment persisted note', next_follow_up_at: `${todayIso} 14:30`,
    } })).data;
    return { lead, followup };
  }, { leadName, todayIso, branchId: branch.id });
  assert.ok(created.lead.id && created.followup.followups?.length, 'CRM follow-up should persist before list interactions');

  await page.goto(`${base}/crm/potential/appointment`, { waitUntil: 'networkidle' });
  const appointmentRow = page.locator('#screen table tbody tr').filter({ hasText: leadName });
  await appointmentRow.waitFor();
  assert.equal(await page.locator('#care-date-from').getAttribute('type'), 'date');
  assert.equal(await page.locator('#care-date-from').inputValue(), todayIso, 'date filter should retain a valid native date value after wiring');
  await shot(page, '01-appointments-default.png');
  assert.equal(await page.locator('#export-care-appointments').count(), 1, 'CRM route should expose CSV export');

  await page.locator('#care-query').fill(leadName);
  await appointmentRow.waitFor();
  await page.locator('#care-status-filter').selectOption('PROCESSED');
  await appointmentRow.waitFor();
  await page.locator('#care-action-filter').selectOption('APPOINTMENT');
  await appointmentRow.waitFor();
  await page.locator('#care-date-from').fill(todayIso);
  await appointmentRow.waitFor();
  await page.locator('#care-date-to').fill(todayIso);
  await appointmentRow.waitFor();
  await shot(page, '02-appointments-filtered.png');
  assert.match(await appointmentRow.innerText(), /Đã xử lý/);

  const downloadPromise = page.waitForEvent('download');
  await page.locator('#export-care-appointments').click();
  const download = await downloadPromise;
  const csvPath = await download.path();
  assert.ok(csvPath, 'CSV export should produce a browser download');
  assert.ok(readFileSync(csvPath, 'utf8').includes(leadName), 'exported CSV should include the filtered appointment');

  await appointmentRow.locator('.care-customer-detail').click();
  const detail = page.locator('.modal-backdrop').last();
  await detail.getByRole('heading', { name: leadName }).waitFor();
  await detail.getByText('QA appointment persisted note').waitFor();
  await page.waitForFunction(backdrop => Number(getComputedStyle(backdrop).opacity) >= 0.99, await detail.elementHandle());
  await shot(page, '03-appointment-customer-detail.png');
  await detail.getByRole('button', { name: 'Đóng' }).click();
  await page.locator('.modal-backdrop').waitFor({ state: 'detached' });

  await page.goto(`${base}/crm/potential/appointment`, { waitUntil: 'networkidle' });
  await appointmentRow.waitFor();
  assert.equal(await page.locator('#care-query').inputValue(), '');
  assert.equal(await page.locator('#care-status-filter').inputValue(), '');
  await shot(page, '04-appointments-reset.png');

  await page.goto(`${base}/finance/revenue`, { waitUntil: 'networkidle' });
  await page.locator('#add-finance-revenue').click();
  const createRevenue = page.locator('.modal-backdrop').filter({ hasText: 'Tạo doanh thu' });
  await createRevenue.waitFor();
  await createRevenue.locator('[name=code]').fill(revenueCode);
  await createRevenue.locator('[name=name]').fill('Khoản thu QA giao diện');
  await createRevenue.locator('[name=price]').fill('1200000');
  await createRevenue.locator('[name=discount_type]').selectOption('PERCENT');
  await createRevenue.locator('[name=discount_value]').fill('10');
  await createRevenue.locator('[name=amount_due]').fill('1080000');
  await createRevenue.locator('[name=center]').fill('EasyUp QA');
  await shot(page, '05-revenue-create-form.png');
  await createRevenue.locator('.form-actions .primary').click();
  await createRevenue.waitFor({ state: 'detached' });
  let revenueRow = page.locator('#screen table tbody tr').filter({ hasText: revenueCode });
  await revenueRow.waitFor();
  assert.match(await revenueRow.innerText(), /1\.200\.000/);
  await page.waitForFunction(() => {
    const toast = document.querySelector('#toast');
    return !toast || Number(getComputedStyle(toast).opacity) < 0.01;
  });
  await page.locator('#request-feedback').waitFor({ state: 'hidden' });
  await shot(page, '06-revenue-created.png');

  await page.locator('#finance-revenue-query').fill(revenueCode);
  await revenueRow.waitFor();
  await shot(page, '07-revenue-search.png');
  await page.locator('#finance-revenue-query').fill('');
  await revenueRow.waitFor();
  assert.equal(await page.locator('#finance-revenue-query').inputValue(), '');

  await revenueRow.locator('.finance-revenue-edit').first().click();
  const editRevenue = page.locator('.modal-backdrop').filter({ hasText: 'Sửa doanh thu' });
  await editRevenue.waitFor();
  await editRevenue.locator('[name=status]').selectOption('INACTIVE');
  await editRevenue.locator('[name=note]').fill('Updated through UI QA');
  await shot(page, '08-revenue-edit-form.png');
  await editRevenue.locator('.form-actions .primary').click();
  await editRevenue.waitFor({ state: 'detached' });
  revenueRow = page.locator('#screen table tbody tr').filter({ hasText: revenueCode });
  await revenueRow.getByText('Tạm khóa').waitFor();
  await page.reload({ waitUntil: 'networkidle' });
  revenueRow = page.locator('#screen table tbody tr').filter({ hasText: revenueCode });
  await revenueRow.getByText('Tạm khóa').waitFor();
  await shot(page, '09-revenue-persisted-after-reload.png');
  assert.equal(await page.locator('#export-finance-revenues').count(), 0, 'pinned reference does not show an export action on this route');

  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(100);
  const mobile = await page.evaluate(() => {
    const region = document.querySelector('#screen .finance-revenue-scroll');
    const hint = document.querySelector('#screen .finance-revenue-scroll-hint');
    return {
      viewport: innerWidth,
      content: document.documentElement.scrollWidth,
      regionWidth: region?.clientWidth || 0,
      scrollWidth: region?.scrollWidth || 0,
      role: region?.getAttribute('role'),
      label: region?.getAttribute('aria-label'),
      tabIndex: region?.tabIndex,
      hintVisible: Boolean(hint && getComputedStyle(hint).display !== 'none'),
    };
  });
  assert.ok(mobile.content <= mobile.viewport + 1, `revenue screen should not overflow horizontally on mobile: ${JSON.stringify(mobile)}`);
  assert.ok(mobile.scrollWidth > mobile.regionWidth, `revenue table should retain its readable width inside the scroll region: ${JSON.stringify(mobile)}`);
  assert.equal(mobile.role, 'region', 'revenue table needs a named scroll region');
  assert.match(mobile.label, /cuộn ngang để xem các cột/);
  assert.equal(mobile.tabIndex, 0, 'revenue table region should be keyboard focusable');
  assert.equal(mobile.hintVisible, true, 'mobile users need a visible horizontal-scroll hint');
  await shot(page, '10-revenue-mobile.png');
  const revenueTable = page.locator('#screen .finance-revenue-scroll');
  await revenueTable.focus();
  const initialScroll = await revenueTable.evaluate(node => node.scrollLeft);
  await page.keyboard.press('ArrowRight');
  const firstScroll = await revenueTable.evaluate(node => node.scrollLeft);
  assert.ok(firstScroll > initialScroll, 'ArrowRight should move the revenue table horizontally');
  let finalActionVisible = false;
  for (let attempt = 0; attempt < 12; attempt++) {
    finalActionVisible = await revenueTable.evaluate(region => {
      const action = region.querySelector('tbody tr td:last-child button');
      if (!action) return false;
      const viewport = region.getBoundingClientRect();
      const target = action.getBoundingClientRect();
      return target.left >= viewport.left - 1 && target.right <= viewport.right + 1;
    });
    if (finalActionVisible) break;
    await page.keyboard.press('ArrowRight');
  }
  assert.equal(finalActionVisible, true, 'keyboard scrolling should reveal the final column action');
  await shot(page, '11-revenue-mobile-actions-revealed.png');
  assert.deepEqual(errors, [], `browser errors: ${errors.join('; ')}`);
  console.log(JSON.stringify({ passed: true, appointments: 'search/status/action/date-range/detail/export/reload', revenue: 'create/search/edit/reload/mobile/horizontal-keyboard-scroll', mobile, screenshots: captureDir }));
} catch (error) {
  console.error(`CRM/revenue browser workflow failed: ${error.stack || error}\nServer output:\n${serverOutput}`);
  process.exitCode = 1;
} finally {
  await browser?.close();
  server.kill('SIGTERM');
  await new Promise(resolve => server.once('exit', resolve)).catch(() => {});
  rmSync(workDir, { recursive: true, force: true });
}
