import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.CENTER_EDU_TEST_BROWSER_MODULE || '/Users/nam/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const evidence = path.resolve(process.env.CENTER_EDU_EVIDENCE_DIR || 'docs/qa/customer-meeting-audit-20261207/finance-contract-course-catalog');
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'center-edu-contract-course-'));
const database = path.join(temporary, 'isolated.sqlite3');
const testPassword = 'QA-Only-Contract-Course-20261207';
const suffix = Date.now().toString(36).toUpperCase();
const studentCode = `QA-COURSE-${suffix}`;
const courseCode = `QA-LINKED-${suffix}`;
const contractCode = `QA-HD-COURSE-${suffix}`;
const runId = new Date().toISOString().replace(/[:.]/g, '-');
const screenshots = [];

const serverScript = [
  'import json, sys, threading',
  'from pathlib import Path',
  'from app import create_server',
  "server = create_server(Path(sys.argv[1]), '127.0.0.1', 0)",
  'service = server.service',
  "service.db.execute('INSERT INTO students(student_code,full_name,email) VALUES(?,?,?)', (sys.argv[2],'Synthetic Course QA Student','course-student@example.test'))",
  "course = service.db.execute('INSERT INTO courses(code,name,level,sessions_count,fee_method,fee,unit) VALUES(?,?,?,?,?,?,?)', (sys.argv[3],'Synthetic Linked Course QA','KIDS',24,'COURSE',8400000,'Khóa'))",
  'service.db.commit()',
  'threading.Thread(target=server.serve_forever, daemon=True).start()',
  "print(json.dumps({'ready': True, 'port': server.server_port, 'course_id': course.lastrowid}), flush=True)",
  'threading.Event().wait()',
].join('\n');

function startServer() {
  return new Promise((resolve, reject) => {
    const child = spawn('python3', ['-u', '-c', serverScript, database, studentCode, courseCode], {
      cwd: process.cwd(),
      env: { ...process.env, CENTER_EDU_DEMO_PASSWORD: testPassword },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stderr = '';
    let buffer = '';
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', chunk => { stderr += chunk; });
    child.once('error', reject);
    const timeout = setTimeout(() => {
      child.kill('SIGTERM');
      reject(new Error('isolated server did not start: ' + stderr));
    }, 15000);
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', chunk => {
      buffer += chunk;
      const newline = buffer.indexOf('\n');
      if (newline < 0) return;
      clearTimeout(timeout);
      try { resolve({ child, fixture: JSON.parse(buffer.slice(0, newline)) }); }
      catch (error) {
        child.kill('SIGTERM');
        reject(new Error('isolated server setup failed: ' + stderr + '\n' + error.message));
      }
    });
  });
}

async function login(page, base) {
  await page.goto(`${base}/finance/contract`, { waitUntil: 'networkidle' });
  if (await page.locator('#login-form').count()) {
    await page.locator('#login-form [name="login"]').fill('admin');
    await page.locator('#login-form [name="password"]').fill(testPassword);
    await page.locator('#login-form button[type="submit"]').click();
  }
  await page.waitForURL('**/finance/contract');
  await page.locator('#screen').waitFor();
}

async function capture(page, name) {
  const filename = `${runId}-${name}.png`;
  await page.screenshot({ path: path.join(evidence, filename), fullPage: true });
  screenshots.push(filename);
}

async function api(page, pathname, method = 'GET', payload) {
  const csrf = await page.evaluate(async () => (await (await fetch('/api/auth/me')).json()).csrf_token);
  return page.evaluate(async ({ pathname, method, payload, csrf }) => {
    const response = await fetch(pathname, {
      method,
      headers: { 'Content-Type': 'application/json', ...(method === 'GET' ? {} : { 'X-CSRF-Token': csrf }) },
      ...(method === 'GET' ? {} : { body: JSON.stringify(payload || {}) }),
    });
    return { status: response.status, body: await response.json() };
  }, { pathname, method, payload, csrf });
}

fs.mkdirSync(evidence, { recursive: true });
const { child, fixture } = await startServer();
let browser;
const pageErrors = [];

