import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.CENTER_EDU_TEST_BROWSER_MODULE || '/Users/nam/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const baseURL = process.env.CENTER_EDU_TEST_URL;
const evidence = process.env.CENTER_EDU_EVIDENCE_DIR;
const password = process.env.CENTER_EDU_TEST_PASSWORD;
const login = process.env.CENTER_EDU_TEST_LOGIN || 'admin';
assert.ok(baseURL && evidence && password, 'local QA URL, evidence directory and disposable password are required');
assert.match(baseURL, /^http:\/\/127\.0\.0\.1:/, 'discount QA must use the isolated loopback server');
fs.mkdirSync(evidence, { recursive: true });

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1, locale: 'vi-VN', timezoneId: 'Asia/Ho_Chi_Minh' });
const page = await context.newPage();
page.setDefaultTimeout(10000);
const errors = [];
page.on('pageerror', error => errors.push(error.message));
page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
const settleModalMotion = () => page.waitForFunction(() => {
  const layers = [...document.querySelectorAll('.modal-backdrop, .modal-backdrop .modal')];
  return layers.every(layer => getComputedStyle(layer).opacity === '1'
    && layer.getAnimations().every(animation => animation.playState === 'finished'));
});
const shot = async name => {
  await settleModalMotion();
  await page.screenshot({ path: path.join(evidence, name), fullPage: true });
};

