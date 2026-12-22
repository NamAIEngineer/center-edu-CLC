import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import net from 'node:net';
import { spawn } from 'node:child_process';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.CENTER_EDU_TEST_BROWSER_MODULE || '/Users/nam/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const workDir = mkdtempSync(join(tmpdir(), 'center-edu-crm-filter-'));
const evidenceDir = process.env.CENTER_EDU_VISUAL_CAPTURE_DIR || join(tmpdir(), 'center-edu-crm-filter-evidence');
mkdirSync(evidenceDir, { recursive: true });
const password = 'CrmFilterDisposablePassword123';
const probe = net.createServer();
await new Promise(resolve => probe.listen(0, '127.0.0.1', resolve));
const port = probe.address().port;
await new Promise(resolve => probe.close(resolve));
const base = `http://127.0.0.1:${port}`;
const server = spawn('python3', ['app.py', '--host', '127.0.0.1', '--port', String(port), '--db', join(workDir, 'test.sqlite3'), '--production-bootstrap'], {
  cwd: process.cwd(),
  env: { ...process.env, CENTER_EDU_ADMIN_PASSWORD: password },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let serverOutput = '';
server.stdout.on('data', chunk => { serverOutput += String(chunk); });
server.stderr.on('data', chunk => { serverOutput += String(chunk); });
let browser;

try {
  for (let attempt = 0; attempt < 80; attempt++) {
    if (server.exitCode !== null) throw new Error(`Server exited: ${serverOutput}`);
    try { if ((await fetch(base)).status === 200) break; } catch { /* wait for startup */ }
    await new Promise(resolve => setTimeout(resolve, 100));
    if (attempt === 79) throw new Error(`Server did not start: ${serverOutput}`);
  }
  browser = await chromium.launch({ headless: true });
  const admin = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  admin.setDefaultTimeout(10000);
  const adminErrors = [];
  admin.on('pageerror', error => adminErrors.push(error.message));
  admin.on('console', message => { if (message.type() === 'error') adminErrors.push(message.text()); });
  await admin.goto(base);
  await admin.locator('[name=login]').fill('admin');
  await admin.locator('[name=password]').fill(password);
  await admin.locator('button[type=submit]').click();
  await admin.locator('#main-view:not([hidden])').waitFor();

  const fixture = await admin.evaluate(async () => {
    const api = window.CenterEdu.api;
    const branch = (await api('/api/branch-manager/branches', { method: 'POST', body: { code: 'CRM-FILTER-QA', name: 'Chi nhánh CRM filter QA' } })).data;
    const courseA = (await api('/api/courses', { method: 'POST', body: {
      branch_id: branch.id, code: 'CRM-FILTER-A', name: 'QA Course Alpha', level: 'KIDS',
      sessions_count: 4, fee_method: 'Theo khóa', fee: 100000, unit: 'Khóa',
    } })).data;
    const courseB = (await api('/api/courses', { method: 'POST', body: {
      branch_id: branch.id, code: 'CRM-FILTER-B', name: 'QA Course Beta', level: 'KIDS',
      sessions_count: 4, fee_method: 'Theo khóa', fee: 100000, unit: 'Khóa',
    } })).data;
    const classA = (await api('/api/classes/workflow', { method: 'POST', body: {
      branch_id: branch.id, course_id: courseA.id, code: 'CRM-FILTER-CLASS-A', name: 'QA Class Alpha',
      start_date: '2026-12-10', status: 'OPEN', student_ids: [],
      weekly_slots: [
        { weekday: 1, start_time: '09:00', end_time: '10:30' },
        { weekday: 3, start_time: '17:00', end_time: '18:30' },
      ],
    } })).data;
    const classB = (await api('/api/classes/workflow', { method: 'POST', body: {
      branch_id: branch.id, course_id: courseB.id, code: 'CRM-FILTER-CLASS-B', name: 'QA Class Beta',
      start_date: '2026-12-10', status: 'OPEN', student_ids: [],
      weekly_slots: [
        { weekday: 2, start_time: '11:00', end_time: '12:00' },
        { weekday: 4, start_time: '19:00', end_time: '20:00' },
      ],
    } })).data;
    const trialRows = [
      { customer_name: 'CRM FILTER Alpha', class_name: classA.class.name, schedule: '2026-12-14 09:00', status: 'Chưa phê duyệt' },
      { customer_name: 'CRM FILTER Beta', class_name: classB.class.name, schedule: '2026-12-15 11:00', status: 'Đã phê duyệt' },
    ];
    for (const data of trialRows) await api('/api/generated/screens', { method: 'POST', body: { route: '/crm/class_enroll_trail_wait', data } });
    const pendingRows = [
      { customer_name: 'CRM FILTER Alpha', center_name: branch.name, session_name: 'Thứ 2 09:00 - 10:30', sessions_count: 4, start_date: '2026-12-14', course_name: courseA.name, note: 'QA row Alpha', status: 'Đang chờ', created_by: 'QA' },
      { customer_name: 'CRM FILTER Beta', center_name: branch.name, session_name: 'Thứ 4 19:00 - 20:00', sessions_count: 4, start_date: '2026-12-16', course_name: courseB.name, note: 'QA row Beta', status: 'Hủy', created_by: 'QA' },
    ];
    for (const data of pendingRows) await api('/api/generated/screens', { method: 'POST', body: { route: '/crm/pending_enrollment/index', data } });
    const catalog = (await api('/api/crm/filter-options')).data;
    return { branch, courseA, courseB, classA: classA.class, classB: classB.class, catalog };
  });
  assert.ok(fixture.catalog.classes.some(item => item.name === 'QA Class Alpha'));
  assert.ok(fixture.catalog.courses.some(item => item.name === 'QA Course Alpha'));
  assert.ok(fixture.catalog.sessions.some(item => item.label === 'Thứ 2 09:00 - 10:30'));
  assert.equal(fixture.catalog.classes.some(item => /Đàn Thầy Thái|MissAlice/.test(item.name || '')), false);

  const sale = await admin.evaluate(async ({ branchId }) => {
    const api = window.CenterEdu.api;
    const staff = (await api('/api/staff', { method: 'POST', body: {
      fullname: 'CRM filter Sale QA', username: 'crm_filter_sale_qa',
      email: 'crm-filter-sale@example.test', password: 'CrmFilterSalePassword123',
      branch_id: branchId, roles: ['Nhân viên sale'],
    } })).data;
    return { id: staff.id, username: staff.username };
  }, { branchId: fixture.branch.id });

  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await page.goto(base);
  await page.locator('[name=login]').fill(sale.username);
  await page.locator('[name=password]').fill('CrmFilterSalePassword123');
  await page.locator('button[type=submit]').click();
  await page.locator('#main-view:not([hidden])').waitFor();

  const capture = async (name) => {
    await page.waitForTimeout(150);
    await page.screenshot({ path: join(evidenceDir, name), fullPage: true });
  };
  await page.goto(`${base}/sale/pending_enrollment/index`, { waitUntil: 'networkidle' });
  const courseSelect = page.locator('[data-crm-filter=course]');
  await courseSelect.waitFor();
  assert.ok((await courseSelect.locator('option').allTextContents()).includes('QA Course Alpha'));
  assert.ok((await courseSelect.locator('option').allTextContents()).includes('QA Course Beta'));
  assert.equal((await courseSelect.locator('option').allTextContents()).some(text => /Tiếng anh cơ bản 1|STARTERS/.test(text)), false);
  await capture('pending-empty-filters.png');
  await page.locator('[data-crm-filter=status]').selectOption({ label: 'Đang chờ' });
  await page.locator('[data-crm-filter=weekday]').selectOption('1');
  await page.locator('[data-crm-filter=session]').selectOption({ label: 'Thứ 2 09:00 - 10:30' });
  await page.locator('[data-crm-filter=course]').selectOption({ label: 'QA Course Alpha' });
  await page.locator('[data-crm-filter=query]').fill('CRM FILTER Alpha');
  const pendingRows = page.locator('#screen tbody tr[data-record-id]');
  await page.waitForFunction(() => document.querySelectorAll('#screen tbody tr[data-record-id]:not([hidden])').length === 1);
  assert.equal(await pendingRows.filter({ hasText: 'CRM FILTER Alpha' }).count(), 1);
  assert.equal(await pendingRows.filter({ hasText: 'CRM FILTER Beta' }).count(), 1);
  assert.equal(await pendingRows.filter({ hasText: 'CRM FILTER Beta' }).isVisible(), false);
  await capture('pending-combined-filters.png');
  await page.locator('[data-crm-filter=status]').selectOption('');
  await page.locator('[data-crm-filter=weekday]').selectOption('');
  await page.locator('[data-crm-filter=session]').selectOption('');
  await page.locator('[data-crm-filter=course]').selectOption('');
  await page.locator('[data-crm-filter=query]').fill('');
  await page.waitForFunction(() => document.querySelectorAll('#screen tbody tr[data-record-id]:not([hidden])').length === 2);
  await page.reload({ waitUntil: 'networkidle' });
  await page.locator('[data-crm-filter=course]').waitFor();
  await page.locator('[data-crm-filter=course]').selectOption({ label: 'QA Course Alpha' });
  await page.waitForFunction(() => document.querySelectorAll('#screen tbody tr[data-record-id]:not([hidden])').length === 1);
  assert.equal(await pendingRows.filter({ hasText: 'CRM FILTER Alpha' }).isVisible(), true, 'filter should work after reload');
  await capture('pending-filter-after-reload.png');

  await page.goto(`${base}/sale/class_enroll_trail_wait`, { waitUntil: 'networkidle' });
  const classSelect = page.locator('[data-crm-filter=class]');
  await classSelect.waitFor();
  assert.ok((await classSelect.locator('option').allTextContents()).includes('QA Class Alpha'));
  await classSelect.selectOption({ label: 'QA Class Alpha' });
  await page.locator('[data-crm-filter=status]').selectOption({ label: 'Chưa phê duyệt' });
  await page.locator('[data-crm-filter=date_from]').fill('2026-12-14');
  await page.locator('[data-crm-filter=date_to]').fill('2026-12-14');
  await page.locator('[data-crm-filter=query]').fill('CRM FILTER Alpha');
  await page.waitForFunction(() => document.querySelectorAll('#screen tbody tr[data-record-id]:not([hidden])').length === 1);
  const trialRows = page.locator('#screen tbody tr[data-record-id]');
  assert.equal(await trialRows.filter({ hasText: 'CRM FILTER Alpha' }).isVisible(), true);
  assert.equal(await trialRows.filter({ hasText: 'CRM FILTER Beta' }).isVisible(), false);
  await capture('trial-combined-filters.png');

  await page.setViewportSize({ width: 390, height: 844 });
  const mobile = await page.evaluate(() => ({ width: document.documentElement.scrollWidth, viewport: innerWidth }));
  assert.equal(mobile.width, mobile.viewport, `CRM filters overflow on mobile: ${JSON.stringify(mobile)}`);
  await capture('trial-filters-mobile.png');

  await admin.goto(`${base}/crm/pending_enrollment/index`, { waitUntil: 'networkidle' });
  await admin.locator('[data-crm-filter=course]').waitFor();
  assert.ok((await admin.locator('[data-crm-filter=course] option').allTextContents()).includes('QA Course Alpha'));
  assert.equal(await admin.locator('.w3-export').isVisible(), true, 'CRM pending route should retain its observed Excel action');
  await admin.screenshot({ path: join(evidenceDir, 'crm-pending-filters.png'), fullPage: true });
  await admin.goto(`${base}/crm/class_enroll_trail_wait`, { waitUntil: 'networkidle' });
  await admin.locator('[data-crm-filter=class]').waitFor();
  assert.ok((await admin.locator('[data-crm-filter=class] option').allTextContents()).includes('QA Class Alpha'));
  await admin.locator('[data-crm-filter=status]').selectOption({ label: 'Chưa phê duyệt' });
  await admin.locator('[data-crm-filter=date_from]').fill('2026-12-14');
  await admin.locator('[data-crm-filter=date_to]').fill('2026-12-14');
  await admin.waitForFunction(() => document.querySelectorAll('#screen tbody tr[data-record-id]:not([hidden])').length === 1);
  await admin.screenshot({ path: join(evidenceDir, 'crm-trial-filtered.png'), fullPage: true });
  assert.deepEqual(errors, [], `Sale filter flow emitted browser errors: ${errors.join(' | ')}`);
  assert.deepEqual(adminErrors, [], `Admin setup emitted browser errors: ${adminErrors.join(' | ')}`);
  console.log(JSON.stringify({ result: 'PASS', role: 'Sale', routes: ['/sale/pending_enrollment/index', '/sale/class_enroll_trail_wait'], options: { classes: fixture.catalog.classes.length, courses: fixture.catalog.courses.length, sessions: fixture.catalog.sessions.length }, evidenceDir }));
} finally {
  await browser?.close();
  server.kill('SIGTERM');
  await new Promise(resolve => server.once('exit', resolve)).catch(() => {});
  rmSync(workDir, { recursive: true, force: true });
}
