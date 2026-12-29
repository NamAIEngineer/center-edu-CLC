import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import net from 'node:net';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.CENTER_EDU_TEST_BROWSER_MODULE || '/Users/nam/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const dir = mkdtempSync(join(tmpdir(), 'center-edu-finance-transfer-'));
const password = 'finance-transfer-disposable-test';
const captureDir = process.env.CENTER_EDU_VISUAL_CAPTURE_DIR;
const probe = net.createServer();
await new Promise(resolve => probe.listen(0, '127.0.0.1', resolve));
const port = probe.address().port;
await new Promise(resolve => probe.close(resolve));
const base = `http://127.0.0.1:${port}`;
const server = spawn('python3', ['app.py', '--host', '127.0.0.1', '--port', String(port), '--db', join(dir, 'test.sqlite3'), '--production-bootstrap'], {
  cwd: process.cwd(),
  env: { ...process.env, CENTER_EDU_ADMIN_PASSWORD: password, CENTER_EDU_INITIAL_BRANCH_CODE: 'QA', CENTER_EDU_INITIAL_BRANCH_NAME: 'Chi nhánh QA' },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let serverOutput = '';
server.stdout.on('data', chunk => { serverOutput += String(chunk); });
server.stderr.on('data', chunk => { serverOutput += String(chunk); });
let browser;
const errors = [];
try {
  for (let attempt = 0; attempt < 80; attempt++) {
    if (server.exitCode !== null) throw new Error(`Server exited: ${serverOutput}`);
    try { if ((await fetch(base)).status === 200) break; } catch { /* startup */ }
    await new Promise(resolve => setTimeout(resolve, 100));
    if (attempt === 79) throw new Error(`Server did not start: ${serverOutput}`);
  }

  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 950 }, locale: 'vi-VN' });
  page.setDefaultTimeout(10000);
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await page.context().addInitScript(() => { window.print = () => { window.__printTriggered = true; }; });
  const capture = async (targetPage, name) => {
    if (!captureDir) return;
    mkdirSync(captureDir, { recursive: true });
    await targetPage.evaluate(() => new Promise(resolve => {
      window.scrollTo(0, 0);
      requestAnimationFrame(() => requestAnimationFrame(resolve));
    }));
    await targetPage.screenshot({ path: join(captureDir, name), fullPage: true });
  };

  await page.goto(base);
  await page.locator('[name=login]').fill('admin');
  await page.locator('[name=password]').fill(password);
  await page.locator('button[type=submit]').click();
  await page.locator('#main-view:not([hidden])').waitFor();

  const brandLogo = process.env.CENTER_EDU_TEST_BRAND_LOGO_PATH
    ? `data:image/png;base64,${readFileSync(process.env.CENTER_EDU_TEST_BRAND_LOGO_PATH).toString('base64')}`
    : '';
  if (!brandLogo) throw new Error('CENTER_EDU_TEST_BRAND_LOGO_PATH is required for the isolated receipt brand fixture');
  const brand = await page.evaluate(async logo => (await CenterEdu.api('/api/brand', { method: 'POST', body: {
    name: 'Hệ thống anh ngữ Quốc tế EasyUp English',
    address: '175 Ngọc chi, Vĩnh Thanh, Hà Nội',
    hotline: '0867678896',
    website: 'www.easyupenglish.edu.vn',
    logo_data: logo,
  } })).data, brandLogo);
  assert.equal(brand?.name, 'Hệ thống anh ngữ Quốc tế EasyUp English');
  assert.equal(brand?.website, 'https://www.easyupenglish.edu.vn');
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.locator('#main-view:not([hidden])').waitFor();

  const suffix = String(Date.now());
  const fixture = await page.evaluate(async suffix => {
    const branch = (await CenterEdu.api('/api/branch-manager/branches')).data[0];
    const from = (await CenterEdu.api('/api/students', { method: 'POST', body: {
      student_code: `QA-TRANSFER-FROM-${suffix}`, full_name: 'Học viên chuyển kiểm thử',
      email: `qa-transfer-from-${suffix}@example.test`, phone: '0900000001', date_of_birth: '2012-04-05', branch_id: branch.id,
    } })).data;
    const to = (await CenterEdu.api('/api/students', { method: 'POST', body: {
      student_code: `QA-TRANSFER-TO-${suffix}`, full_name: 'Học viên nhận kiểm thử',
      email: `qa-transfer-to-${suffix}@example.test`, phone: '0900000002', date_of_birth: '2011-06-07', branch_id: branch.id,
    } })).data;
    const transfers = [];
    for (let index = 1; index <= 12; index++) {
      const transfer = (await CenterEdu.api('/api/finance/transfers', { method: 'POST', body: {
        transfer_code: `QA-TRANSFER-${suffix}-${String(index).padStart(2, '0')}`, transfer_date: new Date().toISOString().slice(0, 10),
        from_student_id: from.id, to_student_id: to.id, amount_received: 1250000 + index, status: 'PROCESSED', note: 'Kiểm thử phiếu chuyển nhượng',
      } })).data;
      transfers.push(transfer);
    }
    return { code: transfers.at(-1).transfer_code, from: from.full_name, to: to.full_name, id: transfers.at(-1).id, total: transfers.length };
  }, suffix);

  let transferGetStarted;
  let markTransferGetStarted;
  transferGetStarted = new Promise(resolve => { markTransferGetStarted = resolve; });
  let delayedOnce = false;
  await page.route(url => url.pathname === '/api/finance/transfers' && url.search === '' && url.protocol.startsWith('http'), async route => {
    if (!delayedOnce) {
      delayedOnce = true;
      markTransferGetStarted();
      await new Promise(resolve => setTimeout(resolve, 650));
    }
    await route.continue();
  });
  let dashboardGetStarted;
  let markDashboardGetStarted;
  dashboardGetStarted = new Promise(resolve => { markDashboardGetStarted = resolve; });
  let dashboardDelayedOnce = false;
  await page.route(url => url.pathname === '/api/dashboard/finance' && url.search === '' && url.protocol.startsWith('http'), async route => {
    if (!dashboardDelayedOnce) {
      dashboardDelayedOnce = true;
      markDashboardGetStarted();
      await new Promise(resolve => setTimeout(resolve, 650));
    }
    await route.continue();
  });

  const navigateFromSidebar = async (group, route) => {
    await page.locator(`.nav-rail-group[data-group="${group}"] .nav-rail-item`).click();
    await page.locator(`.nav-item[data-route="${route}"]`).click();
  };
  const emptySnapshots = [];
  await navigateFromSidebar('Tài chính', '/finance/transfer/index');
  await transferGetStarted;
  const watcher = setInterval(() => {
    page.locator('#screen').evaluate(node => ({ text: node.innerText.trim(), html: node.innerHTML.slice(0, 160), route: CenterEdu.state.route })).then(value => { if (!value.text) emptySnapshots.push({ at: Date.now(), ...value }); }).catch(() => {});
  }, 30);
  await navigateFromSidebar('Dashboard', '/dashboard/crm');
  await page.waitForURL('**/dashboard/crm');
  await dashboardGetStarted;
  const dashboardLoading = page.locator('.finance-dashboard-screen .finance-dashboard-state[role="status"]');
  await dashboardLoading.waitFor();
  assert.equal((await dashboardLoading.innerText()).trim(), 'Đang tải dữ liệu…', 'dashboard shows its loading state while the API request is pending');
  assert.equal(await dashboardLoading.locator('.button-spinner').count(), 1, 'dashboard loading state animates its spinner');
  await capture(page, 'dashboard-crm-loading.png');
  await page.locator('.finance-dashboard-grid').waitFor();
  await page.getByText(/Trang chủ quản lý CRM|Khách hàng tiềm năng/i).first().waitFor({ timeout: 10000 }).catch(() => {});
  await new Promise(resolve => setTimeout(resolve, 750));
  clearInterval(watcher);
  assert.equal(new URL(page.url()).pathname, '/dashboard/crm', 'the last SPA navigation must win after a delayed transfer response');
  assert.ok((await page.locator('#screen').innerText()).trim(), 'rapid navigation must not leave a blank screen');
  assert.deepEqual(emptySnapshots, [], 'the shared screen must show loading or content, never an empty frame');

  await navigateFromSidebar('Tài chính', '/finance/transfer/index');
  await page.getByText(fixture.code, { exact: true }).waitFor();
  await page.locator('#screen tbody tr').first().waitFor();
  assert.equal(await page.locator('#screen tbody tr').count(), 5, 'the list uses the reference default of five rows per page');
  assert.equal(await page.locator('#screen input[placeholder="Tìm trong bảng..."]').count(), 1, 'the route shows only its single search control');
  await page.locator('.finance-transfer-query').fill(fixture.code);
  await page.waitForFunction(() => document.querySelector('.finance-transfer-count')?.textContent.includes('của 1 bản ghi'));
  await page.locator('#screen tbody tr').filter({ hasText: fixture.code }).waitFor();
  assert.equal(await page.locator('#screen tbody tr').count(), 1, 'search narrows the result set to the matching transfer');
  await capture(page, 'transfer-search-result.png');
  await page.locator('.finance-transfer-query').fill('');
  await page.waitForFunction(() => document.querySelector('.finance-transfer-count')?.textContent.includes('của 12 bản ghi'));
  await page.locator('#screen tbody tr:nth-child(5)').waitFor();
  assert.equal(await page.locator('#screen tbody tr').count(), 5, 'clearing search restores the first page');
  await page.locator('.finance-transfer-next').click();
  assert.equal(await page.locator('#screen tbody tr').count(), 5, 'the next page shows five more rows');
  await capture(page, 'transfer-list-page-2.png');
  await page.locator('.finance-transfer-pages [data-page="3"]').click();
  assert.equal(await page.locator('#screen tbody tr').count(), 2, 'the last page shows the two remaining rows');
  await capture(page, 'transfer-list-page-3.png');
  await page.locator('.finance-transfer-pages [data-page="1"]').click();
  await capture(page, 'transfer-list-desktop.png');
  const transferTableRegion = page.getByRole('region', { name: 'Bảng chuyển nhượng, cuộn ngang để xem các cột' });
  assert.equal(await transferTableRegion.getAttribute('tabindex'), '0', 'the wide transfer table can receive keyboard focus');
  assert.equal(await page.locator('.finance-transfer-scroll-hint').isVisible(), false, 'the horizontal-scroll hint stays out of the desktop layout');
  const rowActions = await page.locator('#screen tbody tr').first().locator('td').last().locator('button,a').evaluateAll(nodes => nodes.map(node => ({ title: node.title, aria: node.getAttribute('aria-label'), text: node.innerText.trim() })));
  assert.equal(rowActions.length, 1, `demo has one print action per row: ${JSON.stringify(rowActions)}`);
  assert.match(`${rowActions[0].title} ${rowActions[0].aria} ${rowActions[0].text}`, /in phiếu chuyển nhượng/i);
  const csvDownload = page.waitForEvent('download');
  await page.locator('#screen [data-finance-transfer-export]').click();
  const csv = await csvDownload;
  assert.equal(csv.suggestedFilename(), 'finance-transfers.csv');
  assert.ok(readFileSync(await csv.path(), 'utf8').includes(fixture.code), 'Excel export includes the matching transfer');

  const centerName = await page.locator('.center-selector span:nth-child(2)').textContent();
  const centerLogo = await page.locator('.brand-mark img').evaluate(image => {
    if (!image.complete || !image.naturalWidth) return '';
    const scale = Math.min(1, 230 / image.naturalWidth);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/png');
  });
  assert.match(centerLogo, /^data:image\/png;base64,/, 'the active center logo is available in the app header');
  const popupPromise = page.waitForEvent('popup');
  await page.locator('#screen .finance-transfer-print').first().click();
  const printPage = await popupPromise;
  await printPage.locator('#print-transfer').waitFor();
  const logoInfo = await printPage.locator('.brand img').evaluate(image => new Promise(resolve => {
    const finish = () => resolve({ src: image.src, currentSrc: image.currentSrc, complete: image.complete, naturalWidth: image.naturalWidth, naturalHeight: image.naturalHeight });
    const timeout = setTimeout(finish, 3500);
    image.addEventListener('load', () => { clearTimeout(timeout); finish(); }, { once: true });
    image.addEventListener('error', () => { clearTimeout(timeout); finish(); }, { once: true });
    if (image.complete) { clearTimeout(timeout); finish(); }
  }));
  assert.ok(logoInfo.naturalWidth > 0, `the active center logo loads in the printable receipt: ${JSON.stringify(logoInfo)}`);
  await capture(printPage, 'transfer-print-preview.png');
  assert.equal((await printPage.locator('.receipt-title strong').textContent()).trim(), centerName.trim(), 'the receipt uses the active center name');
  assert.equal(await printPage.locator('.brand img').getAttribute('src'), centerLogo, 'the receipt embeds the active center logo so it survives popup rendering');
  const printText = await printPage.locator('#receipts').innerText();
  assert.ok(printText.includes(fixture.code));
  assert.ok(printText.includes(fixture.from));
  assert.ok(printText.includes(fixture.to));
  assert.ok(printText.includes('0900000001') && printText.includes('qa-transfer-from-'), 'the receipt includes the student details shown by the reference');
  assert.equal(await printPage.locator('input[name="layout"]').count(), 4, 'print page exposes the same four paper layouts as the reference');
  await printPage.locator('input[value="a5-landscape"]').check();
  assert.match(await printPage.locator('#page-format').evaluate(node => node.textContent), /A5 landscape/);
  await capture(printPage, 'transfer-print-a5-landscape.png');
  await printPage.locator('input[value="a4-landscape"]').check();
  assert.match(await printPage.locator('#page-format').evaluate(node => node.textContent), /A4 landscape/);
  await capture(printPage, 'transfer-print-a4-landscape.png');
  await printPage.locator('input[value="a4-split"]').check();
  assert.equal(await printPage.locator('.receipt-copy').count(), 2, 'split layout prints two copies');
  await capture(printPage, 'transfer-print-a4-split.png');
  await printPage.locator('input[value="a4-portrait"]').check();
  await printPage.locator('#print-transfer').click();
  assert.equal(await printPage.evaluate(() => window.__printTriggered), true, 'print action invokes the browser print API');
  await printPage.close();

  await page.locator('#screen .ref-tabs .ref-tab').nth(1).click();
  await page.waitForURL('**/finance/transfer/index?view=item');
  await page.locator('#screen .finance-transfer-screen').waitFor();
  assert.deepEqual(
    await page.locator('#screen thead th').allTextContents(),
    ['No.', 'Mã chuyển nhượng', 'Ngày chuyển nhượng', 'Học viên chuyển', 'Hợp đồng', 'Vật phẩm/ Khoản thu', 'Học viên nhận', 'Số tiền nhận', 'Ghi chú', 'Action'],
    'the item-transfer tab matches the live demo column labels',
  );
  assert.equal(await page.locator('#screen [data-finance-transfer-export]').count(), 0, 'the item-transfer tab does not add the export button absent from the reference');
  assert.ok((await page.locator('#screen').innerText()).trim(), 'item-transfer view must render an explicit empty or populated state');
  await capture(page, 'transfer-items-view.png');

  const itemFixture = {
    id: 9001, transfer_kind: 'item', transfer_code: `QA-ITEM-XFER-${suffix}`,
    transfer_date: new Date().toISOString().slice(0, 10),
    from_student_name: fixture.from, to_student_name: fixture.to,
    contract_code: `QA-ITEM-CONTRACT-${suffix}`,
    item_receipt_code: `QA-ITEM-RECEIPT-${suffix}`, item_name: 'Sách QA kiểm thử',
    amount_received: 250000, note: 'Dữ liệu tổng hợp dùng riêng cho trình duyệt kiểm thử',
  };
  await page.route('**/api/finance/transfers*', route => route.fulfill({
    status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, data: [itemFixture] }),
  }));
  await page.locator('#screen .finance-transfer-query').fill(itemFixture.item_receipt_code);
  await page.getByText(itemFixture.item_receipt_code, { exact: false }).waitFor();
  const itemCells = page.locator('#screen tbody tr').first().locator('td');
  assert.equal((await itemCells.nth(4).innerText()).trim(), itemFixture.contract_code);
  assert.match(await itemCells.nth(5).innerText(), /Sách QA kiểm thử/);
  assert.match(await itemCells.nth(5).innerText(), new RegExp(itemFixture.item_receipt_code));
  await capture(page, 'transfer-items-populated.png');
  const itemPrintPromise = page.waitForEvent('popup');
  await page.locator('#screen .finance-transfer-print').click();
  const itemPrint = await itemPrintPromise;
  await itemPrint.locator('#receipts').waitFor();
  const itemReceiptText = await itemPrint.locator('#receipts').innerText();
  assert.match(itemReceiptText, /PHIẾU CHUYỂN NHƯỢNG KHOẢN THU VẬT PHẨM/);
  assert.ok(itemReceiptText.includes(itemFixture.item_receipt_code) && itemReceiptText.includes(itemFixture.item_name));
  await capture(itemPrint, 'transfer-item-print-preview.png');
  await itemPrint.close();
  await page.unroute('**/api/finance/transfers*');

  await page.locator('#screen .ref-tabs .ref-tab').nth(2).click();
  await page.waitForURL('**/finance/history_move_student');
  await page.locator('#screen .finance-module-screen h1').waitFor();
  assert.match(await page.locator('#screen .finance-module-screen h1').innerText(), /Danh sách hợp đồng chênh lệch phí khi chuyển lớp/);
  assert.equal(await page.locator('#screen .finance-module-screen thead th').count(), 11);
  assert.ok((await page.locator('#screen').innerText()).trim(), 'class-move history must render an explicit empty or populated state');
  await capture(page, 'transfer-history-move.png');

  await page.locator('#screen .ref-tabs .ref-tab').nth(0).click();
  await page.waitForURL('**/finance/transfer/index');
  await page.locator('#screen .finance-transfer-screen').waitFor();

  await page.setViewportSize({ width: 768, height: 900 });
  await page.waitForTimeout(100);
  const tablet = await page.evaluate(() => ({ width: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth }));
  assert.ok(tablet.width <= tablet.clientWidth, `tablet route must not overflow: ${JSON.stringify(tablet)}`);
  assert.equal(await page.locator('.finance-transfer-scroll-hint').isVisible(), true, 'the horizontal-scroll hint appears when the transfer table is wider than a tablet viewport');
  assert.ok(await transferTableRegion.evaluate(node => node.scrollWidth > node.clientWidth), 'the tablet table scrolls inside its labeled region');
  await capture(page, 'transfer-list-tablet.png');

  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(100);
  const mobile = await page.evaluate(() => ({ width: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth }));
  assert.ok(mobile.width <= mobile.clientWidth, `mobile route must not overflow: ${JSON.stringify(mobile)}`);
  assert.equal(await page.locator('.finance-transfer-scroll-hint').isVisible(), true, 'mobile users are told that the transfer table scrolls horizontally');
  const mobileTable = await transferTableRegion.evaluate(node => ({ scrollWidth: node.scrollWidth, clientWidth: node.clientWidth, scrollLeft: node.scrollLeft }));
  assert.ok(mobileTable.scrollWidth > mobileTable.clientWidth, `the table scrolls inside its labeled region: ${JSON.stringify(mobileTable)}`);
  await transferTableRegion.focus();
  await transferTableRegion.press('ArrowRight');
  assert.ok(await transferTableRegion.evaluate(node => node.scrollLeft > 0), 'keyboard users can scroll the table horizontally');
  await capture(page, 'transfer-list-mobile.png');
  assert.deepEqual(errors, [], `browser errors: ${errors.join('; ')}`);
  console.log(JSON.stringify({ ok: true, fixture, rapidNavigation: 'PASS', emptySnapshots, rowActions, print: 'PASS', mobile, browserErrors: errors.length }, null, 2));
} finally {
  await browser?.close();
  server.kill('SIGTERM');
  await new Promise(resolve => server.once('exit', resolve).catch?.(() => {})).catch(() => {});
  rmSync(dir, { recursive: true, force: true });
}
