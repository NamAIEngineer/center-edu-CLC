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
  "course = service.db.execute('INSERT INTO courses(code,name,level,sessions_count,fee_method,fee,unit) VALUES(?,?,?,?,?,?,?)', (sys.argv[3],'Synthetic Linked Course QA','KIDS',24,'Theo buổi',350000,'Khóa'))",
  "course_bundle = service.db.execute('INSERT INTO courses(code,name,level,sessions_count,fee_method,fee,unit) VALUES(?,?,?,?,?,?,?)', (sys.argv[3]+'-BUNDLE','Synthetic Course-Fee QA','KIDS',24,'Theo khóa',8400000,'Khóa'))",
  "course2 = service.db.execute('INSERT INTO courses(code,name,level,sessions_count,fee_method,fee,unit) VALUES(?,?,?,?,?,?,?)', (sys.argv[3]+'-2','Synthetic Catalog Course QA','KIDS',2,'SESSION',500000,'Buổi'))",
  "item = service.db.execute('INSERT INTO finance_catalog_items(item_code,item_type,name,course_id,unit,unit_price,sessions,status) VALUES(?,?,?,?,?,?,?,?)', (sys.argv[3]+'-ITEM','COURSE','Synthetic Catalog Course QA',course2.lastrowid,'Buổi',500000,2,'ACTIVE'))",
  "class1 = service.db.execute('INSERT INTO classes(course_id,code,name) VALUES(?,?,?)', (course.lastrowid,sys.argv[3]+'-CLASS-1','Synthetic Class A'))",
  "class2 = service.db.execute('INSERT INTO classes(course_id,code,name) VALUES(?,?,?)', (course2.lastrowid,sys.argv[3]+'-CLASS-2','Synthetic Class B'))",
  'promo_fixed = service.db.execute("INSERT INTO generated_screen_records(route,data_json) VALUES(?,?)", ("/crm/discount", json.dumps({"code":"QA-FIXED","name":"Synthetic 500,000 VND offer","start_date":"2026-01-01","end_date":"2027-01-01","discount_type":"VND","discount_value":500000,"apply_type":"Tất cả gói và khóa","item_detail":[1],"total_price_item":25000,"status":"Hoạt động"}, ensure_ascii=False)))',
  'promo_percent = service.db.execute("INSERT INTO generated_screen_records(route,data_json) VALUES(?,?)", ("/crm/discount", json.dumps({"code":"QA-PERCENT","name":"Synthetic 10% offer","start_date":"2026-01-01","end_date":"2027-01-01","discount_type":"%","discount_value":10,"apply_type":"Tất cả gói và khóa","item_detail":[],"total_price_item":0,"status":"Hoạt động"}, ensure_ascii=False)))',
  'service.db.commit()',
  'threading.Thread(target=server.serve_forever, daemon=True).start()',
  "print(json.dumps({'ready': True, 'port': server.server_port, 'course_id': course.lastrowid, 'course_bundle_id': course_bundle.lastrowid, 'course2_id': course2.lastrowid, 'item_id': item.lastrowid, 'class1_id': class1.lastrowid, 'class2_id': class2.lastrowid, 'promotion_fixed_id': promo_fixed.lastrowid, 'promotion_percent_id': promo_percent.lastrowid}), flush=True)",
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
  await page.locator('#request-feedback').waitFor({ state: 'hidden' });
  const catalog = await api(page, '/api/finance/contract-catalog');
  assert.equal(catalog.status, 200);
  const courseEntries = catalog.body.data.filter(item => item.course_id === fixture.course_id);
  assert.equal(courseEntries.length, 1, 'one active unmapped training course must appear once in the contract catalogue');
  assert.equal(courseEntries[0].catalog_source, 'COURSE');
  assert.equal(Number(courseEntries[0].unit_price), 350000);
  assert.equal(courseEntries[0].unit, 'Buổi');
  assert.equal(Number(courseEntries[0].default_quantity), 24);
  const bundleEntry = catalog.body.data.find(item => item.course_id === fixture.course_bundle_id);
  assert.equal(Number(bundleEntry.unit_price), 8400000);
  assert.equal(bundleEntry.unit, 'Khóa');
  assert.equal(Number(bundleEntry.default_quantity), 1);
  const discounts = await api(page, '/api/finance/contract-discounts');
  assert.equal(discounts.status, 200);
  const fixedOffer = discounts.body.data.find(item => item.value === String(fixture.promotion_fixed_id));
  const percentOffer = discounts.body.data.find(item => item.value === String(fixture.promotion_percent_id));
  assert.equal(fixedOffer.eligible, true);
  assert.equal(percentOffer.eligible, true);
  assert.equal(fixedOffer.gift_count, 1);
  await capture(page, '01-contract-list');

  await page.locator('#add-finance-contract').click();
  const form = page.locator('.modal-backdrop').last();
  await form.getByRole('heading', { name: 'Tạo hợp đồng' }).waitFor();
  assert.equal(await form.locator('[name="note"]').inputValue(), '', 'opening a blank contract form must not treat the click event as a lead');
  await form.locator('[name="contract_code"]').fill(contractCode);
  await form.locator('[name="created_date"]').fill('07/12/2026');
  assert.equal(await form.locator('[name="created_date"]').inputValue(), '07/12/2026', 'contract dates must stay in the demo Vietnamese day/month/year format');
  await form.locator('[name="customer_type"]').selectOption('STUDENT');
  const student = form.locator('[name="account_id"] option').filter({ hasText: 'Synthetic Course QA Student' });
  await student.waitFor({ state: 'attached' });
  await form.locator('[name="account_id"]').selectOption(await student.getAttribute('value'));
  const lines = form.locator('.finance-contract-lines tbody tr');
  await lines.nth(0).locator('.contract-line-item').selectOption(`COURSE:${fixture.course_id}`);
  assert.equal(await lines.nth(0).locator('.contract-line-price').inputValue(), '350000');
  assert.equal(await lines.nth(0).locator('.contract-line-quantity').inputValue(), '24');
  assert.equal(await lines.nth(0).locator('.contract-line-unit').innerText(), 'Buổi');
  assert.equal(await lines.nth(0).locator('.contract-line-gross').innerText(), '8.400.000 VND');
  assert.equal(await form.locator('.finance-contract-lines thead').innerText().then(text => text.includes('Đơn giá / đơn vị (VND)') && text.includes('Số buổi / tháng / số lượng') && text.includes('Tổng tiền') && text.includes('Thành tiền')), true);
  await lines.nth(0).locator(`.contract-line-class option[value="${fixture.class1_id}"]`).waitFor({ state: 'attached' });
  await lines.nth(0).locator('.contract-line-class').selectOption(String(fixture.class1_id));
  await form.locator('.finance-contract-add-line').click();
  await lines.nth(1).locator('.contract-line-item').selectOption(String(fixture.item_id));
  await lines.nth(1).locator(`.contract-line-class option[value="${fixture.class2_id}"]`).waitFor({ state: 'attached' });
  await lines.nth(1).locator('.contract-line-class').selectOption(String(fixture.class2_id));
  await lines.nth(1).locator('.contract-line-discount').fill('100000');
  await form.locator('[data-promotion-id="' + fixture.promotion_fixed_id + '"]').check();
  await form.locator('[data-promotion-id="' + fixture.promotion_percent_id + '"]').check();
  await form.locator('[name="direct_discount"]').fill('300000');
  await form.locator('[name="paid_amount"]').fill('1000000');
  const dueRows = form.locator('.finance-contract-due tbody tr');
  assert.ok(await dueRows.nth(0).locator('.contract-due-date').evaluate(el => el.getBoundingClientRect().width) >= 140, 'contract schedule date must be wide enough to display dd/mm/yyyy');
  await dueRows.nth(0).locator('.contract-due-date').fill('15/12/2026');
  await dueRows.nth(0).locator('.contract-due-amount').fill('4570000');
  await form.locator('.finance-contract-add-due').click();
  await dueRows.nth(1).locator('.contract-due-date').fill('15/01/2027');
  await dueRows.nth(1).locator('.contract-due-amount').fill('2000000');
  assert.match(await form.locator('[data-promotion-discount]').innerText(), /1\.430\.000 VND/);
  assert.match(await form.locator('[data-total]').innerText(), /7\.570\.000 VND/);
  assert.match(await form.locator('[data-debt]').innerText(), /6\.570\.000 VND/);
  const contractDialog = form.locator('.finance-contract-dialog');
  await contractDialog.evaluate(el => { el.scrollTop = 0; });
  await page.setViewportSize({ width: 1280, height: 900 });
  const responsiveLines = form.locator('.finance-contract-lines');
  const responsiveMetrics = await responsiveLines.evaluate(table => {
    const wrap = table.closest('.table-wrap');
    const net = table.querySelector('tbody tr:first-child .contract-line-net');
    const bounds = net.getBoundingClientRect();
    const viewport = wrap.getBoundingClientRect();
    return { fits: wrap.scrollWidth <= wrap.clientWidth + 1, netVisible: bounds.left >= viewport.left && bounds.right <= viewport.right };
  });
  assert.equal(responsiveMetrics.fits, true, 'contract line table must fit without horizontal scrolling at 1280px');
  assert.equal(responsiveMetrics.netVisible, true, 'net amount must be visible at 1280px');
  await capture(page, '02a-contract-responsive-1280');
  await page.setViewportSize({ width: 1440, height: 980 });
  await capture(page, '02-contract-header-and-line-items');
  await contractDialog.evaluate(el => { el.scrollTop = el.scrollHeight; });
  await capture(page, '03-contract-schedule-and-total');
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
  assert.equal(contract.total_amount, 7570000);
  assert.equal(contract.paid_amount, 1000000);
  assert.equal(contract.debt_amount, 6570000);
  const detail = await api(page, `/api/finance/contracts/${contract.id}`);
  assert.equal(detail.body.data.lines.length, 2);
  assert.deepEqual(
    { unit: detail.body.data.lines[0].unit, unit_price: detail.body.data.lines[0].unit_price, quantity: detail.body.data.lines[0].quantity, amount: detail.body.data.lines[0].amount },
    { unit: 'Buổi', unit_price: 350000, quantity: 24, amount: 8400000 },
  );
  assert.equal(detail.body.data.lines[0].class_id, fixture.class1_id);
  assert.equal(detail.body.data.lines[1].class_id, fixture.class2_id);
  assert.deepEqual(detail.body.data.due_dates.map(due => due.amount), [4570000, 2000000]);
  assert.equal(detail.body.data.promotion_discount, 1430000);
  assert.deepEqual(detail.body.data.promotions.map(item => item.promotion_id), [fixture.promotion_fixed_id, fixture.promotion_percent_id]);
  await page.locator('#screen tbody tr').filter({ hasText: contractCode }).waitFor();
  assert.match(await page.locator('#screen tbody tr').filter({ hasText: contractCode }).innerText(), /Synthetic Linked Course QA/);
  await page.locator('#request-feedback').waitFor({ state: 'hidden' });
  await capture(page, '04-contract-saved');

  const savedRow = page.locator('#screen tbody tr').filter({ hasText: contractCode });
  const invoiceItemResult = await api(page, '/api/finance/items', 'POST', {
    code: `QA-INVOICE-ITEM-${suffix}`, fullname: 'Synthetic Invoice Book', category: 'Học liệu',
    branch: 'QA Center', unit: 'quyển', quantity: 4, sale_price: 75000, status: 'Hoạt động',
  });
  assert.equal(invoiceItemResult.status, 201, invoiceItemResult.body.message);
  const invoiceItemId = invoiceItemResult.body.data.id;

  await savedRow.locator('details summary').click();
  await savedRow.locator('.contract-action-view').click();
  const view = page.locator('.modal-backdrop').last();
  await view.getByRole('heading', { name: `Chi tiết hợp đồng ${contractCode}` }).waitFor();
  assert.equal(await view.locator('.finance-contract-section').first().locator('table tbody tr').count(), 2);
  assert.equal(await view.locator('.finance-contract-section').nth(1).locator('table tbody tr').count(), 2);
  const promotionSummary = await view.locator('textarea[rows="2"]').inputValue();
  assert.match(promotionSummary, /Synthetic 500,000 VND offer \(500,000 VND\)/);
  assert.match(promotionSummary, /Synthetic 10% offer \(930,000 VND\)/);
  await capture(page, '05-contract-detail-lines-and-schedule');
  await view.locator('.close-modal').click();

  await savedRow.locator('details summary').click();
  await savedRow.locator('.contract-action-bill').click();
  const invoice = page.locator('.finance-bill-dialog');
  await invoice.waitFor();
  assert.equal(await invoice.locator('[name="invoice_date"]').inputValue(), '07/12/2026');
  assert.equal(await invoice.locator('.bill-due-date').first().inputValue(), '15/12/2026');
  assert.equal(await invoice.locator('.bill-due-date').nth(1).inputValue(), '15/01/2027');
  assert.ok(await invoice.locator('.bill-due-date').first().evaluate(el => el.getBoundingClientRect().width) >= 140, 'invoice schedule date must be wide enough to display dd/mm/yyyy');
  assert.equal(await invoice.locator('.finance-bill-lines tbody tr').count(), 2);
  assert.equal(await invoice.locator('.bill-catalog').first().inputValue(), `COURSE:${fixture.course_id}`, 'contract course source must stay linked on the invoice line');
  assert.equal(await invoice.locator('.bill-class').first().inputValue(), String(fixture.class1_id), 'contract class must prefill on its matching invoice line');
  assert.match(await invoice.locator('.bill-description').first().inputValue(), /^Buổi · /);
  assert.equal(await invoice.locator('.bill-quantity').first().inputValue(), '24');
  assert.equal(await invoice.locator('.bill-price').first().inputValue(), '350000');
  await invoice.locator('.finance-bill-add-line').click();
  const physicalLine = invoice.locator('.finance-bill-lines tbody tr').nth(2);
  await physicalLine.locator('.bill-catalog').selectOption(`ITEM:${invoiceItemId}`);
  assert.equal(await physicalLine.locator('.bill-description').inputValue(), 'Synthetic Invoice Book');
  assert.equal(await physicalLine.locator('.bill-price').inputValue(), '75000');
  assert.equal(await physicalLine.locator('.bill-catalog-hint').innerText(), 'Tồn kho hiện tại: 4 quyển');
  assert.equal(await invoice.locator('.finance-bill-due tbody tr').count(), 2);
  assert.match(await invoice.locator('[data-total]').innerText(), /7\.645\.000 VND/);
  assert.match(await invoice.locator('.finance-bill-payment-match').innerText(), /còn 1\.000\.000 VND tiền đã thu chưa có hóa đơn/);
  const invoiceCode = await invoice.locator('[name="invoice_code"]').inputValue();
  await invoice.evaluate(el => { el.scrollTop = 0; });
  await capture(page, '06-invoice-prefilled-from-contract');
  await invoice.locator('[data-payment="cash"]').fill('700000');
  assert.match(await invoice.locator('[data-paid]').innerText(), /700\.000 VND/);
  assert.match(await invoice.locator('.finance-bill-payment-match').innerText(), /Hóa đơn này có thể ghi nhận một phần/);
  assert.match(await invoice.locator('.finance-bill-payment-match').innerText(), /sau lần này còn 300\.000 VND tiền đã thu chưa có hóa đơn/);
  await invoice.evaluate(el => { el.scrollTop = el.scrollHeight; });
  await capture(page, '07-invoice-payment-summary');
  await invoice.locator('.form-actions .primary').click();
  await invoice.waitFor({ state: 'detached' });
  const bills = await api(page, '/api/finance/bills');
  const savedBill = bills.body.data.find(bill => bill.invoice_code === invoiceCode);
  assert.ok(savedBill, 'invoice from the contract must be persisted');
  assert.equal(savedBill.total_amount, 7645000);
  assert.equal(savedBill.payment_amount, 700000, 'a contract invoice can record one installment rather than the contract cumulative amount');
  assert.equal(savedBill.contract_code, contractCode);
  const billDetail = await api(page, `/api/finance/bills/${savedBill.id}`);
  assert.equal(billDetail.body.data.lines.length, 3);
  assert.equal(billDetail.body.data.lines[0].course_id, fixture.course_id, 'saved invoice must retain its source course ID');
  assert.equal(billDetail.body.data.lines[0].class_id, fixture.class1_id, 'saved invoice must retain its class link');
  assert.equal(billDetail.body.data.lines[0].class_code, `${courseCode}-CLASS-1`);
  assert.equal(billDetail.body.data.lines[2].inventory_item_id, invoiceItemId, 'saved invoice must retain its inventory item ID');
  assert.equal(billDetail.body.data.lines.reduce((sum, line) => sum + line.amount, 0), 7645000);
  assert.equal(billDetail.body.data.lines.reduce((sum, line) => sum + line.discount, 0), 1830000);
  assert.equal(billDetail.body.data.due_dates.length, 2);
  await page.goto(`${base}/finance/bill/index`, { waitUntil: 'networkidle' });
  await page.locator('#screen tbody tr').filter({ hasText: invoiceCode }).waitFor();
  assert.match(await page.locator('.finance-summary').innerText(), /Số tiền vật phẩm:\s*75\.000 VND/);
  const pendingInvoiceRow = page.locator('#screen tbody tr').filter({ hasText: invoiceCode });
  assert.match(await pendingInvoiceRow.innerText(), /Cần xác nhận/);
  assert.match(await pendingInvoiceRow.innerText(), /700\.000/);
  assert.match(await page.locator('.finance-summary').innerText(), /Tiền thu được:\s*0 VND/);
  await capture(page, '08-invoice-saved-list');
  const confirmResponse = page.waitForResponse(response => new URL(response.url()).pathname.endsWith(`/api/finance/bills/${savedBill.id}/confirm`) && response.request().method() === 'POST');
  await pendingInvoiceRow.locator('.finance-bill-confirm').click();
  assert.equal((await confirmResponse).status(), 200);
  const confirmedInvoiceRow = page.locator('#screen tbody tr').filter({ hasText: invoiceCode });
  await confirmedInvoiceRow.getByText('Đã xác nhận').waitFor();
  const confirmedSummary = (await page.locator('.finance-summary').innerText()).replace(/\s+/g, ' ');
  assert.match(confirmedSummary, /Tiền thu được:\s*700\.000 VND/);
  await capture(page, '08b-invoice-confirmed-summary');

  await page.goto(`${base}/finance/contract`, { waitUntil: 'networkidle' });
  const installmentRow = page.locator('#screen tbody tr').filter({ hasText: contractCode });
  await installmentRow.locator('details summary').click();
  await installmentRow.locator('.contract-action-bill').click();
  const nextInvoice = page.locator('.finance-bill-dialog');
  await nextInvoice.waitFor();
  assert.match(await nextInvoice.locator('.finance-bill-payment-match').innerText(), /còn 300\.000 VND tiền đã thu chưa có hóa đơn/);
  assert.match(await nextInvoice.locator('[data-total]').innerText(), /300\.000 VND/, 'a follow-up invoice must cover only the unbilled receipt');
  assert.equal(await nextInvoice.locator('.bill-class').first().inputValue(), String(fixture.class1_id), 'follow-up invoice must keep the contract class link');
  assert.equal(await nextInvoice.locator('.finance-bill-due tbody tr').count(), 0, 'a receipt-only follow-up must not repeat the contract due schedule');
  const nextInvoiceCode = await nextInvoice.locator('[name="invoice_code"]').inputValue();
  await nextInvoice.locator('[data-payment="bank_transfer"]').fill('300000');
  assert.match(await nextInvoice.locator('.finance-bill-payment-match').innerText(), /khớp 300\.000 VND chưa có hóa đơn/);
  await nextInvoice.evaluate(el => { el.scrollTop = el.scrollHeight; });
  await capture(page, '08c-next-installment-ready');
  await nextInvoice.locator('.form-actions .primary').click();
  await nextInvoice.waitFor({ state: 'detached' });
  const nextBillList = await api(page, '/api/finance/bills');
  const nextBill = nextBillList.body.data.find(bill => bill.invoice_code === nextInvoiceCode);
  assert.ok(nextBill, 'follow-up invoice must be persisted');
  assert.equal(nextBill.total_amount, 300000);
  assert.equal(nextBill.payment_amount, 300000);
  const nextBillDetail = await api(page, `/api/finance/bills/${nextBill.id}`);
  assert.equal(nextBillDetail.body.data.due_dates.length, 0);
  assert.equal(nextBillDetail.body.data.lines[0].class_id, fixture.class1_id, 'follow-up invoice must persist the class link');

  await page.goto(`${base}/finance/bill/index`, { waitUntil: 'networkidle' });
  const pendingNextBillRow = page.locator('#screen tbody tr').filter({ hasText: nextInvoiceCode });
  await pendingNextBillRow.waitFor();
  assert.match(await page.locator('.finance-summary').innerText(), /Tiền thu được:\s*700\.000 VND/);
  await capture(page, '08d-next-installment-pending');
  const confirmNextResponse = page.waitForResponse(response => new URL(response.url()).pathname.endsWith(`/api/finance/bills/${nextBill.id}/confirm`) && response.request().method() === 'POST');
  await pendingNextBillRow.locator('.finance-bill-confirm').click();
  assert.equal((await confirmNextResponse).status(), 200);
  await page.locator('#screen tbody tr').filter({ hasText: nextInvoiceCode }).getByText('Đã xác nhận').waitFor();
  const allInstallmentsSummary = (await page.locator('.finance-summary').innerText()).replace(/\s+/g, ' ');
  assert.match(allInstallmentsSummary, /Tiền thu được:\s*1\.000\.000 VND/);
  await capture(page, '08e-next-installment-confirmed');

  const contractAfterReceipt = await api(page, `/api/finance/contracts/${contract.id}`);
  assert.equal(contractAfterReceipt.body.data.paid_amount, 1000000, 'invoice receipts remain separate from the contract cumulative balance');
  assert.equal(contractAfterReceipt.body.data.debt_amount, 6570000, 'contract debt remains independently visible');

  await page.goto(`${base}/finance/bill/index`, { waitUntil: 'networkidle' });
  const pauseInvoiceItem = await api(page, `/api/finance/items/${invoiceItemId}`, 'POST', { status: 'Tạm khóa' });
  assert.equal(pauseInvoiceItem.status, 200, pauseInvoiceItem.body.message);
  const invoiceRow = page.locator('#screen tbody tr').filter({ hasText: invoiceCode });
  await invoiceRow.locator('.finance-bill-edit').last().click();
  const billEdit = page.locator('.finance-bill-dialog');
  await billEdit.waitFor();
  const pausedProductLine = billEdit.locator('.finance-bill-lines tbody tr').nth(2);
  assert.equal(await pausedProductLine.locator('.bill-catalog').inputValue(), `ITEM:${invoiceItemId}`);
  assert.equal(await pausedProductLine.locator('.bill-catalog-hint').innerText(), 'Tồn kho hiện tại: 4 quyển · Tạm khóa');
  await page.locator('#request-feedback').waitFor({ state: 'hidden' });
  await capture(page, '08a-invoice-edit-paused-inventory');
  await pausedProductLine.locator('.bill-description').fill('Edited Synthetic Invoice Book');
  await billEdit.locator('.form-actions .primary').click();
  await billEdit.waitFor({ state: 'detached' });
  const editedBill = await api(page, `/api/finance/bills/${savedBill.id}`);
  assert.equal(editedBill.body.data.lines[2].inventory_item_id, invoiceItemId);
  assert.equal(editedBill.body.data.lines[2].description, 'Edited Synthetic Invoice Book');

  await page.goto(`${base}/finance/contract`, { waitUntil: 'networkidle' });
  await page.locator('#screen tbody tr').filter({ hasText: contractCode }).waitFor();
  const editableRow = page.locator('#screen tbody tr').filter({ hasText: contractCode });
  await editableRow.locator('details summary').click();
  await editableRow.locator('.contract-action-edit').click();
  const edit = page.locator('.finance-contract-dialog');
  await edit.waitFor();
  assert.equal(await edit.locator('.finance-contract-lines tbody tr').count(), 2);
  assert.equal(await edit.locator('.finance-contract-due tbody tr').count(), 2);
  await edit.locator('[name="note"]').fill('Edited contract note');
  await edit.evaluate(el => { el.scrollTop = el.scrollHeight; });
  await capture(page, '09-contract-edit-prefilled');
  await edit.locator('.form-actions .primary').click();
  await edit.waitFor({ state: 'detached' });
  const edited = await api(page, `/api/finance/contracts/${contract.id}`);
  assert.equal(edited.body.data.note, 'Edited contract note');
  assert.equal(edited.body.data.lines.length, 2);
  assert.equal(edited.body.data.due_dates.length, 2);
  assert.deepEqual(edited.body.data.promotions.map(item => item.promotion_id), [fixture.promotion_fixed_id, fixture.promotion_percent_id]);

  await page.reload({ waitUntil: 'networkidle' });
  await page.locator('#screen tbody tr').filter({ hasText: contractCode }).waitFor();
  const reloaded = await api(page, `/api/finance/contracts?q=${encodeURIComponent(contractCode)}`);
  assert.equal(reloaded.body.data[0].course_id, fixture.course_id);
  assert.equal(reloaded.body.data[0].student_id, contract.student_id);
  assert.equal(reloaded.body.data[0].total_amount, 7570000);
  await page.locator('#request-feedback').waitFor({ state: 'hidden' });
  await capture(page, '10-contract-reload-persistence');

  const catalogRoute='**/api/finance/contract-catalog';
  await page.route(catalogRoute, route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, data: [] }) }));
  await page.locator('#add-finance-contract').click();
  const emptyCatalogForm=page.locator('.finance-contract-dialog');
  await emptyCatalogForm.locator('.finance-catalog-empty-state').waitFor();
  assert.equal(await emptyCatalogForm.locator('[data-action="save"]').isDisabled(), true, 'contract save must be disabled without a course or fee');
  assert.equal(await emptyCatalogForm.locator('[data-action="invoice"]').isDisabled(), true, 'linked invoice action must be disabled without a course or fee');
  assert.equal(await emptyCatalogForm.locator('.finance-contract-add-line').isDisabled(), true, 'empty catalogue must not add unusable contract rows');
  await capture(page, '11-contract-empty-catalog-guidance');
  await page.setViewportSize({ width: 390, height: 844 });
  const emptyCatalogMobileBounds=await emptyCatalogForm.locator('.finance-catalog-empty-state').boundingBox();
  const emptyCatalogMobileLayout=await page.evaluate(()=>{const node=document.querySelector('.finance-catalog-empty-state');const chain=[];for(let item=node;item&&chain.length<5;item=item.parentElement){const style=getComputedStyle(item),rect=item.getBoundingClientRect();chain.push({tag:item.tagName,className:typeof item.className==='string'?item.className:'',x:rect.x,width:rect.width,offsetWidth:item.offsetWidth,clientWidth:item.clientWidth,scrollWidth:item.scrollWidth,cssWidth:style.width,minWidth:style.minWidth,display:style.display});}return{innerWidth,documentClientWidth:document.documentElement.clientWidth,documentScrollWidth:document.documentElement.scrollWidth,chain};});
  assert.ok(emptyCatalogMobileBounds&&emptyCatalogMobileBounds.x>=0&&emptyCatalogMobileBounds.x+emptyCatalogMobileBounds.width<=390,`empty-catalog guidance must fit a 390px viewport: ${JSON.stringify({bounds:emptyCatalogMobileBounds,layout:emptyCatalogMobileLayout})}`);
  assert.equal(await emptyCatalogForm.locator('[data-open-contract-catalog]').isVisible(), true, 'course-management action must remain visible on mobile');
  await capture(page, '12-contract-empty-catalog-mobile');
  await emptyCatalogForm.locator('[data-open-contract-catalog]').click();
  await page.waitForURL(url => new URL(url).pathname === '/training/course');
  await page.unroute(catalogRoute);
  assert.deepEqual(pageErrors, []);

  console.log(JSON.stringify({
    result: 'PASS',
    isolatedDatabase: true,
    contractCode,
    courseCode,
    courseId: fixture.course_id,
    checks: ['active course appears once in contract catalogue', 'two UI line items with class links persist', 'server calculates line, direct and additive promotion discounts', 'partial actual collection, two additive promotions and a valid two-date schedule persist', 'invoice opens with linked course and physical stock selection', 'inventory balance is visible on the selected invoice line', 'invoice preserves course and inventory IDs after save', 'pending invoice is excluded from collected total until confirmed', 'confirmation updates invoice status and collected total', 'editing preserves a linked inventory item after it is paused', 'edit reload preserves all contract sections', 'reload keeps contract and line identity', 'empty catalogue shows guidance, disables create actions, and links to course management'],
    screenshots,
    pageErrors,
  }, null, 2));
} finally {
  await browser?.close();
  child.kill('SIGTERM');
  fs.rmSync(temporary, { recursive: true, force: true });
}
