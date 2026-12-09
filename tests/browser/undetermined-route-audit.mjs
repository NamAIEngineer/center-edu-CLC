import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.CENTER_EDU_TEST_BROWSER_MODULE || '/Users/nam/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const base = process.env.CENTER_EDU_TEST_BASE;
const password = process.env.CENTER_EDU_TEST_PASSWORD;
if (!base || !password || !['localhost', '127.0.0.1'].includes(new URL(base).hostname)) {
  throw new Error('Set CENTER_EDU_TEST_BASE and CENTER_EDU_TEST_PASSWORD for a disposable local server');
}

const routes = [
  '/training/attendance', '/training/daily-evaluation-v2', '/training/test',
  '/training/homework', '/training/elearn/topic', '/training/elearn/exam_first_test',
  '/crm/event2/index', '/finance/transfer/index',
  '/report/training/daily_evaluation/index', '/report/training/student_training_v2',
  '/report/training/top_notebook', '/survey/create_survey', '/callcenter/staff',
  '/callcenter/get-statistic', '/callcenter/history', '/center/manager/index',
  '/center/tool/center/index', '/center/document-permission', '/setup/daily-evaluation',
  '/dashboard/crm', '/dashboard/sale', '/dashboard/finance',
  // Two routes were added after the 134-route CSV. The later release note
  // reports one additional UNDETERMINED route but does not name it.
  '/report/finance/contract_bill_deleted/index',
  '/report/finance/export_item_deleted/index',
];
const selected = process.env.CENTER_EDU_AUDIT_ROUTES
  ? routes.filter(route => process.env.CENTER_EDU_AUDIT_ROUTES.split(',').includes(route)) : routes;
