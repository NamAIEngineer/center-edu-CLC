import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.CENTER_EDU_TEST_BROWSER_MODULE || '/Users/nam/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const base = process.env.CENTER_EDU_TEST_BASE;
const password = process.env.CENTER_EDU_TEST_PASSWORD;
const brandLogoPath = process.env.CENTER_EDU_TEST_BRAND_LOGO_PATH || fileURLToPath(new URL('../fixtures/easyup-center-brand-logo.png', import.meta.url));
if (!base || !password || !['127.0.0.1', 'localhost'].includes(new URL(base).hostname)) throw new Error('Use a disposable local production database');
const assertSinglePagePdf = (pdf, layout) => {
  const pageCount = [...pdf.toString('latin1').matchAll(/\/Type\s*\/Page\b/g)].length;
  assert.equal(pageCount, 1, `${layout} should keep this compact invoice on one page`);
};
const assertInvoiceSignatures = (invoice, copies = 1) => {
  for (const signer of ['Người nộp', 'Người lập phiếu', 'Giám đốc trung tâm']) {
    assert.equal((invoice?.text.match(new RegExp(signer, 'g')) || []).length, copies,
      `${signer} must appear once on every invoice copy`);
  }
  assert.equal((invoice?.text.match(/\(Ký, ghi rõ họ tên\)/g) || []).length, copies * 3,
    'every signer must have a signature and full-name label');
};
const assertInvoicePrintHeadersFit = async (page, format) => {
  const overflow = await page.locator('.finance-bill-print-line-table thead th').evaluateAll(cells => cells.flatMap(cell => {
    const range = document.createRange();
    range.selectNodeContents(cell);
    const cellBounds = cell.getBoundingClientRect();
    return [...range.getClientRects()]
      .filter(bounds => bounds.width > 0 && (bounds.left < cellBounds.left - 1 || bounds.right > cellBounds.right + 1))
      .map(bounds => ({ label: cell.textContent.trim(), left: bounds.left, right: bounds.right,
        cellLeft: cellBounds.left, cellRight: cellBounds.right }));
  }));
  assert.deepEqual(overflow, [], `${format} invoice column labels must remain inside their cells`);
};
const assertInvoiceAmountWordsFit = async (page, format) => {
  const overflow = await page.locator('.finance-bill-amount-words').evaluateAll(nodes => nodes.flatMap(node => {
    const box = node.getBoundingClientRect();
    const range = document.createRange();
    range.selectNodeContents(node);
    return [...range.getClientRects()]
      .filter(bounds => bounds.width > 0 && (bounds.left < box.left - 1 || bounds.right > box.right + 1))
      .map(bounds => ({ text: node.textContent.trim(), left: bounds.left, right: bounds.right,
        boxLeft: box.left, boxRight: box.right }));
  }));
  assert.deepEqual(overflow, [], `${format} amount in words must wrap inside the printable totals area`);
};

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage();
page.setDefaultTimeout(10000);
try {
  await page.goto(base);
  await page.locator('[name=login]').fill('admin');
  await page.locator('[name=password]').fill(password);
  await page.locator('button[type=submit]').click();
  await page.locator('#main-view:not([hidden])').waitFor();
  await page.evaluate(() => navigate('/center/manager/index'));
  const brandForm = page.locator('.w6-center-brand-form');
  await brandForm.waitFor();
  await brandForm.locator('[name=name]').fill('Hệ thống anh ngữ Quốc tế EasyUp English');
  await brandForm.locator('[name=address]').fill('175 Ngọc chi, Vĩnh Thanh, Hà Nội');
  await brandForm.locator('[name=hotline]').fill('0867678896');
  await brandForm.locator('[name=website]').fill('www.easyupenglish.edu.vn');
  await brandForm.locator('[name=logo_file]').setInputFiles(brandLogoPath);
  await brandForm.locator('[data-brand-logo-preview] img').waitFor();
  await brandForm.getByRole('button', { name: 'Lưu thông tin' }).click();
  await page.waitForFunction(() => document.querySelector('.w6-center-brand-status')?.textContent.includes('Đã lưu thông tin trung tâm.'));
  const savedBrand = await page.evaluate(async () => (await api('/api/brand')).data);
  assert.equal(savedBrand.name, 'Hệ thống anh ngữ Quốc tế EasyUp English');
  assert.equal(savedBrand.address, '175 Ngọc chi, Vĩnh Thanh, Hà Nội');
  assert.equal(savedBrand.hotline, '0867678896');
  assert.equal(savedBrand.website, 'https://www.easyupenglish.edu.vn');
  assert.match(savedBrand.logo_data, /^data:image\/(png|jpeg|webp);base64,/);
  await page.reload();
  await page.locator('#main-view:not([hidden])').waitFor();
  await page.evaluate(() => navigate('/center/manager/index'));
  await page.locator('.w6-center-brand-form').waitFor();
  assert.equal(await page.locator('.w6-center-brand-form [name=name]').inputValue(), savedBrand.name);
  assert.equal(await page.locator('.w6-center-brand-form [name=address]').inputValue(), savedBrand.address);
  await page.locator('[data-brand-logo-preview] img').waitFor();
  await page.locator('#request-feedback').waitFor({ state: 'hidden' });
  const brandScreenshot = process.env.CENTER_EDU_BRAND_SCREENSHOT || `/tmp/center-edu-brand-settings-${Date.now()}.png`;
  await page.screenshot({ path: brandScreenshot, fullPage: true });
  const suffix = String(Date.now());
  const seedBillCode = `BILL-SUMMARY-SEED-${suffix}`;
  const summarySeed = await page.evaluate(async code => {
    const created = await api('/api/finance/bills', { method: 'POST', body: {
      invoice_code: code, invoice_date: '2026-12-29', customer_name: 'AUDIT Summary Seed',
      total_amount: 750000, payment_amount: 250000,
    } });
    const confirmed = await api(`/api/finance/bills/${created.data.id}/confirm`, { method: 'POST', body: {} });
    return confirmed.data;
  }, seedBillCode);
  assert.equal(summarySeed.confirmation_status, 'CONFIRMED');
  assert.equal(summarySeed.payment_amount, 250000);
  await page.evaluate(() => navigate('/finance/bill/index'));
  await page.setViewportSize({ width: 390, height: 844 });
  const normalMotionDurations = await page.evaluate(() => ({
    sidebar: getComputedStyle(document.querySelector('#sidebar')).transitionDuration,
    spinner: getComputedStyle(document.querySelector('.request-feedback-spinner')).animationDuration,
  }));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const reducedMotionDurations = await page.evaluate(() => ({
    sidebar: getComputedStyle(document.querySelector('#sidebar')).transitionDuration,
    spinner: getComputedStyle(document.querySelector('.request-feedback-spinner')).animationDuration,
  }));
  const durationSeconds = value => parseFloat(value) * (value.trim().endsWith('ms') ? 0.001 : 1);
  assert.ok(durationSeconds(normalMotionDurations.sidebar) > 0.1, JSON.stringify(normalMotionDurations));
  assert.ok(durationSeconds(normalMotionDurations.spinner) > 0.5, JSON.stringify(normalMotionDurations));
  assert.ok(durationSeconds(reducedMotionDurations.sidebar) <= 0.00002, JSON.stringify(reducedMotionDurations));
  assert.ok(durationSeconds(reducedMotionDurations.spinner) <= 0.00002, JSON.stringify(reducedMotionDurations));
  await page.waitForFunction(() => {
    const sidebar = document.querySelector('#sidebar');
    return sidebar?.classList.contains('collapsed') && sidebar.getBoundingClientRect().right <= 0;
  });
  const mobileBillFilters = page.locator('.finance-owned-panel[data-finance-kind="bill"] > .filter-strip');
  await mobileBillFilters.waitFor();
  const mobileFilterLayout = await mobileBillFilters.evaluate(node => {
    const style = getComputedStyle(node);
    return {
      display: style.display,
      columns: new Set([...node.querySelectorAll('label')].map(label => Math.round(label.getBoundingClientRect().left))).size,
      height: node.getBoundingClientRect().height,
      controlCount: node.querySelectorAll('input, select').length,
      clearVisible: node.querySelector('#finance-bill-filter-clear')?.getBoundingClientRect().width > 0,
      commandActionsVisible: node.querySelector('.finance-filter-commands')?.getBoundingClientRect().width > 0,
      viewActionsVisible: node.querySelector('.finance-view-actions')?.getBoundingClientRect().width > 0,
      labelsHaveUsableWidth: [...node.querySelectorAll('label')].every(label => label.getBoundingClientRect().width >= 100),
      documentWidth: document.documentElement.scrollWidth,
      viewportWidth: window.innerWidth,
      gridTemplateColumns: style.gridTemplateColumns,
      sidebar: (() => { const side = document.querySelector('#sidebar'); const sideStyle = getComputedStyle(side); return { className: side.className, transform: sideStyle.transform, width: Math.round(side.getBoundingClientRect().width), left: Math.round(side.getBoundingClientRect().left), toggleLabel: document.querySelector('#sidebar-toggle')?.getAttribute('aria-label') }; })(),
    };
  });
  assert.equal(mobileFilterLayout.display, 'grid');
  assert.equal(mobileFilterLayout.columns, 2, JSON.stringify(mobileFilterLayout));
  assert.equal(mobileFilterLayout.controlCount, 7);
  assert.equal(mobileFilterLayout.labelsHaveUsableWidth, true, JSON.stringify(mobileFilterLayout));
  assert.ok(mobileFilterLayout.height < 360, `mobile filters should use less than 360px of height, received ${mobileFilterLayout.height}`);
  assert.equal(mobileFilterLayout.clearVisible, true);
  assert.equal(mobileFilterLayout.commandActionsVisible, true);
  assert.equal(mobileFilterLayout.viewActionsVisible, true);
  assert.ok(mobileFilterLayout.sidebar.className.split(/\s+/).includes('collapsed'), JSON.stringify(mobileFilterLayout.sidebar));
  assert.ok(mobileFilterLayout.documentWidth <= 390, `the page must not overflow horizontally, received ${mobileFilterLayout.documentWidth}px`);
  const mobileBillListScreenshot = process.env.CENTER_EDU_BILL_LIST_MOBILE_SCREENSHOT || `/tmp/center-edu-bill-list-mobile-${Date.now()}.png`;
  await page.screenshot({ path: mobileBillListScreenshot, fullPage: true });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.waitForFunction(() => {
    const sidebar = document.querySelector('#sidebar');
    return sidebar && !sidebar.classList.contains('collapsed') && sidebar.getBoundingClientRect().left === 0;
  });
  assert.equal(await mobileBillFilters.evaluate(node => new Set([...node.querySelectorAll('label')].map(label => Math.round(label.getBoundingClientRect().left))).size), 4);
  const desktopBillListScreenshot = process.env.CENTER_EDU_BILL_LIST_DESKTOP_SCREENSHOT || `/tmp/center-edu-bill-list-desktop-${Date.now()}.png`;
  await page.screenshot({ path: desktopBillListScreenshot, fullPage: true });
  const filteredEmptyScreenshot = process.env.CENTER_EDU_BILL_SUMMARY_EMPTY_SCREENSHOT || `/tmp/center-edu-invoice-summary-empty-${Date.now()}.png`;
  const filteredResetScreenshot = process.env.CENTER_EDU_BILL_SUMMARY_RESET_SCREENSHOT || `/tmp/center-edu-invoice-summary-reset-${Date.now()}.png`;
  const initialBillCount = Number(await page.locator('[data-finance-summary="count"]').innerText());
  await page.locator('#finance-bill-query').fill('NO-MATCH');
  await page.waitForFunction(() => {
    const summary = name => document.querySelector(`[data-finance-summary="${name}"]`)?.textContent.trim();
    return summary('count') === '0' && summary('collected') === '0 VND' && summary('items') === '0 VND'
      && document.querySelector('.finance-page-count')?.textContent.includes('của 0 bản ghi')
      && document.querySelector('.finance-owned-panel tbody .empty');
  }).catch(async error => {
    const observed = await page.evaluate(() => ({
      summary: [...document.querySelectorAll('.finance-summary [data-finance-summary]')].map(node => node.textContent.trim()),
      tableCount: document.querySelector('.finance-page-count')?.textContent.trim() || null,
      query: document.querySelector('#finance-bill-query')?.value || '',
    }));
    throw new Error(`${error.message}; observed=${JSON.stringify(observed)}`);
  });
  await page.locator('#request-feedback').waitFor({ state: 'hidden' });
  assert.deepEqual(await page.locator('.finance-summary [data-finance-summary]').allTextContents(), ['0', '0 VND', '0 VND']);
  await page.screenshot({ path: filteredEmptyScreenshot, fullPage: true });
  await page.locator('#finance-bill-filter-clear').click();
  await page.waitForFunction(expected => document.querySelector('[data-finance-summary="count"]')?.textContent.trim() === String(expected)
    && document.querySelector('.finance-page-count')?.textContent.includes(`của ${expected} bản ghi`), initialBillCount);
  assert.equal(Number(await page.locator('[data-finance-summary="count"]').innerText()), initialBillCount,
    'clearing server filters should restore the unfiltered invoice summary');
  assert.equal(Number((await page.locator('[data-finance-summary="collected"]').innerText()).replace(/[^\d]/g, '')), 250000,
    'clearing server filters should restore the confirmed invoice collection total');
  await page.screenshot({ path: filteredResetScreenshot, fullPage: true });
  await page.locator('#add-finance-bill').click();
  const emptyDialog = page.getByRole('dialog', { name: 'Tạo hóa đơn' });
  await emptyDialog.waitFor();
  const customerOptionCount = await emptyDialog.locator('[name=customer_id] option').count();
  assert.equal(await emptyDialog.locator('.finance-bill-onboarding').isVisible(), customerOptionCount <= 1);
  await emptyDialog.getByRole('button', { name: 'Hủy' }).click();
  const printLayoutEvidencePrefix = process.env.CENTER_EDU_INVOICE_PRINT_LAYOUT_PREFIX || `/tmp/center-edu-invoice-print-layout-${suffix}`;
  const branchId = await page.evaluate(async suffix =>
    (await api('/api/branch-manager/branches', { method: 'POST', body: { code: `BILL-${suffix}`, name: 'Billing Center' } })).data.id,
  suffix);
  await page.reload();
  await page.locator('#main-view:not([hidden])').waitFor();
  await page.locator('#branch-manager-scope select').selectOption(String(branchId));
  const studentId = await page.evaluate(async suffix => {
    const student = (await api('/api/students', { method: 'POST', body: {
      student_code: `BILL-HV-${suffix}`, full_name: 'AUDIT Invoice Student', email: `bill-${suffix}@example.test`,
      phone: '0912345678', parent1_name: 'AUDIT Invoice Guardian', parent1_phone: '0987654321',
      parent1_email: 'invoice-guardian@example.test', branch_id: document.querySelector('#branch-manager-scope select').value,
    } })).data;
    const course = (await api('/api/courses', { method: 'POST', body: {
      code: `BILL-COURSE-${suffix}`, name: 'AUDIT Invoice Course', level: 'A1', sessions_count: 8,
      hours: 12, fee_method: 'Theo khóa', fee: 500000, unit: 'Khóa', daily_evaluation: 'Đánh giá QA',
      branch_id: document.querySelector('#branch-manager-scope select').value,
    } })).data;
    const classroom = (await api('/api/classes', { method: 'POST', body: {
      course_id: course.id, code: `BILL-CLASS-${suffix}`, name: 'AUDIT Invoice Class', status: 'OPEN', branch_id: document.querySelector('#branch-manager-scope select').value,
      sessions_count: 8, start_date: '2026-12-01', end_date: '2027-02-01',
    } })).data;
    return { studentId: student.id, courseId: course.id, classId: classroom.id, classCode: classroom.code };
  }, suffix);
  await page.evaluate(() => navigate('/finance/bill/index'));
  await page.locator('#add-finance-bill').click();
  const dialog = page.getByRole('dialog', { name: 'Tạo hóa đơn' });
  await dialog.waitFor();
  await dialog.locator('[name=invoice_code]').fill(`BILL-UI-${suffix}`);
  await dialog.locator('[name=customer_id]').selectOption(String(studentId.studentId));
  const line = dialog.locator('.finance-bill-lines tbody tr').first();
  await dialog.locator('[name=contract_code]').fill(`CONTRACT-UI-${suffix}`);
  await line.locator('.bill-catalog').selectOption(`COURSE:${studentId.courseId}`);
  await line.locator('.bill-class').selectOption(String(studentId.classId));
  await line.locator('.bill-description').fill('Học phí thử');
  await line.locator('.bill-quantity').fill('2');
  await line.locator('.bill-price').fill('500000');
  await line.locator('.bill-discount').fill('100000');
  await dialog.locator('[data-payment=cash]').fill('300000');
  await dialog.locator('[data-payment=bank_transfer]').fill('200000');
  await dialog.locator('.finance-bill-add-due').click();
  await dialog.locator('.bill-due-date').fill('15/12/2026');
  await dialog.locator('.bill-due-amount').fill('400000');
  await dialog.locator('.bill-due-note').fill('Đợt đóng tiếp theo');
  assert.match(await dialog.locator('[data-total]').innerText(), /900\.000/);
  assert.match(await dialog.locator('[data-debt]').innerText(), /400\.000/);
  assert.match(await dialog.locator('[data-scheduled]').innerText(), /400\.000/);
  await dialog.locator('.bill-due-amount').fill('500000');
  const scheduleWarning = dialog.locator('.finance-bill-schedule-warning');
  assert.equal(await scheduleWarning.isVisible(), true);
  assert.match(await scheduleWarning.innerText(), /lớn hơn công nợ còn lại 400\.000 VND; cần giảm lịch hẹn 100\.000 VND/);
  const scheduleWarningScreenshot = process.env.CENTER_EDU_BILL_SCHEDULE_WARNING_SCREENSHOT || `/tmp/center-edu-bill-schedule-warning-${suffix}.png`;
  await dialog.evaluate(el => { el.scrollTop = el.scrollHeight; });
  await dialog.screenshot({ path: scheduleWarningScreenshot });
  await dialog.getByRole('button', { name: 'Tạo hóa đơn' }).click();
  const scheduleSaveError = 'Tổng lịch hẹn đóng tiền không được vượt quá công nợ còn lại.';
  await page.waitForFunction(expected => {
    return document.querySelector('.finance-bill-dialog .modal-error')?.textContent === expected;
  }, scheduleSaveError);
  assert.equal(await dialog.locator('.modal-error').innerText(), scheduleSaveError);
  const rejectedBills = await page.evaluate(async () => api('/api/finance/bills'));
  assert.equal(rejectedBills.data.some(bill => bill.invoice_code === `BILL-UI-${suffix}`), false, 'an invalid schedule must not create an invoice');
  await dialog.locator('.bill-due-amount').fill('400000');
  assert.equal(await scheduleWarning.isVisible(), false);
  const screenshotPath = process.env.CENTER_EDU_TEST_SCREENSHOT || `/tmp/center-edu-invoice-class-${suffix}.png`;
  await page.locator('#request-feedback').waitFor({ state: 'hidden' });
  await dialog.evaluate(el => { el.scrollTop = 0; });
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: screenshotPath, fullPage: true });
  await page.evaluate(() => {
    window.__billPrintCount = 0;
    window.__printedInvoice = null;
    window.print = () => {
      window.__billPrintCount += 1;
      const sheet = document.querySelector('#finance-bill-print');
      window.__printedInvoice = sheet ? {
        text: sheet.innerText,
        logo: sheet.querySelector('.finance-bill-brand-logo')?.src || '',
        format: sheet.dataset.printFormat,
        copyCount: sheet.querySelectorAll('.finance-bill-print-copy').length,
        pageStyle: document.querySelector('#finance-bill-print-layout')?.textContent || '',
        language: sheet.dataset.printLanguage,
        fields: sheet.dataset.printFields?.split(',').filter(Boolean) || [],
        signatures: sheet.dataset.printSignatures?.split(',').filter(Boolean) || [],
      } : null;
    };
  });
  await dialog.getByRole('button', { name: 'Tạo & In hóa đơn' }).click();
  await dialog.waitFor({ state: 'detached' });
  const printOptions = page.getByRole('dialog', { name: 'Tùy chọn in hóa đơn' });
  await printOptions.waitFor();
  assert.equal(await page.locator('#toast').evaluate(node => node.classList.contains('show')), false,
    'the previous create toast must not cover invoice print options');
  const printRadios = printOptions.getByRole('radio');
  assert.equal(await printRadios.count(), 4);
  assert.equal(await printOptions.getByRole('radio', { name: /A5 - Khổ ngang/ }).isChecked(), true);
  assert.equal(await printOptions.getByLabel('Ngôn ngữ bản in').inputValue(), 'vi');
  assert.equal(await printOptions.getByLabel('Khóa học').isChecked(), true);
  assert.equal(await printOptions.getByLabel('Thông tin liên hệ và phụ huynh').isChecked(), true);
  assert.equal(await printOptions.getByLabel('Số buổi / Số tháng').isChecked(), true);
  assert.equal(await printOptions.getByLabel('Ngày bắt đầu').isChecked(), true);
  assert.equal(await printOptions.getByLabel('Ngày kết thúc').isChecked(), true);
  assert.equal(await printOptions.getByLabel('Lịch hẹn đóng tiền').isChecked(), true);
  assert.equal(await printOptions.getByLabel('Giám đốc trung tâm').isChecked(), true);
  await page.setViewportSize({ width: 390, height: 844 });
  assert.ok(await printOptions.evaluate(node => node.getBoundingClientRect().width <= 390));
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  await printOptions.evaluate(node => Promise.all(node.getAnimations().map(animation => animation.finished)));
  await printOptions.screenshot({ path: `${printLayoutEvidencePrefix}-options-mobile.png` });
  await printOptions.evaluate(node => { node.scrollTop = node.scrollHeight; });
  const mobilePrintAction = printOptions.getByRole('button', { name: 'In hóa đơn' });
  assert.equal(await mobilePrintAction.isVisible(), true);
  await printOptions.screenshot({ path: `${printLayoutEvidencePrefix}-options-mobile-bottom.png` });
  await printOptions.getByRole('radio', { name: /A5 - Khổ ngang/ }).check();
  await printOptions.getByRole('button', { name: 'In hóa đơn' }).click();
  assert.equal(await page.evaluate(() => window.__billPrintCount), 1);
  const printedInvoice = await page.evaluate(() => window.__printedInvoice);
  assert.equal(printedInvoice?.format, 'a5-landscape');
  assert.equal(printedInvoice?.language, 'vi');
  assert.equal(printedInvoice?.copyCount, 1);
  const savedInvoiceDetail = await page.evaluate(async code => {
    const row = (await api('/api/finance/bills')).data.find(bill => bill.invoice_code === code);
    return row ? (await api(`/api/finance/bills/${row.id}`)).data : null;
  }, `BILL-UI-${suffix}`);
  const expectedCreatorName = savedInvoiceDetail?.created_by_name || '';
  assert.ok(expectedCreatorName, 'invoice detail should provide the creator display name');
  assert.equal(savedInvoiceDetail?.lines?.[0]?.course_name, 'AUDIT Invoice Course');
  assert.equal(savedInvoiceDetail?.lines?.[0]?.sessions_count, 8);
  assert.equal(savedInvoiceDetail?.lines?.[0]?.class_start_date, '2026-12-01');
  assert.equal(savedInvoiceDetail?.lines?.[0]?.class_end_date, '2027-02-01');
  assert.ok(printedInvoice?.text.includes(`Người lập phiếu: ${expectedCreatorName}`));
  assert.ok(printedInvoice?.text.includes('AUDIT Invoice Course'));
  assert.ok(printedInvoice?.text.includes('Số buổi / Số tháng'));
  assert.ok(printedInvoice?.text.includes('01/12/2026'));
  assert.ok(printedInvoice?.text.includes('01/02/2027'));
  assert.match(printedInvoice?.pageStyle || '', /@page\{size:A5 landscape;margin:7mm\}/);
  assertInvoiceSignatures(printedInvoice);
  assert.equal(await page.locator('#finance-bill-print .finance-bill-signatures div').count(), 3);
  assert.deepEqual(await page.evaluate(() => [0, 1, 15, 21, 1005, 900000, 2592000].map(vndAmountInWords)), [
    'Không đồng',
    'Một Việt Nam Đồng',
    'Mười lăm Việt Nam Đồng',
    'Hai mươi mốt Việt Nam Đồng',
    'Một nghìn không trăm lẻ năm Việt Nam Đồng',
    'Chín trăm nghìn Việt Nam Đồng',
    'Hai triệu năm trăm chín mươi hai nghìn Việt Nam Đồng',
  ]);
  assert.deepEqual(await page.evaluate(() => [0, 1, 21, 1005, 2592000].map(value => vndAmountInWords(value, 'en'))), [
    'Zero Vietnamese dong',
    'one Vietnamese dong',
    'twenty one Vietnamese dong',
    'one thousand and five Vietnamese dong',
    'two million five hundred and ninety two thousand Vietnamese dong',
  ]);
  assert.ok(printedInvoice?.text.includes('Hệ thống anh ngữ Quốc tế EasyUp English'));
  assert.ok(printedInvoice.text.includes('175 Ngọc chi, Vĩnh Thanh, Hà Nội'));
  assert.ok(printedInvoice.text.includes('Hotline: 0867678896'));
  assert.ok(printedInvoice.text.includes('Web: https://www.easyupenglish.edu.vn'));
  assert.ok(printedInvoice.text.includes('Điện thoại: 0912345678'));
  assert.ok(printedInvoice.text.includes('Email: bill-'));
  assert.ok(printedInvoice.text.includes('Phụ huynh: AUDIT Invoice Guardian · 0987654321 · invoice-guardian@example.test'));
  assert.ok(printedInvoice.text.includes('HÓA ĐƠN THU TIỀN'));
  assert.ok(printedInvoice.text.includes('Bằng chữ: Chín trăm nghìn Việt Nam Đồng'));
  assert.ok(printedInvoice.text.includes('Người nộp'));
  assert.ok(printedInvoice.text.includes('Người lập phiếu'));
  assert.ok(printedInvoice.text.includes(`Mã hợp đồng: CONTRACT-UI-${suffix}`));
  assert.ok(printedInvoice.text.includes('Lịch hẹn đóng tiền'));
  assert.ok(printedInvoice.text.includes('15/12/2026'));
  assert.ok(printedInvoice.text.includes('400.000 VND'));
  assert.ok(printedInvoice.text.includes('Đợt đóng tiếp theo'));
  assert.ok(printedInvoice.text.includes('Tiền mặt: 300.000 VND'));
  assert.ok(printedInvoice.text.includes('Chuyển khoản: 200.000 VND'));
  assert.match(printedInvoice.logo, /^data:image\/(png|jpeg|webp);base64,/);
  const invoicePrintScreenshot = process.env.CENTER_EDU_INVOICE_PRINT_SCREENSHOT || screenshotPath.replace('.png', '-print.png');
  await page.emulateMedia({ media: 'print' });
  const renderedBrandLogo = await page.locator('#finance-bill-print .finance-bill-brand-logo').evaluate(async image => {
    await image.decode();
    const bounds = image.getBoundingClientRect();
    return { complete: image.complete, naturalWidth: image.naturalWidth, naturalHeight: image.naturalHeight,
      width: bounds.width, height: bounds.height };
  });
  assert.equal(renderedBrandLogo.complete, true);
  assert.ok(renderedBrandLogo.naturalWidth >= 100 && renderedBrandLogo.naturalHeight >= 100,
    `the printed center logo must be a real image, received ${JSON.stringify(renderedBrandLogo)}`);
  assert.ok(renderedBrandLogo.width >= 20 && renderedBrandLogo.height >= 20,
    `the printed center logo must be visible, received ${JSON.stringify(renderedBrandLogo)}`);
  await assertInvoicePrintHeadersFit(page, 'A5 landscape');
  await assertInvoiceAmountWordsFit(page, 'A5 landscape');
  assert.equal(await page.locator('#finance-bill-print .finance-bill-signatures').evaluate(node => getComputedStyle(node).display), 'grid');
  assert.equal(await page.locator('#finance-bill-print .finance-bill-signatures').evaluate(node => getComputedStyle(node).gridTemplateColumns.split(/\s+/).length), 3);
  await page.locator('#finance-bill-print').screenshot({ path: invoicePrintScreenshot });
  assert.ok((await page.locator('#finance-bill-print .finance-bill-brand-logo').evaluateAll(images => images.every(image => image.complete && image.naturalWidth > 0))));
  if (process.env.CENTER_EDU_INVOICE_PRINT_LAYOUT_PREFIX) assertSinglePagePdf(await page.pdf({ path: `${printLayoutEvidencePrefix}-a5-landscape.pdf`, preferCSSPageSize: true, printBackground: true }), 'A5 landscape');
  await page.emulateMedia({ media: 'screen' });
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  await page.setViewportSize({ width: 1440, height: 960 });
  const created = await page.evaluate(async code => (await api('/api/finance/bills')).data.find(x => x.invoice_code === code), `BILL-UI-${suffix}`);
  assert.ok(created);
  const detail = await page.evaluate(async id => (await api(`/api/finance/bills/${id}`)).data, created.id);
  assert.equal(detail.total_amount, 900000);
  assert.equal(detail.payment_amount, 500000);
  assert.equal(detail.lines.length, 1);
  assert.equal(detail.lines[0].class_id, studentId.classId);
  assert.equal(detail.lines[0].class_code, studentId.classCode);
  assert.equal(detail.class_code, studentId.classCode);
  assert.equal(detail.due_dates[0].amount, 400000);
  await page.reload();
  await page.locator('#screen table tbody tr', { hasText: `BILL-UI-${suffix}` }).waitFor();
  const filteredMatchScreenshot = process.env.CENTER_EDU_BILL_SUMMARY_MATCH_SCREENSHOT || `/tmp/center-edu-invoice-summary-match-${Date.now()}.png`;
  await page.locator('#finance-bill-query').fill(`BILL-UI-${suffix}`);
  await page.waitForFunction(() => document.querySelector('[data-finance-summary="count"]')?.textContent.trim() === '1'
    && document.querySelector('.finance-page-count')?.textContent.includes('của 1 bản ghi'));
  await page.locator('#request-feedback').waitFor({ state: 'hidden' });
  const summaryMoney = value => Number(value.replace(/[^\d]/g, ''));
  assert.equal(summaryMoney(await page.locator('[data-finance-summary="collected"]').innerText()),
    created.confirmation_status === 'CONFIRMED' ? Number(created.payment_amount) || 0 : 0,
    'filtered collected amount should retain the existing confirmed-invoice rule');
  assert.equal(summaryMoney(await page.locator('[data-finance-summary="items"]').innerText()), Number(created.item_amount) || 0,
    'filtered item amount should match the selected invoice');
  await page.screenshot({ path: filteredMatchScreenshot, fullPage: true });
  await page.evaluate(() => {
    window.__billPrintCount = 0;
    window.__printedInvoice = null;
    window.print = () => {
      window.__billPrintCount += 1;
      const sheet = document.querySelector('#finance-bill-print');
      window.__printedInvoice = sheet ? {
        text: sheet.innerText,
        logo: sheet.querySelector('.finance-bill-brand-logo')?.src || '',
        format: sheet.dataset.printFormat,
        copyCount: sheet.querySelectorAll('.finance-bill-print-copy').length,
        pageStyle: document.querySelector('#finance-bill-print-layout')?.textContent || '',
        language: sheet.dataset.printLanguage,
        fields: sheet.dataset.printFields?.split(',').filter(Boolean) || [],
        signatures: sheet.dataset.printSignatures?.split(',').filter(Boolean) || [],
      } : null;
    };
  });
  await page.locator('.finance-bill-edit').filter({ hasText: `BILL-UI-${suffix}` }).first().click();
  const edit = page.getByRole('dialog', { name: 'Sửa hóa đơn' });
  await edit.waitFor();
  assert.equal(await edit.locator('.bill-description').inputValue(), 'Học phí thử');
  assert.equal(await edit.locator('.bill-class').inputValue(), String(studentId.classId));
  await edit.locator('.bill-description').fill('Học phí cập nhật');
  await edit.getByRole('button', { name: 'Lưu hóa đơn' }).click();
  await edit.waitFor({ state: 'detached' });
  const updated = await page.evaluate(async id => (await api(`/api/finance/bills/${id}`)).data, created.id);
  assert.equal(updated.lines[0].description, 'Học phí cập nhật');
  assert.equal(updated.lines[0].class_id, studentId.classId);
  await page.waitForFunction(() => !document.querySelector('#toast')?.classList.contains('show'));
  for (const width of [901, 1150]) {
    await page.setViewportSize({ width, height: 640 });
    const headerLayout = await page.evaluate(() => {
      const selector = document.querySelector('.center-selector');
      const label = selector?.querySelector('span:nth-child(2)');
      const rect = selector?.getBoundingClientRect();
      return {
        viewportWidth: window.innerWidth,
        documentWidth: document.documentElement.scrollWidth,
        whiteSpace: label ? getComputedStyle(label).whiteSpace : '',
        withinViewport: Boolean(rect && rect.left >= 0 && rect.right <= window.innerWidth + 1),
      };
    });
    assert.equal(headerLayout.documentWidth, width,
      `compact desktop header must not cause horizontal overflow at ${width} px`);
    assert.equal(headerLayout.whiteSpace, 'nowrap',
      `center name must not wrap at ${width} px`);
    assert.equal(headerLayout.withinViewport, true,
      `center selector must stay visible at ${width} px`);
  }
  await page.setViewportSize({ width: 1034, height: 640 });
  await page.evaluate(async id => financeBillViewModal(id), created.id);
  const detailTable = page.locator('.finance-bill-line-table').last();
  await detailTable.waitFor();
  await page.waitForFunction(() => {
    const backdrop = document.querySelector('.modal-backdrop');
    return Boolean(backdrop) && backdrop.getAnimations({ subtree: true }).every(animation => animation.playState === 'finished');
  });
  assert.equal(await detailTable.locator('tbody tr').first().locator('td').nth(1).innerText(), 'AUDIT Invoice Class');
  const narrowDetailLayout = await page.evaluate(() => {
    const dialog = document.querySelector('.modal[role="dialog"]');
    const table = document.querySelector('.finance-bill-line-table');
    const tableWrap = table?.closest('.table-wrap');
    const centerSelector = document.querySelector('.center-selector');
    const centerLabel = centerSelector?.querySelector('span:nth-child(2)');
    const actions = Array.from(dialog?.querySelectorAll('.form-actions button') || []);
    const dialogRect = dialog?.getBoundingClientRect();
    const centerRect = centerSelector?.getBoundingClientRect();
    return {
      viewportWidth: window.innerWidth,
      documentWidth: document.documentElement.scrollWidth,
      dialogWithinViewport: Boolean(dialogRect && dialogRect.left >= 0 && dialogRect.right <= window.innerWidth + 1),
      tableNeedsScroll: Boolean(tableWrap && tableWrap.scrollWidth > tableWrap.clientWidth),
      tableOverflowX: tableWrap ? getComputedStyle(tableWrap).overflowX : '',
      centerText: centerLabel?.textContent.trim() || '',
      centerAccessibleName: centerSelector?.getAttribute('aria-label') || '',
      centerWhiteSpace: centerLabel ? getComputedStyle(centerLabel).whiteSpace : '',
      centerWithinViewport: Boolean(centerRect && centerRect.left >= 0 && centerRect.right <= window.innerWidth + 1),
      actionsVisible: actions.length === 2 && actions.every(button => {
        const rect = button.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0 && rect.left >= 0 && rect.right <= window.innerWidth + 1;
      }),
    };
  });
  assert.equal(narrowDetailLayout.documentWidth, narrowDetailLayout.viewportWidth,
    'invoice detail modal must not create page-level horizontal overflow at 1034 px');
  assert.equal(narrowDetailLayout.dialogWithinViewport, true,
    'invoice detail dialog must stay inside the viewport');
  assert.ok(!narrowDetailLayout.tableNeedsScroll || /auto|scroll/.test(narrowDetailLayout.tableOverflowX),
    'a wide invoice table must scroll inside its bounded wrapper');
  assert.match(narrowDetailLayout.centerText, /EasyUp English/,
    'the visible center selector must retain the configured EasyUp identity');
  assert.match(narrowDetailLayout.centerAccessibleName, /EasyUp English/,
    'the full center identity must remain available to assistive technology');
  assert.equal(narrowDetailLayout.centerWhiteSpace, 'nowrap',
    'the center name must not wrap vertically in the compact desktop header');
  assert.equal(narrowDetailLayout.centerWithinViewport, true,
    'the center selector must stay inside the compact desktop viewport');
  assert.equal(narrowDetailLayout.actionsVisible, true,
    'invoice detail actions must remain reachable in the short viewport');
  const invoiceDetailScreenshot = process.env.CENTER_EDU_INVOICE_DETAIL_SCREENSHOT
    || screenshotPath.replace('.png', '-detail-1034x640.png');
  await page.screenshot({ path: invoiceDetailScreenshot });
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.screenshot({ path: screenshotPath.replace('.png', '-view.png'), fullPage: true });
  const viewPrintButton = page.getByRole('button', { name: 'In', exact: true });
  await viewPrintButton.click();
  const viewPrintOptions = page.getByRole('dialog', { name: 'Tùy chọn in hóa đơn' });
  await viewPrintOptions.waitFor();
  await page.keyboard.press('Escape');
  await viewPrintOptions.waitFor({ state: 'detached' });
  assert.equal(await page.locator('.modal-backdrop').count(), 1, 'Escape closes print options and keeps the invoice detail open');
  assert.ok(await page.evaluate(() => document.activeElement?.classList.contains('finance-bill-view-print')),
    'closing print options returns focus to the invoice detail print action');
  await viewPrintButton.click();
  await viewPrintOptions.waitFor();
  await viewPrintOptions.getByRole('radio', { name: /A4 - Khổ ngang/ }).check();
  await viewPrintOptions.getByRole('button', { name: 'In hóa đơn' }).click();
  assert.equal(await page.evaluate(() => window.__billPrintCount), 1);
  const landscapeInvoice = await page.evaluate(() => window.__printedInvoice);
  assert.equal(landscapeInvoice?.format, 'a4-landscape');
  assert.equal(landscapeInvoice?.copyCount, 1);
  assert.match(landscapeInvoice?.pageStyle || '', /@page\{size:A4 landscape;margin:10mm\}/);
  assertInvoiceSignatures(landscapeInvoice);
  await page.emulateMedia({ media: 'print' });
  await assertInvoicePrintHeadersFit(page, 'A4 landscape');
  await assertInvoiceAmountWordsFit(page, 'A4 landscape');
  await page.locator('#finance-bill-print').screenshot({ path: `${printLayoutEvidencePrefix}-a4-landscape.png` });
  if (process.env.CENTER_EDU_INVOICE_PRINT_LAYOUT_PREFIX) assertSinglePagePdf(await page.pdf({ path: `${printLayoutEvidencePrefix}-a4-landscape.pdf`, preferCSSPageSize: true, printBackground: true }), 'A4 landscape');
  await page.emulateMedia({ media: 'screen' });
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  assert.equal(await page.locator('#finance-bill-print, #finance-bill-print-layout').count(), 0,
    'afterprint removes the temporary print sheet and page-size rules');
  await page.locator('.modal-backdrop').last().getByRole('button', { name: 'Đóng' }).click();
  await page.evaluate(() => {
    document.querySelectorAll('#finance-bill-print').forEach(sheet => sheet.remove());
    window.__billPrintOnlyCount = 0;
    window.__printedInvoice = null;
    window.print = () => {
      window.__billPrintOnlyCount += 1;
      const sheet = document.querySelector('#finance-bill-print');
      window.__printedInvoice = sheet ? {
        text: sheet.innerText,
        logo: sheet.querySelector('.finance-bill-brand-logo')?.src || '',
        format: sheet.dataset.printFormat,
        copyCount: sheet.querySelectorAll('.finance-bill-print-copy').length,
        pageStyle: document.querySelector('#finance-bill-print-layout')?.textContent || '',
        language: sheet.dataset.printLanguage,
        fields: sheet.dataset.printFields?.split(',').filter(Boolean) || [],
        signatures: sheet.dataset.printSignatures?.split(',').filter(Boolean) || [],
      } : null;
    };
  });
  const invoiceRow = page.locator('#screen table tbody tr').filter({ hasText: `BILL-UI-${suffix}` });
  const printOnlyButton = invoiceRow.getByRole('button', { name: 'In hóa đơn' });
  await printOnlyButton.waitFor();
  const billTabs = page.locator('.finance-owned-panel[data-finance-kind="bill"] > .ref-tabs .ref-tab');
  for (const tabIndex of [1, 2]) {
    await billTabs.nth(tabIndex).click();
    const tabTable = page.locator('.finance-tab-panel .table-wrap');
    await tabTable.waitFor();
    const tabAccess = await tabTable.evaluate(node => ({
      tabIndex: node.tabIndex,
      role: node.getAttribute('role'),
      label: node.getAttribute('aria-label'),
      hint: node.parentElement.querySelector('.finance-bill-scroll-hint')?.textContent || '',
    }));
    assert.ok(tabAccess.tabIndex >= 0, JSON.stringify(tabAccess));
    assert.equal(tabAccess.role, 'region', JSON.stringify(tabAccess));
    assert.match(tabAccess.label, /hóa đơn/i, JSON.stringify(tabAccess));
    assert.match(tabAccess.hint, /vuốt ngang/i, JSON.stringify(tabAccess));
  }
  await billTabs.nth(0).click();
  await printOnlyButton.waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForFunction(() => {
    const sidebar=document.querySelector('#sidebar');
    return sidebar?.classList.contains('collapsed') && sidebar.getBoundingClientRect().right <= 0;
  });
  const mobileInvoiceTable = page.locator('.finance-owned-panel[data-finance-kind="bill"] .table-wrap');
  const mobileInvoiceTableLayout = await mobileInvoiceTable.evaluate((node, expectedCode) => ({
    tabIndex: node.tabIndex,
    role: node.getAttribute('role'),
    label: node.getAttribute('aria-label'),
    scrollWidth: node.scrollWidth,
    clientWidth: node.clientWidth,
    pageWidth: document.documentElement.scrollWidth,
    viewportWidth: window.innerWidth,
    rowVisible: [...node.querySelectorAll('tbody tr')].some(row => row.textContent.includes(expectedCode)),
    hint: document.querySelector('.finance-bill-scroll-hint')?.textContent.trim() || '',
  }), `BILL-UI-${suffix}`);
  assert.ok(mobileInvoiceTableLayout.scrollWidth > mobileInvoiceTableLayout.clientWidth, JSON.stringify(mobileInvoiceTableLayout));
  assert.ok(mobileInvoiceTableLayout.pageWidth <= mobileInvoiceTableLayout.viewportWidth, JSON.stringify(mobileInvoiceTableLayout));
  assert.equal(mobileInvoiceTableLayout.rowVisible, true, JSON.stringify(mobileInvoiceTableLayout));
  assert.ok(mobileInvoiceTableLayout.tabIndex >= 0, JSON.stringify(mobileInvoiceTableLayout));
  assert.equal(mobileInvoiceTableLayout.role, 'region', JSON.stringify(mobileInvoiceTableLayout));
  assert.match(mobileInvoiceTableLayout.label, /hóa đơn/i, JSON.stringify(mobileInvoiceTableLayout));
  assert.match(mobileInvoiceTableLayout.hint, /vuốt ngang/i, JSON.stringify(mobileInvoiceTableLayout));
  await mobileInvoiceTable.focus();
  const scrollBeforeKeyboard = await mobileInvoiceTable.evaluate(node => node.scrollLeft);
  await page.keyboard.press('ArrowRight');
  await page.waitForFunction(before => document.querySelector('.finance-owned-panel[data-finance-kind="bill"] .table-wrap')?.scrollLeft > before, scrollBeforeKeyboard);
  for (let key = 0; key < 30; key += 1) await page.keyboard.press('ArrowRight');
  const mobileInvoiceActionsState = await printOnlyButton.evaluate(button => {
    const viewport=button.closest('.table-wrap').getBoundingClientRect();
    const action=button.getBoundingClientRect();
    const wrap=button.closest('.table-wrap');
    return {
      reachable: action.width > 0 && action.left >= viewport.left && action.right <= viewport.right,
      scrollLeft: wrap.scrollLeft,
      maxScroll: wrap.scrollWidth - wrap.clientWidth,
      actionLeft: action.left,
      actionRight: action.right,
      viewportLeft: viewport.left,
      viewportRight: viewport.right,
    };
  });
  assert.equal(mobileInvoiceActionsState.reachable, true, `keyboard scrolling must reach the invoice actions on mobile: ${JSON.stringify(mobileInvoiceActionsState)}`);
  const mobilePopulatedListScreenshot = process.env.CENTER_EDU_BILL_LIST_MOBILE_WITH_ROW_SCREENSHOT || `/tmp/center-edu-bill-list-mobile-row-${Date.now()}.png`;
  await mobileInvoiceTable.evaluate(node => { node.scrollLeft = 0; });
  await page.screenshot({ path: mobilePopulatedListScreenshot, fullPage: true });
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.waitForFunction(() => document.querySelector('#sidebar') && !document.querySelector('#sidebar').classList.contains('collapsed'));
  const invoiceListScreenshot = process.env.CENTER_EDU_INVOICE_LIST_SCREENSHOT || invoicePrintScreenshot.replace(/-print\.png$/, '-list.png');
  await invoiceRow.screenshot({ path: invoiceListScreenshot });
  const beforePrintOnly = await page.evaluate(async id => {
    const bill = (await api(`/api/finance/bills/${id}`)).data;
    return { invoice_code: bill.invoice_code, confirmation_status: bill.confirmation_status, total_amount: bill.total_amount, payment_amount: bill.payment_amount, note: bill.note, lines: bill.lines };
  }, created.id);
  const writeRequests = [];
  const observeInvoiceWrite = request => {
    if (new URL(request.url()).pathname === `/api/finance/bills/${created.id}` && request.method() !== 'GET') writeRequests.push(request.method());
  };
  page.on('request', observeInvoiceWrite);
  await printOnlyButton.click();
  const listPrintOptions = page.getByRole('dialog', { name: 'Tùy chọn in hóa đơn' });
  await listPrintOptions.waitFor();
  await listPrintOptions.getByLabel('Ngôn ngữ bản in').selectOption('en');
  await listPrintOptions.getByLabel('Thông tin liên hệ và phụ huynh').uncheck();
  await listPrintOptions.getByLabel('Lịch hẹn đóng tiền').uncheck();
  await listPrintOptions.getByLabel('Phương thức đã thu').uncheck();
  await listPrintOptions.getByLabel('Còn nợ').uncheck();
  await listPrintOptions.getByLabel('Hiển thị tên người lập phiếu').uncheck();
  await listPrintOptions.getByLabel('Kế toán').check();
  await listPrintOptions.getByLabel('Giám đốc trung tâm').uncheck();
  await listPrintOptions.getByRole('radio', { name: /A4 - Khổ dọc/ }).check();
  await listPrintOptions.getByRole('button', { name: 'In hóa đơn' }).click();
  await page.waitForFunction(() => window.__billPrintOnlyCount === 1);
  const portraitInvoice = await page.evaluate(() => window.__printedInvoice);
  assert.equal(portraitInvoice?.format, 'a4-portrait');
  assert.equal(portraitInvoice?.language, 'en');
  assert.equal(portraitInvoice?.copyCount, 1);
  assert.ok(portraitInvoice?.text.includes('PAYMENT RECEIPT'));
  assert.ok(portraitInvoice?.text.includes('Invoice code:'));
  assert.ok(portraitInvoice?.text.includes('Accountant'));
  assert.ok(!portraitInvoice?.text.includes('Parent/guardian:'));
  assert.ok(!portraitInvoice?.text.includes('Payment schedule'));
  assert.ok(!portraitInvoice?.text.includes('Bank transfer:'));
  assert.ok(!portraitInvoice?.text.includes('Outstanding balance:'));
  assert.ok(!portraitInvoice?.text.includes('AUDIT Invoice Guardian'));
  assert.ok(!portraitInvoice?.text.includes('Prepared by:'));
  assert.deepEqual(portraitInvoice?.signatures, ['accountant']);
  assert.match(portraitInvoice?.pageStyle || '', /@page\{size:A4 portrait;margin:12mm\}/);
  assert.equal((portraitInvoice?.text.match(/Payer/g) || []).length, 1);
  assert.equal((portraitInvoice?.text.match(/Prepared by/g) || []).length, 1);
  await page.emulateMedia({ media: 'print' });
  await assertInvoicePrintHeadersFit(page, 'A4 portrait');
  await assertInvoiceAmountWordsFit(page, 'A4 portrait');
  await page.locator('#finance-bill-print').screenshot({ path: `${printLayoutEvidencePrefix}-a4-portrait.png` });
  if (process.env.CENTER_EDU_INVOICE_PRINT_LAYOUT_PREFIX) assertSinglePagePdf(await page.pdf({ path: `${printLayoutEvidencePrefix}-a4-portrait.pdf`, preferCSSPageSize: true, printBackground: true }), 'A4 portrait');
  await page.emulateMedia({ media: 'screen' });
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  await printOnlyButton.click();
  await listPrintOptions.waitFor();
  await listPrintOptions.getByRole('radio', { name: /A4 - Chia đôi/ }).check();
  await listPrintOptions.getByRole('button', { name: 'In hóa đơn' }).click();
  await page.waitForFunction(() => window.__billPrintOnlyCount === 2);
  const splitInvoice = await page.evaluate(() => window.__printedInvoice);
  assert.equal(splitInvoice?.format, 'a4-split');
  assert.equal(splitInvoice?.copyCount, 2);
  assert.equal((splitInvoice?.text.match(/HÓA ĐƠN THU TIỀN/g) || []).length, 2);
  assertInvoiceSignatures(splitInvoice, 2);
  assert.match(splitInvoice?.pageStyle || '', /@page\{size:A4 portrait;margin:6mm\}/);
  await page.emulateMedia({ media: 'print' });
  await assertInvoicePrintHeadersFit(page, 'A4 split');
  await assertInvoiceAmountWordsFit(page, 'A4 split');
  await page.locator('#finance-bill-print').screenshot({ path: `${printLayoutEvidencePrefix}-a4-split.png` });
  const printOnlyScreenshot = process.env.CENTER_EDU_INVOICE_PRINT_ONLY_SCREENSHOT || invoicePrintScreenshot.replace(/-print\.png$/, '-print-only.png');
  await page.locator('#finance-bill-print').screenshot({ path: printOnlyScreenshot });
  assert.ok(await page.locator('#finance-bill-print .finance-bill-brand-logo').evaluateAll(images => images.every(image => image.complete && image.naturalWidth > 0)));
  if (process.env.CENTER_EDU_INVOICE_PRINT_LAYOUT_PREFIX) assertSinglePagePdf(await page.pdf({ path: `${printLayoutEvidencePrefix}-a4-split.pdf`, preferCSSPageSize: true, printBackground: true }), 'A4 split');
  await page.emulateMedia({ media: 'screen' });
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  page.off('request', observeInvoiceWrite);
  assert.deepEqual(writeRequests, []);
  assert.equal(await page.evaluate(() => window.__billPrintOnlyCount), 2);
  const afterPrintOnly = await page.evaluate(async id => {
    const bill = (await api(`/api/finance/bills/${id}`)).data;
    return { invoice_code: bill.invoice_code, confirmation_status: bill.confirmation_status, total_amount: bill.total_amount, payment_amount: bill.payment_amount, note: bill.note, lines: bill.lines };
  }, created.id);
  assert.deepEqual(afterPrintOnly, beforePrintOnly);
  if (process.env.CENTER_EDU_INVOICE_PDF) await page.pdf({ path: process.env.CENTER_EDU_INVOICE_PDF, format: 'A4', printBackground: true });
  console.log(`PASS invoice UI: EasyUp brand settings; filtered invoice summary follows no-match, reset and matching server rows; four print formats; A4 split duplicates two copies; Escape closes print options; print-only keeps the invoice unchanged and emits no bill write; class line, split payments, due dates, totals, create/edit/reload; screenshots=${brandScreenshot},${invoiceListScreenshot},${filteredEmptyScreenshot},${filteredResetScreenshot},${filteredMatchScreenshot},${invoicePrintScreenshot},${printOnlyScreenshot},${printLayoutEvidencePrefix}`);
} finally {
  await browser.close();
}
