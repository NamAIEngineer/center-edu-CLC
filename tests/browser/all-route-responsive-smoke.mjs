import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require(
  process.env.CENTER_EDU_TEST_BROWSER_MODULE ||
    '/Users/nam/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright',
);
const base = process.env.CENTER_EDU_TEST_BASE;
const password = process.env.CENTER_EDU_TEST_PASSWORD;
const screenshotDirectory = process.env.CENTER_EDU_AUDIT_SCREENSHOT_DIR;
const screenshotRoutes = new Set([
  '/',
  '/center/staff',
  '/crm/potential/index',
  '/training/class',
  '/finance/bill/index',
  '/report/training/register_learning',
  '/setup/classroom',
]);
const expectedBreadcrumbs = new Map([
  ['/crm/potential/index', 'Trang chủ - Khách hàng tiềm năng'],
  ['/crm/customer/raw', 'Trang chủ - Khách hàng thô'],
  ['/crm/opportunity_history', 'Trang chủ - Lịch sử chăm sóc'],
]);
if (!base || !password || !['127.0.0.1', 'localhost'].includes(new URL(base).hostname)) {
  throw new Error('Set CENTER_EDU_TEST_BASE and CENTER_EDU_TEST_PASSWORD for a disposable local server');
}
if (screenshotDirectory) fs.mkdirSync(screenshotDirectory, { recursive: true });

const browser = await chromium.launch({ headless: true });
const results = [];
const viewports = [
  { width: 360, height: 844 },
  { width: 390, height: 667 },
  { width: 390, height: 844 },
  { width: 430, height: 844 },
  { width: 1280, height: 900 },
  { width: 1440, height: 900 },
  { width: 768, height: 900 },
];
let expectedRoutes = null;
try {
  for (const viewport of viewports) {
    const page = await browser.newPage({ viewport });
    page.setDefaultTimeout(10000);
    await page.goto(base, { waitUntil: 'domcontentloaded' });
    await page.locator('[name=login]').fill('admin');
    await page.locator('[name=password]').fill(password);
    await page.locator('button[type=submit]').click();
    await page.locator('#main-view:not([hidden])').waitFor();
    const routes = await page.evaluate(() =>
      Object.values(window.CENTER_EDU_REFERENCE_NAV).flat().map(item => item.route),
    );
    if (!routes.length || new Set(routes).size !== routes.length) {
      throw new Error('Reference navigation must contain unique routes');
    }
    if (expectedRoutes && JSON.stringify(routes) !== JSON.stringify(expectedRoutes)) {
      throw new Error('Navigation route list changed between viewports');
    }
    expectedRoutes = routes;

    for (const route of routes) {
      const errors = [];
      const onPageError = error => errors.push(`page: ${error.message}`);
      const onConsole = message => {
        if (message.type() === 'error') errors.push(`console: ${message.text()}`);
      };
      const onResponse = response => {
        if (response.status() >= 400 && response.url().startsWith(base)) {
          errors.push(`http ${response.status()}: ${new URL(response.url()).pathname}`);
        }
      };
      page.on('pageerror', onPageError);
      page.on('console', onConsole);
      page.on('response', onResponse);
      try {
        await page.evaluate(target => navigate(target), route);
        await page.waitForFunction(
          () => !/Đang tải dữ liệu…/.test(document.querySelector('#screen')?.innerText || ''),
          null,
          { timeout: 10000 },
        );
        const state = await page.evaluate(() => {
          const screen = document.querySelector('#screen');
          const visible = node => !!(node && (node.offsetWidth || node.offsetHeight || node.getClientRects().length));
          return {
            route: location.pathname,
            viewport: document.documentElement.clientWidth,
            documentWidth: document.documentElement.scrollWidth,
            bodyWidth: document.body.scrollWidth,
            breadcrumbText: (document.querySelector('#breadcrumb')?.innerText || '').replace(/\s+/g, ' ').trim(),
            heading: (screen?.querySelector('h1,h2,h3')?.innerText || '').trim(),
            screenVisible: visible(screen),
            visibleButtons: [...(screen?.querySelectorAll('button') || [])].filter(visible).length,
          };
        });
        if (screenshotDirectory && screenshotRoutes.has(route)) {
          await page.waitForFunction(
            () => !document.querySelector('#screen')?.classList.contains('route-content-enter'),
            null,
            { timeout: 2000 },
          );
          await page.locator('.request-feedback').waitFor({ state: 'hidden' });
          const routeName = route === '/' ? 'home' : route.replace(/^\/+/, '').replace(/[^a-z0-9_-]+/gi, '-');
          await page.screenshot({
            path: path.join(screenshotDirectory, `${viewport.width}x${viewport.height}--${routeName}.png`),
            fullPage: true,
          });
        }
        if (state.route !== route) errors.push(`route mismatch: ${state.route}`);
        const expectedBreadcrumb = expectedBreadcrumbs.get(route);
        if (expectedBreadcrumb && state.breadcrumbText !== expectedBreadcrumb) {
          errors.push(`CRM breadcrumb mismatch: ${state.breadcrumbText}`);
        }
        results.push({ ...state, routeLoaded: true, errors });
      } catch (error) {
        results.push({ route, viewport: viewport.width, routeLoaded: false, errors: [...errors, `navigation: ${error.message}`] });
      } finally {
        page.off('pageerror', onPageError);
        page.off('console', onConsole);
        page.off('response', onResponse);
      }
    }
    await page.close();
  }
} finally {
  await browser.close();
}

const output = process.env.CENTER_EDU_AUDIT_OUTPUT || '/tmp/center-edu-all-route-responsive.json';
fs.writeFileSync(output, JSON.stringify(results, null, 2) + '\n');
const overflows = results
  .map(result => ({ ...result, overflow: Math.max(result.documentWidth || 0, result.bodyWidth || 0) - (result.viewport || 0) }))
  .filter(result => result.overflow > 1)
  .map(({ route, viewport, overflow }) => ({ route, viewport, overflow }));
const errors = results
  .filter(result => result.errors.length)
  .map(({ route, viewport, errors: routeErrors }) => ({ route, viewport, errors: routeErrors }));
console.log(JSON.stringify({ output, routesPerViewport: expectedRoutes?.length || 0, observations: results.length, overflows, errors }, null, 2));
if (overflows.length || errors.length || results.length !== (expectedRoutes?.length || 0) * viewports.length) process.exitCode = 1;
