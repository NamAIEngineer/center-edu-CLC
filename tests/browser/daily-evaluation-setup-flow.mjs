import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import net from 'node:net';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.CENTER_EDU_TEST_BROWSER_MODULE || '/Users/nam/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const root = process.cwd();
const dir = mkdtempSync(join(tmpdir(), 'center-edu-daily-evaluation-browser-'));
const password = 'daily-evaluation-disposable-test';
const probe = net.createServer();
await new Promise((resolve) => probe.listen(0, '127.0.0.1', resolve));
const port = probe.address().port;
await new Promise((resolve) => probe.close(resolve));
const server = spawn('python3', ['app.py', '--host', '127.0.0.1', '--port', String(port), '--db', join(dir, 'test.sqlite3')], {
  cwd: root, env: { ...process.env, CENTER_EDU_DEMO_PASSWORD: password }, stdio: ['ignore', 'pipe', 'pipe'],
});
let serverOutput = '';
server.stdout.on('data', chunk => { serverOutput += String(chunk); });
server.stderr.on('data', chunk => { serverOutput += String(chunk); });
const base = `http://127.0.0.1:${port}`;
async function waitForServer() {
  for (let attempt = 0; attempt < 80; attempt++) {
    if (server.exitCode !== null) throw new Error(`Server exited: ${serverOutput}`);
    try { if ((await fetch(base)).status === 200) return; } catch { /* startup */ }
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error(`Server did not start: ${serverOutput}`);
}

let browser;
try {
  await waitForServer();
  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  const capture = async name => {
    if (!process.env.CENTER_EDU_VISUAL_CAPTURE_DIR) return;
    await page.waitForFunction(() => document.querySelector('#request-feedback')?.hidden === true, null, { timeout: 8000 });
    mkdirSync(process.env.CENTER_EDU_VISUAL_CAPTURE_DIR, { recursive: true });
    await page.screenshot({ path: join(process.env.CENTER_EDU_VISUAL_CAPTURE_DIR, name), fullPage: true });
  };

  await page.goto(base);
  await page.locator('[name=login]').fill('admin');
  await page.locator('[name=password]').fill(password);
  await page.locator('button[type=submit]').click();
  await page.locator('#main-view:not([hidden])').waitFor();

  const group = page.locator('#reference-nav .nav-rail-group[data-group="Thiết lập"]');
  await group.locator('.nav-rail-item').click();
  const routeItem = group.locator('.nav-item[data-route="/setup/daily-evaluation"]');
  await routeItem.waitFor({ state: 'visible' });
  await capture('daily-evaluation-menu-open.png');
  await routeItem.click();
  await page.waitForFunction(() => location.pathname === '/setup/daily-evaluation');
  const setup = page.locator('#screen .w6-daily-evaluation');
  await setup.waitFor();
  await setup.getByText('Chưa có bài đánh giá').waitFor();
  await capture('daily-evaluation-empty.png');

  const fixtureName = `QA đánh giá ${Date.now()}`;
  const updatedName = `${fixtureName} đã sửa`;
  await setup.locator('[data-w6-action="create"]').click();
  const evaluationDialog = page.locator('.w6-setup-modal[role="dialog"]');
  await evaluationDialog.waitFor();
  await evaluationDialog.locator('[name=name]').fill(fixtureName);
  await evaluationDialog.locator('[name=description]').fill('Bản ghi QA tạm để xác minh luồng thiết lập.');
  await evaluationDialog.locator('input[name=status][value="Hoạt động"]').check();
  await capture('daily-evaluation-create-dialog.png');
  await evaluationDialog.getByRole('button', { name: 'Lưu' }).click();
  let evaluationItem = setup.locator('.w6-evaluation-item').filter({ hasText: fixtureName });
  await evaluationItem.waitFor();
  await capture('daily-evaluation-created.png');
  await evaluationItem.click();
  const detail = setup.locator('.w6-evaluation-detail');
  await detail.getByRole('heading', { name: fixtureName }).waitFor();

  await detail.locator('.w6-daily-criterion-create').click();
  const criterionDialog = page.locator('.w6-setup-modal[role="dialog"]');
  await criterionDialog.waitFor();
  await criterionDialog.locator('[name=name]').fill('Điểm danh đúng giờ');
  await criterionDialog.locator('[name=assessment_type]').selectOption({ label: 'Nhập điểm' });
  await criterionDialog.locator('[name=max_value]').fill('10');
  await criterionDialog.locator('input[name=status][value="Hoạt động"]').check();
  await capture('daily-evaluation-criterion-create.png');
  await criterionDialog.getByRole('button', { name: 'Lưu' }).click();
  let criterionRow = detail.locator('tbody tr').filter({ hasText: 'Điểm danh đúng giờ' });
  await criterionRow.waitFor();

  await criterionRow.getByRole('button', { name: 'Sửa' }).click();
  const editCriterionDialog = page.locator('.w6-setup-modal[role="dialog"]');
  await editCriterionDialog.waitFor();
  await editCriterionDialog.locator('[name=name]').fill('Điểm danh và chuyên cần');
  await editCriterionDialog.getByRole('button', { name: 'Lưu' }).click();
  criterionRow = setup.locator('.w6-daily-criteria-table tbody tr').filter({ hasText: 'Điểm danh và chuyên cần' });
  await criterionRow.waitFor();
  await capture('daily-evaluation-criterion-updated.png');

  page.once('dialog', dialog => dialog.accept());
  await criterionRow.getByRole('button', { name: 'Xóa' }).click();
  await setup.locator('.w6-daily-criteria-table .empty-row').waitFor();
  await capture('daily-evaluation-criterion-deleted.png');

  await detail.getByRole('button', { name: 'Sửa' }).click();
  const editEvaluationDialog = page.locator('.w6-setup-modal[role="dialog"]');
  await editEvaluationDialog.waitFor();
  await editEvaluationDialog.locator('[name=name]').fill(updatedName);
  await editEvaluationDialog.getByRole('button', { name: 'Lưu' }).click();
  evaluationItem = setup.locator('.w6-evaluation-item').filter({ hasText: updatedName });
  await evaluationItem.waitFor();
  await evaluationItem.click();
  await setup.locator('.w6-evaluation-detail').getByRole('heading', { name: updatedName }).waitFor();
  await page.reload();
  await page.waitForFunction(() => location.pathname === '/setup/daily-evaluation');
  const afterReload = page.locator('#screen .w6-daily-evaluation');
  const persistedItem = afterReload.locator('.w6-evaluation-item').filter({ hasText: updatedName });
  await persistedItem.waitFor();
  await persistedItem.click();
  await afterReload.locator('.w6-evaluation-detail').getByRole('heading', { name: updatedName }).waitFor();
  await capture('daily-evaluation-after-reload.png');

  page.once('dialog', dialog => dialog.accept());
  await afterReload.locator('.w6-daily-evaluation-delete').click();
  await afterReload.getByText('Chưa có bài đánh giá').waitFor();
  const remaining = await page.evaluate(async name => {
    const result = await window.CenterEdu.api(`/api/generated/screens?route=${encodeURIComponent('/setup/daily-evaluation')}&q=${encodeURIComponent(name)}`);
    return result.data.records;
  }, fixtureName);
  assert.deepEqual(remaining, [], 'temporary QA evaluation must be removed from the disposable database');
  await capture('daily-evaluation-deleted.png');

  assert.deepEqual(errors, []);
  console.log('PASS setup menu navigation; daily evaluation create/edit/reload/delete; criterion create/edit/delete; no console or page errors');
} finally {
  if (browser) await browser.close();
  server.kill('SIGTERM');
  rmSync(dir, { recursive: true, force: true });
}