try {
  await page.goto(baseURL, { waitUntil: 'networkidle' });
  await page.locator('[name="login"]').fill(login);
  await page.locator('[name="password"]').fill(password);
  await page.locator('button[type="submit"]').click();
  await page.locator('#main-view:not([hidden])').waitFor();
  await page.evaluate(() => navigate('/crm/discount'));
  await page.locator('#generated-add').waitFor();
  const giftPrefix = `QA-GIFT-${Date.now()}`;
  const seededGifts = await page.evaluate(async prefix => {
    const created = [];
    for (const [index, salePrice] of [50000, 75000].entries()) {
      const result = await window.CenterEdu.api('/api/finance/items', {
        method: 'POST',
        body: {
          code: `${prefix}-${index + 1}`, category: 'Học liệu',
          fullname: `Quà ưu đãi QA ${index + 1}`, unit: 'cái', quantity: 2,
          sale_price: salePrice, status: 'Hoạt động',
        },
      });
      created.push(result.data);
    }
    return created;
  }, giftPrefix);
  assert.equal(seededGifts.length, 2, 'the disposable database should have explicit gift choices for the UI flow');
  const records = await page.evaluate(async () => {
    const response = await fetch('/api/generated/screens?route=%2Fcrm%2Fdiscount');
    const body = await response.json();
    return body.data.records;
  });
  assert.equal(records.length, 0, 'fresh disposable database should start with an empty discount list');
  assert.match(await page.locator('#screen').innerText(), /Chưa có dữ liệu\./);
  assert.equal(await page.locator('#generated-add').innerText(), 'Tạo ưu đãi');
  assert.doesNotMatch(await page.locator('#screen').innerText(), /nhập dữ liệu để thử/i);
  await page.locator('.request-feedback').waitFor({ state: 'hidden' });
  await shot('01-empty-state.png');

  await page.locator('#generated-add').click();
  const modal = page.locator('.modal').last();
  await modal.getByRole('heading', { name: 'Tạo ưu đãi' }).waitFor();
  const labels = [
    ...await modal.locator('label').allTextContents(),
    ...await modal.locator('legend').allTextContents(),
  ];
  for (const label of ['Mã ưu đãi', 'Tên ưu đãi', 'Ngày bắt đầu', 'Ngày kết thúc', 'Giảm:', 'Quà tặng', 'Giá trị quà', 'Áp dụng', 'Trung tâm áp dụng', 'Trạng thái', 'Ghi chú']) {
    assert.ok(labels.some(value => value.trim().startsWith(label)), `localized field label should be visible: ${label}; received: ${labels.join(' | ')}`);
  }
  assert.equal(await modal.locator('[name="field_8"]').count(), 0, 'the create form must not show the edit-only Dùng chung field');
  assert.equal(await modal.locator('.crm-discount-section-heading').count(), 0, 'the create form must not show the edit-only section header');
  assert.equal(await modal.locator('[name="status"][value="Chờ phê duyệt"]').count(), 0, 'approval status is only available when editing');
  assert.equal(await modal.locator('[name="status"][value="Hoạt động"]').count(), 1);
  assert.equal(await modal.locator('[name="status"][value="Tạm khóa"]').count(), 1);
  assert.doesNotMatch(labels.join(' '), /\b(field_\d+|discount_type|item_detail|total_price_item|apply_type|sale)\b/);
  assert.ok(await modal.getByRole('group', { name: 'Quà tặng' }).isVisible(), 'gift picker should have an accessible group label');
  assert.equal(await modal.locator('[name="start_date"]').getAttribute('type'), 'text');
  assert.equal(await modal.locator('[name="start_date"]').getAttribute('placeholder'), 'dd-mm-yyyy');
  assert.equal(await modal.locator('[name="end_date"]').getAttribute('placeholder'), 'dd-mm-yyyy');
  assert.match(await modal.locator('[name="start_date"]').inputValue(), /^\d{2}-\d{2}-\d{4}$/);
  assert.equal(await modal.locator('[name="code"]').evaluate(node => node.required), true);
  assert.equal(await modal.locator('[name="name"]').evaluate(node => node.required), true);
  assert.equal(await modal.locator('[name="name"]').getAttribute('placeholder'), 'Tạo ưu đãi');
  assert.match(await modal.locator('[name="code"]').inputValue(), /^DI-\d{5}$/);
  assert.equal(await modal.locator('[name="discount_value"]').inputValue(), '0');
  assert.equal(await modal.locator('[name="total_price_item"]').inputValue(), '0');
  assert.equal(await modal.locator('[name="status"][value="Hoạt động"]').isChecked(), true);
  assert.equal(await modal.locator('[name="status"][value="Tạm khóa"]').isChecked(), false);
  await page.locator('.request-feedback').waitFor({ state: 'hidden' });
  await shot('02-create-form.png');

  await page.setViewportSize({ width: 1034, height: 640 });
  const shortHeightSave = modal.getByRole('button', { name: 'Tạo mới' });
  const shortHeightSaveBox = await shortHeightSave.boundingBox();
  assert.ok(shortHeightSaveBox && shortHeightSaveBox.y >= 0 && shortHeightSaveBox.y + shortHeightSaveBox.height <= 640,
    'the primary action must stay visible in a short desktop viewport');
  const shortHeightBody = modal.locator('.crm-discount-body');
  const shortHeightScroll = await shortHeightBody.evaluate(node => ({ scrollHeight: node.scrollHeight, clientHeight: node.clientHeight }));
  const shortHeightRegions = await modal.evaluate(node => {
    const body = node.querySelector('.crm-discount-body').getBoundingClientRect();
    const footer = node.querySelector('.crm-discount-footer').getBoundingClientRect();
    return { bodyBottom: body.bottom, footerTop: footer.top };
  });
  assert.ok(shortHeightScroll.scrollHeight > shortHeightScroll.clientHeight, 'long form content should scroll independently of its footer');
  assert.ok(shortHeightRegions.bodyBottom <= shortHeightRegions.footerTop + 1, 'the fixed footer must not overlap form fields');
  await shot('02-short-height-sticky-actions.png');
  await shortHeightBody.evaluate(node => { node.scrollTop = node.scrollHeight; });
  assert.ok(await modal.locator('[name="apply_type"]').isVisible(), 'lower form choices must remain reachable in the independent scroll region');
  assert.ok(await modal.locator('[name="center_name"]').isVisible(), 'center scope must remain reachable while the footer stays fixed');
  const bottomShortHeightSaveBox = await shortHeightSave.boundingBox();
  assert.ok(bottomShortHeightSaveBox && bottomShortHeightSaveBox.y >= 0 && bottomShortHeightSaveBox.y + bottomShortHeightSaveBox.height <= 640,
    'the primary action must remain visible while the user scrolls the lower fields');
  await shot('02-short-height-lower-fields-and-actions.png');
  await shortHeightBody.evaluate(node => { node.scrollTop = 0; });

  const promoCode = await modal.locator('[name="code"]').inputValue();
  await modal.locator('[name="name"]').fill('Ưu đãi kiểm thử giao diện');
  await modal.locator('[name="start_date"]').fill('31-02-2026');
  await modal.getByRole('button', { name: 'Tạo mới' }).click();
  await modal.locator('.crm-discount-error').getByText('Ngày bắt đầu không hợp lệ. Nhập theo định dạng dd-mm-yyyy.').waitFor();
  const shortHeightError = modal.locator('.crm-discount-error');
  const shortHeightErrorBox = await shortHeightError.boundingBox();
  assert.ok(await shortHeightError.isVisible() && shortHeightErrorBox && shortHeightErrorBox.y >= 0 && shortHeightErrorBox.y + shortHeightErrorBox.height <= 640,
    'validation feedback must remain visible beside the sticky action in a short desktop viewport');
  await shot('03-invalid-date-short-height.png');
  await modal.locator('[name="start_date"]').fill('07-12-2026');
  await modal.locator('[name="end_date"]').fill('31-12-2026');
  await modal.locator('[name="discount_type"]').selectOption('%');
  await modal.locator('[name="discount_value"]').fill('10');
  await modal.locator('[name="apply_type"]').selectOption('Tất cả gói và khóa');
  await modal.locator('[name="status"][value="Hoạt động"]').check();
  await modal.locator('[name="note"]').fill('Chỉ dùng trong QA local');
  const giftsResponse = await page.evaluate(async () => (await fetch('/api/finance/items')).json());
  const activeGifts = giftsResponse.data.filter(item => item.status === 'Hoạt động');
  assert.ok(activeGifts.length >= 2, 'fresh local fixtures should provide active gift choices');
  const chosenGifts = activeGifts.slice(0, 2);
  await modal.locator('.crm-discount-gift-picker summary').click();
  for (const gift of chosenGifts) await modal.locator(`[name="item_detail"][value="${gift.id}"]`).check();
  const calculatedGiftValue = chosenGifts.reduce((sum, gift) => sum + Number(gift.sale_price || 0), 0);
  assert.equal(await modal.locator('[name="total_price_item"]').inputValue(), String(calculatedGiftValue), 'selecting gifts should fill their combined value');
  await modal.locator('[name="total_price_item"]').fill(String(calculatedGiftValue + 100));
  await shot('04-gifts-and-editable-value.png');

  let releaseRequest;
  let createPayload;
  let requestStarted;
  const started = new Promise(resolve => { requestStarted = resolve; });
  const gate = new Promise(resolve => { releaseRequest = resolve; });
  await page.route('**/api/generated/screens', async route => {
    if (route.request().method() === 'POST') { createPayload=route.request().postDataJSON(); requestStarted(); await gate; }
    return route.continue();
  });
  const responsePromise = page.waitForResponse(response => response.url().includes('/api/generated/screens') && response.request().method() === 'POST');
  await modal.getByRole('button', { name: 'Tạo mới' }).click();
  await started;
  const submit = modal.getByRole('button', { name: /Đang lưu/ });
  await submit.locator('.button-spinner').waitFor();
  assert.equal(await submit.isDisabled(), true, 'save must prevent duplicate submissions while waiting');
  assert.deepEqual(await submit.evaluate(button => ({
    backgroundColor: getComputedStyle(button).backgroundColor,
    color: getComputedStyle(button).color,
    cursor: getComputedStyle(button).cursor,
  })), {
    backgroundColor: 'rgb(67, 97, 238)',
    color: 'rgb(255, 255, 255)',
    cursor: 'wait',
  }, 'a pending save should keep its visible primary loading state');
  await shot('05-saving.png');
  releaseRequest();
  const response = await responsePromise;
  await page.unroute('**/api/generated/screens');
  assert.equal(response.status(), 201);
  const created = (await response.json()).data;
  assert.equal(Object.hasOwn(createPayload.data,'field_8'), false, 'create request must omit the edit-only Dùng chung field');
  assert.equal(created.data.item_search, undefined, 'the search helper must not be sent to storage');
  assert.equal(created.data.total_price_item, calculatedGiftValue + 100, 'the user-editable gift value must persist');
  assert.equal(created.data.field_8 || '', '', 'new promotions should start without the edit-only Dùng chung value');
  assert.equal(created.data.status, 'Hoạt động', 'new promotions should use a status available in the demo create form');
  assert.deepEqual([...created.data.item_detail].sort((a,b)=>a-b), chosenGifts.map(gift=>gift.id).sort((a,b)=>a-b));
  const rowSelector = () => page.locator('tr').filter({ hasText: promoCode });
  await rowSelector().waitFor();
  assert.match(await rowSelector().innerText(), /Ưu đãi kiểm thử giao diện/);
  assert.match(await rowSelector().innerText(), /Giảm 10\.00 % Tặng 2/);
  await rowSelector().getByRole('button', { name: 'Sửa' }).waitFor();
  await page.locator('.request-feedback').waitFor({ state: 'hidden' });
  await shot('06-created-row.png');
  assert.equal(created.data.start_date, '2026-12-07', 'Vietnamese date input should be normalized to ISO before persistence');

  await page.reload({ waitUntil: 'networkidle' });
  let row = rowSelector();
  await row.waitFor();
  await row.getByRole('button', { name: 'Sửa' }).click();
  const edit = page.locator('.modal').last();
  await edit.getByRole('heading', { name: 'Cập nhật ưu đãi' }).waitFor();
  assert.equal(await edit.locator('[name="code"]').getAttribute('readonly'), '');
  assert.equal(await edit.locator('[name="field_8"]').inputValue(), '');
  assert.equal(await edit.locator('[name="status"][value="Chờ phê duyệt"]').count(), 1);
  assert.equal(await edit.locator('[name="status"][value="Hoạt động"]').isChecked(), true);
  await edit.locator('[name="field_8"]').fill('Ưu đãi áp dụng chung');
  await edit.locator('[name="status"][value="Chờ phê duyệt"]').check();
  await shot('13-edit-form.png');
  assert.equal(await edit.locator('[name="name"]').inputValue(), 'Ưu đãi kiểm thử giao diện');
  const editGiftIds = await edit.locator('[name="item_detail"]:checked').evaluateAll(nodes => nodes.map(node => Number(node.value)));
  assert.deepEqual(editGiftIds.sort((a,b)=>a-b), chosenGifts.map(gift=>gift.id).sort((a,b)=>a-b));
  assert.equal(await edit.locator('[name="total_price_item"]').inputValue(), String(calculatedGiftValue + 100));
  await edit.locator('[name="name"]').fill('Ưu đãi đã cập nhật');
  const updateResponsePromise = page.waitForResponse(response => response.url().includes('/api/generated/screens/') && response.request().method() === 'POST');
  await edit.getByRole('button', { name: 'Cập nhật' }).click();
  const updatedResponse = await updateResponsePromise;
  assert.equal(updatedResponse.status(), 200);
  const updated = (await updatedResponse.json()).data;
  assert.equal(updated.data.field_8, 'Ưu đãi áp dụng chung', 'the edit-only Dùng chung value must persist');
  assert.equal(updated.data.status, 'Chờ phê duyệt', 'the edit-only approval status must persist');
  row = rowSelector();
  await row.getByText('Ưu đãi đã cập nhật').waitFor();
  await page.reload({ waitUntil: 'networkidle' });
  row = rowSelector();
  await row.getByText('Ưu đãi đã cập nhật').waitFor();
  assert.match(await row.innerText(), /Chờ phê duyệt/);
  await row.getByRole('button', { name: 'Sửa' }).click();
  const persistedEdit = page.locator('.modal').last();
  await persistedEdit.getByRole('heading', { name: 'Cập nhật ưu đãi' }).waitFor();
  assert.equal(await persistedEdit.locator('[name="field_8"]').inputValue(), 'Ưu đãi áp dụng chung');
  assert.equal(await persistedEdit.locator('[name="status"][value="Chờ phê duyệt"]').isChecked(), true);
  await persistedEdit.locator('.crm-discount-cancel').click();
  await shot('07-edited-after-reload.png');

  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload({ waitUntil: 'networkidle' });
  await page.locator('#generated-add').waitFor();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  assert.equal(overflow, false, 'promotion list should fit a mobile viewport');
  await shot('10-promotion-list-mobile.png');
  await page.locator('#generated-add').click();
  const mobileModal = page.locator('.modal').last();
  await mobileModal.waitFor();
  const modalBox = await mobileModal.boundingBox();
  assert.ok(modalBox.width <= 390, 'create modal should fit the mobile viewport');
  assert.ok(await mobileModal.getByRole('button', { name: 'Tạo mới' }).isVisible());
  await shot('11-create-form-mobile.png');
  const mobileSave = mobileModal.getByRole('button', { name: 'Tạo mới' });
  const mobileBody = mobileModal.locator('.crm-discount-body');
  const mobileScrollState = await mobileBody.evaluate(node => ({ scrollHeight: node.scrollHeight, clientHeight: node.clientHeight }));
  assert.ok(mobileScrollState.scrollHeight > mobileScrollState.clientHeight, 'the full mobile form should scroll inside the dialog');
  await mobileBody.evaluate(node => { node.scrollTop = node.scrollHeight; });
  await mobileModal.getByRole('group', { name: 'Trạng thái' }).waitFor();
  const saveBox = await mobileSave.boundingBox();
  assert.ok(saveBox && saveBox.y >= 0 && saveBox.y + saveBox.height <= 844, 'mobile save action must be reachable inside the viewport');
  assert.ok(await mobileBody.evaluate(node => node.scrollTop > 0), 'long mobile forms should scroll inside the dialog');
  await shot('12-create-form-mobile-bottom.png');
  await mobileModal.locator('.crm-discount-cancel').click();

  assert.deepEqual(errors, [], `browser errors: ${errors.join('; ')}`);
  console.log(JSON.stringify({
    status: 'PASS',
    route: '/crm/discount',
    actions: ['empty-list create action', 'demo-matched create fields', 'auto-generated promo code', 'Vietnamese date input and validation', 'gift selection and auto-calculated editable value', 'mode-specific status radios', 'loading state', 'create', 'reload persistence', 'edit and status persistence after reload', 'mobile layout'],
    screenshots: fs.readdirSync(evidence).filter(name => name.endsWith('.png')),
  }));
} finally {
  await browser.close();
}
