import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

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
  const allRoutes = await page.evaluate(() => Object.values(window.CENTER_EDU_REFERENCE_NAV).flat().map(item => item.route));
  assert.ok(allRoutes.length > 0, 'reference navigation should expose routes');
  assert.equal(new Set(allRoutes).size, allRoutes.length, 'reference navigation routes should be unique');
  await page.evaluate(target => navigate(target), '/crm/discount');
  await page.waitForTimeout(250);
  await page.evaluate(() => {
    const table = document.querySelector('#screen .table-wrap');
    const legacyPrompt = document.createElement('div');
    legacyPrompt.className = 'empty-data-prompt';
    legacyPrompt.setAttribute('role', 'status');
    legacyPrompt.innerHTML = 'Chưa có dữ liệu để hiển thị. <button type="button" class="empty-data-trigger">Nhập dữ liệu để thử</button>';
    table?.before(legacyPrompt);
  });
  await page.waitForFunction(() => !/nhập dữ liệu để thử/i.test(document.querySelector('#screen')?.innerText || ''));
  assert.equal(await page.locator('#screen .empty-data-trigger').count(), 0, 'legacy test-data prompts are removed when real create actions already exist');
  const requestedRoutes = (process.env.CENTER_EDU_TEST_ROUTES || '').split(',').map(value => value.trim()).filter(Boolean);
  const routes = requestedRoutes.length ? allRoutes.filter(route => requestedRoutes.includes(route)) : allRoutes;
  if (requestedRoutes.length) assert.equal(routes.length, requestedRoutes.length, 'all requested routes must exist in the navigation');
  const missing = [], dead = [];
  let empty = 0;
  let emptyGuideScreenshotRoute = null;

  // Route-specific styles live on the persistent #screen node. Verify that
  // changing away from each specially styled route restores the next page's
  // real heading and create action.
  const transitions = [
    { from: '/callcenter/get-statistic', to: '/center/student/index', action: '#add-student' },
    { from: '/cso/support', to: '/center/teacher', action: '#add-teacher' },
    { from: '/training/timetable', to: '/center/staff', action: '#add-staff' },
  ];
  for (const transition of transitions) {
    assert.ok(allRoutes.includes(transition.from) && allRoutes.includes(transition.to), `transition routes exist: ${transition.from} -> ${transition.to}`);
    await page.evaluate(target => navigate(target), transition.from);
    await page.waitForTimeout(100);
    await page.evaluate(target => navigate(target), transition.to);
    await page.waitForTimeout(250);
    const visible = await page.evaluate(action => ({
      heading: document.querySelector('#screen .screen-head')?.getClientRects().length > 0,
      action: document.querySelector(`#screen ${action}`)?.getClientRects().length > 0,
    }), transition.action);
    if (process.env.CENTER_EDU_VISUAL_CAPTURE_DIR) {
      mkdirSync(process.env.CENTER_EDU_VISUAL_CAPTURE_DIR, { recursive: true });
      await page.screenshot({ path: join(process.env.CENTER_EDU_VISUAL_CAPTURE_DIR, `transition-${transition.to.slice(1).replaceAll('/', '-')}.png`), fullPage: true });
    }
    assert.deepEqual(visible, { heading: true, action: true }, `route styles must not hide actions after ${transition.from} -> ${transition.to}`);
  }

  for (const route of routes) {
    await page.evaluate(target => navigate(target), route);
    // Wait for async route renderers to replace the shell's loading state.
    // A fixed delay counted slow empty screens inconsistently under load.
    await page.waitForFunction(() => !/Đang tải dữ liệu…/.test(document.querySelector('#screen')?.innerText || ''), null, { timeout: 10000 });
    try {
      await page.waitForFunction(() => document.querySelectorAll('.modal-backdrop').length === 0, null, { timeout: 3000 });
    } catch (error) {
      const remaining = await page.locator('.modal-backdrop').evaluateAll(nodes => nodes.map(node => ({ className: node.className, text: node.innerText?.slice(0, 120) || '' })));
      throw new Error(`A modal overlay appeared while loading ${route}: ${JSON.stringify(remaining)}`, { cause: error });
    }
    await page.waitForTimeout(50);
    const state = await page.evaluate(() => {
      const screen = document.querySelector('#screen');
      const markers = [...screen.querySelectorAll('td.empty,[data-report-table-body] .empty,div.empty,[role="status"]')]
        .filter(node => /^(chưa có dữ liệu|không có dữ liệu)/i.test(String(node.textContent || '').trim()));
      return {
        route: location.pathname,
        heading: screen.querySelector('h1,h2,h3')?.textContent?.trim() || '',
        headingVisible: !!(screen.querySelector('h1,h2,h3')?.getClientRects().length),
        breadcrumb: document.querySelector('#breadcrumb .breadcrumb-current')?.textContent?.trim() || '',
        evaluationControls: location.pathname === '/training/daily-evaluation-v2' ? {
          classStatus: !!screen.querySelector('#evaluation-class-status'),
          classFilter: !!screen.querySelector('#evaluation-class-filter'),
          sessionFilter: !!screen.querySelector('#evaluation-session-filter'),
        } : null,
        empty: markers.length,
        cta: screen.querySelectorAll('.empty-data-trigger').length,
        legacyTestCopy: /nhập dữ liệu để thử/i.test(screen.innerText),
        createActionIndex: [...screen.querySelectorAll('button')].findIndex(button =>
          !button.closest('.modal,.reference-tabs,[role="tablist"]') &&
          !button.classList.contains('empty-data-trigger') && !button.disabled &&
          button.getClientRects().length > 0 &&
          /^(thêm|tạo|ghi điểm danh|ghi đánh giá|ghi log|nhập dữ liệu)/i.test(String(button.textContent || '').trim().replace(/^\+\s*/, ''))),
        visibleButtons: [...screen.querySelectorAll('button')].filter(button => button.getClientRects().length > 0).map(button => ({ id: button.id, text: button.textContent.trim() })),
        attendanceLog: !!screen.querySelector('.attendance-log-card'),
      };
    });
    assert.equal(state.route, route, 'navigation route');
    assert.equal(state.legacyTestCopy, false, 'customer screens must not expose the old test-data prompt');
    if (route === '/training/daily-evaluation-v2' && process.env.CENTER_EDU_VISUAL_CAPTURE_DIR) {
      mkdirSync(process.env.CENTER_EDU_VISUAL_CAPTURE_DIR, { recursive: true });
      await page.screenshot({ path: join(process.env.CENTER_EDU_VISUAL_CAPTURE_DIR, 'daily-evaluation-route.png'), fullPage: true });
    }
    if (route === '/training/daily-evaluation-v2') {
      assert.equal(state.heading, 'Đánh giá hàng ngày');
      assert.equal(state.headingVisible, true, 'daily evaluation heading must be visible');
      assert.equal(state.breadcrumb, 'Đánh giá hàng ngày');
      assert.equal(state.attendanceLog, false, 'daily evaluation route must not render the attendance log');
      assert.deepEqual(state.evaluationControls, { classStatus: true, classFilter: true, sessionFilter: true }, 'daily evaluation must keep its class, status and lesson selectors');
      if (process.env.CENTER_EDU_VISUAL_CAPTURE_DIR) {
        mkdirSync(process.env.CENTER_EDU_VISUAL_CAPTURE_DIR, { recursive: true });
        await page.screenshot({ path: join(process.env.CENTER_EDU_VISUAL_CAPTURE_DIR, 'daily-evaluation-filter-screen.png'), fullPage: true });
      }
    }
    if (!state.empty) continue;
    empty++;
    if (!emptyGuideScreenshotRoute && process.env.CENTER_EDU_VISUAL_CAPTURE_DIR && state.cta) {
      const guideLabel = await page.locator('#screen .empty-data-trigger').first().innerText();
      assert.equal(guideLabel, 'Xem cách bắt đầu', 'customer-facing empty state should offer a clear getting-started guide');
      mkdirSync(process.env.CENTER_EDU_VISUAL_CAPTURE_DIR, { recursive: true });
      await page.screenshot({ path: join(process.env.CENTER_EDU_VISUAL_CAPTURE_DIR, 'customer-empty-state-guide.png'), fullPage: true });
      await page.locator('#screen .empty-data-trigger').first().click();
      const guide = page.locator('.empty-data-guide');
      await guide.waitFor();
      assert.match(await guide.innerText(), /Cách bắt đầu/);
      assert.match(await guide.innerText(), /Tạo khóa học/);
      await page.screenshot({ path: join(process.env.CENTER_EDU_VISUAL_CAPTURE_DIR, 'customer-empty-state-guide-modal.png'), fullPage: true });
      await guide.locator('[data-empty-source]').first().click();
      await page.waitForFunction(() => location.pathname === '/training/course/create' && !!document.querySelector('#screen input[name="name"]'));
      assert.equal(await page.locator('#screen h1, #screen h2').first().innerText(), 'Tạo khóa học', 'guided first action must reach the real course form');
      assert.equal(await page.locator('#screen button').filter({ hasText: 'Lưu và tiếp tục' }).count(), 1, 'guided first action must expose the save action');
      await page.screenshot({ path: join(process.env.CENTER_EDU_VISUAL_CAPTURE_DIR, 'customer-empty-state-create-form.png'), fullPage: true });
      await page.evaluate(target => navigate(target), route);
      await page.waitForFunction(() => !/Đang tải dữ liệu…/.test(document.querySelector('#screen')?.innerText || ''));
      await page.waitForFunction(() => document.querySelectorAll('.modal-backdrop').length === 0);
      emptyGuideScreenshotRoute = route;
    }
    if (!state.cta && state.createActionIndex < 0) { missing.push({ route, visibleButtons: state.visibleButtons }); continue; }
    assert.equal(await page.locator('.modal-backdrop').count(), 0, `no stale modal may block the first action on ${route}`);
    try {
      if (state.createActionIndex >= 0) await page.locator('#screen button').nth(state.createActionIndex).click();
      else await page.locator('#screen .empty-data-trigger').first().click();
    }
    catch (error) { throw new Error(`Empty-state entry failed on ${route}: ${error.message}`, { cause: error }); }
    await page.waitForTimeout(70);
    const opened = await page.evaluate(before => ({
      dialog: !!document.querySelector('.modal-backdrop .modal,.modal-backdrop [role="dialog"],[role="dialog"]'),
      routeChanged: location.pathname !== before,
    }), route);
    if (!opened.dialog && !opened.routeChanged) dead.push(route);
    await page.keyboard.press('Escape');
    try {
      await page.waitForFunction(() => document.querySelectorAll('.modal-backdrop').length === 0, null, { timeout: 3000 });
    } catch (error) {
      const remaining = await page.locator('.modal-backdrop').evaluateAll(nodes => nodes.map(node => ({ className: node.className, text: node.innerText?.slice(0, 120) || '' })));
      throw new Error(`Escape left a modal overlay open after the first action on ${route}: ${JSON.stringify(remaining)}`, { cause: error });
    }
  }
  if (routes.includes('/training/daily-evaluation-v2')) {
    await page.route('**/api/classes*', route => route.abort());
    await page.evaluate(target => navigate(target), '/training/daily-evaluation-v2');
    await page.locator('#screen [role="alert"]').getByText('Không thể tải danh sách lớp.').waitFor();
    assert.equal(await page.locator('#screen #evaluation-retry').innerText(), 'Thử lại');
    if (process.env.CENTER_EDU_VISUAL_CAPTURE_DIR) {
      mkdirSync(process.env.CENTER_EDU_VISUAL_CAPTURE_DIR, { recursive: true });
      await page.screenshot({ path: join(process.env.CENTER_EDU_VISUAL_CAPTURE_DIR, 'daily-evaluation-api-error.png'), fullPage: true });
    }
    await page.unroute('**/api/classes*');
    await page.locator('#screen #evaluation-retry').click();
    await page.locator('#evaluation-class-filter').waitFor();
    await page.locator('#evaluation-session-filter').waitFor();
    if (process.env.CENTER_EDU_VISUAL_CAPTURE_DIR) {
      mkdirSync(process.env.CENTER_EDU_VISUAL_CAPTURE_DIR, { recursive: true });
      await page.screenshot({ path: join(process.env.CENTER_EDU_VISUAL_CAPTURE_DIR, 'daily-evaluation-api-recovered.png'), fullPage: true });
    }
  }
  const mobileContext = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const mobilePage = await mobileContext.newPage();
  const mobilePageErrors = [];
  mobilePage.on('pageerror', error => mobilePageErrors.push(error.message));
  try {
    await mobilePage.goto(base);
    if (await mobilePage.locator('[name=login]').count()) {
      await mobilePage.locator('[name=login]').fill('admin');
      await mobilePage.locator('[name=password]').fill(password);
      await mobilePage.locator('button[type=submit]').click();
    }
    await mobilePage.locator('#main-view:not([hidden])').waitFor();
    await mobilePage.evaluate(target => navigate(target), '/');
    await mobilePage.waitForFunction(() => !/Đang tải dữ liệu…/.test(document.querySelector('#screen')?.innerText || ''));
    await mobilePage.waitForFunction(() => !document.querySelector('#request-feedback') || document.querySelector('#request-feedback').hidden);
    const mobileEmpty = await mobilePage.evaluate(() => ({ width: innerWidth, documentWidth: document.documentElement.scrollWidth, cta: document.querySelector('#screen .empty-data-trigger')?.innerText, sidebarCollapsed: document.querySelector('#sidebar')?.classList.contains('collapsed') }));
    assert.equal(mobileEmpty.width, 390);
    assert.ok(mobileEmpty.documentWidth <= mobileEmpty.width, 'empty dashboard must not overflow the mobile viewport horizontally');
    assert.equal(mobileEmpty.sidebarCollapsed, true, 'mobile first load must start with navigation collapsed');
    assert.equal(mobileEmpty.cta, 'Xem cách bắt đầu');
    if (process.env.CENTER_EDU_VISUAL_CAPTURE_DIR) await mobilePage.screenshot({ path: join(process.env.CENTER_EDU_VISUAL_CAPTURE_DIR, 'customer-empty-state-mobile.png'), fullPage: true });
    await mobilePage.locator('#screen .empty-data-trigger').click();
    const mobileGuide = mobilePage.locator('.empty-data-guide');
    await mobileGuide.waitFor();
    const guideBounds = await mobileGuide.boundingBox();
    assert.ok(guideBounds && guideBounds.x >= 0 && guideBounds.x + guideBounds.width <= 390 && guideBounds.y >= 0 && guideBounds.y + guideBounds.height <= 844, 'guide dialog must fit the mobile viewport');
    if (process.env.CENTER_EDU_VISUAL_CAPTURE_DIR) await mobilePage.screenshot({ path: join(process.env.CENTER_EDU_VISUAL_CAPTURE_DIR, 'customer-empty-state-guide-mobile.png'), fullPage: true });
    await mobileGuide.locator('[data-empty-source]').first().click();
    await mobilePage.waitForFunction(() => location.pathname === '/training/course/create' && !!document.querySelector('#screen input[name="name"]'));
    await mobilePage.waitForFunction(() => !document.querySelector('#request-feedback') || document.querySelector('#request-feedback').hidden);
    const mobileForm = await mobilePage.evaluate(() => ({ width: innerWidth, documentWidth: document.documentElement.scrollWidth, save: [...document.querySelectorAll('#screen button')].some(button => button.innerText.includes('Lưu và tiếp tục')) }));
    assert.ok(mobileForm.documentWidth <= mobileForm.width, 'course create form must not overflow the mobile viewport horizontally');
    assert.equal(mobileForm.save, true, 'mobile create form must expose its save action');
    if (process.env.CENTER_EDU_VISUAL_CAPTURE_DIR) await mobilePage.screenshot({ path: join(process.env.CENTER_EDU_VISUAL_CAPTURE_DIR, 'customer-empty-state-create-form-mobile.png'), fullPage: true });
    assert.deepEqual(mobilePageErrors, [], 'mobile guided create flow must not produce browser errors');
  } finally {
    await mobileContext.close();
  }
  if (missing.length) console.log(`Missing first actions: ${JSON.stringify(missing)}`);
  assert.deepEqual(missing, [], 'empty screens without an input path');
  assert.deepEqual(dead, [], 'input buttons without a response');
  assert.deepEqual(pageErrors, [], 'browser JavaScript errors');
  console.log(`PASS ${routes.length} routes; ${empty} empty screens with working entry; 0 page errors; first guided empty state: ${emptyGuideScreenshotRoute || 'none'}`);
} finally {
  await browser.close();
}
