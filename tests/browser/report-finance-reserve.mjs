import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.CENTER_EDU_TEST_BROWSER_MODULE || '/Users/nam/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const captureDir = path.resolve(process.env.CENTER_EDU_VISUAL_CAPTURE_DIR || path.join(os.tmpdir(), 'easyup-report-reserve'));
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'center-edu-report-reserve-'));
const database = path.join(temporary, 'isolated.sqlite3');
const password = 'QA-Only-Reserve-Report-20270102';
const center = 'Trung tâm CenterOnline - Demo';
const route = '/report/finance/reserve';
const serverScript = [
  'import json, sys, threading',
  'from pathlib import Path',
  'from app import create_server',
  "server = create_server(Path(sys.argv[1]), '127.0.0.1', 0)",
  'service = server.service',
  'db = service.db',
  "tenant = db.execute('SELECT id FROM bm_tenants ORDER BY id LIMIT 1').fetchone()",
  "if tenant is None: raise RuntimeError('isolated tenant was not initialized')",
  "branch_id = db.execute('INSERT INTO bm_branches(tenant_id,code,name,status) VALUES(?,?,?,?)', (tenant['id'], 'QA-RESERVE-REPORT', 'Trung tâm CenterOnline - Demo', 'active')).lastrowid",
  "db.execute('INSERT INTO bm_branches(tenant_id,code,name,status) VALUES(?,?,?,?)', (tenant['id'], 'QA-RESERVE-OTHER', 'QA chi nhánh khác', 'active'))",
  "db.execute('INSERT INTO students(id,student_code,full_name,email) VALUES(?,?,?,?)', (990001, 'QA-RSV-A', 'QA Student Reserve', 'qa-reserve-a@example.test'))",
  "db.execute('INSERT INTO students(id,student_code,full_name,email) VALUES(?,?,?,?)', (990002, 'QA-RSV-B', 'QA Student Reserve', 'qa-reserve-b@example.test'))",
  "db.execute('INSERT INTO finance_contracts(contract_code,customer_type,student_id,class_id,created_date,created_at,updated_at) VALUES(?,?,?,?,?,?,?)', ('HD-QA-RSV-A', 'STUDENT', 990001, None, '2026-11-01', '2026-11-01T00:00:00Z', '2026-11-01T00:00:00Z'))",
  "db.execute('INSERT INTO finance_contracts(contract_code,customer_type,student_id,class_id,created_date,created_at,updated_at) VALUES(?,?,?,?,?,?,?)', ('HD-QA-RSV-B', 'STUDENT', 990002, None, '2026-11-01', '2026-11-01T00:00:00Z', '2026-11-01T00:00:00Z'))",
  "db.execute('INSERT INTO bm_entity_scopes(entity,entity_id,tenant_id,branch_id) VALUES(?,?,?,?)', ('student', 990001, tenant['id'], branch_id))",
  "other_branch = db.execute(\"SELECT id FROM bm_branches WHERE code='QA-RESERVE-OTHER'\").fetchone()['id']",
  "db.execute('INSERT INTO bm_entity_scopes(entity,entity_id,tenant_id,branch_id) VALUES(?,?,?,?)', ('student', 990002, tenant['id'], other_branch))",
  "service.finance_reserve_store.create({'reserve_code':'BL-QA-RSV-A','student_name':'QA Student Reserve','reserve_date':'2026-11-30','amount_or_days':12,'contract_code':'HD-QA-RSV-A','course_name':'QA Reserve Course','status':'Đã cộng vào ví','note':'isolated report QA'}, role='ADMIN', actor='QA')",
  "service.finance_reserve_store.create({'reserve_code':'BL-QA-RSV-OLD','student_name':'QA Student Reserve','reserve_date':'2026-11-29','amount_or_days':4,'contract_code':'HD-QA-RSV-A','course_name':'QA Reserve Course','status':'Chờ xử lý','note':'isolated report QA'}, role='ADMIN', actor='QA')",
  "service.finance_reserve_store.create({'reserve_code':'BL-QA-RSV-OTHER','student_name':'QA Student Reserve','reserve_date':'2026-11-30','amount_or_days':6,'contract_code':'HD-QA-RSV-B','course_name':'QA Reserve Course','status':'Đã hoàn trả','note':'isolated report QA'}, role='ADMIN', actor='QA')",
  "service.finance_reserve_store.create({'reserve_code':'BL-QA-RSV-NEXT','student_name':'QA Student Reserve','reserve_date':'2026-12-01','amount_or_days':8,'contract_code':'HD-QA-RSV-A','course_name':'QA Reserve Course','status':'Chờ xử lý','note':'isolated report QA'}, role='ADMIN', actor='QA')",
  'db.commit()',
  'threading.Thread(target=server.serve_forever, daemon=True).start()',
  "print(json.dumps({'port': server.server_port}), flush=True)",
  'threading.Event().wait()',
].join('\n');

