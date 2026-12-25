import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import net from 'node:net';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.CENTER_EDU_TEST_BROWSER_MODULE || '/Users/nam/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const dir = mkdtempSync(join(tmpdir(), 'center-edu-contract-balance-'));
const password = 'contract-balance-disposable-test';
const captureDir = process.env.CENTER_EDU_VISUAL_CAPTURE_DIR;
const probe = net.createServer();
await new Promise(resolve => probe.listen(0, '127.0.0.1', resolve));
const port = probe.address().port;
await new Promise(resolve => probe.close(resolve));
const base = `http://127.0.0.1:${port}`;
const server = spawn('python3', ['app.py', '--host', '127.0.0.1', '--port', String(port), '--db', join(dir, 'test.sqlite3'), '--production-bootstrap'], {
  cwd: process.cwd(),
  env: { ...process.env, CENTER_EDU_ADMIN_PASSWORD: password, CENTER_EDU_INITIAL_BRANCH_CODE: 'QA', CENTER_EDU_INITIAL_BRANCH_NAME: 'Chi nhánh QA' },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let serverOutput = '';
server.stdout.on('data', chunk => { serverOutput += String(chunk); });
server.stderr.on('data', chunk => { serverOutput += String(chunk); });

let browser;
const errors = [];
let page;
const capture = async name => {
  if (captureDir) {
    await page.locator('.request-feedback').waitFor({ state: 'hidden' });
    mkdirSync(captureDir, { recursive: true });
    await page.screenshot({ path: join(captureDir, name), fullPage: true });
  }
};

try {
  for (let attempt = 0; attempt < 80; attempt++) {
    if (server.exitCode !== null) throw new Error(`Server exited: ${serverOutput}`);
    try { if ((await fetch(base)).status === 200) break; } catch { /* startup */ }
    await new Promise(resolve => setTimeout(resolve, 100));
    if (attempt === 79) throw new Error(`Server did not start: ${serverOutput}`);
  }
  browser = await chromium.launch({ headless: true });
  page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  page.setDefaultTimeout(10000);
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(base);
  await page.locator('[name=login]').fill('admin');
  await page.locator('[name=password]').fill(password);
  await page.locator('button[type=submit]').click();
  await page.locator('#main-view:not([hidden])').waitFor();

  const suffix = String(Date.now());
  const fixture = await page.evaluate(async suffix => {
    const due = new Date();
    due.setDate(due.getDate() - 1);
    const dueDate = `${due.getFullYear()}-${String(due.getMonth() + 1).padStart(2, '0')}-${String(due.getDate()).padStart(2, '0')}`;
    const branch = (await api('/api/branch-manager/branches')).data[0];
    const student = (await api('/api/students', { method: 'POST', body: {
      student_code: `QA-BALANCE-${suffix}`, full_name: 'Học viên kiểm thử cân đối',
      email: `qa-balance-${suffix}@example.test`, branch_id: branch.id,
    } })).data;
    const course = (await api('/api/courses', { method: 'POST', body: {
      code: `QA-BALANCE-${suffix}`, name: 'Khóa kiểm thử cân đối', sessions_count: 10,
      fee_method: 'BY_COURSE', fee: 1000000, daily_evaluation: 'Đánh giá kiểm thử cân đối',
    } })).data;
    const classroom = (await api('/api/classes', { method: 'POST', body: {
      course_id: course.id, code: `QA-BALANCE-${suffix}`, name: 'Lớp kiểm thử cân đối',
      branch_id: branch.id, status: 'OPEN',
    } })).data;
    const record = (await api('/api/finance/contracts', { method: 'POST', body: {
      contract_code: `QA-BALANCE-${suffix}`,
      created_date: new Date().toISOString().slice(0, 10),
      customer_type: 'STUDENT', student_id: student.id, account_id: student.id,
      course_id: course.id, class_id: classroom.id,
      payment_due_date: dueDate,
      payment_due_amount: 750000,
      total_amount: 1000000,
      paid_amount: 250000,
      payment_status: 'PAID',
    } })).data;
    return { id: record.id, contractCode: record.contract_code, version: record.version };
  }, suffix);
  assert.equal(fixture.version, 1);

  await page.evaluate(() => navigate('/finance/contract'));
  await page.locator('#finance-contract-filter-apply').waitFor();
  const row = page.locator('#screen tr').filter({ hasText: fixture.contractCode }).first();
  await row.waitFor();
  await row.locator('.badge').filter({ hasText: 'Quá hạn' }).waitFor();
  await capture('contract-balance-overdue.png');

  await row.locator('details summary').click();
  await row.getByRole('button', { name: 'Chỉnh sửa hợp đồng' }).click();
  const modal = page.locator('.modal').filter({ has: page.getByRole('heading', { name: 'Sửa hợp đồng' }) });
  await modal.waitFor();
  await capture('contract-edit-before-conflict.png');
  await page.evaluate(async id => api(`/api/finance/contracts/${id}`, { method: 'POST', body: { version: 1, note: 'Đã cập nhật từ cửa sổ khác' } }), fixture.id);
  await modal.locator('[name=paid_amount]').fill('1000000');
  const staleRequest = page.waitForRequest(request => request.url().includes(`/api/finance/contracts/${fixture.id}`) && request.method() === 'POST');
  const staleUpdate = page.waitForResponse(response => response.url().includes(`/api/finance/contracts/${fixture.id}`) && response.request().method() === 'POST');
  await modal.getByRole('button', { name: 'Lưu' }).click();
  assert.equal((await staleRequest).postDataJSON().version, 1);
  assert.equal((await staleUpdate).status(), 409);
  await capture('contract-edit-conflict-reload.png');
  await modal.getByRole('button', { name: 'Tải lại' }).click();
  const refreshedModal = page.locator('.modal').filter({ has: page.getByRole('heading', { name: 'Sửa hợp đồng' }) });
  await refreshedModal.waitFor();
  assert.equal(await refreshedModal.locator('[name=note]').inputValue(), 'Đã cập nhật từ cửa sổ khác');
  await capture('contract-edit-conflict-reloaded.png');
  await refreshedModal.locator('[name=paid_amount]').fill('1000000');
  await refreshedModal.locator('.contract-due-remove').click();
  const refreshedRequest = page.waitForRequest(request => request.url().includes(`/api/finance/contracts/${fixture.id}`) && request.method() === 'POST');
  const update = page.waitForResponse(response => response.url().includes(`/api/finance/contracts/${fixture.id}`) && response.request().method() === 'POST');
  await refreshedModal.getByRole('button', { name: 'Lưu' }).click();
  assert.equal((await refreshedRequest).postDataJSON().version, 2);
  assert.equal((await update).status(), 200);
  await row.locator('.badge').filter({ hasText: 'Đã thanh toán' }).waitFor();
  await row.getByText('0 VND', { exact: true }).waitFor();
  await capture('contract-balance-paid-after-save.png');

  const stale = await page.evaluate(async ({ id, version }) => {
    try {
      await api(`/api/finance/contracts/${id}`, { method: 'POST', body: { version, note: 'stale write' } });
      return 'unexpected-success';
    } catch (error) {
      return error.code || error.status || error.message;
    }
  }, { id: fixture.id, version: fixture.version });
  assert.equal(stale, 'CONFLICT');
  assert.deepEqual(errors, []);
  console.log('PASS finance contract: derived overdue/paid state, visible balance, version token, stale-write rejection');
} finally {
  if (browser) await browser.close();
  server.kill('SIGTERM');
  if (server.exitCode === null) await new Promise(resolve => server.once('exit', resolve));
  rmSync(dir, { recursive: true, force: true });
}
