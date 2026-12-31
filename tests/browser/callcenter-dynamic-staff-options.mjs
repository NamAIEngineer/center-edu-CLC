import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.CENTER_EDU_TEST_BROWSER_MODULE || '/Users/nam/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const base = process.env.CENTER_EDU_TEST_BASE;
const password = process.env.CENTER_EDU_TEST_PASSWORD;
const evidenceDir = process.env.CENTER_EDU_EVIDENCE_DIR;
if (!base || !password || !['localhost', '127.0.0.1'].includes(new URL(base).hostname)) {
  throw new Error('Set CENTER_EDU_TEST_BASE and CENTER_EDU_TEST_PASSWORD for a disposable local server');
}
if (!evidenceDir) throw new Error('Set CENTER_EDU_EVIDENCE_DIR to capture QA screenshots');

const browser = await chromium.launch({ headless: true });
const routesWithCreateForms = ['/callcenter/extension', '/callcenter/staff'];
const syntheticStaff = `QA Dynamic Staff ${Date.now()}`;
const testSuffix = String(Date.now());
const slug = value => value.replace(/^\//, '').replaceAll('/', '__');
fs.mkdirSync(evidenceDir, { recursive: true });

async function login(page) {
  await page.goto(base, { waitUntil: 'domcontentloaded' });
  await page.locator('[name=login]').fill('admin');
  await page.locator('[name=password]').fill(password);
  await page.locator('button[type=submit]').click();
  await page.locator('#main-view:not([hidden])').waitFor();
}

async function openCreateForm(page, route) {
  await page.goto(new URL(route, base).href, { waitUntil: 'domcontentloaded' });
  await page.waitForLoadState('networkidle', { timeout: 4000 }).catch(() => {});
  await page.locator('#screen [data-w6-action="create"]').click();
  const select = page.locator('select[name="staff_name"]').last();
  await select.waitFor({ state: 'visible' });
  return select;
}

async function optionLabels(select) {
  return (await select.locator('option').allTextContents()).map(value => value.trim());
}

async function persistedStaffNames(page, route) {
  return page.evaluate(async routePath => {
    const [staffResult, recordResult] = await Promise.allSettled([
      window.CenterEdu.api('/api/staff-options'),
      window.CenterEdu.api(`/api/generated/screens?route=${encodeURIComponent(routePath)}`),
    ]);
    const staff = staffResult.status === 'fulfilled' && Array.isArray(staffResult.value?.data) ? staffResult.value.data : [];
    const records = recordResult.status === 'fulfilled' && Array.isArray(recordResult.value?.data?.records) ? recordResult.value.data.records : [];
    return [...new Set([
      ...staff.map(row => row.full_name || row.username),
      ...records.map(row => row?.data?.staff_name),
    ].map(value => String(value || '').trim()).filter(Boolean))];
  }, route);
}

async function persistedRouteRecords(page, route) {
  return page.evaluate(async routePath => {
    const payload = await window.CenterEdu.api(`/api/generated/screens?route=${encodeURIComponent(routePath)}`);
    return Array.isArray(payload?.data?.records) ? payload.data.records : [];
  }, route);
}

async function createAndVerifyRecord(page, route, staffName) {
  const form = page.locator('#screen .w6-form-card form').last();
  const extension = `QA-${route.endsWith('/staff') ? 'STAFF' : 'EXT'}-${testSuffix}`;
  const select = form.locator('select[name="staff_name"]');
  await select.selectOption({ label: staffName });
  await form.locator('input[name="extension"]').fill(extension);
  if (route.endsWith('/extension')) {
    await form.locator('select[name="status"]').selectOption({ label: 'Đang hoạt động' });
  } else {
    await form.locator('input[name="active"]').check();
    await form.locator('textarea[name="note"]').fill('QA disposable record');
  }
  await capture(page, `${slug(route)}-ready-to-save-desktop`);
  await form.locator('button[type="submit"]').click();
  const saved = async () => (await persistedRouteRecords(page, route)).find(record =>
    record.data?.extension === extension && record.data?.staff_name === staffName,
  );
  const deadline = Date.now() + 6000;
  let record;
  while (Date.now() < deadline) {
    record = await saved().catch(() => null);
    if (record) break;
    await page.waitForTimeout(100);
  }
  if (!record) {
    const error = await form.locator('.w6-form-error').textContent().catch(() => '');
    throw new Error(`${route} record did not persist${error ? `: ${error.trim()}` : ''}`);
  }
  await page.goto(new URL(route, base).href, { waitUntil: 'domcontentloaded' });
  await page.waitForLoadState('networkidle', { timeout: 4000 }).catch(() => {});
  const afterReload = (await persistedRouteRecords(page, route)).find(item => String(item.id) === String(record.id));
  if (!afterReload || afterReload.data?.extension !== extension || afterReload.data?.staff_name !== staffName) {
    throw new Error(`${route} record did not survive a route reload`);
  }
  await capture(page, `${slug(route)}-saved-after-reload-desktop`);
  return { extension, id: record.id };
}

async function assertNames(label, values, expected) {
  const normalized = [...new Set(values.filter(value => value !== 'Chọn nhân viên' && value !== 'All'))];
  const actualSorted = [...normalized].sort();
  const expectedSorted = [...new Set(expected)].sort();
  if (actualSorted.length !== expectedSorted.length || expectedSorted.some((name, index) => name !== actualSorted[index])) {
    throw new Error(`${label}: displayed choices do not match persisted directory and route records (expected ${expectedSorted.length}, found ${actualSorted.length})`);
  }
}

async function capture(page, name) {
  await page.screenshot({ path: path.join(evidenceDir, `${name}.png`), fullPage: true });
}

async function assertNoHorizontalOverflow(page, route) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  if (overflow > 0) throw new Error(`${route} has ${overflow}px horizontal overflow at the mobile viewport`);
}

