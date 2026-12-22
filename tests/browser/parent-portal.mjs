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
const dir = mkdtempSync(join(tmpdir(), 'center-edu-parent-portal-'));
const password = 'parent-portal-disposable-admin';
const parentPassword = 'parent-portal-browser-test';
const probe = net.createServer();
await new Promise(resolve => probe.listen(0, '127.0.0.1', resolve));
const port = probe.address().port;
await new Promise(resolve => probe.close(resolve));
const base = `http://127.0.0.1:${port}`;
const server = spawn('python3', ['app.py', '--host', '127.0.0.1', '--port', String(port), '--db', join(dir, 'parent.sqlite3')], {
  cwd: root,
  env: { ...process.env, CENTER_EDU_DEMO_PASSWORD: password },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let serverOutput = '';
server.stdout.on('data', chunk => { serverOutput += String(chunk); });
server.stderr.on('data', chunk => { serverOutput += String(chunk); });
const evidence = process.env.CENTER_EDU_VISUAL_CAPTURE_DIR || join(root, 'docs/qa/parent-portal-20261222/screenshots');
let browser;

async function waitForServer() {
  for (let attempt = 0; attempt < 100; attempt++) {
    if (server.exitCode !== null) throw new Error(`Temporary server exited: ${serverOutput}`);
    try { if ((await fetch(`${base}/api/health`)).ok) return; } catch { /* startup */ }
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error(`Temporary server did not start: ${serverOutput}`);
}

async function login(page, username, secret) {
  await page.locator('[name=login]').fill(username);
  await page.locator('[name=password]').fill(secret);
  await page.locator('#login-form button[type=submit]').click();
  await page.locator('#main-view:not([hidden])').waitFor();
}

async function screenshot(page, name) {
  await page.locator('#request-feedback').waitFor({ state: 'hidden' });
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
  await login(page, 'admin', password);

  const created = await page.evaluate(async () => {
    const branches = (await CenterEdu.api('/api/branch-manager/branches')).data || [];
    const branch = branches[0];
    if (!branch) throw new Error('The isolated customer fixture must provide a branch');
    const listed = (await CenterEdu.api('/api/students')).data || [];
    let student = listed.find(item => String(item.branch_id) === String(branch.id));
    if (!student) student = (await CenterEdu.api('/api/students', { method: 'POST', body: {
      student_code: `PARENT-PORTAL-CHILD-${Date.now()}`, full_name: 'Học viên cổng phụ huynh',
      email: 'parent-portal-child@example.test', branch_id: branch.id,
    } })).data;
    const suffix = String(Date.now());
    return { studentId: student.id, studentName: student.full_name, studentCode: student.student_code, branchId: branch.id,
      code: `PARENT-PORTAL-${suffix}`, username: `PARENT-PORTAL-${suffix}` };
  });

  await page.evaluate(() => navigate('/center/parent/index'));
  await page.locator('.w6-people-screen').waitFor();
  await page.locator('[data-w6-action="create"]').click();
  const parentForm = page.locator('.w6-form-card form');
  await parentForm.waitFor();
  await parentForm.locator('[name=fullname]').fill('Phụ huynh kiểm thử');
  await parentForm.locator('[name=username]').fill(created.username);
  await parentForm.locator('[name=password]').fill(parentPassword);
  await parentForm.locator('[name=code]').fill(created.code);
  await parentForm.locator('[name=source_type]').fill('Học viên');
  await parentForm.locator('[name=source_id]').fill('QA-REFERRAL-001');
  await parentForm.locator('[name=branch_id]').selectOption(String(created.branchId));
  const studentPicker = parentForm.locator('.w6-compact-multi');
  await studentPicker.locator('summary').click();
  await studentPicker.locator('.w6-compact-options label').filter({ hasText: `${created.studentName} (${created.studentCode})` }).locator('input').check();
  assert.deepEqual(
    await page.locator('.w6-filter-strip input,.w6-filter-strip select').evaluateAll(items => items.map(item => item.name)),
    ['q', 'status', 'source_type', 'source', 'student_count', 'student_table_length'],
    'dedicated parent filter names must survive generated-screen normalization',
  );
  await screenshot(page, '00-parent-account-create-form.png');
  await parentForm.locator('button[type=submit]').click();
  const parentRow = page.locator('tr[data-record-id]').filter({ hasText: created.username });
  try {
    await parentRow.waitFor();
  } catch {
    const error = await page.locator('.w6-form-card .w6-form-error').innerText().catch(() => '');
    await screenshot(page, '00-parent-account-create-error.png').catch(() => {});
    throw new Error(`Parent account create did not save: ${error || 'row did not appear'}; server: ${serverOutput}`);
  }
  const parentRecord = await page.evaluate(async username => (await CenterEdu.api('/api/parents'))?.data?.find(item => item.username === username), created.username);
  assert.ok(parentRecord?.id, 'parent account created through the management screen');
  assert.deepEqual(parentRecord.student_ids, [created.studentId]);
  assert.equal(parentRecord.password, '', 'the list response must not expose a password');
  assert.equal(Object.hasOwn(parentRecord, 'password_hash'), false, 'the list response must not expose a password hash');

  await parentRow.locator('.row-action').first().click();
  const editParentForm = page.locator('.w6-form-card form');
  await editParentForm.waitFor();
  const parentPasswordReset = 'parent-portal-browser-reset';
  await editParentForm.locator('[name=fullname]').fill('Phụ huynh kiểm thử đã cập nhật');
  await editParentForm.locator('[name=password]').fill(parentPasswordReset);
  await screenshot(page, '01-parent-account-edit-password.png');
  await editParentForm.locator('button[type=submit]').click();
  try {
    await editParentForm.waitFor({ state: 'detached', timeout: 8000 });
  } catch {
    const error = await editParentForm.locator('.w6-form-error').innerText().catch(() => '');
    throw new Error(`Parent account edit did not save: ${error || 'form remained open'}`);
  }
  await page.locator('tr[data-record-id]').filter({ hasText: 'Phụ huynh kiểm thử đã cập nhật' }).waitFor();
  const updatedParent = await page.evaluate(async id => (await CenterEdu.api(`/api/parents/${id}`)).data, parentRecord.id);
  assert.equal(updatedParent.fullname, 'Phụ huynh kiểm thử đã cập nhật');
  assert.equal(updatedParent.password, '', 'the detail response must not expose a password');

  const statusFilter = page.locator('.w6-filter-strip select[name=status]');
  await statusFilter.selectOption({ label: 'Đang khóa' });
  await page.locator('tr[data-record-id]').filter({ hasText: created.username }).waitFor({ state: 'detached' });
  await statusFilter.selectOption({ label: 'Hoạt động' });
  await page.locator('tr[data-record-id]').filter({ hasText: created.username }).waitFor();
  await page.locator('.w6-filter-strip select[name=source_type]').selectOption({ label: 'Học viên' });
  await page.locator('tr[data-record-id]').filter({ hasText: created.username }).waitFor();
  await page.locator('.w6-filter-strip input[name=source]').fill('QA-REFERRAL-001');
  await page.locator('tr[data-record-id]').filter({ hasText: created.username }).waitFor();
  await page.locator('.w6-filter-strip select[name=student_count]').selectOption({ label: 'Phụ huynh có 1 học viên' });
  await page.locator('tr[data-record-id]').filter({ hasText: created.username }).waitFor();
  await page.locator('.w6-filter-strip select[name=student_count]').selectOption({ label: 'Phụ huynh có nhiều học viên' });
  await page.locator('tr[data-record-id]').filter({ hasText: created.username }).waitFor({ state: 'detached' });
  await page.locator('.w6-filter-strip select[name=student_count]').selectOption({ label: 'Tất cả' });
  await page.locator('tr[data-record-id]').filter({ hasText: created.username }).waitFor();
  await screenshot(page, '02-parent-list-after-filters.png');

  const logoutResponse = await page.evaluate(async () => (await CenterEdu.api('/api/auth/logout', { method: 'POST', body: {} })).ok);
  assert.equal(logoutResponse, true, 'admin session should end before parent sign-in');
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.locator('#login-view:not([hidden])').waitFor();
  await login(page, created.username, parentPasswordReset);
  await page.locator('.parent-welcome').waitFor();
  assert.equal(await page.locator('.parent-app-header').count(), 1);
  assert.equal(await page.locator('.topbar').isVisible(), false, 'parent should not see the staff toolbar');
  assert.equal(await page.locator('.sidebar').isVisible(), false, 'parent should not see staff navigation');
  await page.getByRole('heading', { name: `Chào ${created.studentName}` }).waitFor();
  await screenshot(page, '01-parent-overview-desktop.png');

  await page.getByRole('tab', { name: 'Lịch học' }).click();
  await page.getByRole('heading', { name: 'Các buổi học' }).waitFor();
  await screenshot(page, '02-parent-schedule-desktop.png');
  await page.getByRole('tab', { name: 'Kết quả học tập' }).click();
  await page.getByRole('heading', { name: 'Điểm danh và kết quả' }).waitFor();
  await screenshot(page, '03-parent-progress-desktop.png');
  await page.getByRole('tab', { name: 'Thông báo lớp' }).click();
  await page.getByRole('heading', { name: 'Thông báo lớp' }).waitFor();
  await screenshot(page, '04-parent-updates-desktop.png');

  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.locator('.parent-welcome').waitFor();
  assert.equal(await page.locator('#login-view').isVisible(), false, 'parent session should survive a page reload');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('tab', { name: 'Tổng quan' }).click();
  await page.locator('.parent-welcome').waitFor();
  const widths = await page.evaluate(() => ({ viewport: window.innerWidth, document: document.documentElement.scrollWidth, body: document.body.scrollWidth }));
  assert.ok(widths.document <= widths.viewport && widths.body <= widths.viewport, `parent mobile portal overflows horizontally: ${JSON.stringify(widths)}`);
  await screenshot(page, '05-parent-overview-mobile.png');

  await page.getByRole('button', { name: 'Đăng xuất' }).click();
  await page.locator('#login-view:not([hidden])').waitFor();
  assert.equal(errors.length, 0, `browser errors: ${errors.join('; ')}`);
  console.log(`Parent portal browser flow PASS: linked child ${created.studentName}; reload persistence, four sections, logout and 390px mobile layout verified. Screenshots: ${evidence}`);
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