try {
  const base = `http://127.0.0.1:${fixture.port}`;
  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 980 }, locale: 'vi-VN' });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  page.on('pageerror', error => pageErrors.push(error.message));
  await login(page, base);
  await page.locator('#add-finance-contract').waitFor();
  const catalog = await api(page, '/api/finance/contract-catalog');
  assert.equal(catalog.status, 200);
  const courseEntries = catalog.body.data.filter(item => item.course_id === fixture.course_id);
  assert.equal(courseEntries.length, 1, 'one active unmapped training course must appear once in the contract catalogue');
  assert.equal(courseEntries[0].catalog_source, 'COURSE');
  assert.equal(Number(courseEntries[0].unit_price), 8400000);
  await capture(page, '01-contract-list');

  await page.locator('#add-finance-contract').click();
  const form = page.locator('.modal-backdrop').last();
  await form.getByRole('heading', { name: 'Tạo hợp đồng' }).waitFor();
  assert.equal(await form.locator('[name="note"]').inputValue(), '', 'opening a blank contract form must not treat the click event as a lead');
  await form.locator('[name="contract_code"]').fill(contractCode);
  await form.locator('[name="created_date"]').fill('07/12/2026');
  await form.locator('[name="customer_type"]').selectOption('STUDENT');
  const student = form.locator('[name="account_id"] option').filter({ hasText: 'Synthetic Course QA Student' });
  await student.waitFor({ state: 'attached' });
  await form.locator('[name="account_id"]').selectOption(await student.getAttribute('value'));
  await form.locator('[name="item_id"]').selectOption(`COURSE:${fixture.course_id}`);
  await form.locator('[name="total_amount"]').fill('8400000');
  await form.locator('[name="paid_amount"]').fill('1000000');
  await capture(page, '02-course-selected-contract-form');
  await form.locator('form .form-actions .primary').click();
  await form.waitFor({ state: 'detached' });

  const result = await api(page, `/api/finance/contracts?q=${encodeURIComponent(contractCode)}`);
  assert.equal(result.status, 200);
  assert.equal(result.body.data.length, 1);
  const contract = result.body.data[0];
  assert.equal(contract.course_id, fixture.course_id);
  assert.equal(contract.course_name, 'Synthetic Linked Course QA');
  assert.equal(contract.item_id, null, 'virtual course relation must not be coerced into a finance item id');
  assert.equal(contract.package_name, 'Synthetic Linked Course QA');
  assert.equal(contract.paid_amount, 1000000);
  assert.equal(contract.debt_amount, 7400000);
  await page.locator('#screen tbody tr').filter({ hasText: contractCode }).waitFor();
  assert.match(await page.locator('#screen tbody tr').filter({ hasText: contractCode }).innerText(), /Synthetic Linked Course QA/);
  await page.locator('#request-feedback').waitFor({ state: 'hidden' });
  await capture(page, '03-contract-saved');

  await page.reload({ waitUntil: 'networkidle' });
  await page.locator('#screen tbody tr').filter({ hasText: contractCode }).waitFor();
  const reloaded = await api(page, `/api/finance/contracts?q=${encodeURIComponent(contractCode)}`);
  assert.equal(reloaded.body.data[0].course_id, fixture.course_id);
  assert.equal(reloaded.body.data[0].student_id, contract.student_id);
  await page.locator('#request-feedback').waitFor({ state: 'hidden' });
  await capture(page, '04-contract-reload-persistence');
  assert.deepEqual(pageErrors, []);

  console.log(JSON.stringify({
    result: 'PASS',
    isolatedDatabase: true,
    contractCode,
    courseCode,
    courseId: fixture.course_id,
    checks: ['active course appears once in contract catalogue', 'UI selection saves course relation', 'contract amount and debt persist', 'reload keeps course and contract identity'],
    screenshots,
    pageErrors,
  }, null, 2));
} finally {
  await browser?.close();
  child.kill('SIGTERM');
  fs.rmSync(temporary, { recursive: true, force: true });
}
