import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.CENTER_EDU_TEST_BROWSER_MODULE || '/Users/nam/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const captureDir = path.resolve(process.env.CENTER_EDU_VISUAL_CAPTURE_DIR || path.join(os.tmpdir(), 'easyup-report-item-export'));
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'center-edu-report-item-'));
const database = path.join(temporary, 'isolated.sqlite3');
const testPassword = 'QA-Only-Item-Report-20270102';
const branch = 'Trung tâm CenterOnline - Demo';
const reportRoute = '/report/finance/revenue_item/export';
const serverScript = [
  'import json, sys, threading',
  'from pathlib import Path',
  'from app import create_server',
  "server = create_server(Path(sys.argv[1]), '127.0.0.1', 0)",
  'threading.Thread(target=server.serve_forever, daemon=True).start()',
  "print(json.dumps({'port': server.server_port}), flush=True)",
  'threading.Event().wait()',
].join('\n');

function startServer() {
  return new Promise((resolve, reject) => {
    const child = spawn('python3', ['-u', '-c', serverScript, database], {
      cwd: process.cwd(),
      env: { ...process.env, CENTER_EDU_DEMO_PASSWORD: testPassword },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let buffer = '';
    let stderr = '';
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', chunk => { stderr += chunk; });
    child.once('error', reject);
    child.stdout.on('data', chunk => {
      buffer += chunk;
      const newline = buffer.indexOf('\n');
      if (newline < 0) return;
      try { resolve({ child, fixture: JSON.parse(buffer.slice(0, newline)), stderr: () => stderr }); }
      catch (error) { child.kill('SIGTERM'); reject(new Error(`${stderr}\n${error.message}`)); }
    });
    setTimeout(() => {
      if (!child.killed && !buffer.includes('\n')) {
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
  await page.locator('[name=password]').fill(testPassword);
  await page.locator('button[type=submit]').click();
  await page.locator('#main-view:not([hidden])').waitFor();
}

async function applyObservedDateFilters(page, suffix) {
  const filteredResponse = page.waitForResponse(response => {
    const url = new URL(response.url());
    return url.pathname === '/api/reports/run'
      && url.searchParams.get('from_date') === '30/11/2026'
      && url.searchParams.get('to_date') === '30/11/2026';
  });
  await page.evaluate(() => {
    const screen = document.querySelector('#screen');
    screen.querySelector('[name=from_date]').value = '30/11/2026';
    screen.querySelector('[name=to_date]').value = '30/11/2026';
    screen.querySelector('[name=to_date]').dispatchEvent(new Event('change', { bubbles: true }));
  });
  assert.equal((await filteredResponse).status(), 200);
  await page.getByText(`QA đầu ngày ${suffix}`).waitFor();
  await page.getByText(`QA cuối ngày ${suffix}`).waitFor();
  await page.getByText(`QA chi nhánh khác ${suffix}`).waitFor({ state: 'detached' });
  await page.locator('.request-feedback').waitFor({ state: 'hidden', timeout: 5000 }).catch(() => {});
  await page.waitForFunction(() => !document.querySelector('#screen.route-content-enter'));
}

try {
  const suffix = Date.now().toString(36).toUpperCase();
  const page = await browser.newPage({ viewport: { width: 1440, height: 980 }, locale: 'vi-VN' });
  page.setDefaultTimeout(10000);
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await login(page);
  const records = await page.evaluate(async ({ suffix, branch }) => {
    const item = await window.CenterEdu.api('/api/finance/items', {
      method: 'POST', body: { code: `QA-ITEM-${suffix}`, fullname: 'Vật phẩm báo cáo QA', quantity: 8, sale_price: 25000 },
    });
    const itemId = item?.data?.id;
    if (!itemId) throw new Error('QA inventory item did not save');
    const specs = [
      ['2026-11-30T09:00:00', branch, `QA đầu ngày ${suffix}`],
      ['2026-11-30T23:30:00', branch, `QA cuối ngày ${suffix}`],
      ['2026-11-30T23:30:00', 'QA center other', `QA chi nhánh khác ${suffix}`],
    ];
    const exports = [];
    for (const [export_date, rowBranch, customer_name] of specs) {
      const result = await window.CenterEdu.api('/api/finance/item-exports', {
        method: 'POST',
        body: { export_date, branch: rowBranch, customer_name, reason: 'QA report only', item_id: itemId, quantity: 1, unit_price: 25000 },
      });
      if (!result?.data?.id) throw new Error('QA item export did not save');
      exports.push(result.data);
    }
    return { item: item.data, exports };
  }, { suffix, branch });
  assert.equal(records.exports.length, 3);

  await page.evaluate(route => navigate(route), reportRoute);
  await page.getByRole('heading', { name: 'Báo cáo doanh thu theo vật phẩm' }).waitFor();
  await page.getByText(`QA đầu ngày ${suffix}`).waitFor();
  await page.getByText(`QA cuối ngày ${suffix}`).waitFor();
  const filterStrip = page.locator('#screen .filter-strip');
  const fromDate = filterStrip.locator('[name=from_date]');
  const toDate = filterStrip.locator('[name=to_date]');
  assert.equal(await fromDate.count(), 1);
  assert.equal(await toDate.count(), 1);
  await applyObservedDateFilters(page, suffix);
  const desktopScreenshot = path.join(captureDir, 'report-item-export-filtered-desktop.png');
  await page.screenshot({ path: desktopScreenshot, fullPage: true });

  const csv = await page.evaluate(async ({ route, branch }) => {
    const params = new URLSearchParams({ route, filter_1: branch, from_date: '30/11/2026', to_date: '30/11/2026' });
    const response = await fetch(`/api/reports/export?${params}`);
    return { status: response.status, text: await response.text() };
  }, { route: reportRoute, branch });
  assert.equal(csv.status, 200);
  assert.match(csv.text, new RegExp(`QA đầu ngày ${suffix}`));
  assert.match(csv.text, new RegExp(`QA cuối ngày ${suffix}`));
  assert.doesNotMatch(csv.text, new RegExp(`QA chi nhánh khác ${suffix}`));

  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, locale: 'vi-VN' });
  mobile.setDefaultTimeout(10000);
  mobile.on('pageerror', error => errors.push(error.message));
  await login(mobile);
  await mobile.evaluate(route => navigate(route), reportRoute);
  await mobile.getByRole('heading', { name: 'Báo cáo doanh thu theo vật phẩm' }).waitFor();
  await mobile.getByText(`QA đầu ngày ${suffix}`).waitFor();
  await applyObservedDateFilters(mobile, suffix);
  const mobileLayout = await mobile.evaluate(() => ({
    viewport: window.innerWidth,
    document: document.documentElement.scrollWidth,
    reportTable: document.querySelector('#screen [data-report-table]')?.scrollWidth || null,
  }));
  assert.equal(mobileLayout.document, 390, 'report layout should not overflow the 390px viewport');
  assert.equal(await mobile.locator('#screen [data-report-table] tbody tr').count(), 2, 'mobile filters should keep only same-center, same-day exports');
  const mobileScreenshot = path.join(captureDir, 'report-item-export-mobile-390.png');
  await mobile.screenshot({ path: mobileScreenshot, fullPage: true });
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({
    result: 'PASS', route: reportRoute, exportsCreated: records.exports.length, filteredRows: 2,
    centerFilter: branch, dateRange: '30/11/2026 through 30/11/2026',
    excel: 'HTTP 200; matching rows present; other-center row absent', mobileLayout,
    screenshots: [desktopScreenshot, mobileScreenshot], pageErrors: errors,
  }, null, 2));
} finally {
  await browser.close();
  child.kill('SIGTERM');
  fs.rmSync(temporary, { recursive: true, force: true });
}