function startServer() {
  return new Promise((resolve, reject) => {
    const child = spawn('python3', ['-u', '-c', serverScript, database], {
      cwd: process.cwd(),
      env: { ...process.env, CENTER_EDU_DEMO_PASSWORD: password },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stdout = '';
    let stderr = '';
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', chunk => {
      stdout += chunk;
      const newline = stdout.indexOf('\n');
      if (newline < 0) return;
      try { resolve({ child, fixture: JSON.parse(stdout.slice(0, newline)) }); }
      catch (error) { child.kill('SIGTERM'); reject(new Error(`${stderr}\n${error.message}`)); }
    });
    child.stderr.on('data', chunk => { stderr += chunk; });
    child.once('error', reject);
    child.once('exit', code => {
      if (!stdout.includes('\n')) reject(new Error(`isolated server exited ${code}: ${stderr}`));
    });
    setTimeout(() => {
      if (!child.killed && !stdout.includes('\n')) {
        child.kill('SIGTERM');
        reject(new Error(`isolated server did not start: ${stderr}`));
      }
    }, 15000).unref();
  });
}

fs.mkdirSync(captureDir, { recursive: true });
const { child, fixture } = await startServer();
const base = `http://127.0.0.1:${fixture.port}`;
const browser = await chromium.launch({ headless: true });
const errors = [];

async function login(page) {
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  await page.locator('[name=login]').fill('admin');
  await page.locator('[name=password]').fill(password);
  await page.locator('button[type=submit]').click();
  await page.locator('#main-view:not([hidden])').waitFor();
}

async function settle(page) {
  await page.locator('#request-feedback').waitFor({ state: 'hidden' }).catch(() => {});
  await page.waitForFunction(() => {
    const screen = document.querySelector('#screen');
    return !screen || (!screen.classList.contains('route-content-enter')
      && screen.getAnimations().every(animation => animation.playState === 'finished' || animation.playState === 'idle'));
  });
}

