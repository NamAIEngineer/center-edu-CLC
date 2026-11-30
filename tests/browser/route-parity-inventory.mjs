import fs from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.CENTER_EDU_TEST_BROWSER_MODULE || '/Users/nam/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const base = process.env.CENTER_EDU_TEST_BASE;
const localPassword = process.env.CENTER_EDU_TEST_PASSWORD;
const demoLogin = process.env.CENTER_EDU_DEMO_LOGIN;
const demoPassword = process.env.CENTER_EDU_DEMO_PASSWORD;
if (!base || !localPassword || !demoLogin || !demoPassword) throw new Error('Set local and demo login environment variables');
if (!['127.0.0.1', 'localhost'].includes(new URL(base).hostname)) throw new Error('Use a disposable local database');

const browser = await chromium.launch({ headless: true });
const local = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const demo = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const csvCell = value => `"${String(value ?? '').replaceAll('"', '""')}"`;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function capture(page, url, isDemo) {
  let status = null;
  try {
    const response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 20000 });
    status = response?.status() ?? null;
    // Several reference reports replace the server-rendered table after an
    // async request. Capture the settled table, not its short-lived header.
    if (isDemo) await sleep(2200);
    else await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => sleep(1000));
  } catch (_error) { /* Record an unresolved route rather than retrying it. */ }
  const headers = await page.evaluate(isDemo => {
    const root = isDemo
      ? (document.querySelector('.m-content') || document.querySelector('.m-body') || document.body)
      : (document.querySelector('#screen') || document.body);
    const tables = [...root.querySelectorAll('table')].filter(node => node.offsetWidth || node.offsetHeight);
    const headers = tables.map(table => [...table.querySelectorAll('thead th')]
      .filter(node => node.offsetWidth || node.offsetHeight)
      .map(node => node.innerText.trim().replace(/\s+/g, ' ').normalize('NFC'))
      .filter(Boolean));
    headers.sort((left, right) => right.length - left.length);
    return headers[0] || [];
  }, isDemo).catch(() => []);
  return { status, headers, redirectedToLogin: page.url().includes('/login') };
}

try {
  await local.goto(base);
  await local.locator('[name=login]').fill('admin');
  await local.locator('[name=password]').fill(localPassword);
  await local.locator('button[type=submit]').click();
  await local.locator('#main-view:not([hidden])').waitFor();
  let routes = await local.evaluate(() => [...new Set(Object.values(window.CENTER_EDU_REFERENCE_NAV).flat().map(item => item.route))]);
  if (process.env.CENTER_EDU_PARITY_ROUTES) {
    const selected = new Set(process.env.CENTER_EDU_PARITY_ROUTES.split(',').map(route => route.trim()).filter(Boolean));
    routes = routes.filter(route => selected.has(route));
  }
  await demo.goto('https://demo.center.edu.vn/login');
  await demo.locator('input[name=username]').fill(demoLogin);
  await demo.locator('input[name=password]').fill(demoPassword);
  await demo.getByRole('button', { name: 'Đăng nhập' }).click();
  await demo.waitForURL(url => !url.pathname.includes('/login'));
  const records = [];
  for (const route of routes) {
    const [reference, candidate] = await Promise.all([
      capture(demo, `https://demo.center.edu.vn${route}`, true),
      capture(local, new URL(route, base).href, false),
    ]);
    const result = reference.status !== 200 || reference.redirectedToLogin ? 'REFERENCE_ERROR'
      : candidate.status !== 200 || candidate.redirectedToLogin ? 'LOCAL_ERROR'
        : !reference.headers.length ? 'UNDETERMINED'
          : JSON.stringify(reference.headers) === JSON.stringify(candidate.headers) ? 'MATCH' : 'MISMATCH';
    if (result === 'MISMATCH' && process.env.CENTER_EDU_PARITY_VERBOSE === '1') {
      const differences = Array.from({ length: Math.max(reference.headers.length, candidate.headers.length) }, (_, index) => ({
        index, demo: reference.headers[index] || '', local: candidate.headers[index] || '',
      })).filter(item => item.demo !== item.local);
      console.log(JSON.stringify({ route, differences }));
    }
    records.push([route, reference.status, candidate.status, reference.headers.length, candidate.headers.length, result]);
    if (records.length % 10 === 0) console.log(`audited ${records.length}/${routes.length}`);
  }
  const output = process.env.CENTER_EDU_PARITY_OUTPUT || '/tmp/center-edu-route-parity.csv';
  fs.writeFileSync(output, [['route', 'demo_http', 'local_http', 'demo_column_count', 'local_column_count', 'column_result'], ...records]
    .map(row => row.map(csvCell).join(',')).join('\n') + '\n');
  console.log(`wrote ${records.length} routes to ${output}`);
} finally {
  await browser.close();
}