const browser = await chromium.launch({ headless: true });
const results = [];
const captureDir = process.env.CENTER_EDU_VISUAL_CAPTURE_DIR;
const screenshot = async (page, route, width, suffix) => {
  if (!captureDir) return;
  fs.mkdirSync(captureDir, { recursive: true });
  const slug = route.replace(/^\//, '').replaceAll('/', '__') || 'home';
  await page.screenshot({ path: path.join(captureDir, `${slug}-${width}-${suffix}.png`), fullPage: true });
};

try {
  for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    const page = await browser.newPage({ viewport });
    await page.goto(base, { waitUntil: 'domcontentloaded' });
    await page.locator('[name=login]').fill('admin');
    await page.locator('[name=password]').fill(password);
    await page.locator('button[type=submit]').click();
    await page.locator('#main-view:not([hidden])').waitFor();
    for (const route of selected) {
      const errors = [];
      const onPageError = error => errors.push(`page: ${error.message}`);
      const onConsole = message => { if (message.type() === 'error') errors.push(`console: ${message.text()}`); };
      const onResponse = response => { if (response.status() >= 400 && response.url().startsWith(base)) errors.push(`http ${response.status()}: ${new URL(response.url()).pathname}`); };
      page.on('pageerror', onPageError);
      page.on('console', onConsole);
      page.on('response', onResponse);
      let status = null;
      try {
        status = (await page.goto(new URL(route, base).href, { waitUntil: 'domcontentloaded', timeout: 15000 }))?.status() ?? null;
        await page.waitForLoadState('networkidle', { timeout: 4000 }).catch(() => {});
      } catch (error) { errors.push(`navigation: ${error.message}`); }
      const visible = await page.evaluate(() => {
        const root = document.querySelector('#screen') || document.body;
        const isVisible = node => !!(node.offsetWidth || node.offsetHeight || node.getClientRects().length);
        const controlText = node => (node.innerText || node.getAttribute('aria-label') || node.getAttribute('title') || '').trim().replace(/\s+/g, ' ');
        return {
          title: root.querySelector('h1,h2,h3')?.innerText?.trim() || '',
          text: root.innerText.slice(0, 500).replace(/\s+/g, ' '),
          buttons: [...root.querySelectorAll('button,[role=button]')].filter(isVisible).map(controlText).filter(Boolean).slice(0, 35),
          inputs: [...root.querySelectorAll('input,select,textarea')].filter(isVisible).map(node => node.getAttribute('placeholder') || node.getAttribute('aria-label') || node.name || node.type).slice(0, 35),
          datePickerCount: [...root.querySelectorAll('input')].filter(isVisible).filter(node => [node.getAttribute('aria-label'), node.getAttribute('placeholder')].includes('Chọn ngày')).length,
          financeLegend: (() => {
            const legend = root.querySelector('.finance-dashboard-legend');
            if (!legend) return null;
            const style = getComputedStyle(legend);
            return { display: style.display, columnGap: style.columnGap, count: [...legend.querySelectorAll('span')].filter(isVisible).length };
          })(),
          financeDashboard: (() => {
            if (!root.querySelector('.finance-dashboard-screen')) return null;
            const svg = root.querySelector('.finance-dashboard-chart svg');
            const svgRect = svg?.getBoundingClientRect();
            const chartLabelOverflow = svg && svgRect
              ? [...svg.querySelectorAll('text')].some(node => {
                  const rect = node.getBoundingClientRect();
                  return rect.left < svgRect.left - 1 || rect.right > svgRect.right + 1;
                })
              : false;
            return {
              charts: [...root.querySelectorAll('.finance-dashboard-chart')].filter(isVisible).length,
              seriesControls: [...root.querySelectorAll('.finance-dashboard-legend [data-series]')].filter(isVisible).length,
              activePromotionSummaries: [...root.querySelectorAll('.finance-dashboard-promo-summary')].filter(isVisible).length,
              chartLabelOverflow,
            };
          })(),
          tabs: [...root.querySelectorAll('[role=tab],.nav-link,.tab-link')].filter(isVisible).map(controlText).filter(Boolean).slice(0, 20),
          overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        };
      });
      if (route === '/dashboard/sale' && visible.datePickerCount !== 1) {
        errors.push(`Sale dashboard must have one date picker, found ${visible.datePickerCount}`);
      }
      if (route === '/dashboard/finance' && (visible.financeLegend?.display !== 'flex' || visible.financeLegend.count !== 4 || Number.parseFloat(visible.financeLegend.columnGap) < 8)) {
        errors.push(`Finance dashboard legend must show four spaced entries, found ${JSON.stringify(visible.financeLegend)}`);
      }
      if (['/dashboard/finance', '/dashboard/crm'].includes(route)) {
        if (visible.financeDashboard?.charts !== 1 || visible.financeDashboard?.seriesControls !== 4 || visible.financeDashboard?.activePromotionSummaries !== 1 || visible.financeDashboard?.chartLabelOverflow) {
          errors.push(`Finance and CRM dashboards must share the three-month chart and live promotion summary: ${JSON.stringify(visible.financeDashboard)}`);
        }
      }
      let chartToggle = null;
      if (['/dashboard/finance', '/dashboard/crm'].includes(route)) {
        const debt = page.locator('.finance-dashboard-legend [data-series="debt_vnd"]');
        await debt.click();
        chartToggle = await debt.getAttribute('aria-pressed');
        if (chartToggle !== 'false') errors.push(`Chart series control did not toggle off on ${route}`);
        await debt.click();
      }
      await screenshot(page, route, viewport.width, 'screen');
      const addButton = page.locator('#screen button:visible').filter({ hasText: /^(Thêm|Tạo|Thêm mới|Tạo mới|Đăng ký)/i }).first();
      let addAction = null;
      if (await addButton.count()) {
        try {
          const label = (await addButton.innerText()).trim();
          await addButton.click({ timeout: 2500 });
          await page.waitForTimeout(150);
          addAction = await page.evaluate(label => {
            const dialogs = [...document.querySelectorAll('[role=dialog],.modal')].filter(node => node.offsetWidth || node.offsetHeight);
            const root = dialogs.at(-1) || document.querySelector('#screen');
            return { label, dialog: dialogs.length > 0, text: root?.innerText?.slice(0, 300).replace(/\s+/g, ' ') || '', inputs: [...(root?.querySelectorAll('input,select,textarea') || [])].filter(node => node.offsetWidth || node.offsetHeight).length };
          }, label);
          if (addAction?.dialog) await screenshot(page, route, viewport.width, 'first-action');
        } catch (error) { errors.push(`add-click: ${error.message}`); }
      }
      results.push({ route, viewport: viewport.width, status, ...visible, chartToggle, addAction, errors });
      page.off('pageerror', onPageError);
      page.off('console', onConsole);
      page.off('response', onResponse);
    }
    await page.close();
  }
} finally { await browser.close(); }

const output = process.env.CENTER_EDU_AUDIT_OUTPUT || '/tmp/center-edu-undetermined-route-audit.json';
fs.writeFileSync(output, JSON.stringify(results, null, 2) + '\n');
console.log(JSON.stringify({ output, routes: selected.length, viewports: 2, errors: results.filter(row => row.status !== 200 || row.errors.length || row.overflow > 1).map(row => ({ route: row.route, viewport: row.viewport, status: row.status, overflow: row.overflow, errors: row.errors })) }, null, 2));
if (results.some(row => row.route === '/dashboard/sale' && row.datePickerCount !== 1)
  || results.some(row => row.route === '/dashboard/finance' && (row.financeLegend?.display !== 'flex' || row.financeLegend.count !== 4 || Number.parseFloat(row.financeLegend.columnGap) < 8))
  || results.some(row => ['/dashboard/finance', '/dashboard/crm'].includes(row.route) && (row.financeDashboard?.charts !== 1 || row.financeDashboard?.seriesControls !== 4 || row.financeDashboard?.activePromotionSummaries !== 1 || row.financeDashboard?.chartLabelOverflow || row.chartToggle !== 'false'))) process.exitCode = 1;