try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 980 }, locale: 'vi-VN' });
  page.setDefaultTimeout(10000);
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await login(page);
  await page.evaluate(target => navigate(target), route);
  await page.getByRole('heading', { name: 'Báo cáo bảo lưu' }).waitFor();
  await page.getByText('QA Student Reserve', { exact: false }).first().waitFor();
  const headers = (await page.locator('#screen [data-report-table] thead th').allTextContents()).map(value => value.trim());
  assert.equal(headers.length, 11);
  assert.ok(headers.includes('Ngày bảo lưu'));
  assert.ok(headers.includes('Số tiền/Số buổi bảo lưu'));

  const filterResponse = page.waitForResponse(response => {
    const url = new URL(response.url());
    return url.pathname === '/api/reports/run'
      && url.searchParams.get('tim_trong_bang') === 'QA Student Reserve'
      && url.searchParams.get('from_date') === '30/11/2026'
      && url.searchParams.get('to_date') === '30/11/2026';
  });
  await page.evaluate(({ center }) => {
    const screen = document.querySelector('#screen');
    screen.querySelector('[name=filter_1]').value = center;
    screen.querySelector('[name=tim_trong_bang]').value = 'QA Student Reserve';
    screen.querySelector('[name=from_date]').value = '30/11/2026';
    screen.querySelector('[name=to_date]').value = '30/11/2026';
    screen.querySelector('[name=to_date]').dispatchEvent(new Event('change', { bubbles: true }));
  }, { center });
  assert.equal((await filterResponse).status(), 200);
  await settle(page);
  assert.equal(await page.locator('#screen [data-report-table] tbody tr').count(), 1);
  const row = await page.locator('#screen [data-report-table] tbody tr').innerText();
  assert.match(row, /QA Student Reserve/);
  assert.match(row, /30\/11\/2026/);
  assert.match(row, /12/);
  assert.doesNotMatch(row, /QA chi nhánh khác/);

  const csv = await page.evaluate(async ({ route, center }) => {
    const params = new URLSearchParams({ route, filter_1: center, tim_trong_bang: 'QA Student Reserve', from_date: '30/11/2026', to_date: '30/11/2026' });
    const response = await fetch(`/api/reports/export?${params}`);
    return { status: response.status, body: await response.text() };
  }, { route, center });
  assert.equal(csv.status, 200);
  assert.match(csv.body, /QA Student Reserve/);
  assert.match(csv.body, /2026-11-30/);
  assert.doesNotMatch(csv.body, /BL-QA-RSV-OLD|BL-QA-RSV-NEXT|BL-QA-RSV-OTHER/);

  await page.screenshot({ path: path.join(captureDir, 'finance-reserve-report-filtered-desktop.png'), fullPage: true });

  const statusResponse = page.waitForResponse(response => {
    const url = new URL(response.url());
    return url.pathname === '/api/reports/run' && url.searchParams.get('filter_2') === 'Hết hạn';
  });
  await page.locator('#screen [name=filter_2]').selectOption({ label: 'Hết hạn' });
  const statusResult = await statusResponse;
  assert.equal(statusResult.status(), 200);
  const statusPayload = await statusResult.json();
  assert.equal(statusPayload.data.rows.length, 0, 'unsupported local reserve categories fail closed at the report API');
  await settle(page);
  await page.locator('#screen').getByText('QA Student Reserve', { exact: true }).waitFor({ state: 'detached' });
  assert.doesNotMatch(await page.locator('#screen [data-report-table] tbody').innerText(), /QA Student Reserve/);

  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, locale: 'vi-VN' });
  mobile.setDefaultTimeout(10000);
  mobile.on('pageerror', error => errors.push(error.message));
  await login(mobile);
  await mobile.evaluate(target => navigate(target), route);
  await mobile.getByRole('heading', { name: 'Báo cáo bảo lưu' }).waitFor();
  await settle(mobile);
  const scrollHint = mobile.locator('#screen [data-report-scroll-hint]');
  await scrollHint.waitFor({ state: 'visible' });
  assert.match(await scrollHint.innerText(), /Cuộn ngang/);
  const overflow = await mobile.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert.equal(overflow, 0, 'reserve report must not create page-level mobile overflow');
  await mobile.screenshot({ path: path.join(captureDir, 'finance-reserve-report-mobile-390.png'), fullPage: true });
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({
    result: 'PASS', route, filteredRows: 1, centerFilter: center,
    dateRange: '30/11/2026 through 30/11/2026',
    excel: 'HTTP 200; only the matching reserve row exported',
    unsupportedDemoStatus: 'returns zero rows rather than leaking unfiltered data',
    mobileOverflow: overflow, screenshots: captureDir, pageErrors: errors,
  }, null, 2));
} finally {
  await browser.close();
  child.kill('SIGTERM');
  fs.rmSync(temporary, { recursive: true, force: true });
}