try {
  const emptyPage = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await login(emptyPage);
  if ((await persistedStaffNames(emptyPage, '/callcenter/extension')).length !== 0) {
    throw new Error('Disposable QA staff directory and extension list must start empty');
  }
  for (const route of routesWithCreateForms) {
    const select = await openCreateForm(emptyPage, route);
    await assertNames(`${route} initial form`, await optionLabels(select), await persistedStaffNames(emptyPage, route));
    await capture(emptyPage, `${slug(route)}-empty-form-desktop`);
    await emptyPage.locator('.w6-cancel-form:visible').last().click();
  }

  await emptyPage.goto(new URL('/callcenter/history', base).href, { waitUntil: 'domcontentloaded' });
  await emptyPage.waitForLoadState('networkidle', { timeout: 4000 }).catch(() => {});
  const historyStaffFilter = emptyPage.locator('#screen .w6-column-filters select[data-w6-filter="5"]');
  const initialHistoryOptions = await optionLabels(historyStaffFilter);
  await assertNames('Call history initial staff filter', initialHistoryOptions, await persistedStaffNames(emptyPage, '/callcenter/history'));
  if (initialHistoryOptions[0] !== 'All') throw new Error('Call history staff filter is missing its All choice');
  const desktopHintDisplay = await emptyPage.locator('#screen .w6-mobile-scroll-hint').evaluate(node => getComputedStyle(node).display);
  if (desktopHintDisplay !== 'none') throw new Error(`Call-history mobile scroll hint should stay hidden on desktop, got ${desktopHintDisplay}`);
  await capture(emptyPage, 'callcenter__history-empty-filter-desktop');

  const createResult = await emptyPage.evaluate(async ({ name, suffix }) => {
    try {
      const branchResult = await window.CenterEdu.api('/api/branch-manager/branches', {
        method: 'POST',
        body: { code: `QA_DYN_${suffix}`, name: `QA Dynamic Branch ${suffix}` },
      });
      const branchId = branchResult?.data?.id;
      if (!branchId) return { ok: false, status: 'branch-not-created' };
      await window.CenterEdu.api('/api/staff', {
        method: 'POST',
        body: {
        fullname: name,
        username: `qa_dynamic_${suffix}`,
        email: `qa-dynamic-${suffix}@example.test`,
        password: `Qa-${suffix}-LocalOnly`,
        roles: ['Nhân viên sale'],
        branch_id: branchId,
        branch_ids: [branchId],
        },
      });
      return { ok: true };
    } catch (error) {
      return { ok: false, status: error.status };
    }
  }, { name: syntheticStaff, suffix: testSuffix });
  if (!createResult.ok) throw new Error(`QA staff setup failed with status ${createResult.status}`);

  for (const route of routesWithCreateForms) {
    const select = await openCreateForm(emptyPage, route);
    const options = await optionLabels(select);
    const expected = await persistedStaffNames(emptyPage, route);
    await assertNames(`${route} populated form`, options, expected);
    if (!options.includes(syntheticStaff)) throw new Error(`${route} does not include the newly persisted employee`);
    await select.selectOption({ label: syntheticStaff });
    await capture(emptyPage, `${slug(route)}-populated-form-desktop`);
    await emptyPage.locator('.w6-cancel-form:visible').last().click();
  }

  const createdRecords = {};
  for (const route of routesWithCreateForms) {
    await openCreateForm(emptyPage, route);
    createdRecords[route] = await createAndVerifyRecord(emptyPage, route, syntheticStaff);
  }

  await emptyPage.goto(new URL('/callcenter/history', base).href, { waitUntil: 'domcontentloaded' });
  await emptyPage.waitForLoadState('networkidle', { timeout: 4000 }).catch(() => {});
  const populatedHistoryOptions = await optionLabels(emptyPage.locator('#screen .w6-column-filters select[data-w6-filter="5"]'));
  await assertNames('Call history populated staff filter', populatedHistoryOptions, await persistedStaffNames(emptyPage, '/callcenter/history'));
  if (!populatedHistoryOptions.includes(syntheticStaff)) throw new Error('Call history staff filter omits the new persisted employee');
  await emptyPage.locator('#screen .w6-column-filters select[data-w6-filter="5"]').selectOption({ label: syntheticStaff });
  await capture(emptyPage, 'callcenter__history-populated-filter-desktop');

  const mobilePage = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await login(mobilePage);
  for (const route of routesWithCreateForms) {
    const select = await openCreateForm(mobilePage, route);
    await assertNames(`${route} mobile form`, await optionLabels(select), await persistedStaffNames(mobilePage, route));
    await select.selectOption({ label: syntheticStaff });
    await assertNoHorizontalOverflow(mobilePage, route);
    await capture(mobilePage, `${slug(route)}-populated-form-mobile`);
  }
  await mobilePage.goto(new URL('/callcenter/history', base).href, { waitUntil: 'domcontentloaded' });
  await mobilePage.waitForLoadState('networkidle', { timeout: 4000 }).catch(() => {});
  const mobileHistoryOptions = await optionLabels(mobilePage.locator('#screen .w6-column-filters select[data-w6-filter="5"]'));
  await assertNames('Call history mobile staff filter', mobileHistoryOptions, await persistedStaffNames(mobilePage, '/callcenter/history'));
  if (!mobileHistoryOptions.includes(syntheticStaff)) throw new Error('Call history mobile staff filter omits the new persisted employee');
  await mobilePage.locator('#screen .w6-column-filters select[data-w6-filter="5"]').selectOption({ label: syntheticStaff });
  const historyScrollRegion = mobilePage.locator('#screen .w6-table-card [data-w6-scroll="horizontal"]');
  const historyScrollBefore = await historyScrollRegion.evaluate(node => {
    const hint = node.parentElement.querySelector('.w6-mobile-scroll-hint');
    return {
      role: node.getAttribute('role'),
      label: node.getAttribute('aria-label') || '',
      describedBy: node.getAttribute('aria-describedby') || '',
      hintId: hint?.id || '',
      hintText: hint?.textContent.trim() || '',
      tabIndex: node.tabIndex,
      scrollWidth: node.scrollWidth,
      clientWidth: node.clientWidth,
      hintVisible: !!hint && getComputedStyle(hint).display !== 'none',
    };
  });
  if (historyScrollBefore.role !== 'region' || !historyScrollBefore.label.includes('Lịch sử cuộc gọi') || historyScrollBefore.describedBy !== historyScrollBefore.hintId || !historyScrollBefore.hintText.includes('Vuốt ngang bảng') || historyScrollBefore.tabIndex !== 0 || !historyScrollBefore.hintVisible || historyScrollBefore.scrollWidth <= historyScrollBefore.clientWidth) {
    throw new Error(`Mobile call-history table must expose a labeled, keyboard-focusable horizontal scroll region and hint: ${JSON.stringify(historyScrollBefore)}`);
  }
  await historyScrollRegion.focus();
  const focusTarget = await mobilePage.evaluate(() => ({ active: document.activeElement?.outerHTML?.slice(0, 180) || '', scrollLeft: document.activeElement?.scrollLeft ?? null }));
  await mobilePage.keyboard.press('ArrowRight');
  await mobilePage.waitForTimeout(50);
  const historyScrollLeft = await historyScrollRegion.evaluate(node => node.scrollLeft);
  if (historyScrollLeft <= 0) throw new Error(`Keyboard ArrowRight must scroll the mobile call-history table: ${JSON.stringify({ focusTarget, historyScrollLeft })}`);
  await assertNoHorizontalOverflow(mobilePage, '/callcenter/history');
  await capture(mobilePage, 'callcenter__history-populated-filter-mobile');

  console.log(`PASS callcenter create forms show no fabricated choices; staff/extension CRUD persists after reload; history filters match persisted employees; accessible horizontal table scroll (${historyScrollLeft}px) is hinted on mobile and hidden on desktop`);
  console.log(`Synthetic local records: ${Object.values(createdRecords).map(item => item.extension).join(', ')}`);
  console.log(`Screenshots: ${evidenceDir}`);
  await mobilePage.close();
  await emptyPage.close();
} finally {
  await browser.close();
}
