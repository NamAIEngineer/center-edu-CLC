import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.CENTER_EDU_TEST_BROWSER_MODULE || '/Users/nam/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const base = process.env.CENTER_EDU_TEST_BASE;
const password = process.env.CENTER_EDU_TEST_PASSWORD;
if (!base || !password) throw new Error('CENTER_EDU_TEST_BASE and CENTER_EDU_TEST_PASSWORD are required');
if (!['127.0.0.1', 'localhost'].includes(new URL(base).hostname)) throw new Error('Use a disposable local production database');

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.setDefaultTimeout(12000);
const pageErrors = [];
page.on('pageerror', error => pageErrors.push({ route: page.url(), error: error.message }));
try {
  await page.goto(base);
  await page.locator('[name=login]').fill('admin');
  await page.locator('[name=password]').fill(password);
  await page.locator('button[type=submit]').click();
  await page.locator('#main-view:not([hidden])').waitFor();
  const routes = await page.evaluate(() => Object.values(window.CENTER_EDU_REFERENCE_NAV).flat().map(item => item.route));
  assert.equal(new Set(routes).size, 134, 'reference navigation route count');
  const missing = [], dead = [];
  let empty = 0;
  for (const route of routes) {
    await page.evaluate(target => navigate(target), route);
    await page.waitForTimeout(35);
    const state = await page.evaluate(() => {
      const screen = document.querySelector('#screen');
      const markers = [...screen.querySelectorAll('td.empty,[data-report-table-body] .empty,div.empty,[role="status"]')]
        .filter(node => /^(chưa có dữ liệu|không có dữ liệu)/i.test(String(node.textContent || '').trim()));
      return { route: location.pathname, empty: markers.length, cta: screen.querySelectorAll('.empty-data-trigger').length };
    });
    assert.equal(state.route, route, 'navigation route');
    if (!state.empty) continue;
    empty++;
    if (!state.cta) { missing.push(route); continue; }
    try { await page.locator('#screen .empty-data-trigger').first().click(); }
    catch (error) { throw new Error(`Empty-state entry failed on ${route}: ${error.message}`, { cause: error }); }
    await page.waitForTimeout(70);
    const opened = await page.evaluate(before => ({
      dialog: !!document.querySelector('.modal-backdrop .modal,.modal-backdrop [role="dialog"],[role="dialog"]'),
      routeChanged: location.pathname !== before,
    }), route);
    if (!opened.dialog && !opened.routeChanged) dead.push(route);
    await page.keyboard.press('Escape');
  }
  assert.deepEqual(missing, [], 'empty screens without an input path');
  assert.deepEqual(dead, [], 'input buttons without a response');
  assert.deepEqual(pageErrors, [], 'browser JavaScript errors');
  console.log(`PASS ${routes.length} routes; ${empty} empty screens with working entry; 0 page errors`);
} finally {
  await browser.close();
}
